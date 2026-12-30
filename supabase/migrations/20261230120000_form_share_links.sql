-- ==============================================================================
-- Migration: Secure Shareable Links for Form Tasks
-- ==============================================================================

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS share_token text,
  ADD COLUMN IF NOT EXISTS share_token_revoked boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_share_token_unique
  ON public.tasks(share_token)
  WHERE share_token IS NOT NULL;
