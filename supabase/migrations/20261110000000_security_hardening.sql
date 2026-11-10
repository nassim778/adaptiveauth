-- AdaptiveAuth security hardening
-- 1. Persistent, cross-instance verification lockouts and IP rate limits
-- 2. New apps no longer default to any browser origin
-- 3. Internal functions are callable by the service role only

-- Per-user failed verification attempts / lockout
CREATE TABLE IF NOT EXISTS public.verify_lockouts (
    app_user_id UUID PRIMARY KEY REFERENCES public.app_users(id) ON DELETE CASCADE,
    attempts INT NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Fixed-window per-IP request counter
CREATE TABLE IF NOT EXISTS public.ip_rate_limits (
    ip TEXT PRIMARY KEY,
    hits INT NOT NULL DEFAULT 0,
    reset_at TIMESTAMPTZ NOT NULL
);

ALTER TABLE public.verify_lockouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ip_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_ip_rate_limits_reset ON public.ip_rate_limits(reset_at);

-- Atomically records a failed attempt. An expired lock starts a fresh window.
CREATE OR REPLACE FUNCTION public.record_failed_attempt(
    p_app_user_id UUID,
    p_max_attempts INT,
    p_lockout_seconds INT
) RETURNS TABLE(attempts INT, locked_until TIMESTAMPTZ)
LANGUAGE sql
SET search_path = public
AS $$
    INSERT INTO public.verify_lockouts AS v (app_user_id, attempts, locked_until, updated_at)
    VALUES (p_app_user_id, 1, NULL, now())
    ON CONFLICT (app_user_id) DO UPDATE SET
        attempts = CASE WHEN v.locked_until IS NOT NULL AND v.locked_until <= now() THEN 1 ELSE v.attempts + 1 END,
        locked_until = CASE WHEN v.locked_until IS NOT NULL AND v.locked_until <= now() THEN NULL ELSE v.locked_until END,
        updated_at = now();

    UPDATE public.verify_lockouts v
       SET locked_until = now() + make_interval(secs => p_lockout_seconds)
     WHERE v.app_user_id = p_app_user_id
       AND v.attempts >= p_max_attempts
       AND v.locked_until IS NULL;

    SELECT v.attempts, v.locked_until
      FROM public.verify_lockouts v
     WHERE v.app_user_id = p_app_user_id;
$$;

-- Atomically counts a request for an IP; returns the hit count in the current window.
CREATE OR REPLACE FUNCTION public.hit_ip_rate_limit(
    p_ip TEXT,
    p_window_seconds INT
) RETURNS INT
LANGUAGE sql
SET search_path = public
AS $$
    INSERT INTO public.ip_rate_limits AS r (ip, hits, reset_at)
    VALUES (p_ip, 1, now() + make_interval(secs => p_window_seconds))
    ON CONFLICT (ip) DO UPDATE SET
        hits = CASE WHEN r.reset_at <= now() THEN 1 ELSE r.hits + 1 END,
        reset_at = CASE WHEN r.reset_at <= now() THEN now() + make_interval(secs => p_window_seconds) ELSE r.reset_at END
    RETURNING hits;
$$;

-- Housekeeping for stale rate-limit / lockout rows
CREATE OR REPLACE FUNCTION public.cleanup_rate_limits()
RETURNS VOID
LANGUAGE sql
SET search_path = public
AS $$
    DELETE FROM public.ip_rate_limits WHERE reset_at < now() - INTERVAL '1 hour';
    DELETE FROM public.verify_lockouts WHERE updated_at < now() - INTERVAL '1 day'
        AND (locked_until IS NULL OR locked_until < now());
$$;

-- PostgREST exposes public functions to anon/authenticated by default. These must
-- only be reachable through the edge functions (service role).
REVOKE EXECUTE ON FUNCTION public.record_failed_attempt(UUID, INT, INT) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.hit_ip_rate_limit(TEXT, INT) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cleanup_rate_limits() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cleanup_expired_sessions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_failed_attempt(UUID, INT, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.hit_ip_rate_limit(TEXT, INT) TO service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_rate_limits() TO service_role;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_sessions() TO service_role;

-- Apps that were created with the old wildcard default must opt back in explicitly.
UPDATE public.apps SET allowed_origins = '{}' WHERE allowed_origins = ARRAY['*'];
