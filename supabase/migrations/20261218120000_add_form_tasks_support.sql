-- ==============================================================================
-- Migration: Add Form-Based Task Submissions Support
-- Description: Extends tasks with response_type ('grid' | 'form') and
--              form_instructions, and extends task_submissions with
--              response_text and responded_at. Updates student RPCs to return
--              these fields while preserving all existing Grid task behaviour.
-- ==============================================================================

-- 1. Extend tasks table
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS response_type text NOT NULL DEFAULT 'grid';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.tasks'::regclass
      AND conname = 'tasks_response_type_check'
  ) THEN
    ALTER TABLE public.tasks
      ADD CONSTRAINT tasks_response_type_check CHECK (response_type IN ('grid', 'form'));
  END IF;
END $$;

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS form_instructions text;

CREATE INDEX IF NOT EXISTS idx_tasks_response_type
  ON public.tasks(response_type);

-- 2. Extend task_submissions table
ALTER TABLE public.task_submissions
  ADD COLUMN IF NOT EXISTS response_text text;

ALTER TABLE public.task_submissions
  ADD COLUMN IF NOT EXISTS responded_at timestamptz;

-- 3. Update get_student_dashboard_data RPC to include responseType, formInstructions, responseText, respondedAt
CREATE OR REPLACE FUNCTION public.get_student_dashboard_data(p_roll_number text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_clean_roll text;
  v_num_suffix int;
  v_canonical_roll text := NULL;
  v_class_name text := NULL;
  v_class_id text := NULL;
  v_department_id uuid := NULL;
  v_department_name text := NULL;
  v_section_id uuid := NULL;
  v_section_name text := NULL;
  v_cr_id uuid := NULL;
  v_matched boolean := false;
  v_cr RECORD;
  v_sp RECORD;
  v_st RECORD;
  v_subjects jsonb;
  v_tasks jsonb;
  v_submissions jsonb;
  v_cr_start int;
  v_cr_end int;
  v_cr_le_start int;
  v_cr_le_end int;
BEGIN
  IF p_roll_number IS NULL OR trim(p_roll_number) = '' THEN
    RETURN jsonb_build_object('found', false, 'error', 'Roll number is required.');
  END IF;

  v_clean_roll := upper(trim(p_roll_number));

  -- 1. Match against CR profiles first (authoritative class & roll config)
  FOR v_cr IN SELECT * FROM cr_profiles LOOP
    BEGIN
      v_cr_start := v_cr.starting_roll_no::int;
      v_cr_end := v_cr.ending_roll_no::int;
    EXCEPTION WHEN OTHERS THEN
      v_cr_start := NULL;
      v_cr_end := NULL;
    END;

    BEGIN
      v_cr_le_start := v_cr.le_starting_roll_no::int;
      v_cr_le_end := v_cr.le_ending_roll_no::int;
    EXCEPTION WHEN OTHERS THEN
      v_cr_le_start := NULL;
      v_cr_le_end := NULL;
    END;

    -- Match 1a: Regular prefix + suffix
    IF v_cr.dept_code IS NOT NULL AND v_clean_roll LIKE (upper(v_cr.dept_code) || '%') THEN
      BEGIN
        v_num_suffix := substring(v_clean_roll from (length(v_cr.dept_code) + 1))::int;
        IF v_cr_start IS NOT NULL AND v_cr_end IS NOT NULL AND v_num_suffix >= v_cr_start AND v_num_suffix <= v_cr_end THEN
          v_matched := true;
          v_canonical_roll := upper(v_cr.dept_code) || lpad(v_num_suffix::text, 3, '0');
          v_cr_id := v_cr.id;
          v_department_id := v_cr.department_id;
          v_section_id := v_cr.section_id;
          v_class_name := v_cr.class_name;
          EXIT;
        END IF;
      EXCEPTION WHEN OTHERS THEN
      END;
    END IF;

    -- Match 1b: Lateral entry prefix + suffix
    IF v_cr.le_dept_code IS NOT NULL AND v_clean_roll LIKE (upper(v_cr.le_dept_code) || '%') THEN
      BEGIN
        v_num_suffix := substring(v_clean_roll from (length(v_cr.le_dept_code) + 1))::int;
        IF v_cr_le_start IS NOT NULL AND v_cr_le_end IS NOT NULL AND v_num_suffix >= v_cr_le_start AND v_num_suffix <= v_cr_le_end THEN
          v_matched := true;
          v_canonical_roll := upper(v_cr.le_dept_code) || lpad(v_num_suffix::text, 3, '0');
          v_cr_id := v_cr.id;
          v_department_id := v_cr.department_id;
          v_section_id := v_cr.section_id;
          v_class_name := v_cr.class_name;
          EXIT;
        END IF;
      EXCEPTION WHEN OTHERS THEN
      END;
    END IF;

    -- Match 1c: Pure numeric input
    IF v_clean_roll ~ '^\d+$' THEN
      BEGIN
        v_num_suffix := v_clean_roll::int;
        IF v_cr_start IS NOT NULL AND v_cr_end IS NOT NULL AND v_num_suffix >= v_cr_start AND v_num_suffix <= v_cr_end THEN
          v_matched := true;
          IF v_cr.dept_code IS NOT NULL THEN
            v_canonical_roll := upper(v_cr.dept_code) || lpad(v_num_suffix::text, 3, '0');
          ELSE
            v_canonical_roll := v_num_suffix::text;
          END IF;
          v_cr_id := v_cr.id;
          v_department_id := v_cr.department_id;
          v_section_id := v_cr.section_id;
          v_class_name := v_cr.class_name;
          EXIT;
        END IF;
      EXCEPTION WHEN OTHERS THEN
      END;
    END IF;
  END LOOP;

  -- 2. Fallback to student_profiles
  IF NOT v_matched THEN
    SELECT * INTO v_sp FROM student_profiles
    WHERE upper(roll_number) = v_clean_roll
       OR upper(username) = v_clean_roll
    LIMIT 1;

    IF FOUND THEN
      v_matched := true;
      v_canonical_roll := COALESCE(v_sp.roll_number, v_clean_roll);
      v_class_name := v_sp.class_name;

      IF v_class_name IS NOT NULL THEN
        SELECT cr.id, cr.department_id, cr.section_id INTO v_cr_id, v_department_id, v_section_id
        FROM cr_profiles cr
        WHERE upper(cr.class_name) = upper(v_class_name)
        LIMIT 1;
      END IF;
    END IF;
  END IF;

  -- 3. Fallback to students table
  IF NOT v_matched THEN
    SELECT * INTO v_st FROM students WHERE upper(roll_number) = v_clean_roll LIMIT 1;
    IF FOUND THEN
      v_matched := true;
      v_canonical_roll := v_st.roll_number;
      v_class_id := v_st.class_id::text;
    END IF;
  ELSE
    SELECT class_id::text INTO v_class_id
    FROM students
    WHERE upper(roll_number) IN (v_clean_roll, upper(COALESCE(v_canonical_roll, v_clean_roll)))
    LIMIT 1;
  END IF;

  IF v_class_id IS NULL AND v_class_name IS NOT NULL AND v_department_id IS NOT NULL THEN
    SELECT id INTO v_class_id
    FROM department_classes
    WHERE department_id = v_department_id
      AND upper(name) = upper(v_class_name)
    LIMIT 1;
  END IF;

  IF NOT v_matched OR (v_department_id IS NULL AND v_class_name IS NULL) THEN
    RETURN jsonb_build_object(
      'found', false,
      'error', 'Student not found. Please check your roll number and try again.'
    );
  END IF;

  IF v_department_id IS NOT NULL THEN
    SELECT name INTO v_department_name FROM departments WHERE id = v_department_id;
  END IF;

  IF v_section_id IS NOT NULL THEN
    SELECT section_name INTO v_section_name FROM department_sections WHERE id = v_section_id;
  END IF;

  v_class_name := COALESCE(v_class_name, v_section_name);
  v_section_name := COALESCE(v_section_name, v_class_name);

  -- Fetch subjects for this department
  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', s.id,
      'departmentId', s.department_id,
      'name', s.name,
      'code', s.code,
      'createdAt', s.created_at,
      'updatedAt', s.updated_at
    ) ORDER BY s.name
  ), '[]'::jsonb) INTO v_subjects
  FROM subjects s
  WHERE s.department_id = v_department_id;

  -- Fetch tasks for this student's class and subjects
  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', t.id,
      'crId', t.cr_id,
      'name', t.name,
      'description', t.description,
      'dueDate', t.due_date,
      'assignedTo', COALESCE(NULLIF(trim(t.assigned_to), ''), 'Class CR'),
      'subjectId', t.subject_id,
      'subjectName', (SELECT s2.name FROM subjects s2 WHERE s2.id = t.subject_id),
      'classId', t.class_id,
      'classIds', t.class_ids,
      'responseType', COALESCE(t.response_type, 'grid'),
      'formInstructions', t.form_instructions,
      'integrationType', t.integration_type,
      'integrationUrl', t.integration_url,
      'createdAt', t.created_at,
      'updatedAt', t.updated_at
    ) ORDER BY t.due_date ASC NULLS LAST, t.created_at DESC
  ), '[]'::jsonb) INTO v_tasks
  FROM tasks t
  WHERE (
    (v_cr_id IS NOT NULL AND t.cr_id = v_cr_id)
    OR (
      t.subject_id IS NOT NULL
      AND t.subject_id IN (SELECT s3.id FROM subjects s3 WHERE s3.department_id = v_department_id)
      AND (
        (t.class_id IS NULL AND (t.class_ids IS NULL OR array_length(t.class_ids, 1) IS NULL))
        OR (v_class_id IS NOT NULL AND (t.class_id = v_class_id OR v_class_id = ANY(t.class_ids)))
        OR (v_section_id IS NOT NULL AND (t.class_id = v_section_id::text OR v_section_id::text = ANY(t.class_ids)))
      )
    )
    OR (t.subject_id IS NULL AND t.cr_id IN (
      SELECT cr2.id FROM cr_profiles cr2
      WHERE (v_section_id IS NOT NULL AND cr2.section_id = v_section_id)
         OR (v_class_name IS NOT NULL AND upper(cr2.class_name) = upper(v_class_name))
    ))
  );

  -- Fetch ONLY this student's actual completed submissions matching canonical or clean roll
  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', ts.id,
      'taskId', ts.task_id,
      'rollNumber', ts.roll_number,
      'status', ts.status,
      'submitted', ts.submitted,
      'submissionDate', ts.submission_date,
      'responseText', ts.response_text,
      'respondedAt', ts.responded_at,
      'createdAt', ts.created_at,
      'updatedAt', ts.updated_at
    )
  ), '[]'::jsonb) INTO v_submissions
  FROM task_submissions ts
  WHERE ts.submitted = true
    AND ts.status = 'completed'
    AND (ts.roll_number = v_canonical_roll OR ts.roll_number = v_clean_roll)
    AND ts.task_id IN (
      SELECT (elem->>'id')::uuid FROM jsonb_array_elements(v_tasks) elem
    );

  RETURN jsonb_build_object(
    'found', true,
    'student', jsonb_build_object(
      'rollNumber', v_canonical_roll,
      'departmentId', v_department_id,
      'departmentName', v_department_name,
      'sectionId', v_section_id,
      'sectionName', v_section_name,
      'className', v_class_name
    ),
    'subjects', v_subjects,
    'tasks', v_tasks,
    'submissions', v_submissions
  );
END;
$function$;

-- 4. Update get_student_task_details RPC to include responseType, formInstructions, responseText, respondedAt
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
