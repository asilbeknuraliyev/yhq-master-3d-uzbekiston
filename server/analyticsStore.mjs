import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = process.env.VERCEL === '1' ? '/tmp' : path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'analytics-store.json');
const ACTIVE_WINDOW_MS = 2 * 60 * 1000; // Online if active within last 2 minutes
const MAX_RECENT_SESSIONS = 80;
const MAX_PLAYERS = 500;
const MAX_AUDIT_LOGS = 100;

function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createEmptyStore() {
  return {
    totalVisits: 0,
    uniqueVisitorIds: [],
    daily: {},
    devices: { Kompyuter: 0, Mobil: 0, Planshet: 0 },
    browsers: {},
    osCounts: {},
    levels: {},
    modes: { pedestrian: 0, driver: 0, hybrid: 0, autodrome: 0, freeroam: 0 },
    cars: {},
    exams: { total: 0, passed: 0, failed: 0, totalScoreSum: 0 },
    missedQuestions: {},
    players: {},
    sessions: {},
    auditLogs: [],
  };
}

let store = null;
let flushTimer = null;

function loadStore() {
  if (store) return store;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
      store = { ...createEmptyStore(), ...raw };
      return store;
    }
  } catch {
    // Corrupted or unavailable store file — start clean
  }
  store = createEmptyStore();
  return store;
}

function scheduleFlush() {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
    } catch {
      // Read-only filesystem fallback (keep in memory)
    }
  }, 400);
}

function clampStr(v, maxLen = 80) {
  return String(v ?? '').trim().slice(0, maxLen);
}

export function recordSecurityAudit(entry) {
  const s = loadStore();
  s.auditLogs.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    status: entry.status, // 'success' | 'failed' | 'locked' | 'honeypot' | 'logout'
    maskedIp: clampStr(entry.maskedIp, 40),
    userAgent: clampStr(entry.userAgent, 64),
    noteUz: clampStr(entry.noteUz, 140),
  });
  if (s.auditLogs.length > MAX_AUDIT_LOGS) {
    s.auditLogs.length = MAX_AUDIT_LOGS;
  }
  scheduleFlush();
}

