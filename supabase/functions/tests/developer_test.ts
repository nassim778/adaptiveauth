// Developer self-service endpoint tests (in-memory mode)

import { handleDeveloper, MAX_APPS_PER_DEVELOPER, validateOrigins } from "../developer/index.ts";
import { handleCreateSession } from "../create-session/index.ts";
import { inMemoryDb } from "../_shared/db.ts";
import { resetInMemoryRateLimits } from "../_shared/rate_limit.ts";

function forceInMemoryMode() {
  for (const name of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "JWT_PRIVATE_KEY_JWK", "ADAPTIVE_AUTH_ADMIN_TOKEN"]) {
    Deno.env.delete(name);
  }
}

async function call(token: string | null, body: unknown) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await handleDeveloper(new Request("http://localhost/developer", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  }));
  return { status: res.status, json: await res.json() };
}

Deno.test("Developer self-service API", async () => {
  forceInMemoryMode();
  inMemoryDb.reset();
  resetInMemoryRateLimits();
  inMemoryDb.developerTokens.set("tok-alice", { id: "dev-alice", email: "alice@example.com" });
  inMemoryDb.developerTokens.set("tok-bob", { id: "dev-bob", email: "bob@example.com" });

  const assert = (cond: boolean, msg: string) => {
    if (!cond) throw new Error(msg);
  };

  // Auth required
  assert((await call(null, { action: "list_apps" })).status === 401, "no token -> 401");
  assert((await call("bogus", { action: "list_apps" })).status === 401, "bad token -> 401");

  // Origin validation
  assert(validateOrigins(["https://app.example.com"]).origins?.[0] === "https://app.example.com", "https origin ok");
  assert(validateOrigins(["https://app.example.com/"]).origins?.[0] === "https://app.example.com", "trailing slash normalized");
  assert(!!validateOrigins(["*"]).error, "wildcard rejected");
  assert(!!validateOrigins(["http://app.example.com"]).error, "plain http rejected");
  assert(!validateOrigins(["http://localhost:3000"]).error, "http localhost allowed");
  assert(!!validateOrigins(["https://app.example.com/path"]).error, "path rejected");

  // Create
  const created = await call("tok-alice", { action: "create_app", name: "Alice Shop", allowed_origins: ["https://shop.example.com"] });
  assert(created.status === 201, `create -> 201, got ${created.status} ${JSON.stringify(created.json)}`);
  const app = created.json.app;
  assert(app.secret_key.startsWith("sk_live_") && app.public_key.startsWith("pk_live_"), "keys returned once");
  assert(!("secret_key_hash" in app) && !("owner_id" in app), "no internal fields leaked");

  // The new keys work against the real API
  const session = await handleCreateSession(new Request("http://localhost/create-session", {
    method: "POST",
    headers: { Authorization: `Bearer ${app.secret_key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ userId: "u1", location: { lat: 1, lng: 1 } }),
  }));
  assert(session.status === 200, `secret key works with create-session, got ${session.status}`);

  // Listing never includes secrets, and is per-owner
  const aliceList = await call("tok-alice", { action: "list_apps" });
  assert(aliceList.json.apps.length === 1 && !aliceList.json.apps[0].secret_key, "alice sees her app without secret");
  const bobList = await call("tok-bob", { action: "list_apps" });
  assert(bobList.json.apps.length === 0, "bob sees no apps");

  // Bob cannot touch Alice's app
  for (const action of ["update_app", "rotate_secret", "delete_app", "activity"]) {
    const r = await call("tok-bob", { action, app_id: app.id, name: "pwned" });
    assert(r.status === 404, `bob ${action} on alice app -> 404, got ${r.status}`);
  }

  // Update
  const upd = await call("tok-alice", { action: "update_app", app_id: app.id, allowed_origins: ["https://new.example.com"], location_radius_km: 25 });
  assert(upd.status === 200 && upd.json.app.allowed_origins[0] === "https://new.example.com" && upd.json.app.location_radius_km === 25, "update works");
  assert((await call("tok-alice", { action: "update_app", app_id: app.id, allowed_origins: ["*"] })).status === 400, "update rejects wildcard");

  // Passkey domain: set, reject junk, clear with null (what the console sends for an empty field)
  const rp = await call("tok-alice", { action: "update_app", app_id: app.id, passkey_rp_id: " Auth.Example.com " });
  assert(rp.status === 200 && rp.json.app.passkey_rp_id === "auth.example.com", "passkey domain saved, normalized");
  assert((await call("tok-alice", { action: "update_app", app_id: app.id, passkey_rp_id: "https://auth.example.com" })).status === 400, "passkey domain rejects URL");
  const rpClear = await call("tok-alice", { action: "update_app", app_id: app.id, passkey_rp_id: null });
  assert(rpClear.status === 200 && rpClear.json.app.passkey_rp_id == null, "passkey domain cleared");

  // Rotate: old secret stops working, new one works
  const rot = await call("tok-alice", { action: "rotate_secret", app_id: app.id });
  assert(rot.status === 200 && rot.json.secret_key !== app.secret_key, "rotate returns new secret");
  const withOld = await handleCreateSession(new Request("http://localhost/create-session", {
    method: "POST",
    headers: { Authorization: `Bearer ${app.secret_key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ userId: "u1" }),
  }));
  assert(withOld.status === 401, `old secret rejected after rotation, got ${withOld.status}`);

  // Activity
  const act = await call("tok-alice", { action: "activity", app_id: app.id });
  assert(act.status === 200 && Array.isArray(act.json.sessions) && Array.isArray(act.json.logs), "activity works");
  assert(act.json.sessions.every((s: { challenge: unknown }) => !s.challenge), "no challenges exposed");

  // App limit
  for (let i = 1; i < MAX_APPS_PER_DEVELOPER; i++) {
    const r = await call("tok-alice", { action: "create_app", name: `App ${i}` });
    assert(r.status === 201, `create app ${i}`);
  }
  const over = await call("tok-alice", { action: "create_app", name: "One too many" });
  assert(over.status === 403, `app limit enforced, got ${over.status}`);

  // Delete
  const del = await call("tok-alice", { action: "delete_app", app_id: app.id });
  assert(del.status === 200, "delete works");
  assert((await call("tok-alice", { action: "list_apps" })).json.apps.length === MAX_APPS_PER_DEVELOPER - 1, "app removed");
});
