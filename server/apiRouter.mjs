import { loadServerEnv } from './env.mjs';
import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  applySecurityHeaders,
  buildClearSessionCookieHeader,
  buildCsrfCookieHeader,
  buildSessionCookieHeader,
  checkRateLimit,
  clearRateLimit,
  constantTimeStringEqual,
  generateCsrfToken,
  getClientIp,
  isSecureRequest,
  maskIp,
  parseCookies,
  recordFailedAttempt,
  signAdminJwt,
  summarizeUserAgent,
  verifyAdminCredentials,
  verifyAdminJwt,
} from './auth.mjs';
import {
  getAdminStatsSnapshot,
  recordAnalyticsEvent,
  recordSecurityAudit,
} from './analyticsStore.mjs';

loadServerEnv();

const MAX_BODY_BYTES = 8192;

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
  const origin = req.headers?.origin;
  const host = req.headers?.host;
  if (!origin || !host) return true; // Direct same-origin or server-side call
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
  if (!cookieToken || !headerToken) return false;
  return constantTimeStringEqual(cookieToken, headerToken);
}

/**
 * Authenticates admin session cookie strictly on the server via signed HS256 JWT.
 */
export function authenticateAdminRequest(req) {
  const cookies = parseCookies(req.headers?.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;
  return verifyAdminJwt(token);
}

export async function handleAdminVerify(req, res) {
  loadServerEnv();
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Metod ruxsat etilmagan' });
  }
  const secure = isSecureRequest(req);
  const cookies = parseCookies(req.headers?.cookie);
  const csrfToken = cookies[CSRF_COOKIE_NAME] || generateCsrfToken();
  const payload = authenticateAdminRequest(req);

  const setCookies = cookies[CSRF_COOKIE_NAME] ? [] : [buildCsrfCookieHeader(csrfToken, secure)];

  if (!payload) {
    return sendJson(
      res,
      200,
      { authenticated: false, csrfToken },
      setCookies
    );
  }

  return sendJson(
    res,
    200,
    {
      authenticated: true,
      username: payload.sub,
      expiresAt: payload.exp * 1000,
      csrfToken,
    },
    setCookies
  );
}

export async function handleAdminLogin(req, res) {
  loadServerEnv();
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Metod ruxsat etilmagan' });
  }

  const ip = getClientIp(req);
  const masked = maskIp(ip);
  const ua = summarizeUserAgent(req.headers?.['user-agent']);
  const secure = isSecureRequest(req);

  // 1. CSRF + Same-Origin validation
  if (!verifyCsrf(req)) {
    recordSecurityAudit({
      status: 'failed',
      maskedIp: masked,
      userAgent: ua.label,
      noteUz: 'CSRF token yoki manba tekshiruvidan o‘tmadi',
    });
    return sendJson(res, 403, { error: 'Xavfsizlik tekshiruvi muvaffaqiyatsiz. Sahifani yangilang.' });
  }

  // 2. Rate limiting & 15-minute lockout check
  const rl = checkRateLimit(ip);
  if (rl.locked) {
    recordSecurityAudit({
      status: 'locked',
      maskedIp: masked,
      userAgent: ua.label,
      noteUz: `Bloklangan IP dan urinish (${Math.ceil(rl.retryAfterSec / 60)} daqiqa qoldi)`,
    });
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    return sendJson(res, 429, {
      error: 'Juda ko‘p noto‘g‘ri urinish. 15 daqiqadan so‘ng qayta urinib ko‘ring.',
      retryAfterSec: rl.retryAfterSec,
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'So‘rov formati noto‘g‘ri' });
  }

  // 3. Honeypot bot trap (hidden field must stay empty)
  if (body.website && String(body.website).trim().length > 0) {
    recordFailedAttempt(ip);
    recordSecurityAudit({
      status: 'honeypot',
      maskedIp: masked,
      userAgent: ua.label,
      noteUz: 'Bot tuzog‘i (honeypot) aniqlandi va bloklandi',
    });
    return sendJson(res, 401, { error: 'Login yoki parol noto‘g‘ri' });
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  // 4. Constant-time credential verification strictly against server env hash
  const check = verifyAdminCredentials(username, password);
  if (!check.configured) {
    return sendJson(res, 503, {
      error: 'Server muhit o‘zgaruvchilari (.env.local) sozlanmagan.',
    });
  }

  if (!check.ok) {
    const nextRl = recordFailedAttempt(ip);
    recordSecurityAudit({
      status: nextRl.locked ? 'locked' : 'failed',
      maskedIp: masked,
      userAgent: ua.label,
      noteUz: nextRl.locked
        ? '5 ta muvaffaqiyatsiz urinish — 15 daqiqaga bloklandi'
        : `Noto‘g‘ri login/parol (qolgan urinish: ${nextRl.remainingAttempts})`,
    });

    if (nextRl.locked) {
      res.setHeader('Retry-After', String(nextRl.retryAfterSec));
      return sendJson(res, 429, {
        error: 'Juda ko‘p noto‘g‘ri urinish. 15 daqiqadan so‘ng qayta urinib ko‘ring.',
        retryAfterSec: nextRl.retryAfterSec,
      });
    }

    // Generic error message so attackers cannot enumerate valid usernames
    return sendJson(res, 401, {
      error: 'Login yoki parol noto‘g‘ri',
      remainingAttempts: nextRl.remainingAttempts,
    });
  }

  // 5. Issue signed HttpOnly HS256 JWT + rotate CSRF token
  clearRateLimit(ip);
  let jwtToken;
  try {
    jwtToken = signAdminJwt(process.env.ADMIN_USERNAME);
  } catch {
    return sendJson(res, 503, { error: 'JWT_SECRET sozlanmagan' });
  }

  const nextCsrf = generateCsrfToken();
  recordSecurityAudit({
    status: 'success',
    maskedIp: masked,
    userAgent: ua.label,
    noteUz: 'Admin panelga muvaffaqiyatli kirildi',
  });

  return sendJson(
    res,
    200,
    {
      ok: true,
      username: process.env.ADMIN_USERNAME,
      csrfToken: nextCsrf,
    },
    [buildSessionCookieHeader(jwtToken, secure), buildCsrfCookieHeader(nextCsrf, secure)]
  );
}

export async function handleAdminLogout(req, res) {
  loadServerEnv();
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Metod ruxsat etilmagan' });
  }
  const ip = getClientIp(req);
  const ua = summarizeUserAgent(req.headers?.['user-agent']);
  const secure = isSecureRequest(req);

  if (authenticateAdminRequest(req)) {
    recordSecurityAudit({
      status: 'logout',
      maskedIp: maskIp(ip),
      userAgent: ua.label,
      noteUz: 'Admin sessiyasi yopildi (Chiqish)',
    });
  }

  const nextCsrf = generateCsrfToken();
  return sendJson(
    res,
    200,
    { ok: true, csrfToken: nextCsrf },
    [buildClearSessionCookieHeader(secure), buildCsrfCookieHeader(nextCsrf, secure)]
  );
}

export async function handleAdminStats(req, res) {
  loadServerEnv();
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Metod ruxsat etilmagan' });
  }

  // Server-side JWT verification middleware on every request
  const payload = authenticateAdminRequest(req);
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
 * Express/Connect/Vite middleware router for `/api/admin/*` and `/api/analytics/event`.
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
