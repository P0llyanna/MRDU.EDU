-- ==============================================================================
-- Migration: Decouple Tasks and Class/CR Notifications from Faculty Accounts
-- Description: Ensures tasks, student submissions, and class/CR notifications
--              persist independently of faculty assignment changes or faculty
--              account deletion.
-- ==============================================================================

-- 1. Ensure tasks.cr_id has no cascading foreign key and is nullable for resilience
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

-- Optional audit column for historical faculty creator reference (SET NULL on delete)
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS created_by_faculty_id UUID REFERENCES public.faculty_profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_tasks_created_by_faculty_id
  ON public.tasks(created_by_faculty_id);

-- Stable task-group identity for multi-class task batches
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS task_group_id UUID;

CREATE INDEX IF NOT EXISTS idx_tasks_task_group_id
  ON public.tasks(task_group_id);

-- 2. Change notifications.faculty_id FK from ON DELETE CASCADE to ON DELETE SET NULL
--    so class/student/CR notifications survive faculty account deletion.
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
      AND tc.table_name = 'notifications'
      AND tc.constraint_type = 'FOREIGN KEY'
      AND kcu.column_name = 'faculty_id'
  LOOP
    EXECUTE format('ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS %I', fk_rec.constraint_name);
  END LOOP;
END $$;

ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_faculty_id_fkey
  FOREIGN KEY (faculty_id)
  REFERENCES public.faculty_profiles(id)
  ON DELETE SET NULL;
