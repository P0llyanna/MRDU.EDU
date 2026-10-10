-- ==============================================================================
-- Migration: Drop Deprecated Tables
-- Description: Safely drops the 8 requested deprecated tables and their dependent
--              functions, foreign keys, and indexes in correct dependency order.
--              Leaves unrelated tables (specifically public.departments) intact.
--
-- Target tables to drop:
--   1. public.task_submissions
--   2. public.tasks
--   3. public.subjects
--   4. public.students
--   5. public.class_configurations (and public.class_configuration)
--   6. public.cr_profiles
--   7. public.department_sections
--   8. public.student_profiles
--
-- CAUTION: DROP TABLE purges all table data and indexes. Rollback DDL can restore
--          table structure and functions, but table data cannot be recovered
--          without a prior database backup / snapshot.
-- ==============================================================================

-- 1. Drop dependent RPC functions that query or insert into the target tables
DROP FUNCTION IF EXISTS public.get_student_dashboard_data(text) CASCADE;
DROP FUNCTION IF EXISTS public.get_student_task_details(text, text) CASCADE;
DROP FUNCTION IF EXISTS public.get_student_task_details(uuid, text) CASCADE;
DROP FUNCTION IF EXISTS public.get_student_task_details_uuid_legacy(uuid, text) CASCADE;
DROP FUNCTION IF EXISTS public.record_task_submission(text, text, text) CASCADE;
DROP FUNCTION IF EXISTS public.record_task_submission(uuid, integer, date) CASCADE;
DROP FUNCTION IF EXISTS public.record_task_submission(text, integer, text) CASCADE;
DROP FUNCTION IF EXISTS public.record_task_submission_legacy(uuid, integer, date) CASCADE;

-- 2. Drop target tables in reverse dependency order (child tables first)

-- (a) task_submissions: depends on tasks
DROP TABLE IF EXISTS public.task_submissions CASCADE;

-- (b) tasks: depends on subjects, cr_profiles
DROP TABLE IF EXISTS public.tasks CASCADE;

-- (c) subjects: depends on departments
DROP TABLE IF EXISTS public.subjects CASCADE;

-- (d) students: depends on class_configurations
DROP TABLE IF EXISTS public.students CASCADE;

-- (e) class_configurations / class_configuration
DROP TABLE IF EXISTS public.class_configurations CASCADE;
DROP TABLE IF EXISTS public.class_configuration CASCADE;

-- (f) cr_profiles: depends on department_sections, departments, auth.users
DROP TABLE IF EXISTS public.cr_profiles CASCADE;

-- (g) department_sections: depends on departments
DROP TABLE IF EXISTS public.department_sections CASCADE;

-- (h) student_profiles: depends on auth.users
DROP TABLE IF EXISTS public.student_profiles CASCADE;

-- Note: public.departments is preserved intact.
