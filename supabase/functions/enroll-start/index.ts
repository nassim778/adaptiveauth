// POST /enroll/start (Client-Facing)
// Initiates second factor enrollment for WebAuthn passkey or biometric drawing pad

import { extractPublicKey } from "../_shared/auth.ts";
import { db } from "../_shared/db.ts";
import { checkIpRateLimit, getClientIp } from "../_shared/rate_limit.ts";
import { getCorsHeaders, getPreflightHeaders, rejectDisallowedOrigin } from "../_shared/cors.ts";
import { base64UrlEncode } from "../_shared/crypto.ts";
import { passkeyContext } from "../_shared/webauthn.ts";

export async function handleEnrollStart(req: Request): Promise<Response> {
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
    const { sessionId, factor } = body;

    if (!sessionId || !factor) {
      return new Response(JSON.stringify({ error: "sessionId and factor are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (factor !== "face" && factor !== "drawing") {
      return new Response(JSON.stringify({ error: "factor must be 'face' or 'drawing'" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const session = await db.getSession(sessionId);
    if (!session || session.app_id !== app.id) {
      return new Response(JSON.stringify({ error: "Session invalid or not found" }), {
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

    // Enrollment is only permitted on a fresh enrollment session for a user who has no
    // second factor yet. Otherwise anyone holding a step-up session (i.e. knowing only the
    // password) could replace the victim's factor with their own and obtain a valid token.
    if (session.status !== "pending" || session.method !== null || session.used || user.factor_type) {
      return new Response(JSON.stringify({ error: "This session cannot be used for enrollment" }), {
        status: 409,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (factor === "face") {
      // Passkeys are bound to an RP ID: the browser origin's hostname, or the app's passkey domain
      const ctx = passkeyContext(origin, app);
      if (!ctx.ok) {
        return new Response(JSON.stringify({ error: ctx.error }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const rpId = ctx.rpId;

      // Generate random 32-byte challenge
      const challengeBytes = new Uint8Array(32);
      crypto.getRandomValues(challengeBytes);
      const challenge = base64UrlEncode(challengeBytes);

      // Save challenge in session
      await db.updateSession(session.id, { challenge });

      const creationOptions = {
        challenge,
        rp: {
          name: app.name,
          id: rpId,
        },
        user: {
          id: base64UrlEncode(user.id),
          name: user.external_user_id,
          displayName: user.external_user_id,
        },
        pubKeyCredParams: [
          { alg: -7, type: "public-key" }, // ES256
          { alg: -257, type: "public-key" }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "preferred",
        },
        timeout: 60000,
        attestation: "none",
      };

      return new Response(JSON.stringify(creationOptions), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Drawing enrollment setup
    return new Response(
      JSON.stringify({
        factor: "drawing",
        requiredSamples: 3,
        canvasDimensions: { width: 300, height: 200 },
        message: "Please provide 3 samples of your personal pattern",
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...getCorsHeaders(origin), "Content-Type": "application/json" },
    });
  }
}

if (import.meta.main) {
  Deno.serve(handleEnrollStart);
}
