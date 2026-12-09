-- ==============================================================================
-- Migration: Add Admin Auth Recovery and Login Email Resolution RPCs
-- Description:
--   Defines the SECURITY DEFINER RPCs used by authService:
--   1. public.is_admin_recovery_email(p_email text) -> boolean
--   2. public.resolve_admin_login_email(p_identifier text) -> text
--   Grants execute permissions to anon and authenticated roles while revoking
--   default PUBLIC access.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.is_admin_recovery_email(p_email text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_email text := lower(trim(coalesce(p_email, '')));
BEGIN
  IF v_email = '' THEN
    RETURN false;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM auth.users au
    LEFT JOIN public.cr_profiles cp ON cp.id = au.id
    WHERE lower(au.email) = v_email
      AND au.deleted_at IS NULL
      AND (
        (au.raw_app_meta_data ->> 'role') = 'admin'
        OR cp.role = 'admin'
      )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.is_admin_recovery_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin_recovery_email(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.resolve_admin_login_email(p_identifier text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_identifier text := lower(trim(leading '@' FROM trim(coalesce(p_identifier, ''))));
  v_email text;
BEGIN
  IF v_identifier NOT IN ('admin', 'admin@seer.app') THEN
    RETURN NULL;
  END IF;

  SELECT au.email
  INTO v_email
  FROM auth.users au
  LEFT JOIN public.cr_profiles cp ON cp.id = au.id
  WHERE au.deleted_at IS NULL
    AND (
      (au.raw_app_meta_data ->> 'role') = 'admin'
      OR cp.role = 'admin'
    )
    AND (
      lower(coalesce(cp.username, '')) = 'admin'
      OR lower(au.email) = 'admin@seer.app'
      OR au.id = '4881da89-406b-4c4e-9a3a-56d7ed26dc42'
    )
  ORDER BY
    (lower(coalesce(cp.username, '')) = 'admin') DESC,
    (au.id = '4881da89-406b-4c4e-9a3a-56d7ed26dc42') DESC,
    au.created_at ASC
  LIMIT 1;

  RETURN v_email;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_admin_login_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_admin_login_email(text) TO anon, authenticated, service_role;
