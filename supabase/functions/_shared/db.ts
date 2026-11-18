// Database client and data access layer for AdaptiveAuth
// Supports both live Supabase Postgres client (via @supabase/supabase-js) and in-memory dev fallback

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface AppRecord {
  id: string;
  name: string;
  public_key: string;
  secret_key_hash: string;
  allowed_origins: string[];
  location_radius_km: number;
  created_at: string;
  owner_id?: string | null;
  passkey_rp_id?: string | null; // domain for native-app passkeys (serves assetlinks.json)
}

export type PublicAppRecord = Omit<AppRecord, "secret_key_hash">;

export interface DeveloperRecord {
  id: string;
  email: string | null;
}

export interface AppUserRecord {
  id: string;
  app_id: string;
  external_user_id: string;
  factor_type: 'face' | 'drawing' | null;
  created_at: string;
}

export interface WebAuthnCredentialRecord {
  id: string;
  app_user_id: string;
  credential_id: string;
  public_key: string;
  counter: number;
  transports: string[];
  created_at: string;
}

export interface DrawingTemplateRecord {
  id: string;
  app_user_id: string;
  template: any;
  threshold: number;
  created_at: string;
}

export interface LoginHistoryRecord {
  id: string;
  app_user_id: string;
  lat: number | null;
  lng: number | null;
  ip: string | null;
  country: string | null;
  success: boolean;
  created_at: string;
}

export interface SessionRecord {
  id: string;
  app_id: string;
  app_user_id: string;
  status: 'pending' | 'step_up_required' | 'verified' | 'failed' | 'expired';
  method: 'face' | 'drawing' | null;
  challenge: string | null;
  attempts: number;
  expires_at: string;
  used: boolean;
  created_at: string;
}

export interface AuditLogRecord {
  id: string;
  app_id: string | null;
  event: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

// In-Memory Storage for dev/test mode
export class MemoryDatabase {
  apps: Map<string, AppRecord> = new Map();
  appUsers: Map<string, AppUserRecord> = new Map();
  webauthnCreds: Map<string, WebAuthnCredentialRecord> = new Map();
  drawingTemplates: Map<string, DrawingTemplateRecord> = new Map();
  loginHistory: LoginHistoryRecord[] = [];
  sessions: Map<string, SessionRecord> = new Map();
  auditLog: AuditLogRecord[] = [];
  developerTokens: Map<string, DeveloperRecord> = new Map();

  reset() {
    this.apps.clear();
    this.appUsers.clear();
    this.webauthnCreds.clear();
    this.drawingTemplates.clear();
    this.loginHistory = [];
    this.sessions.clear();
    this.auditLog = [];
    this.developerTokens.clear();
  }
}

export const inMemoryDb = new MemoryDatabase();

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371.0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return r * c;
}

