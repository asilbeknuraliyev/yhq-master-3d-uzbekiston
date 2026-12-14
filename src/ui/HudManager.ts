import {
  ACHIEVEMENTS,
  ActiveAvatarMode,
  AutodromeExerciseId,
  CAR_COLORS,
  CAR_MODELS,
  CameraMode,
  CarColorId,
  CarModelId,
  DAILY_QUESTS,
  GearState,
  GraphicsQuality,
  LevelConfig,
  LevelMode,
  PAINT_FINISHES,
  PaintFinishId,
  PedCameraMode,
  QuizQuestion,
  QuizTopic,
  RIM_STYLES,
  RimStyleId,
  SaveData,
  ScreenState,
  SignCategory,
  SignType,
  TINT_LEVELS,
  TintLevelId,
  TransmissionMode,
  ViolationRecord,
  WeatherMode,
} from '../types';
import { CHAPTERS, LEVELS } from '../levels';
import { isLevelUnlocked } from '../engine/StorageService';
import { AUTODROME_EXERCISES } from '../world/AutodromeBuilder';
import { AutodromeHudSnapshot } from '../physics/AutodromeEngine';
import {
  ALL_SIGN_TYPES,
  ROAD_MARKINGS,
  SIGN_CATALOG,
  SIGN_CATEGORIES,
  getSignImagePath,
  getSpeedLimitSignPath,
} from '../data/signs';
import {
  CheckpointRuntime,
  OfficerGesture,
  QuizOrbRuntime,
  TrafficLightRuntime,
} from '../world/CityBuilder';

const PRAVA_TOPICS: Array<{ id: QuizTopic; nameUz: string; icon: string }> = [
  { id: 'signs', nameUz: 'Yo‘l belgilari va chiziqlar', icon: '🛑' },
  { id: 'intersections', nameUz: 'Chorrahalar va imtiyoz', icon: '🔀' },
  { id: 'lights_officer', nameUz: 'Svetofor va YPX xodimi', icon: '🚦' },
  { id: 'speed_overtaking', nameUz: 'Tezlik, quvib o‘tish va to‘xtash', icon: '⚡' },
  { id: 'pedestrians', nameUz: 'Piyodalar va xavfsizlik', icon: '🚶' },
  { id: 'first_aid_tech', nameUz: 'Birinchi yordam va texnika', icon: '🩺' },
];

export interface HudCallbacks {
  onStartPlay: () => void;
  onOpenPrava: () => void;
  onStartPravaOfficial: () => void;
  onStartPravaTicket: (ticketNum: number) => void;
  onStartPravaTopic: (topic: QuizTopic) => void;
  onStartPravaMistakes: () => void;
  onStartAutodrome: (exercise: AutodromeExerciseId | 'all') => void;
  onExitQuiz: () => void;
  onStartFreeRoam: () => void;
  onSelectLevel: (levelId: number) => void;
  onOpenLevels: () => void;
  onOpenGarage: () => void;
  onOpenEncyclopedia: () => void;
  onOpenLicense: () => void;
  onOpenAchievements: () => void;
  onOpenSettings: () => void;
  onBackToTitle: () => void;
  onSavePlayerName: (firstName: string, lastName: string) => void;
  onSelectColor: (colorId: CarColorId) => void;
  onSelectPaintFinish: (finish: PaintFinishId) => void;
  onSelectRimStyle: (rim: RimStyleId) => void;
  onSelectTintLevel: (tint: TintLevelId) => void;
  onChangeLicensePlate: (plate: string) => void;
  onSelectCar: (modelId: CarModelId) => void;
  onSelectWeather: (weather: WeatherMode) => void;
  onToggleTransmission: () => void;
  onCycleGraphicsQuality: () => void;
  onToggleShowFps: () => void;
  onToggleForceTouch: () => void;
  onSelectGear: (gear: GearState) => void;
  onToggleWipers: () => void;
  onChangeMasterVolume: (vol: number) => void;
  onToggleRearview: () => void;
  onToggleHeadlights: () => void;
  onToggleHazard: () => void;
  onToggleSeatbelt: () => void;
  onTogglePause: () => void;
  onRestartLevel: () => void;
  onNextLevel: () => void;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onToggleSignal: (dir: 'left' | 'right') => void;
  onQuizAnswer: (optionIndex: number) => void;
  onQuizContinue: () => void;
  onTouchInput: (key: 'gas' | 'brake' | 'left' | 'right' | 'handbrake' | 'horn', down: boolean) => void;
  onPedLook: (dir: 'left' | 'right') => void;
  onToggleVest: () => void;
  onEnterCar: () => void;
  onPedTouchInput: (key: 'forward' | 'backward' | 'left' | 'right' | 'run', down: boolean) => void;
}

type GarageTab = 'cars' | 'paint' | 'details';

export class HudManager {
  private root: HTMLElement;
  private cb: HudCallbacks;

  // Overlays
  private titleOverlay!: HTMLElement;
  private levelsOverlay!: HTMLElement;
  private garageOverlay!: HTMLElement;
  private encyclopediaOverlay!: HTMLElement;
  private pravaOverlay!: HTMLElement;
  private licenseOverlay!: HTMLElement;
  private achievementsOverlay!: HTMLElement;
  private settingsOverlay!: HTMLElement;
  private hudOverlay!: HTMLElement;
  private pauseOverlay!: HTMLElement;
  private quizOverlay!: HTMLElement;
  private summaryOverlay!: HTMLElement;
  private onboardingOverlay!: HTMLElement;
  private onbFirstInput!: HTMLInputElement;
  private onbLastInput!: HTMLInputElement;
  private onbErrorEl!: HTMLElement;
  private onbCancelBtn!: HTMLButtonElement;
  private onbSubmitBtn!: HTMLButtonElement;
  private titleGreetingEl!: HTMLElement;
  private settingsNameLabelEl!: HTMLElement;

  private pravaTab: 'theory' | 'autodrome' = 'theory';
  private pravaBodyEl!: HTMLElement;
  private pravaTabsEl!: HTMLElement;
  private autodromeHudPanelEl!: HTMLElement;
  private autodromePillsEl!: HTMLElement;
  private autodromeTitleEl!: HTMLElement;
  private autodromeHintEl!: HTMLElement;
  private autodromeFillEl!: HTMLElement;
  private autodromeStatsEl!: HTMLElement;
  private quizTimerPillEl!: HTMLElement;
  private quizMistakesPillEl!: HTMLElement;
  private quizFailBannerEl!: HTMLElement;

  // Dynamic HUD nodes
  private titleCoinsEl!: HTMLElement;
  private titleStarsEl!: HTMLElement;
  private titleXpEl!: HTMLElement;
  private titleQuestsEl!: HTMLElement;
  private garageCoinsEl!: HTMLElement;
  private garageCarNameEl!: HTMLElement;
  private garagePanelBodyEl!: HTMLElement;
  private garageTabsEl!: HTMLElement;
  private selectedGarageTab: GarageTab = 'cars';

  private encTabsEl!: HTMLElement;
  private encSearchInput!: HTMLInputElement;
  private encGridEl!: HTMLElement;
  private encDetailImg!: HTMLImageElement;
  private encDetailCat!: HTMLElement;
  private encDetailTitle!: HTMLElement;
  private encDetailRule!: HTMLElement;
  private selectedEncTab: 'all' | SignCategory | 'markings' = 'all';
  private selectedEncSign: SignType = 'stop';
  private encSearchQuery = '';

  private selectedChapterTab = 1;
  private selectedModeFilter: 'all' | LevelMode = 'all';
  private levelModeTabsEl!: HTMLElement;
  private chapterTabsEl!: HTMLElement;
  private chapterSubtitleEl!: HTMLElement;
  private settingsMuteBtn!: HTMLButtonElement;
  private settingsMirrorBtn!: HTMLButtonElement;
  private settingsTransBtn!: HTMLButtonElement;
  private settingsQualityBtn!: HTMLButtonElement;
  private settingsFpsBtn!: HTMLButtonElement;
  private settingsTouchBtn!: HTMLButtonElement;
  private settingsVolSlider!: HTMLInputElement;
  private settingsVolLabel!: HTMLElement;
  private touchControlsEl!: HTMLElement;
  private pedTouchControlsEl!: HTMLElement;
  private carDashClusterEl!: HTMLElement;
  private pedDashClusterEl!: HTMLElement;
  private pedPaceEl!: HTMLElement;
  private pedLookLeftBtn!: HTMLButtonElement;
  private pedLookRightBtn!: HTMLButtonElement;
  private pedVestBtn!: HTMLButtonElement;
  private pedEnterCarBtn!: HTMLButtonElement;
  private enterCarBannerEl!: HTMLElement;
  private fpsPillEl!: HTMLElement;
  private gearBtns: HTMLButtonElement[] = [];
  private prevAvatarMode: ActiveAvatarMode | '' = '';

  private hudLevelTitle!: HTMLElement;
  private hudObjective!: HTMLElement;
  private hudScore!: HTMLElement;
  private hudSmoothEl!: HTMLElement;
  private hudHearts!: HTMLElement;
  private hudCoins!: HTMLElement;
  private hudCheckpoints!: HTMLElement;
  private hudStreak!: HTMLElement;
  private hudTimerPill!: HTMLElement;
  private hudFuelPill!: HTMLElement;
  private hudSpeedVal!: HTMLElement;
  private hudSpeedLimitImg!: HTMLImageElement;
  private hudGearBar!: HTMLElement;
  private hudSigLeft!: HTMLElement;
  private hudSigRight!: HTMLElement;
  private hudMuteBtn!: HTMLElement;
  private hudCamBtn!: HTMLElement;
  private hudMirrorBtn!: HTMLElement;
  private hudLightsBtn!: HTMLElement;
  private hudWipersBtn!: HTMLElement;
  private hudHazardBtn!: HTMLElement;
  private hudBeltBtn!: HTMLElement;
  private mirrorFrameEl!: HTMLElement;
  private cockpitRainEl!: HTMLElement;
  private officerBannerEl!: HTMLElement;
  private emergencyBannerEl!: HTMLElement;

  private signCard!: HTMLElement;
  private signCardImg!: HTMLImageElement;
  private signCardTitle!: HTMLElement;
  private signCardRule!: HTMLElement;
  private toastBanner!: HTMLElement;
  private stopProgressBar!: HTMLElement;
  private stopProgressFill!: HTMLElement;
  private stopProgressLabel!: HTMLElement;
  private minimapCanvas!: HTMLCanvasElement;
  private minimapCtx!: CanvasRenderingContext2D;
  private levelsGrid!: HTMLElement;

  // Quiz modal nodes
  private quizBadgeEl!: HTMLElement;
  private quizRewardHintEl!: HTMLElement;
  private quizSignWrap!: HTMLElement;
  private quizSignImg!: HTMLImageElement;
  private quizQuestionEl!: HTMLElement;
  private quizOptionsEl!: HTMLElement;
  private quizFeedbackEl!: HTMLElement;
  private quizContinueBtn!: HTMLButtonElement;

  private toastTimer = 0;
  private signCardTimer = 0;
  private objectiveFadeTimer = 0;
  private activeSignType: SignType | null = null;

  // Strict dirty-check cache (eliminates redundant DOM mutations -> zero HUD lag!)
  private prevScore = -1;
  private prevSmooth = -1;
  private prevHearts = -1;
  private prevCoins = -1;
  private prevSpeed = -1;
  private prevSpeedLimit = -1;
  private prevGear: GearState | '' = '';
  private prevTrans: TransmissionMode | '' = '';
  private prevCam: CameraMode | '' = '';
  private prevMuted: boolean | null = null;
  private prevBelt: boolean | null = null;
  private prevLights: boolean | null = null;
  private prevWipers: boolean | null = null;
  private prevMirror: boolean | null = null;
  private prevCpStr = '';
  private prevTimerStr = '';
  private prevFuelStr = '';
  private prevStreak = -1;

  constructor(container: HTMLElement, callbacks: HudCallbacks) {
    this.root = container;
    this.cb = callbacks;
    this.buildDom();
  }

  private getSignUrl(type: SignType): string {
    return getSignImagePath(type);
  }

