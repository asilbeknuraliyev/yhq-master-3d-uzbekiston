import { loadServerEnv } from './env.mjs';
import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  applySecurityHeaders,
  buildClearSessionCookieHeader,
  buildCsrfCookieHeader,
  buildSessionCookieHeader,
  burnDummyBcryptWork,
  getClientIp,
  isAuthEnvironmentConfigured,
  isSecureRequest,
  issueSignedCsrfToken,
  maskIp,
  parseCookies,
  signAdminJwt,
  summarizeUserAgent,
  verifyAdminCredentials,
  verifyAdminJwt,
  verifySignedCsrfToken,
} from './auth.mjs';
import {
  bumpActiveSessionVersion,
  checkBruteForceLimit,
  clearBruteForceLimit,
  getActiveSessionVersion,
  recordBruteForceFailure,
} from './rateLimiter.mjs';
import {
  getAdminStatsSnapshot,
  recordAnalyticsEvent,
  recordSecurityAudit,
} from './analyticsStore.mjs';

loadServerEnv();

const MAX_BODY_BYTES = 8192;
const GENERIC_LOGIN_ERROR_UZ = 'Login yoki parol noto‘g‘ri';
const GENERIC_LOCKOUT_ERROR_UZ = 'Juda ko‘p noto‘g‘ri urinish. Keyinroq qayta urinib ko‘ring.';
const GENERIC_SERVICE_ERROR_UZ = 'Tizimga kirishda vaqtinchalik xatolik yuz berdi. Keyinroq urinib ko‘ring.';

function sendJson(res, status, data, extraCookies = []) {
  applySecurityHeaders(res, true);
  if (extraCookies.length > 0) {
    res.setHeader('Set-Cookie', extraCookies);
  }
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  return await new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      raw += chunk.toString('utf8');
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', () => reject(new Error('STREAM_ERROR')));
  });
}

