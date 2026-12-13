import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ACHIEVEMENTS,
  AchievementId,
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
  QuizQuestion,
  RimStyleId,
  SaveData,
  ScreenState,
  SignType,
  TintLevelId,
  ViolationRecord,
  WeatherMode,
} from '../types';
import { FREE_ROAM_LEVEL, LEVELS, pickQuizQuestion, pickTheoryExamQuestions } from '../levels';
import {
  DEFAULT_SAVE,
  loadSaveData,
  persistSaveData,
  registerAutoSave,
  sanitizeLicensePlate,
} from './StorageService';
import { AudioManager } from './AudioManager';
import {
  SafeRendererResult,
  applyRendererQuality,
  disposeObjectTree,
  disposeSingletonRenderer,
  getSingletonRenderer,
  renderWebGLFallbackNotice,
  replaceGameCanvas,
} from './RendererManager';
import { LoadedModels, loadAllModels } from './ModelLoader';
import { CameraRig } from './CameraRig';
import { DriveInput } from '../physics/VehiclePhysics';
import { TrafficRulesEngine, getLawExplanationUz } from '../physics/TrafficRulesEngine';
import { SIGN_CATALOG } from '../data/signs';
import {
  BuiltCity,
  buildCityForLevel,
  updateRailwayCrossings,
  updateTrafficLights,
  updateTrafficOfficers,
} from '../world/CityBuilder';
import { PlayerVehicle } from '../world/PlayerVehicle';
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
  private currentLevel: LevelConfig = LEVELS[0];
  private city: BuiltCity | null = null;
  private player: PlayerVehicle | null = null;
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
  private fpsFrames = 0;
  private fpsAccum = 0;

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

  // Quiz / Theory exam state
  private activeQuiz: QuizQuestion | null = null;
  private quizAnswered = false;
  private quizAutoResumeTimer = 0;
  private theoryQueue: QuizQuestion[] = [];
  private theoryIdx = 0;
  private theoryCorrect = 0;
  private isQuickExam = false;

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
      onStartQuickExam: () => {
        this.audio.unlock();
        this.audio.playUiClick();
        this.startQuickExam();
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
          this.theoryQueue = [];
          this.setScreen('title');
        }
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
      onToggleTestMode: () => {
        this.audio.unlock();
        this.save.testModeUnlockAll = !this.save.testModeUnlockAll;
        persistSaveData(this.save);
        this.audio.playChime();
        this.hud.renderLevels(this.save);
        this.hud.renderSettings(this.save);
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
        if (this.isQuickExam) this.startQuickExam();
        else if (this.gameMode === 'freeroam') this.startFreeRoam();
        else this.startLevel(this.currentLevel.id);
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

  private async boot(): Promise<void> {
    try {
      const [loadedSave, loadedModels] = await Promise.all([loadSaveData(), loadAllModels()]);
      if (this.eventAbort.signal.aborted || this.disposed) return;

      this.save = loadedSave;
      this.models = loadedModels;
      this.audio.setMasterVolume(this.save.masterVolume);
      this.audio.setMuted(this.save.muted);
      applyRendererQuality(this.renderer, this.save.graphicsQuality);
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

      this.pedestrians = new PedestrianManager(this.models.pedestrian, this.models.pedestrianAnimations);
      this.scene.add(this.pedestrians.root);

      this.npcTraffic = new NpcTrafficManager(this.models.npcSedan);
      this.scene.add(this.npcTraffic.root);

      this.emergencyMgr = new EmergencyVehicleManager(this.models.ambulance ?? this.models.npcSedan);
      this.scene.add(this.emergencyMgr.root);

      this.loadLevelWorld(this.currentLevel);
      this.setScreen(this.screen);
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
    const order: GraphicsQuality[] = ['low', 'medium', 'high'];
    const idx = order.indexOf(this.save.graphicsQuality);
    const next = order[(idx + 1) % order.length];
    this.save.graphicsQuality = next;
    applyRendererQuality(this.renderer, next);
    this.weatherFx.setQuality(next);
    this.handleResize();
    persistSaveData(this.save);
    this.audio.playSwitchClick();
    this.hud.renderSettings(this.save);
    if (this.prevScreenBeforeSettings !== 'paused' && this.city) {
      this.loadLevelWorld(this.currentLevel);
    }
    const labels: Record<GraphicsQuality, string> = {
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

    if (this.save.testModeUnlockAll || this.save.unlockedCars.includes(modelId)) {
      this.save.selectedCar = modelId;
      this.player?.setModel(modelId, custom);
      this.audio.playChime();
      persistSaveData(this.save);
      this.hud.renderGarage(this.save);
      return;
    }

    if (this.save.coins >= spec.price) {
      this.save.coins -= spec.price;
      this.save.unlockedCars.push(modelId);
      this.save.selectedCar = modelId;
      this.player?.setModel(modelId, custom);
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

      if (this.player) {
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

  private loadLevelWorld(level: LevelConfig): void {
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

    this.pedestrians?.configure(level.crosswalks, level.spawn);
    this.npcTraffic?.configure(level.npcPaths);
    this.emergencyMgr?.configure(level.emergencyPaths);

    if (this.player) {
      this.player.reset(level.spawn.x, level.spawn.z, level.spawn.rotY);
      this.player.transmissionMode = this.save.transmissionMode;
      const showCones = isNight || isRain || effWeather === 'fog';
      this.player.setHeadlights(this.screen !== 'playing' ? isNight : false, showCones);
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
    this.setScreen('playing');

    if (level.theoryExamCount && level.theoryExamCount > 0) {
      this.theoryQueue = pickTheoryExamQuestions(level.theoryExamCount);
      this.theoryIdx = 0;
      this.theoryCorrect = 0;
      this.openNextTheoryQuestion();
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

  public startQuickExam(): void {
    this.isQuickExam = true;
    this.gameMode = 'career';
    this.resetRunState(this.currentLevel);
    this.theoryQueue = pickTheoryExamQuestions(20);
    this.theoryIdx = 0;
    this.theoryCorrect = 0;
    this.openNextTheoryQuestion();
  }

  private openNextTheoryQuestion(): void {
    if (this.theoryIdx >= this.theoryQueue.length) {
      const passed = this.theoryCorrect >= Math.ceil(this.theoryQueue.length * 0.8);
      this.score = Math.round((this.theoryCorrect / Math.max(1, this.theoryQueue.length)) * 100);
      if (passed) {
        this.masteredRules.add(`YHQ Nazariy Imtihon: ${this.theoryCorrect}/${this.theoryQueue.length}`);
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
    const q = pickQuizQuestion(preferredSignType, this.usedQuizIds);
    this.usedQuizIds.add(q.id);
    this.activeQuiz = q;
    this.quizAnswered = false;
    this.quizAutoResumeTimer = 0;
    if (this.player) this.player.speed = 0;
    this.audio.playChime();
    this.hud.openQuizModal(q);
    this.setScreen('quiz');
  }

  private handleQuizAnswer(selectedIndex: number): void {
    if (!this.activeQuiz || this.quizAnswered) return;
    this.quizAnswered = true;

    const isCorrect = selectedIndex === this.activeQuiz.correctIndex;
    this.save.totalQuizzesAnswered++;
    let earnedCoins = 0;
    if (isCorrect) {
      this.save.totalQuizzesCorrect++;
      this.streak++;
      earnedCoins = 20 * this.getStreakMultiplier();
      this.save.coins += earnedCoins;
      this.save.xp += 25;
      this.score += 50;
      if (this.theoryQueue.length > 0) this.theoryCorrect++;
      this.advanceQuest('quiz_correct', 1);
      this.checkAchievements();
      persistSaveData(this.save);
      this.audio.playSuccess();
      this.masteredRules.add('YHQ test savoli to‘g‘ri yechildi');
      this.quizAutoResumeTimer = 1.6;
    } else {
      this.streak = 0;
      persistSaveData(this.save);
      this.audio.playViolation();
      this.quizAutoResumeTimer = 2.4;
    }

    this.hud.resolveQuizModal(
      selectedIndex,
      this.activeQuiz.correctIndex,
      this.activeQuiz.explanationUz,
      earnedCoins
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
    if (!this.player || !this.city) return;
    if (this.currentLevel.hideGps) {
      this.gpsArrow.visible = false;
      return;
    }
    const p = this.player.root.position;
    let targetX = this.currentLevel.finish.x;
    let targetZ = this.currentLevel.finish.z;

    if (this.currentLevel.isFreeRoam) {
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
      if (passed) {
        this.audio.playSuccess();
        this.save.coins += earnedCoins;
        this.save.xp += earnedXp;
      }
      this.checkAchievements();
      persistSaveData(this.save);
      const examLevel: LevelConfig = {
        ...this.currentLevel,
        id: 0,
        titleUz: 'YHQ Tezkor Imtihon (20 savol)',
        subtitleUz: `Natija: ${this.theoryCorrect}/${this.theoryQueue.length} to‘g‘ri javob (O‘tish bali: 16/20)`,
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
        violations: [],
        hasNext: false,
      });
      this.setScreen('summary');
      return;
    }

    this.save.totalRunsCompleted++;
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
      if (this.currentLevel.id >= this.save.unlockedLevel && this.currentLevel.id < LEVELS.length) {
        this.save.unlockedLevel = this.currentLevel.id + 1;
      }
    }
    this.checkAchievements();
    persistSaveData(this.save);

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
      updateTrafficOfficers(this.city.trafficOfficers, this.levelElapsed);
      updateRailwayCrossings(this.city.railwayCrossings, this.levelElapsed);

      const pulse = 1 + Math.sin(this.levelElapsed * 4) * 0.06;
      this.city.finishRing.scale.set(pulse, pulse, 1);
      this.city.finishBeam.rotation.y += dt * 0.8;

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
    const isRain = effWeather === 'rain' || Boolean(this.currentLevel.isRain);
    const isSnow = effWeather === 'snow' || Boolean(this.currentLevel.isSnow);

    if (this.player) {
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

      // Throttled HUD updates (~15 Hz) — decouples heavy DOM/Canvas updates from 60 FPS WebGL loop
      this.hudAccum += dt;
      if (this.hudAccum >= 0.065) {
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
          dt: hudDt,
        });
      }

      // Throttled Minimap 2D canvas redraw (~12 Hz)
      this.minimapAccum += dt;
      if (this.minimapAccum >= 0.08) {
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

    if (this.screen === 'playing' && this.save.rearviewMirror) {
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
    this.audio.dispose();
    this.player?.dispose();
    this.city?.dispose();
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

    if (this.screen === 'quiz' && this.quizAnswered && this.quizAutoResumeTimer > 0) {
      this.quizAutoResumeTimer -= dt;
      if (this.quizAutoResumeTimer <= 0) this.closeQuizModal();
    }

    if (!this.paused) this.stepSimulation(dt);
    this.renderSceneWithMirror();

    if (this.save.showFps) {
      this.fpsFrames++;
      this.fpsAccum += dt;
      if (this.fpsAccum >= 0.25) {
        const fps = this.fpsFrames / this.fpsAccum;
        const calls = this.renderer.info.render.calls;
        this.hud.updateFpsBadge(fps, calls, true);
        this.fpsFrames = 0;
        this.fpsAccum = 0;
      }
    }
  }

  private syncWindowState(): void {
    if (!window.game) return;
    const s = window.game.state;
    const p = this.player?.root.position;
    s.screen = this.screen === 'summary' ? 'gameover' : this.screen;
    s.mode = this.gameMode;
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