  private buildDom(): void {
    this.root.innerHTML = `
      <!-- MAIN MENU -->
      <div id="screen-title" class="overlay screen-title">
        <div class="title-hero glass-card">
          <div class="title-top-row">
            <div class="title-badge">O‘ZBEKISTON YHQ SIMULYATORI</div>
            <div class="title-pills-right">
              <div class="coin-pill xp-pill" id="title-xp">⚡ 0 XP</div>
              <div class="coin-pill" id="title-stars">★ 0/240</div>
              <div class="coin-pill" id="title-coins">🪙 50</div>
            </div>
          </div>
          <h1 class="game-title">YHQ MASTER 3D</h1>
          <div id="title-player-greeting" class="player-greeting-pill hidden"></div>
          <p class="game-subtitle">80 bosqichli O‘zbekiston YHQ simulyatori: Piyodalar (1–10), Haydovchilik (11–80), Rasmiy YHXX Nazariy Testi (164 savol) va 3D Avtodrom!</p>

          <div class="weather-bar" id="title-weather-bar">
            <button class="weather-pill" data-weather="sunny">☀ Quyosh</button>
            <button class="weather-pill" data-weather="night">🌙 Tun</button>
            <button class="weather-pill" data-weather="rain">🌧 Yomg‘ir</button>
            <button class="weather-pill" data-weather="fog">🌫 Tuman</button>
            <button class="weather-pill" data-weather="snow">❄ Qor</button>
          </div>

          <div class="title-actions">
            <button id="btn-start" class="btn btn-primary btn-hero-cta" aria-label="Start">▶ O‘yinni Boshlash (80 Bosqich)</button>
            <div class="title-feature-grid">
              <button id="btn-prava" class="btn btn-feature btn-feature-accent">
                <span class="feat-icon">🪪</span>
                <span class="feat-text"><strong>Prava Imtihoni</strong><small>Nazariy + 3D Avtodrom</small></span>
              </button>
              <button id="btn-garage" class="btn btn-feature">
                <span class="feat-icon">🏎</span>
                <span class="feat-text"><strong>Garaj</strong><small>8 ta 3D avto</small></span>
              </button>
              <button id="btn-encyclopedia" class="btn btn-feature">
                <span class="feat-icon">📘</span>
                <span class="feat-text"><strong>YHQ Ensiklopediyasi</strong><small>79 ta rasmiy belgi</small></span>
              </button>
              <button id="btn-settings" class="btn btn-feature">
                <span class="feat-icon">⚙</span>
                <span class="feat-text"><strong>Sozlamalar</strong><small>Avto 60 FPS • Boshqaruv</small></span>
              </button>
            </div>
            <div class="title-secondary-row title-quad-row">
              <button id="btn-levels" class="btn btn-secondary">🗺 80 Bosqich</button>
              <button id="btn-freeroam" class="btn btn-secondary">🌆 Erkin Yurish</button>
              <button id="btn-achievements" class="btn btn-secondary">🏆 Yutuqlar</button>
              <button id="btn-license" class="btn btn-secondary">🏅 Guvohnoma</button>
            </div>
          </div>

          <div class="title-controls-hint" id="title-controls-hint">
            <span>W/S: Gaz-Tormoz</span>
            <span>A/D: Rul</span>
            <span>Q/E: Povorotnik</span>
            <span>C: Kamera</span>
            <span>V: Oyna</span>
            <span>1–4: P-R-N-D</span>
            <span>B: Kamar</span>
            <span>L: Fara</span>
          </div>
        </div>

        <!-- DAILY QUESTS WIDGET (DUOLINGO STYLE) -->
        <div class="quests-widget glass-card">
          <div class="quests-header">
            <span class="title-badge">KUNLIK VAZIFALAR</span>
            <span class="quests-sub">Tanga + XP</span>
          </div>
          <div id="title-quests-list" class="quests-list"></div>
        </div>
      </div>

      <!-- LEVEL SELECT (7 CHAPTERS, 80 LEVELS + MODE FILTER + TEST MODE TOGGLE) -->
      <div id="screen-levels" class="overlay screen-modal hidden">
        <div class="modal-panel modal-wide glass-card">
          <div class="modal-header">
            <div>
              <h2>Karyera Bosqichlari (1–80)</h2>
              <div id="chapter-subtitle" class="chapter-subtitle"></div>
            </div>
            <div class="levels-header-actions">
              <button id="btn-levels-back" class="btn btn-ghost">Orqaga</button>
            </div>
          </div>
          <div id="level-mode-tabs" class="mode-filter-bar"></div>
          <div id="chapter-tabs" class="chapter-tabs"></div>
          <div id="levels-grid" class="levels-grid"></div>
        </div>
      </div>

      <!-- OFFICIAL UZBEKISTAN "PRAVA" EXAM SUITE (NAZARIY + 3D AVTODROM) -->
      <div id="screen-prava" class="overlay screen-modal hidden">
        <div class="modal-panel modal-wide prava-hub-panel glass-card">
          <div class="modal-header">
            <div>
              <div class="title-badge">O‘ZBEKISTON YHXX (GAI) IMTIHON TIZIMI</div>
              <h2>Pravaga Tayyorlanish va Rasmiy Imtihon</h2>
            </div>
            <button id="btn-prava-back" class="btn btn-ghost">Orqaga</button>
          </div>
          <div id="prava-tabs" class="prava-tabs"></div>
          <div id="prava-body" class="prava-body-scroll"></div>
        </div>
      </div>

      <!-- SIGN ENCYCLOPEDIA (ALL 7 GROUPS + ROAD MARKINGS) -->
      <div id="screen-encyclopedia" class="overlay screen-modal hidden">
        <div class="modal-panel modal-wide enc-panel glass-card">
          <div class="modal-header">
            <div>
              <div class="title-badge">O‘ZBEKISTON YHQ ENSIKLOPEDIYASI</div>
              <h2>Barcha 7 Guruh Belgilari (${ALL_SIGN_TYPES.length} ta) va Yo‘l Chiziqlari</h2>
            </div>
            <button id="btn-enc-back" class="btn btn-ghost">Orqaga</button>
          </div>
          <div class="enc-search-bar">
            <input
              id="enc-search-input"
              class="enc-search-input"
              type="search"
              placeholder="Belgi kodi yoki nomi bo‘yicha qidirish (masalan: 2.5, STOP, Piyoda, Radar)..."
              autocomplete="off"
            />
          </div>
          <div id="enc-tabs" class="enc-tabs"></div>
          <div class="enc-layout">
            <div id="enc-grid" class="enc-grid"></div>
            <div class="enc-detail">
              <div class="enc-detail-img-wrap">
                <img id="enc-detail-img" class="enc-detail-img" alt="Yo'l belgisi" />
              </div>
              <div id="enc-detail-cat" class="title-badge">2-guruh • Imtiyoz belgisi</div>
              <h3 id="enc-detail-title" class="enc-detail-title">2.5 STOP</h3>
              <p id="enc-detail-rule" class="enc-detail-rule"></p>
            </div>
          </div>
        </div>
      </div>

      <!-- ACHIEVEMENTS MODAL -->
      <div id="screen-achievements" class="overlay screen-modal hidden">
        <div class="modal-panel modal-wide glass-card">
          <div class="modal-header">
            <div>
              <div class="title-badge">YUTUQLAR VA MUKOFOTLAR</div>
              <h2>Haydovchi Yutuqlari</h2>
            </div>
            <button id="btn-ach-back" class="btn btn-ghost">Orqaga</button>
          </div>
          <div id="achievements-grid" class="achievements-grid"></div>
        </div>
      </div>

      <!-- DRIVER'S LICENSE ("PRAVA") PROFILE CARD -->
      <div id="screen-license" class="overlay screen-modal hidden">
        <div class="modal-panel modal-license glass-card">
          <div class="modal-header">
            <div>
              <div class="title-badge">O‘ZBEKISTON RESPUBLIKASI</div>
              <h2>Haydovchilik Guvohnomasi (PRAVA)</h2>
            </div>
            <button id="btn-license-back" class="btn btn-ghost">Orqaga</button>
          </div>
          <div id="license-card-body" class="license-card"></div>
        </div>
      </div>

      <!-- SETTINGS MODAL -->
      <div id="screen-settings" class="overlay screen-modal hidden">
        <div class="modal-panel modal-compact glass-card">
          <div class="modal-header">
            <h2>Sozlamalar</h2>
            <button id="btn-settings-back" class="btn btn-ghost">Tayyor</button>
          </div>
          <div class="settings-list">
            <div class="settings-row">
              <div>
                <div class="settings-label">Haydovchi ismi (PRAVA profili)</div>
                <div class="settings-desc" id="settings-player-name-label">Kiritilmagan</div>
              </div>
              <button id="btn-settings-edit-name" class="btn btn-test-mode">✏ Ismni o‘zgartirish</button>
            </div>
            <div class="settings-row">
              <div>
                <div class="settings-label">Grafika sifati (FPS optimizatsiya)</div>
                <div class="settings-desc">Avto (60 FPS nazorat), Past, O‘rta yoki Yuqori</div>
              </div>
              <button id="btn-settings-quality" class="btn btn-test-mode">Avto (60 FPS)</button>
            </div>
            <div class="settings-row">
              <div>
                <div class="settings-label">FPS hisoblagich</div>
                <div class="settings-desc">Ekranda jonli kadrlar tezligini (FPS) ko‘rsatish</div>
              </div>
              <button id="btn-settings-fps" class="btn btn-test-mode">O‘chiq</button>
            </div>
            <div class="settings-row">
              <div>
                <div class="settings-label">Sensorli boshqaruv (Mobil)</div>
                <div class="settings-desc">Avtomatik faqat telefon/planshetda yoki har doim yoniq</div>
              </div>
              <button id="btn-settings-touch" class="btn btn-test-mode">Avto</button>
            </div>
            <div class="settings-row">
              <div>
                <div class="settings-label">Uzatmalar qutisi (P-R-N-D)</div>
                <div class="settings-desc">Avtomat (Oson) yoki Realistik P-R-N-D boshqaruvi</div>
              </div>
              <button id="btn-settings-trans" class="btn btn-test-mode">Avtomat</button>
            </div>
            <div class="settings-row">
              <div>
                <div class="settings-label">Orqa ko‘rish ko‘zgusi (M)</div>
                <div class="settings-desc">Ekran tepasida jonli orqa kamera ko‘zgusini ko‘rsatish</div>
              </div>
              <button id="btn-settings-mirror" class="btn btn-test-mode">O‘chiq</button>
            </div>
            <div class="settings-row">
              <div>
                <div class="settings-label">Umumiy Ovoz Balandligi</div>
                <div class="settings-desc" id="settings-vol-label">80%</div>
              </div>
              <input id="settings-vol-slider" class="vol-slider" type="range" min="0" max="100" value="80" />
            </div>
            <div class="settings-row">
              <div>
                <div class="settings-label">Ovoz va Musiqa</div>
                <div class="settings-desc">Dvigatel, sirena, yomg‘ir, belgi ovozi va musiqa</div>
              </div>
              <button id="btn-settings-mute" class="btn btn-test-mode">Yoniq</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 3D STUDIO SHOWROOM GARAGE -->
      <div id="screen-garage" class="overlay screen-garage hidden">
        <div class="garage-header glass-card">
          <div>
            <div class="title-badge">3D STUDIYA SHOURUMI • 360° AYLANTIRISH</div>
            <h2 id="garage-car-name">Samarqand S1</h2>
          </div>
          <div class="garage-header-right">
            <div class="coin-pill" id="garage-coins">🪙 50 tanga</div>
            <button id="btn-garage-back" class="btn btn-primary">Tayyor</button>
          </div>
        </div>
        <div class="garage-orbit-hint">↔ Avtomobilni 360° aylantirish uchun ekranni suring</div>
        <div class="garage-bottom glass-card">
          <div id="garage-tabs" class="garage-tabs"></div>
          <div id="garage-panel-body" class="garage-panel-body"></div>
        </div>
      </div>

      <!-- IN-GAME HUD -->
      <div id="screen-hud" class="overlay screen-hud hidden">
        <!-- Subtle Cockpit Raindrop Overlay (cleared when wipers V are ON) -->
        <div id="cockpit-rain-overlay" class="cockpit-rain-overlay hidden"></div>

        <div class="hud-top">
          <div class="hud-top-left-spacer">
            <div id="hud-fps-pill" class="hud-fps-pill hidden">60 FPS</div>
          </div>
          <div class="hud-center-bar">
            <div class="hud-level-meta glass-pill">
              <span id="hud-level-title" class="hud-level-name">1-bosqich</span>
              <span id="hud-hearts" class="hud-hearts-pill">♥♥♥</span>
              <span id="hud-score" class="hud-score-pill">100 ball</span>
              <span id="hud-smooth" class="hud-smooth-pill" title="Silliq haydash telemetriyasi">✨ 100%</span>
              <span id="hud-coins" class="hud-coin-pill">🪙 50</span>
              <span id="hud-checkpoints" class="hud-cp-pill hidden">📍 0/2</span>
              <span id="hud-timer" class="hud-cp-pill hidden">⏱ 40s</span>
              <span id="hud-fuel" class="hud-cp-pill hidden">⛽ 100%</span>
              <span id="hud-streak" class="hud-streak-pill hidden">⭐ A’lo x2!</span>
            </div>
            <div id="hud-objective" class="hud-objective">50 km/soat tezlikni saqlang</div>
          </div>
          <div class="hud-top-actions">
            <button id="btn-hud-mirror" class="icon-btn" title="Orqa ko'zgu (M)">🪞</button>
            <button id="btn-hud-cam" class="icon-btn" title="Kamera (C)">3D</button>
            <button id="btn-hud-mute" class="icon-btn" title="Ovoz">🔊</button>
            <button id="btn-hud-pause" class="icon-btn" title="Pauza">❚❚</button>
          </div>
        </div>

        <!-- Rearview Mirror Decorative Frame -->
        <div id="mirror-frame" class="mirror-frame hidden">
          <span class="mirror-tag">ORQA KO‘ZGU (M)</span>
        </div>

        <!-- Emergency Vehicle Banner -->
        <div id="emergency-banner" class="emergency-banner hidden"></div>

        <!-- YPX Officer Gesture Hint -->
        <div id="officer-banner" class="officer-banner hidden"></div>

        <!-- Hybrid Enter-Car Prompt Banner -->
        <div id="enter-car-banner" class="enter-car-banner hidden">🚗 Avtomobilga o‘tirish uchun <strong>[F]</strong> tugmasini bosing!</div>

        <!-- 3D Autodrome Live Exercise Panel -->
        <div id="autodrome-hud-panel" class="autodrome-hud-panel glass-card hidden">
          <div class="autodrome-hud-top">
            <div id="autodrome-hud-title" class="autodrome-hud-title">1/5 Estakada</div>
            <div id="autodrome-hud-stats" class="autodrome-hud-stats">Ball: 100 • Konuslar: 0</div>
          </div>
          <div id="autodrome-hud-pills" class="autodrome-hud-pills"></div>
          <div id="autodrome-hud-hint" class="autodrome-hud-hint">Tepalikka chiqing va sariq chiziqda to‘xtang</div>
          <div class="autodrome-bar-track"><div id="autodrome-hud-fill" class="autodrome-bar-fill"></div></div>
        </div>

        <!-- Top-Center Sleek Toast -->
        <div id="toast-banner" class="toast-banner hidden"></div>

        <!-- STOP hold bar -->
        <div id="stop-progress" class="stop-progress hidden">
          <div id="stop-progress-label" class="stop-progress-label">STOP: To‘liq to‘xtang...</div>
          <div class="stop-progress-track">
            <div id="stop-progress-fill" class="stop-progress-fill"></div>
          </div>
        </div>

        <!-- Sign Notification Card -->
        <div id="sign-card" class="sign-card glass-card hidden">
          <img id="sign-card-img" class="sign-card-img" alt="Yo'l belgisi" />
          <div class="sign-card-body">
            <div id="sign-card-title" class="sign-card-title"></div>
            <div id="sign-card-rule" class="sign-card-rule"></div>
          </div>
        </div>

        <!-- Bottom HUD -->
        <div class="hud-bottom">
          <div class="minimap-wrap glass-card">
            <canvas id="minimap-canvas" width="150" height="150"></canvas>
            <div class="minimap-legend" id="minimap-legend">● Marra</div>
          </div>

          <div id="car-dash-cluster" class="dash-cluster glass-card">
            <div class="dash-systems">
              <button id="hud-btn-belt" class="sys-chip warn" title="Xavfsizlik kamari (B)">🔒 Kamar</button>
              <button id="hud-btn-lights" class="sys-chip" title="Faralar (L)">💡 Fara</button>
              <button id="hud-btn-wipers" class="sys-chip" title="Oyna tozalagich (V)">🧹 V</button>
              <button id="hud-btn-hazard" class="sys-chip" title="Avariyka (X)">⚠ X</button>
            </div>
            <div class="dash-mid-row">
              <div class="gear-shifter" id="hud-gear-bar" title="Uzatmalar (1:P, 2:R, 3:N, 4:D)">
                <button class="gear-btn" data-gear="P">P</button>
                <button class="gear-btn" data-gear="R">R</button>
                <button class="gear-btn" data-gear="N">N</button>
                <button class="gear-btn active" data-gear="D">D</button>
              </div>
              <div class="dash-signals">
                <button id="hud-sig-left" class="sig-arrow" title="Chap povorotnik (Q)">◀ Q</button>
                <button id="hud-sig-right" class="sig-arrow" title="O'ng povorotnik (E)">E ▶</button>
              </div>
            </div>
            <div class="dash-main">
              <div class="speed-limit-sign-wrap" title="Ruxsat etilgan maksimal tezlik">
                <img id="hud-speed-limit-img" class="speed-limit-sign-img" src="./signs/3.24_50.svg" alt="Tezlik cheklovi" />
              </div>
              <div class="speedo-readout">
                <span id="hud-speed-val" class="speedo-num">0</span>
                <span class="speedo-unit">km/soat</span>
              </div>
            </div>
          </div>

          <!-- Sleek Pedestrian Status Panel (shown automatically in Pedestrian Mode) -->
          <div id="ped-dash-cluster" class="dash-cluster ped-dash-cluster glass-card hidden">
            <div class="ped-dash-head">
              <span class="ped-mode-tag">🚶 PIYODA REJIMI</span>
              <span id="ped-pace-pill" class="ped-pace-pill">Turibdi</span>
            </div>
            <div class="ped-look-row">
              <button id="hud-ped-look-l" class="ped-check-btn" title="Chapga qarash (Q)">◀ Q Chapga</button>
              <button id="hud-ped-look-r" class="ped-check-btn" title="O‘ngga qarash (E)">O‘ngga E ▶</button>
            </div>
            <div class="ped-actions-row">
              <button id="hud-ped-vest" class="sys-chip" title="Nur qaytaruvchi jilet (V)">🦺 Jilet (V)</button>
              <button id="hud-ped-enter-car" class="btn btn-primary ped-enter-btn hidden">🚗 O‘tirish (F)</button>
            </div>
          </div>
        </div>

        <!-- Car Touch Controls -->
        <div id="touch-controls" class="touch-controls">
          <div class="touch-left-pad">
            <button class="touch-btn" data-touch="left">◀</button>
            <button class="touch-btn" data-touch="right">▶</button>
          </div>
          <div class="touch-mid-pad">
            <button class="touch-pill" id="touch-sig-l">◀ Q</button>
            <button class="touch-pill" id="touch-belt">🔒</button>
            <button class="touch-pill" id="touch-lights">💡</button>
            <button class="touch-pill" id="touch-wipers">🧹</button>
            <button class="touch-pill" id="touch-sig-r">E ▶</button>
          </div>
          <div class="touch-right-pad">
            <button class="touch-btn touch-brake" data-touch="brake">TORMOZ</button>
            <button class="touch-btn touch-gas" data-touch="gas">GAZ</button>
          </div>
        </div>

        <!-- Pedestrian Touch Controls (shown on touch devices during Pedestrian Mode) -->
        <div id="ped-touch-controls" class="touch-controls ped-touch-controls hidden">
          <div class="ped-dpad">
            <button class="touch-btn ped-d-up" data-ped-touch="forward">▲</button>
            <div class="ped-dpad-mid">
              <button class="touch-btn" data-ped-touch="left">◀</button>
              <button class="touch-btn" data-ped-touch="backward">▼</button>
              <button class="touch-btn" data-ped-touch="right">▶</button>
            </div>
          </div>
          <div class="touch-mid-pad">
            <button class="touch-pill" id="touch-ped-look-l">👁 Q</button>
            <button class="touch-pill" id="touch-ped-look-r">E 👁</button>
            <button class="touch-pill" id="touch-ped-vest">🦺 V</button>
            <button class="touch-pill" id="touch-ped-enter">🚗 F</button>
          </div>
          <div class="touch-right-pad">
            <button class="touch-btn touch-gas" data-ped-touch="run">YUGURISH</button>
          </div>
        </div>
      </div>

      <!-- YHQ QUIZ / OFFICIAL PRAVA THEORY EXAM MODAL -->
      <div id="screen-quiz" class="overlay screen-modal hidden">
        <div class="modal-panel modal-quiz glass-card">
          <div class="quiz-header">
            <div id="quiz-badge" class="title-badge quiz-badge">YHQ SAVOL NUQTASI</div>
            <div class="quiz-header-meta">
              <div id="quiz-timer-pill" class="quiz-meta-pill hidden">⏱ 25:00</div>
              <div id="quiz-mistakes-pill" class="quiz-meta-pill hidden">Xatolar: 0/2</div>
              <div id="quiz-reward-hint" class="quiz-reward-hint">+50 ball • +20 tanga</div>
              <button id="btn-quiz-exit" class="btn btn-ghost btn-quiz-exit hidden">Chiqish</button>
            </div>
          </div>
          <div id="quiz-fail-banner" class="quiz-fail-banner hidden"></div>
          <div id="quiz-sign-wrap" class="quiz-sign-wrap">
            <img id="quiz-sign-img" class="quiz-sign-img" alt="Yo'l belgisi" />
          </div>
          <h2 id="quiz-question" class="quiz-question">Bu belgi nimani anglatadi?</h2>
          <div id="quiz-options" class="quiz-options"></div>
          <div id="quiz-feedback" class="quiz-feedback hidden"></div>
          <button id="btn-quiz-continue" class="btn btn-primary quiz-continue hidden">Davom etish</button>
        </div>
      </div>

      <!-- PAUSE MODAL -->
      <div id="screen-pause" class="overlay screen-modal hidden">
        <div class="modal-panel modal-compact glass-card">
          <h2>O‘yin to‘xtatildi</h2>
          <div class="modal-stack">
            <button id="btn-resume" class="btn btn-primary">Davom etish</button>
            <button id="btn-pause-restart" class="btn btn-secondary">Qayta urinish</button>
            <button id="btn-pause-levels" class="btn btn-secondary">Bosqichlar (1–80)</button>
            <button id="btn-pause-settings" class="btn btn-secondary">⚙ Sozlamalar</button>
            <button id="btn-pause-menu" class="btn btn-ghost">Bosh menyu</button>
          </div>
        </div>
      </div>

      <!-- END-OF-LEVEL SUMMARY + XATO TAHLILI (MISTAKE TIMELINE) -->
      <div id="screen-summary" class="overlay screen-modal hidden">
        <div class="modal-panel modal-summary glass-card">
          <div id="summary-badge" class="title-badge">BOSQICH YAKUNLANDI</div>
          <h2 id="summary-title">A’lo natija!</h2>
          <div id="summary-stars" class="summary-stars">★★★</div>
          <div id="summary-score" class="summary-score">100 ball • +100 tanga</div>
          <div id="summary-telemetry" class="summary-telemetry"></div>
          <div class="summary-columns">
            <div class="summary-box">
              <h3>O‘zlashtirilgan qoidalar</h3>
              <ul id="summary-mastered"></ul>
            </div>
            <div class="summary-box">
              <h3>Xato Tahlili (O‘zbekiston YHQ)</h3>
              <ul id="summary-mistakes" class="mistake-timeline"></ul>
            </div>
          </div>
          <div class="summary-actions">
            <button id="btn-summary-retry" class="btn btn-secondary">↻ Qayta urinish</button>
            <button id="btn-summary-next" class="btn btn-primary">Keyingi bosqich</button>
            <button id="btn-summary-levels" class="btn btn-ghost">Bosqichlar</button>
          </div>
        </div>
      </div>

      <!-- ONE-TIME PLAYER ONBOARDING ("ISM VA FAMILIYA") MODAL -->
      <div id="screen-onboarding" class="overlay screen-modal onboarding-backdrop hidden">
        <form id="onboarding-form" class="modal-panel modal-onboarding glass-card" novalidate>
          <div class="title-badge">O‘ZBEKISTON YHQ SIMULYATORI</div>
          <h2 id="onb-title" class="onb-title">Xush kelibsiz! YHQ Master 3D</h2>
          <p class="onb-subtitle">
            Haydovchilik guvohnomangiz va natijalaringiz saqlanishi uchun ism va familiyangizni kiriting (faqat bir marta so‘raladi).
          </p>
          <div id="onb-error" class="onb-error hidden"></div>
          <div class="onb-fields">
            <label class="onb-label">
              <span>Ism</span>
              <input id="onb-first-name" class="onb-input" type="text" placeholder="Masalan: Asilbek" maxlength="28" autocomplete="given-name" required />
            </label>
            <label class="onb-label">
              <span>Familiya</span>
              <input id="onb-last-name" class="onb-input" type="text" placeholder="Masalan: Nuraliyev" maxlength="28" autocomplete="family-name" required />
            </label>
          </div>
          <div class="onb-actions">
            <button id="btn-onb-submit" type="submit" class="btn btn-primary btn-hero-cta">▶ O‘yinni Boshlash</button>
            <button id="btn-onb-cancel" type="button" class="btn btn-ghost hidden">Bekor qilish</button>
          </div>
        </form>
      </div>
    `;

    this.titleOverlay = this.root.querySelector('#screen-title')!;
    this.levelsOverlay = this.root.querySelector('#screen-levels')!;
    this.garageOverlay = this.root.querySelector('#screen-garage')!;
    this.encyclopediaOverlay = this.root.querySelector('#screen-encyclopedia')!;
    this.pravaOverlay = this.root.querySelector('#screen-prava')!;
    this.licenseOverlay = this.root.querySelector('#screen-license')!;
    this.achievementsOverlay = this.root.querySelector('#screen-achievements')!;
    this.settingsOverlay = this.root.querySelector('#screen-settings')!;
    this.hudOverlay = this.root.querySelector('#screen-hud')!;
    this.pauseOverlay = this.root.querySelector('#screen-pause')!;
    this.quizOverlay = this.root.querySelector('#screen-quiz')!;
    this.summaryOverlay = this.root.querySelector('#screen-summary')!;
    this.onboardingOverlay = this.root.querySelector('#screen-onboarding')!;
    this.onbFirstInput = this.root.querySelector('#onb-first-name')!;
    this.onbLastInput = this.root.querySelector('#onb-last-name')!;
    this.onbErrorEl = this.root.querySelector('#onb-error')!;
    this.onbCancelBtn = this.root.querySelector('#btn-onb-cancel')!;
    this.onbSubmitBtn = this.root.querySelector('#btn-onb-submit')!;
    this.titleGreetingEl = this.root.querySelector('#title-player-greeting')!;
    this.settingsNameLabelEl = this.root.querySelector('#settings-player-name-label')!;

    this.onbFirstInput.addEventListener('keydown', (e) => e.stopPropagation());
    this.onbLastInput.addEventListener('keydown', (e) => e.stopPropagation());
    this.root.querySelector('#onboarding-form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const first = this.onbFirstInput.value.trim();
      const last = this.onbLastInput.value.trim();
      if (first.length < 2 || last.length < 2) {
        this.onbErrorEl.textContent = 'Iltimos, ism va familiyangizni to‘liq kiriting (kamida 2 ta harf).';
        this.onbErrorEl.classList.remove('hidden');
        return;
      }
      this.onbErrorEl.classList.add('hidden');
      this.cb.onSavePlayerName(first, last);
    });
    this.onbCancelBtn.addEventListener('click', () => this.closeOnboardingModal());
    this.root.querySelector('#btn-settings-edit-name')!.addEventListener('click', () => {
      const current = this.settingsNameLabelEl.textContent || '';
      const parts = current.split(' ');
      this.openOnboardingModal(
        parts.length >= 2 ? { firstName: parts[0], lastName: parts.slice(1).join(' ') } : null,
        true
      );
    });

