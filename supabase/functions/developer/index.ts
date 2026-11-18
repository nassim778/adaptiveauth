// POST /developer (Developer dashboard API)
// Self-service for signed-up developers: manage their own apps and API keys.
// Auth: "Authorization: Bearer <Supabase Auth access token>" of a developer with a confirmed email.
//
// Body: { "action": "...", ...params }
//   list_apps                                          -> { apps }
//   create_app    { name, allowed_origins?, location_radius_km? } -> { app (with secret_key, shown once) }
//   update_app    { app_id, name?, allowed_origins?, location_radius_km? } -> { app }
//   rotate_secret { app_id }                            -> { secret_key (shown once) }
//   delete_app    { app_id }                            -> { deleted: true }
//   activity      { app_id }                            -> { sessions, logs }

import { db, type PublicAppRecord } from "../_shared/db.ts";
import { extractBearerToken, generateApiKeys, generateSecretKey, hashSecretKey } from "../_shared/auth.ts";
import { getPublicCorsHeaders } from "../_shared/cors.ts";
import { checkIpRateLimit, getClientIp } from "../_shared/rate_limit.ts";
import { ANDROID_ORIGIN_PREFIX } from "../_shared/webauthn.ts";

export const MAX_APPS_PER_DEVELOPER = 5;
const MAX_ORIGINS = 10;

// Bearer-token API (no cookies), so any origin may call it: a token is still required.
const corsHeaders = getPublicCorsHeaders();

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Accepts exact browser origins: https://host[:port], or http:// only for localhost.
export function validateOrigins(input: unknown): { origins?: string[]; error?: string } {
  if (input === undefined) return { origins: [] };
  if (!Array.isArray(input)) return { error: "allowed_origins must be an array" };
  if (input.length > MAX_ORIGINS) return { error: `At most ${MAX_ORIGINS} allowed origins` };
  const out: string[] = [];
  for (const raw of input) {
    if (typeof raw !== "string") return { error: "Each origin must be a string" };
    // Native Android app identity: android:apk-key-hash:<base64url SHA-256 of the signing certificate>
    if (raw.trim().startsWith(ANDROID_ORIGIN_PREFIX)) {
      const value = raw.trim();
      if (!/^android:apk-key-hash:[A-Za-z0-9_-]{43}$/.test(value)) return { error: `Invalid Android app signature: ${raw}` };
      if (!out.includes(value)) out.push(value);
      continue;
    }
    const value = raw.trim().replace(/\/+$/, "");
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return { error: `Invalid origin: ${raw}` };
    }
    const isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.origin !== value) return { error: `Use an origin only (scheme://host[:port]), got: ${raw}` };
    if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocal)) {
      return { error: `Origins must use https (http is allowed for localhost only): ${raw}` };
    }
    if (!out.includes(value)) out.push(value);
  }
  return { origins: out };
}

function validateName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const name = input.trim();
  return name.length >= 1 && name.length <= 80 ? name : null;
}

// Passkey domain for native apps: a plain hostname (it must serve /.well-known/assetlinks.json)
export function validateRpId(input: unknown): { value?: string | null; error?: string } {
  if (input === null || input === "") return { value: null };
  if (typeof input !== "string") return { error: "passkey_rp_id must be a domain name" };
  const v = input.trim().toLowerCase();
  if (v.length > 253 || !/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(v)) {
    return { error: "Passkey domain must be a hostname like auth.example.com" };
  }
  return { value: v };
}

function validateRadius(input: unknown): number | null {
  return typeof input === "number" && Number.isFinite(input) && input >= 1 && input <= 20000 ? input : null;
}

async function getOwnedApp(appId: unknown, ownerId: string) {
  if (typeof appId !== "string" || !appId) return null;
  const app = await db.getAppById(appId);
  return app && app.owner_id === ownerId ? app : null;
}

function publicView(app: PublicAppRecord & { secret_key_hash?: string }) {
  const { secret_key_hash: _h, owner_id: _o, ...rest } = app;
  return rest;
}

