import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'yhq_admin_session';
export const CSRF_COOKIE_NAME = 'yhq_admin_csrf';
export const SESSION_TTL_SEC = 2 * 60 * 60; // 2 hours
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

// Precomputed dummy hash so invalid-username requests perform identical scrypt work (prevents timing enumeration)
const DUMMY_SALT = '00112233445566778899aabbccddeeff';
const DUMMY_HASH_HEX = crypto.scryptSync('dummy_timing_pad', DUMMY_SALT, 64, { N: 16384, r: 8, p: 1 }).toString('hex');

/** @type {Map<string, { attempts: number[]; lockedUntil: number }>} */
const rateLimitMap = new Map();

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input, 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(str) {
  let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  return Buffer.from(b64, 'base64');
}

function sha256Buf(str) {
  return crypto.createHash('sha256').update(String(str), 'utf8').digest();
}

export function constantTimeStringEqual(a, b) {
  const ha = sha256Buf(a);
  const hb = sha256Buf(b);
  return crypto.timingSafeEqual(ha, hb);
}

/**
 * Verifies a password against a stored salted hash (`scrypt$<salt>$<hex>` or `sha256$<salt>$<hex>`).
 * Uses crypto.timingSafeEqual strictly to prevent timing side-channel attacks.
 */
export function verifyPasswordHash(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    crypto.scryptSync('x', DUMMY_SALT, 64, { N: 16384, r: 8, p: 1 });
    return false;
  }

  const parts = storedHash.split('$');
  if (parts.length !== 3) {
    crypto.scryptSync(password, DUMMY_SALT, 64, { N: 16384, r: 8, p: 1 });
    return false;
  }

  const [algo, salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    crypto.scryptSync(password, DUMMY_SALT, 64, { N: 16384, r: 8, p: 1 });
    return false;
  }

  if (algo === 'scrypt') {
    const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  if (algo === 'sha256') {
    const derived = crypto.createHash('sha256').update(`${salt}:${password}`, 'utf8').digest();
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  crypto.scryptSync(password, DUMMY_SALT, 64, { N: 16384, r: 8, p: 1 });
  return false;
}

/**
 * Verifies admin credentials strictly from server environment variables with constant-time work.
 */
export function verifyAdminCredentials(username, password) {
  const envUser = process.env.ADMIN_USERNAME || '';
  const envHash = process.env.ADMIN_PASSWORD_HASH || '';
  if (!envUser || !envHash) {
    // Still burn scrypt time to avoid leaking misconfiguration timing
    crypto.scryptSync(String(password || ''), DUMMY_SALT, 64, { N: 16384, r: 8, p: 1 });
    return { ok: false, configured: false };
  }

  const userOk = constantTimeStringEqual(String(username || '').trim(), envUser);
  const hashToCheck = userOk ? envHash : `scrypt$${DUMMY_SALT}$${DUMMY_HASH_HEX}`;
  const passOk = verifyPasswordHash(String(password || ''), hashToCheck);

  return { ok: userOk && passOk, configured: true };
}

export function getJwtSecret() {
  return process.env.JWT_SECRET || '';
}

/**
 * Signs an HS256 JWT with exp, iat, jti claims.
 */
export function signAdminJwt(username) {
  const secret = getJwtSecret();
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET is not configured');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: username,
      role: 'admin',
      iat: nowSec,
      exp: nowSec + SESSION_TTL_SEC,
      jti: crypto.randomBytes(12).toString('hex'),
    })
  );
  const signingInput = `${header}.${payload}`;
  const sig = base64UrlEncode(crypto.createHmac('sha256', secret).update(signingInput).digest());
  return `${signingInput}.${sig}`;
}

/**
 * Verifies an HS256 JWT signature (timing-safe) and expiration.
 */
