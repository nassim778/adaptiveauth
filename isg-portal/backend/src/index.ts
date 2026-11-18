// ISG Student Portal API (Cloudflare Worker)
//
// This is the app's own backend: it owns student accounts and is the only place that
// holds the AdaptiveAuth SECRET key. Login flow:
//   1. POST /api/login            password check -> AdaptiveAuth /create-session
//        allow           -> portal session issued immediately
//        enroll_required -> app enrolls a drawing with AdaptiveAuth, then step 2
//        step_up         -> app verifies the drawing with AdaptiveAuth, then step 2
//   2. POST /api/login/complete   AdaptiveAuth token -> /verify-token -> portal session
//   3. GET  /api/portal           grades, timetable, announcements (Bearer portal session)

export interface Env {
  ADAPTIVE_AUTH_API_URL: string;
  ADAPTIVE_AUTH_SECRET_KEY: string; // wrangler secret
  SESSION_SECRET: string; // wrangler secret: signs portal sessions
  ISG_USERS: KVStore; // student accounts created in the app
  ANDROID_PACKAGE: string;
  ANDROID_CERT_SHA256: string; // comma-separated signing-certificate fingerprints
}

// Minimal shape of a Workers KV namespace (avoids a dependency on @cloudflare/workers-types)
interface KVStore {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

// ---------------- demo data ----------------

interface Student {
  id: string;
  name: string;
  program: string;
  year: string;
  passwordHash: string; // sha256("isg-portal:v1:" + password)
}

// All demo accounts use the password "isg2026" (demo only: never ship real passwords like this)
const DEMO_HASH = "724309de93d54161050d9d01618116ca00ad8953b9b3b1c127836388153a02a3";
const STUDENTS: Student[] = [
  { id: "20240101", name: "Amira Ben Salah", program: "Business Computing", year: "2nd year", passwordHash: DEMO_HASH },
  { id: "20240102", name: "Youssef Trabelsi", program: "Finance", year: "3rd year", passwordHash: DEMO_HASH },
  { id: "20240103", name: "Sarra Mansouri", program: "Management", year: "1st year", passwordHash: DEMO_HASH },
];

const GRADES: Record<string, { course: string; coefficient: number; grade: number }[]> = {
  "20240101": [
    { course: "Information Systems Security", coefficient: 3, grade: 16.5 },
    { course: "Databases", coefficient: 3, grade: 14.0 },
    { course: "Web Development", coefficient: 2, grade: 17.25 },
    { course: "Business English", coefficient: 1, grade: 13.5 },
    { course: "Corporate Finance", coefficient: 2, grade: 11.75 },
  ],
  "20240102": [
    { course: "Financial Markets", coefficient: 3, grade: 15.0 },
    { course: "Econometrics", coefficient: 3, grade: 12.5 },
    { course: "Risk Management", coefficient: 2, grade: 14.75 },
    { course: "Accounting", coefficient: 2, grade: 16.0 },
  ],
  "20240103": [
    { course: "Principles of Management", coefficient: 3, grade: 13.0 },
    { course: "Microeconomics", coefficient: 2, grade: 12.25 },
    { course: "Statistics", coefficient: 2, grade: 15.5 },
    { course: "French", coefficient: 1, grade: 14.0 },
  ],
};

const TIMETABLE = [
  { day: "Monday", time: "08:30 - 10:00", course: "Information Systems Security", room: "Amphi A" },
  { day: "Monday", time: "10:15 - 11:45", course: "Databases", room: "Lab 3" },
  { day: "Tuesday", time: "08:30 - 10:00", course: "Web Development", room: "Lab 1" },
  { day: "Wednesday", time: "13:00 - 14:30", course: "Business English", room: "Room 204" },
  { day: "Thursday", time: "10:15 - 11:45", course: "Corporate Finance", room: "Amphi B" },
  { day: "Friday", time: "08:30 - 11:45", course: "Project workshop", room: "Lab 2" },
];

const ANNOUNCEMENTS = [
  { date: "2026-11-10", title: "Exam timetable published", body: "The January exam timetable is now available. Check your room assignments." },
  { date: "2026-11-05", title: "Security reminder", body: "If you log in from a new city, the portal will ask for your personal drawing. This protects your account." },
  { date: "2026-10-28", title: "Library hours extended", body: "The library is open until 20:00 during the revision period." },
];

// ---------------- helpers ----------------

const enc = new TextEncoder();

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(str: string): Uint8Array<ArrayBuffer> {
  let s = str.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacKey(env: Env): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", enc.encode(env.SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

// Compact signed token: base64url(json).base64url(hmac)
async function signToken(env: Env, payload: Record<string, unknown>): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(env), enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}

async function readToken(env: Env, token: unknown, type: string): Promise<Record<string, any> | null> {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  let ok = false;
  try {
    ok = await crypto.subtle.verify("HMAC", await hmacKey(env), b64urlDecode(sig), enc.encode(body));
  } catch {
    return null;
  }
  if (!ok) return null;
  const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(body)));
  if (payload.typ !== type || typeof payload.exp !== "number" || payload.exp < Date.now() / 1000) return null;
  return payload;
}

