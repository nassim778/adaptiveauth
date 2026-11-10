// CORS handling and Origin enforcement for edge function endpoints
//
// Rules:
// - A browser Origin is only reflected in Access-Control-Allow-Origin when it is
//   explicitly listed in the app's allowed_origins (or the list contains "*").
// - Disallowed origins get NO Access-Control-Allow-Origin header, so the browser
//   blocks the response, and client endpoints additionally reject them with 403.
// - Requests without an Origin header (native mobile apps, server-to-server)
//   are not subject to CORS and are allowed through.

const BASE_HEADERS = {
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-public-key",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
};

export function isOriginAllowed(origin: string | null, allowedOrigins: string[] = []): boolean {
  if (!origin) return true; // Not a browser cross-origin request
  return allowedOrigins.includes("*") || allowedOrigins.includes(origin);
}

export function getCorsHeaders(origin: string | null, allowedOrigins: string[] = []): Record<string, string> {
  if (origin && isOriginAllowed(origin, allowedOrigins)) {
    return { ...BASE_HEADERS, "Access-Control-Allow-Origin": origin };
  }
  return { ...BASE_HEADERS };
}

// Preflight requests carry no x-public-key value, so the app (and its allowlist)
// cannot be resolved yet. Allowing the preflight is safe: the actual request is
// still rejected with 403 and receives no Access-Control-Allow-Origin header.
export function getPreflightHeaders(origin: string | null): Record<string, string> {
  return origin ? { ...BASE_HEADERS, "Access-Control-Allow-Origin": origin } : { ...BASE_HEADERS };
}

// Fully public endpoints (e.g. JWKS)
export function getPublicCorsHeaders(): Record<string, string> {
  return { ...BASE_HEADERS, "Access-Control-Allow-Origin": "*" };
}

export function handleCorsPreflight(req: Request): Response | null {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: getPreflightHeaders(req.headers.get("Origin")) });
  }
  return null;
}

// Returns a 403 response when a browser Origin is not on the app's allowlist.
export function rejectDisallowedOrigin(origin: string | null, allowedOrigins: string[]): Response | null {
  if (isOriginAllowed(origin, allowedOrigins)) return null;
  return new Response(JSON.stringify({ error: "Origin not allowed for this application" }), {
    status: 403,
    headers: { ...BASE_HEADERS, "Content-Type": "application/json" },
  });
}
