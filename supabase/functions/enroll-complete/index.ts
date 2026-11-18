// POST /enroll/complete (Client-Facing)
// Finalizes enrollment of WebAuthn passkey or personal drawing template

import { extractPublicKey } from "../_shared/auth.ts";
import { db } from "../_shared/db.ts";
import { checkIpRateLimit, getClientIp } from "../_shared/rate_limit.ts";
import { getCorsHeaders, getPreflightHeaders, rejectDisallowedOrigin } from "../_shared/cors.ts";
import { createEnrollmentTemplate } from "../_shared/drawing.ts";
import { signAdaptiveToken } from "../_shared/crypto.ts";
import { passkeyContext, verifyPasskeyRegistration } from "../_shared/webauthn.ts";

export async function handleEnrollComplete(req: Request): Promise<Response> {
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
    const { sessionId, factor, credential, samples } = body;

    if (!sessionId || !factor) {
      return new Response(JSON.stringify({ error: "sessionId and factor are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const session = await db.getSession(sessionId);
    if (!session || session.app_id !== app.id) {
      return new Response(JSON.stringify({ error: "Session invalid or expired" }), {
        status: 400,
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
      if (!credential || !credential.id || !credential.response) {
        return new Response(JSON.stringify({ error: "Valid WebAuthn credential response is required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const ctx = passkeyContext(origin, app);
      if (!ctx.ok) {
        return new Response(JSON.stringify({ error: ctx.error }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (!session.challenge) {
        return new Response(JSON.stringify({ error: "Call /enroll-start first" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // The challenge is single-use whether or not verification succeeds
      const expectedChallenge = session.challenge;
      await db.updateSession(session.id, { challenge: null });

      const registration = await verifyPasskeyRegistration(credential, expectedChallenge, ctx.origins, ctx.rpId);
      if (!registration.ok) {
        await db.logAudit(app.id, "enroll.face_id.rejected", { userId: user.external_user_id, reason: registration.error });
        return new Response(JSON.stringify({ error: registration.error }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { credentialId, publicKey: credentialPublicKey, counter, transports } = registration.value;
      await db.saveWebAuthnCredential(user.id, credentialId, credentialPublicKey, counter, transports);
      await db.updateAppUserFactor(user.id, "face");
      await db.updateSession(session.id, { status: "verified", method: "face" });

      // Issue signed JWT token
      const token = await signAdaptiveToken({
        sub: user.external_user_id,
        app_id: app.id,
        method: "face",
        session_id: session.id,
      });

      await db.logAudit(app.id, "enroll.face_id.success", { userId: user.external_user_id });

      return new Response(
        JSON.stringify({
          success: true,
          factor: "face",
          token,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (factor === "drawing") {
      if (!Array.isArray(samples) || samples.length !== 3) {
        return new Response(JSON.stringify({ error: "Exactly 3 drawing samples are required for enrollment" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { template, error } = createEnrollmentTemplate(samples);
      if (!template || error) {
        return new Response(JSON.stringify({ error: error || "Failed to process drawing samples" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      await db.saveDrawingTemplate(user.id, template.samples, template.threshold);
      await db.updateAppUserFactor(user.id, "drawing");
      await db.updateSession(session.id, { status: "verified", method: "drawing" });

      // Issue signed JWT token
      const token = await signAdaptiveToken({
        sub: user.external_user_id,
        app_id: app.id,
        method: "drawing",
        session_id: session.id,
      });

      await db.logAudit(app.id, "enroll.drawing.success", {
        userId: user.external_user_id,
        threshold: template.threshold,
        strokeCount: template.strokeCount,
      });

      return new Response(
        JSON.stringify({
          success: true,
          factor: "drawing",
          threshold: template.threshold,
          token,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ error: "Unsupported factor" }), {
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
  Deno.serve(handleEnrollComplete);
}