function checkSameOrigin(req) {
  const secFetchSite = String(req.headers?.['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }
  const origin = req.headers?.origin;
  const host = req.headers?.host;
  if (!origin || !host) return true;
  try {
    const parsed = new URL(origin);
    return parsed.host === host;
  } catch {
    return false;
  }
}

function verifyCsrf(req) {
  if (!checkSameOrigin(req)) return false;
  const cookies = parseCookies(req.headers?.cookie);
  const cookieToken = cookies[CSRF_COOKIE_NAME];
  const headerToken = String(req.headers?.['x-csrf-token'] || '');
  return verifySignedCsrfToken(cookieToken, headerToken);
}

/**
 * Server-side JWT middleware verifying signature, expiry, AND active session version
 * (rejects invalidated/older sessions immediately!).
 */
export async function authenticateAdminRequest(req) {
  const cookies = parseCookies(req.headers?.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;
  const payload = verifyAdminJwt(token);
  if (!payload) return null;
  const activeVersion = await getActiveSessionVersion();
  if (payload.sv < activeVersion) return null;
  return payload;
}

export async function handleAdminVerify(req, res) {
  loadServerEnv();
  if (req.method === 'OPTIONS') {
    return sendJson(res, 403, { error: 'Ruxsat etilmagan' });
  }
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Metod ruxsat etilmagan' });
  }
  if (!checkSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Ruxsat etilmagan' });
  }

  const secure = isSecureRequest(req);
  // Rotate HMAC-signed CSRF token on EVERY verify request!
  const freshCsrf = issueSignedCsrfToken();
  const payload = await authenticateAdminRequest(req);

  if (!payload) {
    return sendJson(
      res,
      200,
      { authenticated: false, csrfToken: freshCsrf },
      [buildCsrfCookieHeader(freshCsrf, secure)]
    );
  }

  return sendJson(
    res,
    200,
    {
      authenticated: true,
      username: payload.sub,
      expiresAt: payload.exp * 1000,
      csrfToken: freshCsrf,
    },
    [buildCsrfCookieHeader(freshCsrf, secure)]
  );
}

export async function handleAdminLogin(req, res) {
  loadServerEnv();
  if (req.method === 'OPTIONS') {
    return sendJson(res, 403, { error: 'Ruxsat etilmagan' });
  }
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Metod ruxsat etilmagan' });
  }

  const ip = getClientIp(req);
  const masked = maskIp(ip);
  const ua = summarizeUserAgent(req.headers?.['user-agent']);
  const secure = isSecureRequest(req);
  // Rotate CSRF token on every login response (success OR failure!)
  const nextCsrf = issueSignedCsrfToken();
  const csrfCookie = buildCsrfCookieHeader(nextCsrf, secure);

  // 1. Strict Same-Origin + HMAC-Signed CSRF validation
  if (!verifyCsrf(req)) {
    recordSecurityAudit({
      status: 'failed',
      maskedIp: masked,
      userAgent: ua.label,
      noteUz: 'CSRF yoki manba tekshiruvidan o‘tmadi',
    });
    return sendJson(
      res,
      403,
      { error: 'Xavfsizlik tekshiruvi muvaffaqiyatsiz. Sahifani yangilab qayta urinib ko‘ring.', csrfToken: nextCsrf },
      [csrfCookie]
    );
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'So‘rov formati noto‘g‘ri', csrfToken: nextCsrf }, [csrfCookie]);
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const honeypotFilled = typeof body.website === 'string' && body.website.trim().length > 0;

  // 2. Dual-key (IP + username) Brute-Force & Exponential Backoff check
  const rl = await checkBruteForceLimit(ip, username);
  if (rl.blocked) {
    recordSecurityAudit({
      status: 'locked',
      maskedIp: masked,
      userAgent: ua.label,
      noteUz: `Tezlik cheklovi faol (${rl.retryAfterSec}s kutish)`,
    });
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return sendJson(
      res,
      429,
      {
        error: GENERIC_LOCKOUT_ERROR_UZ,
        retryAfterSec: rl.retryAfterSec,
        csrfToken: nextCsrf,
      },
      [csrfCookie]
    );
  }

  // 3. Ensure server env vars exist — NEVER reveal .env or internal config in HTTP response!
  if (!isAuthEnvironmentConfigured()) {
    console.error(
      '[ADMIN_SECURITY] Missing or invalid server environment variables (ADMIN_USERNAME, bcrypt cost>=12 ADMIN_PASSWORD_HASH, JWT_SECRET>=32, CSRF_SECRET>=32).'
    );
    await burnDummyBcryptWork(password);
    return sendJson(
      res,
      503,
      { error: GENERIC_SERVICE_ERROR_UZ, csrfToken: nextCsrf },
      [csrfCookie]
    );
  }

  // 4. Honeypot trap — MUST perform identical bcrypt work & return IDENTICAL generic 401/429 response!
  if (honeypotFilled) {
    await burnDummyBcryptWork(password);
    const nextRl = await recordBruteForceFailure(ip, username);
    recordSecurityAudit({
      status: 'honeypot',
      maskedIp: masked,
      userAgent: ua.label,
      noteUz: 'Avtomatlashtirilgan kirish urinishi rad etildi',
    });
    if (nextRl.locked) {
      res.setHeader('Retry-After', String(nextRl.retryAfterSec));
      return sendJson(
        res,
        429,
        { error: GENERIC_LOCKOUT_ERROR_UZ, retryAfterSec: nextRl.retryAfterSec, csrfToken: nextCsrf },
        [csrfCookie]
      );
    }
    return sendJson(res, 401, { error: GENERIC_LOGIN_ERROR_UZ, csrfToken: nextCsrf }, [csrfCookie]);
  }

  // 5. Constant-time username + bcrypt (cost >= 12) password verification
  const check = await verifyAdminCredentials(username, password);
  if (!check.ok) {
    const nextRl = await recordBruteForceFailure(ip, username);
    recordSecurityAudit({
      status: nextRl.locked ? 'locked' : 'failed',
      maskedIp: masked,
      userAgent: ua.label,
      noteUz: nextRl.locked
        ? 'Ko‘p muvaffaqiyatsiz urinish — hisob vaqtincha bloklandi'
        : 'Noto‘g‘ri kirish ma’lumotlari',
    });

    if (nextRl.locked) {
      res.setHeader('Retry-After', String(nextRl.retryAfterSec));
      return sendJson(
        res,
        429,
        { error: GENERIC_LOCKOUT_ERROR_UZ, retryAfterSec: nextRl.retryAfterSec, csrfToken: nextCsrf },
        [csrfCookie]
      );
    }

    // Identical generic 401 payload — no remainingAttempts leak, no username enumeration!
    return sendJson(res, 401, { error: GENERIC_LOGIN_ERROR_UZ, csrfToken: nextCsrf }, [csrfCookie]);
  }

  // 6. Success: clear brute-force counters, invalidate all older sessions, issue short-lived 1h HttpOnly JWT!
  await clearBruteForceLimit(ip, username);
  const newSessionVersion = await bumpActiveSessionVersion();

  let jwtToken;
  try {
    jwtToken = signAdminJwt(process.env.ADMIN_USERNAME.trim(), newSessionVersion);
  } catch {
    console.error('[ADMIN_SECURITY] Failed to sign admin JWT');
    return sendJson(res, 503, { error: GENERIC_SERVICE_ERROR_UZ, csrfToken: nextCsrf }, [csrfCookie]);
  }

  recordSecurityAudit({
    status: 'success',
    maskedIp: masked,
    userAgent: ua.label,
    noteUz: `Admin panelga kirildi (eski sessiyalar yopildi • v${newSessionVersion})`,
  });

  return sendJson(
    res,
    200,
    {
      ok: true,
      username: process.env.ADMIN_USERNAME.trim(),
      csrfToken: nextCsrf,
    },
    [buildSessionCookieHeader(jwtToken, secure), csrfCookie]
  );
}

