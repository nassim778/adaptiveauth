// Rate Limiting and Lockout Management
//
// With a database configured, counters live in Postgres (tables verify_lockouts and
// ip_rate_limits, updated atomically by SQL functions) so they are shared across all
// edge function instances and survive cold starts. Without a database (dev/test
// in-memory mode) the same logic runs against process-local maps.

import { getSupabaseClient } from "./db.ts";

export const MAX_VERIFY_ATTEMPTS = 3;
const LOCKOUT_DURATION_SECONDS = 5 * 60; // 5 minutes
const IP_RATE_LIMIT_WINDOW_SECONDS = 60; // 1 minute
const IP_MAX_REQUESTS = 120; // 120 req / min

interface LockoutEntry {
  attempts: number;
  lockedUntil: number | null;
}

const memLockouts = new Map<string, LockoutEntry>();
const memIpHits = new Map<string, { count: number; resetAt: number }>();

export function resetInMemoryRateLimits(): void {
  memLockouts.clear();
  memIpHits.clear();
}

// Best-effort client IP. On Supabase Edge the platform sets x-forwarded-for;
// the left-most entry is the original client.
export function getClientIp(req: Request): string | null {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim() || null;
  const real = req.headers.get("x-real-ip");
  return real ? real.trim() : null;
}

export async function checkIpRateLimit(ip: string | null): Promise<{ allowed: boolean; remaining: number }> {
  if (!ip) return { allowed: true, remaining: IP_MAX_REQUESTS };

  let count: number;
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase.rpc("hit_ip_rate_limit", {
      p_ip: ip,
      p_window_seconds: IP_RATE_LIMIT_WINDOW_SECONDS,
    });
    if (error) throw new Error(`Rate limit check failed: ${error.message}`);
    count = Number(data);
  } else {
    const now = Date.now();
    let entry = memIpHits.get(ip);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + IP_RATE_LIMIT_WINDOW_SECONDS * 1000 };
      memIpHits.set(ip, entry);
    }
    count = ++entry.count;
  }

  if (count > IP_MAX_REQUESTS) return { allowed: false, remaining: 0 };
  return { allowed: true, remaining: IP_MAX_REQUESTS - count };
}

export async function isUserLockedOut(userId: string): Promise<{ locked: boolean; retryAfterSeconds?: number }> {
  let lockedUntil: number | null = null;

  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("verify_lockouts")
      .select("locked_until")
      .eq("app_user_id", userId)
      .maybeSingle();
    // Fail closed: if we cannot read lockout state, do not allow verification.
    if (error) throw new Error(`Lockout check failed: ${error.message}`);
    lockedUntil = data?.locked_until ? new Date(data.locked_until).getTime() : null;
  } else {
    lockedUntil = memLockouts.get(userId)?.lockedUntil ?? null;
  }

  const now = Date.now();
  if (!lockedUntil || now >= lockedUntil) return { locked: false };
  return { locked: true, retryAfterSeconds: Math.ceil((lockedUntil - now) / 1000) };
}

export async function recordFailedAttempt(
  userId: string
): Promise<{ attempts: number; locked: boolean; attemptsRemaining: number }> {
  let attempts: number;
  let locked: boolean;

  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase.rpc("record_failed_attempt", {
      p_app_user_id: userId,
      p_max_attempts: MAX_VERIFY_ATTEMPTS,
      p_lockout_seconds: LOCKOUT_DURATION_SECONDS,
    });
    if (error) throw new Error(`Failed to record attempt: ${error.message}`);
    const row = Array.isArray(data) ? data[0] : data;
    attempts = Number(row?.attempts ?? MAX_VERIFY_ATTEMPTS);
    locked = Boolean(row?.locked_until) && new Date(row.locked_until).getTime() > Date.now();
  } else {
    const now = Date.now();
    let entry = memLockouts.get(userId);
    if (!entry || (entry.lockedUntil !== null && now >= entry.lockedUntil)) {
      entry = { attempts: 0, lockedUntil: null };
      memLockouts.set(userId, entry);
    }
    entry.attempts++;
    if (entry.attempts >= MAX_VERIFY_ATTEMPTS && entry.lockedUntil === null) {
      entry.lockedUntil = now + LOCKOUT_DURATION_SECONDS * 1000;
    }
    attempts = entry.attempts;
    locked = entry.lockedUntil !== null;
  }

  return { attempts, locked, attemptsRemaining: Math.max(0, MAX_VERIFY_ATTEMPTS - attempts) };
}

export async function clearFailedAttempts(userId: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { error } = await supabase.from("verify_lockouts").delete().eq("app_user_id", userId);
    if (error) console.error("Failed to clear lockout state:", error);
    return;
  }
  memLockouts.delete(userId);
}
