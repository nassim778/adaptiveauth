// Authentication & Authorization helpers

export async function hashSecretKey(secretKey: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(secretKey);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function extractPublicKey(req: Request): string | null {
  return req.headers.get("x-public-key") || req.headers.get("X-Public-Key") || null;
}

// Admin authentication for tenant-management endpoints (creating apps / issuing API keys).
// The admin token is configured via ADAPTIVE_AUTH_ADMIN_TOKEN. If it is not configured,
// admin endpoints are disabled (fail closed).
export function getAdminToken(): string | null {
  const value = typeof Deno !== "undefined"
    ? Deno.env.get("ADAPTIVE_AUTH_ADMIN_TOKEN")
    : (globalThis as any).process?.env?.ADAPTIVE_AUTH_ADMIN_TOKEN;
  return value && value.trim().length >= 32 ? value.trim() : null;
}

export async function isAdminRequest(req: Request): Promise<boolean> {
  const expected = getAdminToken();
  const provided = extractBearerToken(req);
  if (!expected || !provided) return false;
  // Compare fixed-length hashes so timing does not leak the token length or prefix.
  return timingSafeEqualHex(await hashSecretKey(provided), await hashSecretKey(expected));
}

function randomHex(bytes: number): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Generates a new public/secret API key pair. Only the secret's hash is ever stored.
export async function generateApiKeys(): Promise<{ publicKey: string; secretKey: string; secretKeyHash: string }> {
  const publicKey = "pk_live_" + randomHex(16);
  const secretKey = "sk_live_" + randomHex(24);
  return { publicKey, secretKey, secretKeyHash: await hashSecretKey(secretKey) };
}

export function generateSecretKey(): string {
  return "sk_live_" + randomHex(24);
}
