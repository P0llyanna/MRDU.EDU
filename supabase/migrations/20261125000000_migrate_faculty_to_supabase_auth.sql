-- ==============================================================================
-- Migration: Add user_id column to faculty_profiles for Supabase Auth integration
-- ==============================================================================

-- 1. Add user_id referencing auth.users(id)
ALTER TABLE public.faculty_profiles 
ADD COLUMN IF NOT EXISTS user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;

-- 2. Create index on user_id for high-performance session lookups
CREATE INDEX IF NOT EXISTS idx_faculty_profiles_user_id ON public.faculty_profiles(user_id);
