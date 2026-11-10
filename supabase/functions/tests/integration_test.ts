// End-to-End Edge Functions Integration Test Suite

import { handleCreateSession } from "../create-session/index.ts";
import { handleEnrollStart } from "../enroll-start/index.ts";
import { handleEnrollComplete } from "../enroll-complete/index.ts";
import { handleVerifyStart } from "../verify-start/index.ts";
import { handleVerifyComplete } from "../verify-complete/index.ts";
import { handleVerifyToken } from "../verify-token/index.ts";
import { db, inMemoryDb } from "../_shared/db.ts";
import { hashSecretKey } from "../_shared/auth.ts";
import { handleApps } from "../apps/index.ts";
import { resetInMemoryRateLimits } from "../_shared/rate_limit.ts";

// These tests exercise the handlers against the in-memory store. Make sure a live
// Supabase project configured in .env is never touched by the test suite.
function forceInMemoryMode() {
  for (const name of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "JWT_PRIVATE_KEY_JWK", "ADAPTIVE_AUTH_ADMIN_TOKEN"]) {
    Deno.env.delete(name);
  }
}

function createMockDrawing(): Array<Array<{ x: number; y: number; t: number }>> {
  const points = [];
  for (let t = 0; t <= Math.PI * 2; t += 0.2) {
    points.push({
      x: 100 + Math.sin(t) * 50,
      y: 100 + Math.sin(2 * t) * 40,
      t: Date.now(),
    });
  }
  return [points];
}