function publicStudent(s: { id: string; name: string; program: string; year: string }) {
  return { id: s.id, name: s.name, program: s.program, year: s.year };
}

function validLocation(loc: any): { lat: number; lng: number } | null {
  if (!loc || typeof loc.lat !== "number" || typeof loc.lng !== "number") return null;
  if (Math.abs(loc.lat) > 90 || Math.abs(loc.lng) > 180) return null;
  return { lat: loc.lat, lng: loc.lng };
}

async function adaptiveAuth(env: Env, path: string, body: unknown): Promise<{ status: number; data: any }> {
  const res = await fetch(`${env.ADAPTIVE_AUTH_API_URL}/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.ADAPTIVE_AUTH_SECRET_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

// Best-effort brute-force protection on the password step (per Worker isolate).
const failures = new Map<string, { count: number; until: number }>();
function isLocked(id: string): boolean {
  const f = failures.get(id);
  return Boolean(f && f.count >= 5 && f.until > Date.now());
}
function recordFailure(id: string) {
  const f = failures.get(id);
  const fresh = !f || f.until < Date.now();
  const count = fresh ? 1 : f!.count + 1;
  failures.set(id, { count, until: Date.now() + 5 * 60 * 1000 });
}

const PORTAL_SESSION_SECONDS = 8 * 60 * 60;
const PENDING_SECONDS = 3 * 60;

// ---------------- accounts ----------------

interface StoredAccount {
  id: string;
  name: string;
  email: string;
  program: string;
  year: string;
  salt: string; // base64url
  hash: string; // hex PBKDF2-SHA256
  iterations: number;
  createdAt: string;
}

const PBKDF2_ITERATIONS = 100_000; // Workers' maximum for PBKDF2

async function pbkdf2Hex(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function getAccount(env: Env, id: string): Promise<StoredAccount | null> {
  const raw = await env.ISG_USERS.get(`student:${id}`);
  return raw ? (JSON.parse(raw) as StoredAccount) : null;
}

/** Account created in the app, or one of the built-in demo students. */
async function findStudent(env: Env, id: string): Promise<{ id: string; name: string; program: string; year: string } | null> {
  return (await getAccount(env, id)) ?? STUDENTS.find((s) => s.id === id) ?? null;
}

async function checkPassword(env: Env, id: string, password: string) {
  const account = await getAccount(env, id);
  if (account) {
    const hash = await pbkdf2Hex(password, b64urlDecode(account.salt), account.iterations);
    return timingSafeEqual(hash, account.hash) ? account : null;
  }
  const demo = STUDENTS.find((s) => s.id === id);
  if (!demo) {
    await pbkdf2Hex(password, new Uint8Array(16), PBKDF2_ITERATIONS); // same cost whether or not the ID exists
    return null;
  }
  return timingSafeEqual(await sha256Hex(`isg-portal:v1:${password}`), demo.passwordHash) ? demo : null;
}

// Best-effort sign-up throttle per IP (per Worker isolate)
const signups = new Map<string, { count: number; until: number }>();
function signupAllowed(ip: string | null): boolean {
  if (!ip) return true;
  const now = Date.now();
  const e = signups.get(ip);
  if (!e || e.until < now) {
    signups.set(ip, { count: 1, until: now + 60 * 60 * 1000 });
    return true;
  }
  e.count++;
  return e.count <= 10;
}

/** After a successful password check (or a new account): ask AdaptiveAuth what to do next. */
async function decide(req: Request, env: Env, student: { id: string; name: string; program: string; year: string }, rawLocation: unknown) {
  const decision = await adaptiveAuth(env, "create-session", {
    userId: student.id,
    location: validLocation(rawLocation),
    ip: req.headers.get("CF-Connecting-IP"),
  });
  if (decision.status !== 200) {
    console.error("AdaptiveAuth create-session failed", decision.status, decision.data?.error);
    return json(502, { error: "Security service unavailable. Please try again." });
  }

  const d = decision.data;
  if (d.decision === "allow") {
    const session = await signToken(env, { typ: "session", sid: student.id, exp: Math.floor(Date.now() / 1000) + PORTAL_SESSION_SECONDS });
    return json(200, { status: "ok", session, student: publicStudent(student), distanceKm: d.distanceKm ?? null });
  }

  if (d.decision === "enroll_required" || d.decision === "step_up") {
    // Remember (in a signed token) which student this pending second factor belongs to
    const pending = await signToken(env, {
      typ: "pending",
      sid: student.id,
      aa: d.sessionId,
      exp: Math.floor(Date.now() / 1000) + PENDING_SECONDS,
    });
    return json(200, {
      status: d.decision === "enroll_required" ? "enroll" : "verify",
      sessionId: d.sessionId,
      method: d.method ?? "drawing",
      distanceKm: d.distanceKm ?? null,
      pending,
    });
  }

  return json(502, { error: "Unexpected response from the security service." });
}

// ---------------- routes ----------------

async function login(req: Request, env: Env): Promise<Response> {
  const body: any = await req.json().catch(() => ({}));
  const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!studentId || !password) return json(400, { error: "Student ID and password are required." });
  if (isLocked(studentId)) return json(429, { error: "Too many wrong passwords. Try again in 5 minutes." });

  const student = await checkPassword(env, studentId, password);
  if (!student) {
    recordFailure(studentId);
    return json(401, { error: "Wrong student ID or password." });
  }
  failures.delete(studentId);
  return decide(req, env, student, body.location);
}

async function signup(req: Request, env: Env): Promise<Response> {
  const body: any = await req.json().catch(() => ({}));
  const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
  const name = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!/^\d{8}$/.test(studentId)) return json(400, { error: "Your student ID must be 8 digits." });
  if (name.length < 3 || name.length > 60) return json(400, { error: "Enter your full name." });
  if (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { error: "Enter a valid email address." });
  if (password.length < 8 || password.length > 128) return json(400, { error: "Your password must be at least 8 characters." });
  if (!signupAllowed(req.headers.get("CF-Connecting-IP"))) return json(429, { error: "Too many sign-ups. Try again later." });
  if (await findStudent(env, studentId)) return json(409, { error: "An account with this student ID already exists. Sign in instead." });

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const account: StoredAccount = {
    id: studentId,
    name,
    email,
    program: "ISG student",
    year: "",
    salt: b64url(salt),
    hash: await pbkdf2Hex(password, salt, PBKDF2_ITERATIONS),
    iterations: PBKDF2_ITERATIONS,
    createdAt: new Date().toISOString(),
  };
  await env.ISG_USERS.put(`student:${studentId}`, JSON.stringify(account));

  // New account -> AdaptiveAuth answers "enroll_required": the app now sets up the second factor
  return decide(req, env, account, body.location);
}

async function completeLogin(req: Request, env: Env): Promise<Response> {
  const body: any = await req.json().catch(() => ({}));
  const pending = await readToken(env, body.pending, "pending");
  if (!pending) return json(401, { error: "Your login expired. Please sign in again." });
  if (typeof body.token !== "string" || !body.token) return json(400, { error: "Missing verification token." });

  // Only the backend decides whether the second factor passed
  const result = await adaptiveAuth(env, "verify-token", { token: body.token });
  const r = result.data;
  if (result.status !== 200 || r.ok !== true || r.userId !== pending.sid || r.sessionId !== pending.aa) {
    return json(401, { error: "Second-factor verification failed. Please sign in again." });
  }

  const student = await findStudent(env, pending.sid);
  if (!student) return json(401, { error: "Account not found." });
  const session = await signToken(env, { typ: "session", sid: student.id, exp: Math.floor(Date.now() / 1000) + PORTAL_SESSION_SECONDS });
  return json(200, { status: "ok", session, student: publicStudent(student), method: r.method });
}

async function portal(req: Request, env: Env): Promise<Response> {
  const auth = req.headers.get("Authorization") || "";
  const session = await readToken(env, auth.replace(/^Bearer\s+/i, ""), "session");
  if (!session) return json(401, { error: "Please sign in." });
  const student = await findStudent(env, session.sid);
  if (!student) return json(401, { error: "Please sign in." });

  const grades = GRADES[student.id] ?? [];
  const totalCoef = grades.reduce((n, g) => n + g.coefficient, 0);
  const average = totalCoef ? grades.reduce((n, g) => n + g.grade * g.coefficient, 0) / totalCoef : null;
  return json(200, {
    student: publicStudent(student),
    grades,
    average: average === null ? null : Math.round(average * 100) / 100,
    timetable: TIMETABLE,
    announcements: ANNOUNCEMENTS,
  });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    // Digital Asset Links: lets the Android app use passkeys for this domain (the passkey RP ID)
    if (pathname === "/.well-known/assetlinks.json") {
      const fingerprints = (env.ANDROID_CERT_SHA256 || "").split(",").map((f) => f.trim()).filter(Boolean);
      return new Response(JSON.stringify([{
        relation: ["delegate_permission/common.handle_all_urls", "delegate_permission/common.get_login_creds"],
        target: { namespace: "android_app", package_name: env.ANDROID_PACKAGE, sha256_cert_fingerprints: fingerprints },
      }]), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=300" } });
    }
    try {
      if (!env.ADAPTIVE_AUTH_SECRET_KEY || !env.SESSION_SECRET) {
        return json(503, { error: "Server not configured: set ADAPTIVE_AUTH_SECRET_KEY and SESSION_SECRET." });
      }
      if (req.method === "GET" && pathname === "/") return json(200, { ok: true, service: "isg-portal-api" });
      if (req.method === "POST" && pathname === "/api/login") return await login(req, env);
      if (req.method === "POST" && pathname === "/api/signup") return await signup(req, env);
      if (req.method === "POST" && pathname === "/api/login/complete") return await completeLogin(req, env);
      if (req.method === "GET" && pathname === "/api/portal") return await portal(req, env);
      return json(404, { error: "Not found" });
    } catch (err) {
      console.error("Unhandled error", err);
      return json(500, { error: "Internal error" });
    }
  },
};
