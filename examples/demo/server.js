// Developer Backend Demo Server (Express)
// Demonstrates integration with AdaptiveAuth via @adaptiveauth/server

import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AdaptiveAuthServer } from "../../packages/server/dist/index.js";

// Import edge function handlers for seamless standalone local dev / demo
import { handleCreateSession } from "../../supabase/functions/create-session/index.ts";
import { handleVerifyToken } from "../../supabase/functions/verify-token/index.ts";
import { handleJwks } from "../../supabase/functions/jwks/index.ts";
import { handleEnrollStart } from "../../supabase/functions/enroll-start/index.ts";
import { handleEnrollComplete } from "../../supabase/functions/enroll-complete/index.ts";
import { handleVerifyStart } from "../../supabase/functions/verify-start/index.ts";
import { handleVerifyComplete } from "../../supabase/functions/verify-complete/index.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Configuration
const ADAPTIVE_AUTH_URL = process.env.ADAPTIVE_AUTH_URL || `http://localhost:${PORT}/functions/v1`;
const SECRET_KEY = process.env.ADAPTIVE_AUTH_SECRET_KEY;
const PUBLIC_KEY = process.env.ADAPTIVE_AUTH_PUBLIC_KEY;
if (!SECRET_KEY || !PUBLIC_KEY) {
  throw new Error("Set ADAPTIVE_AUTH_SECRET_KEY and ADAPTIVE_AUTH_PUBLIC_KEY from the developer console.");
}

const adaptiveAuth = new AdaptiveAuthServer({
  apiUrl: ADAPTIVE_AUTH_URL,
  secretKey: SECRET_KEY,
  publicKey: PUBLIC_KEY,
});

app.use(express.json());

// Serve SDK bundle
app.get("/adaptiveauth.js", (req, res) => {
  res.sendFile(path.resolve(__dirname, "../../packages/sdk/dist/index.global.js"));
});

// Serve static frontend assets
app.use(express.static(path.join(__dirname, "public")));

// --- Mock Developer Backend Authentication Endpoints ---

// 1. User Password Login
app.post("/api/login", async (req, res) => {
  const { username, password, location } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: "Username and password required" });
  }

  console.log(`[Developer Backend] User '${username}' logged in with password. Evaluating location risk...`, location);

  // Call AdaptiveAuth createSession
  const sessionResult = await adaptiveAuth.createSession({
    userId: username,
    location: location || null,
    ip: req.ip,
  });

  console.log(`[Developer Backend] AdaptiveAuth decision:`, sessionResult);

  if (sessionResult.decision === "allow") {
    return res.json({
      status: "authenticated",
      userId: username,
      message: "Login allowed without step-up (same trusted location).",
      distanceKm: sessionResult.distanceKm,
    });
  }

  if (sessionResult.decision === "enroll_required") {
    return res.json({
      status: "enroll_required",
      sessionId: sessionResult.sessionId,
      publicKey: PUBLIC_KEY,
      apiUrl: ADAPTIVE_AUTH_URL,
      message: "Please enroll your second factor (Face ID or Personal Drawing).",
    });
  }

  // decision === "step_up"
  return res.json({
    status: "step_up",
    sessionId: sessionResult.sessionId,
    method: sessionResult.method,
    distanceKm: sessionResult.distanceKm,
    publicKey: PUBLIC_KEY,
    apiUrl: ADAPTIVE_AUTH_URL,
    message: "New or distant location detected. Step-up verification required.",
  });
});

// 2. Step-up token verification (Developer server confirms the issued token)
app.post("/api/verify-step-up", async (req, res) => {
  const { token } = req.body;
  if (!token) {
    return res.status(400).json({ error: "Token is required" });
  }

  console.log(`[Developer Backend] Verifying signed token with AdaptiveAuth...`);
  const verification = await adaptiveAuth.verifyToken(token);
  console.log(`[Developer Backend] Verification result:`, verification);

  if (!verification.ok) {
    return res.status(401).json({
      status: "failed",
      error: verification.error || "Token verification failed",
    });
  }

  return res.json({
    status: "authenticated",
    userId: verification.userId,
    method: verification.method,
    message: "Step-up successfully verified! User is fully authenticated.",
  });
});

// --- Built-in Edge Functions Dispatcher for Local Dev / Testing ---
// Adapts Node.js incoming request to Web Fetch Request/Response
async function dispatchToEdge(handler, req, res) {
  try {
    const fullUrl = `${req.protocol}://${req.get("host")}${req.originalUrl}`;
    const headers = new Headers();
    for (const [key, val] of Object.entries(req.headers)) {
      if (val !== undefined) headers.set(key, Array.isArray(val) ? val.join(", ") : val);
    }

    const fetchReq = new Request(fullUrl, {
      method: req.method,
      headers,
      body: ["GET", "HEAD", "OPTIONS"].includes(req.method) ? undefined : JSON.stringify(req.body),
    });

    const fetchRes = await handler(fetchReq);
    res.status(fetchRes.status);
    fetchRes.headers.forEach((v, k) => res.setHeader(k, v));
    const text = await fetchRes.text();
    res.send(text);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}

app.all("/functions/v1/create-session", (req, res) => dispatchToEdge(handleCreateSession, req, res));
app.all("/functions/v1/verify-token", (req, res) => dispatchToEdge(handleVerifyToken, req, res));
app.all("/functions/v1/jwks", (req, res) => dispatchToEdge(handleJwks, req, res));
app.all("/functions/v1/enroll-start", (req, res) => dispatchToEdge(handleEnrollStart, req, res));
app.all("/functions/v1/enroll-complete", (req, res) => dispatchToEdge(handleEnrollComplete, req, res));
app.all("/functions/v1/verify-start", (req, res) => dispatchToEdge(handleVerifyStart, req, res));
app.all("/functions/v1/verify-complete", (req, res) => dispatchToEdge(handleVerifyComplete, req, res));

app.listen(PORT, () => {
  console.log(`\n===============================================================`);
  console.log(`🚀 AdaptiveAuth Demo Running at http://localhost:${PORT}`);
  console.log(`   - Developer Backend: http://localhost:${PORT}/api/login`);
  console.log(`   - Edge Functions API: ${ADAPTIVE_AUTH_URL}`);
  console.log(`   - Public Key: ${PUBLIC_KEY}`);
  console.log(`===============================================================\n`);
});
