export type ScreenState =
  | 'title'
  | 'levels'
  | 'garage'
  | 'encyclopedia'
  | 'prava'
  | 'license'
  | 'achievements'
  | 'settings'
  | 'playing'
  | 'paused'
  | 'quiz'
  | 'summary';

export type CameraMode = 'third' | 'cockpit' | 'hood' | 'top';

export type WeatherMode = 'sunny' | 'night' | 'rain' | 'fog' | 'snow';

export type GameMode = 'career' | 'freeroam' | 'autodrome';

export type LevelMode = 'pedestrian' | 'driver' | 'hybrid';

export type ActiveAvatarMode = 'pedestrian' | 'car';

export type PedCameraMode = 'third' | 'first';

export type GearState = 'P' | 'R' | 'N' | 'D';

export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high';

export type QuizTopic =
  | 'signs'
  | 'intersections'
  | 'lights_officer'
  | 'speed_overtaking'
  | 'pedestrians'
  | 'first_aid_tech';

export type AutodromeExerciseId = 'estakada' | 'parallel' | 'garage' | 'slalom' | 'turn3';

export type PravaExamMode = 'official' | 'ticket' | 'topic' | 'mistakes';

export type TransmissionMode = 'auto' | 'realistic';

export type CarColorId = 'white' | 'black' | 'silver' | 'blue' | 'red' | 'amber' | 'emerald';

export type PaintFinishId = 'metallic' | 'matte' | 'pearl';

export type RimStyleId = 'classic' | 'sport' | 'gold' | 'carbon';

export type TintLevelId = 'none' | 'light' | 'dark' | 'limo';

export interface CarColorOption {
  id: CarColorId;
  nameUz: string;
  hex: number;
  cssHex: string;
  roughness: number;
  metalness: number;
}

export const CAR_COLORS: CarColorOption[] = [
  { id: 'white', nameUz: 'Oq', hex: 0xdce2ea, cssHex: '#f4f6f9', roughness: 0.25, metalness: 0.55 },
  { id: 'black', nameUz: 'Qora', hex: 0x161a22, cssHex: '#161a22', roughness: 0.16, metalness: 0.42 },
  { id: 'silver', nameUz: 'Kumush', hex: 0xb8c3cf, cssHex: '#b8c3cf', roughness: 0.22, metalness: 0.62 },
  { id: 'blue', nameUz: 'Ko‘k', hex: 0x1d4ed8, cssHex: '#1d4ed8', roughness: 0.18, metalness: 0.45 },
  { id: 'red', nameUz: 'Qizil', hex: 0xdc2626, cssHex: '#dc2626', roughness: 0.18, metalness: 0.4 },
  { id: 'amber', nameUz: 'Oltin', hex: 0xf59e0b, cssHex: '#f59e0b', roughness: 0.2, metalness: 0.55 },
  { id: 'emerald', nameUz: 'Zumrad', hex: 0x059669, cssHex: '#059669', roughness: 0.18, metalness: 0.48 },
];

export interface PaintFinishOption {
  id: PaintFinishId;
  nameUz: string;
}

export const PAINT_FINISHES: PaintFinishOption[] = [
  { id: 'metallic', nameUz: 'Metallik' },
  { id: 'matte', nameUz: 'Matoviy' },
  { id: 'pearl', nameUz: 'Perlamutr' },
];

export interface RimStyleOption {
  id: RimStyleId;
  nameUz: string;
  colorHex: number;
  metalness: number;
  roughness: number;
}

export const RIM_STYLES: RimStyleOption[] = [
  { id: 'classic', nameUz: 'Kumush', colorHex: 0xdbe3ec, metalness: 0.85, roughness: 0.22 },
  { id: 'sport', nameUz: 'Qora Sport', colorHex: 0x1e293b, metalness: 0.72, roughness: 0.26 },
  { id: 'gold', nameUz: 'Oltin', colorHex: 0xeab308, metalness: 0.9, roughness: 0.2 },
  { id: 'carbon', nameUz: 'Karbon', colorHex: 0x334155, metalness: 0.45, roughness: 0.35 },
];

export interface TintLevelOption {
  id: TintLevelId;
  nameUz: string;
  opacity: number;
  colorHex: number;
}

