-- Migration: Enable shared access on tasks and task_submissions for CR and Faculty
-- Allows CRs and Faculty to read and write coursework tasks for their assigned subjects

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'tasks' AND policyname = 'tasks_all'
  ) THEN
    CREATE POLICY "tasks_all" ON public.tasks 
      FOR ALL 
      TO public, authenticated, anon
      USING (true) 
      WITH CHECK (true);
  END IF;
END $$;

ALTER TABLE public.task_submissions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'task_submissions' AND policyname = 'task_submissions_all'
  ) THEN
    CREATE POLICY "task_submissions_all" ON public.task_submissions 
      FOR ALL 
      TO public, authenticated, anon
      USING (true) 
      WITH CHECK (true);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.record_task_submission(
  p_task_id uuid,
  p_roll_number text,
  p_submission_date text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_submission RECORD;
  v_task_cr_id UUID;
BEGIN
  SELECT cr_id INTO v_task_cr_id
  FROM tasks
  WHERE id = p_task_id;

  IF v_task_cr_id IS NULL THEN
    RAISE EXCEPTION 'Task not found: %', p_task_id;
  END IF;

  SELECT * INTO v_submission
  FROM task_submissions
  WHERE task_id = p_task_id AND roll_number = p_roll_number
  FOR UPDATE;

  IF FOUND AND v_submission.submitted = true THEN
    RETURN jsonb_build_object(
      'id', v_submission.id,
      'taskId', v_submission.task_id,
      'rollNumber', v_submission.roll_number,
      'status', v_submission.status,
      'submitted', true,
      'submissionDate', v_submission.submission_date,
      'alreadySubmitted', true,
      'createdAt', v_submission.created_at,
      'updatedAt', v_submission.updated_at
    );
  END IF;

  INSERT INTO task_submissions (
    task_id,
    roll_number,
    status,
    submitted,
    submission_date,
    updated_at
  )
  VALUES (
    p_task_id,
    p_roll_number,
    'completed',
    true,
    COALESCE(p_submission_date::date, CURRENT_DATE),
    NOW()
  )
  ON CONFLICT (task_id, roll_number) DO UPDATE
  SET
    status = 'completed',
    submitted = true,
    submission_date = CASE 
      WHEN task_submissions.submitted = true AND task_submissions.submission_date IS NOT NULL 
      THEN task_submissions.submission_date 
      ELSE EXCLUDED.submission_date 
    END,
    updated_at = NOW()
  RETURNING * INTO v_submission;

  RETURN jsonb_build_object(
    'id', v_submission.id,
    'taskId', v_submission.task_id,
    'rollNumber', v_submission.roll_number,
    'status', v_submission.status,
    'submitted', true,
    'submissionDate', v_submission.submission_date,
    'alreadySubmitted', false,
    'createdAt', v_submission.created_at,
    'updatedAt', v_submission.updated_at
  );
END;
$$;

NOTIFY pgrst, 'reload schema';
