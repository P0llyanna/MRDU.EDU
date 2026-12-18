-- ==============================================================================
-- Migration: Return Canonical Roll Number in get_student_task_details
-- Description: Resolves the exact stored roll_number from students/cr_profiles
--              (including normalized fallback for unpadded inputs like 25EU05R179)
--              and returns studentStatus.rollNumber so TaskDashboardPage always
--              displays the authoritative database roll number.
-- ==============================================================================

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
  v_st_roll text := NULL;
  v_clean_roll text := NULL;
  v_canonical_roll text := NULL;
  v_num_suffix int;
  v_total_students int := 0;
  v_start_num int;
  v_end_num int;
  v_le_start_num int;
  v_le_end_num int;
  v_pad_len int := 3;
  v_le_pad_len int := 3;
  v_submitted_count int := 0;
  v_pending_count int := 0;
  v_is_submitted boolean := false;
  v_submission_date text := NULL;
  v_response_text text := NULL;
  v_responded_at timestamptz := NULL;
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

  IF v_task.cr_id IS NOT NULL THEN
    SELECT * INTO v_cr FROM cr_profiles WHERE id = v_task.cr_id;
    IF FOUND THEN
      v_class_name := v_cr.class_name;
      v_pad_len := GREATEST(
        3,
        COALESCE(length(trim(v_cr.starting_roll_no)), 0),
        COALESCE(length(trim(v_cr.ending_roll_no)), 0)
      );
      v_le_pad_len := GREATEST(
        3,
        COALESCE(length(trim(v_cr.le_starting_roll_no)), 0),
        COALESCE(length(trim(v_cr.le_ending_roll_no)), 0)
      );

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

  IF v_total_students = 0 THEN
    SELECT count(*) INTO v_total_students FROM students;
  END IF;

  IF v_cr.dept_code IS NOT NULL AND v_start_num IS NOT NULL AND v_end_num IS NOT NULL THEN
    SELECT count(DISTINCT ts.roll_number) INTO v_submitted_count
    FROM task_submissions ts
    WHERE ts.task_id = v_task_uuid
      AND ts.submitted = true
      AND ts.status = 'completed'
      AND (
        (
          ts.roll_number ~ ('^' || upper(v_cr.dept_code) || '\d+$')
          AND (substring(ts.roll_number from length(v_cr.dept_code) + 1))::int >= v_start_num
          AND (substring(ts.roll_number from length(v_cr.dept_code) + 1))::int <= v_end_num
        )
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

  IF p_roll_number IS NOT NULL AND trim(p_roll_number) <> '' THEN
    v_clean_roll := upper(trim(p_roll_number));

    IF v_cr.dept_code IS NOT NULL AND v_clean_roll ~ '^\d+$' THEN
      v_num_suffix := v_clean_roll::int;
      v_canonical_roll := upper(v_cr.dept_code) || lpad(v_num_suffix::text, v_pad_len, '0');
    ELSIF v_cr.dept_code IS NOT NULL AND v_clean_roll LIKE (upper(v_cr.dept_code) || '%') THEN
      BEGIN
        v_num_suffix := substring(v_clean_roll from (length(v_cr.dept_code) + 1))::int;
        v_canonical_roll := upper(v_cr.dept_code) || lpad(v_num_suffix::text, v_pad_len, '0');
      EXCEPTION WHEN OTHERS THEN
        v_canonical_roll := v_clean_roll;
      END;
    ELSIF v_cr.le_dept_code IS NOT NULL AND v_clean_roll LIKE (upper(v_cr.le_dept_code) || '%') THEN
      BEGIN
        v_num_suffix := substring(v_clean_roll from (length(v_cr.le_dept_code) + 1))::int;
        v_canonical_roll := upper(v_cr.le_dept_code) || lpad(v_num_suffix::text, v_le_pad_len, '0');
      EXCEPTION WHEN OTHERS THEN
        v_canonical_roll := v_clean_roll;
      END;
    ELSE
      v_canonical_roll := v_clean_roll;
    END IF;

    -- Resolve exact roll_number from students table (exact or normalized prefix+number)
    SELECT roll_number INTO v_st_roll
    FROM students
    WHERE upper(roll_number) IN (v_clean_roll, upper(COALESCE(v_canonical_roll, v_clean_roll)))
    LIMIT 1;

    IF NOT FOUND AND v_clean_roll ~ '^[A-Z0-9]*[A-Z]0*\d+$' THEN
      SELECT roll_number INTO v_st_roll
      FROM students
      WHERE regexp_replace(upper(roll_number), '^([A-Z0-9]*[A-Z])0*(\d+)$', '\1:\2')
          = regexp_replace(v_clean_roll, '^([A-Z0-9]*[A-Z])0*(\d+)$', '\1:\2')
      LIMIT 1;
    END IF;

    IF v_st_roll IS NOT NULL THEN
      v_canonical_roll := v_st_roll;
    END IF;

    SELECT ts.submitted, ts.submission_date, ts.response_text, ts.responded_at INTO v_sub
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
      v_response_text := v_sub.response_text;
      v_responded_at := v_sub.responded_at;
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
      'responseType', COALESCE(v_task.response_type, 'grid'),
      'formInstructions', v_task.form_instructions,
      'createdAt', v_task.created_at,
      'updatedAt', v_task.updated_at
    ),
    'studentStatus', jsonb_build_object(
      'rollNumber', v_canonical_roll,
      'isSubmitted', v_is_submitted,
      'submissionDate', v_submission_date,
      'responseText', v_response_text,
      'respondedAt', v_responded_at,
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

NOTIFY pgrst, 'reload schema';
