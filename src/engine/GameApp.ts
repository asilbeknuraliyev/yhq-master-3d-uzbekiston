import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ACHIEVEMENTS,
  AchievementId,
  ActiveAvatarMode,
  AutodromeExerciseId,
  CAR_MODELS,
  CameraMode,
  CarColorId,
  CarModelId,
  DAILY_QUESTS,
  DailyQuestId,
  GameMode,
  GearState,
  GraphicsQuality,
  LevelConfig,
  PaintFinishId,
  PravaExamMode,
  QuizQuestion,
  QuizTopic,
  RimStyleId,
  SaveData,
  ScreenState,
  SignType,
  TintLevelId,
  ViolationRecord,
  WeatherMode,
} from '../types';
import { FREE_ROAM_LEVEL, LEVELS } from '../levels';
import {
  DEFAULT_SAVE,
  loadSaveData,
  persistSaveData,
  registerAutoSave,
  sanitizeLicensePlate,
} from './StorageService';
import { AudioManager } from './AudioManager';
import { AnalyticsClient } from './AnalyticsClient';
import {
  PlayerProfile,
  loadPlayerProfile,
  savePlayerProfile,
} from '../lib/playerProfile';
import {
  PlayerProgressSummary,
  sendPresenceHeartbeatToFirestore,
  syncExamResultToFirestore,
  syncLevelCompleteToFirestore,
  syncPlayerProfileToFirestore,
} from '../lib/firestoreSync';
import {
  SafeRendererResult,
  applyRendererQuality,
  disposeObjectTree,
  disposeSingletonRenderer,
  getSingletonRenderer,
  renderWebGLFallbackNotice,
  replaceGameCanvas,
} from './RendererManager';
import {
  LoadedModels,
  ensureCarModelLoaded,
  loadEssentialModels,
} from './ModelLoader';
import { CameraRig } from './CameraRig';
import { DriveInput } from '../physics/VehiclePhysics';
import { TrafficRulesEngine, getLawExplanationUz } from '../physics/TrafficRulesEngine';
import { PedestrianRulesEngine } from '../physics/PedestrianRulesEngine';
import { AutodromeEngine } from '../physics/AutodromeEngine';
import { SIGN_CATALOG } from '../data/signs';
import {
  BuiltCity,
  buildCityForLevel,
  updateCityDistanceCulling,
  updatePedestrianLights,
  updateRailwayCrossings,
  updateTrafficLights,
  updateTrafficOfficers,
} from '../world/CityBuilder';
import {
  AutodromeSceneData,
  buildAutodromeScene,
  sampleAutodromeRamp,
} from '../world/AutodromeBuilder';
import { PlayerVehicle } from '../world/PlayerVehicle';
import { PedestrianInput, PlayerPedestrian } from '../world/PlayerPedestrian';
import { PedestrianManager } from '../world/PedestrianAI';
import { EmergencyVehicleManager, NpcTrafficManager } from '../world/TrafficAI';
import { StudioShowroom } from '../world/StudioShowroom';
import { WeatherEffects } from '../world/WeatherEffects';
import { HudManager } from '../ui/HudManager';

export class YhqMasterGame {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private lowSpec: boolean;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private scene: THREE.Scene;
  private cameraRig: CameraRig;
  private weatherFx: WeatherEffects;
  private rulesEngine = new TrafficRulesEngine();
  private pedRules = new PedestrianRulesEngine();
  private autodromeEngine = new AutodromeEngine();
  private autodromeScene: AutodromeSceneData | null = null;
  private activeAutodromeArg: AutodromeExerciseId | 'all' = 'all';
  private avatarMode: ActiveAvatarMode = 'car';
  private quizModPromise: Promise<typeof import('../data/quizzes')> | null = null;
  private playerProfile: PlayerProfile | null = null;

  private lastFrameMs = 0;
  private rafId: number | null = null;
  private disposed = false;
  private contextLost = false;
  private eventAbort = new AbortController();
  private onFatalRetry: () => void;

  private showroom: StudioShowroom;
  private gpsArrow: THREE.Group;
  private audio: AudioManager;
  private hud: HudManager;
  private save: SaveData = {
    ...DEFAULT_SAVE,
    starsByLevel: {},
    bestScoreByLevel: {},
    unlockedCars: ['sedan'],
    questProgress: { ...DEFAULT_SAVE.questProgress },
    questClaimed: { ...DEFAULT_SAVE.questClaimed },
    unlockedAchievements: [],
  };
  private models: LoadedModels | null = null;

  private screen: ScreenState = 'title';
  private prevScreenBeforeSettings: ScreenState = 'title';
  private gameMode: GameMode = 'career';
  // Start Main Menu backdrop on a clean Driver level (Level 11) so the 3D Car orbits smoothly behind the menu!
  private currentLevel: LevelConfig = LEVELS.find((l) => l.levelMode === 'driver') ?? LEVELS[0];
  private city: BuiltCity | null = null;
  private player: PlayerVehicle | null = null;
  private playerPed: PlayerPedestrian | null = null;
  private pedestrians: PedestrianManager | null = null;
  private npcTraffic: NpcTrafficManager | null = null;
  private emergencyMgr: EmergencyVehicleManager | null = null;

  private garageLastPointerX = 0;
  private garageLastPointerY = 0;
  private savedBgColor: THREE.Color | null = null;
  private savedFog: THREE.Fog | THREE.FogExp2 | null = null;
  private readonly showroomBgColor = new THREE.Color(0x070d19);
  private readonly showroomFog = new THREE.Fog(0x070d19, 14, 34);

  // Viewport & performance throttles (zero per-frame DOM thrash)
  private viewportW = 1280;
  private viewportH = 720;
  private lastRearAspect = 0;
  private hudAccum = 0.1;
  private minimapAccum = 0.1;
  private cullAccum = 0.2;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private autoPerfTier = 0;
  private lowFpsStreak = 0;

  // Run telemetry
  private levelElapsed = 0;
  private score = 100;
  private smoothnessScore = 100;
  private smoothDriveAccum = 0;
  private prevSteerForSmooth = 0;
  private prevSpeedForSmooth = 0;
  private hearts = 3;
  private streak = 0;
  private collisionCooldown = 0;
  private violations: ViolationRecord[] = [];
  private announcedSignTypes = new Set<SignType>();
  private masteredRules = new Set<string>();
  private usedQuizIds = new Set<string>();
  private gpsWaypointIdx = 0;

  // Quiz / Official Prava Theory Exam state
  private activeQuiz: QuizQuestion | null = null;
  private quizAnswered = false;
  private quizAutoResumeTimer = 0;
  private theoryQueue: QuizQuestion[] = [];
  private theoryIdx = 0;
  private theoryCorrect = 0;
  private theoryMistakes = 0;
  private theoryMissedLog: ViolationRecord[] = [];
  private isQuickExam = false;
  private pravaExamMode: PravaExamMode | null = null;
  private pravaTicketNum: number | null = null;
  private pravaTopicId: QuizTopic | null = null;
  private pravaExamTitleUz = 'YHQ Nazariy Imtihon';
  private pravaTimerSec: number | null = null;
  private pravaOfficialFailed = false;

