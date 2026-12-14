import {
  addDoc,
  collection,
  doc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { getFirestoreDb, isFirebaseConfigured } from './firebase';
import { PlayerProfile, detectDeviceAndBrowser } from './playerProfile';

export interface PlayerProgressSummary {
  completedLevels: number;
  totalStars: number;
  coins: number;
  pravaPassed: boolean;
  bestExamScore: number;
  lastLevelPlayed?: number;
}

export interface AdminPlayerRow {
  playerId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  deviceType: string;
  browser: string;
  completedLevels: number;
  totalStars: number;
  coins: number;
  pravaPassed: boolean;
  bestExamScore: number;
  lastActiveAt: string;
  isOnline: boolean;
}

export interface FirestoreAdminPayload {
  connected: true;
  players: AdminPlayerRow[];
  todayVisits: number;
  dailyTrend: Array<{ date: string; label: string; visits: number; uniqueVisitors: number }>;
  exams: { total: number; passed: number; failed: number; passRatePct: number; avgScorePct: number };
  missedQuestions: Array<{ id: string; questionUz: string; misses: number }>;
}

const DAILY_VISIT_KEY = 'yhq_daily_visit_day_v1';

function todayIsoDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val) return val;
  if (typeof val === 'number' && Number.isFinite(val)) return new Date(val).toISOString();
  return new Date().toISOString();
}

/**
 * Upserts `players/{playerId}` and atomically increments `daily_stats/{YYYY-MM-DD}`.
 * Non-blocking and safe to call at boot or after onboarding submit.
 */
