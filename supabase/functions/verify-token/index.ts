// POST /verify-token (Server-to-Server)
// Validates signature, expiry, app ownership, and single-use status of issued JWT tokens

import { hashSecretKey, extractBearerToken } from "../_shared/auth.ts";
import { db } from "../_shared/db.ts";
import { verifyAdaptiveToken } from "../_shared/crypto.ts";
import { getCorsHeaders } from "../_shared/cors.ts";

export async function handleVerifyToken(req: Request): Promise<Response> {
  const origin = req.headers.get("Origin");
  const corsHeaders = getCorsHeaders(origin);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    // 1. Verify Bearer secret key
    const secretKey = extractBearerToken(req);
    if (!secretKey) {
      return new Response(JSON.stringify({ error: "Missing Authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const secretHash = await hashSecretKey(secretKey);
    const app = await db.getAppBySecretKeyHash(secretHash);
    if (!app) {
      return new Response(JSON.stringify({ error: "Invalid secret key" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 2. Parse token
    const body = await req.json().catch(() => ({}));
    const { token } = body;
    if (!token || typeof token !== "string") {
      return new Response(JSON.stringify({ error: "token is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 3. Cryptographically verify token
    const verification = await verifyAdaptiveToken(token);
    if (!verification.valid || !verification.payload) {
      return new Response(JSON.stringify({ ok: false, error: verification.error || "Invalid token" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const payload = verification.payload;

    // 4. Validate app match
    if (payload.app_id !== app.id) {
      return new Response(JSON.stringify({ ok: false, error: "Token was not issued for this application" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 5. Enforce single-use via session record
    const session = await db.getSession(payload.session_id);
    if (!session) {
      return new Response(JSON.stringify({ ok: false, error: "Associated session not found" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (session.app_id !== app.id) {
      return new Response(JSON.stringify({ ok: false, error: "Token was not issued for this application" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Atomically consume the session: only one concurrent caller can succeed.
    const consumed = await db.markSessionUsed(session.id);
    if (!consumed) {
      await db.logAudit(app.id, "token.replay_detected", { sessionId: session.id, jti: payload.jti });
      return new Response(JSON.stringify({ ok: false, error: "Token has already been consumed (replay prevention)" }), {
        status: 409,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    await db.logAudit(app.id, "token.verified_success", { sessionId: session.id, userId: payload.sub });

    return new Response(
      JSON.stringify({
        ok: true,
        userId: payload.sub,
        method: payload.method,
        sessionId: payload.session_id,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
}

// Supabase / Deno handler
if (import.meta.main) {
  Deno.serve(handleVerifyToken);
}