export async function handleAdminLogout(req, res) {
  loadServerEnv();
  if (req.method === 'OPTIONS') {
    return sendJson(res, 403, { error: 'Ruxsat etilmagan' });
  }
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Metod ruxsat etilmagan' });
  }
  if (!verifyCsrf(req)) {
    const freshCsrf = issueSignedCsrfToken();
    return sendJson(
      res,
      403,
      { error: 'Xavfsizlik tekshiruvi muvaffaqiyatsiz', csrfToken: freshCsrf },
      [buildCsrfCookieHeader(freshCsrf, isSecureRequest(req))]
    );
  }

  const ip = getClientIp(req);
  const ua = summarizeUserAgent(req.headers?.['user-agent']);
  const secure = isSecureRequest(req);

  const payload = await authenticateAdminRequest(req);
  if (payload) {
    await bumpActiveSessionVersion();
    recordSecurityAudit({
      status: 'logout',
      maskedIp: maskIp(ip),
      userAgent: ua.label,
      noteUz: 'Admin sessiyasi yopildi va bekor qilindi',
    });
  }

  const nextCsrf = issueSignedCsrfToken();
  return sendJson(
    res,
    200,
    { ok: true, csrfToken: nextCsrf },
    [buildClearSessionCookieHeader(secure), buildCsrfCookieHeader(nextCsrf, secure)]
  );
}

export async function handleAdminRevokeSessions(req, res) {
  loadServerEnv();
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Metod ruxsat etilmagan' });
  }
  const secure = isSecureRequest(req);
  const nextCsrf = issueSignedCsrfToken();
  const csrfCookie = buildCsrfCookieHeader(nextCsrf, secure);

  if (!verifyCsrf(req)) {
    return sendJson(res, 403, { error: 'Xavfsizlik tekshiruvi muvaffaqiyatsiz', csrfToken: nextCsrf }, [csrfCookie]);
  }
  const payload = await authenticateAdminRequest(req);
  if (!payload) {
    return sendJson(res, 401, { error: 'Ruxsat berilmagan', csrfToken: nextCsrf }, [csrfCookie]);
  }

  const newVer = await bumpActiveSessionVersion();
  const freshJwt = signAdminJwt(payload.sub, newVer);
  recordSecurityAudit({
    status: 'logout',
    maskedIp: maskIp(getClientIp(req)),
    userAgent: summarizeUserAgent(req.headers?.['user-agent']).label,
    noteUz: `Barcha eski sessiyalar majburiy yopildi (v${newVer})`,
  });

  return sendJson(
    res,
    200,
    { ok: true, csrfToken: nextCsrf },
    [buildSessionCookieHeader(freshJwt, secure), csrfCookie]
  );
}

export async function handleAdminStats(req, res) {
  loadServerEnv();
  if (req.method === 'OPTIONS') {
    return sendJson(res, 403, { error: 'Ruxsat etilmagan' });
  }
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Metod ruxsat etilmagan' });
  }
  if (!checkSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Ruxsat etilmagan' });
  }

  // Strict server-side JWT + active session version check on EVERY request
  const payload = await authenticateAdminRequest(req);
  if (!payload) {
    return sendJson(res, 401, { error: 'Ruxsat berilmagan. Qayta tizimga kiring.' });
  }

  const url = new URL(req.url || '/api/admin/stats', 'http://localhost');
  const days = Number(url.searchParams.get('days')) === 30 ? 30 : 7;
  const snapshot = getAdminStatsSnapshot(days);
  return sendJson(res, 200, snapshot);
}

export async function handleAnalyticsEvent(req, res) {
  loadServerEnv();
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Metod ruxsat etilmagan' });
  }
  if (!checkSameOrigin(req)) {
    return sendJson(res, 403, { ok: false });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { ok: false });
  }

  if (!body || typeof body !== 'object' || !body.type) {
    return sendJson(res, 400, { ok: false });
  }

  const ua = summarizeUserAgent(req.headers?.['user-agent']);
  recordAnalyticsEvent(body, ua);
  return sendJson(res, 202, { ok: true });
}

/**
 * Unified Express/Connect/Vite middleware router for `/api/admin/*` and `/api/analytics/event`.
 */
export function handleApiRequest(req, res, next) {
  const urlPath = (req.url || '').split('?')[0];
  if (urlPath === '/api/admin/verify') {
    void handleAdminVerify(req, res);
    return;
  }
  if (urlPath === '/api/admin/login') {
    void handleAdminLogin(req, res);
    return;
  }
  if (urlPath === '/api/admin/logout') {
    void handleAdminLogout(req, res);
    return;
  }
  if (urlPath === '/api/admin/revoke-sessions') {
    void handleAdminRevokeSessions(req, res);
    return;
  }
  if (urlPath === '/api/admin/stats') {
    void handleAdminStats(req, res);
    return;
  }
  if (urlPath === '/api/analytics/event') {
    void handleAnalyticsEvent(req, res);
    return;
  }
  if (next) next();
}