// Live Supabase Client (if SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY are supplied)
export function getSupabaseClient(): SupabaseClient | null {
  const envUrl = typeof Deno !== "undefined"
    ? Deno.env.get("SUPABASE_URL")
    : (typeof (globalThis as any).process !== "undefined" ? (globalThis as any).process.env?.SUPABASE_URL : null);

  const envKey = typeof Deno !== "undefined"
    ? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
    : (typeof (globalThis as any).process !== "undefined" ? (globalThis as any).process.env?.SUPABASE_SERVICE_ROLE_KEY : null);

  if (envUrl && envKey) {
    try {
      return createClient(envUrl, envKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    } catch (e) {
      console.warn("Failed to initialize Supabase client, using fallback store", e);
    }
  }
  return null;
}

// Unified Database Access Layer
export const db = {
  async createApp(name: string, publicKey: string, secretKeyHash: string, allowedOrigins: string[] = [], locationRadiusKm: number = 50.0, ownerId: string | null = null): Promise<AppRecord> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("apps")
        .insert({
          name,
          public_key: publicKey,
          secret_key_hash: secretKeyHash,
          allowed_origins: allowedOrigins,
          location_radius_km: locationRadiusKm,
          owner_id: ownerId,
        })
        .select()
        .single();
      if (error) throw new Error(`Supabase error creating app: ${error.message}`);
      return data as AppRecord;
    }

    const app: AppRecord = {
      id: crypto.randomUUID(),
      name,
      public_key: publicKey,
      secret_key_hash: secretKeyHash,
      allowed_origins: allowedOrigins,
      location_radius_km: locationRadiusKm,
      created_at: new Date().toISOString(),
      owner_id: ownerId,
    };
    inMemoryDb.apps.set(app.id, app);
    return app;
  },

  async getAppBySecretKeyHash(hash: string): Promise<AppRecord | null> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("apps")
        .select("*")
        .eq("secret_key_hash", hash)
        .maybeSingle();
      if (error) console.error("Error fetching app by hash:", error);
      return (data as AppRecord) || null;
    }

    for (const app of inMemoryDb.apps.values()) {
      if (app.secret_key_hash.toLowerCase() === hash.toLowerCase()) {
        return app;
      }
    }
    return null;
  },

  async getAppByPublicKey(publicKey: string): Promise<AppRecord | null> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("apps")
        .select("*")
        .eq("public_key", publicKey)
        .maybeSingle();
      if (error) console.error("Error fetching app by public key:", error);
      return (data as AppRecord) || null;
    }

    for (const app of inMemoryDb.apps.values()) {
      if (app.public_key === publicKey) {
        return app;
      }
    }
    return null;
  },

  async getAppById(appId: string): Promise<AppRecord | null> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("apps")
        .select("*")
        .eq("id", appId)
        .maybeSingle();
      if (error) console.error("Error fetching app by id:", error);
      return (data as AppRecord) || null;
    }

    return inMemoryDb.apps.get(appId) || null;
  },

  async upsertAppUser(appId: string, externalUserId: string): Promise<AppUserRecord> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("app_users")
        .upsert(
          { app_id: appId, external_user_id: externalUserId },
          { onConflict: "app_id,external_user_id" }
        )
        .select()
        .single();
      if (error) throw new Error(`Supabase error upserting user: ${error.message}`);
      return data as AppUserRecord;
    }

    const key = `${appId}:${externalUserId}`;
    let user = inMemoryDb.appUsers.get(key);
    if (!user) {
      user = {
        id: crypto.randomUUID(),
        app_id: appId,
        external_user_id: externalUserId,
        factor_type: null,
        created_at: new Date().toISOString(),
      };
      inMemoryDb.appUsers.set(key, user);
    }
    return user;
  },

  async getAppUser(appId: string, externalUserId: string): Promise<AppUserRecord | null> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("app_users")
        .select("*")
        .eq("app_id", appId)
        .eq("external_user_id", externalUserId)
        .maybeSingle();
      if (error) console.error("Error fetching app user:", error);
      return (data as AppUserRecord) || null;
    }

    const key = `${appId}:${externalUserId}`;
    return inMemoryDb.appUsers.get(key) || null;
  },

  async getAppUserById(userId: string): Promise<AppUserRecord | null> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("app_users")
        .select("*")
        .eq("id", userId)
        .maybeSingle();
      if (error) console.error("Error fetching app user by id:", error);
      return (data as AppUserRecord) || null;
    }

    for (const user of inMemoryDb.appUsers.values()) {
      if (user.id === userId) return user;
    }
    return null;
  },

  async updateAppUserFactor(userId: string, factorType: 'face' | 'drawing'): Promise<void> {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase
        .from("app_users")
        .update({ factor_type: factorType })
        .eq("id", userId);
      return;
    }

    const user = await this.getAppUserById(userId);
    if (user) {
      user.factor_type = factorType;
    }
  },

  async getLastSuccessfulLogin(userId: string): Promise<LoginHistoryRecord | null> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("login_history")
        .select("*")
        .eq("app_user_id", userId)
        .eq("success", true)
        .not("lat", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) console.error("Error fetching last login:", error);
      return (data as LoginHistoryRecord) || null;
    }

    const history = inMemoryDb.loginHistory
      .filter(h => h.app_user_id === userId && h.success && h.lat !== null && h.lng !== null)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return history[0] || null;
  },

  async recordLoginHistory(userId: string, lat: number | null, lng: number | null, ip: string | null, country: string | null, success: boolean): Promise<LoginHistoryRecord> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("login_history")
        .insert({
          app_user_id: userId,
          lat,
          lng,
          ip,
          country,
          success,
        })
        .select()
        .single();
      if (error) console.error("Error recording login history:", error);
      return (data as LoginHistoryRecord) || { id: "", app_user_id: userId, lat, lng, ip, country, success, created_at: "" };
    }

    const record: LoginHistoryRecord = {
      id: crypto.randomUUID(),
      app_user_id: userId,
      lat,
      lng,
      ip,
      country,
      success,
      created_at: new Date().toISOString(),
    };
    inMemoryDb.loginHistory.push(record);
    return record;
  },

  async createSession(appId: string, userId: string, status: SessionRecord['status'], method: SessionRecord['method'], challenge: string | null = null): Promise<SessionRecord> {
    const expiresAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("sessions")
        .insert({
          app_id: appId,
          app_user_id: userId,
          status,
          method,
          challenge,
          attempts: 0,
          expires_at: expiresAt,
          used: false,
        })
        .select()
        .single();
      if (error) throw new Error(`Supabase error creating session: ${error.message}`);
      return data as SessionRecord;
    }

    const session: SessionRecord = {
      id: crypto.randomUUID(),
      app_id: appId,
      app_user_id: userId,
      status,
      method,
      challenge,
      attempts: 0,
      expires_at: expiresAt,
      used: false,
      created_at: new Date().toISOString(),
    };
    inMemoryDb.sessions.set(session.id, session);
    return session;
  },

  async getSession(sessionId: string): Promise<SessionRecord | null> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("sessions")
        .select("*")
        .eq("id", sessionId)
        .maybeSingle();
      if (error || !data) return null;
      if (new Date(data.expires_at).getTime() < Date.now()) {
        data.status = "expired";
      }
      return data as SessionRecord;
    }

    const session = inMemoryDb.sessions.get(sessionId);
    if (!session) return null;
    if (new Date(session.expires_at).getTime() < Date.now()) {
      session.status = 'expired';
    }
    return session;
  },

  async updateSession(sessionId: string, updates: Partial<SessionRecord>): Promise<SessionRecord | null> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("sessions")
        .update(updates)
        .eq("id", sessionId)
        .select()
        .single();
      if (error) console.error("Error updating session:", error);
      return (data as SessionRecord) || null;
    }

    const session = inMemoryDb.sessions.get(sessionId);
    if (!session) return null;
    Object.assign(session, updates);
    return session;
  },

  // Atomically consumes a verified session's result token. Returns false when the
  // session was already used (or is not verified), so concurrent replays cannot both win.
  async markSessionUsed(sessionId: string): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("sessions")
        .update({ used: true })
        .eq("id", sessionId)
        .eq("used", false)
        .eq("status", "verified")
        .select("id");
      if (error) throw new Error(`Supabase error consuming session: ${error.message}`);
      return Array.isArray(data) && data.length === 1;
    }

    const session = inMemoryDb.sessions.get(sessionId);
    if (!session || session.used || session.status !== "verified") return false;
    session.used = true;
    return true;
  },

  async saveDrawingTemplate(userId: string, template: any, threshold: number): Promise<DrawingTemplateRecord> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("drawing_templates")
        .upsert(
          { app_user_id: userId, template, threshold },
          { onConflict: "app_user_id" }
        )
        .select()
        .single();
      if (error) throw new Error(`Supabase error saving drawing template: ${error.message}`);
      return data as DrawingTemplateRecord;
    }

    const record: DrawingTemplateRecord = {
      id: crypto.randomUUID(),
      app_user_id: userId,
      template,
      threshold,
      created_at: new Date().toISOString(),
    };
    inMemoryDb.drawingTemplates.set(userId, record);
    return record;
  },

  async getDrawingTemplate(userId: string): Promise<DrawingTemplateRecord | null> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("drawing_templates")
        .select("*")
        .eq("app_user_id", userId)
        .maybeSingle();
      if (error) console.error("Error fetching drawing template:", error);
      return (data as DrawingTemplateRecord) || null;
    }

    return inMemoryDb.drawingTemplates.get(userId) || null;
  },

  async saveWebAuthnCredential(userId: string, credentialId: string, publicKey: string, counter: number, transports: string[]): Promise<WebAuthnCredentialRecord> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("webauthn_credentials")
        .insert({
          app_user_id: userId,
          credential_id: credentialId,
          public_key: publicKey,
          counter,
          transports,
        })
        .select()
        .single();
      if (error) throw new Error(`Supabase error saving webauthn cred: ${error.message}`);
      return data as WebAuthnCredentialRecord;
    }

    const record: WebAuthnCredentialRecord = {
      id: crypto.randomUUID(),
      app_user_id: userId,
      credential_id: credentialId,
      public_key: publicKey,
      counter,
      transports,
      created_at: new Date().toISOString(),
    };
    inMemoryDb.webauthnCreds.set(credentialId, record);
    return record;
  },

  async getWebAuthnCredentials(userId: string): Promise<WebAuthnCredentialRecord[]> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("webauthn_credentials")
        .select("*")
        .eq("app_user_id", userId);
      if (error) console.error("Error fetching webauthn creds:", error);
      return (data as WebAuthnCredentialRecord[]) || [];
    }

    const creds: WebAuthnCredentialRecord[] = [];
    for (const cred of inMemoryDb.webauthnCreds.values()) {
      if (cred.app_user_id === userId) {
        creds.push(cred);
      }
    }
    return creds;
  },

  async getWebAuthnCredentialById(credentialId: string): Promise<WebAuthnCredentialRecord | null> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("webauthn_credentials")
        .select("*")
        .eq("credential_id", credentialId)
        .maybeSingle();
      if (error) console.error("Error fetching webauthn cred by id:", error);
      return (data as WebAuthnCredentialRecord) || null;
    }

    return inMemoryDb.webauthnCreds.get(credentialId) || null;
  },

  async updateWebAuthnCounter(credentialId: string, counter: number): Promise<void> {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase
        .from("webauthn_credentials")
        .update({ counter })
        .eq("credential_id", credentialId);
      return;
    }

    const cred = inMemoryDb.webauthnCreds.get(credentialId);
    if (cred) {
      cred.counter = counter;
    }
  },

  // ---- Developer self-service ----

  // Resolves a developer from a Supabase Auth access token. Only confirmed emails count.
  async getDeveloperByAccessToken(accessToken: string): Promise<DeveloperRecord | null> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase.auth.getUser(accessToken);
      if (error || !data?.user) return null;
      if (!data.user.email_confirmed_at) return null;
      return { id: data.user.id, email: data.user.email ?? null };
    }
    return inMemoryDb.developerTokens.get(accessToken) ?? null;
  },

  async listAppsByOwner(ownerId: string): Promise<PublicAppRecord[]> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("apps")
        .select("id,name,public_key,allowed_origins,location_radius_km,created_at,owner_id,passkey_rp_id")
        .eq("owner_id", ownerId)
        .order("created_at", { ascending: false });
      if (error) throw new Error(`Supabase error listing apps: ${error.message}`);
      return (data as PublicAppRecord[]) || [];
    }
    return Array.from(inMemoryDb.apps.values())
      .filter((a) => a.owner_id === ownerId)
      .map(({ secret_key_hash: _h, ...app }) => app);
  },

  async updateApp(
    appId: string,
    updates: Partial<Pick<AppRecord, "name" | "allowed_origins" | "location_radius_km" | "secret_key_hash" | "passkey_rp_id">>
  ): Promise<PublicAppRecord | null> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("apps")
        .update(updates)
        .eq("id", appId)
        .select("id,name,public_key,allowed_origins,location_radius_km,created_at,owner_id,passkey_rp_id")
        .maybeSingle();
      if (error) throw new Error(`Supabase error updating app: ${error.message}`);
      return (data as PublicAppRecord) || null;
    }
    const app = inMemoryDb.apps.get(appId);
    if (!app) return null;
    Object.assign(app, updates);
    const { secret_key_hash: _h, ...pub } = app;
    return pub;
  },

  async deleteApp(appId: string): Promise<void> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { error } = await supabase.from("apps").delete().eq("id", appId);
      if (error) throw new Error(`Supabase error deleting app: ${error.message}`);
      return;
    }
    inMemoryDb.apps.delete(appId);
  },

  async listSessionsByApp(appId: string, limit = 50): Promise<SessionRecord[]> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("sessions")
        .select("id,app_user_id,status,method,attempts,expires_at,used,created_at,app_id")
        .eq("app_id", appId)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw new Error(`Supabase error listing sessions: ${error.message}`);
      return (data as SessionRecord[]) || [];
    }
    return Array.from(inMemoryDb.sessions.values())
      .filter((x) => x.app_id === appId)
      .slice(-limit)
      .reverse()
      .map((x) => ({ ...x, challenge: null }));
  },

  async listApps(): Promise<Omit<AppRecord, "secret_key_hash">[]> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("apps")
        .select("id,name,public_key,allowed_origins,location_radius_km,created_at")
        .order("created_at", { ascending: false });
      if (error) {
        console.error("Error listing apps:", error);
        return [];
      }
      return (data as Omit<AppRecord, "secret_key_hash">[]) || [];
    }

    return Array.from(inMemoryDb.apps.values()).map(({ secret_key_hash: _hash, ...app }) => app);
  },

  async listSessions(limit = 50): Promise<SessionRecord[]> {
    const supabase = getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from("sessions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) {
        console.error("Error listing sessions:", error);
        return [];
      }
      return (data as SessionRecord[]) || [];
    }

    return Array.from(inMemoryDb.sessions.values()).slice(-limit).reverse();
  },

  async listAuditLogs(appId?: string, limit = 50): Promise<AuditLogRecord[]> {
    const supabase = getSupabaseClient();
    if (supabase) {
      let query = supabase
        .from("audit_log")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (appId) {
        query = query.eq("app_id", appId);
      }
      const { data, error } = await query;
      if (error) {
        console.error("Error listing audit logs:", error);
        return [];
      }
      return (data as AuditLogRecord[]) || [];
    }

    let logs = inMemoryDb.auditLog;
    if (appId) {
      logs = logs.filter((entry) => entry.app_id === appId);
    }
    return logs.slice(-limit).reverse();
  },

  async logAudit(appId: string | null, event: string, metadata: Record<string, unknown> = {}): Promise<void> {
    const sanitized: Record<string, unknown> = { ...metadata };
    delete sanitized.token;
    delete sanitized.drawing;
    delete sanitized.strokes;
    delete sanitized.challenge;
    delete sanitized.signature;

    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.from("audit_log").insert({
        app_id: appId,
        event,
        metadata: sanitized,
      });
      return;
    }

    inMemoryDb.auditLog.push({
      id: crypto.randomUUID(),
      app_id: appId,
      event,
      metadata: sanitized,
      created_at: new Date().toISOString(),
    });
  },
};
