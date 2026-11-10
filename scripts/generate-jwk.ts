// Generates a persistent ES256 (P-256) private key for signing AdaptiveAuth result tokens.
// Usage: deno run scripts/generate-jwk.ts
// Store the printed JSON as the JWT_PRIVATE_KEY_JWK secret (Supabase) / env var (dev server).

const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
const { kty, crv, x, y, d } = jwk;
console.log(JSON.stringify({ kty, crv, x, y, d }));
