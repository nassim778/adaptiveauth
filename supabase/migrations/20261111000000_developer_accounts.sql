-- Developer self-service accounts
-- Each app belongs to a developer (a Supabase Auth user). Apps created by the platform
-- admin via /apps have no owner. All access still goes through edge functions using the
-- service role; RLS stays enabled with no public policies.

ALTER TABLE public.apps
    ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_apps_owner ON public.apps(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_app_time ON public.sessions(app_id, created_at DESC);
