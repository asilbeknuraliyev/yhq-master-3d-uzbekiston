import {
  AchievementId,
  AutodromeExerciseId,
  CarColorId,
  CarModelId,
  DailyQuestId,
  GraphicsQuality,
  PaintFinishId,
  RimStyleId,
  SaveData,
  TintLevelId,
  TransmissionMode,
  WeatherMode,
} from '../types';

const STORAGE_KEY = 'yhq_master_uz_save_v1';
const memoryFallback = new Map<string, string>();

const VALID_COLORS: CarColorId[] = ['white', 'black', 'silver', 'blue', 'red', 'amber', 'emerald'];
const VALID_FINISHES: PaintFinishId[] = ['metallic', 'matte', 'pearl'];
const VALID_RIMS: RimStyleId[] = ['classic', 'sport', 'gold', 'carbon'];
const VALID_TINTS: TintLevelId[] = ['none', 'light', 'dark', 'limo'];
const VALID_TRANSMISSIONS: TransmissionMode[] = ['auto', 'realistic'];
const VALID_QUALITIES: GraphicsQuality[] = ['auto', 'low', 'medium', 'high'];
const VALID_AUTODROME_EXERCISES: AutodromeExerciseId[] = [
  'estakada',
  'parallel',
  'garage',
  'slalom',
  'turn3',
];
const VALID_CARS: CarModelId[] = [
  'sedan',
  'minivan',
  'crossover',
  'sport_sedan',
  'turon_gtr',
  'buxoro_v8',
  'registon_aero',
  'xiva_hyper4',
];
const VALID_WEATHERS: WeatherMode[] = ['sunny', 'night', 'rain', 'fog', 'snow'];
const VALID_ACHIEVEMENTS: AchievementId[] = [
  'clean_driver',
  'ped_friend',
  'yhq_scholar',
  'supercar_collector',
  'night_master',
];
const MAX_LEVEL = 80;
const FIRST_DRIVER_LEVEL = 11;

export function isLevelUnlocked(levelId: number, save: SaveData): boolean {
  if (levelId <= 10) return levelId <= save.unlockedLevel;
  return levelId <= save.unlockedDriverLevel;
}

export const DEFAULT_SAVE: SaveData = {
  schemaVersion: 7,
  unlockedLevel: 1,
  unlockedDriverLevel: FIRST_DRIVER_LEVEL,
  starsByLevel: {},
  bestScoreByLevel: {},
  coins: 50,
  xp: 0,
  unlockedCars: ['sedan'],
  selectedCar: 'sedan',
  selectedColor: 'white',
  paintFinish: 'metallic',
  rimStyle: 'classic',
  tintLevel: 'light',
  licensePlate: '01 A 777 AA',
  weather: 'sunny',
  muted: false,
  masterVolume: 0.8,
  transmissionMode: 'auto',
  rearviewMirror: false,
  graphicsQuality: 'auto',
  showFps: false,
  forceTouchControls: false,
  totalQuizzesAnswered: 0,
  totalQuizzesCorrect: 0,
  totalRunsCompleted: 0,
  totalCleanRuns: 0,
  totalPedestriansYielded: 0,
  totalNightRunsCompleted: 0,
  questProgress: {
    yield_peds: 0,
    quiz_correct: 0,
    night_finish: 0,
  },
  questClaimed: {
    yield_peds: false,
    quiz_correct: false,
    night_finish: false,
  },
  unlockedAchievements: [],
  driverTitleUz: 'Haydovchi #01',
  wrongQuizIds: [],
  passedTickets: [],
  theoryExamPassed: false,
  autodromePassed: false,
  autodromeCompletedExercises: [],
  bestExamScore: 0,
};

function mapLegacyCar(id: unknown): CarModelId | null {
  if (typeof id !== 'string') return null;
  if (VALID_CARS.includes(id as CarModelId)) return id as CarModelId;
  if (id === 'sport') return 'turon_gtr';
  return null;
}

export function sanitizeLicensePlate(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_SAVE.licensePlate;
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12);
  return cleaned.length >= 3 ? cleaned : DEFAULT_SAVE.licensePlate;
}

