// BaaS Platform Integration Test (Directly tests Edge Functions & Server SDK)

import { AdaptiveAuthServer } from "../packages/server/src/index.ts";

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

async function runDevTest() {
  const HOST = "http://localhost:54321";
  console.log("==================================================================");
  console.log("🚀 Testing AdaptiveAuth BaaS Dev Platform at " + HOST);
  console.log("==================================================================\n");

  // 1. Provision a real new app via BaaS API
  console.log("[1] Provisioning new tenant application via POST /v1/apps...");
  const appRes = await fetch(`${HOST}/v1/apps`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Enterprise Production App",
      allowed_origins: ["http://localhost:3000"],
      location_radius_km: 40.0,
    }),
  });
  const appData = await appRes.json();
  if (!appData.success || !appData.app.secret_key) {
    throw new Error(`Failed to provision app: ${JSON.stringify(appData)}`);
  }
  console.log(`✅ [1] App provisioned! ID: ${appData.app.id}`);
  console.log(`   Public Key: ${appData.app.public_key}`);
  console.log(`   Secret Key: ${appData.app.secret_key.substring(0, 16)}...`);

  // 2. Instantiate @adaptiveauth/server with newly generated keys
  const server = new AdaptiveAuthServer({
    apiUrl: `${HOST}/functions/v1`,
    secretKey: appData.app.secret_key,
    publicKey: appData.app.public_key,
  });

  const userId = `dev-user-${Date.now()}`;
  const locLondon = { lat: 51.5074, lng: -0.1278 };
  const locNearLondon = { lat: 51.5200, lng: -0.1000 }; // ~2km
  const locParis = { lat: 48.8566, lng: 2.3522 }; // ~343km

  // 3. Create session for new user -> enroll_required
  console.log(`\n[2] createSession for '${userId}' from London...`);
  const s1 = await server.createSession({ userId, location: locLondon });
  if (s1.decision !== "enroll_required") {
    throw new Error(`Expected enroll_required, got: ${JSON.stringify(s1)}`);
  }
  console.log(`✅ [2] Returned decision: 'enroll_required' with sessionId: ${s1.sessionId}`);

  // 4. Enroll drawing factor via client edge function
  console.log(`\n[3] Enrolling personal drawing pattern via POST /functions/v1/enroll-complete...`);
  const mockStrokes = createMockDrawing();
  const enrollRes = await fetch(`${HOST}/functions/v1/enroll-complete`, {
    method: "POST",
    headers: {
      "x-public-key": appData.app.public_key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      sessionId: s1.sessionId,
      factor: "drawing",
      samples: [mockStrokes, mockStrokes, mockStrokes],
    }),
  });
  const enrollData = await enrollRes.json();
  if (!enrollData.success || !enrollData.token) {
    throw new Error(`Enrollment failed: ${JSON.stringify(enrollData)}`);
  }
  console.log(`✅ [3] Enrolled factor 'drawing' successfully. Threshold: ${enrollData.threshold}`);

  // Consume enrollment token
  const initialVerify = await server.verifyToken(enrollData.token);
  if (!initialVerify.ok) throw new Error("Failed to verify initial enrollment token");

  // 5. Subsequent login from same location (London North, 2km <= 40km radius)
  console.log(`\n[4] createSession from same location (London North, 2km delta <= 40km radius)...`);
  const s2 = await server.createSession({ userId, location: locNearLondon });
  if (s2.decision !== "allow") {
    throw new Error(`Expected decision 'allow', got: ${JSON.stringify(s2)}`);
  }
  console.log(`✅ [4] Returned decision: 'allow'! Frictionless login (Distance: ${s2.distanceKm || 0} km).`);

  // 6. Login from location shift (Paris, 343km delta > 40km radius)
  console.log(`\n[5] createSession from shifted location (Paris, 343km delta > 40km radius)...`);
  const s3 = await server.createSession({ userId, location: locParis });
  if (s3.decision !== "step_up" || s3.method !== "drawing") {
    throw new Error(`Expected step_up with drawing, got: ${JSON.stringify(s3)}`);
  }
  console.log(`✅ [5] Returned decision: 'step_up'! Distance: ${s3.distanceKm} km. Session: ${s3.sessionId}`);

  // 7. Complete step-up challenge
  console.log(`\n[6] Submitting candidate drawing to /functions/v1/verify-complete...`);
  const verifyRes = await fetch(`${HOST}/functions/v1/verify-complete`, {
    method: "POST",
    headers: {
      "x-public-key": appData.app.public_key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      sessionId: s3.sessionId,
      drawing: mockStrokes,
      location: locParis,
    }),
  });
  const verifyData = await verifyRes.json();
  if (!verifyData.success || !verifyData.token) {
    throw new Error(`Verification failed: ${JSON.stringify(verifyData)}`);
  }
  console.log(`✅ [6] Biometric drawing verified! Issued ES256 Token: ${verifyData.token.substring(0, 30)}...`);

  // 8. Server verifies token
  console.log(`\n[7] Verifying token using server.verifyToken()...`);
  const verified = await server.verifyToken(verifyData.token);
  if (!verified.ok || verified.userId !== userId) {
    throw new Error(`Token verification failed: ${JSON.stringify(verified)}`);
  }
  console.log(`✅ [7] Token successfully verified by server! User: ${verified.userId}, Method: ${verified.method}`);

  // 9. Anti-Replay check
  console.log(`\n[8] Verifying anti-replay protection...`);
  const replay = await server.verifyToken(verifyData.token);
  if (replay.ok) {
    throw new Error("Security vulnerability: Replayed token was accepted!");
  }
  console.log(`✅ [8] Replay successfully rejected: ${replay.error}`);

  console.log(`\n🎉 ADAPTIVEAUTH BAAS DEV PLATFORM FULLY OPERATIONAL AND VERIFIED!`);
}

runDevTest().catch((e) => {
  console.error("Test failed:", e);
  Deno.exit(1);
});
