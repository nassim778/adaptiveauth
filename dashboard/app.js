// AdaptiveAuth developer console
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/+esm";
import { API_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config.js";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

const $ = (id) => document.getElementById(id);
const views = ["auth", "recovery", "apps", "app", "quicklook", "docs"];
const TAB_FOR_VIEW = { apps: "apps", app: "apps", quicklook: "quicklook", docs: "docs" };
let session = null;
let apps = [];
let currentApp = null;
let authMode = "signin"; // signin | signup | forgot
let recovering = false;

// ---------- helpers ----------
function show(view) {
  for (const v of views) $(`view-${v}`).classList.toggle("hidden", v !== view);
  const signedIn = Boolean(session) && view !== "recovery";
  $("tabs").classList.toggle("hidden", !signedIn);
  $("who").classList.toggle("hidden", !signedIn);
  $("signout").classList.toggle("hidden", !signedIn);
  for (const b of $("tabs").querySelectorAll("button")) {
    if (TAB_FOR_VIEW[view] === b.dataset.tab) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  window.scrollTo(0, 0);
}

function message(id, text, kind = "error") {
  const el = $(id);
  if (!text) { el.classList.add("hidden"); return; }
  el.className = `msg ${kind}`;
  el.textContent = text;
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") node.className = v;
    else if (k === "onclick") node.addEventListener("click", v);
    else node.setAttribute(k, v);
  }
  for (const c of children) node.append(c instanceof Node ? c : document.createTextNode(String(c ?? "")));
  return node;
}

function fmtDate(iso) {
  try { return new Date(iso).toLocaleString(); } catch { return iso; }
}

function parseOrigins(text) {
  return text.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
}

async function busy(button, fn) {
  const label = button.textContent;
  button.disabled = true;
  try { return await fn(); } finally {
    button.disabled = false;
    if (button.textContent === "Please wait…") button.textContent = label;
  }
}

async function api(action, params = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Your session expired. Please sign in again.");
  const res = await fetch(`${API_URL}/developer`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action, ...params }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

// Copy buttons: data-copy="<element id>"
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-copy]");
  if (!btn) return;
  const text = $(btn.dataset.copy).textContent;
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = "Copied";
    setTimeout(() => (btn.textContent = "Copy"), 1500);
  } catch {
    btn.textContent = "Select & copy";
  }
});

// Generic confirm dialog. If typeToConfirm is set, the user must type it exactly.
function confirmDialog({ title, body, okLabel, typeToConfirm }) {
  return new Promise((resolve) => {
    const dlg = $("dlg-confirm");
    $("confirm-title").textContent = title;
    $("confirm-body").textContent = body;
    $("confirm-ok").textContent = okLabel;
    $("confirm-type-wrap").classList.toggle("hidden", !typeToConfirm);
    $("confirm-input").value = "";
    $("confirm-label").textContent = typeToConfirm ? `Type "${typeToConfirm}" to confirm` : "";
    const ok = $("confirm-ok");
    ok.disabled = Boolean(typeToConfirm);
    const onInput = () => (ok.disabled = $("confirm-input").value !== typeToConfirm);
    const done = (result) => {
      $("confirm-input").removeEventListener("input", onInput);
      ok.onclick = null; $("confirm-cancel").onclick = null;
      dlg.close();
      resolve(result);
    };
    $("confirm-input").addEventListener("input", onInput);
    ok.onclick = () => done(true);
    $("confirm-cancel").onclick = () => done(false);
    dlg.oncancel = () => resolve(false);
    dlg.showModal();
  });
}

function showSecret({ title, publicKey, secretKey }) {
  return new Promise((resolve) => {
    const dlg = $("dlg-secret");
    $("secret-title").textContent = title;
    $("secret-pk-row").classList.toggle("hidden", !publicKey);
    $("secret-pk").textContent = publicKey || "";
    $("secret-sk").textContent = secretKey;
    $("secret-ack").checked = false;
    $("secret-done").disabled = true;
    $("secret-ack").onchange = () => ($("secret-done").disabled = !$("secret-ack").checked);
    $("secret-done").onclick = () => {
      $("secret-sk").textContent = "";
      dlg.close();
      resolve();
    };
    dlg.oncancel = (e) => e.preventDefault(); // must acknowledge
    dlg.showModal();
  });
}