export function verifyAdminJwt(token) {
  const secret = getJwtSecret();
  if (!secret || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto.createHmac('sha256', secret).update(signingInput).digest();
  const actualSig = base64UrlDecode(sigB64);

  if (expectedSig.length !== actualSig.length) return null;
  if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null;

  try {
    const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
    if (header.alg !== 'HS256') return null;
    const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (payload.role !== 'admin') return null;
    return payload;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function isSecureRequest(req) {
  const proto = String(req.headers?.['x-forwarded-proto'] || '').toLowerCase();
  if (proto === 'https') return true;
  if (req.socket && req.socket.encrypted) return true;
  if (process.env.VERCEL === '1') return true;
  return false;
}

export function buildSessionCookieHeader(token, secure) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${SESSION_TTL_SEC}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearSessionCookieHeader(secure) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=0',
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function generateCsrfToken() {
  return crypto.randomBytes(24).toString('hex');
}

export function buildCsrfCookieHeader(token, secure) {
  const parts = [
    `${CSRF_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'SameSite=Strict',
    `Max-Age=${SESSION_TTL_SEC}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function getClientIp(req) {
  const xff = req.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  const realIp = req.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress || '127.0.0.1';
}

export function maskIp(ip) {
  const clean = String(ip || '').replace(/^::ffff:/, '');
  if (clean === '::1' || clean === '127.0.0.1') return '127.0.*.*';
  if (clean.includes('.')) {
    const parts = clean.split('.');
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.*.*`;
  }
  if (clean.includes(':')) {
    const parts = clean.split(':').slice(0, 3);
    return `${parts.join(':')}:*:*:*`;
  }
  return 'Noma’lum';
}

/**
 * Checks whether an IP is currently locked out (max 5 failed attempts in 15 min).
 */
export function checkRateLimit(ip) {
  const now = Date.now();
  const key = String(ip || 'unknown');
  const rec = rateLimitMap.get(key);
  if (!rec) return { locked: false, retryAfterSec: 0, remainingAttempts: MAX_FAILED_ATTEMPTS };

  if (rec.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSec: Math.ceil((rec.lockedUntil - now) / 1000),
      remainingAttempts: 0,
    };
  }

  rec.attempts = rec.attempts.filter((ts) => now - ts < LOCKOUT_WINDOW_MS);
  if (rec.attempts.length === 0) {
    rateLimitMap.delete(key);
    return { locked: false, retryAfterSec: 0, remainingAttempts: MAX_FAILED_ATTEMPTS };
  }

  return {
    locked: false,
    retryAfterSec: 0,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - rec.attempts.length),
  };
}

export function recordFailedAttempt(ip) {
  const now = Date.now();
  const key = String(ip || 'unknown');
  const rec = rateLimitMap.get(key) || { attempts: [], lockedUntil: 0 };
  rec.attempts = rec.attempts.filter((ts) => now - ts < LOCKOUT_WINDOW_MS);
  rec.attempts.push(now);

  if (rec.attempts.length >= MAX_FAILED_ATTEMPTS) {
    rec.lockedUntil = now + LOCKOUT_WINDOW_MS;
    rateLimitMap.set(key, rec);
    return { locked: true, retryAfterSec: Math.ceil(LOCKOUT_WINDOW_MS / 1000), remainingAttempts: 0 };
  }

  rateLimitMap.set(key, rec);
  return {
    locked: false,
    retryAfterSec: 0,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - rec.attempts.length),
  };
}

export function clearRateLimit(ip) {
  rateLimitMap.delete(String(ip || 'unknown'));
}

export function applySecurityHeaders(res, isAdminOrApi = true) {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (isAdminOrApi) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  }
}

export function summarizeUserAgent(uaRaw) {
  const ua = String(uaRaw || '');
  let device = 'Kompyuter';
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    device = 'Planshet';
  } else if (/Mobile|iPhone|iPod|Android|webOS|BlackBerry|IEMobile/i.test(ua)) {
    device = 'Mobil';
  }

  let browser = 'Boshqa';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  let os = 'Boshqa';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iOS/i.test(ua)) os = 'iOS';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return { device, browser, os, label: `${browser} / ${os}` };
}
