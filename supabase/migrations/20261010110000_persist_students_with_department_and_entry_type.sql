-- ==============================================================================
-- Migration: Persist Students with Department and Entry Type
-- Description: Safely adds department_id, year_id, entry_type, name, and contact
--              columns to public.students with proper foreign keys and indexes.
--              Preserves all existing student data and relationships.
-- ==============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'students'
  ) THEN
    -- 1. Add 'department_id' foreign key column if not present
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'students' AND column_name = 'department_id'
    ) THEN
      ALTER TABLE public.students 
      ADD COLUMN department_id uuid REFERENCES public.departments(id) ON DELETE CASCADE;
    END IF;

    -- 2. Add 'year_id' column if not present
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'students' AND column_name = 'year_id'
    ) THEN
      ALTER TABLE public.students ADD COLUMN year_id text;
    END IF;

    -- 3. Add 'entry_type' column if not present (regular, lateral, transfer)
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'students' AND column_name = 'entry_type'
    ) THEN
      ALTER TABLE public.students ADD COLUMN entry_type text NOT NULL DEFAULT 'regular';
    END IF;

    -- 4. Add 'name' column if not present
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'students' AND column_name = 'name'
    ) THEN
      ALTER TABLE public.students ADD COLUMN name text NOT NULL DEFAULT '';
    END IF;

    -- 5. Add 'contact' column if not present
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'students' AND column_name = 'contact'
    ) THEN
      ALTER TABLE public.students ADD COLUMN contact text NOT NULL DEFAULT '';
    END IF;
  END IF;
END $$;

-- Indexes for fast query performance across department, year, entry type, and roll number
CREATE INDEX IF NOT EXISTS idx_students_dept_year ON public.students(department_id, year_id);
CREATE INDEX IF NOT EXISTS idx_students_entry_type ON public.students(entry_type);
CREATE INDEX IF NOT EXISTS idx_students_roll_number ON public.students(roll_number);