// ---------- auth ----------
function setAuthMode(mode) {
  authMode = mode;
  message("auth-msg", "");
  const titles = { signin: "Sign in", signup: "Create your account", forgot: "Reset your password" };
  const submit = { signin: "Sign in", signup: "Create account", forgot: "Send reset link" };
  $("auth-title").textContent = titles[mode];
  $("auth-submit").textContent = submit[mode];
  $("password-field").classList.toggle("hidden", mode === "forgot");
  $("pw-hint").classList.toggle("hidden", mode !== "signup");
  $("password").autocomplete = mode === "signup" ? "new-password" : "current-password";
  $("switch-mode").textContent = mode === "signin" ? "Create an account" : "Back to sign in";
  $("forgot").classList.toggle("hidden", mode !== "signin");
}

$("switch-mode").onclick = () => setAuthMode(authMode === "signin" ? "signup" : "signin");
$("forgot").onclick = () => setAuthMode("forgot");

$("auth-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const email = $("email").value.trim();
  const password = $("password").value;
  if (!email) return message("auth-msg", "Enter your email.");
  if (authMode !== "forgot" && password.length < 8) return message("auth-msg", "Password must be at least 8 characters.");

  busy($("auth-submit"), async () => {
    $("auth-submit").textContent = "Please wait…";
    const redirect = window.location.origin + window.location.pathname;
    if (authMode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        const notConfirmed = /confirm/i.test(error.message);
        message("auth-msg", notConfirmed ? "Please confirm your email first (check your inbox)." : "Wrong email or password.");
      }
    } else if (authMode === "signup") {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
      if (error) message("auth-msg", error.message);
      else if (!data.session) {
        setAuthMode("signin");
        message("auth-msg", "Check your inbox and click the confirmation link, then sign in.", "ok");
      }
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirect });
      message("auth-msg", error ? error.message : "If that email has an account, a reset link is on its way.", error ? "error" : "ok");
    }
  });
});

$("rec-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const password = $("new-password").value;
  if (password.length < 8) return message("rec-msg", "Password must be at least 8 characters.");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return message("rec-msg", error.message);
  recovering = false;
  history.replaceState(null, "", window.location.pathname);
  await loadApps();
});

$("signout").onclick = async () => {
  await supabase.auth.signOut();
};

supabase.auth.onAuthStateChange((event, newSession) => {
  session = newSession;
  if (event === "PASSWORD_RECOVERY") {
    recovering = true;
    show("recovery");
    return;
  }
  // Defer: never call other Supabase methods inside this callback synchronously
  setTimeout(() => route(event), 0);
});

async function route(event) {
  if (recovering) return show("recovery");
  if (!session) {
    apps = []; currentApp = null;
    setAuthMode(authMode === "forgot" ? "forgot" : "signin");
    return show("auth");
  }
  $("who").textContent = session.user.email || "";
  if (event === "TOKEN_REFRESHED" || event === "USER_UPDATED") return;
  if (location.hash.includes("access_token") || location.hash.includes("type=")) {
    history.replaceState(null, "", window.location.pathname);
  }
  await loadApps();
}

// ---------- apps ----------
async function loadApps() {
  show("apps");
  message("apps-msg", "");
  try {
    const res = await api("list_apps");
    apps = res.apps;
    $("apps-sub").textContent = `Each app gets its own public and secret key. ${apps.length} of ${res.limit} apps used.`;
    renderApps(res.limit);
  } catch (err) {
    message("apps-msg", err.message);
  }
}

function renderApps(limit) {
  const grid = $("apps-grid");
  grid.replaceChildren();
  $("apps-empty").classList.toggle("hidden", apps.length > 0);
  $("new-app").disabled = apps.length >= limit;
  for (const app of apps) {
    const origins = app.allowed_origins.length ? app.allowed_origins.join(", ") : "No browser origins yet";
    grid.append(el("button", { class: "card app-tile", onclick: () => openApp(app.id) },
      el("div", { class: "name" }, app.name),
      el("div", { class: "meta mono" }, app.public_key),
      el("div", { class: "meta", style: "margin-top:6px" }, origins),
    ));
  }
}

function openNewDialog() {
  $("new-name").value = "";
  $("new-origins").value = "";
  message("new-msg", "");
  $("dlg-new").showModal();
  $("new-name").focus();
}
$("new-app").onclick = openNewDialog;
$("new-app-empty").onclick = openNewDialog;
$("new-cancel").onclick = () => $("dlg-new").close();

