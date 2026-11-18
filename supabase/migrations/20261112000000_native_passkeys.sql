-- Native (Android) passkeys: the domain used as WebAuthn RP ID for an app's mobile clients.
-- That domain must serve /.well-known/assetlinks.json linking it to the Android app.
ALTER TABLE public.apps ADD COLUMN IF NOT EXISTS passkey_rp_id TEXT;
