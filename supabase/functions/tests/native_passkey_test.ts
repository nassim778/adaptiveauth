// Native (Android) passkeys: full enroll + step-up flow with a software authenticator that
// produces the same WebAuthn JSON as Android's Credential Manager (origin = android:apk-key-hash:...).

import { handleCreateSession } from "../create-session/index.ts";
import { handleEnrollStart } from "../enroll-start/index.ts";
import { handleEnrollComplete } from "../enroll-complete/index.ts";
import { handleVerifyStart } from "../verify-start/index.ts";
import { handleVerifyComplete } from "../verify-complete/index.ts";
import { handleVerifyToken } from "../verify-token/index.ts";
import { inMemoryDb } from "../_shared/db.ts";
import { hashSecretKey } from "../_shared/auth.ts";
import { resetInMemoryRateLimits } from "../_shared/rate_limit.ts";

const enc = new TextEncoder();

// ---- tiny CBOR encoder (enough for attestation objects and COSE keys) ----
function head(major: number, n: number): number[] {
  if (n < 24) return [(major << 5) | n];
  if (n < 256) return [(major << 5) | 24, n];
  return [(major << 5) | 25, n >> 8, n & 0xff];
}
function cbor(v: unknown): number[] {
  if (typeof v === "number") return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (typeof v === "string") { const b = [...enc.encode(v)]; return [...head(3, b.length), ...b]; }
  if (v instanceof Uint8Array) return [...head(2, v.length), ...v];
  if (v instanceof Map) return [...head(5, v.size), ...[...v].flatMap(([k, x]) => [...cbor(k), ...cbor(x)])];
  if (typeof v === "object" && v) return cbor(new Map(Object.entries(v)));
  throw new Error("unsupported cbor value");
}

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sha256 = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest("SHA-256", b as Uint8Array<ArrayBuffer>));
const concat = (...parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

function derSignature(raw: Uint8Array): Uint8Array {
  const int = (b: Uint8Array) => { let i = 0; while (i < b.length - 1 && b[i] === 0) i++; let x = b.slice(i); if (x[0] & 0x80) x = concat(new Uint8Array([0]), x); return concat(new Uint8Array([0x02, x.length]), x); };
  const body = concat(int(raw.slice(0, 32)), int(raw.slice(32)));
  return concat(new Uint8Array([0x30, body.length]), body);
}

class SoftwareAuthenticator {
  credId = crypto.getRandomValues(new Uint8Array(32));
  counter = 0;
  keys!: CryptoKeyPair;
  constructor(public origin: string) {}

  async register(options: any) {
    this.keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const jwk = await crypto.subtle.exportKey("jwk", this.keys.publicKey);
    const dec = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - s.length % 4) % 4)), (c) => c.charCodeAt(0));
    const cose = new Uint8Array(cbor(new Map<number, unknown>([[1, 2], [3, -7], [-1, 1], [-2, dec(jwk.x!)], [-3, dec(jwk.y!)]])));
    const authData = concat(
      await sha256(enc.encode(options.rp.id)),
      new Uint8Array([0x45]), // UP | UV | AT
      new Uint8Array(4),
      new Uint8Array(16), // AAGUID
      new Uint8Array([0, this.credId.length]), this.credId, cose,
    );
    const clientData = enc.encode(JSON.stringify({ type: "webauthn.create", challenge: options.challenge, origin: this.origin, androidPackageName: "tn.isg.portal" }));
    const attestation = new Uint8Array(cbor({ fmt: "none", attStmt: {}, authData }));
    const id = b64url(this.credId);
    return {
      id, rawId: id, type: "public-key", authenticatorAttachment: "platform", clientExtensionResults: {},
      response: { clientDataJSON: b64url(clientData), attestationObject: b64url(attestation), transports: ["internal", "hybrid"] },
    };
  }

  async authenticate(options: any, originOverride?: string) {
    this.counter++;
    const authData = concat(await sha256(enc.encode(options.rpId)), new Uint8Array([0x05]), new Uint8Array([0, 0, 0, this.counter]));
    const clientData = enc.encode(JSON.stringify({ type: "webauthn.get", challenge: options.challenge, origin: originOverride ?? this.origin, androidPackageName: "tn.isg.portal" }));
    const raw = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, this.keys.privateKey, concat(authData, await sha256(clientData)) as Uint8Array<ArrayBuffer>));
    const id = b64url(this.credId);
    return {
      id, rawId: id, type: "public-key", authenticatorAttachment: "platform", clientExtensionResults: {},
      response: { clientDataJSON: b64url(clientData), authenticatorData: b64url(authData), signature: b64url(derSignature(raw)) },
    };
  }
}

