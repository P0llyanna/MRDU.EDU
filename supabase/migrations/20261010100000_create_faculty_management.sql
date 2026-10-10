-- ==============================================================================
-- Migration: Create Faculty Management & Assignment Relationship Tables
-- Description: Adds tables for faculty profiles and relationship tables for
--              faculty-to-department, faculty-to-year, faculty-to-subject, and
--              faculty-to-class assignments with safe foreign keys and indexes.
-- ==============================================================================

-- 1. Faculty Profiles Table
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

-- Index on username for fast case-insensitive lookups
CREATE INDEX IF NOT EXISTS idx_faculty_profiles_username ON public.faculty_profiles(LOWER(username));

-- 2. Faculty to Department Assignments Table (Relationship Table)
CREATE TABLE IF NOT EXISTS public.faculty_department_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id UUID NOT NULL REFERENCES public.faculty_profiles(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_faculty_dept UNIQUE(faculty_id, department_id)
);

CREATE INDEX IF NOT EXISTS idx_faculty_dept_faculty_id ON public.faculty_department_assignments(faculty_id);
CREATE INDEX IF NOT EXISTS idx_faculty_dept_dept_id ON public.faculty_department_assignments(department_id);

-- 3. Faculty to Year Assignments Table (Relationship Table)
CREATE TABLE IF NOT EXISTS public.faculty_year_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faculty_id UUID NOT NULL REFERENCES public.faculty_profiles(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  year_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_faculty_year UNIQUE(faculty_id, department_id, year_id)
);

CREATE INDEX IF NOT EXISTS idx_faculty_year_faculty_id ON public.faculty_year_assignments(faculty_id);

-- 4. Faculty to Subject Assignments Table (Relationship Table)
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

-- 5. Faculty to Class / Section Assignments Table (Relationship Table)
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

-- Enable Row Level Security (RLS) on all faculty tables
ALTER TABLE public.faculty_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_department_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_year_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_subject_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_class_assignments ENABLE ROW LEVEL SECURITY;

-- Permissive policies for anon and authenticated client access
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

-- Realtime replication for instant multi-client sync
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