export function recordAnalyticsEvent(payload, uaSummary) {
  const s = loadStore();
  const now = Date.now();
  const day = todayKey();
  const type = clampStr(payload.type, 32);
  const visitorId = clampStr(payload.visitorId || 'anon', 48);
  const sessionId = clampStr(payload.sessionId || visitorId, 48);

  if (!s.daily[day]) {
    s.daily[day] = { visits: 0, uniqueIds: [] };
  }

  let sess = s.sessions[sessionId];
  const isNewSession = !sess;
  if (!sess) {
    sess = {
      sessionId: sessionId.slice(0, 14),
      visitorId,
      device: uaSummary.device,
      browserOs: uaSummary.label,
      currentPage: clampStr(payload.page || 'Bosh menyu', 64),
      startedAt: now,
      lastSeen: now,
      timeSpentSec: 0,
    };
    s.sessions[sessionId] = sess;
  } else {
    sess.lastSeen = now;
    sess.timeSpentSec = Math.max(
      sess.timeSpentSec,
      Math.min(86400, Math.round((now - sess.startedAt) / 1000))
    );
    if (payload.page) sess.currentPage = clampStr(payload.page, 64);
  }

  // Track visit on first event for this session or explicit page_view
  if (isNewSession || type === 'page_view') {
    if (isNewSession) {
      s.totalVisits++;
      s.daily[day].visits++;
      s.devices[uaSummary.device] = (s.devices[uaSummary.device] || 0) + 1;
      s.browsers[uaSummary.browser] = (s.browsers[uaSummary.browser] || 0) + 1;
      s.osCounts[uaSummary.os] = (s.osCounts[uaSummary.os] || 0) + 1;
    }
    if (visitorId && !s.uniqueVisitorIds.includes(visitorId)) {
      if (s.uniqueVisitorIds.length < 50000) s.uniqueVisitorIds.push(visitorId);
    }
    if (visitorId && !s.daily[day].uniqueIds.includes(visitorId)) {
      if (s.daily[day].uniqueIds.length < 20000) s.daily[day].uniqueIds.push(visitorId);
    }
  }

  if (type === 'level_start') {
    const lvlId = Number(payload.levelId);
    if (Number.isInteger(lvlId) && lvlId >= 1 && lvlId <= 80) {
      const k = String(lvlId);
      if (!s.levels[k]) {
        s.levels[k] = {
          levelId: lvlId,
          titleUz: clampStr(payload.levelTitle || `${lvlId}-bosqich`, 64),
          plays: 0,
          completions: 0,
        };
      }
      s.levels[k].plays++;
      if (payload.levelTitle) s.levels[k].titleUz = clampStr(payload.levelTitle, 64);
    }
    const mode = clampStr(payload.mode, 20);
    if (mode in s.modes) s.modes[mode]++;
  } else if (type === 'level_complete') {
    const lvlId = Number(payload.levelId);
    if (Number.isInteger(lvlId) && lvlId >= 1 && lvlId <= 80) {
      const k = String(lvlId);
      if (!s.levels[k]) {
        s.levels[k] = {
          levelId: lvlId,
          titleUz: clampStr(payload.levelTitle || `${lvlId}-bosqich`, 64),
          plays: 1,
          completions: 0,
        };
      }
      if (payload.passed) s.levels[k].completions++;
    }
  } else if (type === 'autodrome_start') {
    s.modes.autodrome = (s.modes.autodrome || 0) + 1;
  } else if (type === 'car_select' || type === 'car_unlock') {
    const carName = clampStr(payload.carName || payload.carId, 48);
    if (carName) {
      s.cars[carName] = (s.cars[carName] || 0) + 1;
    }
  } else if (type === 'quiz_answer') {
    if (payload.correct === false && payload.questionId) {
      const qid = clampStr(payload.questionId, 64);
      if (!s.missedQuestions[qid]) {
        s.missedQuestions[qid] = {
          id: qid,
          questionUz: clampStr(payload.questionUz || qid, 130),
          misses: 0,
        };
      }
      s.missedQuestions[qid].misses++;
    }
  } else if (type === 'prava_exam_finish') {
    s.exams.total++;
    if (payload.passed) s.exams.passed++;
    else s.exams.failed++;
    const pct = Number(payload.scorePct);
    if (Number.isFinite(pct)) {
      s.exams.totalScoreSum += Math.max(0, Math.min(100, pct));
    }
  } else if (type === 'player_sync') {
    const pid = clampStr(payload.playerId, 64);
    const fullName = clampStr(payload.fullName, 72);
    if (pid && fullName) {
      if (!s.players || typeof s.players !== 'object') s.players = {};
      const prev = s.players[pid] || {};
      s.players[pid] = {
        playerId: pid,
        firstName: clampStr(payload.firstName || prev.firstName || '', 36),
        lastName: clampStr(payload.lastName || prev.lastName || '', 36),
        fullName,
        deviceType: uaSummary.device,
        browser: uaSummary.browser,
        completedLevels: Math.max(0, Math.min(80, Math.floor(Number(payload.completedLevels ?? prev.completedLevels ?? 0)))),
        totalStars: Math.max(0, Math.min(240, Math.floor(Number(payload.totalStars ?? prev.totalStars ?? 0)))),
        coins: Math.max(0, Math.floor(Number(payload.coins ?? prev.coins ?? 0))),
        pravaPassed: Boolean(payload.pravaPassed ?? prev.pravaPassed),
        bestExamScore: Math.max(0, Math.min(100, Math.floor(Number(payload.bestExamScore ?? prev.bestExamScore ?? 0)))),
        createdAt: prev.createdAt || now,
        lastActiveAt: now,
      };
      const pKeys = Object.keys(s.players);
      if (pKeys.length > MAX_PLAYERS) {
        pKeys
          .sort((a, b) => (s.players[a].lastActiveAt || 0) - (s.players[b].lastActiveAt || 0))
          .slice(0, pKeys.length - MAX_PLAYERS)
          .forEach((oldPid) => delete s.players[oldPid]);
      }
    }
  } else if (type === 'heartbeat' && payload.playerId && s.players?.[payload.playerId]) {
    s.players[payload.playerId].lastActiveAt = now;
  }

  // Keep session dictionary bounded to recent entries
  const sessKeys = Object.keys(s.sessions);
  if (sessKeys.length > MAX_RECENT_SESSIONS * 2) {
    sessKeys
      .sort((a, b) => (s.sessions[a].lastSeen || 0) - (s.sessions[b].lastSeen || 0))
      .slice(0, sessKeys.length - MAX_RECENT_SESSIONS)
      .forEach((oldKey) => delete s.sessions[oldKey]);
  }

  scheduleFlush();
}

