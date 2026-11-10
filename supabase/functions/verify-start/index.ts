// POST /verify/start (Client-Facing)
// Initiates step-up challenge: returns WebAuthn assertion request or drawing prompt

import { extractPublicKey } from "../_shared/auth.ts";
import { db } from "../_shared/db.ts";
import { getCorsHeaders, getPreflightHeaders, rejectDisallowedOrigin } from "../_shared/cors.ts";
import { base64UrlEncode } from "../_shared/crypto.ts";
import { rpIdFromOrigin } from "../_shared/webauthn.ts";
import { isUserLockedOut, checkIpRateLimit, getClientIp } from "../_shared/rate_limit.ts";

export async function handleVerifyStart(req: Request): Promise<Response> {
  const origin = req.headers.get("Origin");

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: getPreflightHeaders(origin) });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...getCorsHeaders(origin), "Content-Type": "application/json" },
    });
  }

  try {
    const publicKey = extractPublicKey(req);
    if (!publicKey) {
      return new Response(JSON.stringify({ error: "Missing x-public-key header" }), {
        status: 401,
        headers: { ...getCorsHeaders(origin), "Content-Type": "application/json" },
      });
    }

    const app = await db.getAppByPublicKey(publicKey);
    if (!app) {
      return new Response(JSON.stringify({ error: "Invalid public key" }), {
        status: 401,
        headers: { ...getCorsHeaders(origin), "Content-Type": "application/json" },
      });
    }

    const corsHeaders = getCorsHeaders(origin, app.allowed_origins);

    const originRejection = rejectDisallowedOrigin(origin, app.allowed_origins);
    if (originRejection) return originRejection;

    const rate = await checkIpRateLimit(getClientIp(req));
    if (!rate.allowed) {
      return new Response(JSON.stringify({ error: "Too many requests" }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json", "Retry-After": "60" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const { sessionId } = body;

    if (!sessionId) {
      return new Response(JSON.stringify({ error: "sessionId is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const session = await db.getSession(sessionId);
    if (!session || session.app_id !== app.id) {
      return new Response(JSON.stringify({ error: "Session invalid or expired" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const user = await db.getAppUserById(session.app_user_id);
    if (!user) {
      return new Response(JSON.stringify({ error: "User not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (session.status !== "step_up_required" || session.used) {
      return new Response(JSON.stringify({ error: `Session is not awaiting verification (${session.status})` }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check rate limit / lockout
    const lockout = await isUserLockedOut(user.id);
    if (lockout.locked) {
      return new Response(
        JSON.stringify({
          error: "Account temporarily locked due to repeated failed attempts",
          retryAfterSeconds: lockout.retryAfterSeconds,
        }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const method = session.method || user.factor_type;

    if (method === "face") {
      const credentials = await db.getWebAuthnCredentials(user.id);
      if (credentials.length === 0) {
        return new Response(JSON.stringify({ error: "No passkeys registered for this user" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const rpId = rpIdFromOrigin(origin);
      if (!rpId) {
        return new Response(JSON.stringify({ error: "Passkey verification requires a browser Origin listed in allowed_origins" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const challengeBytes = new Uint8Array(32);
      crypto.getRandomValues(challengeBytes);
      const challenge = base64UrlEncode(challengeBytes);

      await db.updateSession(session.id, { challenge });

      const requestOptions = {
        challenge,
        rpId,
        allowCredentials: credentials.map(c => ({
          id: c.credential_id,
          type: "public-key",
          transports: c.transports,
        })),
        userVerification: "required",
        timeout: 60000,
      };

      return new Response(
        JSON.stringify({
          method: "face",
          sessionId: session.id,
          options: requestOptions,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (method === "drawing") {
      const template = await db.getDrawingTemplate(user.id);
      if (!template) {
        return new Response(JSON.stringify({ error: "No drawing template registered for this user" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(
        JSON.stringify({
          method: "drawing",
          sessionId: session.id,
          canvasDimensions: { width: 300, height: 200 },
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ error: "No second factor configured" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...getCorsHeaders(origin), "Content-Type": "application/json" },
    });
  }
}

if (import.meta.main) {
  Deno.serve(handleVerifyStart);
}
