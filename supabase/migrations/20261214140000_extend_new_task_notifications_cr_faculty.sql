-- ============================================================================
-- Extend New Task Notifications to CRs (on Faculty task) & Faculty (on CR task)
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
  v_creator_is_faculty boolean := false;
  v_creator_faculty_id uuid := NULL;
  v_created_by text := NULL;
  v_resolved_faculty_name text;
  v_due_label text;
  v_submit_to text;
  v_clean_submit_no_prefix text;
  v_description text;
  v_message text;
  v_meta jsonb;
  v_class RECORD;
  v_matched_any boolean := false;
  v_matched_class_ids text[] := ARRAY[]::text[];
  v_matched_dept_ids uuid[] := ARRAY[]::uuid[];
  v_first_class_id text := NULL;
  v_first_class_name text := NULL;
  v_first_dept_id uuid := NULL;
  v_target_faculty RECORD;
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

  -- 3. Resolve creator identity (Faculty vs CR) from actual database records
  SELECT fp.id, fp.name
  INTO v_creator_faculty_id, v_created_by
  FROM public.faculty_profiles fp
  WHERE fp.user_id = NEW.cr_id
    AND fp.is_active = true
  LIMIT 1;

  IF v_creator_faculty_id IS NOT NULL THEN
    v_creator_is_faculty := true;
    SELECT COALESCE(v_subject_dept_id, fda.department_id)
    INTO v_creator_dept_id
    FROM public.faculty_department_assignments fda
    WHERE fda.faculty_id = v_creator_faculty_id
    LIMIT 1;
    v_creator_dept_id := COALESCE(v_creator_dept_id, v_subject_dept_id);
  ELSE
    SELECT COALESCE(v_subject_dept_id, cr.department_id), cr.name
    INTO v_creator_dept_id, v_created_by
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
    v_matched_class_ids := array_append(v_matched_class_ids, v_class.id);
    v_matched_dept_ids := array_append(v_matched_dept_ids, v_class.department_id);
    IF v_first_class_id IS NULL THEN
      v_first_class_id := v_class.id;
      v_first_class_name := v_class.name;
      v_first_dept_id := v_class.department_id;
    END IF;

    v_resolved_faculty_name := CASE WHEN v_creator_is_faculty THEN v_created_by ELSE NULL END;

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
      v_resolved_faculty_name := v_created_by;
    END IF;

    v_meta := jsonb_build_object(
      'taskTitle', NEW.name,
      'dueDate', CASE WHEN NEW.due_date IS NOT NULL THEN to_char(NEW.due_date, 'YYYY-MM-DD') ELSE NULL END,
      'dueDateLabel', COALESCE(v_due_label, 'No due date'),
      'description', v_description,
      'createdBy', v_created_by,
      'facultyName', v_resolved_faculty_name,
      'submissionRecipient', v_submit_to,
      'subjectId', NEW.subject_id,
      'subjectName', v_subject_name,
      'classId', v_class.id,
      'className', v_class.name
    );

    -- Student class-level notification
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
      v_creator_faculty_id,
      'New Task Available',
      v_message,
      v_meta,
      'new_task:' || NEW.id || ':' || v_class.id
    )
    ON CONFLICT (idempotency_key) DO NOTHING;

    -- CR notification when Faculty creates a task
    IF v_creator_is_faculty THEN
      INSERT INTO public.notifications (
        recipient_type,
        notification_type,
        task_id,
        department_id,
        class_id,
        class_name,
        cr_id,
        faculty_id,
        title,
        message,
        metadata,
        idempotency_key
      )
      SELECT
        'cr',
        'new_task',
        NEW.id,
        v_class.department_id,
        v_class.id,
        v_class.name,
        cr.id,
        v_creator_faculty_id,
        'New Task Available',
        v_message,
        v_meta,
        'new_task:' || NEW.id || ':cr:' || cr.id
      FROM public.cr_profiles cr
      WHERE cr.department_id = v_class.department_id
        AND (upper(trim(cr.class_name)) = upper(trim(v_class.name)) OR cr.section_id::text = v_class.id)
        AND cr.id <> NEW.cr_id
        AND (cr.role IS NULL OR cr.role <> 'admin')
      ON CONFLICT (idempotency_key) DO NOTHING;
    END IF;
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
      v_matched_class_ids := array_append(v_matched_class_ids, v_class.id);
      v_matched_dept_ids := array_append(v_matched_dept_ids, v_class.department_id);
      IF v_first_class_id IS NULL THEN
        v_first_class_id := v_class.id;
        v_first_class_name := v_class.name;
        v_first_dept_id := v_class.department_id;
      END IF;

      v_resolved_faculty_name := CASE WHEN v_creator_is_faculty THEN v_created_by ELSE NULL END;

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
        v_resolved_faculty_name := v_created_by;
      END IF;

      v_meta := jsonb_build_object(
        'taskTitle', NEW.name,
        'dueDate', CASE WHEN NEW.due_date IS NOT NULL THEN to_char(NEW.due_date, 'YYYY-MM-DD') ELSE NULL END,
        'dueDateLabel', COALESCE(v_due_label, 'No due date'),
        'description', v_description,
        'createdBy', v_created_by,
        'facultyName', v_resolved_faculty_name,
        'submissionRecipient', v_submit_to,
        'subjectId', NEW.subject_id,
        'subjectName', v_subject_name,
        'classId', v_class.id,
        'className', v_class.name
      );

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
        v_creator_faculty_id,
        'New Task Available',
        v_message,
        v_meta,
        'new_task:' || NEW.id || ':' || v_class.id
      )
      ON CONFLICT (idempotency_key) DO NOTHING;

      IF v_creator_is_faculty THEN
        INSERT INTO public.notifications (
          recipient_type,
          notification_type,
          task_id,
          department_id,
          class_id,
          class_name,
          cr_id,
          faculty_id,
          title,
          message,
          metadata,
          idempotency_key
        )
        SELECT
          'cr',
          'new_task',
          NEW.id,
          v_class.department_id,
          v_class.id,
          v_class.name,
          cr.id,
          v_creator_faculty_id,
          'New Task Available',
          v_message,
          v_meta,
          'new_task:' || NEW.id || ':cr:' || cr.id
        FROM public.cr_profiles cr
        WHERE cr.department_id = v_class.department_id
          AND (upper(trim(cr.class_name)) = upper(trim(v_class.name)) OR cr.section_id::text = v_class.id)
          AND cr.id <> NEW.cr_id
          AND (cr.role IS NULL OR cr.role <> 'admin')
        ON CONFLICT (idempotency_key) DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  -- 6. Faculty notification when CR creates a task with Submit To specifying a faculty member
  IF NOT v_creator_is_faculty
     AND v_submit_to IS NOT NULL
     AND lower(v_submit_to) <> 'class cr'
     AND cardinality(v_matched_class_ids) > 0
  THEN
    v_clean_submit_no_prefix := regexp_replace(lower(trim(v_submit_to)), '^(dr|mr|ms|mrs|prof)\.?\s+', '');

    FOR v_target_faculty IN
      SELECT DISTINCT fp.id, fp.name
      FROM public.faculty_profiles fp
      WHERE fp.is_active = true
        AND fp.user_id <> NEW.cr_id
        AND (
          lower(trim(fp.name)) = lower(trim(v_submit_to))
          OR regexp_replace(lower(trim(fp.name)), '^(dr|mr|ms|mrs|prof)\.?\s+', '') = v_clean_submit_no_prefix
        )
        AND (
          EXISTS (
            SELECT 1 FROM public.faculty_class_assignments fca
            WHERE fca.faculty_id = fp.id AND fca.class_id = ANY(v_matched_class_ids)
          )
          OR (
            NOT EXISTS (
              SELECT 1 FROM public.faculty_class_assignments fca2
              WHERE fca2.faculty_id = fp.id
            )
            AND EXISTS (
              SELECT 1 FROM public.faculty_department_assignments fda
              WHERE fda.faculty_id = fp.id AND fda.department_id = ANY(v_matched_dept_ids)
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
        'new_task',
        NEW.id,
        v_first_dept_id,
        v_first_class_id,
        v_first_class_name,
        v_target_faculty.id,
        'New Task Available',
        v_message,
        jsonb_build_object(
          'taskTitle', NEW.name,
          'dueDate', CASE WHEN NEW.due_date IS NOT NULL THEN to_char(NEW.due_date, 'YYYY-MM-DD') ELSE NULL END,
          'dueDateLabel', COALESCE(v_due_label, 'No due date'),
          'description', v_description,
          'createdBy', v_created_by,
          'facultyName', v_target_faculty.name,
          'submissionRecipient', v_submit_to,
          'subjectId', NEW.subject_id,
          'subjectName', v_subject_name,
          'classId', v_first_class_id,
          'className', v_first_class_name
        ),
        'new_task:' || NEW.id || ':faculty:' || v_target_faculty.id
      )
      ON CONFLICT (idempotency_key) DO NOTHING;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;
