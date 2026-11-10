-- AdaptiveAuth MVP Initial Migration
-- Tables: apps, app_users, webauthn_credentials, drawing_templates, login_history, sessions, audit_log
-- RLS enabled with NO public access policies (service role bypass only)

-- Enable UUID extension if not enabled
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Apps Table
CREATE TABLE IF NOT EXISTS public.apps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    public_key TEXT UNIQUE NOT NULL,
    secret_key_hash TEXT NOT NULL, -- SHA-256 hash of secret key
    allowed_origins TEXT[] NOT NULL DEFAULT '{}',
    location_radius_km FLOAT NOT NULL DEFAULT 50.0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. App Users Table
CREATE TABLE IF NOT EXISTS public.app_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id UUID NOT NULL REFERENCES public.apps(id) ON DELETE CASCADE,
    external_user_id TEXT NOT NULL,
    factor_type TEXT CHECK (factor_type IN ('face', 'drawing') OR factor_type IS NULL),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(app_id, external_user_id)
);

-- 3. WebAuthn Credentials Table
CREATE TABLE IF NOT EXISTS public.webauthn_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    app_user_id UUID NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
    credential_id TEXT UNIQUE NOT NULL,
    public_key TEXT NOT NULL, -- base64url encoded credential public key
    counter BIGINT NOT NULL DEFAULT 0,
    transports TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Drawing Templates Table
CREATE TABLE IF NOT EXISTS public.drawing_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    app_user_id UUID NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE UNIQUE,
    template JSONB NOT NULL, -- Normalized stroke feature vectors from enrollment samples
    threshold FLOAT NOT NULL, -- Max distance threshold derived from enrollment sample variance
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Login History Table
CREATE TABLE IF NOT EXISTS public.login_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    app_user_id UUID NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
    lat FLOAT,
    lng FLOAT,
    ip TEXT,
    country TEXT,
    success BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Sessions Table
CREATE TABLE IF NOT EXISTS public.sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id UUID NOT NULL REFERENCES public.apps(id) ON DELETE CASCADE,
    app_user_id UUID NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('pending', 'step_up_required', 'verified', 'failed', 'expired')) DEFAULT 'pending',
    method TEXT CHECK (method IN ('face', 'drawing') OR method IS NULL),
    challenge TEXT,
    attempts INT NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '2 minutes'),
    used BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Audit Log Table
CREATE TABLE IF NOT EXISTS public.audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id UUID REFERENCES public.apps(id) ON DELETE SET NULL,
    event TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS on EVERY table with NO public policies
ALTER TABLE public.apps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webauthn_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drawing_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_apps_public_key ON public.apps(public_key);
CREATE INDEX IF NOT EXISTS idx_app_users_lookup ON public.app_users(app_id, external_user_id);
CREATE INDEX IF NOT EXISTS idx_webauthn_cred_user ON public.webauthn_credentials(app_user_id);
CREATE INDEX IF NOT EXISTS idx_drawing_templates_user ON public.drawing_templates(app_user_id);
CREATE INDEX IF NOT EXISTS idx_login_history_user_time ON public.login_history(app_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_status_expiry ON public.sessions(id, expires_at, status);
CREATE INDEX IF NOT EXISTS idx_audit_log_app_event ON public.audit_log(app_id, created_at DESC);

-- Haversine Distance in Kilometers
CREATE OR REPLACE FUNCTION public.haversine_km(
    lat1 FLOAT,
    lon1 FLOAT,
    lat2 FLOAT,
    lon2 FLOAT
) RETURNS FLOAT AS $$
DECLARE
    r FLOAT := 6371.0; -- Earth's mean radius in kilometers
    dlat FLOAT;
    dlon FLOAT;
    a FLOAT;
    c FLOAT;
BEGIN
    IF lat1 IS NULL OR lon1 IS NULL OR lat2 IS NULL OR lon2 IS NULL THEN
        RETURN NULL;
    END IF;

    dlat := radians(lat2 - lat1);
    dlon := radians(lon2 - lon1);

    a := sin(dlat / 2.0)^2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon / 2.0)^2;
    c := 2.0 * asin(sqrt(least(1.0, greatest(0.0, a))));

    RETURN r * c;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Cleanup Expired Sessions
CREATE OR REPLACE FUNCTION public.cleanup_expired_sessions()
RETURNS INT AS $$
DECLARE
    affected_rows INT;
BEGIN
    UPDATE public.sessions
    SET status = 'expired'
    WHERE expires_at < now()
      AND status IN ('pending', 'step_up_required');
    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    RETURN affected_rows;
END;
$$ LANGUAGE plpgsql;
