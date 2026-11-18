// POST /verify-complete (Client-Facing)
// Verifies WebAuthn assertion or compares drawing strokes via DTW; issues signed JWT on success

import { extractPublicKey } from "../_shared/auth.ts";
import { db } from "../_shared/db.ts";
import { getCorsHeaders, getPreflightHeaders, rejectDisallowedOrigin } from "../_shared/cors.ts";
import { verifyDrawing } from "../_shared/drawing.ts";
import { signAdaptiveToken } from "../_shared/crypto.ts";
import { passkeyContext, verifyPasskeyAssertion } from "../_shared/webauthn.ts";
import { isUserLockedOut, recordFailedAttempt, clearFailedAttempts, checkIpRateLimit, getClientIp } from "../_shared/rate_limit.ts";

export async function handleVerifyComplete(req: Request): Promise<Response> {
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
    const { sessionId, credential, drawing, location } = body;

    if (!sessionId) {
      return new Response(JSON.stringify({ error: "sessionId is required" }), {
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

    if (session.status !== "step_up_required" || session.used) {
      return new Response(JSON.stringify({ error: `Session is not awaiting verification (${session.status})` }), {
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

    // Check lockout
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
    let verified = false;
    let failureReason = "Verification failed";
    let score = 0;

    // 1. WebAuthn Face ID / Passkey Verification (cryptographic signature check)
    if (method === "face") {
      const ctx = passkeyContext(origin, app);
      const expectedChallenge = session.challenge;
      if (!credential || !credential.id || !credential.response) {
        failureReason = "WebAuthn credential assertion response missing";
      } else if (!ctx.ok) {
        failureReason = ctx.error;
      } else if (!expectedChallenge) {
        failureReason = "Call /verify-start first";
      } else {
        // Challenge is single-use: clear it before verifying so it can never be replayed
        await db.updateSession(session.id, { challenge: null });
        const storedCred = await db.getWebAuthnCredentialById(credential.id);
        if (!storedCred || storedCred.app_user_id !== user.id) {
          failureReason = "Unknown or unmatched credential for this user";
        } else {
          const assertion = await verifyPasskeyAssertion(credential, storedCred, expectedChallenge, ctx.origins, ctx.rpId);
          if (assertion.ok) {
            await db.updateWebAuthnCounter(storedCred.credential_id, assertion.newCounter);
            verified = true;
          } else {
            failureReason = assertion.error;
          }
        }
      }
    }
    // 2. Biometric Drawing Verification
    else if (method === "drawing") {
      if (!drawing || !Array.isArray(drawing)) {
        failureReason = "Valid drawing strokes required";
      } else {
        const templateRecord = await db.getDrawingTemplate(user.id);
        if (!templateRecord) {
          failureReason = "No drawing template enrolled";
        } else {
          const result = verifyDrawing(drawing, {
            samples: templateRecord.template,
            threshold: templateRecord.threshold,
            strokeCount: templateRecord.template[0]?.length || 1,
          });

          score = result.score;
          if (result.matched) {
            verified = true;
          } else {
            failureReason = result.reason || `Similarity below threshold (distance: ${result.distance})`;
          }
        }
      }
    } else {
      failureReason = "Unknown verification factor";
    }

    // Handle Failure
    if (!verified) {
      session.attempts += 1;
      const lockoutState = await recordFailedAttempt(user.id);

      if (session.attempts >= 3 || lockoutState.locked) {
        await db.updateSession(session.id, { status: "failed", attempts: session.attempts });
        await db.logAudit(app.id, "verify.failed.lockout", {
          userId: user.external_user_id,
          sessionId: session.id,
          attempts: session.attempts,
        });

        return new Response(
          JSON.stringify({
            success: false,
            error: "Maximum verification attempts exceeded. Account temporarily locked.",
            locked: true,
            attemptsRemaining: 0,
          }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      await db.updateSession(session.id, { attempts: session.attempts });
      await db.logAudit(app.id, "verify.failed.attempt", {
        userId: user.external_user_id,
        sessionId: session.id,
        attempts: session.attempts,
        reason: failureReason,
      });

      return new Response(
        JSON.stringify({
          success: false,
          error: failureReason,
          attemptsRemaining: 3 - session.attempts,
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Handle Success
    await clearFailedAttempts(user.id);
    await db.updateSession(session.id, { status: "verified" });

    // Record verified location
    const lat = location?.lat ?? null;
    const lng = location?.lng ?? null;
    await db.recordLoginHistory(user.id, lat, lng, null, null, true);

    // Issue signed short-lived ES256 JWT
    const token = await signAdaptiveToken({
      sub: user.external_user_id,
      app_id: app.id,
      method: method || "unknown",
      session_id: session.id,
    });

    await db.logAudit(app.id, "verify.success", {
      userId: user.external_user_id,
      sessionId: session.id,
      method,
    });

    return new Response(
      JSON.stringify({
        success: true,
        token,
        method,
        score,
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
  Deno.serve(handleVerifyComplete);
}
