-- ==============================================================================
-- Migration: Migrate Admin Authentication to Supabase Auth
-- Description:
--   1. Ensures the initial Admin account (admin@seer.app, UUID: 4881da89-406b-4c4e-9a3a-56d7ed26dc42)
--      has trusted server-controlled app_metadata: {"role": "admin"} and a corresponding
--      admin profile in public.cr_profiles.
--   2. Enforces database-level protection triggers preventing non-admin users from elevating
--      their own role to 'admin' in cr_profiles.
-- ==============================================================================

-- 1. Ensure app_metadata role is 'admin' for the designated Admin user
UPDATE auth.users 
SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
WHERE id = '4881da89-406b-4c4e-9a3a-56d7ed26dc42' AND email = 'admin@seer.app';

-- 2. Ensure corresponding admin profile in public.cr_profiles exists and is active
INSERT INTO public.cr_profiles (
  id,
  name,
  username,
  role,
  class_name,
  must_change_password
) VALUES (
  '4881da89-406b-4c4e-9a3a-56d7ed26dc42',
  'System Administrator',
  'admin',
  'admin',
  'Administrator',
  false
)
ON CONFLICT (id) DO UPDATE SET
  role = 'admin',
  must_change_password = false;

-- 3. Trigger to prevent unauthorized role elevation on UPDATE
CREATE OR REPLACE FUNCTION public.protect_cr_profile_role()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.role != OLD.role THEN
    IF current_user != 'service_role' 
       AND (auth.jwt() -> 'app_metadata' ->> 'role') IS DISTINCT FROM 'admin' 
       AND auth.role() != 'service_role' THEN
      RAISE EXCEPTION 'Unauthorized: Only administrators can modify user roles.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER trg_protect_cr_profile_role
BEFORE UPDATE ON public.cr_profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_cr_profile_role();

-- 4. Trigger to prevent unauthorized role elevation on INSERT
CREATE OR REPLACE FUNCTION public.protect_cr_profile_insert()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.role = 'admin' THEN
    IF current_user != 'service_role' 
       AND (auth.jwt() -> 'app_metadata' ->> 'role') IS DISTINCT FROM 'admin' 
       AND auth.role() != 'service_role' THEN
      RAISE EXCEPTION 'Unauthorized: Only administrators can create admin profiles.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER trg_protect_cr_profile_insert
BEFORE INSERT ON public.cr_profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_cr_profile_insert();
