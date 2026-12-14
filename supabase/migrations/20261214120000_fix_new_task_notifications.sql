-- ============================================================================
-- Fix & Harden Class-Level Student Notification on New Task Creation
-- ============================================================================
-- 1. Use title 'New Task Available'
-- 2. Treat 'No assigned' as 'Class CR' in submissionRecipient
-- 3. Scope class name fallback to creator/subject department_id to prevent
--    cross-department name collisions
-- 4. Isolate per-class faculty name resolution inside the class loop
-- ============================================================================

CREATE OR REPLACE FUNCTION public.notify_class_on_new_task()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_subject_name text;
  v_subject_dept_id uuid;
  v_creator_dept_id uuid;
  v_base_faculty_name text;
  v_resolved_faculty_name text;
  v_faculty_id uuid;
  v_due_label text;
  v_submit_to text;
  v_description text;
  v_message text;
  v_class RECORD;
  v_matched_any boolean := false;
BEGIN
  -- 1. Resolve subject name & department if subject_id is present
  IF NEW.subject_id IS NOT NULL THEN
    SELECT NULLIF(trim(s.name), ''), s.department_id
    INTO v_subject_name, v_subject_dept_id
    FROM public.subjects s
    WHERE s.id = NEW.subject_id;
  END IF;

  -- 2. Format deadline as "DD Month YYYY" (e.g. "10 December 2026")
  v_due_label := CASE
    WHEN NEW.due_date IS NOT NULL THEN to_char(NEW.due_date, 'FMDD FMMonth YYYY')
    ELSE NULL
  END;

  v_submit_to := CASE
    WHEN NEW.assigned_to IS NULL OR trim(NEW.assigned_to) = '' OR lower(trim(NEW.assigned_to)) = 'no assigned'
      THEN 'Class CR'
    ELSE trim(NEW.assigned_to)
  END;
  v_description := NULLIF(trim(NEW.description), '');

  -- 3. Resolve creator/faculty identity and department from actual database records
  SELECT fp.id, fp.name INTO v_faculty_id, v_base_faculty_name
  FROM public.faculty_profiles fp
  WHERE fp.user_id = NEW.cr_id
    AND fp.is_active = true
  LIMIT 1;

  IF v_faculty_id IS NOT NULL THEN
    SELECT COALESCE(v_subject_dept_id, fda.department_id)
    INTO v_creator_dept_id
    FROM public.faculty_department_assignments fda
    WHERE fda.faculty_id = v_faculty_id
    LIMIT 1;
    v_creator_dept_id := COALESCE(v_creator_dept_id, v_subject_dept_id);
  ELSE
    SELECT COALESCE(v_subject_dept_id, cr.department_id)
    INTO v_creator_dept_id
    FROM public.cr_profiles cr
    WHERE cr.id = NEW.cr_id
    LIMIT 1;
  END IF;

  -- 4. Build concise message
  IF v_subject_name IS NOT NULL AND v_due_label IS NOT NULL THEN
    v_message := 'A new task, ' || NEW.name || ', has been created for ' || v_subject_name ||
      '. Please submit it before ' || v_due_label || '.';
  ELSIF v_subject_name IS NOT NULL THEN
    v_message := 'A new task, ' || NEW.name || ', has been created for ' || v_subject_name || '.';
  ELSIF v_due_label IS NOT NULL THEN
    v_message := 'A new task, ' || NEW.name || ', has been created. Please submit it before ' || v_due_label || '.';
  ELSE
    v_message := 'A new task, ' || NEW.name || ', has been created.';
  END IF;

  -- 5a. Primary match: exact department_classes.id from NEW.class_id or NEW.class_ids
  FOR v_class IN
    SELECT DISTINCT
      dc.id,
      dc.department_id,
      dc.name
    FROM public.department_classes dc
    WHERE dc.id = NEW.class_id
       OR (NEW.class_ids IS NOT NULL AND dc.id = ANY(NEW.class_ids))
  LOOP
    v_matched_any := true;
    v_resolved_faculty_name := v_base_faculty_name;

    IF v_resolved_faculty_name IS NULL AND NEW.subject_id IS NOT NULL THEN
      SELECT fp.name INTO v_resolved_faculty_name
      FROM public.faculty_profiles fp
      WHERE fp.is_active = true
        AND EXISTS (
          SELECT 1 FROM public.faculty_subject_assignments fsa
          WHERE fsa.faculty_id = fp.id AND fsa.subject_id = NEW.subject_id
        )
        AND EXISTS (
          SELECT 1 FROM public.faculty_class_assignments fca
          WHERE fca.faculty_id = fp.id AND fca.class_id = v_class.id
        )
      ORDER BY fp.name ASC
      LIMIT 1;
    END IF;

    IF v_resolved_faculty_name IS NULL THEN
      SELECT cr.name INTO v_resolved_faculty_name
      FROM public.cr_profiles cr
      WHERE cr.id = NEW.cr_id
      LIMIT 1;
    END IF;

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
      'class',
      'new_task',
      NEW.id,
      v_class.department_id,
      v_class.id,
      v_class.name,
      v_faculty_id,
      'New Task Available',
      v_message,
      jsonb_build_object(
        'taskTitle', NEW.name,
        'dueDate', CASE WHEN NEW.due_date IS NOT NULL THEN to_char(NEW.due_date, 'YYYY-MM-DD') ELSE NULL END,
        'dueDateLabel', COALESCE(v_due_label, 'No due date'),
        'description', v_description,
        'facultyName', v_resolved_faculty_name,
        'submissionRecipient', v_submit_to,
        'subjectName', v_subject_name,
        'classId', v_class.id,
        'className', v_class.name
      ),
      'new_task:' || NEW.id || ':' || v_class.id
    )
    ON CONFLICT (idempotency_key) DO NOTHING;
  END LOOP;

  -- 5b. Fallback match (only if no class ID matched): scoped by creator/subject department_id
  IF NOT v_matched_any THEN
    FOR v_class IN
      SELECT DISTINCT
        dc.id,
        dc.department_id,
        dc.name
      FROM public.department_classes dc
      WHERE (
        NEW.class_ids IS NOT NULL
        AND cardinality(NEW.class_ids) > 0
        AND v_creator_dept_id IS NOT NULL
        AND dc.department_id = v_creator_dept_id
        AND EXISTS (
          SELECT 1
          FROM unnest(NEW.class_ids) AS cid_alias
          WHERE lower(trim(cid_alias)) = lower(trim(dc.name))
        )
      )
      OR (
        NEW.class_id IS NULL
        AND (NEW.class_ids IS NULL OR cardinality(NEW.class_ids) = 0)
        AND EXISTS (
          SELECT 1
          FROM public.cr_profiles cr
          WHERE cr.id = NEW.cr_id
            AND cr.department_id = dc.department_id
            AND upper(trim(cr.class_name)) = upper(trim(dc.name))
        )
      )
    LOOP
      v_resolved_faculty_name := v_base_faculty_name;

      IF v_resolved_faculty_name IS NULL AND NEW.subject_id IS NOT NULL THEN
        SELECT fp.name INTO v_resolved_faculty_name
        FROM public.faculty_profiles fp
        WHERE fp.is_active = true
          AND EXISTS (
            SELECT 1 FROM public.faculty_subject_assignments fsa
            WHERE fsa.faculty_id = fp.id AND fsa.subject_id = NEW.subject_id
          )
          AND EXISTS (
            SELECT 1 FROM public.faculty_class_assignments fca
            WHERE fca.faculty_id = fp.id AND fca.class_id = v_class.id
          )
        ORDER BY fp.name ASC
        LIMIT 1;
      END IF;

      IF v_resolved_faculty_name IS NULL THEN
        SELECT cr.name INTO v_resolved_faculty_name
        FROM public.cr_profiles cr
        WHERE cr.id = NEW.cr_id
        LIMIT 1;
      END IF;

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
        'class',
        'new_task',
        NEW.id,
        v_class.department_id,
        v_class.id,
        v_class.name,
        v_faculty_id,
        'New Task Available',
        v_message,
        jsonb_build_object(
          'taskTitle', NEW.name,
          'dueDate', CASE WHEN NEW.due_date IS NOT NULL THEN to_char(NEW.due_date, 'YYYY-MM-DD') ELSE NULL END,
          'dueDateLabel', COALESCE(v_due_label, 'No due date'),
          'description', v_description,
          'facultyName', v_resolved_faculty_name,
          'submissionRecipient', v_submit_to,
          'subjectName', v_subject_name,
          'classId', v_class.id,
          'className', v_class.name
        ),
        'new_task:' || NEW.id || ':' || v_class.id
      )
      ON CONFLICT (idempotency_key) DO NOTHING;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;