export function getAdminStatsSnapshot(daysRange = 7) {
  const s = loadStore();
  const now = Date.now();
  const days = daysRange === 30 ? 30 : 7;
  const today = todayKey();

  const allSessions = Object.values(s.sessions);
  const liveActiveUsers = allSessions.filter((sess) => now - (sess.lastSeen || 0) <= ACTIVE_WINDOW_MS).length;

  // Build ordered daily series for last N days
  const trend = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now - i * 86400 * 1000);
    const key = todayKey(d);
    const rec = s.daily[key];
    trend.push({
      date: key,
      label: `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`,
      visits: rec ? rec.visits : 0,
      uniqueVisitors: rec ? rec.uniqueIds.length : 0,
    });
  }

  const todayVisits = s.daily[today]?.visits ?? 0;

  // Most played levels & overall completion rate
  const levelList = Object.values(s.levels)
    .sort((a, b) => b.plays - a.plays)
    .slice(0, 8)
    .map((l) => ({
      ...l,
      completionRatePct: l.plays > 0 ? Math.round((l.completions / l.plays) * 100) : 0,
    }));

  const totalPlays = Object.values(s.levels).reduce((sum, l) => sum + l.plays, 0);
  const totalComp = Object.values(s.levels).reduce((sum, l) => sum + l.completions, 0);
  const overallLevelCompletionPct = totalPlays > 0 ? Math.round((totalComp / totalPlays) * 100) : 0;

  // Most missed YHQ questions
  const topMissedQuestions = Object.values(s.missedQuestions)
    .sort((a, b) => b.misses - a.misses)
    .slice(0, 8);

  // Popular cars
  const popularCars = Object.entries(s.cars)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  // Recent activity table
  const recentVisitors = allSessions
    .sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0))
    .slice(0, 25)
    .map((sess) => ({
      sessionId: sess.sessionId,
      device: sess.device,
      browserOs: sess.browserOs,
      currentPage: sess.currentPage,
      timeSpentSec: sess.timeSpentSec,
      lastSeen: new Date(sess.lastSeen).toISOString(),
      isOnline: now - (sess.lastSeen || 0) <= ACTIVE_WINDOW_MS,
    }));

  const avgExamScorePct =
    s.exams.total > 0 ? Math.round(s.exams.totalScoreSum / s.exams.total) : 0;
  const pravaPassRatePct =
    s.exams.total > 0 ? Math.round((s.exams.passed / s.exams.total) * 100) : 0;

  const playersMap = s.players && typeof s.players === 'object' ? s.players : {};
  const players = Object.values(playersMap)
    .sort((a, b) => (b.lastActiveAt || 0) - (a.lastActiveAt || 0))
    .map((p) => ({
      playerId: p.playerId,
      firstName: p.firstName || '',
      lastName: p.lastName || '',
      fullName: p.fullName || 'Noma’lum o‘yinchi',
      deviceType: p.deviceType || 'Kompyuter',
      browser: p.browser || 'Boshqa',
      completedLevels: Number(p.completedLevels || 0),
      totalStars: Number(p.totalStars || 0),
      coins: Number(p.coins || 0),
      pravaPassed: Boolean(p.pravaPassed),
      bestExamScore: Number(p.bestExamScore || 0),
      lastActiveAt: new Date(p.lastActiveAt || now).toISOString(),
      isOnline: now - (p.lastActiveAt || 0) <= ACTIVE_WINDOW_MS,
    }));

  const onlinePlayersCount = players.filter((p) => p.isOnline).length;

  return {
    generatedAt: new Date().toISOString(),
    storageMode: process.env.VERCEL === '1' ? 'serverless-tmp' : 'local-json',
    kpis: {
      totalVisits: s.totalVisits,
      uniqueVisitors: s.uniqueVisitorIds.length,
      totalPlayers: players.length,
      todayVisits,
      liveActiveUsers: Math.max(liveActiveUsers, onlinePlayersCount),
      avgExamScorePct,
      pravaPassRatePct,
      overallLevelCompletionPct,
    },
    players,
    trend,
    devices: s.devices,
    browsers: Object.entries(s.browsers)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
    osCounts: Object.entries(s.osCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
    modes: s.modes,
    topLevels: levelList,
    popularCars,
    exams: {
      total: s.exams.total,
      passed: s.exams.passed,
      failed: s.exams.failed,
      passRatePct: pravaPassRatePct,
      avgScorePct: avgExamScorePct,
    },
    topMissedQuestions,
    recentVisitors,
    auditLogs: s.auditLogs.slice(0, 35),
  };
}
