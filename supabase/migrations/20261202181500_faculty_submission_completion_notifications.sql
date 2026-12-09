-- ============================================================================
-- Faculty Notifications for Task Submissions (Completion + Daily Reminders)
-- ============================================================================

-- 1. Allow 'faculty_all_submitted' notification type
ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_notification_type_check;

ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_notification_type_check
  CHECK (notification_type IN ('new_task', 'due_reminder', 'faculty_pending_summary', 'faculty_all_submitted'));

-- 2. Trigger function: notify responsible faculty when pending count transitions to 0
CREATE OR REPLACE FUNCTION public.check_and_notify_all_submitted()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_task RECORD;
  v_class RECORD;
  v_faculty RECORD;
  v_total_students integer;
  v_submitted_count integer;
  v_pending_count integer;
  v_due_label text;
  v_subject_name text;
  v_roll_key text;
BEGIN
  IF NEW.submitted IS NOT TRUE OR NEW.status <> 'completed' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.submitted IS TRUE AND OLD.status = 'completed' THEN
    RETURN NEW;
  END IF;

  v_roll_key := public.normalize_roll_key(NEW.roll_number);
  IF v_roll_key = '' THEN
    RETURN NEW;
  END IF;

  SELECT
    t.id,
    t.cr_id,
    t.name,
    t.due_date,
    t.subject_id,
    t.class_id,
    t.class_ids,
    s.name AS subject_name
  INTO v_task
  FROM public.tasks t
  LEFT JOIN public.subjects s ON s.id = t.subject_id
  WHERE t.id = NEW.task_id;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  v_subject_name := NULLIF(trim(v_task.subject_name), '');
  v_due_label := CASE
    WHEN v_task.due_date IS NOT NULL THEN to_char(v_task.due_date, 'FMDD FMMonth')
    ELSE NULL
  END;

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
    -- Only check classes that actually contain this submitted student
    IF NOT EXISTS (
      SELECT 1
      FROM unnest(v_class.assigned_roll_numbers) AS r
      WHERE public.normalize_roll_key(r) = v_roll_key
    ) THEN
      CONTINUE;
    END IF;

    SELECT count(DISTINCT trim(r)) INTO v_total_students
    FROM unnest(v_class.assigned_roll_numbers) AS r
    WHERE trim(r) <> '';

    IF v_total_students = 0 THEN
      CONTINUE;
    END IF;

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

    IF v_pending_count = 0 THEN
      FOR v_faculty IN
        SELECT DISTINCT fp.id, fp.name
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
          idempotency_key
        )
        VALUES (
          'faculty',
          'faculty_all_submitted',
          v_task.id,
          v_class.department_id,
          v_class.id,
          v_class.name,
          v_faculty.id,
          'All Students Have Submitted',
          'All ' || v_total_students || ' students of ' || v_class.name ||
            ' have successfully submitted the task "' || v_task.name || '".',
          jsonb_build_object(
            'taskTitle', v_task.name,
            'classId', v_class.id,
            'className', v_class.name,
            'subjectName', v_subject_name,
            'facultyName', v_faculty.name,
            'dueDate', CASE WHEN v_task.due_date IS NOT NULL THEN to_char(v_task.due_date, 'YYYY-MM-DD') ELSE NULL END,
            'dueDateLabel', v_due_label,
            'totalStudents', v_total_students,
            'submittedCount', v_submitted_count,
            'pendingCount', 0,
            'status', 'all_submitted',
            'statusLabel', 'All Submitted'
          ),
          'faculty_all_submitted:' || v_faculty.id || ':' || v_task.id || ':' || v_class.id
        )
        ON CONFLICT (idempotency_key) DO NOTHING;
      END LOOP;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_faculty_all_submitted ON public.task_submissions;
CREATE TRIGGER trg_notify_faculty_all_submitted
  AFTER INSERT OR UPDATE ON public.task_submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.check_and_notify_all_submitted();