export async function runIntegrationTests(assert: (cond: boolean, msg?: string) => void) {
  forceInMemoryMode();
  inMemoryDb.reset();
  resetInMemoryRateLimits();

  const secretKey = "sk_test_integration";
  const publicKey = "pk_test_integration";
  const origin = "http://localhost:3000";
  inMemoryDb.apps.set("test-app", {
    id: "test-app",
    name: "Integration Test App",
    public_key: publicKey,
    secret_key_hash: await hashSecretKey(secretKey),
    allowed_origins: [origin],
    location_radius_km: 50,
    created_at: new Date().toISOString(),
  });

  // Step 1: POST /create-session for first-time user (Bob)
  const req1 = new Request("http://localhost/create-session", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${secretKey}`,
      "Content-Type": "application/json",
      "Origin": origin,
    },
    body: JSON.stringify({
      userId: "user-bob-100",
      location: { lat: 51.5074, lng: -0.1278 }, // London
    }),
  });

  const res1 = await handleCreateSession(req1);
  const data1 = await res1.json();
  assert(res1.status === 200, `Expected 200, got ${res1.status}`);
  assert(data1.decision === "enroll_required", `Expected enroll_required, got ${data1.decision}`);
  assert(typeof data1.sessionId === "string", "Expected sessionId in response");

  const enrollSessionId = data1.sessionId;

  // Step 2: POST /enroll/start (Drawing)
  const req2 = new Request("http://localhost/enroll/start", {
    method: "POST",
    headers: {
      "x-public-key": publicKey,
      "Content-Type": "application/json",
      "Origin": origin,
    },
    body: JSON.stringify({
      sessionId: enrollSessionId,
      factor: "drawing",
    }),
  });

  const res2 = await handleEnrollStart(req2);
  const data2 = await res2.json();
  assert(res2.status === 200, "Enroll start should succeed");
  assert(data2.factor === "drawing", "Factor should be drawing");

  // Step 3: POST /enroll/complete with 3 valid samples
  const sample = createMockDrawing();
  const req3 = new Request("http://localhost/enroll/complete", {
    method: "POST",
    headers: {
      "x-public-key": publicKey,
      "Content-Type": "application/json",
      "Origin": origin,
    },
    body: JSON.stringify({
      sessionId: enrollSessionId,
      factor: "drawing",
      samples: [sample, sample, sample],
    }),
  });

  const res3 = await handleEnrollComplete(req3);
  const data3 = await res3.json();
  assert(res3.status === 200, `Enroll complete failed: ${JSON.stringify(data3)}`);
  assert(data3.success === true, "Enroll complete should return success");
  assert(typeof data3.token === "string", "Enroll complete should return signed token");

  // Step 4: POST /create-session from SAME location (London) -> Decision: "allow"
  const req4 = new Request("http://localhost/create-session", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${secretKey}`,
      "Content-Type": "application/json",
      "Origin": origin,
    },
    body: JSON.stringify({
      userId: "user-bob-100",
      location: { lat: 51.5074, lng: -0.1278 }, // London
    }),
  });

  const res4 = await handleCreateSession(req4);
  const data4 = await res4.json();
  assert(res4.status === 200, "Create session same location should return 200");
  assert(data4.decision === "allow", `Expected decision 'allow' for same location, got ${data4.decision}`);

  // Step 5: POST /create-session from NEW location (Paris ~343km away) -> Decision: "step_up"
  const req5 = new Request("http://localhost/create-session", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${secretKey}`,
      "Content-Type": "application/json",
      "Origin": origin,
    },
    body: JSON.stringify({
      userId: "user-bob-100",
      location: { lat: 48.8566, lng: 2.3522 }, // Paris
    }),
  });

  const res5 = await handleCreateSession(req5);
  const data5 = await res5.json();
  assert(res5.status === 200, "Create session distant location should return 200");
  assert(data5.decision === "step_up", `Expected decision 'step_up' for distant location, got ${data5.decision}`);
  assert(data5.method === "drawing", `Expected method 'drawing', got ${data5.method}`);
  const stepUpSessionId = data5.sessionId;

  // Step 6: POST /verify/start
  const req6 = new Request("http://localhost/verify/start", {
    method: "POST",
    headers: {
      "x-public-key": publicKey,
      "Content-Type": "application/json",
      "Origin": origin,
    },
    body: JSON.stringify({
      sessionId: stepUpSessionId,
    }),
  });

  const res6 = await handleVerifyStart(req6);
  const data6 = await res6.json();
  assert(res6.status === 200, "Verify start should succeed");
  assert(data6.method === "drawing", "Verify start should return drawing method");

  // Step 7: POST /verify/complete with matching drawing
  const req7 = new Request("http://localhost/verify/complete", {
    method: "POST",
    headers: {
      "x-public-key": publicKey,
      "Content-Type": "application/json",
      "Origin": origin,
    },
    body: JSON.stringify({
      sessionId: stepUpSessionId,
      drawing: sample,
      location: { lat: 48.8566, lng: 2.3522 },
    }),
  });

  const res7 = await handleVerifyComplete(req7);
  const data7 = await res7.json();
  assert(res7.status === 200, `Verify complete should succeed, got: ${JSON.stringify(data7)}`);
  assert(data7.success === true, "Verification should be successful");
  assert(typeof data7.token === "string", "Verification should return signed JWT");
  const verifiedJwt = data7.token;

  // Step 8: POST /verify-token (Server-to-Server validation)
  const req8 = new Request("http://localhost/verify-token", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      token: verifiedJwt,
    }),
  });

  const res8 = await handleVerifyToken(req8);
  const data8 = await res8.json();
  assert(res8.status === 200, `Verify token failed: ${JSON.stringify(data8)}`);
  assert(data8.ok === true, "Token verification should return ok: true");
  assert(data8.userId === "user-bob-100", "Token verification should return correct userId");

  // Step 9: Anti-Replay: Verifying the same token a second time must fail (409)
  const req9 = new Request("http://localhost/verify-token", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      token: verifiedJwt,
    }),
  });

  const res9 = await handleVerifyToken(req9);
  const data9 = await res9.json();
  assert(res9.status === 409, `Replayed token must be rejected with 409, got ${res9.status}`);
  assert(data9.ok === false, "Replayed token verification must fail");

  // Step 10: 3 failed attempts lockout test
  // Create another session requiring step-up
  const reqStepUp = new Request("http://localhost/create-session", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${secretKey}`,
      "Content-Type": "application/json",
      "Origin": origin,
    },
    body: JSON.stringify({
      userId: "user-bob-100",
      location: { lat: 40.7128, lng: -74.0060 }, // New York (~5800km)
    }),
  });
  const resStepUp = await handleCreateSession(reqStepUp);
  const dataStepUp = await resStepUp.json();
  const testLockoutSessionId = dataStepUp.sessionId;

  // Fail 1
  const fail1 = await handleVerifyComplete(new Request("http://localhost/verify/complete", {
    method: "POST",
    headers: { "x-public-key": publicKey, "Content-Type": "application/json", "Origin": origin },
    body: JSON.stringify({ sessionId: testLockoutSessionId, drawing: [[{ x: 1, y: 1 }]] }),
  }));
  assert(fail1.status === 400, "Fail 1 should be 400");

  // Fail 2
  const fail2 = await handleVerifyComplete(new Request("http://localhost/verify/complete", {
    method: "POST",
    headers: { "x-public-key": publicKey, "Content-Type": "application/json", "Origin": origin },
    body: JSON.stringify({ sessionId: testLockoutSessionId, drawing: [[{ x: 1, y: 1 }]] }),
  }));
  assert(fail2.status === 400, "Fail 2 should be 400");

  // Fail 3 -> Lockout trigger!
  const fail3 = await handleVerifyComplete(new Request("http://localhost/verify/complete", {
    method: "POST",
    headers: { "x-public-key": publicKey, "Content-Type": "application/json", "Origin": origin },
    body: JSON.stringify({ sessionId: testLockoutSessionId, drawing: [[{ x: 1, y: 1 }]] }),
  }));
  const dataFail3 = await fail3.json();
  assert(fail3.status === 403, `3rd failure should return 403 lockout, got ${fail3.status}`);
  assert(dataFail3.locked === true, "Response should report locked = true");
}