    this.pravaTabsEl = this.root.querySelector('#prava-tabs')!;
    this.pravaBodyEl = this.root.querySelector('#prava-body')!;
    this.autodromeHudPanelEl = this.root.querySelector('#autodrome-hud-panel')!;
    this.autodromePillsEl = this.root.querySelector('#autodrome-hud-pills')!;
    this.autodromeTitleEl = this.root.querySelector('#autodrome-hud-title')!;
    this.autodromeHintEl = this.root.querySelector('#autodrome-hud-hint')!;
    this.autodromeFillEl = this.root.querySelector('#autodrome-hud-fill')!;
    this.autodromeStatsEl = this.root.querySelector('#autodrome-hud-stats')!;
    this.quizTimerPillEl = this.root.querySelector('#quiz-timer-pill')!;
    this.quizMistakesPillEl = this.root.querySelector('#quiz-mistakes-pill')!;
    this.quizFailBannerEl = this.root.querySelector('#quiz-fail-banner')!;

    this.titleCoinsEl = this.root.querySelector('#title-coins')!;
    this.titleStarsEl = this.root.querySelector('#title-stars')!;
    this.titleXpEl = this.root.querySelector('#title-xp')!;
    this.titleQuestsEl = this.root.querySelector('#title-quests-list')!;
    this.garageCoinsEl = this.root.querySelector('#garage-coins')!;
    this.garageCarNameEl = this.root.querySelector('#garage-car-name')!;
    this.garageTabsEl = this.root.querySelector('#garage-tabs')!;
    this.garagePanelBodyEl = this.root.querySelector('#garage-panel-body')!;

    this.encTabsEl = this.root.querySelector('#enc-tabs')!;
    this.encSearchInput = this.root.querySelector('#enc-search-input')!;
    this.encGridEl = this.root.querySelector('#enc-grid')!;
    this.encSearchInput.addEventListener('keydown', (e) => e.stopPropagation());
    this.encSearchInput.addEventListener('input', () => {
      this.encSearchQuery = this.encSearchInput.value.trim().toLowerCase();
      this.renderEncyclopedia();
    });
    this.encDetailImg = this.root.querySelector('#enc-detail-img')!;
    this.encDetailCat = this.root.querySelector('#enc-detail-cat')!;
    this.encDetailTitle = this.root.querySelector('#enc-detail-title')!;
    this.encDetailRule = this.root.querySelector('#enc-detail-rule')!;

    this.levelModeTabsEl = this.root.querySelector('#level-mode-tabs')!;
    this.chapterTabsEl = this.root.querySelector('#chapter-tabs')!;
    this.chapterSubtitleEl = this.root.querySelector('#chapter-subtitle')!;
    this.settingsMuteBtn = this.root.querySelector('#btn-settings-mute')!;
    this.settingsMirrorBtn = this.root.querySelector('#btn-settings-mirror')!;
    this.settingsTransBtn = this.root.querySelector('#btn-settings-trans')!;
    this.settingsQualityBtn = this.root.querySelector('#btn-settings-quality')!;
    this.settingsFpsBtn = this.root.querySelector('#btn-settings-fps')!;
    this.settingsTouchBtn = this.root.querySelector('#btn-settings-touch')!;
    this.settingsVolSlider = this.root.querySelector('#settings-vol-slider')!;
    this.settingsVolLabel = this.root.querySelector('#settings-vol-label')!;
    this.touchControlsEl = this.root.querySelector('#touch-controls')!;
    this.pedTouchControlsEl = this.root.querySelector('#ped-touch-controls')!;
    this.carDashClusterEl = this.root.querySelector('#car-dash-cluster')!;
    this.pedDashClusterEl = this.root.querySelector('#ped-dash-cluster')!;
    this.pedPaceEl = this.root.querySelector('#ped-pace-pill')!;
    this.pedLookLeftBtn = this.root.querySelector('#hud-ped-look-l')!;
    this.pedLookRightBtn = this.root.querySelector('#hud-ped-look-r')!;
    this.pedVestBtn = this.root.querySelector('#hud-ped-vest')!;
    this.pedEnterCarBtn = this.root.querySelector('#hud-ped-enter-car')!;
    this.enterCarBannerEl = this.root.querySelector('#enter-car-banner')!;
    this.fpsPillEl = this.root.querySelector('#hud-fps-pill')!;

