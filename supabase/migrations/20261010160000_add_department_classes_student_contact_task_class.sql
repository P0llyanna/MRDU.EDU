-- ==============================================================================
-- Migration: Add Department Classes, Students Contact/Metadata, and Tasks Class ID
-- Description:
-- 1. Creates public.department_classes with proper types and constraints
-- 2. Safely adds nullable contact, name, department_id, year_id, entry_type to public.students
-- 3. Safely adds nullable class_id (FK to department_classes) and class_ids to public.tasks
-- 4. Enables Row Level Security and Realtime publications
-- 5. Reloads PostgREST schema cache
-- Preserves all existing records in students (729 rows) and tasks (1 row).
-- ==============================================================================

-- 1. Create department_classes table
CREATE TABLE IF NOT EXISTS public.department_classes (
  id TEXT PRIMARY KEY,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  year_id TEXT NOT NULL,
  name TEXT NOT NULL,
  regular_first_roll TEXT,
  regular_last_roll TEXT,
  lateral_first_roll TEXT,
  lateral_last_roll TEXT,
  transfer_first_roll TEXT,
  transfer_last_roll TEXT,
  student_count INTEGER NOT NULL DEFAULT 0,
  assigned_roll_numbers TEXT[] NOT NULL DEFAULT '{}',
  assigned_student_ids TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_dept_class_dept_year_name UNIQUE(department_id, year_id, name)
);

CREATE INDEX IF NOT EXISTS idx_dept_classes_dept ON public.department_classes(department_id);
CREATE INDEX IF NOT EXISTS idx_dept_classes_dept_year ON public.department_classes(department_id, year_id);

ALTER TABLE public.department_classes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' AND tablename = 'department_classes' AND policyname = 'department_classes_all'
  ) THEN
    CREATE POLICY department_classes_all ON public.department_classes FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 2. Enhance students table (contact, name, department_id, year_id, entry_type)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'students' AND column_name = 'contact'
  ) THEN
    ALTER TABLE public.students ADD COLUMN contact TEXT DEFAULT '';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'students' AND column_name = 'name'
  ) THEN
    ALTER TABLE public.students ADD COLUMN name TEXT DEFAULT '';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'students' AND column_name = 'department_id'
  ) THEN
    ALTER TABLE public.students ADD COLUMN department_id UUID REFERENCES public.departments(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'students' AND column_name = 'year_id'
  ) THEN
    ALTER TABLE public.students ADD COLUMN year_id TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'students' AND column_name = 'entry_type'
  ) THEN
    ALTER TABLE public.students ADD COLUMN entry_type TEXT NOT NULL DEFAULT 'regular';
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_students_dept_year ON public.students(department_id, year_id);
CREATE INDEX IF NOT EXISTS idx_students_entry_type ON public.students(entry_type);

-- 3. Enhance tasks table (class_id with foreign key to department_classes, and class_ids array)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'tasks' AND column_name = 'class_id'
  ) THEN
    ALTER TABLE public.tasks ADD COLUMN class_id TEXT REFERENCES public.department_classes(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'tasks' AND column_name = 'class_ids'
  ) THEN
    ALTER TABLE public.tasks ADD COLUMN class_ids TEXT[] DEFAULT '{}';
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tasks_class_id ON public.tasks(class_id);

-- 4. Enable Realtime Publications
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.department_classes;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- 5. Reload PostgREST API schema cache
NOTIFY pgrst, 'reload schema';