$("new-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("new-name").value.trim();
  if (!name) return message("new-msg", "Give your app a name.");
  busy($("new-submit"), async () => {
    try {
      const res = await api("create_app", { name, allowed_origins: parseOrigins($("new-origins").value) });
      $("dlg-new").close();
      await showSecret({ title: "Your app is ready", publicKey: res.app.public_key, secretKey: res.app.secret_key });
      await loadApps();
      openApp(res.app.id);
    } catch (err) {
      message("new-msg", err.message);
    }
  });
});

// ---------- app detail ----------
function openApp(id) {
  currentApp = apps.find((a) => a.id === id);
  if (!currentApp) return loadApps();
  message("app-msg", "");
  $("app-name").textContent = currentApp.name;
  $("app-created").textContent = `Created ${fmtDate(currentApp.created_at)}`;
  $("api-url").textContent = API_URL;
  $("app-pk").textContent = currentApp.public_key;
  $("set-name").value = currentApp.name;
  $("set-origins").value = currentApp.allowed_origins.join(", ");
  $("set-radius").value = currentApp.location_radius_km;
  show("app");
  loadActivity();
}

$("back").onclick = () => loadApps();

$("settings-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const btn = e.submitter || $("settings-form").querySelector("button");
  busy(btn, async () => {
    try {
      const res = await api("update_app", {
        app_id: currentApp.id,
        name: $("set-name").value.trim(),
        allowed_origins: parseOrigins($("set-origins").value),
        location_radius_km: Number($("set-radius").value),
      });
      Object.assign(currentApp, res.app);
      $("app-name").textContent = currentApp.name;
      $("set-origins").value = currentApp.allowed_origins.join(", ");
      message("app-msg", "Settings saved.", "ok");
    } catch (err) {
      message("app-msg", err.message);
    }
  });
});

$("rotate").onclick = async () => {
  const ok = await confirmDialog({
    title: "Rotate secret key?",
    body: "A new secret key is created and the current one stops working immediately. Update your server right away.",
    okLabel: "Rotate key",
  });
  if (!ok) return;
  try {
    const res = await api("rotate_secret", { app_id: currentApp.id });
    await showSecret({ title: "New secret key", secretKey: res.secret_key });
    message("app-msg", "Secret key rotated. The old key no longer works.", "ok");
  } catch (err) {
    message("app-msg", err.message);
  }
};

$("delete-app").onclick = async () => {
  const ok = await confirmDialog({
    title: `Delete "${currentApp.name}"?`,
    body: "This permanently revokes the keys and deletes the app's users, enrolled factors and history. This cannot be undone.",
    okLabel: "Delete app",
    typeToConfirm: currentApp.name,
  });
  if (!ok) return;
  try {
    await api("delete_app", { app_id: currentApp.id });
    await loadApps();
  } catch (err) {
    message("app-msg", err.message);
  }
};

$("refresh-activity").onclick = () => loadActivity();

async function loadActivity() {
  const sBody = $("sessions-body");
  const lBody = $("logs-body");
  sBody.replaceChildren(el("tr", {}, el("td", { colspan: "4", class: "meta" }, "Loading…")));
  lBody.replaceChildren();
  try {
    const { sessions, logs } = await api("activity", { app_id: currentApp.id });
    sBody.replaceChildren();
    if (!sessions.length) sBody.append(el("tr", {}, el("td", { colspan: "4", class: "meta" }, "No sessions yet.")));
    for (const s of sessions) {
      sBody.append(el("tr", {},
        el("td", {}, fmtDate(s.created_at)),
        el("td", {}, el("span", { class: `pill ${s.status}` }, s.status)),
        el("td", {}, s.method || "—"),
        el("td", {}, s.attempts),
      ));
    }
    if (!logs.length) lBody.append(el("tr", {}, el("td", { colspan: "3", class: "meta" }, "No events yet.")));
    for (const l of logs) {
      lBody.append(el("tr", {},
        el("td", {}, fmtDate(l.created_at)),
        el("td", { class: "mono" }, l.event),
        el("td", { class: "mono" }, JSON.stringify(l.metadata)),
      ));
    }
  } catch (err) {
    sBody.replaceChildren(el("tr", {}, el("td", { colspan: "4", class: "meta" }, err.message)));
  }
}

