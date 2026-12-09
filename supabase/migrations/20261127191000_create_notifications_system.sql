-- ============================================================================
-- Student & Faculty Notification System Migration
-- ============================================================================
-- 1. Enable pg_cron for daily 10:00 AM IST (04:30 UTC) scheduling
-- 2. Create notifications & notification_reads tables
-- 3. Add performance indexes & RLS policies
-- 4. Create roll normalization, daily reminder processing, and 3-day cleanup functions
-- 5. Schedule daily pg_cron job at 10:00 AM IST (30 4 * * *)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

-- 1. Unified notifications table (class-level, individual student, and faculty summaries)
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_type text NOT NULL CHECK (recipient_type IN ('class', 'student', 'faculty')),
  notification_type text NOT NULL CHECK (notification_type IN ('new_task', 'due_reminder', 'faculty_pending_summary')),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  class_id text,
  class_name text,
  student_roll_number text,
  faculty_id uuid REFERENCES public.faculty_profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  scheduled_date date,
  idempotency_key text NOT NULL UNIQUE,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Independent per-student read tracking for class-level notifications
CREATE TABLE IF NOT EXISTS public.notification_reads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  student_roll_number text NOT NULL,
  read_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (notification_id, student_roll_number)
);

-- 3. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_notifications_class_created
  ON public.notifications (class_id, created_at DESC)
  WHERE recipient_type = 'class';

CREATE INDEX IF NOT EXISTS idx_notifications_student_created
  ON public.notifications (student_roll_number, created_at DESC)
  WHERE recipient_type = 'student';

CREATE INDEX IF NOT EXISTS idx_notifications_faculty_created
  ON public.notifications (faculty_id, created_at DESC)
  WHERE recipient_type = 'faculty';

CREATE INDEX IF NOT EXISTS idx_notifications_created_at
  ON public.notifications (created_at);

CREATE INDEX IF NOT EXISTS idx_notifications_task_id
  ON public.notifications (task_id);

CREATE INDEX IF NOT EXISTS idx_notification_reads_roll
  ON public.notification_reads (student_roll_number, notification_id);

CREATE INDEX IF NOT EXISTS idx_tasks_due_date
  ON public.tasks (due_date)
  WHERE due_date IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_task_submissions_task_submitted
  ON public.task_submissions (task_id, roll_number)
  WHERE submitted = true;

-- 4. Row-Level Security (RLS)
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_reads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS faculty_select_own_notifications ON public.notifications;
CREATE POLICY faculty_select_own_notifications
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING (
    recipient_type = 'faculty'
    AND faculty_id IN (
      SELECT fp.id
      FROM public.faculty_profiles fp
      WHERE fp.user_id = auth.uid()
        AND fp.is_active = true
    )
  );

DROP POLICY IF EXISTS faculty_update_own_notifications ON public.notifications;
CREATE POLICY faculty_update_own_notifications
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (
    recipient_type = 'faculty'
    AND faculty_id IN (
      SELECT fp.id
      FROM public.faculty_profiles fp
      WHERE fp.user_id = auth.uid()
        AND fp.is_active = true
    )
  )
  WITH CHECK (
    recipient_type = 'faculty'
    AND faculty_id IN (
      SELECT fp.id
      FROM public.faculty_profiles fp
      WHERE fp.user_id = auth.uid()
        AND fp.is_active = true
    )
  );

-- 5. Enable Supabase Realtime on notifications (filtered per faculty_id on client)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END $$;