Deno.test("Native Android passkeys: enroll, step-up, verify", async () => {
  for (const n of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "JWT_PRIVATE_KEY_JWK"]) Deno.env.delete(n);
  inMemoryDb.reset();
  resetInMemoryRateLimits();
  const assert = (c: boolean, m: string) => { if (!c) throw new Error(m); };

  const ANDROID_ORIGIN = "android:apk-key-hash:B73FwyZ6OpMHuPZj9hpBvWrfWfXTHo4uPoTMnQF5ODw";
  const secret = "sk_test_native", pk = "pk_test_native";
  inMemoryDb.apps.set("native-app", {
    id: "native-app", name: "Native", public_key: pk, secret_key_hash: await hashSecretKey(secret),
    allowed_origins: [ANDROID_ORIGIN], location_radius_km: 50, created_at: new Date().toISOString(),
    passkey_rp_id: "isg-portal-api.example.dev",
  });

  const server = async (path: string, body: unknown) => {
    const h = path === "create-session" ? handleCreateSession : handleVerifyToken;
    const r = await h(new Request(`http://x/${path}`, { method: "POST", headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }));
    return { status: r.status, json: await r.json() };
  };
  // Native client: x-public-key, NO Origin header
  const client = async (handler: (r: Request) => Promise<Response>, body: unknown) => {
    const r = await handler(new Request("http://x/c", { method: "POST", headers: { "x-public-key": pk, "Content-Type": "application/json" }, body: JSON.stringify(body) }));
    return { status: r.status, json: await r.json() };
  };

  const phone = new SoftwareAuthenticator(ANDROID_ORIGIN);

  // Enroll with a passkey
  const s1 = await server("create-session", { userId: "student-1", location: { lat: 36.81, lng: 10.13 } });
  assert(s1.json.decision === "enroll_required", "expected enroll_required");
  const es = await client(handleEnrollStart, { sessionId: s1.json.sessionId, factor: "face" });
  assert(es.status === 200 && es.json.rp.id === "isg-portal-api.example.dev", `enroll-start uses passkey domain: ${JSON.stringify(es.json)}`);
  const reg = await phone.register(es.json);
  const ec = await client(handleEnrollComplete, { sessionId: s1.json.sessionId, factor: "face", credential: reg });
  assert(ec.status === 200 && typeof ec.json.token === "string", `enroll-complete accepts Android passkey: ${JSON.stringify(ec.json)}`);
  assert((await server("verify-token", { token: ec.json.token })).json.ok === true, "enrollment token verifies");

  // Baseline, then a far login -> passkey step-up
  await server("create-session", { userId: "student-1", location: { lat: 36.81, lng: 10.13 } });
  const far = await server("create-session", { userId: "student-1", location: { lat: 48.85, lng: 2.35 } });
  assert(far.json.decision === "step_up" && far.json.method === "face", "expected face step-up");
  const vs = await client(handleVerifyStart, { sessionId: far.json.sessionId });
  assert(vs.status === 200 && vs.json.options.rpId === "isg-portal-api.example.dev", `verify-start options: ${JSON.stringify(vs.json)}`);
  assert(vs.json.options.allowCredentials[0].id === reg.id, "allowCredentials lists the passkey");

  // Wrong app signature (e.g. a repackaged APK) must be rejected
  const forged = await client(handleVerifyComplete, { sessionId: far.json.sessionId, credential: await phone.authenticate(vs.json.options, "android:apk-key-hash:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA") });
  assert(forged.status !== 200 && !forged.json.token, `foreign app signature rejected: ${JSON.stringify(forged.json)}`);

  // A fresh challenge and the genuine signature succeed
  const vs2 = await client(handleVerifyStart, { sessionId: far.json.sessionId });
  const ok = await client(handleVerifyComplete, { sessionId: far.json.sessionId, credential: await phone.authenticate(vs2.json.options) });
  assert(ok.status === 200 && typeof ok.json.token === "string", `genuine Android assertion verifies: ${JSON.stringify(ok.json)}`);
  const vt = await server("verify-token", { token: ok.json.token });
  assert(vt.json.ok === true && vt.json.method === "face", "step-up token verifies with method face");

  // Apps without native passkey configuration get a clear error
  inMemoryDb.apps.get("native-app")!.passkey_rp_id = null;
  const s2 = await server("create-session", { userId: "student-2" });
  const noCfg = await client(handleEnrollStart, { sessionId: s2.json.sessionId, factor: "face" });
  assert(noCfg.status === 400 && /passkey domain/.test(noCfg.json.error), `unconfigured app gets clear error: ${JSON.stringify(noCfg.json)}`);
});
