import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

export const SESSION_COOKIE_NAME = 'yhq_admin_session';
export const CSRF_COOKIE_NAME = 'yhq_admin_csrf';
export const SESSION_TTL_SEC = 60 * 60; // Short-lived 1-hour JWT
const CSRF_TTL_SEC = 30 * 60; // 30-minute rotating CSRF token
const MIN_BCRYPT_COST = 12;

// Precomputed valid cost-12 bcrypt hash for constant-time dummy verification
const DUMMY_BCRYPT_HASH = '$2b$12$8C5.9sV4f1Y0W2qL6m8N3uF4d2K9p7R5x1T8b3V6n0Q4w2E7y5Z1C';

// Strict Content-Security-Policy for /admin (zero inline scripts, zero eval, frame-ancestors none)
export const ADMIN_CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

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
 * Checks whether a stored password hash is a valid bcrypt hash with cost >= 12.
 */
export function isValidBcryptHash(hash) {
  if (typeof hash !== 'string') return false;
  const match = /^\$2[aby]\$(\d{2})\$[./A-Za-z0-9]{53}$/.exec(hash);
  if (!match) return false;
  const cost = Number(match[1]);
  return Number.isFinite(cost) && cost >= MIN_BCRYPT_COST;
}

/**
 * Burns identical cost-12 bcrypt work on honeypot or malformed attempts so timing cannot be profiled.
 */
export async function burnDummyBcryptWork(input = 'timing_equalizer') {
  try {
    await bcrypt.compare(String(input || 'x'), DUMMY_BCRYPT_HASH);
  } catch {
    // Ignore
  }
}

export function isAuthEnvironmentConfigured() {
  const user = (process.env.ADMIN_USERNAME || '').trim();
  const hash = (process.env.ADMIN_PASSWORD_HASH || '').trim();
  const jwtSecret = (process.env.JWT_SECRET || '').trim();
  const csrfSecret = (process.env.CSRF_SECRET || '').trim();

  return Boolean(
    user.length >= 3 &&
      isValidBcryptHash(hash) &&
      jwtSecret.length >= 32 &&
      csrfSecret.length >= 32
  );
}

/**
 * Verifies admin credentials strictly via bcrypt (cost >= 12) + constant-time username check.
 * Always executes real bcrypt.compare work even on invalid usernames to eliminate timing side-channels.
 */
export async function verifyAdminCredentials(username, password) {
  const envUser = (process.env.ADMIN_USERNAME || '').trim();
  const envHash = (process.env.ADMIN_PASSWORD_HASH || '').trim();

  if (!envUser || !isValidBcryptHash(envHash)) {
    await burnDummyBcryptWork(password);
    return { ok: false, configured: false };
  }

  const userOk = constantTimeStringEqual(String(username || '').trim(), envUser);
  const hashToCheck = userOk ? envHash : DUMMY_BCRYPT_HASH;
  let passOk = false;
  try {
    passOk = await bcrypt.compare(String(password || ''), hashToCheck);
  } catch {
    passOk = false;
  }

  return { ok: userOk && passOk, configured: true };
}

function getJwtSecret() {
  return (process.env.JWT_SECRET || '').trim();
}

function getCsrfSecret() {
  return (process.env.CSRF_SECRET || '').trim();
}

/**
 * Signs a short-lived (1h) HS256 JWT containing active session version (`sv`) and unique `sid`.
 */
export function signAdminJwt(username, sessionVersion) {
  const secret = getJwtSecret();
  if (secret.length < 32) {
    throw new Error('JWT_SECRET_MISSING');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: username,
      role: 'admin',
      sv: sessionVersion,
      sid: crypto.randomBytes(16).toString('hex'),
      iat: nowSec,
      exp: nowSec + SESSION_TTL_SEC,
    })
  );
  const signingInput = `${header}.${payload}`;
  const sig = base64UrlEncode(crypto.createHmac('sha256', secret).update(signingInput).digest());
  return `${signingInput}.${sig}`;
}

/**
 * Verifies HS256 JWT signature (timing-safe), role, and expiration.
 */
export function verifyAdminJwt(token) {
  const secret = getJwtSecret();
  if (secret.length < 32 || typeof token !== 'string') return null;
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
    if (typeof payload.sv !== 'number') return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Generates a fresh HMAC-signed rotating CSRF token (`nonce.exp.sig`) using CSRF_SECRET.
 * Always produces a unique token on every call so CSRF tokens rotate cleanly.
 */
export function issueSignedCsrfToken() {
  const secret = getCsrfSecret() || getJwtSecret();
  const nonce = crypto.randomBytes(16).toString('hex');
  const expSec = Math.floor(Date.now() / 1000) + CSRF_TTL_SEC;
  const body = `${nonce}.${expSec}`;
  if (secret.length < 32) {
    // Fallback random token if unconfigured (will fail server-side auth check anyway)
    return `${body}.${crypto.randomBytes(16).toString('hex')}`;
  }
  const sig = base64UrlEncode(crypto.createHmac('sha256', secret).update(body).digest());
  return `${body}.${sig}`;
}

/**
 * Verifies BOTH double-submit match (cookie === header) AND HMAC signature + expiration.
 */
export function verifySignedCsrfToken(cookieToken, headerToken) {
  const secret = getCsrfSecret() || getJwtSecret();
  if (secret.length < 32) return false;
  if (!cookieToken || !headerToken || typeof cookieToken !== 'string' || typeof headerToken !== 'string') {
    return false;
  }
  if (!constantTimeStringEqual(cookieToken, headerToken)) return false;

  const parts = cookieToken.split('.');
  if (parts.length !== 3) return false;
  const [nonce, expStr, sigB64] = parts;
  const expSec = Number(expStr);
  if (!nonce || !Number.isFinite(expSec) || expSec <= Math.floor(Date.now() / 1000)) {
    return false;
  }

  const body = `${nonce}.${expStr}`;
  const expectedSig = crypto.createHmac('sha256', secret).update(body).digest();
  const actualSig = base64UrlDecode(sigB64);
  if (expectedSig.length !== actualSig.length) return false;
  return crypto.timingSafeEqual(expectedSig, actualSig);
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
  if (process.env.NODE_ENV === 'production' && !String(req.headers?.host || '').startsWith('localhost') && !String(req.headers?.host || '').startsWith('127.0.0.1')) {
    return true;
  }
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

export function buildCsrfCookieHeader(token, secure) {
  const parts = [
    `${CSRF_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'SameSite=Strict',
    `Max-Age=${CSRF_TTL_SEC}`,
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
 * Applies strict security headers for /admin and /api/* and explicitly strips any wildcard CORS header.
 */
export function applySecurityHeaders(res, isAdminOrApi = true) {
  if (typeof res.removeHeader === 'function') {
    res.removeHeader('Access-Control-Allow-Origin');
    res.removeHeader('Access-Control-Allow-Credentials');
    res.removeHeader('X-Powered-By');
  }
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (isAdminOrApi) {
    res.setHeader('Content-Security-Policy', ADMIN_CSP_HEADER);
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
