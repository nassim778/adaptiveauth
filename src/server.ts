// AdaptiveAuth BaaS Developer Server & Developer Portal
// Android-only API + developer console for keys and integration

import http from "node:http";
import url from "node:url";
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import { handleCreateSession } from "../supabase/functions/create-session/index.ts";
import { handleVerifyToken } from "../supabase/functions/verify-token/index.ts";
import { handleJwks } from "../supabase/functions/jwks/index.ts";
import { handleEnrollStart } from "../supabase/functions/enroll-start/index.ts";
import { handleEnrollComplete } from "../supabase/functions/enroll-complete/index.ts";
import { handleVerifyStart } from "../supabase/functions/verify-start/index.ts";
import { handleVerifyComplete } from "../supabase/functions/verify-complete/index.ts";

import { db } from "../supabase/functions/_shared/db.ts";
import { getAdminToken, hashSecretKey, isAdminRequest } from "../supabase/functions/_shared/auth.ts";

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 54321;
const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "public");
const ANDROID_FUNCTIONS = [
  "create-session",
  "verify-token",
  "enroll-start",
  "enroll-complete",
  "verify-start",
  "verify-complete",
];

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

async function nodeToFetchRequest(req: http.IncomingMessage, bodyBuffer: Buffer): Promise<Request> {
  const protocol = req.headers["x-forwarded-proto"] || "http";
  const host = req.headers.host || `localhost:${PORT}`;
  const fullUrl = `${protocol}://${host}${req.url}`;

  const headers = new Headers();
  for (const [key, val] of Object.entries(req.headers)) {
    if (val !== undefined) {
      headers.set(key, Array.isArray(val) ? val.join(", ") : val);
    }
  }

  const hasBody = ["POST", "PUT", "PATCH"].includes(req.method || "");
  return new Request(fullUrl, {
    method: req.method,
    headers,
    body: hasBody && bodyBuffer.length > 0 ? new Uint8Array(bodyBuffer) : undefined,
  });
}

async function sendFetchResponse(fetchRes: Response, res: http.ServerResponse) {
  res.statusCode = fetchRes.status;
  fetchRes.headers.forEach((v, k) => {
    res.setHeader(k, v);
  });
  const buf = await fetchRes.arrayBuffer();
  res.end(Buffer.from(buf));
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(payload));
}

function servePublicFile(pathname: string, res: http.ServerResponse): boolean {
  const relative = pathname === "/" || pathname === "/dashboard" ? "/index.html" : pathname;
  const resolved = path.resolve(PUBLIC_DIR, "." + relative);
  if (!resolved.startsWith(PUBLIC_DIR)) return false;
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) return false;
  const ext = path.extname(resolved);
  res.statusCode = 200;
  res.setHeader("Content-Type", MIME[ext] || "application/octet-stream");
  res.setHeader("Cache-Control", "no-store");
  res.end(fs.readFileSync(resolved));
  return true;
}

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]", "10.0.2.2"]);

function isLoopbackAddress(addr: string | undefined): boolean {
  return addr === "127.0.0.1" || addr === "::1" || addr === "::ffff:127.0.0.1";
}