function sanitizeSave(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SAVE,
      starsByLevel: {},
      bestScoreByLevel: {},
      unlockedCars: ['sedan'],
      questProgress: { ...DEFAULT_SAVE.questProgress },
      questClaimed: { ...DEFAULT_SAVE.questClaimed },
      unlockedAchievements: [],
      wrongQuizIds: [],
      passedTickets: [],
      autodromeCompletedExercises: [],
    };
  }
  const obj = raw as Record<string, unknown>;
  const rawUnlocked = Number.isFinite(obj.unlockedLevel as number)
    ? Math.max(1, Math.min(MAX_LEVEL, Math.floor(obj.unlockedLevel as number)))
    : 1;
  const unlocked = Math.min(10, rawUnlocked);

  const rawDriverUnlocked = Number.isFinite(obj.unlockedDriverLevel as number)
    ? Math.floor(obj.unlockedDriverLevel as number)
    : FIRST_DRIVER_LEVEL;
  const unlockedDriverLevel = Math.max(
    FIRST_DRIVER_LEVEL,
    Math.min(MAX_LEVEL, Math.max(rawDriverUnlocked, rawUnlocked))
  );

  const selectedColor: CarColorId = VALID_COLORS.includes(obj.selectedColor as CarColorId)
    ? (obj.selectedColor as CarColorId)
    : 'white';

  const paintFinish: PaintFinishId = VALID_FINISHES.includes(obj.paintFinish as PaintFinishId)
    ? (obj.paintFinish as PaintFinishId)
    : 'metallic';

  const rimStyle: RimStyleId = VALID_RIMS.includes(obj.rimStyle as RimStyleId)
    ? (obj.rimStyle as RimStyleId)
    : 'classic';

  const tintLevel: TintLevelId = VALID_TINTS.includes(obj.tintLevel as TintLevelId)
    ? (obj.tintLevel as TintLevelId)
    : 'light';

  const transmissionMode: TransmissionMode = VALID_TRANSMISSIONS.includes(
    obj.transmissionMode as TransmissionMode
  )
    ? (obj.transmissionMode as TransmissionMode)
    : 'auto';

  const rawCars: CarModelId[] = Array.isArray(obj.unlockedCars)
    ? obj.unlockedCars.map(mapLegacyCar).filter((c): c is CarModelId => c !== null)
    : ['sedan'];
  if (!rawCars.includes('sedan')) rawCars.unshift('sedan');
  const unlockedCars: CarModelId[] = Array.from(new Set<CarModelId>(rawCars));

  const mappedSelected = mapLegacyCar(obj.selectedCar);
  const selectedCar: CarModelId =
    mappedSelected && unlockedCars.includes(mappedSelected) ? mappedSelected : 'sedan';

  const weather: WeatherMode = VALID_WEATHERS.includes(obj.weather as WeatherMode)
    ? (obj.weather as WeatherMode)
    : 'sunny';

  const coins = Number.isFinite(obj.coins as number)
    ? Math.max(0, Math.floor(obj.coins as number))
    : DEFAULT_SAVE.coins;

  const xp = Number.isFinite(obj.xp as number) ? Math.max(0, Math.floor(obj.xp as number)) : 0;

  const masterVolume = Number.isFinite(obj.masterVolume as number)
    ? Math.max(0, Math.min(1, Number(obj.masterVolume)))
    : DEFAULT_SAVE.masterVolume;

  const starsByLevel: Record<number, number> = {};
  if (obj.starsByLevel && typeof obj.starsByLevel === 'object') {
    for (const [k, v] of Object.entries(obj.starsByLevel as Record<string, unknown>)) {
      const lvl = Number(k);
      if (Number.isInteger(lvl) && lvl >= 1 && lvl <= MAX_LEVEL && Number.isFinite(v as number)) {
        starsByLevel[lvl] = Math.max(0, Math.min(3, Math.floor(v as number)));
      }
    }
  }

  const bestScoreByLevel: Record<number, number> = {};
  if (obj.bestScoreByLevel && typeof obj.bestScoreByLevel === 'object') {
    for (const [k, v] of Object.entries(obj.bestScoreByLevel as Record<string, unknown>)) {
      const lvl = Number(k);
      if (Number.isInteger(lvl) && lvl >= 1 && lvl <= MAX_LEVEL && Number.isFinite(v as number)) {
        bestScoreByLevel[lvl] = Math.max(0, Math.min(999, Math.floor(v as number)));
      }
    }
  }

  const rawQP = (obj.questProgress && typeof obj.questProgress === 'object'
    ? obj.questProgress
    : {}) as Record<string, unknown>;
  const rawQC = (obj.questClaimed && typeof obj.questClaimed === 'object'
    ? obj.questClaimed
    : {}) as Record<string, unknown>;

  const questProgress: Record<DailyQuestId, number> = {
    yield_peds: Number.isFinite(rawQP.yield_peds as number) ? Math.max(0, Math.floor(rawQP.yield_peds as number)) : 0,
    quiz_correct: Number.isFinite(rawQP.quiz_correct as number) ? Math.max(0, Math.floor(rawQP.quiz_correct as number)) : 0,
    night_finish: Number.isFinite(rawQP.night_finish as number) ? Math.max(0, Math.floor(rawQP.night_finish as number)) : 0,
  };
  const questClaimed: Record<DailyQuestId, boolean> = {
    yield_peds: Boolean(rawQC.yield_peds),
    quiz_correct: Boolean(rawQC.quiz_correct),
    night_finish: Boolean(rawQC.night_finish),
  };

  const unlockedAchievements: AchievementId[] = Array.isArray(obj.unlockedAchievements)
    ? Array.from(
        new Set(
          obj.unlockedAchievements.filter((a): a is AchievementId =>
            VALID_ACHIEVEMENTS.includes(a as AchievementId)
          )
        )
      )
    : [];

  const wrongQuizIds: string[] = Array.isArray(obj.wrongQuizIds)
    ? Array.from(
        new Set(
          obj.wrongQuizIds
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
            .slice(0, 200)
        )
      )
    : [];

  const passedTickets: number[] = Array.isArray(obj.passedTickets)
    ? Array.from(
        new Set(
          obj.passedTickets.filter(
            (n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 20
          )
        )
      ).sort((a, b) => a - b)
    : [];

  const autodromeCompletedExercises: AutodromeExerciseId[] = Array.isArray(
    obj.autodromeCompletedExercises
  )
    ? Array.from(
        new Set(
          obj.autodromeCompletedExercises.filter((ex): ex is AutodromeExerciseId =>
            VALID_AUTODROME_EXERCISES.includes(ex as AutodromeExerciseId)
          )
        )
      )
    : [];

  return {
    schemaVersion: 7,
    unlockedLevel: unlocked,
    unlockedDriverLevel,
    starsByLevel,
    bestScoreByLevel,
    coins,
    xp,
    unlockedCars,
    selectedCar,
    selectedColor,
    paintFinish,
    rimStyle,
    tintLevel,
    licensePlate: sanitizeLicensePlate(obj.licensePlate),
    weather,
    muted: Boolean(obj.muted),
    masterVolume,
    transmissionMode,
    rearviewMirror: Boolean(obj.rearviewMirror),
    graphicsQuality: VALID_QUALITIES.includes(obj.graphicsQuality as GraphicsQuality)
      ? (obj.graphicsQuality as GraphicsQuality)
      : 'auto',
    showFps: Boolean(obj.showFps),
    forceTouchControls: Boolean(obj.forceTouchControls),
    totalQuizzesAnswered: Number.isFinite(obj.totalQuizzesAnswered as number)
      ? Math.max(0, Math.floor(obj.totalQuizzesAnswered as number))
      : 0,
    totalQuizzesCorrect: Number.isFinite(obj.totalQuizzesCorrect as number)
      ? Math.max(0, Math.floor(obj.totalQuizzesCorrect as number))
      : 0,
    totalRunsCompleted: Number.isFinite(obj.totalRunsCompleted as number)
      ? Math.max(0, Math.floor(obj.totalRunsCompleted as number))
      : 0,
    totalCleanRuns: Number.isFinite(obj.totalCleanRuns as number)
      ? Math.max(0, Math.floor(obj.totalCleanRuns as number))
      : 0,
    totalPedestriansYielded: Number.isFinite(obj.totalPedestriansYielded as number)
      ? Math.max(0, Math.floor(obj.totalPedestriansYielded as number))
      : 0,
    totalNightRunsCompleted: Number.isFinite(obj.totalNightRunsCompleted as number)
      ? Math.max(0, Math.floor(obj.totalNightRunsCompleted as number))
      : 0,
    questProgress,
    questClaimed,
    unlockedAchievements,
    driverTitleUz:
      typeof obj.driverTitleUz === 'string' && obj.driverTitleUz.trim().length > 0
        ? obj.driverTitleUz.trim().slice(0, 24)
        : DEFAULT_SAVE.driverTitleUz,
    wrongQuizIds,
    passedTickets,
    theoryExamPassed: Boolean(obj.theoryExamPassed),
    autodromePassed: Boolean(obj.autodromePassed),
    autodromeCompletedExercises,
    bestExamScore: Number.isFinite(obj.bestExamScore as number)
      ? Math.max(0, Math.min(100, Math.floor(obj.bestExamScore as number)))
      : 0,
  };
}

