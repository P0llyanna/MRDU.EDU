-- Migration: Fix Student Task Details Function Overload and Parameters
-- Resolves PGRST203 (function overloading ambiguity between uuid and text signatures)
-- Ensures a single canonical get_student_task_details(text, text) exists with default parameters

-- 1. Rename any legacy overloaded functions to avoid PostgREST PGRST203 ambiguity
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p 
    JOIN pg_namespace n ON n.oid = p.pronamespace 
    WHERE n.nspname = 'public' AND p.proname = 'get_student_task_details' AND p.proargtypes = '17002 25'::regtype[]
  ) THEN
    ALTER FUNCTION public.get_student_task_details(uuid, text) RENAME TO get_student_task_details_uuid_legacy;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_proc p 
    JOIN pg_namespace n ON n.oid = p.pronamespace 
    WHERE n.nspname = 'public' AND p.proname = 'record_task_submission' AND p.proargtypes = '2950 23 1082'::regtype[]
  ) THEN
    ALTER FUNCTION public.record_task_submission(uuid, integer, date) RENAME TO record_task_submission_legacy;
  END IF;
END $$;

-- 2. Create authoritative, single get_student_task_details function with text ID and optional roll number
CREATE OR REPLACE FUNCTION public.get_student_task_details(p_task_id text, p_roll_number text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_task RECORD;
  v_task_uuid uuid;
  v_cr RECORD;
  v_sub RECORD;
  v_clean_roll text := NULL;
  v_canonical_roll text := NULL;
  v_num_suffix int;
  v_total_students int := 0;
  v_start_num int;
  v_end_num int;
  v_le_start_num int;
  v_le_end_num int;
  v_submitted_count int := 0;
  v_pending_count int := 0;
  v_is_submitted boolean := false;
  v_submission_date text := NULL;
  v_class_name text := NULL;
  v_subject_name text := NULL;
  v_subject_code text := NULL;
BEGIN
  IF p_task_id IS NULL OR trim(p_task_id) = '' THEN
    RETURN jsonb_build_object('found', false, 'error', 'Task ID is required.');
  END IF;

  BEGIN
    v_task_uuid := trim(p_task_id)::uuid;
  EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('found', false, 'error', 'Task not found.');
  END;

  -- 1. Fetch task and subject details
  SELECT t.*, s.name as subject_name, s.code as subject_code
  INTO v_task
  FROM tasks t
  LEFT JOIN subjects s ON s.id = t.subject_id
  WHERE t.id = v_task_uuid;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('found', false, 'error', 'Task not found.');
  END IF;

  v_subject_name := v_task.subject_name;
  v_subject_code := v_task.subject_code;

  -- 2. Fetch CR profile to determine assigned class and student count scope
  IF v_task.cr_id IS NOT NULL THEN
    SELECT * INTO v_cr FROM cr_profiles WHERE id = v_task.cr_id;
    IF FOUND THEN
      v_class_name := v_cr.class_name;

      -- Calculate regular range count
      IF v_cr.starting_roll_no IS NOT NULL AND v_cr.ending_roll_no IS NOT NULL THEN
        BEGIN
          v_start_num := v_cr.starting_roll_no::int;
          v_end_num := v_cr.ending_roll_no::int;
          IF v_end_num >= v_start_num THEN
            v_total_students := v_total_students + (v_end_num - v_start_num + 1);
          END IF;
        EXCEPTION WHEN OTHERS THEN
        END;
      END IF;

      -- Calculate lateral entry range count
      IF v_cr.le_starting_roll_no IS NOT NULL AND v_cr.le_ending_roll_no IS NOT NULL THEN
        BEGIN
          v_le_start_num := v_cr.le_starting_roll_no::int;
          v_le_end_num := v_cr.le_ending_roll_no::int;
          IF v_le_end_num >= v_le_start_num THEN
            v_total_students := v_total_students + (v_le_end_num - v_le_start_num + 1);
          END IF;
        EXCEPTION WHEN OTHERS THEN
        END;
      END IF;
    END IF;
  END IF;

  -- Fallback if total students could not be calculated from cr_profiles
  IF v_total_students = 0 THEN
    SELECT count(*) INTO v_total_students FROM students;
  END IF;

  -- 3. Calculate task-specific submission statistics matching the exact CR class roster
  IF v_cr.dept_code IS NOT NULL AND v_start_num IS NOT NULL AND v_end_num IS NOT NULL THEN
    SELECT count(DISTINCT ts.roll_number) INTO v_submitted_count
    FROM task_submissions ts
    WHERE ts.task_id = v_task_uuid
      AND ts.submitted = true
      AND ts.status = 'completed'
      AND (
        -- Regular students matching CR roster: dept_code + numeric digits
        (
          ts.roll_number ~ ('^' || upper(v_cr.dept_code) || '\d+$')
          AND (substring(ts.roll_number from length(v_cr.dept_code) + 1))::int >= v_start_num
          AND (substring(ts.roll_number from length(v_cr.dept_code) + 1))::int <= v_end_num
        )
        -- Lateral Entry students matching CR roster: le_dept_code + numeric digits
        OR (
          v_cr.le_dept_code IS NOT NULL
          AND v_le_start_num IS NOT NULL
          AND v_le_end_num IS NOT NULL
          AND ts.roll_number ~ ('^' || upper(v_cr.le_dept_code) || '\d+$')
          AND (substring(ts.roll_number from length(v_cr.le_dept_code) + 1))::int >= v_le_start_num
          AND (substring(ts.roll_number from length(v_cr.le_dept_code) + 1))::int <= v_le_end_num
        )
      );
  ELSE
    SELECT count(DISTINCT ts.roll_number) INTO v_submitted_count
    FROM task_submissions ts
    WHERE ts.task_id = v_task_uuid
      AND ts.submitted = true
      AND ts.status = 'completed';
  END IF;

  v_pending_count := GREATEST(0, v_total_students - v_submitted_count);

  -- 4. Check current student's personal submission status for this task
  IF p_roll_number IS NOT NULL AND trim(p_roll_number) <> '' THEN
    v_clean_roll := upper(trim(p_roll_number));

    -- Derive canonical roll format
    IF v_cr.dept_code IS NOT NULL AND v_clean_roll ~ '^\d+$' THEN
      v_num_suffix := v_clean_roll::int;
      v_canonical_roll := upper(v_cr.dept_code) || lpad(v_num_suffix::text, 3, '0');
    ELSIF v_cr.dept_code IS NOT NULL AND v_clean_roll LIKE (upper(v_cr.dept_code) || '%') THEN
      BEGIN
        v_num_suffix := substring(v_clean_roll from (length(v_cr.dept_code) + 1))::int;
        v_canonical_roll := upper(v_cr.dept_code) || lpad(v_num_suffix::text, 3, '0');
      EXCEPTION WHEN OTHERS THEN
        v_canonical_roll := v_clean_roll;
      END;
    ELSIF v_cr.le_dept_code IS NOT NULL AND v_clean_roll LIKE (upper(v_cr.le_dept_code) || '%') THEN
      BEGIN
        v_num_suffix := substring(v_clean_roll from (length(v_cr.le_dept_code) + 1))::int;
        v_canonical_roll := upper(v_cr.le_dept_code) || lpad(v_num_suffix::text, 3, '0');
      EXCEPTION WHEN OTHERS THEN
        v_canonical_roll := v_clean_roll;
      END;
    ELSE
      v_canonical_roll := v_clean_roll;
    END IF;

    SELECT ts.submitted, ts.submission_date INTO v_sub
    FROM task_submissions ts
    WHERE ts.task_id = v_task_uuid
      AND ts.submitted = true
      AND ts.status = 'completed'
      AND (
        ts.roll_number = v_canonical_roll
        OR ts.roll_number = v_clean_roll
        OR (v_canonical_roll IS NOT NULL AND ts.roll_number ~ (regexp_replace(v_canonical_roll, '^.*[A-Za-z]+0*', '') || '$'))
        OR (v_clean_roll ~ '^\d+$' AND ts.roll_number ~ (v_clean_roll || '$'))
      )
    ORDER BY ts.submission_date DESC NULLS LAST, ts.created_at DESC
    LIMIT 1;

    IF FOUND THEN
      v_is_submitted := true;
      v_submission_date := v_sub.submission_date;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'task', jsonb_build_object(
      'id', v_task.id,
      'crId', v_task.cr_id,
      'name', v_task.name,
      'description', v_task.description,
      'dueDate', v_task.due_date,
      'assignedTo', COALESCE(NULLIF(trim(v_task.assigned_to), ''), 'Class CR'),
      'subjectId', v_task.subject_id,
      'subjectName', COALESCE(v_subject_name, 'Other'),
      'subjectCode', v_subject_code,
      'className', v_class_name,
      'createdAt', v_task.created_at,
      'updatedAt', v_task.updated_at
    ),
    'studentStatus', jsonb_build_object(
      'isSubmitted', v_is_submitted,
      'submissionDate', v_submission_date,
      'status', CASE WHEN v_is_submitted THEN 'submitted' ELSE 'pending' END
    ),
    'stats', jsonb_build_object(
      'totalStudents', v_total_students,
      'submittedCount', v_submitted_count,
      'pendingCount', v_pending_count
    )
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_student_task_details(text, text) TO anon, authenticated, service_role;
