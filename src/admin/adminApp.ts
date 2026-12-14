import './admin.css';

interface TrendPoint {
  date: string;
  label: string;
  visits: number;
  uniqueVisitors: number;
}

interface AdminStats {
  generatedAt: string;
  storageMode: string;
  kpis: {
    totalVisits: number;
    uniqueVisitors: number;
    todayVisits: number;
    liveActiveUsers: number;
    avgExamScorePct: number;
    pravaPassRatePct: number;
    overallLevelCompletionPct: number;
  };
  trend: TrendPoint[];
  devices: Record<string, number>;
  browsers: Array<{ name: string; count: number }>;
  osCounts: Array<{ name: string; count: number }>;
  modes: Record<string, number>;
  topLevels: Array<{ levelId: number; titleUz: string; plays: number; completions: number; completionRatePct: number }>;
  popularCars: Array<{ name: string; count: number }>;
  exams: { total: number; passed: number; failed: number; passRatePct: number; avgScorePct: number };
  topMissedQuestions: Array<{ id: string; questionUz: string; misses: number }>;
  recentVisitors: Array<{
    sessionId: string;
    device: string;
    browserOs: string;
    currentPage: string;
    timeSpentSec: number;
    lastSeen: string;
    isOnline: boolean;
  }>;
  auditLogs: Array<{
    id: string;
    timestamp: string;
    status: 'success' | 'failed' | 'locked' | 'honeypot' | 'logout';
    maskedIp: string;
    userAgent: string;
    noteUz: string;
  }>;
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(raw: unknown): string {
  let s = String(raw ?? '').replace(/\r?\n/g, ' ');
  // Prevent Excel/Sheets CSV formula injection
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  if (s < 60) return `${s} son`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return `${m} daq ${rem} son`;
  const h = Math.floor(m / 60);
  return `${h} soat ${m % 60} daq`;
}

function formatTimeLocal(iso: string): string {
  try {
    const d = new Date(iso);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${dd}.${mm} ${hh}:${mi}:${ss}`;
  } catch {
    return iso;
  }
}

class AdminPanelApp {
  private root: HTMLElement;
  private csrfToken = '';
  private authenticated = false;
  private adminUsername = '';
  private selectedDays: 7 | 30 = 7;
  private stats: AdminStats | null = null;
  private lockoutRemainingSec = 0;
  private lockoutInterval: number | null = null;
  private refreshInterval: number | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    void this.init();
  }

  private async init(): Promise<void> {
    this.root.innerHTML = `<div class="login-shell"><div class="login-card glass" style="text-align:center"><p style="color:#94a3b8">Xavfsizlik tekshirilmoqda...</p></div></div>`;
    try {
      const res = await fetch('/api/admin/verify', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const data = await res.json();
      if (data.csrfToken) this.csrfToken = data.csrfToken;
      if (data.authenticated) {
        this.authenticated = true;
        this.adminUsername = data.username || 'Admin';
        await this.loadStatsAndRender();
        this.startAutoRefresh();
        return;
      }
    } catch {
      // Server unreachable or unauthenticated — fall through to login screen
    }
    this.renderLogin();
  }

  private startAutoRefresh(): void {
    this.stopAutoRefresh();
    this.refreshInterval = window.setInterval(() => {
      if (this.authenticated && document.visibilityState === 'visible') {
        void this.loadStatsAndRender();
      }
    }, 30_000);
  }

  private stopAutoRefresh(): void {
    if (this.refreshInterval !== null) {
      window.clearInterval(this.refreshInterval);
      this.refreshInterval = null;
    }
  }

  private renderLogin(errorMsg = '', isLocked = false): void {
    this.stopAutoRefresh();
    this.root.innerHTML = `
      <div class="login-shell">
        <form id="admin-login-form" class="login-card glass" autocomplete="off" novalidate>
          <div class="login-brand">
            <div class="login-shield">🛡️</div>
            <div>
              <div class="login-badge">YHQ MASTER 3D • HIMOYALANGAN KIRISH</div>
              <h1 class="login-title">Admin Panel</h1>
            </div>
          </div>
          <p class="login-desc">
            Tashriflar statistikasi, o‘yin analitikasi va xavfsizlik jurnalini ko‘rish uchun administrator hisobingiz bilan kiring.
          </p>

          <div id="login-alert" class="alert-box ${errorMsg ? (isLocked ? 'alert-lock' : 'alert-err') : 'hidden'}">${escapeHtml(errorMsg)}</div>

          <!-- Hidden Honeypot trap (automated bots fill this; real users never see it) -->
          <div class="hp-field" aria-hidden="true">
            <label for="hp-website">Veb-sayt</label>
            <input id="hp-website" name="website" type="text" tabindex="-1" autocomplete="off" />
          </div>

          <div class="field">
            <label for="admin-username">Login</label>
            <input id="admin-username" class="input" name="username" type="text" placeholder="Administrator logini" autocomplete="username" required />
          </div>

          <div class="field">
            <label for="admin-password">Parol</label>
            <div class="input-wrap">
              <input id="admin-password" class="input input-password" name="password" type="password" placeholder="••••••••••••" autocomplete="current-password" required />
              <button type="button" id="toggle-pass" class="toggle-pass-btn" title="Parolni ko‘rsatish/yashirish">👁</button>
            </div>
          </div>

          <button id="login-submit-btn" type="submit" class="btn btn-primary btn-full">🔐 Tizimga Kirish</button>

          <div class="login-sec-note">
            <span>HttpOnly JWT (1 soat) • bcrypt-12</span>
            <span>Rotatsiyali CSRF • Brute-Force Himoya</span>
          </div>
        </form>
      </div>
    `;

    const form = this.root.querySelector<HTMLFormElement>('#admin-login-form')!;
    const userInput = this.root.querySelector<HTMLInputElement>('#admin-username')!;
    const passInput = this.root.querySelector<HTMLInputElement>('#admin-password')!;
    const hpInput = this.root.querySelector<HTMLInputElement>('#hp-website')!;
    const toggleBtn = this.root.querySelector<HTMLButtonElement>('#toggle-pass')!;
    const submitBtn = this.root.querySelector<HTMLButtonElement>('#login-submit-btn')!;
    const alertEl = this.root.querySelector<HTMLElement>('#login-alert')!;

    toggleBtn.addEventListener('click', () => {
      const show = passInput.type === 'password';
      passInput.type = show ? 'text' : 'password';
      toggleBtn.textContent = show ? '🙈' : '👁';
    });

    const startLockoutCountdown = (seconds: number) => {
      this.lockoutRemainingSec = Math.max(1, Math.ceil(seconds));
      if (this.lockoutInterval !== null) window.clearInterval(this.lockoutInterval);
      submitBtn.disabled = true;
      const updateMsg = () => {
        const mm = String(Math.floor(this.lockoutRemainingSec / 60)).padStart(2, '0');
        const ss = String(this.lockoutRemainingSec % 60).padStart(2, '0');
        alertEl.className = 'alert-box alert-lock';
        alertEl.textContent =
          this.lockoutRemainingSec >= 60
            ? `Juda ko‘p noto‘g‘ri urinish. Qayta urinishgacha: ${mm}:${ss}`
            : `Keyingi urinishdan oldin ${this.lockoutRemainingSec} soniya kuting.`;
      };
      updateMsg();
      this.lockoutInterval = window.setInterval(() => {
        this.lockoutRemainingSec--;
        if (this.lockoutRemainingSec <= 0) {
          if (this.lockoutInterval !== null) window.clearInterval(this.lockoutInterval);
          this.lockoutInterval = null;
          submitBtn.disabled = false;
          alertEl.className = 'alert-box hidden';
        } else {
          updateMsg();
        }
      }, 1000);
    };

    if (this.lockoutRemainingSec > 0) {
      startLockoutCountdown(this.lockoutRemainingSec);
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.lockoutRemainingSec > 0) return;

      const username = userInput.value.trim();
      const password = passInput.value;
      if (!username || !password) {
        alertEl.className = 'alert-box alert-err';
        alertEl.textContent = 'Login va parolni kiriting.';
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Tekshirilmoqda...';

      try {
        // Ensure fresh CSRF token if missing
        if (!this.csrfToken) {
          const vRes = await fetch('/api/admin/verify', { credentials: 'same-origin' });
          const vData = await vRes.json();
          if (vData.csrfToken) this.csrfToken = vData.csrfToken;
        }

        const res = await fetch('/api/admin/login', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': this.csrfToken,
          },
          body: JSON.stringify({
            username,
            password,
            website: hpInput.value,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (data.csrfToken) this.csrfToken = data.csrfToken;

        if (res.status === 429 && data.retryAfterSec) {
          startLockoutCountdown(Number(data.retryAfterSec));
          submitBtn.textContent = '🔐 Tizimga Kirish';
          return;
        }

        if (!res.ok || !data.ok) {
          alertEl.className = 'alert-box alert-err';
          alertEl.textContent = data.error || 'Login yoki parol noto‘g‘ri';
          passInput.value = '';
          submitBtn.disabled = false;
          submitBtn.textContent = '🔐 Tizimga Kirish';
          return;
        }

        this.authenticated = true;
        this.adminUsername = data.username || 'Admin';
        await this.loadStatsAndRender();
        this.startAutoRefresh();
      } catch {
        alertEl.className = 'alert-box alert-err';
        alertEl.textContent = 'Server bilan aloqa uzildi. Qayta urinib ko‘ring.';
        submitBtn.disabled = false;
        submitBtn.textContent = '🔐 Tizimga Kirish';
      }
    });
  }

  private async loadStatsAndRender(): Promise<void> {
    try {
      const res = await fetch(`/api/admin/stats?days=${this.selectedDays}`, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.status === 401) {
        this.authenticated = false;
        this.renderLogin('Sessiya muddati tugadi. Qayta kiring.');
        return;
      }
      if (!res.ok) return;
      this.stats = (await res.json()) as AdminStats;
      this.renderDashboard();
    } catch {
      // Keep previous view if transient network glitch
    }
  }

  private renderTrendSvg(points: TrendPoint[]): string {
    if (!points.length) return '<div class="empty-state">Hozircha ma’lumot yo‘q</div>';
    const W = 680;
    const H = 210;
    const padL = 36;
    const padR = 16;
    const padT = 18;
    const padB = 30;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;
    const maxVal = Math.max(4, ...points.map((p) => p.visits));

    const coords = points.map((p, idx) => {
      const x = padL + (points.length === 1 ? chartW / 2 : (idx / (points.length - 1)) * chartW);
      const y = padT + chartH - (p.visits / maxVal) * chartH;
      const yUniq = padT + chartH - (p.uniqueVisitors / maxVal) * chartH;
      return { x, y, yUniq, p };
    });

    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + chartH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + chartH).toFixed(1)} Z`;
    const uniqPath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.yUniq.toFixed(1)}`).join(' ');

    const yGrid = [0, 0.25, 0.5, 0.75, 1].map((frac) => {
      const y = padT + chartH - frac * chartH;
      const v = Math.round(maxVal * frac);
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.14)" stroke-dasharray="3 4" />
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" fill="#94a3b8" font-size="10.5" text-anchor="end">${v}</text>
      `;
    }).join('');

    const stepLabel = points.length > 10 ? 5 : 1;
    const dots = coords.map((c, idx) => {
      const showLabel = idx % stepLabel === 0 || idx === coords.length - 1;
      return `
        <g>
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="#38bdf8" stroke="#0b1224" stroke-width="2">
            <title>${c.p.date}: ${c.p.visits} tashrif (${c.p.uniqueVisitors} noyob)</title>
          </circle>
          ${showLabel ? `<text x="${c.x.toFixed(1)}" y="${H - 8}" fill="#94a3b8" font-size="10.5" text-anchor="middle">${c.p.label}</text>` : ''}
        </g>
      `;
    }).join('');

    return `
      <svg class="trend-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
        <defs>
          <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.35" />
            <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        ${yGrid}
        <path d="${areaPath}" fill="url(#trendGrad)" />
        <path d="${linePath}" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-linejoin="round" />
        <path d="${uniqPath}" fill="none" stroke="#818cf8" stroke-width="2" stroke-dasharray="5 4" />
        ${dots}
      </svg>
    `;
  }

  private renderDeviceDonut(devices: Record<string, number>): string {
    const items = [
      { label: 'Kompyuter', count: devices.Kompyuter || 0, color: '#38bdf8' },
      { label: 'Mobil', count: devices.Mobil || 0, color: '#22c55e' },
      { label: 'Planshet', count: devices.Planshet || 0, color: '#f59e0b' },
    ];
    const total = items.reduce((sum, i) => sum + i.count, 0);
    const radius = 52;
    const circ = 2 * Math.PI * radius;
    let offset = 0;

    const slices = total > 0
      ? items
          .map((it) => {
            const frac = it.count / total;
            const len = frac * circ;
            const seg = `<circle cx="70" cy="70" r="${radius}" fill="none" stroke="${it.color}" stroke-width="18" stroke-dasharray="${len.toFixed(2)} ${(circ - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 70 70)" />`;
            offset += len;
            return seg;
          })
          .join('')
      : `<circle cx="70" cy="70" r="${radius}" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="18" />`;

    const legend = items
      .map((it) => {
        const pct = total > 0 ? Math.round((it.count / total) * 100) : 0;
        return `
          <div class="legend-row">
            <span class="legend-left"><span class="legend-dot" style="background:${it.color}"></span>${it.label}</span>
            <strong>${it.count} (${pct}%)</strong>
          </div>
        `;
      })
      .join('');

    return `
      <div class="donut-layout">
        <svg width="140" height="140" viewBox="0 0 140 140">
          ${slices}
          <text x="70" y="67" text-anchor="middle" fill="#f8fafc" font-size="22" font-weight="800">${total}</text>
          <text x="70" y="84" text-anchor="middle" fill="#94a3b8" font-size="10.5">tashrif</text>
        </svg>
        <div class="donut-legend">${legend}</div>
      </div>
    `;
  }

  private renderDashboard(): void {
    const s = this.stats;
    if (!s) return;

    const modeLabels: Record<string, string> = {
      pedestrian: '🚶 Piyoda rejimi',
      driver: '🚗 Haydovchi rejimi',
      hybrid: '🔄 Aralash missiya',
      autodrome: '🏁 3D Avtodrom',
      freeroam: '🌆 Erkin yurish',
    };
    const maxModeVal = Math.max(1, ...Object.values(s.modes));
    const modesHtml = Object.entries(s.modes)
      .map(([k, count]) => {
        const pct = Math.round((count / maxModeVal) * 100);
        return `
          <div class="bar-row">
            <div class="bar-row-top">
              <span class="bar-label">${modeLabels[k] || k}</span>
              <span class="bar-num">${count} marta</span>
            </div>
            <div class="bar-track"><div class="bar-fill bar-fill-ok" style="width:${pct}%"></div></div>
          </div>
        `;
      })
      .join('');

    const maxLvlPlays = Math.max(1, ...s.topLevels.map((l) => l.plays));
    const topLevelsHtml = s.topLevels.length
      ? s.topLevels
          .map((l) => {
            const pct = Math.round((l.plays / maxLvlPlays) * 100);
            return `
              <div class="bar-row">
                <div class="bar-row-top">
                  <span class="bar-label">${l.levelId}-bosqich: ${escapeHtml(l.titleUz)}</span>
                  <span class="bar-num">${l.plays} o‘yin • ${l.completionRatePct}% o‘tgan</span>
                </div>
                <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
              </div>
            `;
          })
          .join('')
      : '<div class="empty-state">Hozircha bosqich statistikasi to‘planmagan.</div>';

    const maxCarCount = Math.max(1, ...s.popularCars.map((c) => c.count));
    const carsHtml = s.popularCars.length
      ? s.popularCars
          .map((c) => {
            const pct = Math.round((c.count / maxCarCount) * 100);
            return `
              <div class="bar-row">
                <div class="bar-row-top">
                  <span class="bar-label">🏎 ${escapeHtml(c.name)}</span>
                  <span class="bar-num">${c.count} marta</span>
                </div>
                <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
              </div>
            `;
          })
          .join('')
      : '<div class="empty-state">Hali avtomobil tanlanmagan.</div>';

    const maxMisses = Math.max(1, ...s.topMissedQuestions.map((q) => q.misses));
    const missedHtml = s.topMissedQuestions.length
      ? s.topMissedQuestions
          .map((q) => {
            const pct = Math.round((q.misses / maxMisses) * 100);
            return `
              <div class="bar-row">
                <div class="bar-row-top">
                  <span class="bar-label" title="${escapeHtml(q.questionUz)}">${escapeHtml(q.questionUz)}</span>
                  <span class="bar-num" style="color:#fca5a5">${q.misses} xato</span>
                </div>
                <div class="bar-track"><div class="bar-fill bar-fill-warn" style="width:${pct}%"></div></div>
              </div>
            `;
          })
          .join('')
      : '<div class="empty-state">Hozircha xato qilingan YHQ savollari yo‘q.</div>';

    const browserSummary = [...s.browsers, ...s.osCounts.map((o) => ({ name: `OS: ${o.name}`, count: o.count }))]
      .map((b) => `<span class="badge badge-info">${escapeHtml(b.name)}: ${b.count}</span>`)
      .join(' ');

    const visitorsRows = s.recentVisitors.length
      ? s.recentVisitors
          .map(
            (v) => `
          <tr>
            <td class="mono">${v.isOnline ? '<span style="color:#22c55e">●</span> ' : ''}${escapeHtml(v.sessionId)}</td>
            <td>${escapeHtml(v.device)} <span style="color:#94a3b8">(${escapeHtml(v.browserOs)})</span></td>
            <td>${escapeHtml(v.currentPage)}</td>
            <td>${formatDuration(v.timeSpentSec)}</td>
            <td class="mono">${formatTimeLocal(v.lastSeen)}</td>
          </tr>
        `
          )
          .join('')
      : `<tr><td colspan="5" class="empty-state">Hozircha tashriflar qayd etilmagan.</td></tr>`;

    const auditStatusBadge = (st: string) => {
      if (st === 'success') return '<span class="badge badge-ok">✓ Kirildi</span>';
      if (st === 'locked') return '<span class="badge badge-warn">🔒 Bloklandi</span>';
      if (st === 'logout') return '<span class="badge badge-info">🚪 Chiqish</span>';
      return '<span class="badge badge-err">✗ Rad etildi</span>';
    };

    const auditRows = s.auditLogs.length
      ? s.auditLogs
          .map(
            (a) => `
          <tr>
            <td class="mono">${formatTimeLocal(a.timestamp)}</td>
            <td>${auditStatusBadge(a.status)}</td>
            <td class="mono">${escapeHtml(a.maskedIp)}</td>
            <td>${escapeHtml(a.userAgent)}</td>
            <td>${escapeHtml(a.noteUz)}</td>
          </tr>
        `
          )
          .join('')
      : `<tr><td colspan="5" class="empty-state">Jurnal bo‘sh.</td></tr>`;

    this.root.innerHTML = `
      <div class="dash-shell">
        <header class="dash-topbar glass">
          <div class="dash-brand">
            <div class="login-shield">🛡️</div>
            <div>
              <h2>YHQ Master 3D — Admin Analitika Paneli</h2>
              <div class="dash-brand-sub">Administrator: <strong>${escapeHtml(this.adminUsername)}</strong> • Yangilandi: ${formatTimeLocal(s.generatedAt)}</div>
            </div>
          </div>
          <div class="dash-actions">
            <span class="online-pill"><span class="pulse-dot"></span>Hozir onlayn: ${s.kpis.liveActiveUsers}</span>
            <div class="range-group">
              <button id="range-7" class="range-btn ${this.selectedDays === 7 ? 'active' : ''}">7 kun</button>
              <button id="range-30" class="range-btn ${this.selectedDays === 30 ? 'active' : ''}">30 kun</button>
            </div>
            <button id="btn-refresh" class="btn btn-ghost">↻ Yangilash</button>
            <button id="btn-revoke-sessions" class="btn btn-ghost" title="Boshqa qurilmalardagi eski admin sessiyalarini yopish">🔒 Sessiyalarni yopish</button>
            <button id="btn-export-csv" class="btn btn-primary">📥 CSV eksport</button>
            <button id="btn-logout" class="btn btn-danger">🚪 Chiqish</button>
          </div>
        </header>

        <!-- TOP KPI CARDS -->
        <section class="kpi-grid">
          <div class="kpi-card glass">
            <div class="kpi-head"><span>Jami tashriflar</span><span>👥</span></div>
            <div class="kpi-val">${s.kpis.totalVisits}</div>
            <div class="kpi-sub">Bugungi tashriflar: <strong>${s.kpis.todayVisits}</strong></div>
          </div>
          <div class="kpi-card glass">
            <div class="kpi-head"><span>Noyob foydalanuvchilar</span><span>🧭</span></div>
            <div class="kpi-val">${s.kpis.uniqueVisitors}</div>
            <div class="kpi-sub">Bosqich yakunlash darajasi: <strong>${s.kpis.overallLevelCompletionPct}%</strong></div>
          </div>
          <div class="kpi-card glass">
            <div class="kpi-head"><span>Hozir onlayn</span><span>🟢</span></div>
            <div class="kpi-val">${s.kpis.liveActiveUsers}</div>
            <div class="kpi-sub">Oxirgi 60–90 soniyadagi faol o‘yinchilar</div>
          </div>
          <div class="kpi-card glass">
            <div class="kpi-head"><span>O‘rtacha imtihon natijasi</span><span>🪪</span></div>
            <div class="kpi-val">${s.kpis.avgExamScorePct}%</div>
            <div class="kpi-sub">Prava o‘tish: <strong>${s.exams.passed}/${s.exams.total} (${s.kpis.pravaPassRatePct}%)</strong></div>
          </div>
        </section>

        <!-- CHARTS ROW -->
        <section class="grid-2-wide">
          <div class="panel glass">
            <div class="panel-head">
              <h3>📈 Tashriflar dinamikasi (Oxirgi ${this.selectedDays} kun)</h3>
              <span class="panel-meta">Ko‘k: Jami tashrif • Binafsha: Noyob</span>
            </div>
            <div class="chart-wrap">${this.renderTrendSvg(s.trend)}</div>
          </div>

          <div class="panel glass">
            <div class="panel-head">
              <h3>📱 Qurilmalar va Brauzerlar</h3>
              <span class="panel-meta">Tashriflar bo‘yicha</span>
            </div>
            ${this.renderDeviceDonut(s.devices)}
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">${browserSummary || '<span class="panel-meta">Brauzer ma’lumoti kutilmoqda</span>'}</div>
          </div>
        </section>

        <!-- GAMEPLAY & PRAVA ANALYTICS -->
        <section class="grid-2-equal">
          <div class="panel glass">
            <div class="panel-head">
              <h3>🗺 Eng ko‘p o‘ynalgan bosqichlar</h3>
              <span class="panel-meta">O‘rtacha yakunlash: ${s.kpis.overallLevelCompletionPct}%</span>
            </div>
            <div class="bar-list">${topLevelsHtml}</div>
          </div>

          <div class="panel glass">
            <div class="panel-head">
              <h3>⚠ Eng ko‘p xato qilingan YHQ savollari</h3>
              <span class="panel-meta">O‘tgan: ${s.exams.passed} • Yiqilgan: ${s.exams.failed}</span>
            </div>
            <div class="bar-list">${missedHtml}</div>
          </div>
        </section>

        <section class="grid-2-equal">
          <div class="panel glass">
            <div class="panel-head">
              <h3>🎮 O‘yin rejimlari taqsimoti</h3>
              <span class="panel-meta">Piyoda / Haydovchi / Avtodrom</span>
            </div>
            <div class="bar-list">${modesHtml}</div>
          </div>

          <div class="panel glass">
            <div class="panel-head">
              <h3>🏎 Eng ommabop avtomobillar</h3>
              <span class="panel-meta">Garajda tanlangan / ochilgan</span>
            </div>
            <div class="bar-list">${carsHtml}</div>
          </div>
        </section>

        <!-- RECENT VISITORS TABLE -->
        <section class="panel glass">
          <div class="panel-head">
            <h3>🕒 So‘nggi tashriflar va faollik jadvali</h3>
            <span class="panel-meta">Oxirgi ${s.recentVisitors.length} ta sessiya</span>
          </div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Sessiya ID</th>
                  <th>Qurilma / Brauzer</th>
                  <th>Joriy sahifa / bosqich</th>
                  <th>Sarflangan vaqt</th>
                  <th>Oxirgi faollik</th>
                </tr>
              </thead>
              <tbody>${visitorsRows}</tbody>
            </table>
          </div>
        </section>

        <!-- SECURITY AUDIT LOG -->
        <section class="panel glass">
          <div class="panel-head">
            <h3>🛡 Xavfsizlik Jurnali (Security Audit Log)</h3>
            <span class="panel-meta">Oxirgi admin kirish urinishlari</span>
          </div>
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Vaqt</th>
                  <th>Holat</th>
                  <th>Niqoblangan IP</th>
                  <th>Brauzer / OT</th>
                  <th>Izoh</th>
                </tr>
              </thead>
              <tbody>${auditRows}</tbody>
            </table>
          </div>
        </section>
      </div>
    `;

    this.root.querySelector('#range-7')?.addEventListener('click', () => {
      this.selectedDays = 7;
      void this.loadStatsAndRender();
    });
    this.root.querySelector('#range-30')?.addEventListener('click', () => {
      this.selectedDays = 30;
      void this.loadStatsAndRender();
    });
    this.root.querySelector('#btn-refresh')?.addEventListener('click', () => {
      void this.loadStatsAndRender();
    });
    this.root.querySelector('#btn-revoke-sessions')?.addEventListener('click', () => {
      void this.handleRevokeSessions();
    });
    this.root.querySelector('#btn-export-csv')?.addEventListener('click', () => {
      this.exportCsv();
    });
    this.root.querySelector('#btn-logout')?.addEventListener('click', () => {
      void this.handleLogout();
    });
  }

  private async handleRevokeSessions(): Promise<void> {
    const btn = this.root.querySelector<HTMLButtonElement>('#btn-revoke-sessions');
    if (btn) btn.disabled = true;
    try {
      const res = await fetch('/api/admin/revoke-sessions', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-CSRF-Token': this.csrfToken },
      });
      const data = await res.json().catch(() => ({}));
      if (data.csrfToken) this.csrfToken = data.csrfToken;
      if (res.ok) {
        await this.loadStatsAndRender();
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  private async handleLogout(): Promise<void> {
    try {
      const res = await fetch('/api/admin/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'X-CSRF-Token': this.csrfToken },
      });
      const data = await res.json().catch(() => ({}));
      if (data.csrfToken) this.csrfToken = data.csrfToken;
    } catch {
      // Ignore network errors during logout
    }
    this.authenticated = false;
    this.stats = null;
    this.renderLogin();
  }

  private exportCsv(): void {
    if (!this.stats) return;
    const s = this.stats;
    const rows: string[][] = [
      ['Bolim', 'Korsatkich', 'Qiymat', 'Qoshimcha'],
      ['KPI', 'Jami tashriflar', String(s.kpis.totalVisits), `Bugun: ${s.kpis.todayVisits}`],
      ['KPI', 'Noyob foydalanuvchilar', String(s.kpis.uniqueVisitors), ''],
      ['KPI', 'Hozir onlayn', String(s.kpis.liveActiveUsers), ''],
      ['KPI', 'Ortacha imtihon natijasi', `${s.kpis.avgExamScorePct}%`, `Otish: ${s.kpis.pravaPassRatePct}%`],
      [],
      ['Kunlik Trend', 'Sana', 'Tashriflar', 'Noyob foydalanuvchilar'],
      ...s.trend.map((t) => ['Kunlik Trend', t.date, String(t.visits), String(t.uniqueVisitors)]),
      [],
      ['Songgi Sessiyalar', 'Sessiya ID', 'Qurilma', 'Joriy sahifa', 'Vaqt (soniya)', 'Oxirgi faollik'],
      ...s.recentVisitors.map((v) => [
        'Sessiya',
        v.sessionId,
        `${v.device} (${v.browserOs})`,
        v.currentPage,
        String(v.timeSpentSec),
        v.lastSeen,
      ]),
    ];

    const csv = '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yhq-master-statistika-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
}

const rootEl = document.getElementById('admin-root');
if (rootEl) {
  new AdminPanelApp(rootEl);
}