export const TINT_LEVELS: TintLevelOption[] = [
  { id: 'none', nameUz: 'Ochiq (0%)', opacity: 0.42, colorHex: 0x93c5fd },
  { id: 'light', nameUz: 'Yengil (35%)', opacity: 0.64, colorHex: 0x334155 },
  { id: 'dark', nameUz: 'To‘q (70%)', opacity: 0.82, colorHex: 0x111827 },
  { id: 'limo', nameUz: 'Qora (95%)', opacity: 0.95, colorHex: 0x05070c },
];

export type CarModelId =
  | 'sedan'
  | 'minivan'
  | 'crossover'
  | 'sport_sedan'
  | 'turon_gtr'
  | 'buxoro_v8'
  | 'registon_aero'
  | 'xiva_hyper4';

export type CarArchetype = 'sedan' | 'minivan' | 'crossover' | 'sport' | 'supercar' | 'hypercar';

export interface CarModelOption {
  id: CarModelId;
  nameUz: string;
  descUz: string;
  archetype: CarArchetype;
  /** Preferred custom GLB filenames searched in public/models/ before assets/models/ and procedural fallback */
  glbCandidates: string[];
  targetLength: number;
  targetWidth: number;
  price: number;
  maxForwardMs: number;
  accel: number;
  brakeDecel: number;
  maxSteer: number;
  wheelbase: number;
  statSpeed: number; // 1..100
  statAccel: number; // 1..100
  statHandling: number; // 1..100
}

export const CAR_MODELS: CarModelOption[] = [
  {
    id: 'sedan',
    nameUz: 'Chevrolet Cobalt',
    descUz: 'O‘zbekiston ko‘chalari uchun eng qulay va muvozanatli shahar sedani.',
    archetype: 'sedan',
    glbCandidates: ['cobalt.glb', 'sedan.glb'],
    targetLength: 4.48,
    targetWidth: 1.84,
    price: 0,
    maxForwardMs: 28.5,
    accel: 9.8,
    brakeDecel: 18.5,
    maxSteer: 0.56,
    wheelbase: 2.66,
    statSpeed: 72,
    statAccel: 70,
    statHandling: 82,
  },
  {
    id: 'minivan',
    nameUz: 'Chevrolet Damas',
    descUz: 'Ixcham va keng ko‘rinishli shahar mikroavtobusi — tor ko‘chalarda juda qulay.',
    archetype: 'minivan',
    glbCandidates: ['damas.glb', 'minivan.glb'],
    targetLength: 4.15,
    targetWidth: 1.72,
    price: 90,
    maxForwardMs: 25.5,
    accel: 8.6,
    brakeDecel: 17.5,
    maxSteer: 0.6,
    wheelbase: 2.48,
    statSpeed: 64,
    statAccel: 65,
    statHandling: 86,
  },
  {
    id: 'crossover',
    nameUz: 'Chevrolet Tracker',
    descUz: 'Yuqori klirensli zamonaviy shahar krossoveri — yomg‘ir va qorda barqaror.',
    archetype: 'crossover',
    glbCandidates: ['tracker.glb', 'crossover.glb'],
    targetLength: 4.52,
    targetWidth: 1.9,
    price: 130,
    maxForwardMs: 29.5,
    accel: 10.6,
    brakeDecel: 19.5,
    maxSteer: 0.57,
    wheelbase: 2.72,
    statSpeed: 80,
    statAccel: 78,
    statHandling: 85,
  },
  {
    id: 'sport_sedan',
    nameUz: 'Chevrolet Gentra',
    descUz: 'Dinamik va yumshoq shahar biznes-sedani — aniq rul va ishonchli tormoz.',
    archetype: 'sport',
    glbCandidates: ['gentra.glb', 'malibu.glb', 'sport_sedan.glb'],
    targetLength: 4.56,
    targetWidth: 1.88,
    price: 180,
    maxForwardMs: 30.8,
    accel: 11.6,
    brakeDecel: 21.0,
    maxSteer: 0.58,
    wheelbase: 2.72,
    statSpeed: 88,
    statAccel: 86,
    statHandling: 89,
  },
  {
    id: 'turon_gtr',
    nameUz: 'Ferrari Daytona SP3',
    descUz: 'Past profilli italyan trek superkari — o‘tkir burilish va kuchli tormoz.',
    archetype: 'supercar',
    glbCandidates: ['ferrari_sp3.glb', 'turon_gtr.glb'],
    targetLength: 4.62,
    targetWidth: 1.98,
    price: 240,
    maxForwardMs: 31.5,
    accel: 12.2,
    brakeDecel: 22.0,
    maxSteer: 0.59,
    wheelbase: 2.74,
    statSpeed: 93,
    statAccel: 91,
    statHandling: 90,
  },
  {
    id: 'buxoro_v8',
    nameUz: 'Franknstein V8',
    descUz: 'Futuristik qirrali dizayn va kuchli V8 dvigatelli eksklyuziv konsept-kar.',
    archetype: 'supercar',
    glbCandidates: ['franknstein.glb', 'buxoro_v8.glb'],
    targetLength: 4.55,
    targetWidth: 1.96,
    price: 320,
    maxForwardMs: 32.2,
    accel: 12.8,
    brakeDecel: 22.5,
    maxSteer: 0.6,
    wheelbase: 2.74,
    statSpeed: 95,
    statAccel: 94,
    statHandling: 92,
  },
  {
    id: 'registon_aero',
    nameUz: 'Corvette Stingray',
    descUz: 'Aerodinamik GT spoylerli va keng kuzovli afsonaviy sport kupesi.',
    archetype: 'supercar',
    glbCandidates: ['corvette.glb', 'registon_aero.glb'],
    targetLength: 4.6,
    targetWidth: 1.95,
    price: 420,
    maxForwardMs: 32.8,
    accel: 13.0,
    brakeDecel: 23.0,
    maxSteer: 0.61,
    wheelbase: 2.74,
    statSpeed: 96,
    statAccel: 95,
    statHandling: 94,
  },
  {
    id: 'xiva_hyper4',
    nameUz: 'Koenigsegg Gemera',
    descUz: '4 o‘rinli hashamatli megakar — eng yuqori barqarorlik va maksimal tezlik.',
    archetype: 'hypercar',
    glbCandidates: ['gemera.glb', 'xiva_hyper4.glb'],
    targetLength: 4.72,
    targetWidth: 1.99,
    price: 550,
    maxForwardMs: 34.0,
    accel: 13.8,
    brakeDecel: 24.0,
    maxSteer: 0.6,
    wheelbase: 2.86,
    statSpeed: 99,
    statAccel: 98,
    statHandling: 96,
  },
];

