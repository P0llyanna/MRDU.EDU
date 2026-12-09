-- ============================================================================
-- Transactional Class-Level Student Notification on New Task Creation
-- ============================================================================

CREATE OR REPLACE FUNCTION public.notify_class_on_new_task()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_subject_name text;
  v_faculty_name text;
  v_faculty_id uuid;
  v_due_label text;
  v_submit_to text;
  v_description text;
  v_message text;
  v_class RECORD;
BEGIN
  -- 1. Resolve subject name if subject_id is present
  IF NEW.subject_id IS NOT NULL THEN
    SELECT NULLIF(trim(s.name), '') INTO v_subject_name
    FROM public.subjects s
    WHERE s.id = NEW.subject_id;
  END IF;

  -- 2. Format deadline as "DD Month YYYY" (e.g. "10 December 2026")
  v_due_label := CASE
    WHEN NEW.due_date IS NOT NULL THEN to_char(NEW.due_date, 'FMDD FMMonth YYYY')
    ELSE NULL
  END;

  v_submit_to := COALESCE(NULLIF(trim(NEW.assigned_to), ''), 'Class CR');
  v_description := NULLIF(trim(NEW.description), '');

  -- 3. Resolve creator/faculty identity from actual database records
  SELECT fp.id, fp.name INTO v_faculty_id, v_faculty_name
  FROM public.faculty_profiles fp
  WHERE fp.user_id = NEW.cr_id
    AND fp.is_active = true
  LIMIT 1;

  -- 4. Build message matching required format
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

  -- 5. Resolve distinct assigned department_classes and insert 1 class-level notification per class
  FOR v_class IN
    SELECT DISTINCT
      dc.id,
      dc.department_id,
      dc.name
    FROM public.department_classes dc
    WHERE (
      dc.id = NEW.class_id
      OR (NEW.class_ids IS NOT NULL AND dc.id = ANY(NEW.class_ids))
      OR (
        NEW.class_ids IS NOT NULL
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
    )
  LOOP
    -- If task was created by CR, resolve assigned subject+class faculty if available
    IF v_faculty_name IS NULL AND NEW.subject_id IS NOT NULL THEN
      SELECT fp.name INTO v_faculty_name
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

    IF v_faculty_name IS NULL THEN
      SELECT cr.name INTO v_faculty_name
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
      'New Task Assigned',
      v_message,
      jsonb_build_object(
        'taskTitle', NEW.name,
        'dueDate', CASE WHEN NEW.due_date IS NOT NULL THEN to_char(NEW.due_date, 'YYYY-MM-DD') ELSE NULL END,
        'dueDateLabel', COALESCE(v_due_label, 'No due date'),
        'description', v_description,
        'facultyName', v_faculty_name,
        'submissionRecipient', v_submit_to,
        'subjectName', v_subject_name,
        'classId', v_class.id,
        'className', v_class.name
      ),
      'new_task:' || NEW.id || ':' || v_class.id
    )
    ON CONFLICT (idempotency_key) DO NOTHING;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_class_new_task ON public.tasks;
CREATE TRIGGER trg_notify_class_new_task
  AFTER INSERT ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_class_on_new_task();