// The console API creates apps and returns secret keys, so it is locked down:
// - Local callers (this machine, or the Android emulator via 10.0.2.2) with a local Host
//   header are allowed. Checking Host as well as the socket address blocks DNS rebinding.
// - Any other caller must send "Authorization: Bearer <ADAPTIVE_AUTH_ADMIN_TOKEN>".
// - Cross-site browser requests (Origin != this host) are always rejected.
async function authorizeConsoleRequest(req: http.IncomingMessage): Promise<{ status: number; error: string } | null> {
  const host = req.headers.host || "";
  const origin = req.headers.origin;
  if (origin) {
    let originHost = "";
    try {
      originHost = new URL(origin).host;
    } catch { /* invalid origin */ }
    if (originHost !== host) return { status: 403, error: "Cross-origin requests to the console API are not allowed" };
  }

  const hostname = host.replace(/:\d+$/, "");
  if (isLoopbackAddress(req.socket.remoteAddress) && LOCAL_HOSTNAMES.has(hostname)) return null;

  if (getAdminToken()) {
    const authReq = new Request("http://console.local/", {
      headers: { authorization: String(req.headers.authorization || "") },
    });
    if (await isAdminRequest(authReq)) return null;
    return { status: 401, error: "Unauthorized" };
  }
  return {
    status: 403,
    error: "Console API is restricted to localhost. Set ADAPTIVE_AUTH_ADMIN_TOKEN to allow authenticated remote access.",
  };
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url || "", true);
  const pathname = parsedUrl.pathname || "";

  const bodyChunks: Buffer[] = [];
  req.on("data", (chunk) => bodyChunks.push(chunk));
  await new Promise((resolve) => req.on("end", resolve));
  const bodyBuffer = Buffer.concat(bodyChunks);

  // CORS for /functions/v1/* is decided by each edge function handler (per-app allowlist).
  // The /v1/* console API is same-origin only and gets no CORS headers at all.
  if (req.method === "OPTIONS" && !pathname.startsWith("/functions/v1/")) {
    res.statusCode = 204;
    return res.end();
  }

  if (pathname.startsWith("/v1/") && pathname !== "/v1/health") {
    const denial = await authorizeConsoleRequest(req);
    if (denial) return sendJson(res, denial.status, { error: denial.error });
  }

  if (pathname === "/functions/v1/create-session") {
    const fetchReq = await nodeToFetchRequest(req, bodyBuffer);
    return sendFetchResponse(await handleCreateSession(fetchReq), res);
  }

  if (pathname === "/functions/v1/verify-token") {
    const fetchReq = await nodeToFetchRequest(req, bodyBuffer);
    return sendFetchResponse(await handleVerifyToken(fetchReq), res);
  }

  if (pathname === "/functions/v1/jwks" || pathname === "/functions/v1/.well-known/jwks.json") {
    const fetchReq = await nodeToFetchRequest(req, bodyBuffer);
    return sendFetchResponse(await handleJwks(fetchReq), res);
  }

  if (pathname === "/functions/v1/enroll-start" || pathname === "/functions/v1/enroll/start") {
    const fetchReq = await nodeToFetchRequest(req, bodyBuffer);
    return sendFetchResponse(await handleEnrollStart(fetchReq), res);
  }

  if (pathname === "/functions/v1/enroll-complete" || pathname === "/functions/v1/enroll/complete") {
    const fetchReq = await nodeToFetchRequest(req, bodyBuffer);
    return sendFetchResponse(await handleEnrollComplete(fetchReq), res);
  }

  if (pathname === "/functions/v1/verify-start" || pathname === "/functions/v1/verify/start") {
    const fetchReq = await nodeToFetchRequest(req, bodyBuffer);
    return sendFetchResponse(await handleVerifyStart(fetchReq), res);
  }

  if (pathname === "/functions/v1/verify-complete" || pathname === "/functions/v1/verify/complete") {
    const fetchReq = await nodeToFetchRequest(req, bodyBuffer);
    return sendFetchResponse(await handleVerifyComplete(fetchReq), res);
  }

  if (pathname === "/v1/health" && req.method === "GET") {
    return sendJson(res, 200, {
      ok: true,
      product: "adaptiveauth",
      platform: "android",
      functions: ANDROID_FUNCTIONS.map((name) => `/functions/v1/${name}`),
      supabase: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
    });
  }

  if (pathname === "/v1/apps" && req.method === "POST") {
    try {
      const body = JSON.parse(bodyBuffer.toString("utf-8") || "{}");
      const name = body.name || "Android App";
      const packageName = typeof body.package_name === "string" && body.package_name.trim()
        ? body.package_name.trim()
        : "com.yourcompany.app";
      const requestedOrigins: string[] = Array.isArray(body.allowed_origins)
        ? body.allowed_origins.filter((o: unknown) => typeof o === "string" && o !== "*")
        : [];
      const allowedOrigins = requestedOrigins.length ? requestedOrigins : [packageName];
      const radiusKm = typeof body.location_radius_km === "number" ? body.location_radius_km : 50.0;

      const publicKey = `pk_live_${crypto.randomBytes(12).toString("hex")}`;
      const plaintextSecret = `sk_live_${crypto.randomBytes(24).toString("hex")}`;
      const secretHash = await hashSecretKey(plaintextSecret);

      const app = await db.createApp(name, publicKey, secretHash, allowedOrigins, radiusKm);
      await db.logAudit(app.id, "app.created", { name, publicKey, packageName, radiusKm, platform: "android" });

      return sendJson(res, 201, {
        success: true,
        app: {
          id: app.id,
          name: app.name,
          public_key: app.public_key,
          secret_key: plaintextSecret,
          allowed_origins: app.allowed_origins,
          package_name: packageName,
          platform: "android",
          location_radius_km: app.location_radius_km,
          created_at: app.created_at,
        },
        warning: "Save your secret_key now. It will never be shown again.",
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return sendJson(res, 400, { error: message });
    }
  }

  if (pathname === "/v1/apps" && req.method === "GET") {
    const appsList = await db.listApps();
    return sendJson(res, 200, { apps: appsList });
  }

  if (pathname === "/v1/audit-log" && req.method === "GET") {
    const appId = parsedUrl.query.app_id as string | undefined;
    const logs = await db.listAuditLogs(appId);
    return sendJson(res, 200, { logs });
  }

  if (pathname === "/v1/sessions" && req.method === "GET") {
    const appId = parsedUrl.query.app_id as string | undefined;
    let list = await db.listSessions();
    if (appId) {
      list = list.filter((session) => session.app_id === appId);
    }
    return sendJson(res, 200, { sessions: list });
  }

  if (req.method === "GET" && servePublicFile(pathname, res)) {
    return;
  }

  sendJson(res, 404, { error: `Route not found: ${req.method} ${pathname}` });
});

server.listen(PORT, () => {
  console.log(`AdaptiveAuth Android API  http://localhost:${PORT}`);
  console.log(`  Console   http://localhost:${PORT}/`);
  console.log(`  Functions http://localhost:${PORT}/functions/v1`);
});
