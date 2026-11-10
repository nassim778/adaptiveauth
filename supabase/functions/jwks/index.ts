// GET /jwks
// Exposes the public ES256 key set for external JWT verification

import { getPublicJwks } from "../_shared/crypto.ts";
import { getPublicCorsHeaders } from "../_shared/cors.ts";

export async function handleJwks(req: Request): Promise<Response> {
  const corsHeaders = getPublicCorsHeaders();

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const jwks = await getPublicJwks();
    return new Response(JSON.stringify(jwks), {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=3600",
      },
    });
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
  Deno.serve(handleJwks);
}
