-- ==============================================================================
-- Migration: Add Name and Contact to Students
-- Description: Safely adds name and contact columns with empty string defaults
--              to public.students if the table exists, preserving all existing
--              student data without modifying roll numbers or entry associations.
-- ==============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'students'
  ) THEN
    -- 1. Add 'name' column if not present
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'students' AND column_name = 'name'
    ) THEN
      ALTER TABLE public.students ADD COLUMN name text NOT NULL DEFAULT '';
    END IF;

    -- 2. Add 'contact' column if not present
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'students' AND column_name = 'contact'
    ) THEN
      ALTER TABLE public.students ADD COLUMN contact text NOT NULL DEFAULT '';
    END IF;
  END IF;
END $$;
