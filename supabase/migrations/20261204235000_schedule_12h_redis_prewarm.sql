-- Automatic 12-hour Redis cache prewarming lifecycle via pg_cron + pg_net + supabase_vault.
-- Secrets are read exclusively from vault.decrypted_secrets (never hardcoded in migrations):
--   1. 'supabase_functions_url' (e.g., https://uswfeftbeshraeguqogx.supabase.co/functions/v1)
--   2. 'prewarm_cron_secret' (matches PREWARM_CRON_SECRET Edge Function secret)

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.trigger_12h_cache_prewarm()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, vault
AS $$
DECLARE
  v_functions_url text;
  v_cron_secret text;
BEGIN
  SELECT decrypted_secret INTO v_functions_url
  FROM vault.decrypted_secrets
  WHERE name = 'supabase_functions_url'
  LIMIT 1;

  SELECT decrypted_secret INTO v_cron_secret
  FROM vault.decrypted_secrets
  WHERE name = 'prewarm_cron_secret'
  LIMIT 1;

  IF v_functions_url IS NULL OR v_cron_secret IS NULL THEN
    -- Vault secrets not yet configured; skip safely without failing cron runner
    RETURN;
  END IF;

  PERFORM net.http_post(
    url := rtrim(v_functions_url, '/') || '/cache-prewarm',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-prewarm-secret', v_cron_secret
    ),
    body := jsonb_build_object(
      'action', 'prewarm',
      'newCycle', true,
      'batchSize', 100,
      'includeDashboards', true
    ),
    timeout_milliseconds := 10000
  );
EXCEPTION
  WHEN OTHERS THEN
    -- Never crash pg_cron worker on transient HTTP errors
    RETURN;
END;
$$;

DO $$
DECLARE
  v_job_id bigint;
BEGIN
  SELECT jobid INTO v_job_id
  FROM cron.job
  WHERE jobname = 'redis-12h-cache-prewarm'
  LIMIT 1;

  IF v_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(v_job_id);
  END IF;

  PERFORM cron.schedule(
    'redis-12h-cache-prewarm',
    '0 */12 * * *',
    'SELECT public.trigger_12h_cache_prewarm();'
  );
END;
$$;
