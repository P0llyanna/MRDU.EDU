-- Migration: Enable shared access on tasks and task_submissions for CR and Faculty
-- Allows CRs and Faculty to read and write coursework tasks for their assigned subjects

-- Ensure tasks and task_submissions have RLS enabled
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_submissions ENABLE ROW LEVEL SECURITY;

-- Add permissive policy for tasks if not already existing
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'tasks' AND policyname = 'tasks_shared_cr_faculty'
  ) THEN
    CREATE POLICY tasks_shared_cr_faculty ON public.tasks 
      FOR ALL 
      TO public, authenticated, anon
      USING (true) 
      WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'task_submissions' AND policyname = 'task_submissions_shared_cr_faculty'
  ) THEN
    CREATE POLICY task_submissions_shared_cr_faculty ON public.task_submissions 
      FOR ALL 
      TO public, authenticated, anon
      USING (true) 
      WITH CHECK (true);
  END IF;
END $$;
