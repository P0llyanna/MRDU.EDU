-- ==============================================================================
-- Migration: Complete Admin Data Persistence in Supabase
-- Description: Creates and enhances tables to move all persistent admin data
--              from browser localStorage to Supabase as the single source of truth.
--              Includes:
--              1. Academic Years (public.academic_years)
--              2. Department Classes (public.department_classes)
--              3. Department Year Subject Associations (public.department_year_subjects)
--              4. Department metadata columns (code, no_auto_sections in public.departments)
--              5. Faculty profiles & assignment relationship tables
--              6. Student persistence columns (department_id, year_id, entry_type, name, contact)
--              7. Task class association columns (class_id, class_ids)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Departments enhancements (code and no_auto_sections)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'departments' AND column_name = 'code'
  ) THEN
    ALTER TABLE public.departments ADD COLUMN code TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'departments' AND column_name = 'no_auto_sections'
  ) THEN
    ALTER TABLE public.departments ADD COLUMN no_auto_sections BOOLEAN NOT NULL DEFAULT false;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 2. Academic Years Table
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.academic_years (
  id TEXT PRIMARY KEY,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  "order" INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_academic_year_dept_name UNIQUE(department_id, name)
);

CREATE INDEX IF NOT EXISTS idx_academic_years_dept ON public.academic_years(department_id);
CREATE INDEX IF NOT EXISTS idx_academic_years_order ON public.academic_years(department_id, "order");

ALTER TABLE public.academic_years ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS academic_years_all ON public.academic_years;
CREATE POLICY academic_years_all ON public.academic_years FOR ALL USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 3. Department Classes Table
-- ------------------------------------------------------------------------------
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
DROP POLICY IF EXISTS department_classes_all ON public.department_classes;
CREATE POLICY department_classes_all ON public.department_classes FOR ALL USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 4. Department Year Subjects Table (Association between Subject and Academic Year)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.department_year_subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  year_id TEXT NOT NULL,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_dept_year_subject UNIQUE(department_id, year_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_dept_year_subj_dept_year ON public.department_year_subjects(department_id, year_id);
CREATE INDEX IF NOT EXISTS idx_dept_year_subj_subject ON public.department_year_subjects(subject_id);

ALTER TABLE public.department_year_subjects ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS department_year_subjects_all ON public.department_year_subjects;
CREATE POLICY department_year_subjects_all ON public.department_year_subjects FOR ALL USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 5. Faculty Management & Assignment Tables
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.faculty_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'faculty',
  is_active BOOLEAN NOT NULL DEFAULT true,
  password_hash TEXT,
  salt TEXT,
  must_change_password BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_faculty_profiles_username ON public.faculty_profiles(LOWER(username));

CREATE TABLE IF NOT EXISTS public.faculty_department_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id UUID NOT NULL REFERENCES public.faculty_profiles(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_faculty_dept UNIQUE(faculty_id, department_id)
);

CREATE INDEX IF NOT EXISTS idx_faculty_dept_faculty_id ON public.faculty_department_assignments(faculty_id);
CREATE INDEX IF NOT EXISTS idx_faculty_dept_dept_id ON public.faculty_department_assignments(department_id);

CREATE TABLE IF NOT EXISTS public.faculty_year_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id UUID NOT NULL REFERENCES public.faculty_profiles(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  year_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_faculty_year UNIQUE(faculty_id, department_id, year_id)
);

CREATE INDEX IF NOT EXISTS idx_faculty_year_faculty_id ON public.faculty_year_assignments(faculty_id);

CREATE TABLE IF NOT EXISTS public.faculty_subject_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id UUID NOT NULL REFERENCES public.faculty_profiles(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  year_id TEXT NOT NULL,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_faculty_subject UNIQUE(faculty_id, department_id, year_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_faculty_subj_faculty_id ON public.faculty_subject_assignments(faculty_id);
CREATE INDEX IF NOT EXISTS idx_faculty_subj_subject_id ON public.faculty_subject_assignments(subject_id);

CREATE TABLE IF NOT EXISTS public.faculty_class_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id UUID NOT NULL REFERENCES public.faculty_profiles(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  year_id TEXT NOT NULL,
  class_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_faculty_class UNIQUE(faculty_id, department_id, year_id, class_id)
);

CREATE INDEX IF NOT EXISTS idx_faculty_class_faculty_id ON public.faculty_class_assignments(faculty_id);
CREATE INDEX IF NOT EXISTS idx_faculty_class_class_id ON public.faculty_class_assignments(class_id);

ALTER TABLE public.faculty_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_department_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_year_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_subject_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_class_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS faculty_profiles_all ON public.faculty_profiles;
CREATE POLICY faculty_profiles_all ON public.faculty_profiles FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS faculty_dept_all ON public.faculty_department_assignments;
CREATE POLICY faculty_dept_all ON public.faculty_department_assignments FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS faculty_year_all ON public.faculty_year_assignments;
CREATE POLICY faculty_year_all ON public.faculty_year_assignments FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS faculty_subj_all ON public.faculty_subject_assignments;
CREATE POLICY faculty_subj_all ON public.faculty_subject_assignments FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS faculty_class_all ON public.faculty_class_assignments;
CREATE POLICY faculty_class_all ON public.faculty_class_assignments FOR ALL USING (true) WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 6. Students Table Enhancements
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'students' AND column_name = 'department_id'
  ) THEN
    ALTER TABLE public.students 
    ADD COLUMN department_id uuid REFERENCES public.departments(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'students' AND column_name = 'year_id'
  ) THEN
    ALTER TABLE public.students ADD COLUMN year_id text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'students' AND column_name = 'entry_type'
  ) THEN
    ALTER TABLE public.students ADD COLUMN entry_type text NOT NULL DEFAULT 'regular';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'students' AND column_name = 'name'
  ) THEN
    ALTER TABLE public.students ADD COLUMN name text NOT NULL DEFAULT '';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'students' AND column_name = 'contact'
  ) THEN
    ALTER TABLE public.students ADD COLUMN contact text NOT NULL DEFAULT '';
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_students_dept_year ON public.students(department_id, year_id);
CREATE INDEX IF NOT EXISTS idx_students_entry_type ON public.students(entry_type);
CREATE INDEX IF NOT EXISTS idx_students_roll_number ON public.students(roll_number);

-- ------------------------------------------------------------------------------
-- 7. Tasks Table Enhancements
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'tasks' AND column_name = 'class_id'
  ) THEN
    ALTER TABLE public.tasks ADD COLUMN class_id TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'tasks' AND column_name = 'class_ids'
  ) THEN
    ALTER TABLE public.tasks ADD COLUMN class_ids TEXT[];
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tasks_class_id ON public.tasks(class_id);

-- ------------------------------------------------------------------------------
-- 8. Enable Realtime Publications for Dashboard Sync
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.academic_years;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.department_classes;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.faculty_profiles;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.faculty_department_assignments;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.faculty_year_assignments;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.faculty_subject_assignments;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.faculty_class_assignments;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.students;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;
