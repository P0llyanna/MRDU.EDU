-- ============================================================================
-- Mobile Push Notifications Infrastructure (Device Tokens, Logs, Dispatch)
-- ============================================================================

-- 1. Enable pg_net for asynchronous Edge Function webhook dispatch from triggers
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- 2. Private internal configuration table (RLS enabled, no client policies)
CREATE TABLE IF NOT EXISTS public.internal_config (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.internal_config ENABLE ROW LEVEL SECURITY;

INSERT INTO public.internal_config (key, value)
VALUES
  ('supabase_functions_url', 'https://uswfeftbeshraeguqogx.supabase.co/functions/v1'),
  ('push_dispatch_secret', encode(gen_random_bytes(32), 'hex'))
ON CONFLICT (key) DO NOTHING;

-- 3. Active mobile push device tokens (supports multi-device per user)
CREATE TABLE IF NOT EXISTS public.push_device_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expo_push_token text NOT NULL UNIQUE,
  account_type text NOT NULL CHECK (account_type IN ('student', 'cr', 'faculty')),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  cr_id uuid REFERENCES public.cr_profiles(id) ON DELETE CASCADE,
  faculty_id uuid REFERENCES public.faculty_profiles(id) ON DELETE CASCADE,
  student_roll_number text,
  student_roll_key text,
  class_id text,
  platform text NOT NULL DEFAULT 'unknown' CHECK (platform IN ('ios', 'android', 'web', 'unknown')),
  device_name text,
  is_active boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_tokens_student_class
  ON public.push_device_tokens (class_id)
  WHERE account_type = 'student' AND is_active = true;

CREATE INDEX IF NOT EXISTS idx_push_tokens_student_roll_key
  ON public.push_device_tokens (student_roll_key)
  WHERE account_type = 'student' AND is_active = true;

CREATE INDEX IF NOT EXISTS idx_push_tokens_cr_id
  ON public.push_device_tokens (cr_id)
  WHERE account_type = 'cr' AND is_active = true;

CREATE INDEX IF NOT EXISTS idx_push_tokens_faculty_id
  ON public.push_device_tokens (faculty_id)
  WHERE account_type = 'faculty' AND is_active = true;

ALTER TABLE public.push_device_tokens ENABLE ROW LEVEL SECURITY;

-- 4. Push delivery audit & idempotency logs
CREATE TABLE IF NOT EXISTS public.push_delivery_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  expo_push_token text NOT NULL,
  status text NOT NULL CHECK (status IN ('sent', 'failed', 'device_not_registered')),
  ticket_id text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (notification_id, expo_push_token)
);

CREATE INDEX IF NOT EXISTS idx_push_delivery_logs_notif
  ON public.push_delivery_logs (notification_id);

ALTER TABLE public.push_delivery_logs ENABLE ROW LEVEL SECURITY;

-- 5. Non-blocking AFTER INSERT trigger on public.notifications to dispatch push notifications
CREATE OR REPLACE FUNCTION public.dispatch_push_notification_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_functions_url text;
  v_secret text;
BEGIN
  SELECT value INTO v_functions_url
  FROM public.internal_config
  WHERE key = 'supabase_functions_url'
  LIMIT 1;

  SELECT value INTO v_secret
  FROM public.internal_config
  WHERE key = 'push_dispatch_secret'
  LIMIT 1;

  IF v_functions_url IS NULL OR v_secret IS NULL THEN
    RETURN NEW;
  END IF;

  PERFORM net.http_post(
    url := v_functions_url || '/push-notifications',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-push-dispatch-secret', v_secret
    ),
    body := jsonb_build_object(
      'action', 'dispatch-notification',
      'notificationId', NEW.id
    ),
    timeout_milliseconds := 5000
  );

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Never fail notification creation if push dispatch webhook encounters an error
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_dispatch_push_notification ON public.notifications;
CREATE TRIGGER trg_dispatch_push_notification
  AFTER INSERT ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.dispatch_push_notification_trigger();
