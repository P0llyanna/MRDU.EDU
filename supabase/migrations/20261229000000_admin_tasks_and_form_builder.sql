-- ==============================================================================
-- Migration: Admin Department/Year/Class Tasks, Class-Independent Submissions,
--            and Enhanced Form Builder + Auto-Graded Questions
-- ==============================================================================

-- 1. Decouple tasks.cr_id and add Admin / Department / Form Builder columns
DO $$
DECLARE
  fk_rec RECORD;
BEGIN
  FOR fk_rec IN
    SELECT tc.constraint_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
     AND tc.table_schema = kcu.table_schema
    WHERE tc.table_schema = 'public'
      AND tc.table_name = 'tasks'
      AND tc.constraint_type = 'FOREIGN KEY'
      AND kcu.column_name = 'cr_id'
  LOOP
    EXECUTE format('ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS %I', fk_rec.constraint_name);
  END LOOP;
END $$;

ALTER TABLE public.tasks
  ALTER COLUMN cr_id DROP NOT NULL;

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS department_id uuid REFERENCES public.departments(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS year_id text,
  ADD COLUMN IF NOT EXISTS created_by_role text NOT NULL DEFAULT 'cr',
  ADD COLUMN IF NOT EXISTS created_by_admin_id uuid,
  ADD COLUMN IF NOT EXISTS created_by_faculty_id uuid REFERENCES public.faculty_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS task_group_id uuid,
  ADD COLUMN IF NOT EXISTS form_schema jsonb,
  ADD COLUMN IF NOT EXISTS form_answer_keys jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.tasks'::regclass
      AND conname = 'tasks_created_by_role_check'
  ) THEN
    ALTER TABLE public.tasks
      ADD CONSTRAINT tasks_created_by_role_check CHECK (created_by_role IN ('admin', 'faculty', 'cr'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tasks_department_id ON public.tasks(department_id);
CREATE INDEX IF NOT EXISTS idx_tasks_year_id ON public.tasks(year_id);
CREATE INDEX IF NOT EXISTS idx_tasks_created_by_role ON public.tasks(created_by_role);
CREATE INDEX IF NOT EXISTS idx_tasks_task_group_id ON public.tasks(task_group_id);
CREATE INDEX IF NOT EXISTS idx_tasks_created_by_faculty_id ON public.tasks(created_by_faculty_id);

-- 2. Extend task_submissions for class-independent tracking & structured form answers
ALTER TABLE public.task_submissions
  ADD COLUMN IF NOT EXISTS class_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS form_answers jsonb,
  ADD COLUMN IF NOT EXISTS form_evaluation jsonb;

ALTER TABLE public.task_submissions
  DROP CONSTRAINT IF EXISTS task_submissions_task_id_roll_number_key;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.task_submissions'::regclass
      AND conname = 'task_submissions_task_roll_class_key'
  ) THEN
    ALTER TABLE public.task_submissions
      ADD CONSTRAINT task_submissions_task_roll_class_key UNIQUE (task_id, roll_number, class_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_task_submissions_task_class
  ON public.task_submissions(task_id, class_id);

-- 3. Update record_task_submission RPC to use new composite unique key
DROP FUNCTION IF EXISTS public.record_task_submission(uuid, text, text);
CREATE OR REPLACE FUNCTION public.record_task_submission(
  p_task_id uuid,
  p_roll_number text,
  p_submission_date text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_existing RECORD;
  v_date date;
BEGIN
  v_date := COALESCE(NULLIF(trim(p_submission_date), '')::date, CURRENT_DATE);

  SELECT submitted, submission_date INTO v_existing
  FROM public.task_submissions
  WHERE task_id = p_task_id
    AND roll_number = p_roll_number
    AND class_id = ''
  LIMIT 1;

  IF FOUND AND v_existing.submitted THEN
    RETURN jsonb_build_object(
      'submitted', true,
      'submissionDate', COALESCE(v_existing.submission_date::text, v_date::text),
      'alreadySubmitted', true
    );
  END IF;

  INSERT INTO public.task_submissions (task_id, roll_number, class_id, status, submitted, submission_date, updated_at)
  VALUES (p_task_id, p_roll_number, '', 'completed', true, v_date, now())
  ON CONFLICT (task_id, roll_number, class_id) DO UPDATE
    SET status = 'completed',
        submitted = true,
        submission_date = EXCLUDED.submission_date,
        updated_at = now();

  RETURN jsonb_build_object(
    'submitted', true,
    'submissionDate', v_date::text,
    'alreadySubmitted', false
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_task_submission_for_class(
  p_task_id uuid,
  p_roll_number text,
  p_submission_date text,
  p_class_id text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_existing RECORD;
  v_date date;
  v_clean_class_id text;
BEGIN
  v_date := COALESCE(NULLIF(trim(p_submission_date), '')::date, CURRENT_DATE);
  v_clean_class_id := COALESCE(trim(p_class_id), '');

  SELECT submitted, submission_date INTO v_existing
  FROM public.task_submissions
  WHERE task_id = p_task_id
    AND roll_number = p_roll_number
    AND class_id = v_clean_class_id
  LIMIT 1;

  IF FOUND AND v_existing.submitted THEN
    RETURN jsonb_build_object(
      'submitted', true,
      'submissionDate', COALESCE(v_existing.submission_date::text, v_date::text),
      'alreadySubmitted', true
    );
  END IF;

  INSERT INTO public.task_submissions (task_id, roll_number, class_id, status, submitted, submission_date, updated_at)
  VALUES (p_task_id, p_roll_number, v_clean_class_id, 'completed', true, v_date, now())
  ON CONFLICT (task_id, roll_number, class_id) DO UPDATE
    SET status = 'completed',
        submitted = true,
        submission_date = EXCLUDED.submission_date,
        updated_at = now();

  RETURN jsonb_build_object(
    'submitted', true,
    'submissionDate', v_date::text,
    'alreadySubmitted', false
  );
END;
$function$;

-- 4. Update get_student_dashboard_data RPC
--    - Supports Admin-created tasks scoped by department_id + class_ids
--    - Returns formSchema (NEVER form_answer_keys)
--    - Scopes submissions by student's class_id (or legacy '')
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
      IF v_department_id IS NULL THEN
        v_department_id := v_st.department_id;
      END IF;
    END IF;
  ELSE
    SELECT roll_number, class_id::text, name, department_id INTO v_st
    FROM students
    WHERE upper(roll_number) IN (v_clean_roll, upper(COALESCE(v_canonical_roll, v_clean_roll)))
    LIMIT 1;

    IF FOUND THEN
      v_canonical_roll := v_st.roll_number;
      v_class_id := v_st.class_id;
      v_student_name := NULLIF(trim(v_st.name), '');
      IF v_department_id IS NULL THEN
        v_department_id := v_st.department_id;
      END IF;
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
      'assignedTo', COALESCE(NULLIF(trim(t.assigned_to), ''), CASE WHEN t.created_by_role = 'admin' THEN 'Admin' ELSE 'Class CR' END),
      'subjectId', t.subject_id,
      'subjectName', (SELECT s2.name FROM subjects s2 WHERE s2.id = t.subject_id),
      'classId', t.class_id,
      'classIds', t.class_ids,
      'departmentId', t.department_id,
      'yearId', t.year_id,
      'createdByRole', COALESCE(t.created_by_role, 'cr'),
      'responseType', COALESCE(t.response_type, 'grid'),
      'formInstructions', t.form_instructions,
      'formSchema', t.form_schema,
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
      t.department_id = v_department_id
      AND (
        (t.class_id IS NULL AND (t.class_ids IS NULL OR array_length(t.class_ids, 1) IS NULL))
        OR (v_class_id IS NOT NULL AND (t.class_id = v_class_id OR v_class_id = ANY(t.class_ids)))
        OR (v_section_id IS NOT NULL AND (t.class_id = v_section_id::text OR v_section_id::text = ANY(t.class_ids)))
      )
    )
    OR (
      t.subject_id IS NOT NULL
      AND t.subject_id IN (SELECT s3.id FROM subjects s3 WHERE s3.department_id = v_department_id)
      AND (
        (t.class_id IS NULL AND (t.class_ids IS NULL OR array_length(t.class_ids, 1) IS NULL))
        OR (v_class_id IS NOT NULL AND (t.class_id = v_class_id OR v_class_id = ANY(t.class_ids)))
        OR (v_section_id IS NOT NULL AND (t.class_id = v_section_id::text OR v_section_id::text = ANY(t.class_ids)))
      )
    )
    OR (t.subject_id IS NULL AND t.cr_id IS NOT NULL AND t.cr_id IN (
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
      'classId', ts.class_id,
      'status', ts.status,
      'submitted', ts.submitted,
      'submissionDate', ts.submission_date,
      'responseText', ts.response_text,
      'formAnswers', ts.form_answers,
      'formEvaluation', ts.form_evaluation,
      'respondedAt', ts.responded_at,
      'createdAt', ts.created_at,
      'updatedAt', ts.updated_at
    )
  ), '[]'::jsonb) INTO v_submissions
  FROM task_submissions ts
  WHERE ts.submitted = true
    AND ts.status = 'completed'
    AND (ts.roll_number = v_canonical_roll OR ts.roll_number = v_clean_roll)
    AND (
      ts.class_id = ''
      OR (v_class_id IS NOT NULL AND ts.class_id = v_class_id)
      OR (v_section_id IS NOT NULL AND ts.class_id = v_section_id::text)
    )
    AND ts.task_id IN (
      SELECT (elem->>'id')::uuid FROM jsonb_array_elements(v_tasks) elem
    );

  RETURN jsonb_build_object(
    'found', true,
    'student', jsonb_build_object(
      'rollNumber', v_canonical_roll,
      'name', v_student_name,
      'classId', v_class_id,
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

-- 5. Update get_student_task_details RPC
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
  v_student_class_id text := NULL;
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
  v_form_answers jsonb := NULL;
  v_form_evaluation jsonb := NULL;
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

  IF p_roll_number IS NOT NULL AND trim(p_roll_number) <> '' THEN
    v_clean_roll := upper(trim(p_roll_number));

    SELECT roll_number, class_id::text INTO v_st_roll, v_student_class_id
    FROM students
    WHERE upper(roll_number) = v_clean_roll
    LIMIT 1;

    IF NOT FOUND AND v_clean_roll ~ '^[A-Z0-9]*[A-Z]0*\d+$' THEN
      SELECT roll_number, class_id::text INTO v_st_roll, v_student_class_id
      FROM students
      WHERE regexp_replace(upper(roll_number), '^([A-Z0-9]*[A-Z])0*(\d+)$', '\1:\2')
          = regexp_replace(v_clean_roll, '^([A-Z0-9]*[A-Z])0*(\d+)$', '\1:\2')
      LIMIT 1;
    END IF;
  END IF;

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
  ELSIF v_student_class_id IS NOT NULL THEN
    SELECT name, student_count INTO v_class_name, v_total_students
    FROM department_classes
    WHERE id = v_student_class_id
    LIMIT 1;
  END IF;

  IF COALESCE(v_total_students, 0) = 0 THEN
    IF v_student_class_id IS NOT NULL THEN
      SELECT count(*) INTO v_total_students FROM students WHERE class_id::text = v_student_class_id;
    ELSE
      SELECT count(*) INTO v_total_students FROM students;
    END IF;
  END IF;

  IF v_student_class_id IS NOT NULL AND v_task.cr_id IS NULL THEN
    SELECT count(DISTINCT ts.roll_number) INTO v_submitted_count
    FROM task_submissions ts
    WHERE ts.task_id = v_task_uuid
      AND ts.submitted = true
      AND ts.status = 'completed'
      AND (ts.class_id = v_student_class_id OR ts.class_id = '');
  ELSIF v_cr.dept_code IS NOT NULL AND v_start_num IS NOT NULL AND v_end_num IS NOT NULL THEN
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

  v_pending_count := GREATEST(0, COALESCE(v_total_students, 0) - v_submitted_count);

  IF v_clean_roll IS NOT NULL THEN
    IF v_st_roll IS NOT NULL THEN
      v_canonical_roll := v_st_roll;
    ELSIF v_cr.dept_code IS NOT NULL AND v_clean_roll ~ '^\d+$' THEN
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

    SELECT ts.submitted, ts.submission_date, ts.response_text, ts.form_answers, ts.form_evaluation, ts.responded_at INTO v_sub
    FROM task_submissions ts
    WHERE ts.task_id = v_task_uuid
      AND ts.submitted = true
      AND ts.status = 'completed'
      AND (
        ts.class_id = ''
        OR (v_student_class_id IS NOT NULL AND ts.class_id = v_student_class_id)
      )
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
      v_form_answers := v_sub.form_answers;
      v_form_evaluation := v_sub.form_evaluation;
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
      'assignedTo', COALESCE(NULLIF(trim(v_task.assigned_to), ''), CASE WHEN v_task.created_by_role = 'admin' THEN 'Admin' ELSE 'Class CR' END),
      'subjectId', v_task.subject_id,
      'subjectName', v_subject_name,
      'subjectCode', v_subject_code,
      'className', v_class_name,
      'departmentId', v_task.department_id,
      'yearId', v_task.year_id,
      'createdByRole', COALESCE(v_task.created_by_role, 'cr'),
      'responseType', COALESCE(v_task.response_type, 'grid'),
      'formInstructions', v_task.form_instructions,
      'formSchema', v_task.form_schema,
      'createdAt', v_task.created_at,
      'updatedAt', v_task.updated_at
    ),
    'studentStatus', jsonb_build_object(
      'rollNumber', v_canonical_roll,
      'isSubmitted', v_is_submitted,
      'submissionDate', v_submission_date,
      'responseText', v_response_text,
      'formAnswers', v_form_answers,
      'formEvaluation', v_form_evaluation,
      'respondedAt', v_responded_at,
      'status', CASE
        WHEN v_is_submitted THEN 'submitted'
        WHEN v_task.due_date IS NOT NULL AND v_task.due_date < CURRENT_DATE THEN 'overdue'
        ELSE 'pending'
      END
    ),
    'stats', jsonb_build_object(
      'totalStudents', COALESCE(v_total_students, 0),
      'submittedCount', v_submitted_count,
      'pendingCount', v_pending_count
    )
  );
END;
$function$;
