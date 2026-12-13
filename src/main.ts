import { YhqMasterGame } from './engine/GameApp';
import {
  createSafeWebGLRenderer,
  disposeSingletonRenderer,
  renderWebGLFallbackNotice,
  replaceGameCanvas,
} from './engine/RendererManager';

type YhqWindowGlobals = Window & {
  __yhqCleanup?: () => void;
};

let activeGameInstance: YhqMasterGame | null = null;
let lifecycleBound = false;

function cleanupActiveGame(): void {
  if (activeGameInstance) {
    activeGameInstance.dispose();
    activeGameInstance = null;
  }
  disposeSingletonRenderer();
}

function registerFallbackWindowHandle(): void {
  window.game = {
    state: {
      screen: 'error',
      mode: 'career',
      levelId: 1,
      chapter: 1,
      score: 0,
      smoothnessScore: 0,
      hearts: 0,
      coins: 0,
      xp: 0,
      streak: 0,
      weather: 'sunny',
      selectedCar: 'sedan',
      lives: 0,
      speedKmh: 0,
      speedLimit: 50,
      gear: 'P',
      transmissionMode: 'auto',
      wipersOn: false,
      signal: 'none',
      hazardOn: false,
      headlightsOn: false,
      seatbeltOn: false,
      rearviewMirror: false,
      fuel: 100,
      cameraMode: 'third',
      player: { x: 0, y: 0, z: 0, rotY: 0 },
      finish: { x: 0, z: 0 },
      checkpointIndex: 0,
      checkpointTotal: 0,
      violations: 0,
      stars: 0,
      offRoad: false,
    },
    sim: () => {},
    startLevel: () => {},
    startFreeRoam: () => {},
    teleportToFinish: () => {},
    pause: () => {},
    resume: () => {},
  };
}

function bootGame(): void {
  if (activeGameInstance) return;

  // Clean up any stale instance left over from hot-reload or double-mount
  const winGlobals = window as YhqWindowGlobals;
  if (winGlobals.__yhqCleanup && winGlobals.__yhqCleanup !== cleanupActiveGame) {
    try {
      winGlobals.__yhqCleanup();
    } catch {
      // Ignore cleanup errors from stale bundle
    }
  }
  winGlobals.__yhqCleanup = cleanupActiveGame;

  if (!lifecycleBound) {
    lifecycleBound = true;
    window.addEventListener('pagehide', cleanupActiveGame);
    window.addEventListener('beforeunload', cleanupActiveGame);
  }

  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const uiRoot = document.getElementById('ui-root');
  if (!canvas || !uiRoot) return;

  const rendererResult = createSafeWebGLRenderer(canvas);
  if (!rendererResult) {
    registerFallbackWindowHandle();
    renderWebGLFallbackNotice(uiRoot, () => {
      cleanupActiveGame();
      bootGame();
    });
    return;
  }

  try {
    activeGameInstance = new YhqMasterGame(rendererResult, () => {
      cleanupActiveGame();
      bootGame();
    });
  } catch {
    disposeSingletonRenderer();
    replaceGameCanvas(rendererResult.canvas);
    registerFallbackWindowHandle();
    renderWebGLFallbackNotice(uiRoot, () => {
      cleanupActiveGame();
      bootGame();
    });
  }
}

// Vite Hot Module Replacement strict cleanup so WebGL contexts NEVER leak on HMR
const hot = (import.meta as unknown as { hot?: { dispose: (cb: () => void) => void } }).hot;
if (hot) {
  hot.dispose(() => {
    cleanupActiveGame();
  });
}

if (document.fonts?.ready) {
  document.fonts.ready.then(
    () => bootGame(),
    () => bootGame()
  );
} else {
  bootGame();
}