// ---------- docs ----------
function renderDocs() {
  const sdkUrl = new URL("./sdk/adaptiveauth.js", window.location.href).href;
  $("doc-server").textContent =
`// After checking the user's password:
const res = await fetch("${API_URL}/create-session", {
  method: "POST",
  headers: {
    "Authorization": "Bearer " + process.env.ADAPTIVE_AUTH_SECRET_KEY,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    userId: user.id,                       // your user's id
    location: { lat: 48.8566, lng: 2.3522 }, // from the device, if available
  }),
});
const decision = await res.json();
// decision.decision: "allow" | "enroll_required" | "step_up"
// For enroll_required / step_up, send decision.sessionId to the browser.`;

  $("doc-browser").textContent =
`<div id="adaptiveauth"></div>
<script src="${sdkUrl}"></script>
<script>
  YourSec.init({
    publicKey: "pk_live_…",
    apiUrl: "${API_URL}",
  });

  // decision.decision === "enroll_required": first-time setup
  YourSec.enroll({
    sessionId, container: "#adaptiveauth", factor: "drawing", // or "face"
    onDone: (r) => r.success && sendTokenToServer(r.token),
  });

  // decision.decision === "step_up": verify it's really them
  YourSec.verify({
    sessionId, container: "#adaptiveauth",
    onSuccess: (token) => sendTokenToServer(token),
    onFail: (reason) => console.warn(reason),
  });
</script>`;

  $("doc-verify").textContent =
`const res = await fetch("${API_URL}/verify-token", {
  method: "POST",
  headers: {
    "Authorization": "Bearer " + process.env.ADAPTIVE_AUTH_SECRET_KEY,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ token }),
});
const result = await res.json();
if (result.ok && result.userId === user.id) {
  // Second factor passed: complete the login
}`;
}

// ---------- quicklook ----------
const ql = { flow: "enroll", factor: "drawing", module: null };

const QL_TEXT = {
  enroll: {
    hint: "Shown when create-session returns enroll_required.",
    drawing: "The user draws a personal pattern 3 times. Only normalized shape features are stored, never the raw drawing.",
    face: "The user registers their device's Face ID / fingerprint as a passkey. The device prompt below is simulated.",
  },
  verify: {
    hint: "Shown when create-session returns step_up (login far from the usual place).",
    drawing: "The user redraws their pattern. Enroll one first under \"First login\". After 3 wrong tries the account is locked for 5 minutes.",
    face: "The user confirms with Face ID / fingerprint. The device prompt below is simulated.",
  },
};

function setSeg(groupId, value) {
  for (const b of $(groupId).querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.value === value));
}

async function renderQuicklook() {
  setSeg("ql-flow", ql.flow);
  setSeg("ql-factor", ql.factor);
  $("ql-flow-hint").textContent = QL_TEXT[ql.flow].hint;
  $("ql-explain").textContent = QL_TEXT[ql.flow][ql.factor];
  message("ql-result", "");
  try {
    ql.module ??= await import("./sdk/preview.js");
    ql.module.mountPreview({
      container: $("ql-device"),
      flow: ql.flow,
      factor: ql.factor,
      onResult: ({ ok, message: text }) => message("ql-result", text, ok ? "ok" : "error"),
    });
  } catch (err) {
    message("ql-result", `Preview failed to load: ${err.message}`);
  }
}

for (const b of $("ql-flow").querySelectorAll("button")) b.onclick = () => { ql.flow = b.dataset.value; renderQuicklook(); };
for (const b of $("ql-factor").querySelectorAll("button")) b.onclick = () => { ql.factor = b.dataset.value; renderQuicklook(); };
$("ql-restart").onclick = () => renderQuicklook();
$("ql-reset").onclick = () => { ql.module?.resetPreview(); renderQuicklook(); };

for (const b of $("tabs").querySelectorAll("button")) {
  b.onclick = () => {
    if (b.dataset.tab === "docs") { renderDocs(); show("docs"); }
    else if (b.dataset.tab === "quicklook") { show("quicklook"); renderQuicklook(); }
    else loadApps();
  };
}

// Boot: supabase-js emits INITIAL_SESSION through onAuthStateChange, which routes.
