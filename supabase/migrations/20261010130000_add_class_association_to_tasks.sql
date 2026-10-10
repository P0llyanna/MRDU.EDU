-- ==============================================================================
-- Migration: Add Class Association to Tasks and Class-Scoped Coursework
-- Description: Adds class_id and class_ids columns to tasks table for
--              class-level coursework targeting by Faculty and CR.
-- ==============================================================================

-- 1. Add class_id and class_ids columns to tasks table
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'tasks' AND column_name = 'class_id'
  ) THEN
    ALTER TABLE public.tasks ADD COLUMN class_id TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'tasks' AND column_name = 'class_ids'
  ) THEN
    ALTER TABLE public.tasks ADD COLUMN class_ids TEXT[];
  END IF;
END $$;

-- 2. Create index for fast lookups by class_id
CREATE INDEX IF NOT EXISTS idx_tasks_class_id ON public.tasks(class_id);

-- 3. Update get_student_dashboard_data to filter coursework by class_id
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
  v_class_id text := NULL;
  v_department_id uuid := NULL;
  v_department_name text := NULL;
  v_section_id uuid := NULL;
  v_section_name text := NULL;
  v_cr_id uuid := NULL;
  v_matched boolean := false;
  v_cr RECORD;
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

  -- 1. Match against CR profiles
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

  -- 2. Check students table if still not matched
  IF NOT v_matched THEN
    SELECT * INTO v_st FROM students WHERE upper(roll_number) = v_clean_roll LIMIT 1;
    IF FOUND THEN
      v_matched := true;
      v_canonical_roll := v_st.roll_number;
      v_class_id := v_st.class_id::text;
    END IF;
  ELSE
    SELECT class_id::text INTO v_class_id FROM students WHERE upper(roll_number) = v_canonical_roll LIMIT 1;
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

  -- Ensure v_cr_id is resolved for this class/section
  IF v_cr_id IS NULL THEN
    IF v_section_id IS NOT NULL THEN
      SELECT cr.id INTO v_cr_id FROM cr_profiles cr WHERE cr.section_id = v_section_id LIMIT 1;
    ELSIF v_class_name IS NOT NULL THEN
      SELECT cr.id INTO v_cr_id FROM cr_profiles cr WHERE upper(cr.class_name) = upper(v_class_name) LIMIT 1;
    END IF;
  END IF;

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

  -- Fetch tasks for this student's subjects and general tasks for their class
  -- Scoped to tasks assigned to their class, tasks created by their CR, or legacy tasks without class scoping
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
      'integrationType', t.integration_type,
      'integrationUrl', t.integration_url,
      'createdAt', t.created_at,
      'updatedAt', t.updated_at
    ) ORDER BY t.due_date ASC NULLS LAST, t.created_at DESC
  ), '[]'::jsonb) INTO v_tasks
  FROM tasks t
  WHERE (
    -- Tasks created by their CR
    (v_cr_id IS NOT NULL AND t.cr_id = v_cr_id)
    -- Or coursework for their subjects where class matches or is legacy
    OR (
      t.subject_id IS NOT NULL 
      AND t.subject_id IN (SELECT s3.id FROM subjects s3 WHERE s3.department_id = v_department_id)
      AND (
        (t.class_id IS NULL AND (t.class_ids IS NULL OR array_length(t.class_ids, 1) IS NULL))
        OR (v_class_id IS NOT NULL AND (t.class_id = v_class_id OR v_class_id = ANY(t.class_ids)))
        OR (v_section_id IS NOT NULL AND (t.class_id = v_section_id::text OR v_section_id::text = ANY(t.class_ids)))
      )
    )
  );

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
