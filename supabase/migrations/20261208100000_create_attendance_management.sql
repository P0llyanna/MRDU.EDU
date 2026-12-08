-- ==============================================================================
-- Migration: Faculty Attendance Management & Atomic Single-Editor Locking
-- Description:
--   1. Creates public.attendance_sessions with unique (class_id, attendance_date, session_type)
--   2. Creates public.attendance_records with unique (session_id, student_id)
--   3. Adds atomic PL/pgSQL RPC functions:
--      - acquire_attendance_lock
--      - renew_attendance_lock
--      - submit_attendance_atomic
--      - release_attendance_lock
--   4. Enables strict RLS (all writes via service_role Edge Function; Realtime
--      SELECT on attendance_sessions scoped to authorized active faculty)
--   5. Enables Supabase Realtime on public.attendance_sessions
-- ==============================================================================

-- 1. Attendance Sessions Table
CREATE TABLE IF NOT EXISTS public.attendance_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  year_id TEXT NOT NULL,
  class_id TEXT NOT NULL REFERENCES public.department_classes(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  session_type TEXT NOT NULL CHECK (session_type IN ('Forenoon', 'Afternoon')),
  faculty_id UUID REFERENCES public.faculty_profiles(id) ON DELETE SET NULL,
  submission_status TEXT NOT NULL DEFAULT 'draft' CHECK (submission_status IN ('draft', 'submitted')),
  submitted_at TIMESTAMPTZ,
  submitted_by_faculty_id UUID REFERENCES public.faculty_profiles(id) ON DELETE SET NULL,
  lock_owner_faculty_id UUID REFERENCES public.faculty_profiles(id) ON DELETE SET NULL,
  lock_owner_name TEXT,
  lock_token UUID,
  lock_version BIGINT NOT NULL DEFAULT 0,
  lock_acquired_at TIMESTAMPTZ,
  lock_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_attendance_session_class_date_session UNIQUE (class_id, attendance_date, session_type)
);

CREATE INDEX IF NOT EXISTS idx_attendance_sessions_dept_class
  ON public.attendance_sessions(department_id, class_id);

CREATE INDEX IF NOT EXISTS idx_attendance_sessions_lock_expires
  ON public.attendance_sessions(lock_expires_at)
  WHERE lock_owner_faculty_id IS NOT NULL;

-- 2. Attendance Records Table
CREATE TABLE IF NOT EXISTS public.attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.attendance_sessions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  roll_number TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent')),
  marked_by_faculty_id UUID REFERENCES public.faculty_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_attendance_record_session_student UNIQUE (session_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_attendance_records_session_id
  ON public.attendance_records(session_id);

CREATE INDEX IF NOT EXISTS idx_attendance_records_student_id
  ON public.attendance_records(student_id);

-- 3. Row Level Security
ALTER TABLE public.attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;

-- attendance_sessions: only active faculty assigned to the class can SELECT (for Realtime subscriptions).
-- All INSERT/UPDATE/DELETE operations go through service_role Edge Functions / SECURITY DEFINER RPCs.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'attendance_sessions'
      AND policyname = 'attendance_sessions_faculty_select'
  ) THEN
    CREATE POLICY attendance_sessions_faculty_select
      ON public.attendance_sessions
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.faculty_profiles fp
          JOIN public.faculty_class_assignments fca ON fca.faculty_id = fp.id
          WHERE fp.user_id = auth.uid()
            AND fp.is_active = true
            AND fca.class_id = attendance_sessions.class_id
        )
      );
  END IF;
END $$;

-- attendance_records: no direct client access; all reads/writes via service_role Edge Function.

-- 4. Realtime publication for attendance_sessions
ALTER TABLE public.attendance_sessions REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'attendance_sessions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance_sessions;
  END IF;
END $$;

