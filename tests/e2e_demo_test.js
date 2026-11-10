// Automated End-to-End Verification Test for Definition of Done

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

function createMockCurvedDrawing() {
  const points = [];
  for (let t = 0; t <= Math.PI * 2; t += 0.2) {
    points.push({
      x: 120 + Math.sin(t) * 50,
      y: 100 + Math.sin(2 * t) * 40,
      t: Date.now(),
    });
  }
  return [points];
}

async function run() {
  console.log("=================================================================");
  console.log("🧪 Starting End-to-End Definition-of-Done Verification");
  console.log("   Target: " + BASE_URL);
  console.log("=================================================================\n");

  const username = `user-carol-${Date.now()}`;
  const password = "securePassword123!";
  const locationA = { lat: 51.5074, lng: -0.1278 }; // London Central
  const locationA2 = { lat: 51.5200, lng: -0.1000 }; // London North (~2km away)
  const locationB = { lat: 48.8566, lng: 2.3522 }; // Paris (~343km away)

  // 1. Initial Login -> Should require enrollment
  console.log(`[1] Logging in as new user '${username}' from Location A (London)...`);
  const res1 = await fetch(`${BASE_URL}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, location: locationA }),
  });
  const data1 = await res1.json();
  if (data1.status !== "enroll_required") {
    throw new Error(`Expected enroll_required, got: ${JSON.stringify(data1)}`);
  }
  console.log(`✅ [1] Factor enrollment required as expected. SessionId: ${data1.sessionId}`);

  // 2. Enroll drawing
  console.log(`\n[2] Enrolling personal drawing (3 stroke samples)...`);
  const drawingSample = createMockCurvedDrawing();
  const resEnroll = await fetch(`${BASE_URL}/functions/v1/enroll-complete`, {
    method: "POST",
    headers: {
      "x-public-key": data1.publicKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      sessionId: data1.sessionId,
      factor: "drawing",
      samples: [drawingSample, drawingSample, drawingSample],
    }),
  });
  const dataEnroll = await resEnroll.json();
  if (!dataEnroll.success || !dataEnroll.token) {
    throw new Error(`Enrollment failed: ${JSON.stringify(dataEnroll)}`);
  }
  console.log(`✅ [2] Drawing enrolled successfully! Threshold: ${dataEnroll.threshold}`);

  // Establish initial baseline location via verify-token
  const verifyEnroll = await fetch(`${BASE_URL}/api/verify-step-up`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: dataEnroll.token }),
  });
  const enrollVerified = await verifyEnroll.json();
  if (enrollVerified.status !== "authenticated") {
    throw new Error(`Verification of enrollment token failed: ${JSON.stringify(enrollVerified)}`);
  }

  // 3. Login from SAME Location (Location A2: 2km away <= 50km radius)
  console.log(`\n[3] Logging in from Location A2 (London North, 2km delta, within 50km radius)...`);
  const res3 = await fetch(`${BASE_URL}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, location: locationA2 }),
  });
  const data3 = await res3.json();
  if (data3.status !== "authenticated") {
    throw new Error(`Expected instant authenticated 'allow' for same location, got: ${JSON.stringify(data3)}`);
  }
  console.log(`✅ [3] Frictionless login ALLOWED! No step-up required (Distance: ${data3.distanceKm || 0} km).`);

  // 4. Login from DIFFERENT Location (Location B: Paris, 343km away > 50km radius)
  console.log(`\n[4] Logging in from Location B (Paris, 343km delta > 50km radius)...`);
  const res4 = await fetch(`${BASE_URL}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password, location: locationB }),
  });
  const data4 = await res4.json();
  if (data4.status !== "step_up" || data4.method !== "drawing") {
    throw new Error(`Expected step_up with drawing, got: ${JSON.stringify(data4)}`);
  }
  console.log(`✅ [4] Adaptive step-up TRIGGERED! Distance: ${data4.distanceKm} km. Session: ${data4.sessionId}`);

  // 5. Complete Step-up Drawing Verification
  console.log(`\n[5] Completing step-up verification with matching personal drawing...`);
  const resStepUp = await fetch(`${BASE_URL}/functions/v1/verify-complete`, {
    method: "POST",
    headers: {
      "x-public-key": data4.publicKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      sessionId: data4.sessionId,
      drawing: drawingSample,
      location: locationB,
    }),
  });
  const dataStepUp = await resStepUp.json();
  if (!dataStepUp.success || !dataStepUp.token) {
    throw new Error(`Step-up verification failed: ${JSON.stringify(dataStepUp)}`);
  }
  console.log(`✅ [5] Drawing matched successfully! Score: ${dataStepUp.score}. Issued ES256 JWT Token:`);
  console.log(`   ${dataStepUp.token.substring(0, 35)}...`);

  // 6. Developer Backend Verifies Signed JWT Token
  console.log(`\n[6] Submitting signed token to developer backend /api/verify-step-up...`);
  const resDevVerify = await fetch(`${BASE_URL}/api/verify-step-up`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: dataStepUp.token }),
  });
  const dataDevVerify = await resDevVerify.json();
  if (dataDevVerify.status !== "authenticated" || dataDevVerify.userId !== username) {
    throw new Error(`Developer backend token verification failed: ${JSON.stringify(dataDevVerify)}`);
  }
  console.log(`✅ [6] Developer backend verified the token successfully! Authenticated as '${dataDevVerify.userId}'.`);

  // 7. Anti-Replay: Attempt to verify token a second time
  console.log(`\n[7] Testing Anti-Replay: Attempting to verify same token again...`);
  const resReplay = await fetch(`${BASE_URL}/api/verify-step-up`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: dataStepUp.token }),
  });
  const dataReplay = await resReplay.json();
  if (resReplay.status === 200 || dataReplay.status === "authenticated") {
    throw new Error(`Security vulnerability: Replayed token was accepted!`);
  }
  console.log(`✅ [7] Replayed token successfully rejected with status ${resReplay.status}: ${dataReplay.error}`);

  console.log(`\n🎉 ALL DEFINITION-OF-DONE CRITERIA MET AND VERIFIED!`);
}

run().catch((err) => {
  console.error("❌ E2E test failed:", err);
  process.exit(1);
});
