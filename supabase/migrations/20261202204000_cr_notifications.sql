-- ============================================================================
-- CR Notifications for Pending Submissions (10 AM IST) & Completion
-- ============================================================================

-- 1. Add cr_id column & extend CHECK constraints
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS cr_id uuid REFERENCES public.cr_profiles(id) ON DELETE CASCADE;

ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_recipient_type_check;
ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_recipient_type_check
  CHECK (recipient_type IN ('class', 'student', 'faculty', 'cr'));

ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_notification_type_check;
ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_notification_type_check
  CHECK (notification_type IN (
    'new_task',
    'due_reminder',
    'faculty_pending_summary',
    'faculty_all_submitted',
    'cr_pending_summary',
    'cr_all_submitted'
  ));

-- 2. Performance & idempotency indexes for CR notifications
CREATE INDEX IF NOT EXISTS idx_notifications_cr_created
  ON public.notifications (cr_id, created_at DESC)
  WHERE recipient_type = 'cr';

CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_cr_task_class_day
  ON public.notifications (cr_id, task_id, class_id, scheduled_date)
  WHERE recipient_type = 'cr' AND scheduled_date IS NOT NULL;

-- 3. RLS Policies for CRs (scoped strictly to auth.uid())
DROP POLICY IF EXISTS cr_select_own_notifications ON public.notifications;
CREATE POLICY cr_select_own_notifications
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING (
    recipient_type = 'cr'
    AND cr_id = auth.uid()
  );

DROP POLICY IF EXISTS cr_update_own_notifications ON public.notifications;
CREATE POLICY cr_update_own_notifications
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (
    recipient_type = 'cr'
    AND cr_id = auth.uid()
  )
  WITH CHECK (
    recipient_type = 'cr'
    AND cr_id = auth.uid()
  );