export type DailyQuestId = 'yield_peds' | 'quiz_correct' | 'night_finish';

export interface DailyQuestDef {
  id: DailyQuestId;
  titleUz: string;
  target: number;
  rewardCoins: number;
  rewardXp: number;
  icon: string;
}

export const DAILY_QUESTS: DailyQuestDef[] = [
  {
    id: 'yield_peds',
    titleUz: '5 ta piyodaga to‘g‘ri yo‘l bering',
    target: 5,
    rewardCoins: 80,
    rewardXp: 50,
    icon: '🚶',
  },
  {
    id: 'quiz_correct',
    titleUz: '3 ta savolga xatosiz javob bering',
    target: 3,
    rewardCoins: 70,
    rewardXp: 40,
    icon: '❓',
  },
  {
    id: 'night_finish',
    titleUz: 'Kechki shaharda 1 ta bosqichni tugating',
    target: 1,
    rewardCoins: 100,
    rewardXp: 60,
    icon: '🌙',
  },
];

export type AchievementId =
  | 'clean_driver'
  | 'ped_friend'
  | 'yhq_scholar'
  | 'supercar_collector'
  | 'night_master';

export interface AchievementDef {
  id: AchievementId;
  titleUz: string;
  descUz: string;
  icon: string;
  rewardCoins: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'clean_driver',
    titleUz: 'Qoidabuzarsiz Haydovchi',
    descUz: 'Istalgan bosqichni birorta ham xatosiz yakunlang.',
    icon: '🛡️',
    rewardCoins: 60,
  },
  {
    id: 'ped_friend',
    titleUz: 'Piyodalar Do‘sti',
    descUz: 'Jami 5 nafar piyodaga o‘tish joyida to‘g‘ri yo‘l bering.',
    icon: '🤝',
    rewardCoins: 75,
  },
  {
    id: 'yhq_scholar',
    titleUz: 'YHQ Bilimdoni',
    descUz: '5 ta YHQ test savoliga to‘g‘ri javob bering.',
    icon: '🎓',
    rewardCoins: 80,
  },
  {
    id: 'supercar_collector',
    titleUz: 'Superkar Kolleksioneri',
    descUz: 'Garajda kamida 3 ta avtomobilni oching.',
    icon: '🏎️',
    rewardCoins: 120,
  },
  {
    id: 'night_master',
    titleUz: 'Tungi Usta',
    descUz: 'Tungi shahar bosqichini muvaffaqiyatli yakunlang.',
    icon: '✨',
    rewardCoins: 100,
  },
];