export async function loadSaveData(): Promise<SaveData> {
  const storage = window.pillowfort?.storage;
  if (storage?.get) {
    try {
      const loaded = await Promise.race([
        storage.get<unknown>(STORAGE_KEY, null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 800)),
      ]);
      return sanitizeSave(loaded);
    } catch {
      return sanitizeSave(null);
    }
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) return sanitizeSave(JSON.parse(raw));
  } catch {
    const mem = memoryFallback.get(STORAGE_KEY);
    if (mem) return sanitizeSave(JSON.parse(mem));
  }
  return sanitizeSave(null);
}

export function persistSaveData(data: SaveData): void {
  const storage = window.pillowfort?.storage;
  if (storage?.set) {
    storage.set(STORAGE_KEY, data).catch(() => {});
    return;
  }
  const encoded = JSON.stringify(data);
  try {
    window.localStorage.setItem(STORAGE_KEY, encoded);
  } catch {
    memoryFallback.set(STORAGE_KEY, encoded);
  }
}

export function registerAutoSave(getSave: () => SaveData): () => void {
  const storage = window.pillowfort?.storage;
  if (storage?.onAutoSave) {
    return storage.onAutoSave(() => ({ [STORAGE_KEY]: getSave() }), { intervalMs: 12000 });
  }
  return () => {};
}
