// Supabase Cloud Edge Function: apps (Tenant Provisioning for BaaS)
import { db } from "../_shared/db.ts";
import { getAdminToken, hashSecretKey, isAdminRequest } from "../_shared/auth.ts";
import { getCorsHeaders } from "../_shared/cors.ts";

export async function handleApps(req: Request): Promise<Response> {
  const origin = req.headers.get("Origin");
  // Server-side / admin use only: never reflect browser origins.
  const corsHeaders = getCorsHeaders(origin, []);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // Tenant provisioning issues API keys, so it requires the platform admin token.
  if (!getAdminToken()) {
    return new Response(JSON.stringify({ error: "Admin API disabled: ADAPTIVE_AUTH_ADMIN_TOKEN is not configured" }), {
      status: 503,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  if (!(await isAdminRequest(req))) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // POST /functions/v1/apps -> Developer provisions a new app & gets API keys
  if (req.method === "POST") {
    try {
      const body = await req.json().catch(() => ({}));
      const name = body.name || "Untitled Application";
      // No browser origin is trusted unless explicitly listed (native apps send no Origin).
      const allowedOrigins: string[] = Array.isArray(body.allowed_origins)
        ? body.allowed_origins.filter((o: unknown) => typeof o === "string" && o !== "*")
        : [];
      const radiusKm = typeof body.location_radius_km === "number" ? body.location_radius_km : 50.0;

      const randomBytes = new Uint8Array(16);
      crypto.getRandomValues(randomBytes);
      const publicKey = "pk_live_" + Array.from(randomBytes).map((b) => b.toString(16).padStart(2, "0")).join("");

      const secretBytes = new Uint8Array(24);
      crypto.getRandomValues(secretBytes);
      const plaintextSecret = "sk_live_" + Array.from(secretBytes).map((b) => b.toString(16).padStart(2, "0")).join("");
      const secretHash = await hashSecretKey(plaintextSecret);

      const app = await db.createApp(name, publicKey, secretHash, allowedOrigins, radiusKm);
      await db.logAudit(app.id, "app.created", { name, publicKey, radiusKm });

      return new Response(
        JSON.stringify({
          success: true,
          app: {
            id: app.id,
            name: app.name,
            public_key: app.public_key,
            secret_key: plaintextSecret, // Shown once upon creation
            allowed_origins: app.allowed_origins,
            location_radius_km: app.location_radius_km,
            created_at: app.created_at,
          },
          warning: "Please save your secret_key securely. It cannot be retrieved again.",
        }),
        {
          status: 201,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  return new Response(JSON.stringify({ error: "Method not allowed" }), {
    status: 405,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

if (import.meta.main) {
  Deno.serve(handleApps);
}