-- 6. Roll number normalizer so 25EU05R0096 and 25EU05R096 match consistently
CREATE OR REPLACE FUNCTION public.normalize_roll_key(p_roll text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_roll IS NULL OR trim(p_roll) = '' THEN ''
    WHEN upper(trim(p_roll)) ~ '^([A-Z0-9]*[A-Z])0*(\d+)$' THEN
      regexp_replace(upper(trim(p_roll)), '^([A-Z0-9]*[A-Z])0*(\d+)$', '\1:\2')
    WHEN trim(p_roll) ~ '^0*(\d+)$' THEN
      regexp_replace(trim(p_roll), '^0*(\d+)$', '\1')
    ELSE upper(trim(p_roll))
  END;
$$;

-- 7. Three-day retention cleanup (never deletes tasks, submissions, or faculty records)
CREATE OR REPLACE FUNCTION public.cleanup_old_notifications()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted_count integer := 0;
BEGIN
  DELETE FROM public.notifications
  WHERE created_at < (now() - interval '3 days');

  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
  RETURN v_deleted_count;
END;
$$;

-- 8. Daily 10:00 AM IST Reminder & Cleanup Processor
CREATE OR REPLACE FUNCTION public.process_daily_notifications(p_target_date date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today_ist date;
  v_deleted_count integer := 0;
  v_student_inserted integer := 0;
  v_faculty_inserted integer := 0;
  v_task RECORD;
  v_class RECORD;
  v_faculty RECORD;
  v_days_diff integer;
  v_due_label text;
  v_days_label text;
  v_overdue_days integer;
  v_overdue_label text;
  v_student_title text;
  v_student_msg text;
  v_faculty_title text;
  v_faculty_msg text;
  v_status text;
  v_submit_to text;
  v_total_students integer;
  v_submitted_count integer;
  v_pending_count integer;
  v_row_count integer;
  v_date_key text;
BEGIN
  v_today_ist := COALESCE(p_target_date, (now() AT TIME ZONE 'Asia/Kolkata')::date);
  v_date_key := to_char(v_today_ist, 'YYYY-MM-DD');

  -- Clean up notifications older than 3 days (when running live schedule)
  IF p_target_date IS NULL THEN
    v_deleted_count := public.cleanup_old_notifications();
  END IF;

  -- Loop through all tasks with a due date within 3 days or already overdue
  FOR v_task IN
    SELECT
      t.id,
      t.cr_id,
      t.name,
      t.description,
      t.due_date,
      t.subject_id,
      t.assigned_to,
      t.class_id,
      t.class_ids,
      s.name AS subject_name
    FROM public.tasks t
    LEFT JOIN public.subjects s ON s.id = t.subject_id
    WHERE t.due_date IS NOT NULL
      AND (t.due_date - v_today_ist) <= 3
  LOOP
    v_days_diff := v_task.due_date - v_today_ist;
    v_due_label := to_char(v_task.due_date, 'FMDD FMMonth');
    v_submit_to := COALESCE(NULLIF(trim(v_task.assigned_to), ''), 'Class CR');

    IF v_days_diff > 0 THEN
      v_status := 'upcoming';
      v_days_label := CASE WHEN v_days_diff = 1 THEN '1 day' ELSE v_days_diff || ' days' END;
      v_student_title := v_task.name || ' — ' || v_days_label || ' remaining';
      v_student_msg := 'Your ' || v_task.name || ' submission is due on ' || v_due_label ||
        '. You have ' || v_days_label || ' remaining to submit your assignment.';
    ELSIF v_days_diff = 0 THEN
      v_status := 'due_today';
      v_student_title := v_task.name || ' — Due today';
      v_student_msg := 'Your ' || v_task.name || ' submission is due today. Please submit it as soon as possible.';
    ELSE
      v_status := 'overdue';
      v_overdue_days := ABS(v_days_diff);
      v_overdue_label := CASE WHEN v_overdue_days = 1 THEN '1 day' ELSE v_overdue_days || ' days' END;
      v_student_title := v_task.name || ' — Overdue by ' || v_overdue_label;
      v_student_msg := 'Your ' || v_task.name || ' submission was due on ' || v_due_label ||
        '. It is now overdue by ' || v_overdue_label || '. Please submit it immediately.';
    END IF;

    -- Resolve distinct department_classes assigned to this task
    FOR v_class IN
      SELECT DISTINCT
        dc.id,
        dc.department_id,
        dc.name,
        dc.assigned_roll_numbers
      FROM public.department_classes dc
      WHERE (
        dc.id = v_task.class_id
        OR (v_task.class_ids IS NOT NULL AND dc.id = ANY(v_task.class_ids))
        OR (
          v_task.class_ids IS NOT NULL
          AND EXISTS (
            SELECT 1
            FROM unnest(v_task.class_ids) AS cid_alias
            WHERE lower(trim(cid_alias)) = lower(trim(dc.name))
          )
        )
        OR (
          v_task.class_id IS NULL
          AND (v_task.class_ids IS NULL OR cardinality(v_task.class_ids) = 0)
          AND EXISTS (
            SELECT 1
            FROM public.cr_profiles cr
            WHERE cr.id = v_task.cr_id
              AND cr.department_id = dc.department_id
              AND upper(trim(cr.class_name)) = upper(trim(dc.name))
          )
        )
      )
    LOOP
      v_total_students := COALESCE(cardinality(v_class.assigned_roll_numbers), 0);
      IF v_total_students = 0 THEN
        CONTINUE;
      END IF;

      -- Bulk insert individual reminders ONLY for pending students in this class
      WITH class_rolls AS (
        SELECT DISTINCT trim(r) AS roll_no
        FROM unnest(v_class.assigned_roll_numbers) AS r
        WHERE trim(r) <> ''
      ),
      submitted_keys AS (
        SELECT DISTINCT public.normalize_roll_key(ts.roll_number) AS roll_key
        FROM public.task_submissions ts
        WHERE ts.task_id = v_task.id
          AND ts.submitted = true
          AND ts.status = 'completed'
      ),
      pending_rolls AS (
        SELECT cr.roll_no
        FROM class_rolls cr
        LEFT JOIN submitted_keys sk
          ON sk.roll_key = public.normalize_roll_key(cr.roll_no)
        WHERE sk.roll_key IS NULL
      )
      INSERT INTO public.notifications (
        recipient_type,
        notification_type,
        task_id,
        department_id,
        class_id,
        class_name,
        student_roll_number,
        title,
        message,
        metadata,
        scheduled_date,
        idempotency_key
      )
      SELECT
        'student',
        'due_reminder',
        v_task.id,
        v_class.department_id,
        v_class.id,
        v_class.name,
        pr.roll_no,
        v_student_title,
        v_student_msg,
        jsonb_build_object(
          'taskTitle', v_task.name,
          'dueDate', to_char(v_task.due_date, 'YYYY-MM-DD'),
          'dueDateLabel', v_due_label,
          'daysRemaining', v_days_diff,
          'status', v_status,
          'classId', v_class.id,
          'className', v_class.name,
          'subjectName', v_task.subject_name,
          'submissionRecipient', v_submit_to
        ),
        v_today_ist,
        'student_due:' || v_task.id || ':' || pr.roll_no || ':' || v_date_key
      FROM pending_rolls pr
      ON CONFLICT (idempotency_key) DO NOTHING;

      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_student_inserted := v_student_inserted + v_row_count;

      -- Calculate actual submitted & pending counts for this class
      SELECT count(*) INTO v_submitted_count
      FROM (
        SELECT DISTINCT trim(r) AS roll_no
        FROM unnest(v_class.assigned_roll_numbers) AS r
        WHERE trim(r) <> ''
      ) cr
      WHERE EXISTS (
        SELECT 1
        FROM public.task_submissions ts
        WHERE ts.task_id = v_task.id
          AND ts.submitted = true
          AND ts.status = 'completed'
          AND public.normalize_roll_key(ts.roll_number) = public.normalize_roll_key(cr.roll_no)
      );

      v_pending_count := GREATEST(0, v_total_students - v_submitted_count);

      -- Only notify authorized faculty if pending students remain
      IF v_pending_count > 0 THEN
        IF v_days_diff > 0 THEN
          v_faculty_title := v_task.name || ' — Pending Submissions';
          v_faculty_msg := v_pending_count ||
            CASE WHEN v_pending_count = 1 THEN ' student' ELSE ' students' END ||
            ' from ' || v_class.name || ' have not yet submitted the ' || v_task.name ||
            ' task. Due date: ' || v_due_label || '.';
        ELSIF v_days_diff = 0 THEN
          v_faculty_title := v_task.name || ' — Due Today (' || v_pending_count || ' Pending)';
          v_faculty_msg := v_pending_count ||
            CASE WHEN v_pending_count = 1 THEN ' student' ELSE ' students' END ||
            ' from ' || v_class.name || ' have not yet submitted the ' || v_task.name ||
            ' task. Due date: ' || v_due_label || '.';
        ELSE
          v_faculty_title := v_task.name || ' — Overdue by ' || v_overdue_label;
          v_faculty_msg := v_pending_count ||
            CASE WHEN v_pending_count = 1 THEN ' student' ELSE ' students' END ||
            ' from ' || v_class.name || ' have still not submitted the ' || v_task.name ||
            ' task. Due date: ' || v_due_label || '.';
        END IF;

        FOR v_faculty IN
          SELECT DISTINCT fp.id
          FROM public.faculty_profiles fp
          WHERE fp.is_active = true
            AND (
              fp.user_id = v_task.cr_id
              OR (
                v_task.subject_id IS NOT NULL
                AND EXISTS (
                  SELECT 1
                  FROM public.faculty_subject_assignments fsa
                  WHERE fsa.faculty_id = fp.id
                    AND fsa.subject_id = v_task.subject_id
                )
                AND EXISTS (
                  SELECT 1
                  FROM public.faculty_class_assignments fca
                  WHERE fca.faculty_id = fp.id
                    AND fca.class_id = v_class.id
                )
              )
            )
        LOOP
          INSERT INTO public.notifications (
            recipient_type,
            notification_type,
            task_id,
            department_id,
            class_id,
            class_name,
            faculty_id,
            title,
            message,
            metadata,
            scheduled_date,
            idempotency_key
          )
          VALUES (
            'faculty',
            'faculty_pending_summary',
            v_task.id,
            v_class.department_id,
            v_class.id,
            v_class.name,
            v_faculty.id,
            v_faculty_title,
            v_faculty_msg,
            jsonb_build_object(
              'taskTitle', v_task.name,
              'classId', v_class.id,
              'className', v_class.name,
              'subjectName', v_task.subject_name,
              'dueDate', to_char(v_task.due_date, 'YYYY-MM-DD'),
              'dueDateLabel', v_due_label,
              'totalStudents', v_total_students,
              'submittedCount', v_submitted_count,
              'pendingCount', v_pending_count,
              'daysRemaining', v_days_diff,
              'status', v_status
            ),
            v_today_ist,
            'faculty_due:' || v_faculty.id || ':' || v_task.id || ':' || v_class.id || ':' || v_date_key
          )
          ON CONFLICT (idempotency_key) DO NOTHING;

          GET DIAGNOSTICS v_row_count = ROW_COUNT;
          v_faculty_inserted := v_faculty_inserted + v_row_count;
        END LOOP;
      END IF;
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'processedDateIst', v_date_key,
    'deletedOldNotifications', v_deleted_count,
    'studentRemindersInserted', v_student_inserted,
    'facultySummariesInserted', v_faculty_inserted
  );
END;
$$;

-- 9. Schedule daily pg_cron job at 10:00 AM IST (04:30 UTC, since IST = UTC+5:30 with no DST)
DO $$
DECLARE
  v_existing_job_id bigint;
BEGIN
  SELECT jobid INTO v_existing_job_id
  FROM cron.job
  WHERE jobname = 'daily_notifications_10am_ist'
  LIMIT 1;

  IF v_existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(v_existing_job_id);
  END IF;

  PERFORM cron.schedule(
    'daily_notifications_10am_ist',
    '30 4 * * *',
    'SELECT public.process_daily_notifications();'
  );
END $$;