    this.hudLevelTitle = this.root.querySelector('#hud-level-title')!;
    this.hudObjective = this.root.querySelector('#hud-objective')!;
    this.hudScore = this.root.querySelector('#hud-score')!;
    this.hudSmoothEl = this.root.querySelector('#hud-smooth')!;
    this.hudHearts = this.root.querySelector('#hud-hearts')!;
    this.hudCoins = this.root.querySelector('#hud-coins')!;
    this.hudCheckpoints = this.root.querySelector('#hud-checkpoints')!;
    this.hudStreak = this.root.querySelector('#hud-streak')!;
    this.hudTimerPill = this.root.querySelector('#hud-timer')!;
    this.hudFuelPill = this.root.querySelector('#hud-fuel')!;
    this.hudSpeedVal = this.root.querySelector('#hud-speed-val')!;
    this.hudSpeedLimitImg = this.root.querySelector('#hud-speed-limit-img')!;
    this.hudGearBar = this.root.querySelector('#hud-gear-bar')!;
    this.gearBtns = Array.from(this.hudGearBar.querySelectorAll<HTMLButtonElement>('[data-gear]'));
    this.hudSigLeft = this.root.querySelector('#hud-sig-left')!;
    this.hudSigRight = this.root.querySelector('#hud-sig-right')!;
    this.hudMuteBtn = this.root.querySelector('#btn-hud-mute')!;
    this.hudCamBtn = this.root.querySelector('#btn-hud-cam')!;
    this.hudMirrorBtn = this.root.querySelector('#btn-hud-mirror')!;
    this.hudLightsBtn = this.root.querySelector('#hud-btn-lights')!;
    this.hudWipersBtn = this.root.querySelector('#hud-btn-wipers')!;
    this.hudHazardBtn = this.root.querySelector('#hud-btn-hazard')!;
    this.hudBeltBtn = this.root.querySelector('#hud-btn-belt')!;
    this.mirrorFrameEl = this.root.querySelector('#mirror-frame')!;
    this.cockpitRainEl = this.root.querySelector('#cockpit-rain-overlay')!;
    this.officerBannerEl = this.root.querySelector('#officer-banner')!;
    this.emergencyBannerEl = this.root.querySelector('#emergency-banner')!;

    this.signCard = this.root.querySelector('#sign-card')!;
    this.signCardImg = this.root.querySelector('#sign-card-img')!;
    this.signCardTitle = this.root.querySelector('#sign-card-title')!;
    this.signCardRule = this.root.querySelector('#sign-card-rule')!;
    this.toastBanner = this.root.querySelector('#toast-banner')!;
    this.stopProgressBar = this.root.querySelector('#stop-progress')!;
    this.stopProgressFill = this.root.querySelector('#stop-progress-fill')!;
    this.stopProgressLabel = this.root.querySelector('#stop-progress-label')!;
    this.minimapCanvas = this.root.querySelector('#minimap-canvas')!;
    this.minimapCtx = this.minimapCanvas.getContext('2d')!;
    this.levelsGrid = this.root.querySelector('#levels-grid')!;

    this.quizBadgeEl = this.root.querySelector('#quiz-badge')!;
    this.quizRewardHintEl = this.root.querySelector('#quiz-reward-hint')!;
    this.quizSignWrap = this.root.querySelector('#quiz-sign-wrap')!;
    this.quizSignImg = this.root.querySelector('#quiz-sign-img')!;
    this.quizQuestionEl = this.root.querySelector('#quiz-question')!;
    this.quizOptionsEl = this.root.querySelector('#quiz-options')!;
    this.quizFeedbackEl = this.root.querySelector('#quiz-feedback')!;
    this.quizContinueBtn = this.root.querySelector('#btn-quiz-continue')!;

    if (window.matchMedia?.('(pointer: coarse)').matches) {
      const hint = this.root.querySelector('#title-controls-hint');
      if (hint) {
        hint.innerHTML = '<span>◀/▶: Rul</span><span>GAZ/TORMOZ</span><span>P-R-N-D • 🔒 Kamar • 💡 Fara</span>';
      }
    }

    // Wire buttons
    this.root.querySelector('#btn-start')!.addEventListener('click', () => this.cb.onStartPlay());
    this.root.querySelector('#btn-prava')!.addEventListener('click', () => this.cb.onOpenPrava());
    this.root.querySelector('#btn-prava-back')!.addEventListener('click', () => this.cb.onBackToTitle());
    this.root.querySelector('#btn-quiz-exit')!.addEventListener('click', () => this.cb.onExitQuiz());
    this.root.querySelector('#btn-freeroam')!.addEventListener('click', () => this.cb.onStartFreeRoam());
    this.root.querySelector('#btn-levels')!.addEventListener('click', () => this.cb.onOpenLevels());
    this.root.querySelector('#btn-encyclopedia')!.addEventListener('click', () => this.cb.onOpenEncyclopedia());
    this.root.querySelector('#btn-garage')!.addEventListener('click', () => this.cb.onOpenGarage());
    this.root.querySelector('#btn-achievements')!.addEventListener('click', () => this.cb.onOpenAchievements());
    this.root.querySelector('#btn-license')!.addEventListener('click', () => this.cb.onOpenLicense());
    this.root.querySelector('#btn-settings')!.addEventListener('click', () => this.cb.onOpenSettings());

    this.root.querySelector('#btn-levels-back')!.addEventListener('click', () => this.cb.onBackToTitle());
    this.root.querySelector('#btn-enc-back')!.addEventListener('click', () => this.cb.onBackToTitle());
    this.root.querySelector('#btn-ach-back')!.addEventListener('click', () => this.cb.onBackToTitle());
    this.root.querySelector('#btn-license-back')!.addEventListener('click', () => this.cb.onBackToTitle());
    this.root.querySelector('#btn-settings-back')!.addEventListener('click', () => this.cb.onBackToTitle());
    this.settingsMirrorBtn.addEventListener('click', () => this.cb.onToggleRearview());
    this.settingsMuteBtn.addEventListener('click', () => this.cb.onToggleMute());
    this.settingsTransBtn.addEventListener('click', () => this.cb.onToggleTransmission());
    this.settingsQualityBtn.addEventListener('click', () => this.cb.onCycleGraphicsQuality());
    this.settingsFpsBtn.addEventListener('click', () => this.cb.onToggleShowFps());
    this.settingsTouchBtn.addEventListener('click', () => this.cb.onToggleForceTouch());
    this.settingsVolSlider.addEventListener('input', () => {
      const val = Number(this.settingsVolSlider.value) / 100;
      this.settingsVolLabel.textContent = `${Math.round(val * 100)}%`;
      this.cb.onChangeMasterVolume(val);
    });
    this.root.querySelector('#btn-garage-back')!.addEventListener('click', () => this.cb.onBackToTitle());

    this.root.querySelector('#btn-hud-pause')!.addEventListener('click', () => this.cb.onTogglePause());
    this.root.querySelector('#btn-hud-mute')!.addEventListener('click', () => this.cb.onToggleMute());
    this.root.querySelector('#btn-hud-cam')!.addEventListener('click', () => this.cb.onCycleCamera());
    this.hudMirrorBtn.addEventListener('click', () => this.cb.onToggleRearview());
    this.hudLightsBtn.addEventListener('click', () => this.cb.onToggleHeadlights());
    this.hudWipersBtn.addEventListener('click', () => this.cb.onToggleWipers());
    this.hudHazardBtn.addEventListener('click', () => this.cb.onToggleHazard());
    this.hudBeltBtn.addEventListener('click', () => this.cb.onToggleSeatbelt());
    this.pedLookLeftBtn.addEventListener('click', () => this.cb.onPedLook('left'));
    this.pedLookRightBtn.addEventListener('click', () => this.cb.onPedLook('right'));
    this.pedVestBtn.addEventListener('click', () => this.cb.onToggleVest());
    this.pedEnterCarBtn.addEventListener('click', () => this.cb.onEnterCar());
    this.root.querySelector('#touch-ped-look-l')!.addEventListener('click', () => this.cb.onPedLook('left'));
    this.root.querySelector('#touch-ped-look-r')!.addEventListener('click', () => this.cb.onPedLook('right'));
    this.root.querySelector('#touch-ped-vest')!.addEventListener('click', () => this.cb.onToggleVest());
    this.root.querySelector('#touch-ped-enter')!.addEventListener('click', () => this.cb.onEnterCar());

    const bindPedTouch = (el: Element, key: 'forward' | 'backward' | 'left' | 'right' | 'run') => {
      const onDown = (e: Event) => {
        e.preventDefault();
        el.classList.add('active');
        this.cb.onPedTouchInput(key, true);
      };
      const onUp = (e: Event) => {
        e.preventDefault();
        el.classList.remove('active');
        this.cb.onPedTouchInput(key, false);
      };
      el.addEventListener('pointerdown', onDown);
      el.addEventListener('pointerup', onUp);
      el.addEventListener('pointercancel', onUp);
      el.addEventListener('pointerleave', onUp);
    };
    this.root.querySelectorAll('[data-ped-touch]').forEach((el) => {
      const k = (el as HTMLElement).dataset.pedTouch as 'forward' | 'backward' | 'left' | 'right' | 'run';
      if (k) bindPedTouch(el, k);
    });
    this.hudSigLeft.addEventListener('click', () => this.cb.onToggleSignal('left'));
    this.hudSigRight.addEventListener('click', () => this.cb.onToggleSignal('right'));
    this.root.querySelector('#touch-sig-l')!.addEventListener('click', () => this.cb.onToggleSignal('left'));
    this.root.querySelector('#touch-sig-r')!.addEventListener('click', () => this.cb.onToggleSignal('right'));
    this.root.querySelector('#touch-belt')!.addEventListener('click', () => this.cb.onToggleSeatbelt());
    this.root.querySelector('#touch-lights')!.addEventListener('click', () => this.cb.onToggleHeadlights());
    this.root.querySelector('#touch-wipers')!.addEventListener('click', () => this.cb.onToggleWipers());

