-- ==============================================================================
-- Rollback Migration: Recreate Deprecated Tables and Functions
-- Description: Reconstructs schema structure, constraints, foreign keys, and
--              functions dropped by 20261009200000_drop_deprecated_tables.sql.
--
-- IMPORTANT NOTICE:
--   This rollback script restores the database schema and object definitions only.
--   Data that was stored in the tables prior to dropping cannot be recovered
--   by this script unless restored from a prior database backup/dump.
-- ==============================================================================

-- 1. department_sections
CREATE TABLE IF NOT EXISTS public.department_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  section_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. cr_profiles
CREATE TABLE IF NOT EXISTS public.cr_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  username text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'cr',
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  section_id uuid REFERENCES public.department_sections(id) ON DELETE SET NULL,
  class_name text,
  dept_code text,
  starting_roll_no text,
  ending_roll_no text,
  le_dept_code text,
  le_starting_roll_no text,
  le_ending_roll_no text,
  must_change_password boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. student_profiles
CREATE TABLE IF NOT EXISTS public.student_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  username text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'student',
  roll_number text,
  class_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. class_configurations
CREATE TABLE IF NOT EXISTS public.class_configurations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  starting_roll_number integer NOT NULL,
  ending_roll_number integer NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. students
CREATE TABLE IF NOT EXISTS public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid REFERENCES public.class_configurations(id) ON DELETE CASCADE,
  roll_number text NOT NULL,
  name text NOT NULL DEFAULT '',
  contact text NOT NULL DEFAULT '',
  submitted boolean NOT NULL DEFAULT false,
  submission_date timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. subjects
CREATE TABLE IF NOT EXISTS public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. tasks
CREATE TABLE IF NOT EXISTS public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cr_id uuid NOT NULL,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  name text NOT NULL,
  description text,
  due_date timestamptz,
  assigned_to text DEFAULT NULL,
  integration_type text,
  integration_url text,
  external_sheet_id text,
  external_form_id text,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 8. task_submissions
CREATE TABLE IF NOT EXISTS public.task_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  roll_number text NOT NULL,
  submitted boolean NOT NULL DEFAULT false,
  submission_date timestamptz,
  status text NOT NULL DEFAULT 'completed',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Recreate Indexes
CREATE INDEX IF NOT EXISTS idx_tasks_cr_id ON public.tasks(cr_id);
CREATE INDEX IF NOT EXISTS idx_tasks_subject_id ON public.tasks(subject_id);
CREATE INDEX IF NOT EXISTS idx_task_submissions_task_id ON public.task_submissions(task_id);
CREATE INDEX IF NOT EXISTS idx_task_submissions_roll ON public.task_submissions(roll_number);
CREATE INDEX IF NOT EXISTS idx_students_class_id ON public.students(class_id);
CREATE INDEX IF NOT EXISTS idx_subjects_department_id ON public.subjects(department_id);
CREATE INDEX IF NOT EXISTS idx_department_sections_dept ON public.department_sections(department_id);
