-- ==============================================================================
-- Migration: Include Student Name in get_student_dashboard_data RPC
-- Description: Updates get_student_dashboard_data to select the student's
--              assigned name from public.students and return it in the
--              'student' JSONB payload (NULL when unassigned).
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.get_student_dashboard_data(p_roll_number text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_clean_roll text;
  v_num_suffix int;
  v_canonical_roll text := NULL;
  v_student_name text := NULL;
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
  v_pad_len int;
  v_le_pad_len int;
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

    -- Match 1a: Regular prefix + suffix
    IF v_cr.dept_code IS NOT NULL AND v_clean_roll LIKE (upper(v_cr.dept_code) || '%') THEN
      BEGIN
        v_num_suffix := substring(v_clean_roll from (length(v_cr.dept_code) + 1))::int;
        IF v_cr_start IS NOT NULL AND v_cr_end IS NOT NULL AND v_num_suffix >= v_cr_start AND v_num_suffix <= v_cr_end THEN
          v_matched := true;
          v_canonical_roll := upper(v_cr.dept_code) || lpad(v_num_suffix::text, v_pad_len, '0');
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
          v_canonical_roll := upper(v_cr.le_dept_code) || lpad(v_num_suffix::text, v_le_pad_len, '0');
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
            v_canonical_roll := upper(v_cr.dept_code) || lpad(v_num_suffix::text, v_pad_len, '0');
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

  -- 3. Resolve exact stored roll_number, name & class_id from students table
  IF NOT v_matched THEN
    SELECT * INTO v_st FROM students WHERE upper(roll_number) = v_clean_roll LIMIT 1;
    IF FOUND THEN
      v_matched := true;
      v_canonical_roll := v_st.roll_number;
      v_class_id := v_st.class_id::text;
      v_student_name := NULLIF(trim(v_st.name), '');
    END IF;
  ELSE
    SELECT roll_number, class_id::text, name INTO v_st
    FROM students
    WHERE upper(roll_number) IN (v_clean_roll, upper(COALESCE(v_canonical_roll, v_clean_roll)))
    LIMIT 1;

    IF FOUND THEN
      v_canonical_roll := v_st.roll_number;
      v_class_id := v_st.class_id;
      v_student_name := NULLIF(trim(v_st.name), '');
    END IF;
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
      'name', v_student_name,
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
