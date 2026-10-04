-- Add assigned_to column to tasks table safely
ALTER TABLE public.tasks 
ADD COLUMN IF NOT EXISTS assigned_to text DEFAULT NULL;

-- Update get_student_dashboard_data function to include assignedTo with 'Class CR' default
CREATE OR REPLACE FUNCTION public.get_student_dashboard_data(p_roll_number text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_clean_roll text;
  v_num_suffix int;
  v_canonical_roll text;
  v_class_name text := NULL;
  v_department_id uuid := NULL;
  v_department_name text := NULL;
  v_section_id uuid := NULL;
  v_section_name text := NULL;
  v_cr_id uuid := NULL;
  v_matched boolean := false;
  v_cr RECORD;
  v_sp RECORD;
  v_st RECORD;
  v_dept RECORD;
  v_subjects jsonb;
  v_tasks jsonb;
  v_submissions jsonb;
BEGIN
  IF p_roll_number IS NULL OR trim(p_roll_number) = '' THEN
    RETURN jsonb_build_object('found', false, 'error', 'Roll number is required.');
  END IF;

  v_clean_roll := upper(trim(p_roll_number));

  -- 1. Check student_profiles (exact match on roll_number or username, or matching numeric suffix)
  SELECT * INTO v_sp FROM student_profiles 
  WHERE upper(roll_number) = v_clean_roll 
     OR upper(username) = v_clean_roll 
     OR (v_clean_roll ~ '^\d+$' AND roll_number ~ (v_clean_roll || '$'))
  LIMIT 1;

  IF FOUND THEN
    v_matched := true;
    v_canonical_roll := COALESCE(v_sp.roll_number, v_clean_roll);
    v_class_name := v_sp.class_name;
  END IF;

  -- 2. Match against CR profiles
  FOR v_cr IN SELECT * FROM cr_profiles LOOP
    -- Match if clean roll equals class roll number with dept_code
    IF v_cr.dept_code IS NOT NULL AND v_clean_roll LIKE (upper(v_cr.dept_code) || '%') THEN
      BEGIN
        v_num_suffix := substring(v_clean_roll from (length(v_cr.dept_code) + 1))::int;
        IF v_num_suffix >= v_cr.starting_roll_no::int AND v_num_suffix <= v_cr.ending_roll_no::int THEN
          v_matched := true;
          IF v_canonical_roll IS NULL THEN
            v_canonical_roll := v_clean_roll;
          END IF;
          v_cr_id := v_cr.id;
          v_department_id := v_cr.department_id;
          v_section_id := v_cr.section_id;
          v_class_name := COALESCE(v_class_name, v_cr.class_name);
          EXIT;
        END IF;
      EXCEPTION WHEN OTHERS THEN
        -- ignore parsing error
      END;
    END IF;

    -- Match Lateral Entry
    IF v_cr.le_dept_code IS NOT NULL AND v_clean_roll LIKE (upper(v_cr.le_dept_code) || '%') THEN
      BEGIN
        v_num_suffix := substring(v_clean_roll from (length(v_cr.le_dept_code) + 1))::int;
        IF v_num_suffix >= v_cr.le_starting_roll_no::int AND v_num_suffix <= v_cr.le_ending_roll_no::int THEN
          v_matched := true;
          IF v_canonical_roll IS NULL THEN
            v_canonical_roll := v_clean_roll;
          END IF;
          v_cr_id := v_cr.id;
          v_department_id := v_cr.department_id;
          v_section_id := v_cr.section_id;
          v_class_name := COALESCE(v_class_name, v_cr.class_name);
          EXIT;
        END IF;
      EXCEPTION WHEN OTHERS THEN
        -- ignore parsing error
      END;
    END IF;

    -- Match numeric input (e.g. 123 or 96) against CR starting_roll_no and ending_roll_no
    IF v_clean_roll ~ '^\d+$' THEN
      BEGIN
        v_num_suffix := v_clean_roll::int;
        IF v_num_suffix >= v_cr.starting_roll_no::int AND v_num_suffix <= v_cr.ending_roll_no::int THEN
          v_matched := true;
          IF v_canonical_roll IS NULL THEN
            IF v_cr.dept_code IS NOT NULL THEN
              v_canonical_roll := upper(v_cr.dept_code) || lpad(v_clean_roll, GREATEST(3, length(v_clean_roll)), '0');
            ELSE
              v_canonical_roll := v_clean_roll;
            END IF;
          END IF;
          v_cr_id := v_cr.id;
          v_department_id := v_cr.department_id;
          v_section_id := v_cr.section_id;
          v_class_name := COALESCE(v_class_name, v_cr.class_name);
          EXIT;
        END IF;
      EXCEPTION WHEN OTHERS THEN
        -- ignore parsing error
      END;
    END IF;
  END LOOP;

  -- 3. If matched via student_profiles but CR/department wasn't found above, resolve department and section
  IF v_matched AND v_department_id IS NULL THEN
    -- Try matching class_name to department_sections
    SELECT ds.id, ds.department_id, ds.section_name INTO v_section_id, v_department_id, v_section_name
    FROM department_sections ds
    WHERE upper(ds.section_name) = upper(v_class_name)
    LIMIT 1;

    IF v_department_id IS NOT NULL THEN
      SELECT cr.id INTO v_cr_id FROM cr_profiles cr WHERE cr.section_id = v_section_id LIMIT 1;
    END IF;
  END IF;

  -- 4. Check students table if still not matched
  IF NOT v_matched THEN
    SELECT * INTO v_st FROM students WHERE upper(roll_number) = v_clean_roll LIMIT 1;
    IF FOUND THEN
      v_matched := true;
      v_canonical_roll := v_st.roll_number;
    END IF;
  END IF;

  -- If not matched anywhere, return not found error
  IF NOT v_matched OR (v_department_id IS NULL AND v_class_name IS NULL) THEN
    RETURN jsonb_build_object(
      'found', false, 
      'error', 'Student not found. Please check your roll number and try again.'
    );
  END IF;

  -- Resolve department name directly from departments table
  IF v_department_id IS NOT NULL THEN
    SELECT * INTO v_dept FROM departments WHERE id = v_department_id;
    IF FOUND THEN
      v_department_name := v_dept.name;
    END IF;
  END IF;

  -- Resolve section name directly from department_sections table if available
  IF v_section_id IS NOT NULL AND v_section_name IS NULL THEN
    SELECT section_name INTO v_section_name FROM department_sections WHERE id = v_section_id;
  END IF;

  -- Fallback class name to section name if class name was null
  v_class_name := COALESCE(v_class_name, v_section_name);
  v_section_name := COALESCE(v_section_name, v_class_name);

  -- Fetch subjects for this department (real database subjects only)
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

  -- Fetch tasks for this student's subjects/class (defaults to 'Class CR' if assigned_to is null or empty)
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
      'integrationType', t.integration_type,
      'integrationUrl', t.integration_url,
      'createdAt', t.created_at,
      'updatedAt', t.updated_at
    ) ORDER BY t.due_date ASC NULLS LAST, t.created_at DESC
  ), '[]'::jsonb) INTO v_tasks
  FROM tasks t
  WHERE (v_cr_id IS NOT NULL AND t.cr_id = v_cr_id)
     OR (t.subject_id IN (SELECT s3.id FROM subjects s3 WHERE s3.department_id = v_department_id));

  -- Fetch ONLY this student's submissions
  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', ts.id,
      'taskId', ts.task_id,
      'rollNumber', ts.roll_number,
      'status', ts.status,
      'submitted', ts.submitted,
      'submissionDate', ts.submission_date,
      'createdAt', ts.created_at,
      'updatedAt', ts.updated_at
    )
  ), '[]'::jsonb) INTO v_submissions
  FROM task_submissions ts
  WHERE ts.submitted = true
    AND (
      ts.roll_number = v_canonical_roll 
      OR ts.roll_number = v_clean_roll
      OR (v_canonical_roll IS NOT NULL AND ts.roll_number ~ (regexp_replace(v_canonical_roll, '^.*[A-Za-z]+0*', '') || '$'))
      OR (v_clean_roll ~ '^\d+$' AND ts.roll_number ~ (v_clean_roll || '$'))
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

-- Update get_student_task_details function to include assignedTo with 'Class CR' default
CREATE OR REPLACE FUNCTION public.get_student_task_details(p_task_id uuid, p_roll_number text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_task RECORD;
  v_cr RECORD;
  v_sub RECORD;
  v_clean_roll text := NULL;
  v_canonical_roll text := NULL;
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
  IF p_task_id IS NULL THEN
    RETURN jsonb_build_object('found', false, 'error', 'Task ID is required.');
  END IF;

  -- 1. Fetch task and subject details
  SELECT t.*, s.name as subject_name, s.code as subject_code
  INTO v_task
  FROM tasks t
  LEFT JOIN subjects s ON s.id = t.subject_id
  WHERE t.id = p_task_id;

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

  -- If total students couldn't be calculated from cr_profiles, check students table count
  IF v_total_students = 0 THEN
    SELECT count(*) INTO v_total_students FROM students;
  END IF;

  -- 3. Calculate task-specific submission statistics
  SELECT count(DISTINCT ts.roll_number) INTO v_submitted_count
  FROM task_submissions ts
  WHERE ts.task_id = p_task_id
    AND ts.submitted = true;

  v_pending_count := GREATEST(0, v_total_students - v_submitted_count);

  -- 4. Check current student's personal submission status for this task
  IF p_roll_number IS NOT NULL AND trim(p_roll_number) <> '' THEN
    v_clean_roll := upper(trim(p_roll_number));

    SELECT ts.submitted, ts.submission_date INTO v_sub
    FROM task_submissions ts
    WHERE ts.task_id = p_task_id
      AND ts.submitted = true
      AND (
        ts.roll_number = v_clean_roll
        OR (v_clean_roll ~ '^\d+$' AND ts.roll_number ~ (v_clean_roll || '$'))
        OR (ts.roll_number ~ '^\d+$' AND v_clean_roll ~ (ts.roll_number || '$'))
        OR ts.roll_number ~ (regexp_replace(v_clean_roll, '^.*[A-Za-z]+0*', '') || '$')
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
      'subjectName', v_subject_name,
      'subjectCode', v_subject_code,
      'className', v_class_name,
      'createdAt', v_task.created_at,
      'updatedAt', v_task.updated_at
    ),
    'studentStatus', jsonb_build_object(
      'isSubmitted', v_is_submitted,
      'submissionDate', v_submission_date
    ),
    'stats', jsonb_build_object(
      'totalStudents', v_total_students,
      'submittedCount', v_submitted_count,
      'pendingCount', v_pending_count
    )
  );
END;
$function$;
