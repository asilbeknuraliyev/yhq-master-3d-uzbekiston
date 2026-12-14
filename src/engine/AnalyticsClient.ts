/**
 * Lightweight, privacy-friendly, non-blocking client analytics reporter.
 * Uses `navigator.sendBeacon` / `fetch(..., { keepalive: true })` strictly
 * fire-and-forget so it NEVER impacts the 60 FPS 3D rendering loop.
 */

const VISITOR_STORAGE_KEY = 'yhq_anon_vid_v1';
const ENDPOINT = '/api/analytics/event';

function generateId(prefix: string): string {
  try {
    const arr = new Uint8Array(8);
    window.crypto.getRandomValues(arr);
    const hex = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${prefix}_${hex}`;
  } catch {
    return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
  }
}

class AnalyticsClientImpl {
  private visitorId = '';
  private sessionId = '';
  private playerId = '';
  private currentPage = 'Bosh menyu';
  private heartbeatTimer: number | null = null;
  private initialized = false;
  private onHeartbeatTick: (() => void) | null = null;

  public setHeartbeatHook(cb: (() => void) | null): void {
    this.onHeartbeatTick = cb;
  }

  public init(): void {
    if (this.initialized) return;
    this.initialized = true;

    try {
      const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
      if (existing && existing.length >= 6) {
        this.visitorId = existing;
      } else {
        this.visitorId = generateId('v');
        window.localStorage.setItem(VISITOR_STORAGE_KEY, this.visitorId);
      }
    } catch {
      this.visitorId = generateId('v');
    }

    this.sessionId = generateId('s');
    this.send({ type: 'page_view', page: this.currentPage });

    // Live active users heartbeat every 60 seconds
    this.heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      this.send({ type: 'heartbeat', playerId: this.playerId || undefined, page: this.currentPage });
      this.onHeartbeatTick?.();
    }, 60_000);
  }

  public trackPlayerProfile(payload: {
    playerId: string;
    firstName: string;
    lastName: string;
    fullName: string;
    completedLevels: number;
    totalStars: number;
    coins: number;
    pravaPassed: boolean;
    bestExamScore: number;
  }): void {
    this.playerId = payload.playerId;
    this.send({
      type: 'player_sync',
      ...payload,
      page: this.currentPage,
    });
  }

  public setCurrentPage(pageLabelUz: string): void {
    this.currentPage = pageLabelUz.slice(0, 64);
  }

  public trackLevelStart(levelId: number, levelTitle: string, mode: string): void {
    this.currentPage = `${levelId}-bosqich: ${levelTitle}`;
    this.send({ type: 'level_start', levelId, levelTitle, mode, page: this.currentPage });
  }

  public trackLevelComplete(levelId: number, levelTitle: string, passed: boolean): void {
    this.send({ type: 'level_complete', levelId, levelTitle, passed, page: this.currentPage });
  }

  public trackAutodromeStart(exerciseLabel: string): void {
    this.currentPage = `3D Avtodrom: ${exerciseLabel}`;
    this.send({ type: 'autodrome_start', page: this.currentPage });
  }

  public trackCarSelect(carId: string, carName: string, unlockedNow = false): void {
    this.send({
      type: unlockedNow ? 'car_unlock' : 'car_select',
      carId,
      carName,
      page: this.currentPage,
    });
  }

  public trackQuizAnswer(questionId: string, questionUz: string, correct: boolean): void {
    this.send({
      type: 'quiz_answer',
      questionId,
      questionUz,
      correct,
      page: this.currentPage,
    });
  }

  public trackPravaExamFinish(passed: boolean, scorePct: number, modeLabel: string): void {
    this.send({
      type: 'prava_exam_finish',
      passed,
      scorePct,
      page: modeLabel,
    });
  }

  public dispose(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.initialized = false;
  }

  private send(data: Record<string, unknown>): void {
    try {
      const payload = JSON.stringify({
        ...data,
        visitorId: this.visitorId,
        sessionId: this.sessionId,
      });

      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob([payload], { type: 'application/json' });
        if (navigator.sendBeacon(ENDPOINT, blob)) return;
      }

      void fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Never throw or interrupt gameplay
    }
  }
}

export const AnalyticsClient = new AnalyticsClientImpl();