export async function handleDeveloper(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  try {
    const rate = await checkIpRateLimit(getClientIp(req));
    if (!rate.allowed) return json(429, { error: "Too many requests" });

    const token = extractBearerToken(req);
    const developer = token ? await db.getDeveloperByAccessToken(token) : null;
    if (!developer) return json(401, { error: "Sign in with a confirmed account" });

    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    if (action === "list_apps") {
      const apps = await db.listAppsByOwner(developer.id);
      return json(200, { apps: apps.map(publicView), limit: MAX_APPS_PER_DEVELOPER });
    }

    if (action === "create_app") {
      const name = validateName(body.name);
      if (!name) return json(400, { error: "name is required (1-80 characters)" });
      const { origins, error } = validateOrigins(body.allowed_origins);
      if (error) return json(400, { error });
      const radius = body.location_radius_km === undefined ? 50 : validateRadius(body.location_radius_km);
      if (radius === null) return json(400, { error: "location_radius_km must be between 1 and 20000" });

      const existing = await db.listAppsByOwner(developer.id);
      if (existing.length >= MAX_APPS_PER_DEVELOPER) {
        return json(403, { error: `App limit reached (${MAX_APPS_PER_DEVELOPER} per account)` });
      }

      const keys = await generateApiKeys();
      const app = await db.createApp(name, keys.publicKey, keys.secretKeyHash, origins!, radius, developer.id);
      await db.logAudit(app.id, "app.created", { name, by: "developer", radiusKm: radius });
      return json(201, {
        app: { ...publicView(app), secret_key: keys.secretKey },
        warning: "Save your secret_key now. It cannot be shown again.",
      });
    }

    // Everything below acts on one of the developer's own apps
    const app = await getOwnedApp(body.app_id, developer.id);
    if (!app) return json(404, { error: "App not found" });

    if (action === "update_app") {
      const updates: { name?: string; allowed_origins?: string[]; location_radius_km?: number; passkey_rp_id?: string | null } = {};
      if (body.passkey_rp_id !== undefined) {
        const { value, error } = validateRpId(body.passkey_rp_id);
        if (error) return json(400, { error });
        updates.passkey_rp_id = value ?? null;
      }
      if (body.name !== undefined) {
        const name = validateName(body.name);
        if (!name) return json(400, { error: "name must be 1-80 characters" });
        updates.name = name;
      }
      if (body.allowed_origins !== undefined) {
        const { origins, error } = validateOrigins(body.allowed_origins);
        if (error) return json(400, { error });
        updates.allowed_origins = origins;
      }
      if (body.location_radius_km !== undefined) {
        const radius = validateRadius(body.location_radius_km);
        if (radius === null) return json(400, { error: "location_radius_km must be between 1 and 20000" });
        updates.location_radius_km = radius;
      }
      const updated = await db.updateApp(app.id, updates);
      await db.logAudit(app.id, "app.updated", { fields: Object.keys(updates) });
      return json(200, { app: updated ? publicView(updated) : null });
    }

    if (action === "rotate_secret") {
      const secretKey = generateSecretKey();
      await db.updateApp(app.id, { secret_key_hash: await hashSecretKey(secretKey) });
      await db.logAudit(app.id, "app.secret_rotated", {});
      return json(200, { secret_key: secretKey, warning: "The previous secret key no longer works." });
    }

    if (action === "delete_app") {
      await db.deleteApp(app.id);
      return json(200, { deleted: true });
    }

    if (action === "activity") {
      const [sessions, logs] = await Promise.all([
        db.listSessionsByApp(app.id, 50),
        db.listAuditLogs(app.id, 50),
      ]);
      return json(200, { sessions, logs });
    }

    return json(400, { error: "Unknown action" });
  } catch (err: unknown) {
    console.error("developer endpoint error:", err);
    return json(500, { error: "Internal error" });
  }
}

if (import.meta.main) {
  Deno.serve(handleDeveloper);
}