export async function syncPlayerProfileToFirestore(
  profile: PlayerProfile,
  progress: PlayerProgressSummary,
  recordVisit = true
): Promise<void> {
  const db = getFirestoreDb();
  if (!db) return;

  const { deviceType, browser } = detectDeviceAndBrowser();
  const playerRef = doc(db, 'players', profile.playerId);

  try {
    await setDoc(
      playerRef,
      {
        firstName: profile.firstName,
        lastName: profile.lastName,
        fullName: profile.fullName,
        deviceType,
        browser,
        createdAt: profile.createdAt,
        lastActiveAt: serverTimestamp(),
        isOnline: true,
        completedLevels: Math.max(0, Math.min(80, Math.floor(progress.completedLevels))),
        totalStars: Math.max(0, Math.min(240, Math.floor(progress.totalStars))),
        coins: Math.max(0, Math.floor(progress.coins)),
        pravaPassed: Boolean(progress.pravaPassed),
        bestExamScore: Math.max(0, Math.min(100, Math.floor(progress.bestExamScore))),
      },
      { merge: true }
    );
  } catch {
    // Never interrupt gameplay
  }

  if (recordVisit) {
    try {
      const today = todayIsoDate();
      let isUniqueToday = true;
      try {
        if (window.localStorage.getItem(DAILY_VISIT_KEY) === today) {
          isUniqueToday = false;
        } else {
          window.localStorage.setItem(DAILY_VISIT_KEY, today);
        }
      } catch {
        // Ignore storage restrictions
      }

      const dayRef = doc(db, 'daily_stats', today);
      await setDoc(
        dayRef,
        {
          date: today,
          totalVisits: increment(1),
          ...(isUniqueToday ? { uniquePlayers: increment(1) } : {}),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch {
      // Ignore offline/rule errors
    }
  }
}

/**
 * Lightweight 60-second presence heartbeat updating `players/{playerId}.lastActiveAt`.
 */
export async function sendPresenceHeartbeatToFirestore(playerId: string): Promise<void> {
  const db = getFirestoreDb();
  if (!db || !playerId) return;
  try {
    await updateDoc(doc(db, 'players', playerId), {
      lastActiveAt: serverTimestamp(),
      isOnline: true,
    });
  } catch {
    // Ignore transient network errors
  }
}

/**
 * Updates player progress and appends a lightweight `level_complete` document to `analytics_events`.
 */
export async function syncLevelCompleteToFirestore(
  profile: PlayerProfile,
  progress: PlayerProgressSummary,
  data: { levelId: number; levelTitle: string; stars: number; mistakesCount: number; passed: boolean }
): Promise<void> {
  const db = getFirestoreDb();
  if (!db) return;

  try {
    await setDoc(
      doc(db, 'players', profile.playerId),
      {
        completedLevels: Math.max(0, Math.min(80, Math.floor(progress.completedLevels))),
        totalStars: Math.max(0, Math.min(240, Math.floor(progress.totalStars))),
        coins: Math.max(0, Math.floor(progress.coins)),
        lastLevelPlayed: data.levelId,
        lastActiveAt: serverTimestamp(),
        isOnline: true,
      },
      { merge: true }
    );

    await addDoc(collection(db, 'analytics_events'), {
      type: 'level_complete',
      playerId: profile.playerId,
      levelId: data.levelId,
      levelTitle: data.levelTitle.slice(0, 64),
      stars: data.stars,
      mistakesCount: data.mistakesCount,
      passed: data.passed,
      timestamp: serverTimestamp(),
    });
  } catch {
    // Never interrupt gameplay
  }
}

/**
 * Updates player's best exam score & pravaPassed status and appends to `exam_results`.
 */
export async function syncExamResultToFirestore(
  profile: PlayerProfile,
  progress: PlayerProgressSummary,
  data: {
    examMode: string;
    scorePct: number;
    passed: boolean;
    correctCount: number;
    totalCount: number;
    missedQuestions: Array<{ id: string; questionUz: string }>;
  }
): Promise<void> {
  const db = getFirestoreDb();
  if (!db) return;

  try {
    await setDoc(
      doc(db, 'players', profile.playerId),
      {
        bestExamScore: Math.max(0, Math.min(100, Math.floor(progress.bestExamScore))),
        pravaPassed: Boolean(progress.pravaPassed),
        lastActiveAt: serverTimestamp(),
        isOnline: true,
      },
      { merge: true }
    );

    await addDoc(collection(db, 'exam_results'), {
      playerId: profile.playerId,
      fullName: profile.fullName,
      examMode: data.examMode.slice(0, 48),
      scorePct: Math.max(0, Math.min(100, Math.round(data.scorePct))),
      passed: Boolean(data.passed),
      correctCount: data.correctCount,
      totalCount: data.totalCount,
      missedQuestionIds: data.missedQuestions.map((q) => q.id).slice(0, 20),
      missedQuestions: data.missedQuestions.slice(0, 20),
      timestamp: serverTimestamp(),
    });
  } catch {
    // Never interrupt gameplay
  }
}

/**
 * Fetches live Firestore data for the authenticated `/admin` panel.
 * Returns `null` gracefully if Firebase is not configured or Firestore read rules deny client access.
 */
export async function fetchAdminFirestoreData(days: 7 | 30 = 7): Promise<FirestoreAdminPayload | null> {
  if (!isFirebaseConfigured()) return null;
  const db = getFirestoreDb();
  if (!db) return null;

  try {
    const nowMs = Date.now();
    const ONLINE_WINDOW_MS = 2 * 60 * 1000; // Online if lastActiveAt within last 2 minutes

    const [playersSnap, dailySnap, examsSnap] = await Promise.all([
      getDocs(query(collection(db, 'players'), orderBy('lastActiveAt', 'desc'), limit(250))),
      getDocs(query(collection(db, 'daily_stats'), orderBy('date', 'desc'), limit(35))),
      getDocs(query(collection(db, 'exam_results'), orderBy('timestamp', 'desc'), limit(250))),
    ]);

    const players: AdminPlayerRow[] = playersSnap.docs.map((d) => {
      const x = d.data();
      const lastIso = tsToIso(x.lastActiveAt ?? x.createdAt);
      const lastMs = Date.parse(lastIso) || 0;
      const isOnline = nowMs - lastMs <= ONLINE_WINDOW_MS;
      return {
        playerId: d.id,
        firstName: String(x.firstName ?? ''),
        lastName: String(x.lastName ?? ''),
        fullName: String(x.fullName ?? `${x.firstName ?? ''} ${x.lastName ?? ''}`).trim() || 'Noma’lum o‘yinchi',
        deviceType: String(x.deviceType ?? 'Kompyuter'),
        browser: String(x.browser ?? 'Boshqa'),
        completedLevels: Number(x.completedLevels ?? 0),
        totalStars: Number(x.totalStars ?? 0),
        coins: Number(x.coins ?? 0),
        pravaPassed: Boolean(x.pravaPassed),
        bestExamScore: Number(x.bestExamScore ?? 0),
        lastActiveAt: lastIso,
        isOnline,
      };
    });

    const dailyMap = new Map<string, { visits: number; uniquePlayers: number }>();
    dailySnap.docs.forEach((d) => {
      const x = d.data();
      const dateStr = String(x.date ?? d.id);
      dailyMap.set(dateStr, {
        visits: Number(x.totalVisits ?? 0),
        uniquePlayers: Number(x.uniquePlayers ?? 0),
      });
    });

    const dailyTrend: Array<{ date: string; label: string; visits: number; uniqueVisitors: number }> = [];
    for (let i = days - 1; i >= 0; i--) {
      const dt = new Date(nowMs - i * 86400 * 1000);
      const key = todayIsoDate(dt);
      const rec = dailyMap.get(key);
      dailyTrend.push({
        date: key,
        label: `${String(dt.getDate()).padStart(2, '0')}.${String(dt.getMonth() + 1).padStart(2, '0')}`,
        visits: rec?.visits ?? 0,
        uniqueVisitors: rec?.uniquePlayers ?? 0,
      });
    }
    const todayVisits = dailyMap.get(todayIsoDate())?.visits ?? 0;

    let examTotal = 0;
    let examPassed = 0;
    let examScoreSum = 0;
    const missedMap = new Map<string, { id: string; questionUz: string; misses: number }>();

    examsSnap.docs.forEach((d) => {
      const x = d.data();
      examTotal++;
      if (x.passed) examPassed++;
      examScoreSum += Number(x.scorePct ?? 0);
      const list = Array.isArray(x.missedQuestions) ? x.missedQuestions : [];
      for (const mq of list) {
        const qid = String(mq?.id ?? '');
        if (!qid) continue;
        const prev = missedMap.get(qid);
        if (prev) prev.misses++;
        else missedMap.set(qid, { id: qid, questionUz: String(mq?.questionUz ?? qid), misses: 1 });
      }
    });

    const missedQuestions = Array.from(missedMap.values())
      .sort((a, b) => b.misses - a.misses)
      .slice(0, 8);

    return {
      connected: true,
      players,
      todayVisits,
      dailyTrend,
      exams: {
        total: examTotal,
        passed: examPassed,
        failed: Math.max(0, examTotal - examPassed),
        passRatePct: examTotal > 0 ? Math.round((examPassed / examTotal) * 100) : 0,
        avgScorePct: examTotal > 0 ? Math.round(examScoreSum / examTotal) : 0,
      },
      missedQuestions,
    };
  } catch {
    return null;
  }
}
