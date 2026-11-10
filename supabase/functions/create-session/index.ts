// POST /create-session (Server-to-Server)
// Validates Bearer secret_key, assesses location risk via Haversine distance, and initiates session

import { hashSecretKey, extractBearerToken } from "../_shared/auth.ts";
import { db, haversineKm } from "../_shared/db.ts";
import { getCorsHeaders } from "../_shared/cors.ts";

export async function handleCreateSession(req: Request): Promise<Response> {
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
    // 1. Authenticate server using Bearer secret key
    const secretKey = extractBearerToken(req);
    if (!secretKey) {
      return new Response(JSON.stringify({ error: "Missing or malformed Authorization header" }), {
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

    // 2. Parse request body
    const body = await req.json().catch(() => ({}));
    const { userId, location, ip } = body;

    if (!userId || typeof userId !== "string") {
      return new Response(JSON.stringify({ error: "userId is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 3. Upsert app_user
    const appUser = await db.upsertAppUser(app.id, userId);

    // 4. Check if second factor is enrolled
    if (!appUser.factor_type) {
      const session = await db.createSession(app.id, appUser.id, "pending", null);
      await db.logAudit(app.id, "session.created.enroll_required", { userId, sessionId: session.id });
      return new Response(
        JSON.stringify({
          sessionId: session.id,
          decision: "enroll_required",
          message: "User must enroll a second factor (face or drawing)",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 5. Adaptive Location Check
    const lastLogin = await db.getLastSuccessfulLogin(appUser.id);
    const hasCoordinates = location && typeof location.lat === "number" && typeof location.lng === "number";

    // First login ever: establish baseline
    if (!lastLogin || lastLogin.lat === null || lastLogin.lng === null) {
      if (hasCoordinates) {
        await db.recordLoginHistory(appUser.id, location.lat, location.lng, ip || null, null, true);
      }
      await db.logAudit(app.id, "login.allow.first_login", { userId, location });
      return new Response(
        JSON.stringify({
          decision: "allow",
          message: "First login established baseline location",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Subsequent logins: compute Haversine distance
    if (hasCoordinates) {
      const distanceKm = haversineKm(lastLogin.lat, lastLogin.lng, location.lat, location.lng);
      const radiusKm = app.location_radius_km || 50.0;

      if (distanceKm <= radiusKm) {
        // Location unchanged within tolerance radius
        await db.recordLoginHistory(appUser.id, location.lat, location.lng, ip || null, null, true);
        await db.logAudit(app.id, "login.allow.same_location", {
          userId,
          distanceKm: parseFloat(distanceKm.toFixed(2)),
          radiusKm,
        });
        return new Response(
          JSON.stringify({
            decision: "allow",
            distanceKm: parseFloat(distanceKm.toFixed(2)),
          }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Location shifted beyond radius -> Step-up required
      const session = await db.createSession(app.id, appUser.id, "step_up_required", appUser.factor_type);
      await db.logAudit(app.id, "login.step_up_required.location_delta", {
        userId,
        sessionId: session.id,
        distanceKm: parseFloat(distanceKm.toFixed(2)),
        radiusKm,
        factor: appUser.factor_type,
      });

      return new Response(
        JSON.stringify({
          sessionId: session.id,
          decision: "step_up",
          method: appUser.factor_type,
          distanceKm: parseFloat(distanceKm.toFixed(2)),
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // No coordinates provided (e.g. GPS denied) -> Step-up required as safe fallback
    const session = await db.createSession(app.id, appUser.id, "step_up_required", appUser.factor_type);
    await db.logAudit(app.id, "login.step_up_required.missing_location", {
      userId,
      sessionId: session.id,
      factor: appUser.factor_type,
    });

    return new Response(
      JSON.stringify({
        sessionId: session.id,
        decision: "step_up",
        method: appUser.factor_type,
        fallback: "no_coordinates",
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
  Deno.serve(handleCreateSession);
}