-- 5. Atomic Lock Acquisition RPC
CREATE OR REPLACE FUNCTION public.acquire_attendance_lock(
  p_department_id UUID,
  p_year_id TEXT,
  p_class_id TEXT,
  p_attendance_date DATE,
  p_session_type TEXT,
  p_faculty_id UUID,
  p_faculty_name TEXT,
  p_ttl_seconds INTEGER DEFAULT 120
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.attendance_sessions%ROWTYPE;
  v_now TIMESTAMPTZ := clock_timestamp();
  v_new_token UUID := gen_random_uuid();
  v_ttl INTEGER := GREATEST(30, LEAST(COALESCE(p_ttl_seconds, 120), 600));
BEGIN
  IF p_session_type NOT IN ('Forenoon', 'Afternoon') THEN
    RETURN jsonb_build_object(
      'acquired', false,
      'conflict', false,
      'code', 'INVALID_SESSION_TYPE',
      'error', 'Session must be Forenoon or Afternoon.'
    );
  END IF;

  -- Ensure a session row exists atomically without failing under concurrent requests
  INSERT INTO public.attendance_sessions (
    department_id,
    year_id,
    class_id,
    attendance_date,
    session_type,
    faculty_id,
    submission_status
  )
  VALUES (
    p_department_id,
    p_year_id,
    p_class_id,
    p_attendance_date,
    p_session_type,
    p_faculty_id,
    'draft'
  )
  ON CONFLICT (class_id, attendance_date, session_type) DO NOTHING;

  -- Acquire row-level exclusive lock so concurrent callers serialize cleanly
  SELECT *
  INTO v_session
  FROM public.attendance_sessions
  WHERE class_id = p_class_id
    AND attendance_date = p_attendance_date
    AND session_type = p_session_type
  FOR UPDATE;

  -- Check if another faculty member currently holds an active (unexpired) lock
  IF v_session.lock_owner_faculty_id IS NOT NULL
     AND v_session.lock_expires_at IS NOT NULL
     AND v_session.lock_expires_at > v_now
     AND v_session.lock_owner_faculty_id <> p_faculty_id THEN
    RETURN jsonb_build_object(
      'acquired', false,
      'conflict', true,
      'code', 'LOCKED_BY_OTHER',
      'session', to_jsonb(v_session) - 'lock_token'
    );
  END IF;

  -- Lock is free, expired, or re-acquired by the same faculty (new fencing token & version fences out stale tabs)
  UPDATE public.attendance_sessions
  SET
    lock_owner_faculty_id = p_faculty_id,
    lock_owner_name = p_faculty_name,
    lock_token = v_new_token,
    lock_version = v_session.lock_version + 1,
    lock_acquired_at = v_now,
    lock_expires_at = v_now + make_interval(secs => v_ttl),
    updated_at = v_now
  WHERE id = v_session.id
  RETURNING * INTO v_session;

  RETURN jsonb_build_object(
    'acquired', true,
    'conflict', false,
    'code', 'LOCK_ACQUIRED',
    'session', to_jsonb(v_session)
  );
END;
$$;

-- 6. Atomic Lock Renewal (Heartbeat) RPC
CREATE OR REPLACE FUNCTION public.renew_attendance_lock(
  p_session_id UUID,
  p_faculty_id UUID,
  p_lock_token UUID,
  p_lock_version BIGINT,
  p_ttl_seconds INTEGER DEFAULT 120
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.attendance_sessions%ROWTYPE;
  v_now TIMESTAMPTZ := clock_timestamp();
  v_ttl INTEGER := GREATEST(30, LEAST(COALESCE(p_ttl_seconds, 120), 600));
BEGIN
  SELECT *
  INTO v_session
  FROM public.attendance_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('renewed', false, 'code', 'SESSION_NOT_FOUND', 'error', 'Attendance session not found.');
  END IF;

  IF v_session.lock_owner_faculty_id IS DISTINCT FROM p_faculty_id
     OR v_session.lock_token IS DISTINCT FROM p_lock_token
     OR v_session.lock_version IS DISTINCT FROM p_lock_version THEN
    RETURN jsonb_build_object(
      'renewed', false,
      'code', 'LOCK_LOST',
      'error', 'You no longer own the editing lock for this attendance session.'
    );
  END IF;

  IF v_session.lock_expires_at IS NULL OR v_session.lock_expires_at <= v_now THEN
    RETURN jsonb_build_object(
      'renewed', false,
      'code', 'LOCK_EXPIRED',
      'error', 'Your editing lock has expired. Please re-acquire the lock before saving.'
    );
  END IF;

  UPDATE public.attendance_sessions
  SET
    lock_expires_at = v_now + make_interval(secs => v_ttl),
    updated_at = v_now
  WHERE id = v_session.id
  RETURNING * INTO v_session;

  RETURN jsonb_build_object(
    'renewed', true,
    'code', 'LOCK_RENEWED',
    'session', to_jsonb(v_session)
  );
END;
$$;

-- 7. Atomic Attendance Submit & Lock Release RPC
CREATE OR REPLACE FUNCTION public.submit_attendance_atomic(
  p_session_id UUID,
  p_faculty_id UUID,
  p_lock_token UUID,
  p_lock_version BIGINT,
  p_records JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.attendance_sessions%ROWTYPE;
  v_now TIMESTAMPTZ := clock_timestamp();
  v_record JSONB;
  v_student_id UUID;
  v_roll_number TEXT;
  v_status TEXT;
  v_count INTEGER := 0;
BEGIN
  IF p_records IS NULL OR jsonb_typeof(p_records) <> 'array' OR jsonb_array_length(p_records) = 0 THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 'EMPTY_RECORDS',
      'error', 'Attendance records cannot be empty.'
    );
  END IF;

  SELECT *
  INTO v_session
  FROM public.attendance_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 'SESSION_NOT_FOUND',
      'error', 'Attendance session not found.'
    );
  END IF;

  -- Strict fencing / ownership validation
  IF v_session.lock_owner_faculty_id IS DISTINCT FROM p_faculty_id
     OR v_session.lock_token IS DISTINCT FROM p_lock_token
     OR v_session.lock_version IS DISTINCT FROM p_lock_version THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 'LOCK_CONFLICT',
      'error', 'Your editing lock is no longer valid because another session or faculty member acquired ownership.'
    );
  END IF;

  IF v_session.lock_expires_at IS NULL OR v_session.lock_expires_at <= v_now THEN
    RETURN jsonb_build_object(
      'success', false,
      'code', 'LOCK_EXPIRED',
      'error', 'Your editing lock has expired. Please re-acquire the lock before submitting.'
    );
  END IF;

  -- Upsert each student attendance record atomically inside this transaction.
  -- If any record fails validation or FK constraints, the entire transaction rolls back
  -- and the lock is NOT released.
  FOR v_record IN SELECT * FROM jsonb_array_elements(p_records)
  LOOP
    v_student_id := (v_record->>'studentId')::UUID;
    v_roll_number := TRIM(COALESCE(v_record->>'rollNumber', ''));
    v_status := v_record->>'status';

    IF v_student_id IS NULL OR v_roll_number = '' OR v_status NOT IN ('present', 'absent') THEN
      RAISE EXCEPTION 'Invalid attendance record payload for studentId=%', COALESCE(v_record->>'studentId', 'null');
    END IF;

    INSERT INTO public.attendance_records (
      session_id,
      student_id,
      roll_number,
      status,
      marked_by_faculty_id,
      updated_at
    )
    VALUES (
      v_session.id,
      v_student_id,
      v_roll_number,
      v_status,
      p_faculty_id,
      v_now
    )
    ON CONFLICT (session_id, student_id)
    DO UPDATE SET
      roll_number = EXCLUDED.roll_number,
      status = EXCLUDED.status,
      marked_by_faculty_id = EXCLUDED.marked_by_faculty_id,
      updated_at = v_now;

    v_count := v_count + 1;
  END LOOP;

  -- Only after all attendance_records are persisted, mark submitted and release the lock
  UPDATE public.attendance_sessions
  SET
    faculty_id = p_faculty_id,
    submission_status = 'submitted',
    submitted_at = v_now,
    submitted_by_faculty_id = p_faculty_id,
    lock_owner_faculty_id = NULL,
    lock_owner_name = NULL,
    lock_token = NULL,
    lock_acquired_at = NULL,
    lock_expires_at = NULL,
    updated_at = v_now
  WHERE id = v_session.id
  RETURNING * INTO v_session;

  RETURN jsonb_build_object(
    'success', true,
    'code', 'ATTENDANCE_SUBMITTED',
    'savedCount', v_count,
    'session', to_jsonb(v_session) - 'lock_token'
  );