export type SignCategory =
  | 'warning'
  | 'priority'
  | 'prohibitory'
  | 'mandatory'
  | 'info'
  | 'service'
  | 'additional';

export type SignType =
  // 1-guruh: Ogohlantiruvchi (15 ta)
  | 'pedestrian_warn'
  | 'school'
  | 'dangerous_turn'
  | 'railway_crossing'
  | 'railway_no_barrier'
  | 'roundabout_warn'
  | 'slippery_road'
  | 'roadworks'
  | 'traffic_light'
  | 'intersection_warn'
  | 'steep_descent'
  | 'steep_ascent'
  | 'uneven_road'
  | 'cyclist_crossing'
  | 'animals_crossing'
  // 2-guruh: Imtiyoz (7 ta)
  | 'main_road'
  | 'end_main_road'
  | 'side_road_cross'
  | 'give_way'
  | 'stop'
  | 'oncoming_priority'
  | 'priority_over_oncoming'
  // 3-guruh: Taqiqlovchi (21 ta)
  | 'no_entry'
  | 'no_driving'
  | 'no_trucks'
  | 'no_pedestrians'
  | 'no_right_turn'
  | 'no_left_turn'
  | 'no_uturn'
  | 'no_overtaking'
  | 'end_no_overtaking'
  | 'speed_20'
  | 'speed_30'
  | 'speed_50'
  | 'speed_60'
  | 'speed_70'
  | 'speed_90'
  | 'speed_100'
  | 'end_speed_limit'
  | 'no_horn'
  | 'no_stopping'
  | 'no_parking'
  | 'end_all_restrictions'
  // 4-guruh: Buyuruvchi (10 ta)
  | 'straight_only'
  | 'turn_right'
  | 'turn_left'
  | 'straight_or_right'
  | 'straight_or_left'
  | 'keep_right'
  | 'roundabout'
  | 'bike_path'
  | 'pedestrian_path'
  | 'min_speed_50'
  // 5-guruh: Axborot-ishora (10 ta)
  | 'highway'
  | 'end_highway'
  | 'one_way'
  | 'end_one_way'
  | 'bus_lane'
  | 'uturn_place'
  | 'pedestrian'
  | 'underpass'
  | 'parking'
  | 'residential_zone'
  // 6-guruh: Servis (8 ta)
  | 'first_aid'
  | 'gas_station'
  | 'hospital'
  | 'auto_service'
  | 'car_wash'
  | 'food_point'
  | 'hotel'
  | 'rest_area'
  // 7-guruh: Qo'shimcha axborot (8 ta)
  | 'distance_100m'
  | 'distance_300m'
  | 'direction_right'
  | 'main_road_dir'
  | 'blind_pedestrians'
  | 'wet_road'
  | 'disabled_access'
  | 'photo_radar';

export interface SignDefinition {
  id: SignType;
  type: SignType;
  code: string;
  nameUz: string;
  descriptionUz: string;
  ruleUz: string;
  speechUz: string;
  category: SignCategory;
  categoryUz: string;
  imagePath: string;
}

export interface QuizQuestion {
  id: string;
  signType?: SignType;
  signImage?: string;
  topic?: QuizTopic;
  questionUz: string;
  options: string[];
  correctIndex: number;
  explanationUz: string;
}

export interface QuizOrbDef {
  id: string;
  x: number;
  z: number;
  signType?: SignType;
}