  // Input state
  private keys = new Set<string>();
  private touch: DriveInput & { horn: boolean } = {
    gas: false,
    brake: false,
    left: false,
    right: false,
    handbrake: false,
    horn: false,
  };
  private pedTouch = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    run: false,
  };
  private paused = false;

  constructor(rendererResult: SafeRendererResult, onFatalRetry: () => void) {
    this.canvas = rendererResult.canvas;
    this.renderer = rendererResult.renderer;
    this.lowSpec = rendererResult.lowSpec;
    this.onFatalRetry = onFatalRetry;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9bc4eb);
    this.scene.fog = new THREE.FogExp2(0xd8e7f5, 0.0024);

    this.rebuildEnvironmentMap();

    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    this.cameraRig = new CameraRig(w, h);
    this.weatherFx = new WeatherEffects(this.scene, this.renderer, this.lowSpec);

    this.showroom = new StudioShowroom();
    this.scene.add(this.showroom.root);

    this.gpsArrow = this.createGpsArrowMesh();
    this.gpsArrow.visible = false;
    this.scene.add(this.gpsArrow);

    this.audio = new AudioManager(false, 0.8);

    const uiRoot = document.getElementById('ui-root') as HTMLElement;
    this.hud = new HudManager(uiRoot, {
      onStartPlay: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.startLevel(this.save.unlockedLevel);
      },
      onStartFreeRoam: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.startFreeRoam();
      },
      onOpenPrava: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.setScreen('prava');
      },
      onStartPravaOfficial: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        void this.startPravaExam('official');
      },
      onStartPravaTicket: (ticketNum) => {
        this.audio.unlock();
        this.audio.playUiClick();
        void this.startPravaExam('ticket', { ticketNum });
      },
      onStartPravaTopic: (topic) => {
        this.audio.unlock();
        this.audio.playUiClick();
        void this.startPravaExam('topic', { topic });
      },
      onStartPravaMistakes: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        void this.startPravaExam('mistakes');
      },
      onStartAutodrome: (exercise) => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.startAutodrome(exercise);
      },
      onExitQuiz: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.isQuickExam = false;
        this.pravaExamMode = null;
        this.pravaTimerSec = null;
        this.theoryQueue = [];
        this.activeQuiz = null;
        this.setScreen('prava');
      },
      onSelectLevel: (id) => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.startLevel(id);
      },
      onOpenLevels: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.setScreen('levels');
      },
      onOpenGarage: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.setScreen('garage');
      },
      onOpenEncyclopedia: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.setScreen('encyclopedia');
      },
      onOpenLicense: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.setScreen('license');
      },
      onOpenAchievements: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.setScreen('achievements');
      },
      onOpenSettings: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.prevScreenBeforeSettings = this.screen === 'paused' ? 'paused' : 'title';
        this.setScreen('settings');
      },
      onBackToTitle: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        if (this.screen === 'settings' && this.prevScreenBeforeSettings === 'paused') {
          this.setScreen('paused');
        } else {
          this.isQuickExam = false;
          this.pravaExamMode = null;
          this.pravaTimerSec = null;
          this.theoryQueue = [];
          if (this.gameMode === 'autodrome') {
            this.gameMode = 'career';
            const menuBackdrop = LEVELS.find((l) => l.levelMode === 'driver') ?? LEVELS[0];
            this.loadLevelWorld(menuBackdrop);
          }
          this.setScreen('title');
        }
      },
      onSavePlayerName: (firstName, lastName) => {
        this.handleSavePlayerProfile(firstName, lastName);
      },
      onSelectColor: (colorId) => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.setCarColor(colorId);
      },
      onSelectPaintFinish: (finish) => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.setPaintFinish(finish);
      },
      onSelectRimStyle: (rim) => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.setRimStyle(rim);
      },
      onSelectTintLevel: (tint) => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.setTintLevel(tint);
      },
      onChangeLicensePlate: (plate) => {
        this.setLicensePlate(plate);
      },
      onSelectCar: (modelId) => {
        this.audio.unlock();
        this.handleSelectOrBuyCar(modelId);
      },
      onSelectWeather: (weather) => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.setWeather(weather);
      },
      onToggleTransmission: () => {
        this.audio.unlock();
        this.save.transmissionMode = this.save.transmissionMode === 'auto' ? 'realistic' : 'auto';
        if (this.player) this.player.transmissionMode = this.save.transmissionMode;
        persistSaveData(this.save);
        this.audio.playGearShift();
        this.hud.renderSettings(this.save);
      },
      onSelectGear: (gear) => {
        this.audio.unlock();
        this.selectGear(gear);
      },
      onToggleWipers: () => {
        this.audio.unlock();
        this.toggleWipers();
      },
      onChangeMasterVolume: (vol) => {
        this.audio.unlock();
        this.save.masterVolume = vol;
        this.audio.setMasterVolume(vol);
        persistSaveData(this.save);
      },
      onToggleRearview: () => {
        this.audio.unlock();
        this.save.rearviewMirror = !this.save.rearviewMirror;
        persistSaveData(this.save);
        this.audio.playSwitchClick();
        this.hud.renderSettings(this.save);
      },
      onCycleGraphicsQuality: () => {
        this.audio.unlock();
        this.cycleGraphicsQuality();
      },
      onToggleShowFps: () => {
        this.audio.unlock();
        this.save.showFps = !this.save.showFps;
        persistSaveData(this.save);
        this.audio.playSwitchClick();
        this.hud.renderSettings(this.save);
        if (!this.save.showFps) {
          this.hud.updateFpsBadge(60, 0, false);
        }
      },
      onToggleForceTouch: () => {
        this.audio.unlock();
        this.save.forceTouchControls = !this.save.forceTouchControls;
        persistSaveData(this.save);
        this.audio.playSwitchClick();
        this.hud.renderSettings(this.save);
      },
      onToggleHeadlights: () => {
        this.audio.unlock();
        this.toggleHeadlights();
      },
      onToggleHazard: () => {
        this.audio.unlock();
        this.toggleHazard();
      },
      onToggleSeatbelt: () => {
        this.audio.unlock();
        this.toggleSeatbelt();
      },
      onTogglePause: () => {
        if (this.screen === 'playing') this.setScreen('paused');
        else if (this.screen === 'paused') this.setScreen('playing');
      },
      onRestartLevel: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        if (this.isQuickExam) {
          void this.startPravaExam(this.pravaExamMode ?? 'official', {
            ticketNum: this.pravaTicketNum ?? undefined,
            topic: this.pravaTopicId ?? undefined,
          });
        } else if (this.gameMode === 'autodrome') {
          this.startAutodrome(this.activeAutodromeArg);
        } else if (this.gameMode === 'freeroam') {
          this.startFreeRoam();
        } else {
          this.startLevel(this.currentLevel.id);
        }
      },
      onNextLevel: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        const nextId = Math.min(LEVELS.length, this.currentLevel.id + 1);
        this.startLevel(nextId);
      },
      onToggleMute: () => {
        this.audio.unlock();
        const nextMuted = !this.audio.isMuted();
        this.audio.setMuted(nextMuted);
        this.save.muted = nextMuted;
        persistSaveData(this.save);
        this.hud.renderSettings(this.save);
      },
      onCycleCamera: () => {
        this.audio.playSwitchClick();
        this.cycleCameraMode();
      },
      onToggleSignal: (dir) => {
        this.audio.unlock();
        this.toggleTurnSignal(dir);
      },
      onQuizAnswer: (optIdx) => {
        this.audio.unlock();
        this.handleQuizAnswer(optIdx);
      },
      onQuizContinue: () => {
        this.audio.unlock();
        this.closeQuizModal();
      },
      onTouchInput: (key, down) => {
        this.audio.unlock();
        this.touch[key] = down;
      },
      onPedLook: (dir) => {
        this.audio.unlock();
        this.triggerPedLook(dir);
      },
      onToggleVest: () => {
        this.audio.unlock();
        this.togglePedVest();
      },
      onEnterCar: () => {
        this.audio.unlock();
        this.tryEnterCar();
      },
      onPedTouchInput: (key, down) => {
        this.audio.unlock();
        this.pedTouch[key] = down;
      },
    });

    this.bindEvents();
    this.handleResize();
    this.registerWindowHandle();
    this.boot();
  }

  private rebuildEnvironmentMap(): void {
    try {
      this.envRenderTarget?.dispose();
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRenderTarget.texture;
      this.scene.environmentIntensity = 0.28;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      this.envRenderTarget = null;
    }
  }

  private createGpsArrowMesh(): THREE.Group {
    const group = new THREE.Group();
    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 1.4,
      roughness: 0.25,
      metalness: 0.1,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0xbbf7d0,
      emissive: 0x4ade80,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });

    const shape = new THREE.Shape();
    shape.moveTo(0, 0.72);
    shape.lineTo(0.46, -0.35);
    shape.lineTo(0.14, -0.18);
    shape.lineTo(0.14, -0.58);
    shape.lineTo(-0.14, -0.58);
    shape.lineTo(-0.14, -0.18);
    shape.lineTo(-0.46, -0.35);
    shape.closePath();

    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    extrude.center();
    const dart = new THREE.Mesh(extrude, [arrowMat, edgeMat]);
    dart.rotation.x = -Math.PI / 2 + 0.32;
    group.add(dart);
    return group;
  }

  private buildProgressSummary(): PlayerProgressSummary {
    const starEntries = Object.values(this.save.starsByLevel);
    const completedLevels = starEntries.filter((s) => s > 0).length;
    const totalStars = starEntries.reduce((acc, s) => acc + s, 0);
    return {
      completedLevels,
      totalStars,
      coins: this.save.coins,
      pravaPassed: Boolean(
        (this.save.theoryExamPassed && this.save.autodromePassed) ||
          this.save.theoryExamPassed ||
          (this.save.starsByLevel[LEVELS.length] ?? 0) > 0
      ),
      bestExamScore: this.save.bestExamScore ?? 0,
      lastLevelPlayed: this.currentLevel.id,
    };
  }

  private syncLocalPlayerSnapshot(): void {
    if (!this.playerProfile) return;
    const p = this.buildProgressSummary();
    AnalyticsClient.trackPlayerProfile({
      playerId: this.playerProfile.playerId,
      firstName: this.playerProfile.firstName,
      lastName: this.playerProfile.lastName,
      fullName: this.playerProfile.fullName,
      completedLevels: p.completedLevels,
      totalStars: p.totalStars,
      coins: p.coins,
      pravaPassed: p.pravaPassed,
      bestExamScore: p.bestExamScore,
    });
  }

  private handleSavePlayerProfile(firstName: string, lastName: string): void {
    const isFirstTime = !this.playerProfile;
    const saved = savePlayerProfile(firstName, lastName, this.playerProfile);
    if (!saved) return;
    this.playerProfile = saved;
    this.save.driverTitleUz = saved.fullName;
    persistSaveData(this.save);
    this.hud.setPlayerGreeting(saved.fullName);
    this.hud.closeOnboardingModal();
    this.audio.playSuccess();
    this.hud.showPositiveToast(`Xush kelibsiz, ${saved.fullName}!`);
    if (this.screen === 'license') this.hud.renderLicense(this.save);
    this.syncLocalPlayerSnapshot();
    void syncPlayerProfileToFirestore(saved, this.buildProgressSummary(), isFirstTime);
  }

  private getQuizModule(): Promise<typeof import('../data/quizzes')> {
    if (!this.quizModPromise) {
      this.quizModPromise = import('../data/quizzes');
    }
    return this.quizModPromise;
  }

  private async boot(): Promise<void> {
    try {
      const loadedSave = await loadSaveData();
      if (this.eventAbort.signal.aborted || this.disposed) return;

      const loadedModels = await loadEssentialModels(loadedSave.selectedCar);
      if (this.eventAbort.signal.aborted || this.disposed) return;

      this.save = loadedSave;
      this.models = loadedModels;
      this.audio.setMasterVolume(this.save.masterVolume);
      this.audio.setMuted(this.save.muted);
      applyRendererQuality(this.renderer, this.save.graphicsQuality, this.autoPerfTier);
      this.weatherFx.setQuality(this.save.graphicsQuality);
      this.handleResize();
      this.hud.renderSettings(this.save);
      registerAutoSave(() => this.save);

      this.player = new PlayerVehicle(this.models.vehicles, this.save.selectedCar, {
        colorId: this.save.selectedColor,
        paintFinish: this.save.paintFinish,
        rimStyle: this.save.rimStyle,
        tintLevel: this.save.tintLevel,
        licensePlate: this.save.licensePlate,
      });
      this.player.transmissionMode = this.save.transmissionMode;
      this.scene.add(this.player.root);

      this.playerPed = new PlayerPedestrian();
      this.scene.add(this.playerPed.root);

      this.pedestrians = new PedestrianManager(this.models.pedestrian, this.models.pedestrianAnimations);
      this.scene.add(this.pedestrians.root);

      this.npcTraffic = new NpcTrafficManager(this.models.npcSedan);
      this.scene.add(this.npcTraffic.root);

      this.emergencyMgr = new EmergencyVehicleManager(this.models.ambulance ?? this.models.npcSedan);
      this.scene.add(this.emergencyMgr.root);

      this.loadLevelWorld(this.currentLevel);
      this.setScreen(this.screen);
      AnalyticsClient.init();
      AnalyticsClient.setHeartbeatHook(() => {
        if (this.playerProfile) {
          void sendPresenceHeartbeatToFirestore(this.playerProfile.playerId);
          this.syncLocalPlayerSnapshot();
        }
      });

      this.playerProfile = loadPlayerProfile();
      if (this.playerProfile) {
        this.save.driverTitleUz = this.playerProfile.fullName;
        this.hud.setPlayerGreeting(this.playerProfile.fullName);
        this.syncLocalPlayerSnapshot();
        void syncPlayerProfileToFirestore(this.playerProfile, this.buildProgressSummary(), true);
      } else {
        this.hud.openOnboardingModal(null, false);
      }

      if (!this.contextLost && !this.disposed) {
        this.startAnimationLoop();
      }
    } catch {
      const uiRoot = document.getElementById('ui-root');
      if (uiRoot && !this.disposed) {
        renderWebGLFallbackNotice(uiRoot, () => this.onFatalRetry());
      }
    }
  }

  private startAnimationLoop(): void {
    if (this.disposed || this.contextLost || this.rafId !== null) return;
    this.lastFrameMs = performance.now();
    const tick = (nowMs: number) => {
      this.rafId = null;
      if (this.disposed || this.contextLost) return;
      this.loop(nowMs);
      if (!this.disposed && !this.contextLost) {
        this.rafId = window.requestAnimationFrame(tick);
      }
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopAnimationLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private bindEvents(): void {
    const { signal } = this.eventAbort;
    window.addEventListener('resize', () => this.handleResize(), { signal });

    // Strict WebGL Context Loss & Restoration Recovery
    this.canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault();
        this.contextLost = true;
        this.stopAnimationLoop();
        this.hud.showViolation('3D grafika konteksti uzildi — tiklanmoqda...', 0);
      },
      { signal }
    );
    this.canvas.addEventListener(
      'webglcontextrestored',
      () => {
        if (this.disposed) return;
        this.contextLost = false;
        applyRendererQuality(this.renderer, this.save.graphicsQuality);
        this.rebuildEnvironmentMap();
        this.handleResize();
        this.hud.showPositiveToast('3D grafika muvaffaqiyatli tiklandi!');
        this.startAnimationLoop();
      },
      { signal }
    );

    // 360° Drag-to-orbit inside 3D Showroom Garage
    this.canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (this.screen !== 'garage') return;
        this.cameraRig.garageDragging = true;
        this.garageLastPointerX = e.clientX;
        this.garageLastPointerY = e.clientY;
      },
      { signal }
    );
    window.addEventListener(
      'pointermove',
      (e) => {
        if (!this.cameraRig.garageDragging || this.screen !== 'garage') return;
        const dx = e.clientX - this.garageLastPointerX;
        const dy = e.clientY - this.garageLastPointerY;
        this.garageLastPointerX = e.clientX;
        this.garageLastPointerY = e.clientY;
        this.cameraRig.garageOrbitYaw -= dx * 0.0085;
        this.cameraRig.garageOrbitPitch = THREE.MathUtils.clamp(
          this.cameraRig.garageOrbitPitch + dy * 0.005,
          0.08,
          0.72
        );
      },
      { signal }
    );
    window.addEventListener(
      'pointerup',
      () => {
        this.cameraRig.garageDragging = false;
      },
      { signal }
    );
    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.screen !== 'garage') return;
        this.cameraRig.garageOrbitDist = THREE.MathUtils.clamp(
          this.cameraRig.garageOrbitDist + e.deltaY * 0.003,
          3.8,
          8.2
        );
      },
      { passive: true, signal }
    );

    // Keyboard controls
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        this.audio.unlock();
        const code = e.code;
        this.keys.add(code);

        if (this.screen === 'title' && (code === 'Enter' || code === 'Space')) {
          e.preventDefault();
          this.startLevel(this.save.unlockedLevel);
          return;
        }

        if (this.screen === 'playing') {
          if (this.avatarMode === 'pedestrian') {
            if (code === 'KeyQ') this.triggerPedLook('left');
            else if (code === 'KeyE') this.triggerPedLook('right');
            else if (code === 'KeyV') this.togglePedVest();
            else if (code === 'KeyF') this.tryEnterCar();
            else if (code === 'KeyC') {
              this.audio.playSwitchClick();
              this.cycleCameraMode();
            } else if (code === 'Escape' || code === 'KeyP') this.setScreen('paused');
          } else {
            if (code === 'KeyQ') this.toggleTurnSignal('left');
            else if (code === 'KeyE') this.toggleTurnSignal('right');
            else if (code === 'KeyL') this.toggleHeadlights();
            else if (code === 'KeyV') this.toggleWipers();
            else if (code === 'KeyX') this.toggleHazard();
            else if (code === 'KeyB') this.toggleSeatbelt();
            else if (code === 'Digit1') this.selectGear('P');
            else if (code === 'Digit2') this.selectGear('R');
            else if (code === 'Digit3') this.selectGear('N');
            else if (code === 'Digit4') this.selectGear('D');
            else if (code === 'KeyM') {
              this.save.rearviewMirror = !this.save.rearviewMirror;
              persistSaveData(this.save);
              this.audio.playSwitchClick();
            } else if (code === 'KeyC') {
              this.audio.playSwitchClick();
              this.cycleCameraMode();
            } else if (code === 'Escape' || code === 'KeyP') this.setScreen('paused');
          }
        } else if (this.screen === 'paused' && (code === 'Escape' || code === 'KeyP')) {
          this.setScreen('playing');
        }
      },
      { signal }
    );

    window.addEventListener(
      'keyup',
      (e) => {
        this.keys.delete(e.code);
      },
      { signal }
    );

    // Clear stuck keys when tab loses focus
    window.addEventListener(
      'blur',
      () => {
        this.keys.clear();
        this.touch.gas = false;
        this.touch.brake = false;
        this.touch.left = false;
        this.touch.right = false;
        this.touch.handbrake = false;
        this.touch.horn = false;
        this.pedTouch.forward = false;
        this.pedTouch.backward = false;
        this.pedTouch.left = false;
        this.pedTouch.right = false;
        this.pedTouch.run = false;
      },
      { signal }
    );
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    this.viewportW = w;
    this.viewportH = h;
    this.lastRearAspect = 0;
    this.cameraRig.resize(w, h);
    applyRendererQuality(this.renderer, this.save.graphicsQuality);
    this.renderer.setSize(w, h, false);
  }

  private cycleGraphicsQuality(): void {
    const order: GraphicsQuality[] = ['auto', 'low', 'medium', 'high'];
    const idx = order.indexOf(this.save.graphicsQuality);
    const next = order[(idx + 1) % order.length];
    this.save.graphicsQuality = next;
    this.autoPerfTier = 0;
    this.lowFpsStreak = 0;
    applyRendererQuality(this.renderer, next, 0);
    this.weatherFx.setQuality(next);
    this.handleResize();
    persistSaveData(this.save);
    this.audio.playSwitchClick();
    this.hud.renderSettings(this.save);
    if (this.prevScreenBeforeSettings !== 'paused' && this.city && this.gameMode !== 'autodrome') {
      this.loadLevelWorld(this.currentLevel);
    }
    const labels: Record<GraphicsQuality, string> = {
      auto: 'Grafika: Avto (60 FPS nazorat)',
      low: 'Grafika: Past (Maksimal FPS)',
      medium: 'Grafika: O‘rta (Tavsiya etilgan)',
      high: 'Grafika: Yuqori',
    };
    this.hud.showPositiveToast(labels[next]);
  }

  private setCarColor(colorId: CarColorId): void {
    this.save.selectedColor = colorId;
    this.player?.applyCustomization({ colorId });
    persistSaveData(this.save);
    if (this.screen === 'garage') this.hud.renderGarage(this.save);
  }

  private setPaintFinish(paintFinish: PaintFinishId): void {
    this.save.paintFinish = paintFinish;
    this.player?.applyCustomization({ paintFinish });
    persistSaveData(this.save);
    if (this.screen === 'garage') this.hud.renderGarage(this.save);
  }

  private setRimStyle(rimStyle: RimStyleId): void {
    this.save.rimStyle = rimStyle;
    this.player?.applyCustomization({ rimStyle });
    persistSaveData(this.save);
    if (this.screen === 'garage') this.hud.renderGarage(this.save);
  }

  private setTintLevel(tintLevel: TintLevelId): void {
    this.save.tintLevel = tintLevel;
    this.player?.applyCustomization({ tintLevel });
    persistSaveData(this.save);
    if (this.screen === 'garage') this.hud.renderGarage(this.save);
  }

  private setLicensePlate(raw: string): void {
    const clean = sanitizeLicensePlate(raw);
    this.save.licensePlate = clean;
    this.player?.applyCustomization({ licensePlate: clean });
    persistSaveData(this.save);
  }

  private handleSelectOrBuyCar(modelId: CarModelId): void {
    const spec = CAR_MODELS.find((m) => m.id === modelId);
    if (!spec) return;

    const custom = {
      colorId: this.save.selectedColor,
      paintFinish: this.save.paintFinish,
      rimStyle: this.save.rimStyle,
      tintLevel: this.save.tintLevel,
      licensePlate: this.save.licensePlate,
    };

    const applySelectedModel = () => {
      this.player?.setModel(modelId, custom);
      if (this.models) {
        void ensureCarModelLoaded(this.models, modelId).then((upgraded) => {
          if (upgraded && !this.disposed && this.save.selectedCar === modelId) {
            this.player?.setModel(modelId, custom);
          }
        });
      }
    };

    if (this.save.unlockedCars.includes(modelId)) {
      this.save.selectedCar = modelId;
      applySelectedModel();
      AnalyticsClient.trackCarSelect(modelId, spec.nameUz, false);
      this.audio.playChime();
      persistSaveData(this.save);
      this.hud.renderGarage(this.save);
      return;
    }

    if (this.save.coins >= spec.price) {
      this.save.coins -= spec.price;
      this.save.unlockedCars.push(modelId);
      this.save.selectedCar = modelId;
      applySelectedModel();
      AnalyticsClient.trackCarSelect(modelId, spec.nameUz, true);
      this.audio.playSuccess();
      this.checkAchievements();
      persistSaveData(this.save);
      this.hud.renderGarage(this.save);
    } else {
      this.audio.playViolation();
    }
  }

  private setWeather(weather: WeatherMode): void {
    this.save.weather = weather;
    persistSaveData(this.save);
    this.hud.updateWeatherPills(weather);
    this.loadLevelWorld(this.currentLevel);
  }

  private enterShowroomMode(enter: boolean): void {
    if (enter) {
      if (this.city) this.city.root.visible = false;
      if (this.pedestrians) this.pedestrians.root.visible = false;
      if (this.npcTraffic) this.npcTraffic.root.visible = false;
      if (this.emergencyMgr) this.emergencyMgr.root.visible = false;
      this.weatherFx.skyDome.visible = false;
      this.weatherFx.rainPoints.visible = false;
      this.weatherFx.snowPoints.visible = false;

      if (!this.savedBgColor && this.scene.background instanceof THREE.Color) {
        this.savedBgColor = this.scene.background.clone();
      }
      if (!this.savedFog) {
        this.savedFog = this.scene.fog;
      }
      this.scene.background = this.showroomBgColor;
      this.scene.fog = this.showroomFog;
      this.weatherFx.ambientLight.intensity = 0.14;
      this.weatherFx.hemiLight.intensity = 0.45;
      this.weatherFx.sunLight.intensity = 0.9;
      this.scene.environmentIntensity = 0.65;

      if (this.playerPed) this.playerPed.root.visible = false;
      if (this.player) {
        this.player.root.visible = true;
        this.player.setCockpitVisible(false);
        this.player.setHeadlights(true, false);
        const p = this.player.root.position;
        this.showroom.setPosition(p.x, p.z);
      }
      this.showroom.root.visible = true;
    } else {
      this.showroom.root.visible = false;
      this.weatherFx.skyDome.visible = true;
      if (this.city) this.city.root.visible = true;
      if (this.pedestrians) this.pedestrians.root.visible = true;
      if (this.npcTraffic) this.npcTraffic.root.visible = true;
      if (this.emergencyMgr) this.emergencyMgr.root.visible = true;
      if (this.savedBgColor) {
        this.scene.background = this.savedBgColor;
        this.savedBgColor = null;
      }
      if (this.savedFog) {
        this.scene.fog = this.savedFog;
        this.savedFog = null;
      }
      const effWeather = this.getEffectiveWeather(this.currentLevel);
      this.weatherFx.applyLighting(this.scene, effWeather, this.currentLevel);
      if (this.player && this.playerPed) {
        const mode = this.currentLevel.levelMode ?? 'driver';
        this.player.root.visible = mode !== 'pedestrian';
        this.playerPed.root.visible = this.avatarMode === 'pedestrian';
      }
    }
  }

  private setScreen(next: ScreenState): void {
    const prev = this.screen;
    this.screen = next;
    this.paused = next === 'paused' || next === 'quiz';

    if (next === 'garage' && prev !== 'garage') {
      this.enterShowroomMode(true);
    } else if (prev === 'garage' && next !== 'garage') {
      this.enterShowroomMode(false);
    }

    if (this.player) {
      this.player.setCockpitVisible(next === 'playing' && this.cameraRig.mode === 'cockpit');
    }

    this.hud.setScreen(next, this.save);
    this.gpsArrow.visible = next === 'playing' && !this.currentLevel.hideGps;
    if (next !== 'playing') {
      this.audio.setHorn(false);
      this.audio.updateEngine(0, false);
      this.audio.updateTireScreech(0);
      this.audio.updateAmbientWeather(false, false, false);
      this.audio.updateSiren(0.016, false, 0);
    }
    this.syncWindowState();
  }

  private cycleCameraMode(): void {
    if (this.avatarMode === 'pedestrian') {
      const nextPed = this.cameraRig.cyclePedMode();
      this.hud.showPositiveToast(
        nextPed === 'first' ? 'Kamera: 1-shaxs (Piyoda ko‘zi)' : 'Kamera: 3-shaxs (Piyoda)'
      );
      return;
    }
    const nextMode = this.cameraRig.cycleMode();
    if (this.player) {
      this.player.setCockpitVisible(this.screen === 'playing' && nextMode === 'cockpit');
    }
    const labels: Record<CameraMode, string> = {
      third: 'Dinamik Orqa Kamera',
      cockpit: '3D Salon Ko‘rinishi',
      hood: 'Kapot Kamerasi',
      top: 'Tepadan Parkovka Kamerasi',
    };
    this.hud.showPositiveToast(`Kamera: ${labels[nextMode]}`);
  }

  private triggerPedLook(dir: 'left' | 'right'): void {
    if (!this.playerPed || this.avatarMode !== 'pedestrian') return;
    this.playerPed.triggerLookGlance(dir);
    this.audio.playSwitchClick();
    this.pedRules.recordLookDirection(dir, this.makePedRulesCallbacks());
  }

  private togglePedVest(): void {
    if (!this.playerPed || this.avatarMode !== 'pedestrian') return;
    this.playerPed.setVest(!this.playerPed.vestOn);
    this.audio.playSeatbeltClick();
    if (this.playerPed.vestOn) {
      this.pedRules.recordVestEquipped(this.makePedRulesCallbacks());
    } else {
      this.hud.showPositiveToast('Nur qaytaruvchi jilet yechildi');
    }
  }

  private tryEnterCar(): void {
    if (this.avatarMode !== 'pedestrian' || !this.playerPed || !this.player) return;
    const ez = this.currentLevel.enterCarZone;
    if (!ez) return;
    const dist = Math.hypot(this.playerPed.root.position.x - ez.x, this.playerPed.root.position.z - ez.z);
    if (dist > ez.radius + 1.2) {
      this.hud.showViolation('Avtomobilga yaqinroq boring, so‘ng [F] tugmasini bosing!', 0);
      return;
    }
    this.avatarMode = 'car';
    this.playerPed.root.visible = false;
    this.player.root.visible = true;
    this.player.reset(ez.x, ez.z, ez.rotY);
    if (this.city) {
      if (this.city.enterCarRing) this.city.enterCarRing.visible = false;
      // Mark pedestrian checkpoints done so driver can drive cleanly to the driving finish
      for (const cp of this.city.checkpoints) {
        cp.passed = true;
        cp.group.visible = false;
      }
      this.rulesEngine.checkpointIdx = this.city.checkpoints.length;
    }
    this.cameraRig.resetToSpawn(ez.x, ez.z, ez.rotY);
    this.audio.playSeatbeltClick();
    this.masteredRules.add('Aralash missiya: Piyodadan haydovchiga o‘tish');
    this.awardGoodAction(15, 25, 'Avtomobilga o‘tirdingiz! Kamarni (B) taqib marraga haydang!');
  }

  private makePedRulesCallbacks() {
    return {
      onViolation: (id: string, msg: string, pen: number, deductHeart?: boolean) =>
        this.recordViolation(id, msg, pen, deductHeart),
      onGoodAction: (coins: number, bonus: number, toast?: string) =>
        this.awardGoodAction(coins, bonus, toast),
      onMasteredRule: (label: string) => this.masteredRules.add(label),
      onSignNearby: (signType: SignType | null) => {
        if (signType) {
          this.hud.showSignCard(signType);
          if (!this.announcedSignTypes.has(signType)) {
            this.announcedSignTypes.add(signType);
            const def = SIGN_CATALOG[signType];
            this.audio.announceSign(def.speechUz);
            this.masteredRules.add(`${def.code} ${def.nameUz}`);
          }
        } else {
          this.hud.hideSignCard();
        }
      },
      onCheckpointPassed: (idx: number, total: number) => {
        this.audio.playCheckpoint();
        this.score += 5;
        this.hud.showPositiveToast(`Nazorat nuqtasi ${idx}/${total} o‘tildi!`);
      },
      onQuizOrbHit: (signType?: SignType) => this.triggerQuiz(signType),
      onFinishLevel: (passed: boolean) => this.finishLevel(passed),
      onToastInfo: (msg: string) => this.hud.showViolation(msg, 0),
    };
  }

  private selectGear(gear: GearState): void {
    if (!this.player) return;
    if (this.save.transmissionMode !== 'realistic') {
      this.save.transmissionMode = 'realistic';
      this.player.transmissionMode = 'realistic';
      persistSaveData(this.save);
    }
    this.player.setGear(gear);
    this.audio.playGearShift();
    const names: Record<GearState, string> = {
      P: 'P (Parkovka)',
      R: 'R (Orqaga)',
      N: 'N (Neytral)',
      D: 'D (Oldinga)',
    };
    this.hud.showPositiveToast(`Uzatma: ${names[gear]}`);
  }

  private toggleWipers(): void {
    if (!this.player) return;
    this.player.wipersOn = !this.player.wipersOn;
    this.audio.playSwitchClick();
    if (this.player.wipersOn) {
      this.audio.playWiperSwish();
      this.masteredRules.add('Oyna tozalagich (V) ishlatildi');
      this.hud.showPositiveToast('Oyna tozalagichlar yoqildi (V)');
    } else {
      this.hud.showPositiveToast('Oyna tozalagichlar o‘chirildi');
    }
  }

  private toggleTurnSignal(dir: 'left' | 'right'): void {
    if (!this.player) return;
    this.player.hazardOn = false;
    this.player.signal = this.player.signal === dir ? 'none' : dir;
    this.player.blinkOn = this.player.signal !== 'none';
    if (this.player.signal !== 'none') this.audio.playTurnClick(true);
  }

  private toggleHeadlights(): void {
    if (!this.player) return;
    const effWeather = this.getEffectiveWeather(this.currentLevel);
    const showCones =
      effWeather === 'night' ||
      effWeather === 'rain' ||
      effWeather === 'fog' ||
      Boolean(this.currentLevel.isNight);
    this.player.setHeadlights(!this.player.headlightsOn, showCones);
    this.audio.playSwitchClick();
    this.hud.showPositiveToast(this.player.headlightsOn ? 'Faralar yoqildi (L)' : 'Faralar o‘chirildi');
  }

  private toggleHazard(): void {
    if (!this.player) return;
    this.player.hazardOn = !this.player.hazardOn;
    if (this.player.hazardOn) {
      this.player.signal = 'none';
      this.player.blinkOn = true;
      this.audio.playTurnClick(true);
      this.hud.showPositiveToast('Avariya chiroqlari yoqildi (X)');
    }
  }

  private toggleSeatbelt(): void {
    if (!this.player) return;
    this.player.seatbeltOn = !this.player.seatbeltOn;
    this.audio.playSeatbeltClick();
    if (this.player.seatbeltOn) {
      this.masteredRules.add('Xavfsizlik kamari taqildi');
      this.hud.showPositiveToast('Xavfsizlik kamari taqildi!');
    } else {
      this.hud.showViolation('Xavfsizlik kamarini yechdingiz!', 0);
    }
  }

  private advanceQuest(id: DailyQuestId, amount = 1): void {
    const def = DAILY_QUESTS.find((q) => q.id === id);
    if (!def || this.save.questClaimed[id]) return;
    const next = Math.min(def.target, (this.save.questProgress[id] ?? 0) + amount);
    this.save.questProgress[id] = next;
    if (next >= def.target && !this.save.questClaimed[id]) {
      this.save.questClaimed[id] = true;
      this.save.coins += def.rewardCoins;
      this.save.xp += def.rewardXp;
      this.audio.playSuccess();
      this.hud.showPositiveToast(
        `🎯 Kunlik vazifa bajarildi! +${def.rewardCoins} tanga, +${def.rewardXp} XP`
      );
    }
    persistSaveData(this.save);
  }

  private checkAchievements(): void {
    const unlock = (id: AchievementId) => {
      if (this.save.unlockedAchievements.includes(id)) return;
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (!def) return;
      this.save.unlockedAchievements.push(id);
      this.save.coins += def.rewardCoins;
      this.save.xp += 50;
      this.audio.playSuccess();
      this.hud.showPositiveToast(`🏆 Yutuq ochildi: ${def.titleUz} (+${def.rewardCoins} tanga)`);
    };

    if (this.save.totalCleanRuns >= 1) unlock('clean_driver');
    if (this.save.totalPedestriansYielded >= 5) unlock('ped_friend');
    if (this.save.totalQuizzesCorrect >= 5) unlock('yhq_scholar');
    if (this.save.unlockedCars.length >= 3) unlock('supercar_collector');
    if (this.save.totalNightRunsCompleted >= 1) unlock('night_master');
  }

  private getEffectiveWeather(level: LevelConfig): WeatherMode {
    if (level.isSnow) return 'snow';
    if (level.isFog) return 'fog';
    if (level.isRain) return 'rain';
    if (level.isNight) return 'night';
    return this.save.weather;
  }

  private isHeadlightRequired(level: LevelConfig): boolean {
    const w = this.getEffectiveWeather(level);
    return w === 'night' || w === 'rain' || w === 'fog' || w === 'snow';
  }

  private disposeAutodromeWorld(): void {
    if (!this.autodromeScene) return;
    this.scene.remove(this.autodromeScene.group);
    disposeObjectTree(this.autodromeScene.group, false);
    this.autodromeScene = null;
    this.hud.updateAutodromeHud(null);
  }

  private loadLevelWorld(level: LevelConfig): void {
    this.disposeAutodromeWorld();
    this.currentLevel = level;
    const effWeather = this.getEffectiveWeather(level);
    const isNight = effWeather === 'night' || Boolean(level.isNight);
    const isRain = effWeather === 'rain' || Boolean(level.isRain);

    if (this.city) {
      this.scene.remove(this.city.root);
      this.city.dispose();
    }

    this.weatherFx.applyLighting(this.scene, effWeather, level);

    this.city = buildCityForLevel(level, effWeather, this.save.graphicsQuality, this.models?.cityProps);
    this.scene.add(this.city.root);

    if (this.pedestrians) {
      this.pedestrians.root.visible = true;
      this.pedestrians.configure(level.crosswalks, level.spawn);
    }
    if (this.npcTraffic) {
      this.npcTraffic.root.visible = true;
      this.npcTraffic.configure(level.npcPaths);
    }
    if (this.emergencyMgr) {
      this.emergencyMgr.root.visible = true;
      this.emergencyMgr.configure(level.emergencyPaths);
    }

    const mode = level.levelMode ?? 'driver';
    const isPedStart = mode === 'pedestrian' || mode === 'hybrid';
    this.avatarMode = isPedStart ? 'pedestrian' : 'car';

    if (this.player) {
      this.player.reset(level.spawn.x, level.spawn.z, level.spawn.rotY);
      this.player.transmissionMode = this.save.transmissionMode;
      const showCones = isNight || isRain || effWeather === 'fog';
      this.player.setHeadlights(this.screen !== 'playing' ? isNight : false, showCones);
      this.player.root.visible = mode !== 'pedestrian';
    }

    if (this.playerPed) {
      const pSpawn = level.pedestrianSpawn ?? level.spawn;
      this.playerPed.reset(pSpawn.x, pSpawn.z, pSpawn.rotY, true);
      this.playerPed.root.visible = isPedStart;
    }

    if (isPedStart) {
      const pSpawn = level.pedestrianSpawn ?? level.spawn;
      this.cameraRig.resetToPedestrian(pSpawn.x, pSpawn.z, pSpawn.rotY);
    } else {
      this.cameraRig.resetToSpawn(level.spawn.x, level.spawn.z, level.spawn.rotY);
    }
  }

  private resetRunState(level: LevelConfig): void {
    this.levelElapsed = 0;
    this.score = 100;
    this.smoothnessScore = 100;
    this.smoothDriveAccum = 0;
    this.prevSteerForSmooth = 0;
    this.prevSpeedForSmooth = 0;
    this.hearts = level.zeroMistake ? 1 : 3;
    this.streak = 0;
    this.collisionCooldown = 0;
    this.violations = [];
    this.announcedSignTypes.clear();
    this.masteredRules.clear();
    this.usedQuizIds.clear();
    this.activeQuiz = null;
    this.quizAnswered = false;
    this.quizAutoResumeTimer = 0;
    this.theoryQueue = [];
    this.theoryIdx = 0;
    this.theoryCorrect = 0;
    this.gpsWaypointIdx = 0;
    this.rulesEngine.reset(level);
    this.pedRules.reset();
  }

  public startLevel(levelId: number): void {
    this.isQuickExam = false;
    this.gameMode = 'career';
    const level = LEVELS.find((l) => l.id === levelId) ?? LEVELS[0];
    this.loadLevelWorld(level);
    this.resetRunState(level);
    this.hudAccum = 0.1;
    this.minimapAccum = 0.1;
    this.hud.setLevelInfo(level);
    AnalyticsClient.trackLevelStart(level.id, level.titleUz, level.levelMode ?? 'driver');
    this.setScreen('playing');

    if (level.theoryExamCount && level.theoryExamCount > 0) {
      void this.getQuizModule().then((mod) => {
        if (this.disposed) return;
        this.pravaExamMode = 'official';
        this.pravaTicketNum = null;
        this.pravaTopicId = null;
        this.pravaExamTitleUz = level.titleUz;
        this.pravaTimerSec = 25 * 60;
        this.pravaOfficialFailed = false;
        this.theoryMistakes = 0;
        this.theoryMissedLog = [];
        this.theoryQueue = mod.pickOfficialPravaExam(level.theoryExamCount!);
        this.theoryIdx = 0;
        this.theoryCorrect = 0;
        this.openNextTheoryQuestion();
      });
      return;
    }

    const mode = level.levelMode ?? 'driver';
    if (mode === 'pedestrian' || mode === 'hybrid') {
      if (level.requireVestAtNight) {
        this.hud.showPositiveToast('Kechasi avval V bosib nur qaytaruvchi jilet kiying!');
      } else if (level.requireLookBothWays) {
        this.hud.showPositiveToast('Zebradan o‘tishdan oldin Q (chapga) va E (o‘ngga) qarang!');
      } else {
        this.hud.showPositiveToast('WASD/strelkalar bilan trotuar bo‘ylab xavfsiz yuring!');
      }
      return;
    }

    const w = this.getEffectiveWeather(level);
    if (w === 'rain' || w === 'snow') {
      this.hud.showPositiveToast('Kamar (B), Fara (L) va Oyna tozalagichni (V) yoqing!');
    } else if (this.isHeadlightRequired(level)) {
      this.hud.showPositiveToast('Kamarni (B) taqing va faralarni (L) yoqing!');
    } else {
      this.hud.showPositiveToast('Xavfsizlik kamarini taqing! (B tugmasi)');
    }
  }

  public startFreeRoam(): void {
    this.isQuickExam = false;
    this.gameMode = 'freeroam';
    this.loadLevelWorld(FREE_ROAM_LEVEL);
    this.resetRunState(FREE_ROAM_LEVEL);
    this.hudAccum = 0.1;
    this.minimapAccum = 0.1;
    this.hud.setLevelInfo(FREE_ROAM_LEVEL);
    this.setScreen('playing');
  }

  public startAutodrome(exercise: AutodromeExerciseId | 'all' = 'all'): void {
    this.isQuickExam = false;
    this.pravaExamMode = null;
    this.pravaTimerSec = null;
    this.gameMode = 'autodrome';
    this.activeAutodromeArg = exercise;
    this.avatarMode = 'car';

    if (this.city) {
      this.scene.remove(this.city.root);
      this.city.dispose();
      this.city = null;
    }
    this.disposeAutodromeWorld();

    if (this.pedestrians) this.pedestrians.root.visible = false;
    if (this.npcTraffic) this.npcTraffic.root.visible = false;
    if (this.emergencyMgr) this.emergencyMgr.root.visible = false;
    if (this.playerPed) this.playerPed.root.visible = false;

    const autodromeLevelStub: LevelConfig = {
      ...FREE_ROAM_LEVEL,
      id: 0,
      chapter: 0,
      isFreeRoam: false,
      isNight: false,
      defaultSpeedLimit: 20,
      titleUz: exercise === 'all' ? '3D Avtodrom Amaliy Imtihoni (5/5)' : '3D Avtodrom Mashqi',
      objectiveUz: 'Konuslarga tegmasdan rasmiy YHXX avtodrom mashqlarini bajaring!',
    };
    this.currentLevel = autodromeLevelStub;
    this.weatherFx.applyLighting(this.scene, 'sunny', autodromeLevelStub);

    this.autodromeScene = buildAutodromeScene(this.models?.cityProps);
    this.scene.add(this.autodromeScene.group);

    const spawn = this.autodromeEngine.start(exercise);
    this.resetRunState(autodromeLevelStub);
    this.score = 100;
    this.hearts = 3;

    if (this.player) {
      this.player.root.visible = true;
      this.player.reset(spawn.x, spawn.z, spawn.rotY);
      this.player.seatbeltOn = true;
      this.player.transmissionMode = this.save.transmissionMode;
      this.player.setHeadlights(false, false);
    }
    this.cameraRig.resetToSpawn(spawn.x, spawn.z, spawn.rotY);

    this.hud.setAutodromeHeader(
      exercise === 'all'
        ? '3D AVTODROM • Amaliy Imtihon (5/5)'
        : `3D AVTODROM • ${this.autodromeEngine.getActiveMeta().titleUz}`,
      this.autodromeEngine.getActiveMeta().instructionUz
    );
    this.hud.updateAutodromeHud(this.autodromeEngine.getHudSnapshot());
    AnalyticsClient.trackAutodromeStart(
      exercise === 'all' ? 'To‘liq Imtihon (5/5)' : this.autodromeEngine.getActiveMeta().shortUz
    );
    this.setScreen('playing');
    this.hud.showPositiveToast('3D Avtodrom boshlandi! Konuslarga tegmasdan aniq manyovr qiling.');
  }

  public async startPravaExam(
    mode: PravaExamMode,
    opts?: { ticketNum?: number; topic?: QuizTopic }
  ): Promise<void> {
    const mod = await this.getQuizModule();
    if (this.disposed) return;

    this.isQuickExam = true;
    this.pravaExamMode = mode;
    this.pravaTicketNum = opts?.ticketNum ?? null;
    this.pravaTopicId = opts?.topic ?? null;
    this.pravaOfficialFailed = false;
    this.theoryMistakes = 0;
    this.theoryMissedLog = [];
    this.gameMode = 'career';
    this.resetRunState(this.currentLevel);

    if (mode === 'official') {
      this.pravaExamTitleUz = 'RASMIY YHXX IMTIHONI';
      this.pravaTimerSec = 25 * 60;
      this.theoryQueue = mod.pickOfficialPravaExam(20);
    } else if (mode === 'ticket') {
      const tNum = opts?.ticketNum ?? 1;
      this.pravaExamTitleUz = `BILET #${tNum}`;
      this.pravaTimerSec = 25 * 60;
      this.theoryQueue = mod.getPravaTicketQuestions(tNum);
    } else if (mode === 'topic') {
      const tMeta = mod.QUIZ_TOPIC_META.find((m) => m.id === opts?.topic);
      this.pravaExamTitleUz = tMeta ? tMeta.nameUz.toUpperCase() : 'MAVZU BO‘YICHA TEST';
      this.pravaTimerSec = null;
      this.theoryQueue = mod.getQuestionsByTopic(opts?.topic ?? 'signs', 20);
    } else {
      this.pravaExamTitleUz = 'XATOLAR USTIDA ISHLASH';
      this.pravaTimerSec = null;
      this.theoryQueue = mod.getQuestionsByIds(this.save.wrongQuizIds);
      if (this.theoryQueue.length === 0) {
        this.hud.showPositiveToast('Hozircha xato qilingan savollar yo‘q!');
        this.setScreen('prava');
        return;
      }
    }

    this.theoryIdx = 0;
    this.theoryCorrect = 0;
    this.openNextTheoryQuestion();
  }

  private openNextTheoryQuestion(): void {
    if (this.theoryIdx >= this.theoryQueue.length) {
      const total = Math.max(1, this.theoryQueue.length);
      const isOfficialOrTicket = this.pravaExamMode === 'official' || this.pravaExamMode === 'ticket';
      const passed = isOfficialOrTicket
        ? this.theoryMistakes <= 2 && this.theoryCorrect >= Math.min(18, total)
        : this.theoryCorrect >= Math.ceil(total * 0.8);
      this.score = Math.round((this.theoryCorrect / total) * 100);
      if (passed) {
        this.masteredRules.add(`${this.pravaExamTitleUz}: ${this.theoryCorrect}/${total}`);
      }
      this.finishLevel(passed);
      return;
    }
    const q = this.theoryQueue[this.theoryIdx];
    this.activeQuiz = q;
    this.quizAnswered = false;
    this.quizAutoResumeTimer = 0;
    this.hud.openQuizModal(q, {
      index: this.theoryIdx,
      total: this.theoryQueue.length,
      correct: this.theoryCorrect,
      mistakes: this.theoryMistakes,
      maxMistakes: this.pravaExamMode === 'official' || this.pravaExamMode === 'ticket' ? 2 : undefined,
      titleUz: this.pravaExamTitleUz,
      timeRemainingSec: this.pravaTimerSec,
      failedFlag: this.pravaOfficialFailed,
      allowExit: this.isQuickExam,
    });
    this.setScreen('quiz');
  }

  private getStreakMultiplier(): number {
    return Math.min(4, Math.max(1, this.streak));
  }

  private awardGoodAction(baseCoins: number, bonusScore: number, toastUz?: string): void {
    this.streak++;
    const earnedCoins = baseCoins * this.getStreakMultiplier();
    this.save.coins += earnedCoins;
    this.save.xp += 10;
    if (bonusScore > 0) this.score += bonusScore;
    persistSaveData(this.save);
    this.audio.playChime();
    if (toastUz) this.hud.showPositiveToast(toastUz);
  }

  private triggerQuiz(preferredSignType?: SignType): void {
    void this.getQuizModule().then((mod) => {
      if (this.disposed || this.screen !== 'playing') return;
      const q = mod.pickQuizQuestion(preferredSignType, this.usedQuizIds);
      this.usedQuizIds.add(q.id);
      this.activeQuiz = q;
      this.quizAnswered = false;
      this.quizAutoResumeTimer = 0;
      if (this.player) this.player.speed = 0;
      this.audio.playChime();
      this.hud.openQuizModal(q);
      this.setScreen('quiz');
    });
  }

  private handleQuizAnswer(selectedIndex: number): void {
    if (!this.activeQuiz || this.quizAnswered) return;
    this.quizAnswered = true;

    const isCorrect = selectedIndex === this.activeQuiz.correctIndex;
    AnalyticsClient.trackQuizAnswer(this.activeQuiz.id, this.activeQuiz.questionUz, isCorrect);
    this.save.totalQuizzesAnswered++;
    let earnedCoins = 0;
    let officialFailBanner: string | undefined;

    if (isCorrect) {
      this.save.totalQuizzesCorrect++;
      this.streak++;
      earnedCoins = 20 * this.getStreakMultiplier();
      this.save.coins += earnedCoins;
      this.save.xp += 25;
      this.score += 50;
      if (this.theoryQueue.length > 0) this.theoryCorrect++;
      const wIdx = this.save.wrongQuizIds.indexOf(this.activeQuiz.id);
      if (wIdx !== -1) this.save.wrongQuizIds.splice(wIdx, 1);
      this.advanceQuest('quiz_correct', 1);
      this.checkAchievements();
      persistSaveData(this.save);
      this.audio.playSuccess();
      this.masteredRules.add('YHQ test savoli to‘g‘ri yechildi');
      this.quizAutoResumeTimer = this.isQuickExam ? 0 : 1.6;
    } else {
      this.streak = 0;
      if (!this.save.wrongQuizIds.includes(this.activeQuiz.id)) {
        this.save.wrongQuizIds.push(this.activeQuiz.id);
      }
      if (this.theoryQueue.length > 0) {
        this.theoryMistakes++;
        this.theoryMissedLog.push({
          id: this.activeQuiz.id,
          messageUz: this.activeQuiz.questionUz,
          lawNoteUz: `To‘g‘ri javob: ${this.activeQuiz.options[this.activeQuiz.correctIndex]} — ${this.activeQuiz.explanationUz}`,
          penalty: 5,
          time: this.theoryIdx + 1,
        });
        if (
          (this.pravaExamMode === 'official' || this.pravaExamMode === 'ticket') &&
          this.theoryMistakes >= 3
        ) {
          this.pravaOfficialFailed = true;
          officialFailBanner =
            '⚠ Imtihondan o‘ta olmadingiz (3 ta xato)! Barcha xatolarni ko‘rib chiqishingiz yoki chiqishingiz mumkin.';
        }
      }
      persistSaveData(this.save);
      this.audio.playViolation();
      this.quizAutoResumeTimer = this.isQuickExam ? 0 : 2.4;
    }

    this.hud.resolveQuizModal(
      selectedIndex,
      this.activeQuiz.correctIndex,
      this.activeQuiz.explanationUz,
      earnedCoins,
      officialFailBanner,
      this.theoryQueue.length > 0
        ? {
            correct: this.theoryCorrect,
            mistakes: this.theoryMistakes,
            maxMistakes:
              this.pravaExamMode === 'official' || this.pravaExamMode === 'ticket' ? 2 : undefined,
          }
        : undefined
    );
  }

  private closeQuizModal(): void {
    this.activeQuiz = null;
    this.quizAnswered = false;
    this.quizAutoResumeTimer = 0;
    if (this.theoryQueue.length > 0) {
      this.theoryIdx++;
      this.openNextTheoryQuestion();
      return;
    }
    this.setScreen('playing');
  }

  private getPedInput(): PedestrianInput {
    return {
      forward: this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.pedTouch.forward,
      backward: this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.pedTouch.backward,
      left: this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.pedTouch.left,
      right: this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.pedTouch.right,
      run: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.pedTouch.run,
      lookLeft: this.keys.has('KeyQ'),
      lookRight: this.keys.has('KeyE'),
    };
  }

  private getDriveInput(): { drive: DriveInput; horn: boolean } {
    let gas = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.gas;
    let brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.brake;
    let left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left;
    let right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right;
    let handbrake = this.keys.has('Space') || this.touch.handbrake;
    let horn = this.keys.has('KeyH') || this.touch.horn;

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads?.[0];
    if (pad) {
      if (pad.axes[0] < -0.25) left = true;
      if (pad.axes[0] > 0.25) right = true;
      if (pad.buttons[7]?.pressed || pad.buttons[0]?.pressed) gas = true;
      if (pad.buttons[6]?.pressed || pad.buttons[1]?.pressed) brake = true;
      if (pad.buttons[2]?.pressed) handbrake = true;
      if (pad.buttons[3]?.pressed) horn = true;
    }

    return { drive: { gas, brake, left, right, handbrake }, horn };
  }

  /** Returns true if the level immediately failed due to this violation. */
  private recordViolation(
    id: string,
    messageUz: string,
    penalty: number,
    deductHeart = false,
    skipSound = false
  ): boolean {
    this.streak = 0;
    this.score = Math.max(0, this.score - penalty);
    this.smoothnessScore = Math.max(30, this.smoothnessScore - 6);
    if (deductHeart) this.hearts = Math.max(0, this.hearts - 1);
    this.violations.push({
      id,
      messageUz,
      lawNoteUz: getLawExplanationUz(id),
      penalty,
      time: this.levelElapsed,
    });
    if (!skipSound) this.audio.playViolation();
    this.hud.showViolation(messageUz, penalty);

    if (
      this.gameMode === 'career' &&
      (this.currentLevel.zeroMistake || this.score <= 0 || this.hearts <= 0)
    ) {
      this.finishLevel(false);
      return true;
    }
    return false;
  }

  private updateSmoothnessTelemetry(dt: number, drive: DriveInput): void {
    if (!this.player) return;
    const speedKmh = this.player.getSpeedKmh();
    const steerDelta = Math.abs(this.player.steerAngle - this.prevSteerForSmooth) / Math.max(dt, 0.001);
    const speedDelta = (this.player.speed - this.prevSpeedForSmooth) / Math.max(dt, 0.001);
    this.prevSteerForSmooth = this.player.steerAngle;
    this.prevSpeedForSmooth = this.player.speed;

    if (speedKmh < 8) return;

    const jerkySteer = steerDelta > 2.2;
    const harshBrake = (drive.handbrake && speedKmh > 18) || speedDelta < -15;
    const overspeed = speedKmh > this.rulesEngine.currentSpeedLimit + 5;

    if (jerkySteer || harshBrake || overspeed || this.rulesEngine.isOffRoad) {
      this.smoothnessScore = Math.max(40, this.smoothnessScore - dt * 5.5);
      this.smoothDriveAccum = Math.max(0, this.smoothDriveAccum - dt * 1.5);
    } else {
      this.smoothnessScore = Math.min(100, this.smoothnessScore + dt * 1.8);
      this.smoothDriveAccum += dt;
      if (this.smoothDriveAccum >= 11.0) {
        this.smoothDriveAccum = 0;
        this.masteredRules.add('Silliq haydash telemetriyasi');
        this.awardGoodAction(10, 15, '✨ Silliq Haydash! (+15 ball, +10 tanga)');
      }
    }
  }

  private updateGpsArrow(dt: number): void {
    if (!this.city) return;
    if (this.currentLevel.hideGps) {
      this.gpsArrow.visible = false;
      return;
    }
    const activePos =
      this.avatarMode === 'pedestrian' && this.playerPed
        ? this.playerPed.root.position
        : this.player?.root.position;
    if (!activePos) return;
    const p = activePos;
    let targetX = this.currentLevel.finish.x;
    let targetZ = this.currentLevel.finish.z;

    if (this.avatarMode === 'pedestrian') {
      const cps = this.city.checkpoints;
      if (this.pedRules.checkpointIdx < cps.length) {
        targetX = cps[this.pedRules.checkpointIdx].def.x;
        targetZ = cps[this.pedRules.checkpointIdx].def.z;
      } else if (this.currentLevel.enterCarZone) {
        targetX = this.currentLevel.enterCarZone.x;
        targetZ = this.currentLevel.enterCarZone.z;
      }
      this.gpsArrow.visible = this.screen === 'playing';
    } else if (this.currentLevel.isFreeRoam) {
      let bestDist = Infinity;
      let found = false;
      for (const qo of this.city.quizOrbs) {
        if (qo.collected) continue;
        const d = Math.hypot(qo.def.x - p.x, qo.def.z - p.z);
        if (d < bestDist) {
          bestDist = d;
          targetX = qo.def.x;
          targetZ = qo.def.z;
          found = true;
        }
      }
      this.gpsArrow.visible = this.screen === 'playing' && found;
    } else {
      const cps = this.city.checkpoints;
      if (this.rulesEngine.checkpointIdx < cps.length) {
        targetX = cps[this.rulesEngine.checkpointIdx].def.x;
        targetZ = cps[this.rulesEngine.checkpointIdx].def.z;
      } else {
        const wps = this.currentLevel.gpsWaypoints;
        if (wps && this.gpsWaypointIdx < wps.length) {
          const wp = wps[this.gpsWaypointIdx];
          if (Math.hypot(wp.x - p.x, wp.z - p.z) < 14) this.gpsWaypointIdx++;
        }
        if (wps && this.gpsWaypointIdx < wps.length) {
          targetX = wps[this.gpsWaypointIdx].x;
          targetZ = wps[this.gpsWaypointIdx].z;
        }
      }
      this.gpsArrow.visible = this.screen === 'playing';
    }

    const bob = Math.sin(this.levelElapsed * 4.2) * 0.14;
    this.gpsArrow.position.set(p.x, p.y + 3.1 + bob, p.z);
    const angle = Math.atan2(-(targetX - p.x), -(targetZ - p.z));
    let diff = angle - this.gpsArrow.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.gpsArrow.rotation.y += diff * Math.min(1, dt * 8);
  }

  private finishLevel(passed: boolean): void {
    const stars = !passed ? 0 : this.score >= 90 ? 3 : this.score >= 70 ? 2 : 1;
    const earnedCoins = !passed ? 0 : stars === 3 ? 100 : stars === 2 ? 60 : 30;
    const earnedXp = !passed ? 10 : stars * 40 + (this.smoothnessScore >= 85 ? 20 : 0);

    if (this.isQuickExam) {
      AnalyticsClient.trackPravaExamFinish(passed, this.score, this.pravaExamTitleUz);
      this.save.bestExamScore = Math.max(this.save.bestExamScore ?? 0, Math.round(this.score));
      if (passed) {
        this.audio.playSuccess();
        this.save.coins += earnedCoins;
        this.save.xp += earnedXp;
        if (this.pravaExamMode === 'official') {
          this.save.theoryExamPassed = true;
        } else if (this.pravaExamMode === 'ticket' && this.pravaTicketNum !== null) {
          if (!this.save.passedTickets.includes(this.pravaTicketNum)) {
            this.save.passedTickets.push(this.pravaTicketNum);
            this.save.passedTickets.sort((a, b) => a - b);
          }
        }
      }
      this.checkAchievements();
      persistSaveData(this.save);
      this.syncLocalPlayerSnapshot();
      if (this.playerProfile) {
        void syncExamResultToFirestore(this.playerProfile, this.buildProgressSummary(), {
          examMode: this.pravaExamTitleUz,
          scorePct: Math.round(this.score),
          passed,
          correctCount: this.theoryCorrect,
          totalCount: this.theoryQueue.length,
          missedQuestions: this.theoryMissedLog.map((m) => ({ id: m.id, questionUz: m.messageUz })),
        });
      }
      const passNeed =
        this.pravaExamMode === 'official' || this.pravaExamMode === 'ticket'
          ? Math.min(18, this.theoryQueue.length)
          : Math.ceil(this.theoryQueue.length * 0.8);
      const examLevel: LevelConfig = {
        ...this.currentLevel,
        id: 0,
        titleUz: this.pravaExamTitleUz,
        subtitleUz: `Natija: ${this.theoryCorrect}/${this.theoryQueue.length} to‘g‘ri (${this.theoryMistakes} xato • O‘tish sharti: ${passNeed}/${this.theoryQueue.length})`,
      };
      this.hud.showSummary({
        passed,
        stars,
        score: this.score,
        smoothnessScore: 100,
        earnedCoins,
        earnedXp,
        level: examLevel,
        masteredRules: Array.from(this.masteredRules),
        violations: this.theoryMissedLog,
        hasNext: false,
      });
      this.setScreen('summary');
      return;
    }

    if (this.gameMode === 'autodrome') {
      const snap = this.autodromeEngine.getHudSnapshot();
      for (const exId of snap.completedIds) {
        if (!this.save.autodromeCompletedExercises.includes(exId)) {
          this.save.autodromeCompletedExercises.push(exId);
        }
      }
      if (passed) {
        this.audio.playSuccess();
        this.save.coins += earnedCoins + 60;
        this.save.xp += earnedXp + 80;
        if (snap.isFullExam || this.save.autodromeCompletedExercises.length >= 5) {
          this.save.autodromePassed = true;
          this.masteredRules.add('🏅 Amaliy Imtihon Topshirildi (5/5 Avtodrom)');
        }
      }
      this.checkAchievements();
      persistSaveData(this.save);
      this.syncLocalPlayerSnapshot();
      if (this.playerProfile) {
        void syncExamResultToFirestore(this.playerProfile, this.buildProgressSummary(), {
          examMode: snap.isFullExam ? '3D Avtodrom (5/5)' : `Avtodrom: ${snap.activeExercise.shortUz}`,
          scorePct: Math.round(snap.score),
          passed,
          correctCount: snap.completedIds.length,
          totalCount: snap.isFullExam ? 5 : 1,
          missedQuestions: [],
        });
      }
      this.hud.updateAutodromeHud(null);
      this.hud.showSummary({
        passed,
        stars: !passed ? 0 : snap.conesHit === 0 && snap.score >= 90 ? 3 : snap.score >= 70 ? 2 : 1,
        score: snap.score,
        smoothnessScore: 100,
        earnedCoins: passed ? earnedCoins + 60 : 0,
        earnedXp: passed ? earnedXp + 80 : 15,
        level: this.currentLevel,
        masteredRules: Array.from(this.masteredRules),
        violations: this.violations,
        hasNext: false,
      });
      this.setScreen('summary');
      return;
    }

    this.save.totalRunsCompleted++;
    AnalyticsClient.trackLevelComplete(this.currentLevel.id, this.currentLevel.titleUz, passed);
    if (passed && this.violations.length === 0) {
      this.save.totalCleanRuns++;
    }

    const effWeather = this.getEffectiveWeather(this.currentLevel);
    if (passed && (effWeather === 'night' || this.currentLevel.isNight)) {
      this.save.totalNightRunsCompleted++;
      this.advanceQuest('night_finish', 1);
    }

    if (passed) {
      this.audio.playSuccess();
      this.save.coins += earnedCoins;
      this.save.xp += earnedXp;
      const prevStars = this.save.starsByLevel[this.currentLevel.id] ?? 0;
      this.save.starsByLevel[this.currentLevel.id] = Math.max(prevStars, stars);
      const prevBest = this.save.bestScoreByLevel[this.currentLevel.id] ?? 0;
      this.save.bestScoreByLevel[this.currentLevel.id] = Math.max(prevBest, Math.round(this.score));
      if (this.currentLevel.id <= 10) {
        if (this.currentLevel.id >= this.save.unlockedLevel && this.currentLevel.id < 10) {
          this.save.unlockedLevel = this.currentLevel.id + 1;
        }
      } else if (
        this.currentLevel.id >= this.save.unlockedDriverLevel &&
        this.currentLevel.id < LEVELS.length
      ) {
        this.save.unlockedDriverLevel = this.currentLevel.id + 1;
      }
    }
    this.checkAchievements();
    persistSaveData(this.save);
    this.syncLocalPlayerSnapshot();
    if (this.playerProfile) {
      void syncLevelCompleteToFirestore(this.playerProfile, this.buildProgressSummary(), {
        levelId: this.currentLevel.id,
        levelTitle: this.currentLevel.titleUz,
        stars,
        mistakesCount: this.violations.length,
        passed,
      });
    }

    this.hud.showSummary({
      passed,
      stars,
      score: this.score,
      smoothnessScore: this.smoothnessScore,
      earnedCoins,
      earnedXp,
      level: this.currentLevel,
      masteredRules: Array.from(this.masteredRules),
      violations: this.violations,
      hasNext: this.currentLevel.id < LEVELS.length,
    });
    this.setScreen('summary');
  }

  private stepSimulation(dt: number): void {
    this.levelElapsed += dt;
    if (this.collisionCooldown > 0) this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);

    if (this.screen === 'garage') {
      this.showroom.update(dt);
      if (!this.cameraRig.garageDragging) {
        this.cameraRig.garageOrbitYaw += dt * 0.25;
      }
      this.cameraRig.update(dt, this.screen, this.player);
      this.syncWindowState();
      return;
    }

    if (this.city) {
      updateTrafficLights(this.city.trafficLights, this.levelElapsed);
      updatePedestrianLights(this.city.pedestrianLights, this.levelElapsed);
      updateTrafficOfficers(this.city.trafficOfficers, this.levelElapsed);
      updateRailwayCrossings(this.city.railwayCrossings, this.levelElapsed);

      const pulse = 1 + Math.sin(this.levelElapsed * 4) * 0.06;
      this.city.finishRing.scale.set(pulse, pulse, 1);
      this.city.finishBeam.rotation.y += dt * 0.8;
      if (this.city.enterCarRing && this.city.enterCarRing.visible) {
        this.city.enterCarRing.scale.set(pulse, pulse, 1);
      }

      for (const cp of this.city.checkpoints) {
        if (!cp.passed) cp.ring.scale.set(pulse, pulse, 1);
      }
      for (const qo of this.city.quizOrbs) {
        if (qo.collected) continue;
        qo.core.rotation.y += dt * 1.8;
        qo.core.position.y = 1.6 + Math.sin(this.levelElapsed * 3.2 + qo.def.x) * 0.18;
        qo.ring.scale.set(pulse, pulse, 1);
      }
    }

    const effWeather = this.getEffectiveWeather(this.currentLevel);
    const isNight = effWeather === 'night' || Boolean(this.currentLevel.isNight);
    const isRain = effWeather === 'rain' || Boolean(this.currentLevel.isRain);
    const isSnow = effWeather === 'snow' || Boolean(this.currentLevel.isSnow);

    if (this.avatarMode === 'pedestrian' && this.playerPed) {
      this.weatherFx.update(
        dt,
        this.levelElapsed,
        this.playerPed.root.position,
        this.playerPed.yaw,
        this.playerPed.moveSpeed * 3.6,
        0,
        isRain,
        isSnow
      );
    } else if (this.player) {
      this.weatherFx.update(
        dt,
        this.levelElapsed,
        this.player.root.position,
        this.player.root.rotation.y,
        this.player.getSpeedKmh(),
        this.player.tireSlipIntensity,
        isRain,
        isSnow
      );
    }

    if (this.screen === 'playing' && this.gameMode === 'autodrome' && this.autodromeScene && this.player) {
      const { drive, horn } = this.getDriveInput();
      const pp = this.player.root.position;
      const ramp = sampleAutodromeRamp(pp.x, pp.z, this.player.root.rotation.y);

      const hit = this.player.update(
        dt,
        drive,
        this.autodromeScene.bounds,
        this.autodromeScene.boxColliders,
        this.autodromeScene.circleColliders,
        [],
        false,
        false,
        false,
        false,
        (high) => this.audio.playTurnClick(high),
        () => this.audio.playWiperSwish(),
        ramp.onRamp ? ramp : null
      );

      if (hit && this.collisionCooldown <= 0) {
        this.collisionCooldown = 1.4;
        this.cameraRig.triggerShake(0.32, 0.35);
        this.audio.playCrash();
        this.autodromeEngine.score = Math.max(0, this.autodromeEngine.score - 10);
        this.hud.showViolation('Avtodrom to‘sig‘iga tegdingiz! (-10 ball)', 10);
      }

      this.audio.setHorn(horn);
      this.audio.updateEngine(this.player.getSpeedKmh(), true, this.player.gear, this.player.isRevving);
      this.audio.updateTireScreech(this.player.tireSlipIntensity);
      this.audio.updateAmbientWeather(false, false, true);

      const autoEvents = this.autodromeEngine.update(
        dt,
        this.autodromeScene,
        this.player.root.position.x,
        this.player.root.position.z,
        this.player.root.rotation.y,
        this.player.speed,
        drive.handbrake || drive.brake
      );

      for (const ev of autoEvents) {
        if (ev.type === 'penalty') {
          this.audio.playViolation();
          this.cameraRig.triggerShake(0.22, 0.25);
          this.hud.showViolation(ev.messageUz, Math.abs(ev.deltaScore ?? 15));
          this.violations.push({
            id: 'autodrome_cone',
            messageUz: ev.messageUz,
            lawNoteUz: 'Amaliy imtihonda konuslarga tegish yoki estakadada 30 sm dan ortiq ortga siljish jarima balli beradi.',
            penalty: Math.abs(ev.deltaScore ?? 15),
            time: this.levelElapsed,
          });
        } else if (ev.type === 'success') {
          this.audio.playChime();
          this.hud.showPositiveToast(ev.messageUz);
        } else if (ev.type === 'info') {
          this.hud.showPositiveToast(ev.messageUz);
          if (ev.nextSpawn) {
            this.player.reset(ev.nextSpawn.x, ev.nextSpawn.z, ev.nextSpawn.rotY);
            this.player.seatbeltOn = true;
            this.cameraRig.resetToSpawn(ev.nextSpawn.x, ev.nextSpawn.z, ev.nextSpawn.rotY);
          }
        } else if (ev.type === 'exercise_done') {
          this.audio.playSuccess();
          this.masteredRules.add(ev.messageUz);
          this.hud.showPositiveToast(ev.messageUz);
        } else if (ev.type === 'exam_done') {
          this.score = this.autodromeEngine.score;
          this.finishLevel(this.autodromeEngine.score >= 55);
          return;
        }
      }

      this.score = this.autodromeEngine.score;
      this.weatherFx.updateSunTarget(this.player.root.position.x, this.player.root.position.z);
      this.gpsArrow.visible = false;

      // 10 Hz HUD & Autodrome Minimap update
      this.hudAccum += dt;
      if (this.hudAccum >= 0.1) {
        const hudDt = this.hudAccum;
        this.hudAccum = 0;
        const snap = this.autodromeEngine.getHudSnapshot();
        this.hud.updateAutodromeHud(snap);
        this.hud.drawAutodromeMinimap(
          this.autodromeScene.bounds,
          this.player.root.position.x,
          this.player.root.position.z,
          this.player.root.rotation.y,
          snap.activeExercise.targetMarker.x,
          snap.activeExercise.targetMarker.z,
          this.autodromeScene.cones
        );
        this.hud.updateHud({
          score: this.score,
          smoothnessScore: 100,
          hearts: this.hearts,
          coins: this.save.coins,
          streak: this.streak,
          checkpointIndex: this.autodromeEngine.completedIds.length,
          checkpointTotal: this.activeAutodromeArg === 'all' ? 5 : 1,
          speedKmh: this.player.getSpeedKmh(),
          speedLimit: 20,
          gear: this.player.gear,
          transmissionMode: this.save.transmissionMode,
          wipersOn: false,
          showCockpitRain: false,
          signal: this.player.signal,
          hazardOn: this.player.hazardOn,
          headlightsOn: this.player.headlightsOn,
          seatbeltOn: true,
          rearviewMirror: this.save.rearviewMirror,
          timeRemainingSec: null,
          fuelPercent: null,
          blinkOn: this.player.blinkOn,
          muted: this.audio.isMuted(),
          cameraMode: this.cameraRig.mode,
          avatarMode: 'car',
          dt: hudDt,
        });
      }

      this.cameraRig.update(dt, this.screen, this.player);
      this.syncWindowState();
      return;
    }

    if (this.screen === 'playing' && this.avatarMode === 'pedestrian' && this.playerPed && this.city) {
      const pedInput = this.getPedInput();
      const npcColliders = this.npcTraffic ? this.npcTraffic.getColliders() : [];
      const { hitNpc } = this.playerPed.update(
        dt,
        pedInput,
        this.cameraRig.pedOrbitYaw,
        this.currentLevel,
        this.currentLevel.bounds,
        this.city.colliders,
        this.city.circleColliders,
        npcColliders
      );

      this.audio.updateEngine(0, false);
      this.audio.updateTireScreech(0);
      this.audio.updateAmbientWeather(isRain, isSnow, true);

      this.pedestrians?.update(
        dt,
        this.playerPed.root.position,
        0,
        this.city.trafficLights,
        this.city.colliders
      );

      this.npcTraffic?.update(
        dt,
        this.playerPed.root.position,
        this.city.trafficLights,
        this.city.railwayCrossings,
        this.currentLevel.crosswalks,
        (cwId) => this.pedestrians?.isCrosswalkOccupied(cwId) ?? false,
        {
          pos: this.playerPed.root.position,
          active: true,
          vestOn: this.playerPed.vestOn,
          isNight,
          isRain,
          onHonk: () => {
            this.audio.setHorn(true);
            window.setTimeout(() => {
              if (!this.disposed) this.audio.setHorn(false);
            }, 340);
          },
        }
      );

      if (this.screen === 'playing') {
        this.pedRules.update(
          dt,
          this.currentLevel,
          this.city,
          this.playerPed,
          npcColliders,
          hitNpc,
          this.makePedRulesCallbacks()
        );
        this.updateGpsArrow(dt);
      }

      const pp = this.playerPed.root.position;
      this.weatherFx.updateSunTarget(pp.x, pp.z);
      this.cullAccum += dt;
      if (this.cullAccum >= 0.2) {
        this.cullAccum = 0;
        updateCityDistanceCulling(this.city, pp.x, pp.z, 160);
      }

      this.hudAccum += dt;
      if (this.hudAccum >= 0.1) {
        const hudDt = this.hudAccum;
        this.hudAccum = 0;
        this.hud.updateHud({
          score: this.score,
          smoothnessScore: this.smoothnessScore,
          hearts: this.hearts,
          coins: this.save.coins,
          streak: this.streak,
          checkpointIndex: this.pedRules.checkpointIdx,
          checkpointTotal: this.city.checkpoints.length,
          speedKmh: this.playerPed.moveSpeed * 3.6,
          speedLimit: this.currentLevel.defaultSpeedLimit,
          gear: 'P',
          transmissionMode: this.save.transmissionMode,
          wipersOn: false,
          showCockpitRain: false,
          signal: 'none',
          hazardOn: false,
          headlightsOn: false,
          seatbeltOn: true,
          rearviewMirror: false,
          timeRemainingSec: this.rulesEngine.timeRemainingSec,
          fuelPercent: null,
          blinkOn: false,
          muted: this.audio.isMuted(),
          cameraMode: this.cameraRig.mode,
          avatarMode: 'pedestrian',
          pedCamMode: this.cameraRig.pedMode,
          pedMoving: this.playerPed.isMoving,
          pedRunning: this.playerPed.isRunning,
          lookedLeft: this.pedRules.lookedLeft,
          lookedRight: this.pedRules.lookedRight,
          vestOn: this.playerPed.vestOn,
          nearEnterCar: this.pedRules.nearEnterCar,
          dt: hudDt,
        });
      }

      this.minimapAccum += dt;
      if (this.minimapAccum >= 0.1) {
        this.minimapAccum = 0;
        this.hud.drawMinimap(
          this.currentLevel,
          pp.x,
          pp.z,
          this.playerPed.yaw,
          this.city.trafficLights,
          this.city.quizOrbs,
          this.city.checkpoints
        );
      }

      this.cameraRig.updatePedestrian(dt, this.screen, this.playerPed);
      this.syncWindowState();
      return;
    }

    if (this.screen === 'playing' && this.player && this.city) {
      const { drive, horn } = this.getDriveInput();
      const npcColliders = this.npcTraffic ? this.npcTraffic.getColliders() : [];

      const hit = this.player.update(
        dt,
        drive,
        this.currentLevel.bounds,
        this.city.colliders,
        this.city.circleColliders,
        npcColliders,
        isRain,
        isSnow,
        this.rulesEngine.isOffRoad,
        this.rulesEngine.fuelPercent !== null && this.rulesEngine.fuelPercent <= 0,
        (high) => this.audio.playTurnClick(high),
        () => this.audio.playWiperSwish()
      );

      if (hit && this.collisionCooldown <= 0) {
        this.collisionCooldown = 1.6;
        this.cameraRig.triggerShake(0.38, Math.min(0.62, 0.2 + hit.impactSpeed * 0.04));
        this.audio.playCrash();
        const msg =
          hit.tag === 'npc'
            ? 'To‘qnashuv! Boshqa avtomobilga urildingiz!'
            : hit.tag === 'wall'
              ? 'Hudud chegarasiga urildingiz!'
              : hit.tag === 'barrier'
                ? 'Temir yo‘l shlagbaumiga urildingiz!'
                : 'To‘qnashuv! Yo‘l obyektiga urildingiz!';
        this.recordViolation('collision', msg, 30, true, true);
      }

      this.audio.setHorn(horn);
      this.audio.updateEngine(this.player.getSpeedKmh(), true, this.player.gear, this.player.isRevving);
      this.audio.updateTireScreech(this.player.tireSlipIntensity);
      this.audio.updateAmbientWeather(isRain, isSnow, true);

      this.pedestrians?.update(
        dt,
        this.player.root.position,
        this.player.getSpeedKmh(),
        this.city.trafficLights,
        this.city.colliders
      );

      this.npcTraffic?.update(
        dt,
        this.player.root.position,
        this.city.trafficLights,
        this.city.railwayCrossings,
        this.currentLevel.crosswalks,
        (cwId) => this.pedestrians?.isCrosswalkOccupied(cwId) ?? false
      );

      if (this.emergencyMgr) {
        const em = this.emergencyMgr.update(
          dt,
          this.levelElapsed,
          this.player.root.position,
          this.player.getSpeedKmh()
        );
        this.audio.updateSiren(dt, em.approaching, em.sirenProximity01);
        this.hud.setEmergencyAlert(em.approaching ? em.labelUz : null);
        if (em.yieldRewarded) {
          this.masteredRules.add('Tez Yordamga yo‘l berish');
          this.awardGoodAction(25, 50, 'A’lo! Maxsus transportga yo‘l berdingiz! (+50 ball)');
        }
        if (em.blockedViolation) {
          this.recordViolation('emergency_block', 'Tez Yordam yo‘lini to‘sib qo‘ydingiz!', 30);
        }
      }

      if (this.screen === 'playing') {
        this.updateSmoothnessTelemetry(dt, drive);
        this.rulesEngine.update(
          dt,
          this.levelElapsed,
          this.currentLevel,
          this.city,
          this.player,
          this.pedestrians,
          this.isHeadlightRequired(this.currentLevel),
          drive,
          {
            onViolation: (id, msg, pen, deductHeart, skipSound) =>
              this.recordViolation(id, msg, pen, deductHeart, skipSound),
            onGoodAction: (coins, bonus, toast) => this.awardGoodAction(coins, bonus, toast),
            onMasteredRule: (label) => this.masteredRules.add(label),
            onPedestrianYielded: () => {
              this.save.totalPedestriansYielded++;
              this.advanceQuest('yield_peds', 1);
              this.checkAchievements();
            },
            onSignNearby: (signType) => {
              if (signType) {
                this.hud.showSignCard(signType);
                if (!this.announcedSignTypes.has(signType)) {
                  this.announcedSignTypes.add(signType);
                  const def = SIGN_CATALOG[signType];
                  this.audio.announceSign(def.speechUz);
                  this.masteredRules.add(`${def.code} ${def.nameUz}`);
                }
              } else {
                this.hud.hideSignCard();
              }
            },
            onOfficerHint: (gesture) => this.hud.setOfficerHint(gesture),
            onStopProgress: (ratio, label) => {
              if (ratio === null) this.hud.hideStopProgress();
              else this.hud.showStopProgress(ratio, label ?? '');
            },
            onOffRoadAudio: () => this.audio.playOffRoadWarning(),
            onCheckpointPassed: (idx, total) => {
              this.audio.playCheckpoint();
              this.score += 5;
              this.hud.showPositiveToast(`Nazorat nuqtasi ${idx}/${total} o‘tildi!`);
            },
            onQuizOrbHit: (signType) => this.triggerQuiz(signType),
            onFinishLevel: (passed) => this.finishLevel(passed),
            onToastViolationInfo: (msg) => this.hud.showViolation(msg, 0),
          }
        );
        this.updateGpsArrow(dt);
      }

      const pp = this.player.root.position;
      this.weatherFx.updateSunTarget(pp.x, pp.z);
      this.cullAccum += dt;
      if (this.cullAccum >= 0.2) {
        this.cullAccum = 0;
        updateCityDistanceCulling(this.city, pp.x, pp.z, 160);
      }

      // Throttled HUD updates (10 Hz max) — decouples heavy DOM/Canvas updates from 60 FPS WebGL loop
      this.hudAccum += dt;
      if (this.hudAccum >= 0.1) {
        const hudDt = this.hudAccum;
        this.hudAccum = 0;
        this.hud.updateHud({
          score: this.score,
          smoothnessScore: this.smoothnessScore,
          hearts: this.hearts,
          coins: this.save.coins,
          streak: this.streak,
          checkpointIndex: this.rulesEngine.checkpointIdx,
          checkpointTotal: this.city.checkpoints.length,
          speedKmh: this.player.getSpeedKmh(),
          speedLimit: this.rulesEngine.currentSpeedLimit,
          gear: this.player.gear,
          transmissionMode: this.save.transmissionMode,
          wipersOn: this.player.wipersOn,
          showCockpitRain: this.cameraRig.mode === 'cockpit' && (isRain || isSnow),
          signal: this.player.signal,
          hazardOn: this.player.hazardOn,
          headlightsOn: this.player.headlightsOn,
          seatbeltOn: this.player.seatbeltOn,
          rearviewMirror: this.save.rearviewMirror,
          timeRemainingSec: this.rulesEngine.timeRemainingSec,
          fuelPercent: this.rulesEngine.fuelPercent,
          blinkOn: this.player.blinkOn,
          muted: this.audio.isMuted(),
          cameraMode: this.cameraRig.mode,
          avatarMode: 'car',
          dt: hudDt,
        });
      }

      // Throttled Minimap 2D canvas redraw (10 Hz max)
      this.minimapAccum += dt;
      if (this.minimapAccum >= 0.1) {
        this.minimapAccum = 0;
        this.hud.drawMinimap(
          this.currentLevel,
          pp.x,
          pp.z,
          this.player.root.rotation.y,
          this.city.trafficLights,
          this.city.quizOrbs,
          this.city.checkpoints
        );
      }
    } else if (this.player) {
      this.cameraRig.showcaseAngle += dt * 0.38;
      if (this.city) {
        this.npcTraffic?.update(
          dt,
          this.player.root.position,
          this.city.trafficLights,
          this.city.railwayCrossings,
          this.currentLevel.crosswalks,
          (cwId) => this.pedestrians?.isCrosswalkOccupied(cwId) ?? false
        );
      }
    }

    this.cameraRig.update(dt, this.screen, this.player);
    this.syncWindowState();
  }

  private renderSceneWithMirror(): void {
    const w = this.viewportW;
    const h = this.viewportH;

    if (this.weatherFx.skyDome.visible) {
      this.weatherFx.skyDome.position.copy(this.cameraRig.camera.position);
    }

    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, w, h);
    this.renderer.render(this.scene, this.cameraRig.camera);

    if (this.screen === 'playing' && this.avatarMode === 'car' && this.save.rearviewMirror) {
      const mw = Math.min(280, Math.floor(w * 0.4));
      const mh = 78;
      const mx = Math.floor((w - mw) / 2);
      const my = Math.max(0, h - 76 - mh);
      const aspect = mw / mh;
      if (Math.abs(aspect - this.lastRearAspect) > 0.001) {
        this.lastRearAspect = aspect;
        this.cameraRig.rearCamera.aspect = aspect;
        this.cameraRig.rearCamera.updateProjectionMatrix();
      }

      this.renderer.setScissorTest(true);
      this.renderer.setViewport(mx, my, mw, mh);
      this.renderer.setScissor(mx, my, mw, mh);
      this.renderer.clearDepth();
      this.renderer.render(this.scene, this.cameraRig.rearCamera);
      this.renderer.setScissorTest(false);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopAnimationLoop();
    this.eventAbort.abort();
    AnalyticsClient.dispose();
    this.audio.dispose();
    this.player?.dispose();
    this.city?.dispose();
    this.disposeAutodromeWorld();
    disposeObjectTree(this.scene, true);
    this.scene.clear();
    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;
    try {
      this.renderer.setScissorTest(false);
      this.renderer.clear(true, true, true);
    } catch {
      // Context may already be lost
    }
    if (getSingletonRenderer() === this.renderer) {
      disposeSingletonRenderer();
    } else {
      try {
        this.renderer.dispose();
      } catch {
        // Ignore
      }
    }
    replaceGameCanvas(this.canvas);
  }

  private loop(nowMs: number): void {
    if (this.contextLost || this.disposed) return;
    const rawDt = (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;
    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 0.05) : 1 / 60;

    if (this.screen === 'quiz') {
      if (this.pravaTimerSec !== null && this.pravaTimerSec > 0 && !this.quizAnswered) {
        const prevSec = Math.ceil(this.pravaTimerSec);
        this.pravaTimerSec = Math.max(0, this.pravaTimerSec - dt);
        const curSec = Math.ceil(this.pravaTimerSec);
        if (curSec !== prevSec) {
          this.hud.updateQuizTimer(this.pravaTimerSec);
        }
        if (this.pravaTimerSec <= 0) {
          this.hud.showViolation('Imtihon vaqti (25 daqiqa) tugadi!', 0);
          this.finishLevel(false);
        }
      }
      if (this.quizAnswered && this.quizAutoResumeTimer > 0) {
        this.quizAutoResumeTimer -= dt;
        if (this.quizAutoResumeTimer <= 0) this.closeQuizModal();
      }
    }

    if (!this.paused) this.stepSimulation(dt);
    this.renderSceneWithMirror();

    // Rolling FPS monitor for HUD badge AND Auto-Performance quality governor
    if (this.save.showFps || this.save.graphicsQuality === 'auto') {
      this.fpsFrames++;
      this.fpsAccum += dt;
      if (this.fpsAccum >= 0.5) {
        const fps = this.fpsFrames / this.fpsAccum;
        if (this.save.showFps) {
          const calls = this.renderer.info.render.calls;
          this.hud.updateFpsBadge(fps, calls, true);
        }
        if (this.save.graphicsQuality === 'auto' && this.screen === 'playing') {
          if (fps < 42 && this.autoPerfTier < 2) {
            this.lowFpsStreak++;
            if (this.lowFpsStreak >= 4) {
              this.autoPerfTier++;
              this.lowFpsStreak = 0;
              applyRendererQuality(this.renderer, 'auto', this.autoPerfTier);
              this.weatherFx.setQuality(this.autoPerfTier >= 2 ? 'low' : 'medium');
            }
          } else if (fps >= 54) {
            this.lowFpsStreak = 0;
          }
        }
        this.fpsFrames = 0;
        this.fpsAccum = 0;
      }
    }
  }

  private syncWindowState(): void {
    if (!window.game) return;
    const s = window.game.state;
    const isPed = this.avatarMode === 'pedestrian' && this.playerPed;
    const p = isPed ? this.playerPed!.root.position : this.player?.root.position;
    s.screen = this.screen === 'summary' ? 'gameover' : this.screen;
    s.mode = this.gameMode;
    s.avatarMode = this.avatarMode;
    s.levelMode = this.currentLevel.levelMode ?? 'driver';
    s.vestOn = this.playerPed?.vestOn ?? false;
    s.lookedLeft = this.pedRules.lookedLeft;
    s.lookedRight = this.pedRules.lookedRight;
    s.nearEnterCar = this.pedRules.nearEnterCar;
    s.levelId = this.currentLevel.id;
    s.chapter = this.currentLevel.chapter;
    s.score = Math.round(this.score);
    s.smoothnessScore = Math.round(this.smoothnessScore);
    s.hearts = this.hearts;
    s.coins = this.save.coins;
    s.xp = this.save.xp;
    s.streak = this.streak;
    s.weather = this.save.weather;
    s.selectedCar = this.save.selectedCar;
    s.lives = this.hearts;
    s.speedKmh = Math.round(this.player?.getSpeedKmh() ?? 0);
    s.speedLimit = this.rulesEngine.currentSpeedLimit;
    s.gear = this.player?.gear ?? 'D';
    s.transmissionMode = this.save.transmissionMode;
    s.wipersOn = this.player?.wipersOn ?? false;
    s.signal = this.player?.signal ?? 'none';
    s.hazardOn = this.player?.hazardOn ?? false;
    s.headlightsOn = this.player?.headlightsOn ?? false;
    s.seatbeltOn = this.player?.seatbeltOn ?? false;
    s.rearviewMirror = this.save.rearviewMirror;
    s.fuel = this.rulesEngine.fuelPercent ?? 100;
    s.cameraMode = this.cameraRig.mode;
    s.player.x = Math.round((p?.x ?? 0) * 100) / 100;
    s.player.y = Math.round((p?.y ?? 0) * 100) / 100;
    s.player.z = Math.round((p?.z ?? 0) * 100) / 100;
    s.player.rotY = Math.round((this.player?.root.rotation.y ?? 0) * 1000) / 1000;
    s.finish.x = this.currentLevel.finish.x;
    s.finish.z = this.currentLevel.finish.z;
    s.checkpointIndex = this.rulesEngine.checkpointIdx;
    s.checkpointTotal = this.city?.checkpoints.length ?? 0;
    s.violations = this.violations.length;
    s.stars = this.save.starsByLevel[this.currentLevel.id] ?? 0;
    s.offRoad = this.rulesEngine.isOffRoad;
  }

  private registerWindowHandle(): void {
    window.game = {
      state: {
        screen: 'title',
        mode: 'career',
        levelId: 1,
        chapter: 1,
        score: 100,
        smoothnessScore: 100,
        hearts: 3,
        coins: 50,
        xp: 0,
        streak: 0,
        weather: 'sunny',
        selectedCar: 'sedan',
        lives: 3,
        speedKmh: 0,
        speedLimit: 50,
        gear: 'D',
        transmissionMode: 'auto',
        wipersOn: false,
        signal: 'none',
        hazardOn: false,
        headlightsOn: false,
        seatbeltOn: false,
        rearviewMirror: false,
        fuel: 100,
        cameraMode: 'third',
        player: { x: 2.5, y: 0, z: 0, rotY: 0 },
        finish: { x: 2.5, z: -173 },
        checkpointIndex: 0,
        checkpointTotal: 2,
        violations: 0,
        stars: 0,
        offRoad: false,
      },
      sim: (seconds: number) => {
        const step = 1 / 60;
        const count = Math.max(1, Math.round(seconds / step));
        for (let i = 0; i < count; i++) this.stepSimulation(step);
      },
      startLevel: (id: number) => this.startLevel(id),
      startFreeRoam: () => this.startFreeRoam(),
      startAutodrome: (ex?: AutodromeExerciseId | 'all') => this.startAutodrome(ex ?? 'all'),
      teleportToFinish: () => {
        if (!this.player || !this.city) return;
        for (const cp of this.city.checkpoints) {
          cp.passed = true;
          cp.group.visible = false;
        }
        this.rulesEngine.checkpointIdx = this.city.checkpoints.length;
        this.player.reset(this.currentLevel.finish.x, this.currentLevel.finish.z, 0);
        this.stepSimulation(1 / 60);
      },
      pause: () => this.setScreen('paused'),
      resume: () => this.setScreen('playing'),
    };
  }
}