    // Gear shifter buttons
    const gearBtns = this.hudGearBar.querySelectorAll<HTMLButtonElement>('[data-gear]');
    gearBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = btn.dataset.gear as GearState;
        this.cb.onSelectGear(g);
      });
    });

    this.root.querySelector('#btn-resume')!.addEventListener('click', () => this.cb.onTogglePause());
    this.root.querySelector('#btn-pause-restart')!.addEventListener('click', () => this.cb.onRestartLevel());
    this.root.querySelector('#btn-pause-levels')!.addEventListener('click', () => this.cb.onOpenLevels());
    this.root.querySelector('#btn-pause-settings')!.addEventListener('click', () => this.cb.onOpenSettings());
    this.root.querySelector('#btn-pause-menu')!.addEventListener('click', () => this.cb.onBackToTitle());

    this.root.querySelector('#btn-summary-retry')!.addEventListener('click', () => this.cb.onRestartLevel());
    this.root.querySelector('#btn-summary-next')!.addEventListener('click', () => this.cb.onNextLevel());
    this.root.querySelector('#btn-summary-levels')!.addEventListener('click', () => this.cb.onOpenLevels());
    this.quizContinueBtn.addEventListener('click', () => this.cb.onQuizContinue());

    // Weather pills
    const weatherBtns = this.root.querySelectorAll<HTMLElement>('[data-weather]');
    weatherBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = btn.dataset.weather as WeatherMode;
        this.cb.onSelectWeather(w);
      });
    });

    // Touch hold buttons
    const touchBtns = this.root.querySelectorAll<HTMLElement>('[data-touch]');
    touchBtns.forEach((btn) => {
      const key = btn.dataset.touch as 'gas' | 'brake' | 'left' | 'right' | 'handbrake' | 'horn';
      const down = (e: Event) => {
        e.preventDefault();
        btn.classList.add('active');
        this.cb.onTouchInput(key, true);
      };
      const up = (e: Event) => {
        e.preventDefault();
        btn.classList.remove('active');
        this.cb.onTouchInput(key, false);
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('pointerleave', up);
    });
  }

  private getTotalStars(save: SaveData): number {
    return Object.values(save.starsByLevel).reduce((acc, s) => acc + s, 0);
  }

  public openOnboardingModal(
    existing?: { firstName: string; lastName: string } | null,
    allowCancel = false
  ): void {
    this.onbFirstInput.value = existing?.firstName ?? '';
    this.onbLastInput.value = existing?.lastName ?? '';
    this.onbErrorEl.classList.add('hidden');
    this.onbCancelBtn.classList.toggle('hidden', !allowCancel);
    this.onbSubmitBtn.textContent = allowCancel ? '✓ Saqlash' : '▶ O‘yinni Boshlash';
    this.onboardingOverlay.classList.remove('hidden');
    window.setTimeout(() => this.onbFirstInput.focus(), 50);
  }

  public closeOnboardingModal(): void {
    this.onboardingOverlay.classList.add('hidden');
  }

  public setPlayerGreeting(fullName: string | null): void {
    if (fullName && fullName.trim().length > 0) {
      this.titleGreetingEl.textContent = `👋 Salom, ${fullName}!`;
      this.titleGreetingEl.classList.remove('hidden');
      this.settingsNameLabelEl.textContent = fullName;
    } else {
      this.titleGreetingEl.classList.add('hidden');
      this.settingsNameLabelEl.textContent = 'Kiritilmagan';
    }
  }

  public setScreen(screen: ScreenState, save: SaveData): void {
    this.titleOverlay.classList.toggle('hidden', screen !== 'title');
    this.levelsOverlay.classList.toggle('hidden', screen !== 'levels');
    this.garageOverlay.classList.toggle('hidden', screen !== 'garage');
    this.encyclopediaOverlay.classList.toggle('hidden', screen !== 'encyclopedia');
    this.pravaOverlay.classList.toggle('hidden', screen !== 'prava');
    this.licenseOverlay.classList.toggle('hidden', screen !== 'license');
    this.achievementsOverlay.classList.toggle('hidden', screen !== 'achievements');
    this.settingsOverlay.classList.toggle('hidden', screen !== 'settings');
    this.hudOverlay.classList.toggle(
      'hidden',
      screen !== 'playing' && screen !== 'paused'
    );
    this.pauseOverlay.classList.toggle('hidden', screen !== 'paused');
    this.quizOverlay.classList.toggle('hidden', screen !== 'quiz');
    this.summaryOverlay.classList.toggle('hidden', screen !== 'summary');

    this.titleCoinsEl.textContent = `🪙 ${save.coins}`;
    this.titleStarsEl.textContent = `★ ${this.getTotalStars(save)}/${LEVELS.length * 3}`;
    this.titleXpEl.textContent = `⚡ ${save.xp} XP`;
    this.updateWeatherPills(save.weather);
    this.renderDailyQuests(save);

    if (screen === 'levels') this.renderLevels(save);
    if (screen === 'garage') this.renderGarage(save);
    if (screen === 'encyclopedia') this.renderEncyclopedia();
    if (screen === 'prava') this.renderPravaHub(save);
    if (screen === 'license') this.renderLicense(save);
    if (screen === 'achievements') this.renderAchievements(save);
    if (screen === 'settings') this.renderSettings(save);
  }

  public renderPravaHub(save: SaveData): void {
    this.pravaTabsEl.innerHTML = '';
    const tabs: Array<{ id: 'theory' | 'autodrome'; label: string }> = [
      {
        id: 'theory',
        label: `📝 Nazariy Imtihon (164 savol) ${save.theoryExamPassed ? '✓' : ''}`,
      },
      {
        id: 'autodrome',
        label: `🚗 3D Amaliy Imtihon — AVTODROM ${save.autodromePassed ? '✓' : ''}`,
      },
    ];
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.className = `chapter-tab prava-main-tab ${this.pravaTab === t.id ? 'active' : ''}`;
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        this.pravaTab = t.id;
        this.renderPravaHub(save);
      });
      this.pravaTabsEl.appendChild(btn);
    }

    this.pravaBodyEl.innerHTML = '';

    if (this.pravaTab === 'theory') {
      const wrongCount = save.wrongQuizIds.length;
      const ticketBtns = Array.from({ length: 10 }, (_, i) => {
        const num = i + 1;
        const passed = save.passedTickets.includes(num);
        return `<button class="prava-ticket-btn ${passed ? 'passed' : ''}" data-ticket="${num}">
          <span class="ticket-num">Bilet ${num}</span>
          <span class="ticket-sub">${passed ? '✓ Topshirildi' : '20 savol'}</span>
        </button>`;
      }).join('');

      const topicBtns = PRAVA_TOPICS.map(
        (tp) => `<button class="prava-topic-btn" data-topic="${tp.id}">
          <span class="topic-ico">${tp.icon}</span>
          <span class="topic-name">${tp.nameUz}</span>
        </button>`
      ).join('');

      this.pravaBodyEl.innerHTML = `
        <div class="prava-hero-row">
          <div class="prava-official-card">
            <div class="prava-card-badge">${save.theoryExamPassed ? '✓ RASMIY IMTIHON TOPSHIRILGAN' : 'RASMIY YHXX STANDARTI'}</div>
            <h3>Rasmiy Nazariy Imtihon (20 savol)</h3>
            <p>Vaqt chegarasi: <strong>25 daqiqa</strong> • O‘tish sharti: kamida <strong>18/20</strong> to‘g‘ri javob (maksimal 2 ta xato). 3-xatoda imtihon to‘xtatiladi.</p>
            <button id="btn-prava-official" class="btn btn-primary">▶ Rasmiy Imtihonni Boshlash</button>
          </div>
          <div class="prava-mistakes-card">
            <div class="prava-card-badge ${wrongCount === 0 ? 'badge-ok' : 'badge-warn'}">XATOLAR USTIDA ISHLASH</div>
            <h3>${wrongCount > 0 ? `${wrongCount} ta xato savol saqlangan` : 'Hozircha xato savollar yo‘q!'}</h3>
            <p>Testlarda adashgan barcha savollaringiz avtomatik saqlanadi. To‘g‘ri yechilgach ro‘yxatdan o‘chiriladi.</p>
            <button id="btn-prava-mistakes" class="btn btn-secondary" ${wrongCount === 0 ? 'disabled' : ''}>
              ${wrongCount > 0 ? `🔁 Xatolarni Qayta Yechish (${wrongCount})` : '✓ Hammasi o‘zlashtirilgan'}
            </button>
          </div>
        </div>

        <div class="prava-section-title">📚 Biletlar bo‘yicha mashq (Bilet 1 – 10)</div>
        <div class="prava-tickets-grid">${ticketBtns}</div>

        <div class="prava-section-title">🎯 Mavzular bo‘yicha test</div>
        <div class="prava-topics-grid">${topicBtns}</div>
      `;

      this.pravaBodyEl.querySelector('#btn-prava-official')?.addEventListener('click', () => {
        this.cb.onStartPravaOfficial();
      });
      this.pravaBodyEl.querySelector('#btn-prava-mistakes')?.addEventListener('click', () => {
        if (save.wrongQuizIds.length > 0) this.cb.onStartPravaMistakes();
      });
      this.pravaBodyEl.querySelectorAll<HTMLElement>('[data-ticket]').forEach((el) => {
        el.addEventListener('click', () => {
          this.cb.onStartPravaTicket(Number(el.dataset.ticket));
        });
      });
      this.pravaBodyEl.querySelectorAll<HTMLElement>('[data-topic]').forEach((el) => {
        el.addEventListener('click', () => {
          this.cb.onStartPravaTopic(el.dataset.topic as QuizTopic);
        });
      });
      return;
    }

    // Tab 2: 3D Practical Autodrome
    const exCards = AUTODROME_EXERCISES.map((ex) => {
      const done = save.autodromeCompletedExercises.includes(ex.id);
      return `
        <div class="autodrome-ex-card ${done ? 'done' : ''}">
          <div class="autodrome-ex-head">
            <span class="autodrome-ex-num">${ex.number}-MASHQ</span>
            <span class="autodrome-ex-status">${done ? '✓ Topshirilgan' : 'O‘quv mashqi'}</span>
          </div>
          <h4>${ex.titleUz}</h4>
          <p>${ex.instructionUz}</p>
          <button class="btn btn-secondary autodrome-start-one" data-ex="${ex.id}">▶ Alohida Mashq Qilish</button>
        </div>
      `;
    }).join('');

    this.pravaBodyEl.innerHTML = `
      <div class="prava-official-card autodrome-hero-card">
        <div class="prava-card-badge">${save.autodromePassed ? '✓ AMALIY IMTIHON TOPSHIRILDI' : '3D AVTODROM POLIGONI'}</div>
        <h3>To‘liq 3D Amaliy Imtihon (5 ta rasmiy mashq)</h3>
        <p>Estakada (30 sm ortga siljimaslik), Parallel Parkovka, 90° Garajga orqa bilan kirish, Ilon Izi (Zmeyka) va Tor joyda qayrilib olish. Konuslarga tegmasdan barcha 5 mashqni yakunlang va <strong>O‘zbekiston PRAVA</strong> nishonini qo‘lga kiriting!</p>
        <button id="btn-autodrome-full" class="btn btn-primary">🚗 To‘liq 3D Avtodrom Imtihonini Boshlash (5/5)</button>
      </div>
      <div class="prava-section-title">Alohida Avtodrom Mashqlari</div>
      <div class="autodrome-ex-grid">${exCards}</div>
    `;

    this.pravaBodyEl.querySelector('#btn-autodrome-full')?.addEventListener('click', () => {
      this.cb.onStartAutodrome('all');
    });
    this.pravaBodyEl.querySelectorAll<HTMLElement>('[data-ex]').forEach((el) => {
      el.addEventListener('click', () => {
        this.cb.onStartAutodrome(el.dataset.ex as AutodromeExerciseId);
      });
    });
  }

  public updateAutodromeHud(snap: AutodromeHudSnapshot | null): void {
    this.autodromeHudPanelEl.classList.toggle('hidden', !snap);
    if (!snap) return;
    this.autodromeTitleEl.textContent = snap.isFullExam
      ? `🚗 AVTODROM IMTIHONI • ${snap.activeExercise.number}/5: ${snap.activeExercise.titleUz}`
      : `🚗 AVTODROM MASHQI: ${snap.activeExercise.titleUz}`;
    this.autodromeStatsEl.textContent = `Ball: ${snap.score} • Urilgan konuslar: ${snap.conesHit}`;
    this.autodromeHintEl.textContent = snap.stepHintUz;
    this.autodromeFillEl.style.width = `${Math.max(4, Math.min(100, snap.progressPct))}%`;
    this.autodromePillsEl.innerHTML = AUTODROME_EXERCISES.map((ex) => {
      const done = snap.completedIds.includes(ex.id);
      const active = snap.activeExercise.id === ex.id;
      return `<span class="auto-pill ${done ? 'done' : active ? 'active' : ''}">${done ? '✓' : active ? '●' : ex.number} ${ex.shortUz}</span>`;
    }).join('');
  }

  public renderDailyQuests(save: SaveData): void {
    this.titleQuestsEl.innerHTML = DAILY_QUESTS.map((q) => {
      const prog = Math.min(q.target, save.questProgress[q.id] ?? 0);
      const done = save.questClaimed[q.id] || prog >= q.target;
      const pct = Math.round((prog / q.target) * 100);
      return `
        <div class="quest-item ${done ? 'quest-done' : ''}">
          <div class="quest-row-top">
            <span class="quest-title">${q.icon} ${q.titleUz}</span>
            <span class="quest-reward">${done ? '✓ Bajarildi' : `+${q.rewardCoins}🪙 +${q.rewardXp}XP`}</span>
          </div>
          <div class="quest-bar-row">
            <div class="quest-bar-track"><div class="quest-bar-fill" style="width:${pct}%"></div></div>
            <span class="quest-count">${prog}/${q.target}</span>
          </div>
        </div>
      `;
    }).join('');
  }

  public renderAchievements(save: SaveData): void {
    const grid = this.root.querySelector('#achievements-grid')!;
    grid.innerHTML = ACHIEVEMENTS.map((a) => {
      const unlocked = save.unlockedAchievements.includes(a.id);
      return `
        <div class="ach-card ${unlocked ? 'ach-unlocked' : 'ach-locked'}">
          <div class="ach-icon">${a.icon}</div>
          <div class="ach-body">
            <div class="ach-title">${a.titleUz}</div>
            <div class="ach-desc">${a.descUz}</div>
          </div>
          <div class="ach-badge">${unlocked ? '✓ OCHILGAN' : `🪙 +${a.rewardCoins}`}</div>
        </div>
      `;
    }).join('');
  }

  public updateWeatherPills(weather: WeatherMode): void {
    const btns = this.root.querySelectorAll<HTMLElement>('[data-weather]');
    btns.forEach((b) => {
      b.classList.toggle('active', b.dataset.weather === weather);
    });
  }

  public renderSettings(save: SaveData): void {
    const qLabels: Record<GraphicsQuality, string> = {
      auto: '🤖 Avto (60 FPS)',
      low: '⚡ Past (Maks. FPS)',
      medium: '✨ O‘rta (Tavsiya)',
      high: '💎 Yuqori',
    };
    this.settingsQualityBtn.textContent = qLabels[save.graphicsQuality] ?? qLabels.auto;
    this.settingsQualityBtn.classList.toggle('active', save.graphicsQuality !== 'low');

    this.settingsFpsBtn.textContent = save.showFps ? '✓ Yoniq' : 'O‘chiq';
    this.settingsFpsBtn.classList.toggle('active', save.showFps);
    this.fpsPillEl.classList.toggle('hidden', !save.showFps);

    this.settingsTouchBtn.textContent = save.forceTouchControls ? '📱 Har doim' : 'Avto';
    this.settingsTouchBtn.classList.toggle('active', save.forceTouchControls);
    this.touchControlsEl.classList.toggle('force-show', save.forceTouchControls);
    this.pedTouchControlsEl.classList.toggle('force-show', save.forceTouchControls);

    this.settingsTransBtn.textContent =
      save.transmissionMode === 'realistic' ? '⚙ Realistik (P-R-N-D)' : '✨ Avtomat (Oson)';
    this.settingsTransBtn.classList.toggle('active', save.transmissionMode === 'realistic');
    this.settingsMirrorBtn.textContent = save.rearviewMirror ? '✓ Yoniq' : 'O‘chiq';
    this.settingsMirrorBtn.classList.toggle('active', save.rearviewMirror);
    this.settingsMuteBtn.textContent = save.muted ? '🔇 O‘chiq' : '🔊 Yoniq';
    this.settingsMuteBtn.classList.toggle('active', !save.muted);
    const pct = Math.round((save.masterVolume ?? 0.8) * 100);
    this.settingsVolSlider.value = String(pct);
    this.settingsVolLabel.textContent = `${pct}%`;
  }

  public updateFpsBadge(fps: number, drawCalls: number, show: boolean): void {
    this.fpsPillEl.classList.toggle('hidden', !show);
    if (!show) return;
    this.fpsPillEl.textContent = `${Math.round(fps)} FPS • ${drawCalls} DC`;
    this.fpsPillEl.classList.toggle('fps-low', fps < 45);
  }

  public renderLicense(save: SaveData): void {
    const body = this.root.querySelector('#license-card-body')!;
    const totalStars = this.getTotalStars(save);
    const hasPrava =
      (save.theoryExamPassed && save.autodromePassed) ||
      (save.starsByLevel[LEVELS.length] ?? 0) > 0 ||
      totalStars >= 200;
    const rankUz = hasPrava
      ? 'YHQ Ustasi (PRAVA Egasi)'
      : totalStars >= 130
        ? 'Professional haydovchi'
        : totalStars >= 75
          ? 'Tajribali haydovchi'
          : totalStars >= 30
            ? 'Shahar haydovchisi'
            : 'Yangi haydovchi';

    const quizAcc =
      save.totalQuizzesAnswered > 0
        ? Math.round((save.totalQuizzesCorrect / save.totalQuizzesAnswered) * 100)
        : 100;
    const runAcc =
      save.totalRunsCompleted > 0
        ? Math.round((save.totalCleanRuns / save.totalRunsCompleted) * 100)
        : 100;
    const overallAcc = Math.round((quizAcc + runAcc) / 2);

    const chapterBadges = CHAPTERS.map((ch) => {
      const chTotal = ch.endLevel - ch.startLevel + 1;
      let cleared = 0;
      for (let i = ch.startLevel; i <= ch.endLevel; i++) {
        if ((save.starsByLevel[i] ?? 0) > 0) cleared++;
      }
      const done = cleared === chTotal;
      return `<span class="lic-ch-badge ${done ? 'done' : ''}">${ch.id}-Bob: ${cleared}/${chTotal}</span>`;
    }).join('');

    body.innerHTML = `
      <div class="prava-card ${hasPrava ? 'prava-gold' : ''}">
        <div class="prava-header">
          <div class="prava-flag-stripe"></div>
          <div>
            <div class="prava-country">O‘ZBEKISTON RESPUBLIKASI • UZ</div>
            <div class="prava-title">HAYDOVCHILIK GUVOHNOMASI</div>
          </div>
          <div class="prava-cat-badge">${hasPrava ? 'B • C • PRAVA' : 'O‘QUVCHI'}</div>
        </div>
        <div class="prava-body">
          <div class="prava-avatar">🚘</div>
          <div class="prava-fields">
            <div class="prava-row"><span>Haydovchi:</span><strong>${save.driverTitleUz}</strong></div>
            <div class="prava-row"><span>Davlat raqami:</span><strong>${save.licensePlate}</strong></div>
            <div class="prava-row"><span>Daraja:</span><strong class="prava-rank">${rankUz}</strong></div>
            <div class="prava-row"><span>Nazariy / Avtodrom:</span><strong>${save.theoryExamPassed ? '✓ Nazariy' : '○ Nazariy'} • ${save.autodromePassed ? '✓ Avtodrom' : '○ Avtodrom'}</strong></div>
            <div class="prava-row"><span>Jami yulduz / XP:</span><strong>★ ${totalStars}/${LEVELS.length * 3} • ⚡ ${save.xp} XP</strong></div>
            <div class="prava-row"><span>Aniqlik / Biletlar:</span><strong>${overallAcc}% • ${save.passedTickets.length}/10 bilet</strong></div>
          </div>
        </div>
        <div class="prava-chapters">${chapterBadges}</div>
      </div>
    `;
  }

  public renderLevels(save: SaveData): void {
    const pedCount = LEVELS.filter((l) => l.levelMode === 'pedestrian').length;
    const hybCount = LEVELS.filter((l) => l.levelMode === 'hybrid').length;
    const drvCount = LEVELS.filter((l) => (l.levelMode ?? 'driver') === 'driver').length;

    const modeFilters: Array<{ id: 'all' | LevelMode; label: string }> = [
      { id: 'all', label: `Barchasi (${LEVELS.length})` },
      { id: 'pedestrian', label: `🚶 Piyoda (${pedCount})` },
      { id: 'hybrid', label: `🔄 Aralash (${hybCount})` },
      { id: 'driver', label: `🚗 Haydovchi (${drvCount})` },
    ];
    this.levelModeTabsEl.innerHTML = '';
    for (const mf of modeFilters) {
      const btn = document.createElement('button');
      btn.className = `mode-pill-btn ${this.selectedModeFilter === mf.id ? 'active' : ''}`;
      btn.textContent = mf.label;
      btn.addEventListener('click', () => {
        this.selectedModeFilter = mf.id;
        this.renderLevels(save);
      });
      this.levelModeTabsEl.appendChild(btn);
    }

    this.chapterTabsEl.classList.toggle('hidden', this.selectedModeFilter !== 'all');
    this.chapterTabsEl.innerHTML = '';
    for (const ch of CHAPTERS) {
      const btn = document.createElement('button');
      btn.className = `chapter-tab ${ch.id === this.selectedChapterTab ? 'active' : ''}`;
      btn.textContent =
        ch.id === 1
          ? `1-Bob: Piyoda (${ch.startLevel}–${ch.endLevel})`
          : `${ch.id}-Bob (${ch.startLevel}–${ch.endLevel})`;
      btn.addEventListener('click', () => {
        this.selectedChapterTab = ch.id;
        this.renderLevels(save);
      });
      this.chapterTabsEl.appendChild(btn);
    }

    let visibleLevels: LevelConfig[];
    if (this.selectedModeFilter === 'all') {
      const activeCh = CHAPTERS.find((c) => c.id === this.selectedChapterTab) ?? CHAPTERS[0];
      this.chapterSubtitleEl.textContent = `${activeCh.titleUz} — ${activeCh.subtitleUz}`;
      visibleLevels = LEVELS.filter((l) => l.chapter === activeCh.id);
    } else {
      const subMap: Record<LevelMode, string> = {
        pedestrian: 'Piyodalar YHQ xavfsizligi: trotuar, svetofor, zebra, maktab va tungi jilet',
        hybrid: 'Piyoda + Haydovchi aralash imtihon missiyasi (piyoda boring -> F bilan mashinaga o‘tiring)',
        driver: 'Avtomobil haydovchilari uchun 50 bosqichli to‘liq O‘zbekiston YHQ karyerasi',
      };
      this.chapterSubtitleEl.textContent = subMap[this.selectedModeFilter];
      visibleLevels = LEVELS.filter((l) => (l.levelMode ?? 'driver') === this.selectedModeFilter);
    }

    this.levelsGrid.innerHTML = '';
    for (const lvl of visibleLevels) {
      const unlocked = isLevelUnlocked(lvl.id, save);
      const stars = save.starsByLevel[lvl.id] ?? 0;
      const mode = lvl.levelMode ?? 'driver';
      const modeBadge =
        mode === 'pedestrian'
          ? '<span class="lvl-mode-tag mode-ped">🚶 Piyoda</span>'
          : mode === 'hybrid'
            ? '<span class="lvl-mode-tag mode-hybrid">🔄 Aralash</span>'
            : '<span class="lvl-mode-tag mode-drv">🚗 Haydovchi</span>';
      const card = document.createElement('button');
      card.className = `level-card ${unlocked ? '' : 'locked'} ${lvl.id % 10 === 0 ? 'exam-card' : ''}`;
      card.disabled = !unlocked;
      const starsHtml = [1, 2, 3]
        .map((n) => `<span class="star ${n <= stars ? 'lit' : ''}">★</span>`)
        .join('');
      card.innerHTML = `
        <div class="level-card-top">
          <span class="level-num">${lvl.id}-bosqich ${modeBadge}</span>
          <span class="level-stars">${unlocked ? starsHtml : '🔒'}</span>
        </div>
        <div class="level-card-title">${lvl.titleUz}</div>
        <div class="level-card-sub">${lvl.subtitleUz}</div>
      `;
      if (unlocked) {
        card.addEventListener('click', () => this.cb.onSelectLevel(lvl.id));
      }
      this.levelsGrid.appendChild(card);
    }
  }

  public renderEncyclopedia(): void {
    this.encTabsEl.innerHTML = '';
    const addTab = (id: 'all' | SignCategory | 'markings', label: string) => {
      const b = document.createElement('button');
      b.className = `chapter-tab ${this.selectedEncTab === id ? 'active' : ''}`;
      b.textContent = label;
      b.addEventListener('click', () => {
        this.selectedEncTab = id;
        this.renderEncyclopedia();
      });
      this.encTabsEl.appendChild(b);
    };

    addTab('all', `Barchasi (${ALL_SIGN_TYPES.length})`);
    for (const cat of SIGN_CATEGORIES) {
      addTab(cat.id, `${cat.groupNum}-guruh`);
    }
    addTab('markings', 'Yo‘l chiziqlari');

    this.encGridEl.innerHTML = '';
    if (this.selectedEncTab === 'markings') {
      for (const m of ROAD_MARKINGS) {
        const card = document.createElement('div');
        card.className = 'marking-card';
        card.innerHTML = `
          <div class="marking-code">${m.code}</div>
          <div class="marking-body">
            <strong>${m.nameUz}</strong>
            <p>${m.ruleUz}</p>
          </div>
        `;
        this.encGridEl.appendChild(card);
      }
      this.encDetailCat.textContent = 'Yo‘l yotiq chiziqlari';
      this.encDetailTitle.textContent = '1.1 • 1.3 • 1.5 • 1.12 • 1.14';
      this.encDetailRule.textContent =
        'Uzluksiz 1.1 va qo‘shaloq 1.3 chiziqlarni bosish qat’iyan taqiqlanadi. 1.5 uzuq-uzuq chiziqdan qator almashish mumkin.';
      return;
    }

    const baseList =
      this.selectedEncTab === 'all'
        ? ALL_SIGN_TYPES
        : ALL_SIGN_TYPES.filter((t) => SIGN_CATALOG[t].category === this.selectedEncTab);

    const q = this.encSearchQuery;
    const list = q
      ? baseList.filter((t) => {
          const d = SIGN_CATALOG[t];
          return (
            d.code.toLowerCase().includes(q) ||
            d.nameUz.toLowerCase().includes(q) ||
            d.ruleUz.toLowerCase().includes(q) ||
            d.categoryUz.toLowerCase().includes(q)
          );
        })
      : baseList;

    if (list.length === 0) {
      this.encGridEl.innerHTML =
        '<div class="enc-empty">Hech qanday yo‘l belgisi topilmadi. Boshqa so‘z yoki belgi kodini kiriting.</div>';
      return;
    }

    if (!list.includes(this.selectedEncSign)) {
      this.selectedEncSign = list[0];
    }

    for (const type of list) {
      const def = SIGN_CATALOG[type];
      const item = document.createElement('button');
      item.className = `enc-item ${type === this.selectedEncSign ? 'active' : ''}`;
      item.innerHTML = `
        <img src="${this.getSignUrl(type)}" alt="${def.nameUz}" />
        <span>${def.code} ${def.nameUz.split('—')[0].trim()}</span>
      `;
      item.addEventListener('click', () => {
        this.selectedEncSign = type;
        this.renderEncyclopedia();
      });
      this.encGridEl.appendChild(item);
    }

    const active = SIGN_CATALOG[this.selectedEncSign];
    this.encDetailImg.src = this.getSignUrl(this.selectedEncSign);
    this.encDetailCat.textContent = active.categoryUz;
    this.encDetailTitle.textContent = `${active.code} — ${active.nameUz}`;
    this.encDetailRule.textContent = active.ruleUz;
  }

  public renderGarage(save: SaveData): void {
    this.garageCoinsEl.textContent = `🪙 ${save.coins} tanga`;
    const activeCar = CAR_MODELS.find((m) => m.id === save.selectedCar) ?? CAR_MODELS[0];
    this.garageCarNameEl.textContent = activeCar.nameUz;

    // Tabs
    const tabs: Array<{ id: GarageTab; label: string }> = [
      { id: 'cars', label: `🚗 Avtomobillar (${CAR_MODELS.length})` },
      { id: 'paint', label: '🎨 Rang va Bo‘yoq' },
      { id: 'details', label: '⚙ Disk, Tonirovka, Raqam' },
    ];
    this.garageTabsEl.innerHTML = '';
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.className = `chapter-tab ${this.selectedGarageTab === t.id ? 'active' : ''}`;
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        this.selectedGarageTab = t.id;
        this.renderGarage(save);
      });
      this.garageTabsEl.appendChild(btn);
    }

    this.garagePanelBodyEl.innerHTML = '';

    if (this.selectedGarageTab === 'cars') {
      const strip = document.createElement('div');
      strip.className = 'garage-cars';
      for (const model of CAR_MODELS) {
        const unlocked = save.unlockedCars.includes(model.id);
        const selected = save.selectedCar === model.id;
        const canAfford = save.coins >= model.price;

        const card = document.createElement('button');
        card.className = `car-card ${selected ? 'selected' : ''} ${!unlocked ? 'locked-car' : ''}`;
        const actionLabel = selected
          ? '✓ Tanlangan'
          : unlocked
            ? 'Tanlash'
            : `🔒 ${model.price} tanga`;

        card.innerHTML = `
          <div class="car-card-top">
            <span class="car-card-name">${model.nameUz}</span>
            <span class="car-card-badge ${selected ? 'badge-active' : unlocked ? 'badge-owned' : canAfford ? 'badge-buy' : 'badge-locked'}">${actionLabel}</span>
          </div>
          <div class="car-card-desc">${model.descUz}</div>
          <div class="car-stats">
            <div class="stat-row"><span>Tezlik</span><div class="stat-bar"><div style="width:${model.statSpeed}%"></div></div></div>
            <div class="stat-row"><span>Tezlanish</span><div class="stat-bar"><div style="width:${model.statAccel}%"></div></div></div>
            <div class="stat-row"><span>Boshqaruv</span><div class="stat-bar"><div style="width:${model.statHandling}%"></div></div></div>
          </div>
        `;
        card.addEventListener('click', () => this.cb.onSelectCar(model.id));
        strip.appendChild(card);
      }
      this.garagePanelBodyEl.appendChild(strip);
      return;
    }

    if (this.selectedGarageTab === 'paint') {
      const wrap = document.createElement('div');
      wrap.className = 'garage-custom-rows';

      const colorRow = document.createElement('div');
      colorRow.className = 'garage-footer';
      colorRow.innerHTML = '<div class="garage-label">Kuzov rangi:</div>';
      const swWrap = document.createElement('div');
      swWrap.className = 'garage-swatches';
      for (const opt of CAR_COLORS) {
        const btn = document.createElement('button');
        btn.className = `swatch-btn ${opt.id === save.selectedColor ? 'active' : ''}`;
        btn.innerHTML = `<span class="swatch-dot" style="background:${opt.cssHex}"></span><span>${opt.nameUz}</span>`;
        btn.addEventListener('click', () => this.cb.onSelectColor(opt.id));
        swWrap.appendChild(btn);
      }
      colorRow.appendChild(swWrap);

      const finishRow = document.createElement('div');
      finishRow.className = 'garage-footer';
      finishRow.innerHTML = '<div class="garage-label">Bo‘yoq turi:</div>';
      const finWrap = document.createElement('div');
      finWrap.className = 'garage-swatches';
      for (const f of PAINT_FINISHES) {
        const btn = document.createElement('button');
        btn.className = `swatch-btn ${f.id === save.paintFinish ? 'active' : ''}`;
        btn.textContent = f.nameUz;
        btn.addEventListener('click', () => this.cb.onSelectPaintFinish(f.id));
        finWrap.appendChild(btn);
      }
      finishRow.appendChild(finWrap);

      wrap.appendChild(colorRow);
      wrap.appendChild(finishRow);
      this.garagePanelBodyEl.appendChild(wrap);
      return;
    }

    // Details tab: Rims, Tint, Uzbekistan License Plate
    const wrap = document.createElement('div');
    wrap.className = 'garage-custom-rows';

    const rimRow = document.createElement('div');
    rimRow.className = 'garage-footer';
    rimRow.innerHTML = '<div class="garage-label">Disk uslubi:</div>';
    const rimWrap = document.createElement('div');
    rimWrap.className = 'garage-swatches';
    for (const r of RIM_STYLES) {
      const btn = document.createElement('button');
      btn.className = `swatch-btn ${r.id === save.rimStyle ? 'active' : ''}`;
      btn.textContent = r.nameUz;
      btn.addEventListener('click', () => this.cb.onSelectRimStyle(r.id));
      rimWrap.appendChild(btn);
    }
    rimRow.appendChild(rimWrap);

    const tintRow = document.createElement('div');
    tintRow.className = 'garage-footer';
    tintRow.innerHTML = '<div class="garage-label">Tonirovka:</div>';
    const tintWrap = document.createElement('div');
    tintWrap.className = 'garage-swatches';
    for (const t of TINT_LEVELS) {
      const btn = document.createElement('button');
      btn.className = `swatch-btn ${t.id === save.tintLevel ? 'active' : ''}`;
      btn.textContent = t.nameUz;
      btn.addEventListener('click', () => this.cb.onSelectTintLevel(t.id));
      tintWrap.appendChild(btn);
    }
    tintRow.appendChild(tintWrap);

    const plateRow = document.createElement('div');
    plateRow.className = 'garage-footer plate-row';
    plateRow.innerHTML = `<div class="garage-label">O‘zbekiston Raqami:</div>`;
    const plateEditor = document.createElement('div');
    plateEditor.className = 'plate-editor';
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 12;
    input.value = save.licensePlate;
    input.className = 'plate-input';
    input.placeholder = '01 A 777 AA';
    input.addEventListener('keydown', (e) => e.stopPropagation());
    input.addEventListener('input', () => {
      this.cb.onChangeLicensePlate(input.value);
    });
    plateEditor.appendChild(input);

    const presets = ['01 A 777 AA', '30 Z 001 ZZ', '80 O 555 OO'];
    for (const p of presets) {
      const pb = document.createElement('button');
      pb.className = 'swatch-btn';
      pb.textContent = p;
      pb.addEventListener('click', () => {
        input.value = p;
        this.cb.onChangeLicensePlate(p);
      });
      plateEditor.appendChild(pb);
    }
    plateRow.appendChild(plateEditor);

    wrap.appendChild(rimRow);
    wrap.appendChild(tintRow);
    wrap.appendChild(plateRow);
    this.garagePanelBodyEl.appendChild(wrap);
  }

  public openQuizModal(
    question: QuizQuestion,
    examProgress?: {
      index: number;
      total: number;
      correct: number;
      mistakes?: number;
      maxMistakes?: number;
      titleUz?: string;
      timeRemainingSec?: number | null;
      failedFlag?: boolean;
      allowExit?: boolean;
    }
  ): void {
    const exitBtn = this.root.querySelector<HTMLButtonElement>('#btn-quiz-exit');
    if (examProgress) {
      this.quizBadgeEl.textContent = `${examProgress.titleUz ?? 'YHQ NAZARIY IMTIHON'} • ${examProgress.index + 1}/${examProgress.total}`;
      this.quizRewardHintEl.textContent = `To‘g‘ri: ${examProgress.correct}`;

      if (examProgress.maxMistakes !== undefined && examProgress.mistakes !== undefined) {
        this.quizMistakesPillEl.classList.remove('hidden');
        this.quizMistakesPillEl.textContent = `Xatolar: ${examProgress.mistakes}/${examProgress.maxMistakes}`;
        this.quizMistakesPillEl.classList.toggle('danger', examProgress.mistakes > examProgress.maxMistakes);
      } else {
        this.quizMistakesPillEl.classList.add('hidden');
      }

      if (examProgress.timeRemainingSec !== undefined && examProgress.timeRemainingSec !== null) {
        this.quizTimerPillEl.classList.remove('hidden');
        this.updateQuizTimer(examProgress.timeRemainingSec);
      } else {
        this.quizTimerPillEl.classList.add('hidden');
      }

      if (examProgress.failedFlag) {
        this.quizFailBannerEl.classList.remove('hidden');
        this.quizFailBannerEl.textContent =
          '⚠ Imtihondan o‘ta olmadingiz (3 ta xato)! Barcha xatolarni ko‘rib chiqish uchun davom etishingiz yoki chiqishingiz mumkin.';
      } else {
        this.quizFailBannerEl.classList.add('hidden');
      }

      if (exitBtn) exitBtn.classList.toggle('hidden', !examProgress.allowExit);
    } else {
      this.quizBadgeEl.textContent = 'YHQ SAVOL NUQTASI';
      this.quizRewardHintEl.textContent = '+50 ball • +20 tanga';
      this.quizTimerPillEl.classList.add('hidden');
      this.quizMistakesPillEl.classList.add('hidden');
      this.quizFailBannerEl.classList.add('hidden');
      if (exitBtn) exitBtn.classList.add('hidden');
    }

    const imgSrc = question.signImage ?? (question.signType ? this.getSignUrl(question.signType) : null);
    if (imgSrc) {
      this.quizSignWrap.classList.remove('hidden');
      this.quizSignImg.src = imgSrc;
    } else {
      this.quizSignWrap.classList.add('hidden');
    }

    this.quizQuestionEl.textContent = question.questionUz;
    this.quizFeedbackEl.classList.add('hidden');
    this.quizFeedbackEl.className = 'quiz-feedback hidden';
    this.quizContinueBtn.classList.add('hidden');

    this.quizOptionsEl.innerHTML = '';
    const letters = ['A', 'B', 'C', 'D'];
    question.options.forEach((optText, idx) => {
      const btn = document.createElement('button');
      btn.className = 'quiz-option-btn';
      btn.dataset.idx = String(idx);
      btn.innerHTML = `<span class="quiz-opt-letter">${letters[idx] ?? String(idx + 1)}</span><span class="quiz-opt-text">${optText}</span>`;
      btn.addEventListener('click', () => this.cb.onQuizAnswer(idx));
      this.quizOptionsEl.appendChild(btn);
    });
  }

  public updateQuizTimer(secondsLeft: number): void {
    const s = Math.max(0, Math.ceil(secondsLeft));
    const mm = Math.floor(s / 60);
    const ss = s % 60;
    this.quizTimerPillEl.textContent = `⏱ ${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
    this.quizTimerPillEl.classList.toggle('danger', s <= 120);
  }

  public resolveQuizModal(
    selectedIndex: number,
    correctIndex: number,
    explanationUz: string,
    earnedCoins: number,
    officialFailBanner?: string,
    liveStats?: { correct: number; mistakes: number; maxMistakes?: number }
  ): void {
    const isCorrect = selectedIndex === correctIndex;
    const btns = this.quizOptionsEl.querySelectorAll<HTMLButtonElement>('.quiz-option-btn');
    btns.forEach((btn, idx) => {
      btn.disabled = true;
      if (idx === correctIndex) btn.classList.add('correct');
      else if (idx === selectedIndex && !isCorrect) btn.classList.add('wrong');
    });

    if (liveStats) {
      this.quizRewardHintEl.textContent = `To‘g‘ri: ${liveStats.correct}`;
      if (liveStats.maxMistakes !== undefined) {
        this.quizMistakesPillEl.classList.remove('hidden');
        this.quizMistakesPillEl.textContent = `Xatolar: ${liveStats.mistakes}/${liveStats.maxMistakes}`;
        this.quizMistakesPillEl.classList.toggle('danger', liveStats.mistakes > liveStats.maxMistakes);
      }
    }

    if (officialFailBanner) {
      this.quizFailBannerEl.classList.remove('hidden');
      this.quizFailBannerEl.textContent = officialFailBanner;
    }

    this.quizFeedbackEl.className = `quiz-feedback ${isCorrect ? 'feedback-ok' : 'feedback-err'}`;
    this.quizFeedbackEl.innerHTML = isCorrect
      ? `<strong>✓ To‘g‘ri javob! (+50 ball, +${earnedCoins} tanga)</strong><p>${explanationUz}</p>`
      : `<strong>✗ Noto‘g‘ri javob!</strong><p>${explanationUz}</p>`;
    this.quizFeedbackEl.classList.remove('hidden');
    this.quizContinueBtn.classList.remove('hidden');
  }

  public setLevelInfo(level: LevelConfig): void {
    this.updateAutodromeHud(null);
    this.hudLevelTitle.textContent = level.isFreeRoam
      ? 'Erkin Yurish — Shahar'
      : `${level.id}-bosqich: ${level.titleUz}`;
    this.hudObjective.textContent = level.objectiveUz;
    this.hudObjective.classList.remove('faded');
    this.objectiveFadeTimer = 3.8;
    const legend = this.root.querySelector('#minimap-legend');
    if (legend) {
      legend.textContent = level.isFreeRoam ? '● Savol Nuqtasi' : '● Marra';
    }
    this.hideSignCard();
    this.hideStopProgress();
    this.setOfficerHint(null);
    this.setEmergencyAlert(null);
    this.toastTimer = 0;
    this.toastBanner.classList.add('hidden');
  }

  public setAutodromeHeader(titleUz: string, _objectiveUz: string): void {
    this.hudLevelTitle.textContent = titleUz;
    this.hudObjective.textContent = '';
    this.hudObjective.classList.add('faded');
    this.objectiveFadeTimer = 0;
    const legend = this.root.querySelector('#minimap-legend');
    if (legend) legend.textContent = '● Avtodrom';
    this.hideSignCard();
    this.hideStopProgress();
    this.setOfficerHint(null);
    this.setEmergencyAlert(null);
  }

  public drawAutodromeMinimap(
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
    playerX: number,
    playerZ: number,
    playerRotY: number,
    targetX: number,
    targetZ: number,
    cones: Array<{ x: number; z: number; knocked: boolean }>
  ): void {
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(11, 20, 36, 0.92)';
    ctx.fillRect(0, 0, w, h);

    const pad = 12;
    const bw = Math.max(40, bounds.maxX - bounds.minX);
    const bd = Math.max(40, bounds.maxZ - bounds.minZ);
    const scale = Math.min((w - pad * 2) / bw, (h - pad * 2) / bd);
    const ox = (w - bw * scale) / 2 - bounds.minX * scale;
    const oz = (h - bd * scale) / 2 - bounds.minZ * scale;

    const mx = (x: number) => ox + x * scale;
    const mz = (z: number) => oz + z * scale;

    // Autodrome tarmac rectangle
    ctx.fillStyle = '#334155';
    ctx.fillRect(mx(bounds.minX), mz(bounds.minZ), bw * scale, bd * scale);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(mx(bounds.minX), mz(bounds.minZ), bw * scale, bd * scale);

    // Estakada ramp highlight
    ctx.fillStyle = '#eab308';
    ctx.fillRect(mx(-36.75), mz(-20), 5.5 * scale, 40 * scale);

    // Standing orange cones
    ctx.fillStyle = '#f97316';
    for (let i = 0; i < cones.length; i++) {
      const c = cones[i];
      if (c.knocked) continue;
      ctx.beginPath();
      ctx.arc(mx(c.x), mz(c.z), 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active target marker
    const tx = mx(targetX);
    const tz = mz(targetZ);
    ctx.fillStyle = 'rgba(34, 197, 94, 0.35)';
    ctx.beginPath();
    ctx.arc(tx, tz, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(tx, tz, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Player arrow
    const px = mx(playerX);
    const pz = mz(playerZ);
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-playerRotY);
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.2, 5);
    ctx.lineTo(0, 2.8);
    ctx.lineTo(-4.2, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  public setOfficerHint(gesture: OfficerGesture | null): void {
    if (!gesture) {
      this.officerBannerEl.classList.add('hidden');
      return;
    }
    this.officerBannerEl.classList.remove('hidden');
    if (gesture === 'go_straight') {
      this.officerBannerEl.className = 'officer-banner officer-go';
      this.officerBannerEl.textContent = '👮 YPX TARTIBGA SOLUVCHI: YON TOMON — HARAKATGA RUXSAT!';
    } else if (gesture === 'stop_all') {
      this.officerBannerEl.className = 'officer-banner officer-stop';
      this.officerBannerEl.textContent = '👮 YPX: TAYOQCHA YUQORIDA — BARCHA TO‘XTASIN!';
    } else {
      this.officerBannerEl.className = 'officer-banner officer-stop';
      this.officerBannerEl.textContent = '👮 YPX: KO‘KRAK/ORQA TOMON — TO‘XTANG!';
    }
  }

  public setEmergencyAlert(labelUz: string | null): void {
    if (!labelUz) {
      this.emergencyBannerEl.classList.add('hidden');
      return;
    }
    this.emergencyBannerEl.classList.remove('hidden');
    this.emergencyBannerEl.textContent = labelUz;
  }

  public updateHud(params: {
    score: number;
    smoothnessScore: number;
    hearts: number;
    coins: number;
    streak: number;
    checkpointIndex: number;
    checkpointTotal: number;
    speedKmh: number;
    speedLimit: number;
    gear: GearState;
    transmissionMode: TransmissionMode;
    wipersOn: boolean;
    showCockpitRain: boolean;
    signal: 'none' | 'left' | 'right';
    hazardOn: boolean;
    headlightsOn: boolean;
    seatbeltOn: boolean;
    rearviewMirror: boolean;
    timeRemainingSec: number | null;
    fuelPercent: number | null;
    blinkOn: boolean;
    muted: boolean;
    cameraMode: CameraMode;
    avatarMode?: ActiveAvatarMode;
    pedCamMode?: PedCameraMode;
    pedMoving?: boolean;
    pedRunning?: boolean;
    lookedLeft?: boolean;
    lookedRight?: boolean;
    vestOn?: boolean;
    nearEnterCar?: boolean;
    dt: number;
  }): void {
    const avatar: ActiveAvatarMode = params.avatarMode ?? 'car';
    if (avatar !== this.prevAvatarMode) {
      this.prevAvatarMode = avatar;
      const isPed = avatar === 'pedestrian';
      this.carDashClusterEl.classList.toggle('hidden', isPed);
      this.pedDashClusterEl.classList.toggle('hidden', !isPed);
      this.touchControlsEl.classList.toggle('ped-hidden', isPed);
      this.pedTouchControlsEl.classList.toggle('hidden', !isPed);
      this.hudMirrorBtn.classList.toggle('hidden', isPed);
      if (isPed) this.mirrorFrameEl.classList.add('hidden');
    }

    if (avatar === 'pedestrian') {
      this.pedPaceEl.textContent = params.pedRunning
        ? '🏃 Yugurmoqda'
        : params.pedMoving
          ? '🚶 Yurmoqda'
          : '🧍 Turibdi';
      this.pedPaceEl.classList.toggle('running', Boolean(params.pedRunning));
      this.pedLookLeftBtn.classList.toggle('checked', Boolean(params.lookedLeft));
      this.pedLookLeftBtn.textContent = params.lookedLeft ? '✓ Chapga (Q)' : '◀ Q Chapga';
      this.pedLookRightBtn.classList.toggle('checked', Boolean(params.lookedRight));
      this.pedLookRightBtn.textContent = params.lookedRight ? '✓ O‘ngga (E)' : 'O‘ngga E ▶';
      this.pedVestBtn.className = `sys-chip ${params.vestOn ? 'on' : ''}`;
      this.pedVestBtn.textContent = params.vestOn ? '✓ 🦺 Jilet' : '🦺 Jilet (V)';
      this.pedEnterCarBtn.classList.toggle('hidden', !params.nearEnterCar);
      this.enterCarBannerEl.classList.toggle('hidden', !params.nearEnterCar);
      this.hudCamBtn.textContent = params.pedCamMode === 'first' ? '1-SHAXS' : '3D';
    } else {
      this.enterCarBannerEl.classList.add('hidden');
    }
    const scoreInt = Math.max(0, Math.round(params.score));
    if (scoreInt !== this.prevScore) {
      this.prevScore = scoreInt;
      this.hudScore.textContent = `${scoreInt} ball`;
      this.hudScore.classList.toggle('low', scoreInt < 60);
    }

    const smoothInt = Math.round(params.smoothnessScore);
    if (smoothInt !== this.prevSmooth) {
      this.prevSmooth = smoothInt;
      this.hudSmoothEl.textContent = `✨ ${smoothInt}%`;
    }

    if (params.hearts !== this.prevHearts) {
      this.prevHearts = params.hearts;
      this.hudHearts.textContent =
        '♥'.repeat(Math.max(0, params.hearts)) + '♡'.repeat(Math.max(0, 3 - params.hearts));
      this.hudHearts.classList.toggle('low', params.hearts <= 1);
    }

    if (params.coins !== this.prevCoins) {
      this.prevCoins = params.coins;
      this.hudCoins.textContent = `🪙 ${params.coins}`;
    }

    if (this.objectiveFadeTimer > 0 && params.speedKmh > 3) {
      this.objectiveFadeTimer -= params.dt;
      if (this.objectiveFadeTimer <= 0) {
        this.hudObjective.classList.add('faded');
      }
    }

    const cpStr = params.checkpointTotal > 0 ? `📍 ${params.checkpointIndex}/${params.checkpointTotal}` : '';
    if (cpStr !== this.prevCpStr) {
      this.prevCpStr = cpStr;
      if (cpStr) {
        this.hudCheckpoints.textContent = cpStr;
        this.hudCheckpoints.classList.remove('hidden');
      } else {
        this.hudCheckpoints.classList.add('hidden');
      }
    }

    const timerStr = params.timeRemainingSec !== null ? `⏱ ${Math.max(0, Math.ceil(params.timeRemainingSec))}s` : '';
    if (timerStr !== this.prevTimerStr) {
      this.prevTimerStr = timerStr;
      if (timerStr) {
        this.hudTimerPill.textContent = timerStr;
        this.hudTimerPill.classList.remove('hidden');
        this.hudTimerPill.classList.toggle('low', (params.timeRemainingSec ?? 99) < 10);
      } else {
        this.hudTimerPill.classList.add('hidden');
      }
    }

    const fuelStr = params.fuelPercent !== null ? `⛽ ${Math.max(0, Math.round(params.fuelPercent))}%` : '';
    if (fuelStr !== this.prevFuelStr) {
      this.prevFuelStr = fuelStr;
      if (fuelStr) {
        this.hudFuelPill.textContent = fuelStr;
        this.hudFuelPill.classList.remove('hidden');
        this.hudFuelPill.classList.toggle('low', (params.fuelPercent ?? 100) < 22);
      } else {
        this.hudFuelPill.classList.add('hidden');
      }
    }

    if (params.streak !== this.prevStreak) {
      this.prevStreak = params.streak;
      if (params.streak >= 2) {
        const mult = Math.min(4, params.streak);
        this.hudStreak.textContent = `⭐ A’lo x${mult}!`;
        this.hudStreak.classList.remove('hidden');
      } else {
        this.hudStreak.classList.add('hidden');
      }
    }

    const spd = Math.round(params.speedKmh);
    if (spd !== this.prevSpeed || params.speedLimit !== this.prevSpeedLimit) {
      this.prevSpeed = spd;
      this.hudSpeedVal.textContent = String(spd);
      this.hudSpeedVal.classList.toggle('danger', spd > params.speedLimit + 5);
    }

    if (params.speedLimit !== this.prevSpeedLimit) {
      this.prevSpeedLimit = params.speedLimit;
      this.hudSpeedLimitImg.src = getSpeedLimitSignPath(params.speedLimit);
    }

    if (params.gear !== this.prevGear || params.transmissionMode !== this.prevTrans) {
      this.prevGear = params.gear;
      this.prevTrans = params.transmissionMode;
      for (let i = 0; i < this.gearBtns.length; i++) {
        this.gearBtns[i].classList.toggle('active', this.gearBtns[i].dataset.gear === params.gear);
      }
      this.hudGearBar.classList.toggle('realistic', params.transmissionMode === 'realistic');
    }

    this.hudSigLeft.classList.toggle('on', (params.hazardOn || params.signal === 'left') && params.blinkOn);
    this.hudSigRight.classList.toggle('on', (params.hazardOn || params.signal === 'right') && params.blinkOn);

    if (params.seatbeltOn !== this.prevBelt) {
      this.prevBelt = params.seatbeltOn;
      this.hudBeltBtn.className = `sys-chip ${params.seatbeltOn ? 'on' : 'warn'}`;
      this.hudBeltBtn.textContent = params.seatbeltOn ? '✓ Kamar' : '🔒 Kamar';
    }
    if (params.headlightsOn !== this.prevLights) {
      this.prevLights = params.headlightsOn;
      this.hudLightsBtn.className = `sys-chip ${params.headlightsOn ? 'on' : ''}`;
    }
    if (params.wipersOn !== this.prevWipers) {
      this.prevWipers = params.wipersOn;
      this.hudWipersBtn.className = `sys-chip ${params.wipersOn ? 'on' : ''}`;
    }
    this.hudHazardBtn.className = `sys-chip ${params.hazardOn && params.blinkOn ? 'warn' : params.hazardOn ? 'on' : ''}`;

    if (params.rearviewMirror !== this.prevMirror) {
      this.prevMirror = params.rearviewMirror;
      this.hudMirrorBtn.classList.toggle('active', params.rearviewMirror);
      this.mirrorFrameEl.classList.toggle('hidden', !params.rearviewMirror);
    }

    this.cockpitRainEl.classList.toggle('hidden', !params.showCockpitRain);
    this.cockpitRainEl.classList.toggle('wiped', params.wipersOn);

    if (params.muted !== this.prevMuted) {
      this.prevMuted = params.muted;
      this.hudMuteBtn.textContent = params.muted ? '🔇' : '🔊';
    }
    if (avatar === 'car' && params.cameraMode !== this.prevCam) {
      this.prevCam = params.cameraMode;
      this.hudCamBtn.textContent =
        params.cameraMode === 'third'
          ? '3D'
          : params.cameraMode === 'cockpit'
            ? 'SALON'
            : params.cameraMode === 'hood'
              ? 'KAPOT'
              : '▲';
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= params.dt;
      if (this.toastTimer <= 0) {
        this.toastBanner.classList.add('hidden');
      }
    }

    // Smooth auto-dismiss sign notification card after 3 seconds
    if (this.signCardTimer > 0) {
      this.signCardTimer -= params.dt;
      if (this.signCardTimer <= 0) {
        this.signCard.classList.add('hidden');
      }
    }
  }

  public showSignCard(type: SignType): void {
    if (this.activeSignType === type) return;
    this.activeSignType = type;
    this.signCardTimer = 3.2;
    const def = SIGN_CATALOG[type];
    this.signCardImg.src = this.getSignUrl(type);
    this.signCardTitle.textContent = `${def.code} ${def.nameUz}`;
    this.signCardRule.textContent = def.descriptionUz;
    this.signCard.classList.remove('hidden');
  }

  public hideSignCard(): void {
    if (this.activeSignType === null) return;
    this.activeSignType = null;
    this.signCardTimer = 0;
    this.signCard.classList.add('hidden');
  }

  public showStopProgress(ratio: number, label: string): void {
    this.stopProgressBar.classList.remove('hidden');
    this.stopProgressLabel.textContent = label;
    this.stopProgressFill.style.width = `${Math.min(100, Math.max(0, ratio * 100))}%`;
  }

  public hideStopProgress(): void {
    this.stopProgressBar.classList.add('hidden');
  }

  public showViolation(messageUz: string, penalty: number): void {
    this.toastBanner.className = 'toast-banner toast-violation';
    this.toastBanner.textContent = penalty > 0 ? `⚠ ${messageUz} (-${penalty} ball)` : `⚠ ${messageUz}`;
    this.toastTimer = 3.4;
  }

  public showPositiveToast(messageUz: string): void {
    this.toastBanner.className = 'toast-banner toast-reward';
    this.toastBanner.textContent = `✓ ${messageUz}`;
    this.toastTimer = 3.0;
  }

  private formatTime(sec: number): string {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  public showSummary(params: {
    passed: boolean;
    stars: number;
    score: number;
    smoothnessScore: number;
    earnedCoins: number;
    earnedXp: number;
    level: LevelConfig;
    masteredRules: string[];
    violations: ViolationRecord[];
    hasNext: boolean;
  }): void {
    const badge = this.root.querySelector('#summary-badge')!;
    const title = this.root.querySelector('#summary-title')!;
    const starsEl = this.root.querySelector('#summary-stars')!;
    const scoreEl = this.root.querySelector('#summary-score')!;
    const teleEl = this.root.querySelector('#summary-telemetry')!;
    const masteredEl = this.root.querySelector('#summary-mastered')!;
    const mistakesEl = this.root.querySelector('#summary-mistakes')!;
    const nextBtn = this.root.querySelector<HTMLButtonElement>('#btn-summary-next')!;

    badge.textContent =
      params.passed && params.level.id === LEVELS.length
        ? '🏆 O‘ZBEKISTON PRAVA GUVOHNOMASI OLINDI!'
        : params.passed
          ? 'BOSQICH MUVAFFAQIYATLI YAKUNLANDI'
          : 'BOSQICH O‘TILMADI';
    title.textContent =
      params.passed && params.level.id === LEVELS.length
        ? 'Tabriklaymiz, YHQ Ustasi!'
        : params.passed
          ? params.stars === 3
            ? 'A’lo darajadagi haydovchi!'
            : 'Yaxshi natija!'
          : 'Xatolarni tahlil qilib, qayta urining';

    starsEl.innerHTML = [1, 2, 3]
      .map((n) => `<span class="star ${n <= params.stars ? 'lit' : ''}">★</span>`)
      .join('');
    scoreEl.textContent =
      params.earnedCoins > 0
        ? `${Math.max(0, Math.round(params.score))} ball • +${params.earnedCoins} tanga 🪙 • +${params.earnedXp} XP ⚡`
        : `${Math.max(0, Math.round(params.score))} ball`;

    teleEl.innerHTML = `
      <span class="tele-chip">✨ Silliq haydash: <strong>${Math.round(params.smoothnessScore)}%</strong></span>
      <span class="tele-chip">📋 Xatolar: <strong>${params.violations.length}</strong></span>
    `;

    masteredEl.innerHTML = params.masteredRules.length
      ? params.masteredRules.map((r) => `<li>✓ ${r}</li>`).join('')
      : '<li>Yo‘l harakati asoslari</li>';

    mistakesEl.innerHTML = params.violations.length
      ? params.violations
          .map(
            (v) => `
          <li class="mistake-item">
            <div class="mistake-head">
              <span class="mistake-time">${this.formatTime(v.time)}</span>
              <span class="mistake-msg">✗ ${v.messageUz}</span>
              <span class="mistake-pen">-${v.penalty}</span>
            </div>
            <div class="mistake-law">${v.lawNoteUz}</div>
          </li>`
          )
          .join('')
      : '<li class="clean-msg">✓ Hech qanday qoidabuzarlik yo‘q! O‘zbekiston YHQ talablari 100% bajarildi.</li>';

    nextBtn.style.display = params.passed && params.hasNext ? '' : 'none';
  }

  public drawMinimap(
    level: LevelConfig,
    playerX: number,
    playerZ: number,
    playerRotY: number,
    lights: TrafficLightRuntime[],
    quizOrbs: QuizOrbRuntime[],
    checkpoints: CheckpointRuntime[]
  ): void {
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(11, 20, 36, 0.88)';
    ctx.fillRect(0, 0, w, h);

    const pad = 14;
    const bw = Math.max(40, level.bounds.maxX - level.bounds.minX);
    const bd = Math.max(40, level.bounds.maxZ - level.bounds.minZ);
    const scale = Math.min((w - pad * 2) / bw, (h - pad * 2) / bd);
    const ox = (w - bw * scale) / 2 - level.bounds.minX * scale;
    const oz = (h - bd * scale) / 2 - level.bounds.minZ * scale;

    const mx = (x: number) => ox + x * scale;
    const mz = (z: number) => oz + z * scale;

    ctx.strokeStyle = '#64748b';
    ctx.lineCap = 'round';
    for (const r of level.roads) {
      ctx.lineWidth = Math.max(4, r.width * scale);
      ctx.beginPath();
      ctx.moveTo(mx(r.x1), mz(r.z1));
      ctx.lineTo(mx(r.x2), mz(r.z2));
      ctx.stroke();
    }

    if (level.roundabout) {
      const rb = level.roundabout;
      ctx.lineWidth = Math.max(4, (rb.outerRadius - rb.innerRadius) * scale);
      ctx.beginPath();
      ctx.arc(mx(rb.cx), mz(rb.cz), ((rb.innerRadius + rb.outerRadius) / 2) * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const cp of checkpoints) {
      if (cp.passed) continue;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(mx(cp.def.x), mz(cp.def.z), 4.0, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const qo of quizOrbs) {
      if (qo.collected) continue;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(mx(qo.def.x), mz(qo.def.z), 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const tl of lights) {
      ctx.fillStyle =
        tl.phase === 'red' ? '#ef4444' : tl.phase === 'yellow' ? '#facc15' : '#22c55e';
      ctx.beginPath();
      ctx.arc(mx(tl.def.x), mz(tl.def.z), 3.3, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!level.isFreeRoam) {
      const fx = mx(level.finish.x);
      const fz = mz(level.finish.z);
      ctx.fillStyle = 'rgba(34, 197, 94, 0.32)';
      ctx.beginPath();
      ctx.arc(fx, fz, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(fx, fz, 4.0, 0, Math.PI * 2);
      ctx.fill();
    }

    const px = mx(playerX);
    const pz = mz(playerZ);
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-playerRotY);
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.5, 5.5);
    ctx.lineTo(0, 3);
    ctx.lineTo(-4.5, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
