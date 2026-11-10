// ES256 (ECDSA P-256 / SHA-256) JWT Signing and Verification using Web Crypto API

export interface JwtPayload {
  sub: string;
  app_id: string;
  method: string;
  session_id: string;
  jti: string;
  iat: number;
  exp: number;
  [key: string]: unknown;
}

export function base64UrlEncode(data: Uint8Array | string): string {
  let bytes: Uint8Array;
  if (typeof data === "string") {
    bytes = new TextEncoder().encode(data);
  } else {
    bytes = data;
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function base64UrlDecode(str: string): Uint8Array {
  let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) {
    base64 += "=";
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// In-memory or env-based key pair
let cachedKeyPair: CryptoKeyPair | null = null;
const KEY_ID = "adaptive-auth-key-1";

function readEnv(name: string): string | undefined {
  if (typeof Deno !== "undefined") return Deno.env.get(name) ?? undefined;
  return (globalThis as any).process?.env?.[name];
}

// An ephemeral key is only acceptable when nothing persists (in-memory dev/test mode)
// or when explicitly opted into. With a real database, every function instance must
// share the same key or tokens signed by one instance fail verification on another.
function ephemeralKeyAllowed(): boolean {
  if (readEnv("ADAPTIVE_AUTH_ALLOW_EPHEMERAL_KEY") === "true") return true;
  return !(readEnv("SUPABASE_URL") && readEnv("SUPABASE_SERVICE_ROLE_KEY"));
}

export async function getSigningKeyPair(): Promise<CryptoKeyPair> {
  if (cachedKeyPair) {
    return cachedKeyPair;
  }

  const envPrivateJwk = readEnv("JWT_PRIVATE_KEY_JWK");

  if (envPrivateJwk) {
    // A configured-but-broken key is a deployment error: fail loudly instead of
    // silently signing with a throwaway key.
    let parsed: JsonWebKey;
    try {
      parsed = JSON.parse(envPrivateJwk);
    } catch {
      throw new Error("JWT_PRIVATE_KEY_JWK is not valid JSON");
    }
    if (parsed.kty !== "EC" || parsed.crv !== "P-256" || !parsed.d) {
      throw new Error("JWT_PRIVATE_KEY_JWK must be an EC P-256 private key (kty=EC, crv=P-256, with d)");
    }
    const privateKey = await crypto.subtle.importKey(
      "jwk",
      { ...parsed, key_ops: ["sign"] },
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign"]
    );
    const { d: _d, ...publicJwk } = parsed;
    const publicKey = await crypto.subtle.importKey(
      "jwk",
      { ...publicJwk, key_ops: ["verify"] },
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["verify"]
    );
    cachedKeyPair = { privateKey, publicKey };
    return cachedKeyPair;
  }

  if (!ephemeralKeyAllowed()) {
    throw new Error(
      "JWT_PRIVATE_KEY_JWK is not set. A persistent signing key is required when a database is configured " +
        "(run `deno run scripts/generate-jwk.ts`), or set ADAPTIVE_AUTH_ALLOW_EPHEMERAL_KEY=true for throwaway local testing."
    );
  }

  console.warn("[AdaptiveAuth] Using an ephemeral signing key (in-memory mode). Tokens will not survive a restart.");
  cachedKeyPair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  );
  return cachedKeyPair;
}

export async function signAdaptiveToken(payload: Omit<JwtPayload, "iat" | "exp" | "jti"> & { jti?: string }): Promise<string> {
  const { privateKey } = await getSigningKeyPair();
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: JwtPayload = {
    ...payload,
    jti: payload.jti || crypto.randomUUID(),
    iat: now,
    exp: now + 120, // 2-minute TTL
  } as JwtPayload;

  const header = {
    alg: "ES256",
    typ: "JWT",
    kid: KEY_ID,
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(fullPayload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const signatureBuffer = await crypto.subtle.sign(
    { name: "ECDSA", hash: { name: "SHA-256" } },
    privateKey,
    new TextEncoder().encode(signingInput)
  );

  // Note: Web Crypto ECDSA produces IEEE P1363 (r || s, 64 bytes for P-256), which is standard for JWS ES256
  const encodedSignature = base64UrlEncode(new Uint8Array(signatureBuffer));
  return `${signingInput}.${encodedSignature}`;
}

export async function verifyAdaptiveToken(token: string): Promise<{ valid: boolean; payload?: JwtPayload; error?: string }> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) {
      return { valid: false, error: "Invalid token structure" };
    }

    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    const headerStr = new TextDecoder().decode(base64UrlDecode(encodedHeader));
    const header = JSON.parse(headerStr);

    if (header.alg !== "ES256") {
      return { valid: false, error: `Unsupported algorithm: ${header.alg}` };
    }

    const payloadStr = new TextDecoder().decode(base64UrlDecode(encodedPayload));
    const payload = JSON.parse(payloadStr) as JwtPayload;

    // Expiry check
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      return { valid: false, error: "Token has expired" };
    }

    const { publicKey } = await getSigningKeyPair();
    const signingInput = `${encodedHeader}.${encodedPayload}`;
    const signatureBytes = base64UrlDecode(encodedSignature);

    const isValid = await crypto.subtle.verify(
      { name: "ECDSA", hash: { name: "SHA-256" } },
      publicKey,
      signatureBytes as unknown as BufferSource,
      new TextEncoder().encode(signingInput)
    );

    if (!isValid) {
      return { valid: false, error: "Invalid cryptographic signature" };
    }

    return { valid: true, payload };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { valid: false, error: `Verification error: ${message}` };
  }
}

export async function getPublicJwks(): Promise<{ keys: Record<string, unknown>[] }> {
  const { publicKey } = await getSigningKeyPair();
  const jwk = await crypto.subtle.exportKey("jwk", publicKey);
  return {
    keys: [
      {
        ...jwk,
        kid: KEY_ID,
        use: "sig",
        alg: "ES256",
      },
    ],
  };
}
