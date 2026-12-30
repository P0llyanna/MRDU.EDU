-- ==============================================================================
-- Migration: Task-Level Faculty Access for Combined Excel Reports
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.task_faculty_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  faculty_id uuid NOT NULL REFERENCES public.faculty_profiles(id) ON DELETE CASCADE,
  granted_by uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT task_faculty_access_task_faculty_key UNIQUE (task_id, faculty_id)
);

CREATE INDEX IF NOT EXISTS idx_task_faculty_access_task_id
  ON public.task_faculty_access(task_id);

CREATE INDEX IF NOT EXISTS idx_task_faculty_access_faculty_id
  ON public.task_faculty_access(faculty_id);

ALTER TABLE public.task_faculty_access ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage task_faculty_access" ON public.task_faculty_access;
CREATE POLICY "Admins manage task_faculty_access"
  ON public.task_faculty_access
  FOR ALL
  TO authenticated
  USING (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    OR EXISTS (
      SELECT 1 FROM public.cr_profiles cp
      WHERE cp.id = auth.uid() AND cp.role = 'admin'
    )
  )
  WITH CHECK (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    OR EXISTS (
      SELECT 1 FROM public.cr_profiles cp
      WHERE cp.id = auth.uid() AND cp.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Faculty can read own task_faculty_access" ON public.task_faculty_access;
CREATE POLICY "Faculty can read own task_faculty_access"
  ON public.task_faculty_access
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.faculty_profiles fp
      WHERE fp.id = task_faculty_access.faculty_id
        AND fp.user_id = auth.uid()
        AND fp.is_active = true
    )
  );
