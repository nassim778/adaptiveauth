// Unit tests for Web Crypto ES256 JWT Signing and Secret Key Hashing

import {
  signAdaptiveToken,
  verifyAdaptiveToken,
  getPublicJwks,
} from "../_shared/crypto.ts";
import { hashSecretKey, timingSafeEqualHex } from "../_shared/auth.ts";

export async function runCryptoTests(assert: (cond: boolean, msg?: string) => void) {
  // Unit tests use a throwaway key; never the deployment key from .env
  Deno.env.delete("JWT_PRIVATE_KEY_JWK");
  Deno.env.set("ADAPTIVE_AUTH_ALLOW_EPHEMERAL_KEY", "true");
  // Test 1: Secret Key SHA-256 Hashing & Timing-safe comparison
  const secretKey = "sk_live_test_secret_123456789";
  const hash1 = await hashSecretKey(secretKey);
  const hash2 = await hashSecretKey(secretKey);
  assert(hash1 === hash2, "Hashing same secret must produce identical hash");
  assert(timingSafeEqualHex(hash1, hash2), "Timing-safe equality must pass for identical hashes");

  const diffSecret = "sk_live_test_secret_different";
  const hashDiff = await hashSecretKey(diffSecret);
  assert(!timingSafeEqualHex(hash1, hashDiff), "Timing-safe equality must fail for different hashes");

  // Test 2: Sign and verify valid ES256 token
  const token = await signAdaptiveToken({
    sub: "user-alice",
    app_id: "00000000-0000-0000-0000-000000000001",
    method: "drawing",
    session_id: "sess-12345",
  });

  assert(typeof token === "string" && token.split(".").length === 3, "Token must be a valid 3-part JWS");

  const verification = await verifyAdaptiveToken(token);
  assert(verification.valid, `Token verification failed: ${verification.error}`);
  assert(verification.payload?.sub === "user-alice", "Subject mismatch");
  assert(verification.payload?.method === "drawing", "Method mismatch");
  assert(verification.payload?.session_id === "sess-12345", "Session id mismatch");

  // Test 3: Tampered payload fails verification
  const [header, payload, sig] = token.split(".");
  const decodedPayload = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
  decodedPayload.sub = "user-attacker"; // Alter subject
  const tamperedPayloadB64 = btoa(JSON.stringify(decodedPayload)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const tamperedToken = `${header}.${tamperedPayloadB64}.${sig}`;

  const tamperedResult = await verifyAdaptiveToken(tamperedToken);
  assert(!tamperedResult.valid, "Tampered token signature verification must fail");

  // Test 4: JWKS export contains public key
  const jwks = await getPublicJwks();
  assert(Array.isArray(jwks.keys) && jwks.keys.length > 0, "JWKS must export key array");
  assert(jwks.keys[0].kty === "EC", "JWKS key type must be EC");
  assert(jwks.keys[0].crv === "P-256", "JWKS curve must be P-256");
  assert(jwks.keys[0].alg === "ES256", "JWKS algorithm must be ES256");
}

if (typeof Deno !== "undefined" && Deno.test) {
  Deno.test("Crypto and ES256 JWT tests", async () => {
    await runCryptoTests((cond, msg) => {
      if (!cond) throw new Error(msg || "Assertion failed");
    });
  });
}
