import crypto from 'node:crypto';

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_SEC = 15 * 60; // 15 minutes
const BASE_LOCKOUT_SEC = 15 * 60; // 15 minutes on 5th failure
const MAX_LOCKOUT_SEC = 60 * 60; // Up to 60 minutes on repeat lockouts

/** @type {Map<string, { attempts: number[]; lockedUntil: number; backoffUntil: number; lockoutCount: number }>} */
const memoryRateMap = new Map();
let memorySessionVersion = 1;

function getUpstashConfig() {
  const url = (process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || '';
  if (!url || !token) return null;
  return { url, token };
}

async function upstashCommand(args) {
  const cfg = getUpstashConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.result ?? null;
  } catch {
    return null;
  }
}

function hashKeyPart(str) {
  return crypto.createHash('sha256').update(String(str || '').toLowerCase().trim(), 'utf8').digest('hex').slice(0, 24);
}

function buildRateKeys(ip, username) {
  const ipHash = hashKeyPart(ip || 'unknown');
  const keys = [`rl:ip:${ipHash}`];
  if (username && String(username).trim()) {
    const userHash = hashKeyPart(username);
    keys.push(`rl:ipu:${ipHash}:${userHash}`);
  }
  return keys;
}

function computeBackoffSec(failCount) {
  // Exponential backoff on consecutive failures before full lockout:
  // 1st fail: 0s, 2nd: 2s, 3rd: 4s, 4th: 8s, 5th+: full 15-min lockout
  if (failCount <= 1) return 0;
  if (failCount === 2) return 2;
  if (failCount === 3) return 4;
  if (failCount === 4) return 8;
  return BASE_LOCKOUT_SEC;
}

/**
 * Checks dual-key (IP + IP:username) brute-force lockout & exponential backoff state.
 * Uses Upstash Redis REST API when configured; falls back cleanly to in-memory store.
 */
export async function checkBruteForceLimit(ip, username = '') {
  const now = Date.now();
  const keys = buildRateKeys(ip, username);
  const upstash = getUpstashConfig();

  let worstRetrySec = 0;

  if (upstash) {
    for (const k of keys) {
      const lockRaw = await upstashCommand(['GET', `${k}:lock`]);
      if (lockRaw) {
        const untilMs = Number(lockRaw);
        if (Number.isFinite(untilMs) && untilMs > now) {
          worstRetrySec = Math.max(worstRetrySec, Math.ceil((untilMs - now) / 1000));
        }
      }
    }
    if (worstRetrySec > 0) {
      return { blocked: true, retryAfterSec: worstRetrySec };
    }
    return { blocked: false, retryAfterSec: 0 };
  }

  for (const k of keys) {
    const rec = memoryRateMap.get(k);
    if (!rec) continue;
    const until = Math.max(rec.lockedUntil, rec.backoffUntil);
    if (until > now) {
      worstRetrySec = Math.max(worstRetrySec, Math.ceil((until - now) / 1000));
    }
  }

  if (worstRetrySec > 0) {
    return { blocked: true, retryAfterSec: worstRetrySec };
  }
  return { blocked: false, retryAfterSec: 0 };
}

/**
 * Records a failed login attempt for BOTH IP and IP+username with exponential backoff
 * and 15-minute lockout on the 5th failure within 15 minutes.
 */
export async function recordBruteForceFailure(ip, username = '') {
  const now = Date.now();
  const keys = buildRateKeys(ip, username);
  const upstash = getUpstashConfig();

  let locked = false;
  let retryAfterSec = 0;

  if (upstash) {
    for (const k of keys) {
      const count = Number(await upstashCommand(['INCR', `${k}:cnt`])) || 1;
      if (count === 1) {
        await upstashCommand(['EXPIRE', `${k}:cnt`, String(WINDOW_SEC)]);
      }
      if (count >= MAX_FAILED_ATTEMPTS) {
        const repeatFactor = Math.min(4, Math.pow(2, Math.max(0, count - MAX_FAILED_ATTEMPTS)));
        const lockSec = Math.min(MAX_LOCKOUT_SEC, BASE_LOCKOUT_SEC * repeatFactor);
        const untilMs = now + lockSec * 1000;
        await upstashCommand(['SET', `${k}:lock`, String(untilMs), 'EX', String(lockSec)]);
        locked = true;
        retryAfterSec = Math.max(retryAfterSec, lockSec);
      } else {
        const backoff = computeBackoffSec(count);
        if (backoff > 0) {
          const untilMs = now + backoff * 1000;
          await upstashCommand(['SET', `${k}:lock`, String(untilMs), 'EX', String(backoff)]);
        }
      }
    }
    return { locked, retryAfterSec };
  }

  for (const k of keys) {
    const rec = memoryRateMap.get(k) || { attempts: [], lockedUntil: 0, backoffUntil: 0, lockoutCount: 0 };
    rec.attempts = rec.attempts.filter((ts) => now - ts < WINDOW_SEC * 1000);
    rec.attempts.push(now);

    if (rec.attempts.length >= MAX_FAILED_ATTEMPTS) {
      rec.lockoutCount = Math.min(4, rec.lockoutCount + 1);
      const lockSec = Math.min(MAX_LOCKOUT_SEC, BASE_LOCKOUT_SEC * Math.pow(2, rec.lockoutCount - 1));
      rec.lockedUntil = now + lockSec * 1000;
      locked = true;
      retryAfterSec = Math.max(retryAfterSec, lockSec);
    } else {
      const backoff = computeBackoffSec(rec.attempts.length);
      if (backoff > 0) {
        rec.backoffUntil = now + backoff * 1000;
      }
    }
    memoryRateMap.set(k, rec);
  }

  return { locked, retryAfterSec };
}

export async function clearBruteForceLimit(ip, username = '') {
  const keys = buildRateKeys(ip, username);
  const upstash = getUpstashConfig();

  if (upstash) {
    for (const k of keys) {
      await upstashCommand(['DEL', `${k}:cnt`, `${k}:lock`]);
    }
    return;
  }

  for (const k of keys) {
    memoryRateMap.delete(k);
  }
}

/**
 * Distributed or local active session version.
 * Bumping this on every fresh login (or manual revoke) immediately invalidates all older JWTs.
 */
export async function getActiveSessionVersion() {
  const upstash = getUpstashConfig();
  if (upstash) {
    const raw = await upstashCommand(['GET', 'yhq:admin:session_version']);
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 1) {
      memorySessionVersion = Math.max(memorySessionVersion, parsed);
      return memorySessionVersion;
    }
  }
  return memorySessionVersion;
}

export async function bumpActiveSessionVersion() {
  const upstash = getUpstashConfig();
  if (upstash) {
    const next = Number(await upstashCommand(['INCR', 'yhq:admin:session_version']));
    if (Number.isFinite(next) && next >= 1) {
      memorySessionVersion = next;
      return next;
    }
  }
  memorySessionVersion += 1;
  return memorySessionVersion;
}