export type CenterLineStyle = 'dashed' | 'solid' | 'double_solid' | 'none';

export interface RoadSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  oneWay?: boolean;
  centerLine?: CenterLineStyle;
  busLane?: boolean;
}

export interface RoundaboutDef {
  cx: number;
  cz: number;
  innerRadius: number;
  outerRadius: number;
}

export interface SignPlacement {
  id: string;
  type: SignType;
  x: number;
  z: number;
  rotY: number;
  zoneRadius?: number;
}

export interface TrafficLightDef {
  id: string;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  poleX: number;
  poleZ: number;
  cycleOffset: number;
  greenDur: number;
  yellowDur: number;
  redDur: number;
  hasGreenArrow?: boolean;
}

export interface CrosswalkDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  roadWidth: number;
  pedestrianCount: number;
  linkedLightId?: string;
  isSchoolZone?: boolean;
}

export interface StopZoneDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  requiredHoldSec: number;
  kind: 'stop' | 'give_way';
}

export interface TurnZoneDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  expectedSignal: 'left' | 'right';
  labelUz: string;
}

export interface NoEntryZoneDef {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface SpeedZoneDef {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  limitKmh: number;
  minKmh?: number;
}

export interface CheckpointDef {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface RailwayCrossingDef {
  id: string;
  x: number;
  z: number;
  roadWidth: number;
  rotY: number;
  cycleOffset: number;
  closedDur: number;
  openDur: number;
}

export interface ParkingZoneDef {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  allowed: boolean;
  labelUz?: string;
}

export interface NoOvertakingZoneDef {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  legalLaneX: number;
  laneHalfW: number;
}

export interface SolidLineZoneDef {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  lineX: number;
  doubleLine?: boolean;
}

export interface TrafficOfficerDef {
  id: string;
  x: number;
  z: number;
  stopLineZ: number;
  cycleOffset: number;
}

export interface EmergencyPathDef {
  waypoints: Array<{ x: number; z: number }>;
  speed: number;
  kind: 'ambulance' | 'fire';
  triggerDelaySec?: number;
}

export interface ServiceStationDef {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  labelUz: string;
}

export interface NpcPathDef {
  waypoints: Array<{ x: number; z: number }>;
  speed: number;
  colorHex: number;
  loop?: boolean;
  isBus?: boolean;
}

export interface PedestrianLightDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  cycleOffset: number;
  greenDur: number;
  redDur: number;
  crosswalkId?: string;
}

export interface SidewalkRailingDef {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

export interface ParkedHazardDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
  kind: 'bus' | 'car';
  colorHex: number;
}

export interface ProhibitedPedZoneDef {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
}

export interface EnterCarZoneDef {
  x: number;
  z: number;
  rotY: number;
  radius: number;
}

export interface ChapterInfo {
  id: number;
  titleUz: string;
  subtitleUz: string;
  startLevel: number;
  endLevel: number;
  modeTag?: LevelMode;
}

export interface LevelConfig {
  id: number;
  chapter: number;
  levelMode?: LevelMode;
  titleUz: string;
  subtitleUz: string;
  objectiveUz: string;
  isNight: boolean;
  isRain?: boolean;
  isFog?: boolean;
  isSnow?: boolean;
  isFreeRoam?: boolean;
  zeroMistake?: boolean;
  timeLimitSec?: number;
  hideGps?: boolean;
  theoryExamCount?: number;
  fuelStart?: number;
  defaultSpeedLimit: number;
  spawn: { x: number; z: number; rotY: number };
  pedestrianSpawn?: { x: number; z: number; rotY: number };
  finish: { x: number; z: number; radius: number };
  gpsWaypoints?: Array<{ x: number; z: number }>;
  checkpoints?: CheckpointDef[];
  roads: RoadSegment[];
  roundabout?: RoundaboutDef;
  signs: SignPlacement[];
  trafficLights: TrafficLightDef[];
  pedestrianLights?: PedestrianLightDef[];
  crosswalks: CrosswalkDef[];
  stopZones: StopZoneDef[];
  turnZones: TurnZoneDef[];
  noEntryZones: NoEntryZoneDef[];
  speedZones: SpeedZoneDef[];
  railwayCrossings?: RailwayCrossingDef[];
  parkingZones?: ParkingZoneDef[];
  noOvertakingZones?: NoOvertakingZoneDef[];
  solidLineZones?: SolidLineZoneDef[];
  trafficOfficers?: TrafficOfficerDef[];
  emergencyPaths?: EmergencyPathDef[];
  serviceStations?: ServiceStationDef[];
  railings?: SidewalkRailingDef[];
  parkedHazards?: ParkedHazardDef[];
  prohibitedPedZones?: ProhibitedPedZoneDef[];
  enterCarZone?: EnterCarZoneDef;
  requireLookBothWays?: boolean;
  requireVestAtNight?: boolean;
  warnRunningOnCrosswalk?: boolean;
  isResidentialZone?: boolean;
  quizOrbs: QuizOrbDef[];
  npcPaths: NpcPathDef[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export interface ViolationRecord {
  id: string;
  messageUz: string;
  lawNoteUz: string;
  penalty: number;
  instantFail?: boolean;
  time: number;
}

export interface SaveData {
  schemaVersion: number;
  unlockedLevel: number;
  unlockedDriverLevel: number;
  starsByLevel: Record<number, number>;
  bestScoreByLevel: Record<number, number>;
  coins: number;
  xp: number;
  unlockedCars: CarModelId[];
  selectedCar: CarModelId;
  selectedColor: CarColorId;
  paintFinish: PaintFinishId;
  rimStyle: RimStyleId;
  tintLevel: TintLevelId;
  licensePlate: string;
  weather: WeatherMode;
  muted: boolean;
  masterVolume: number;
  transmissionMode: TransmissionMode;
  rearviewMirror: boolean;
  graphicsQuality: GraphicsQuality;
  showFps: boolean;
  forceTouchControls: boolean;
  totalQuizzesAnswered: number;
  totalQuizzesCorrect: number;
  totalRunsCompleted: number;
  totalCleanRuns: number;
  totalPedestriansYielded: number;
  totalNightRunsCompleted: number;
  questProgress: Record<DailyQuestId, number>;
  questClaimed: Record<DailyQuestId, boolean>;
  unlockedAchievements: AchievementId[];
  driverTitleUz: string;
  wrongQuizIds: string[];
  passedTickets: number[];
  theoryExamPassed: boolean;
  autodromePassed: boolean;
  autodromeCompletedExercises: AutodromeExerciseId[];
  bestExamScore: number;
}

export interface GameHandle {
  state: {
    screen: string;
    mode: GameMode;
    levelId: number;
    chapter: number;
    score: number;
    smoothnessScore: number;
    hearts: number;
    coins: number;
    xp: number;
    streak: number;
    weather: WeatherMode;
    selectedCar: CarModelId;
    lives: number;
    speedKmh: number;
    speedLimit: number;
    gear: GearState;
    transmissionMode: TransmissionMode;
    wipersOn: boolean;
    signal: 'none' | 'left' | 'right';
    hazardOn: boolean;
    headlightsOn: boolean;
    seatbeltOn: boolean;
    rearviewMirror: boolean;
    fuel: number;
    cameraMode: CameraMode;
    player: { x: number; y: number; z: number; rotY: number };
    finish: { x: number; z: number };
    checkpointIndex: number;
    checkpointTotal: number;
    violations: number;
    stars: number;
    offRoad: boolean;
    avatarMode?: ActiveAvatarMode;
    levelMode?: LevelMode;
    vestOn?: boolean;
    lookedLeft?: boolean;
    lookedRight?: boolean;
    nearEnterCar?: boolean;
  };
  sim(seconds: number): void;
  startLevel(levelId: number): void;
  startFreeRoam(): void;
  startAutodrome?(exercise?: AutodromeExerciseId | 'all'): void;
  teleportToFinish(): void;
  pause(): void;
  resume(): void;
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T = unknown>(key: string, defaultValue?: T): Promise<T>;
        set(key: string, value: unknown): Promise<void>;
        delete(key: string): Promise<void>;
        onAutoSave?(
          provider: () => Record<string, unknown>,
          options?: { intervalMs?: number }
        ): () => void;
      };
      gamepad?: {
        setControls?(controls: unknown): void;
      };
    };
  }
}