// Regression tests for security fixes
export async function runSecurityTests(assert: (cond: boolean, msg?: string) => void) {
  forceInMemoryMode();
  inMemoryDb.reset();
  resetInMemoryRateLimits();

  const secretKey = "sk_test_security";
  const publicKey = "pk_test_security";
  const origin = "https://app.example.com";
  inMemoryDb.apps.set("sec-app", {
    id: "sec-app",
    name: "Security Test App",
    public_key: publicKey,
    secret_key_hash: await hashSecretKey(secretKey),
    allowed_origins: [origin],
    location_radius_km: 50,
    created_at: new Date().toISOString(),
  });

  const createSession = async (userId: string, location: { lat: number; lng: number }) =>
    (await handleCreateSession(new Request("http://localhost/create-session", {
      method: "POST",
      headers: { "Authorization": `Bearer ${secretKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ userId, location }),
    }))).json();

  const client = (path: string, body: unknown, reqOrigin: string | null = origin) => {
    const headers: Record<string, string> = { "x-public-key": publicKey, "Content-Type": "application/json" };
    if (reqOrigin) headers["Origin"] = reqOrigin;
    return new Request(`http://localhost/${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  };

  // --- 1. CORS / Origin enforcement ---
  const enroll = await createSession("carol", { lat: 51.5074, lng: -0.1278 });
  const evil = await handleEnrollStart(client("enroll-start", { sessionId: enroll.sessionId, factor: "drawing" }, "https://evil.example"));
  assert(evil.status === 403, `Disallowed origin must get 403, got ${evil.status}`);
  assert(!evil.headers.get("Access-Control-Allow-Origin"), "Disallowed origin must not receive Access-Control-Allow-Origin");

  const good = await handleEnrollStart(client("enroll-start", { sessionId: enroll.sessionId, factor: "drawing" }));
  assert(good.status === 200, `Allowed origin should succeed, got ${good.status}`);
  assert(good.headers.get("Access-Control-Allow-Origin") === origin, "Allowed origin should be reflected");

  const native = await handleEnrollStart(client("enroll-start", { sessionId: enroll.sessionId, factor: "drawing" }, null));
  assert(native.status === 200, `Native (no Origin) request should succeed, got ${native.status}`);

  // Carol enrolls a drawing
  const sample = createMockDrawing();
  const enrolled = await handleEnrollComplete(client("enroll-complete", { sessionId: enroll.sessionId, factor: "drawing", samples: [sample, sample, sample] }));
  assert(enrolled.status === 200, "Carol enrollment should succeed");

  // --- 2. Factor takeover: a step-up session must not allow re-enrollment ---
  const baseline = await createSession("carol", { lat: 51.5074, lng: -0.1278 });
  assert(baseline.decision === "allow", "First login after enrollment sets the baseline");
  const stepUp = await createSession("carol", { lat: 40.7128, lng: -74.006 });
  assert(stepUp.decision === "step_up", "Expected step-up for distant login");
  const attackerDrawing = [[...Array(40)].map((_, i) => ({ x: i * 5, y: 100 + Math.cos(i / 3) * 60, t: i }))];
  const takeoverStart = await handleEnrollStart(client("enroll-start", { sessionId: stepUp.sessionId, factor: "drawing" }));
  assert(takeoverStart.status === 409, `Enroll-start on step-up session must be refused, got ${takeoverStart.status}`);
  const takeover = await handleEnrollComplete(client("enroll-complete", {
    sessionId: stepUp.sessionId, factor: "drawing", samples: [attackerDrawing, attackerDrawing, attackerDrawing],
  }));
  assert(takeover.status === 409, `Enroll-complete on step-up session must be refused, got ${takeover.status}`);
  const reEnrollUsed = await handleEnrollComplete(client("enroll-complete", { sessionId: enroll.sessionId, factor: "drawing", samples: [sample, sample, sample] }));
  assert(reEnrollUsed.status === 409, "A completed enrollment session cannot be reused");

  // --- 3. Passkey bypass: a forged assertion with a known credential id must fail ---
  await createSession("dave", { lat: 51.5074, lng: -0.1278 });
  const daveUser = await db.getAppUser("sec-app", "dave");
  await db.updateAppUserFactor(daveUser!.id, "face");
  await db.saveWebAuthnCredential(daveUser!.id, "known-cred-id", "AAAA", 0, ["internal"]);
  await db.recordLoginHistory(daveUser!.id, 51.5074, -0.1278, null, null, true);
  const daveStep = await createSession("dave", { lat: 48.8566, lng: 2.3522 });
  assert(daveStep.decision === "step_up" && daveStep.method === "face", "Dave should need passkey step-up");
  const vStart = await handleVerifyStart(client("verify-start", { sessionId: daveStep.sessionId }));
  assert(vStart.status === 200, `verify-start (face) should succeed, got ${vStart.status}`);
  const forged = await handleVerifyComplete(client("verify-complete", {
    sessionId: daveStep.sessionId,
    credential: { id: "known-cred-id", rawId: "known-cred-id", type: "public-key", response: { counter: 99 } },
  }));
  const forgedBody = await forged.json();
  assert(forged.status !== 200 && forgedBody.success !== true && !forgedBody.token,
    `Forged passkey assertion must be rejected, got ${forged.status} ${JSON.stringify(forgedBody)}`);

  // --- 4. /apps requires the admin token ---
  const noAdmin = await handleApps(new Request("http://localhost/apps", { method: "POST", body: "{}" }));
  assert(noAdmin.status === 503, `apps must be disabled without an admin token, got ${noAdmin.status}`);
  const adminToken = "test-admin-token-0123456789abcdef0123456789";
  Deno.env.set("ADAPTIVE_AUTH_ADMIN_TOKEN", adminToken);
  try {
    const wrong = await handleApps(new Request("http://localhost/apps", {
      method: "POST", headers: { Authorization: "Bearer nope" }, body: "{}",
    }));
    assert(wrong.status === 401, `Wrong admin token must get 401, got ${wrong.status}`);
    const ok = await handleApps(new Request("http://localhost/apps", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Admin App", allowed_origins: ["*"] }),
    }));
    const okBody = await ok.json();
    assert(ok.status === 201, `Admin should create app, got ${ok.status}`);
    assert(Array.isArray(okBody.app.allowed_origins) && okBody.app.allowed_origins.length === 0,
      "New apps must not accept wildcard origins");
  } finally {
    Deno.env.delete("ADAPTIVE_AUTH_ADMIN_TOKEN");
  }

  // --- 5. Token single-use is atomic ---
  const eveEnroll = await createSession("eve", { lat: 51.5074, lng: -0.1278 });
  const eveDone = await (await handleEnrollComplete(client("enroll-complete", {
    sessionId: eveEnroll.sessionId, factor: "drawing", samples: [sample, sample, sample],
  }))).json();
  const verifyReq = () => handleVerifyToken(new Request("http://localhost/verify-token", {
    method: "POST",
    headers: { "Authorization": `Bearer ${secretKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ token: eveDone.token }),
  }));
  const results = await Promise.all([verifyReq(), verifyReq(), verifyReq()]);
  const okCount = results.filter((r) => r.status === 200).length;
  assert(okCount === 1, `Exactly one concurrent token verification may succeed, got ${okCount}`);
}

if (typeof Deno !== "undefined" && Deno.test) {
  Deno.test("End-to-End Edge Function integration flows", async () => {
    await runIntegrationTests((cond, msg) => {
      if (!cond) throw new Error(msg || "Assertion failed");
    });
  });

  Deno.test("Security regression tests", async () => {
    await runSecurityTests((cond, msg) => {
      if (!cond) throw new Error(msg || "Assertion failed");
    });
  });
}