END;
$$;

-- 8. Atomic Lock Release RPC (when faculty explicitly cancels editing without submitting)
CREATE OR REPLACE FUNCTION public.release_attendance_lock(
  p_session_id UUID,
  p_faculty_id UUID,
  p_lock_token UUID,
  p_lock_version BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session public.attendance_sessions%ROWTYPE;
  v_now TIMESTAMPTZ := clock_timestamp();
BEGIN
  SELECT *
  INTO v_session
  FROM public.attendance_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('released', false, 'code', 'SESSION_NOT_FOUND');
  END IF;

  IF v_session.lock_owner_faculty_id IS DISTINCT FROM p_faculty_id
     OR v_session.lock_token IS DISTINCT FROM p_lock_token
     OR v_session.lock_version IS DISTINCT FROM p_lock_version THEN
    RETURN jsonb_build_object('released', false, 'code', 'LOCK_NOT_OWNED');
  END IF;

  UPDATE public.attendance_sessions
  SET
    lock_owner_faculty_id = NULL,
    lock_owner_name = NULL,
    lock_token = NULL,
    lock_acquired_at = NULL,
    lock_expires_at = NULL,
    updated_at = v_now
  WHERE id = v_session.id
  RETURNING * INTO v_session;

  RETURN jsonb_build_object(
    'released', true,
    'code', 'LOCK_RELEASED',
    'session', to_jsonb(v_session) - 'lock_token'
  );
END;
$$;

-- Restrict RPC execution to service_role only (never callable directly from browser anon/authenticated)
REVOKE ALL ON FUNCTION public.acquire_attendance_lock(UUID, TEXT, TEXT, DATE, TEXT, UUID, TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.renew_attendance_lock(UUID, UUID, UUID, BIGINT, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_attendance_atomic(UUID, UUID, UUID, BIGINT, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_attendance_lock(UUID, UUID, UUID, BIGINT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.acquire_attendance_lock(UUID, TEXT, TEXT, DATE, TEXT, UUID, TEXT, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.renew_attendance_lock(UUID, UUID, UUID, BIGINT, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.submit_attendance_atomic(UUID, UUID, UUID, BIGINT, JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_attendance_lock(UUID, UUID, UUID, BIGINT) TO service_role;

NOTIFY pgrst, 'reload schema';
