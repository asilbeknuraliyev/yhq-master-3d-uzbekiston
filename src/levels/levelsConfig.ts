import {
  CenterLineStyle,
  ChapterInfo,
  CheckpointDef,
  CrosswalkDef,
  EmergencyPathDef,
  LevelConfig,
  NoEntryZoneDef,
  NoOvertakingZoneDef,
  NpcPathDef,
  ParkingZoneDef,
  QuizOrbDef,
  RailwayCrossingDef,
  RoadSegment,
  RoundaboutDef,
  ServiceStationDef,
  SignPlacement,
  SignType,
  SolidLineZoneDef,
  SpeedZoneDef,
  StopZoneDef,
  TrafficLightDef,
  TrafficOfficerDef,
  TurnZoneDef,
} from '../types';

export const CHAPTERS: ChapterInfo[] = [
  {
    id: 1,
    titleUz: '1-BOB: BOSHLANG‘ICH HAYDOVCHILIK',
    subtitleUz: 'Asosiy boshqaruv, chiziqlar, svetofor, piyodalar va parkovka',
    startLevel: 1,
    endLevel: 10,
  },
  {
    id: 2,
    titleUz: '2-BOB: SHAHAR HARAKATI VA CHORRAHALAR',
    subtitleUz: 'Imtiyoz, aylanma harakat, avtobus yo‘lagi va markaziy ko‘chalar',
    startLevel: 11,
    endLevel: 20,
  },
  {
    id: 3,
    titleUz: '3-BOB: MURAKKAB BELGILAR VA XAVFLI HUDUDLAR',
    subtitleUz: 'Temir yo‘l, tez yordam, YPX tartibga soluvchi va xavfli hududlar',
    startLevel: 21,
    endLevel: 30,
  },
  {
    id: 4,
    titleUz: '4-BOB: EKSTREMAL OB-HAVO VA TUNGI HAYDOVCHILIK',
    subtitleUz: 'Tun, yomg‘ir, tuman, qor-muzlama, avtomagistral va AYOQSH',
    startLevel: 31,
    endLevel: 40,
  },
  {
    id: 5,
    titleUz: '5-BOB: PROFESSIONAL HAYDOVCHI VA KATTA PRAVA IMTIHONI',
    subtitleUz: 'Yuqori qiyinlik, xatosiz sinov, 20 savolli test va PRAVA finali',
    startLevel: 41,
    endLevel: 50,
  },
];

type LayoutArchetype =
  | 'straight'
  | 's_turn'
  | 'detour'
  | 'roundabout'
  | 'highway'
  | 'city_exam';

interface LevelBlueprint {
  id: number;
  chapter: number;
  titleUz: string;
  subtitleUz: string;
  objectiveUz: string;
  layout: LayoutArchetype;
  length?: number;
  defaultSpeedLimit: number;
  minSpeedKmh?: number;
  centerLine?: CenterLineStyle;
  oneWay?: boolean;
  busLane?: boolean;
  isNight?: boolean;
  isRain?: boolean;
  isFog?: boolean;
  isSnow?: boolean;
  zeroMistake?: boolean;
  timeLimitSec?: number;
  hideGps?: boolean;
  theoryExamCount?: number;
  fuelStart?: number;
  signTypes: SignType[];
  trafficLightCount?: number;
  hasGreenArrow?: boolean;
  crosswalkCount?: number;
  isSchoolZone?: boolean;
  stopSignCount?: number;
  giveWayCount?: number;
  hasRailway?: boolean;
  hasParkingGoal?: boolean;
  hasNoStopping?: boolean;
  hasNoOvertaking?: boolean;
  hasSolidLineCheck?: boolean;
  hasOfficer?: boolean;
  hasEmergency?: 'ambulance' | 'fire';
  hasServiceStation?: boolean;
  npcDensity?: number; // 1..5
  hasSlowPaceCar?: boolean;
  hasBusNpc?: boolean;
  quizSigns?: SignType[];
}

const NPC_COLORS = [0x3b82f6, 0xef4444, 0x10b981, 0xf59e0b, 0x8b5cf6, 0x06b6d4, 0xf97316];

function buildLevelFromBlueprint(bp: LevelBlueprint): LevelConfig {
  const len = bp.length ?? 220;
  const centerLine: CenterLineStyle = bp.centerLine ?? 'dashed';
  const roads: RoadSegment[] = [];
  const signs: SignPlacement[] = [];
  const trafficLights: TrafficLightDef[] = [];
  const crosswalks: CrosswalkDef[] = [];
  const stopZones: StopZoneDef[] = [];
  const turnZones: TurnZoneDef[] = [];
  const noEntryZones: NoEntryZoneDef[] = [];
  const speedZones: SpeedZoneDef[] = [];
  const checkpoints: CheckpointDef[] = [];
  const railwayCrossings: RailwayCrossingDef[] = [];
  const parkingZones: ParkingZoneDef[] = [];
  const noOvertakingZones: NoOvertakingZoneDef[] = [];
  const solidLineZones: SolidLineZoneDef[] = [];
  const trafficOfficers: TrafficOfficerDef[] = [];
  const emergencyPaths: EmergencyPathDef[] = [];
  const serviceStations: ServiceStationDef[] = [];
  const quizOrbs: QuizOrbDef[] = [];
  const npcPaths: NpcPathDef[] = [];
  let roundabout: RoundaboutDef | undefined;
  let gpsWaypoints: Array<{ x: number; z: number }> | undefined;

  const spawn = { x: 2.5, z: 0, rotY: 0 };
  let finish = { x: 2.5, z: -len + 22, radius: 5.5 };
  let bounds = { minX: -58, maxX: 58, minZ: -len - 18, maxZ: 30 };

  // 1. Construct Road Geometry by Archetype
  if (bp.layout === 'straight' || bp.layout === 'highway') {
    const roadW = bp.layout === 'highway' ? 14 : 10;
    roads.push({
      x1: 0,
      z1: 22,
      x2: 0,
      z2: -len,
      width: roadW,
      oneWay: bp.oneWay,
      centerLine: bp.layout === 'highway' ? 'double_solid' : centerLine,
      busLane: bp.busLane,
    });
    if (bp.layout !== 'highway') {
      const crossCount = len >= 230 ? 3 : 2;
      for (let i = 1; i <= crossCount; i++) {
        const cz = -Math.round((len * i) / (crossCount + 1));
        roads.push({ x1: -50, z1: cz, x2: 50, z2: cz, width: 10, centerLine: 'dashed' });
      }
    }
    checkpoints.push(
      { id: `l${bp.id}_cp1`, x: 2.5, z: -Math.round(len * 0.34), radius: 6.8 },
      { id: `l${bp.id}_cp2`, x: 2.5, z: -Math.round(len * 0.68), radius: 6.8 }
    );
    speedZones.push({
      x: 0,
      z: -len / 2,
      halfW: 42,
      halfD: len / 2 + 15,
      limitKmh: bp.defaultSpeedLimit,
      minKmh: bp.minSpeedKmh,
    });
  } else if (bp.layout === 's_turn') {
    roads.push(
      { x1: 0, z1: 20, x2: 0, z2: -76, width: 10, centerLine },
      { x1: -5, z1: -70, x2: 76, z2: -70, width: 10, centerLine },
      { x1: 70, z1: -65, x2: 70, z2: -165, width: 10, centerLine }
    );
    finish = { x: 72.5, z: -145, radius: 5.5 };
    gpsWaypoints = [
      { x: 2.5, z: -67.5 },
      { x: 70, z: -67.5 },
    ];
    checkpoints.push(
      { id: `l${bp.id}_cp1`, x: 2.5, z: -67.5, radius: 7.5 },
      { id: `l${bp.id}_cp2`, x: 38, z: -67.5, radius: 6.8 },
      { id: `l${bp.id}_cp3`, x: 72.5, z: -92, radius: 7.2 }
    );
    turnZones.push(
      { id: `l${bp.id}_t1`, x: 2.5, z: -68, radius: 9.5, expectedSignal: 'right', labelUz: 'O‘ngga burilish (E)' },
      { id: `l${bp.id}_t2`, x: 68, z: -67.5, radius: 9.5, expectedSignal: 'left', labelUz: 'Chapga burilish (Q)' }
    );
    speedZones.push({ x: 35, z: -75, halfW: 65, halfD: 110, limitKmh: bp.defaultSpeedLimit, minKmh: bp.minSpeedKmh });
    bounds = { minX: -28, maxX: 98, minZ: -178, maxZ: 30 };
  } else if (bp.layout === 'detour') {
    roads.push(
      { x1: 0, z1: 20, x2: 0, z2: -178, width: 10, centerLine },
      { x1: -5, z1: -50, x2: 65, z2: -50, width: 10, centerLine },
      { x1: 60, z1: -45, x2: 60, z2: -125, width: 10, oneWay: true, centerLine: 'dashed' },
      { x1: 65, z1: -120, x2: -5, z2: -120, width: 10, centerLine }
    );
    finish = { x: 2.5, z: -158, radius: 5.5 };
    gpsWaypoints = [
      { x: 2.5, z: -48 },
      { x: 60, z: -48 },
      { x: 60, z: -120 },
      { x: 2.5, z: -120 },
    ];
    checkpoints.push(
      { id: `l${bp.id}_cp1`, x: 30, z: -47.5, radius: 6.8 },
      { id: `l${bp.id}_cp2`, x: 62.5, z: -85, radius: 6.8 },
      { id: `l${bp.id}_cp3`, x: 30, z: -122.5, radius: 6.8 }
    );
    turnZones.push({
      id: `l${bp.id}_t1`,
      x: 2.5,
      z: -48,
      radius: 9.0,
      expectedSignal: 'right',
      labelUz: 'Aylanma yo‘lga o‘ngga (E)',
    });
    noEntryZones.push({ id: `l${bp.id}_ne1`, x: 0, z: -82, radius: 8.5 });
    signs.push(
      { id: `l${bp.id}_ne_s1`, type: 'no_entry', x: 6.2, z: -60, rotY: 0 },
      { id: `l${bp.id}_ne_s2`, type: 'turn_right', x: 6.2, z: -38, rotY: 0 },
      { id: `l${bp.id}_ne_s3`, type: 'turn_left', x: 66.2, z: -110, rotY: 0 }
    );
    speedZones.push({ x: 30, z: -80, halfW: 62, halfD: 112, limitKmh: bp.defaultSpeedLimit, minKmh: bp.minSpeedKmh });
    bounds = { minX: -28, maxX: 88, minZ: -188, maxZ: 30 };
  } else if (bp.layout === 'roundabout') {
    roads.push(
      { x1: 0, z1: 28, x2: 0, z2: -46, width: 10, centerLine },
      { x1: 0, z1: -94, x2: 0, z2: -185, width: 10, centerLine },
      { x1: -75, z1: -70, x2: -24, z2: -70, width: 10, centerLine: 'dashed' },
      { x1: 24, z1: -70, x2: 75, z2: -70, width: 10, centerLine: 'dashed' }
    );
    roundabout = { cx: 0, cz: -70, innerRadius: 15, outerRadius: 26 };
    finish = { x: 2.5, z: -165, radius: 5.5 };
    gpsWaypoints = [
      { x: 2.5, z: -44 },
      { x: 20.5, z: -70 },
      { x: 2.5, z: -96 },
    ];
    checkpoints.push(
      { id: `l${bp.id}_cp1`, x: 2.5, z: -44, radius: 6.8 },
      { id: `l${bp.id}_cp2`, x: 20.5, z: -70, radius: 7.5 },
      { id: `l${bp.id}_cp3`, x: 2.5, z: -112, radius: 7.0 }
    );
    turnZones.push({
      id: `l${bp.id}_rb_exit`,
      x: 9.5,
      z: -91,
      radius: 9.5,
      expectedSignal: 'right',
      labelUz: 'Aylanmadan chiqish (E)',
    });
    stopZones.push({
      id: `l${bp.id}_rb_gw`,
      x: 2.5,
      z: -42,
      radius: 5.0,
      requiredHoldSec: 0.4,
      kind: 'give_way',
    });
    speedZones.push({ x: 0, z: -75, halfW: 82, halfD: 118, limitKmh: bp.defaultSpeedLimit, minKmh: bp.minSpeedKmh });
    bounds = { minX: -85, maxX: 85, minZ: -195, maxZ: 36 };
  } else {
    // city_exam: Long multi-intersection urban route with roundabout or turn
    roads.push(
      { x1: 0, z1: 22, x2: 0, z2: -265, width: 10, centerLine },
      { x1: -55, z1: -65, x2: 55, z2: -65, width: 10, centerLine: 'dashed' },
      { x1: -55, z1: -135, x2: 55, z2: -135, width: 10, centerLine: 'dashed' },
      { x1: -55, z1: -205, x2: 55, z2: -205, width: 10, centerLine: 'dashed' }
    );
    finish = { x: 2.5, z: -242, radius: 5.5 };
    checkpoints.push(
      { id: `l${bp.id}_cp1`, x: 2.5, z: -80, radius: 6.8 },
      { id: `l${bp.id}_cp2`, x: 2.5, z: -152, radius: 6.8 },
      { id: `l${bp.id}_cp3`, x: 2.5, z: -222, radius: 6.8 }
    );
    speedZones.push({ x: 0, z: -120, halfW: 48, halfD: 155, limitKmh: bp.defaultSpeedLimit, minKmh: bp.minSpeedKmh });
    bounds = { minX: -62, maxX: 62, minZ: -275, maxZ: 30 };
  }

  // 2. Place Level Signs along the right curb
  const signSpacing = bp.layout === 's_turn' || bp.layout === 'detour' ? 16 : 26;
  const baseZ = -22;
  bp.signTypes.forEach((st, idx) => {
    const sz = baseZ - idx * signSpacing;
    if (bp.layout === 's_turn' && sz < -58) {
      signs.push({
        id: `l${bp.id}_s${idx}`,
        type: st,
        x: 20 + (idx % 3) * 16,
        z: -63.8,
        rotY: -Math.PI / 2,
      });
    } else if (bp.layout === 'roundabout' && sz < -38 && sz > -104) {
      signs.push({
        id: `l${bp.id}_s${idx}`,
        type: st,
        x: 6.2,
        z: -112 - idx * 14,
        rotY: 0,
      });
    } else {
      const curbX = bp.layout === 'highway' ? 8.2 : 6.2;
      signs.push({
        id: `l${bp.id}_s${idx}`,
        type: st,
        x: curbX,
        z: sz,
        rotY: 0,
      });
    }
  });

  // 3. Traffic Lights
  const tlCount = bp.trafficLightCount ?? 0;
  if (tlCount > 0 && (bp.layout === 'straight' || bp.layout === 'city_exam')) {
    const zs = bp.layout === 'city_exam' ? [-57, -127, -197] : [-58, -124, -182];
    for (let i = 0; i < Math.min(tlCount, zs.length); i++) {
      trafficLights.push({
        id: `l${bp.id}_tl${i + 1}`,
        x: 2.5,
        z: zs[i],
        dirX: 0,
        dirZ: -1,
        poleX: 6.3,
        poleZ: zs[i] - 1,
        cycleOffset: 2 + i * 5.5,
        greenDur: 7,
        yellowDur: 2,
        redDur: 6,
        hasGreenArrow: bp.hasGreenArrow && i === 0,
      });
    }
  }

  // 4. Crosswalks
  const cwCount = bp.crosswalkCount ?? 0;
  if (cwCount > 0 && (bp.layout === 'straight' || bp.layout === 'city_exam')) {
    const cwZs = [-46, -104, -168];
    for (let i = 0; i < Math.min(cwCount, cwZs.length); i++) {
      crosswalks.push({
        id: `l${bp.id}_cw${i + 1}`,
        x: 0,
        z: cwZs[i],
        rotY: 0,
        roadWidth: 10,
        pedestrianCount: bp.id === 19 || bp.id === 37 ? 3 : 2,
        isSchoolZone: bp.isSchoolZone,
      });
    }
  }

  // 5. STOP / Give Way Zones
  const stopCount = bp.stopSignCount ?? 0;
  const gwCount = bp.giveWayCount ?? 0;
  if (stopCount > 0 && (bp.layout === 'straight' || bp.layout === 'city_exam')) {
    const stZs = [-62, -162];
    for (let i = 0; i < Math.min(stopCount, stZs.length); i++) {
      stopZones.push({
        id: `l${bp.id}_stop${i + 1}`,
        x: 2.5,
        z: stZs[i],
        radius: 5.2,
        requiredHoldSec: 2.0,
        kind: 'stop',
      });
      signs.push({ id: `l${bp.id}_stopsign${i + 1}`, type: 'stop', x: 6.2, z: stZs[i], rotY: 0 });
    }
  }
  if (gwCount > 0 && (bp.layout === 'straight' || bp.layout === 'city_exam')) {
    stopZones.push({
      id: `l${bp.id}_gw1`,
      x: 2.5,
      z: -116,
      radius: 5.2,
      requiredHoldSec: 0.6,
      kind: 'give_way',
    });
    signs.push({ id: `l${bp.id}_gwsign1`, type: 'give_way', x: 6.2, z: -116, rotY: 0 });
  }

  // 6. Railway Crossing
  if (bp.hasRailway) {
    railwayCrossings.push({
      id: `l${bp.id}_rw1`,
      x: 0,
      z: -95,
      roadWidth: 10,
      rotY: 0,
      cycleOffset: 1.8,
      closedDur: 6.0,
      openDur: 7.5,
    });
    signs.push({ id: `l${bp.id}_rw_sign`, type: 'railway_crossing', x: 6.2, z: -72, rotY: 0 });
  }

  // 7. Parking & No-Stopping Zones
  if (bp.hasNoStopping) {
    parkingZones.push(
      { id: `l${bp.id}_nostop1`, x: 3.2, z: -55, halfW: 2.6, halfD: 12, allowed: false, labelUz: 'To‘xtash taqiqlangan' },
      { id: `l${bp.id}_nostop2`, x: 3.2, z: -112, halfW: 2.6, halfD: 11, allowed: false, labelUz: 'To‘xtab turish taqiqlangan' }
    );
  }
  if (bp.hasParkingGoal) {
    const parkZ = finish.z;
    finish = { x: 6.2, z: parkZ, radius: 5.5 };
    parkingZones.push({
      id: `l${bp.id}_park_ok`,
      x: 6.2,
      z: parkZ,
      halfW: 3.4,
      halfD: 6.5,
      allowed: true,
      labelUz: 'Avtoturargoh (P)',
    });
    signs.push({ id: `l${bp.id}_park_sign`, type: 'parking', x: 8.6, z: parkZ + 7, rotY: 0 });
  }

  // 8. No-Overtaking & Solid Line (1.1 / 1.3) Checks
  if (bp.hasNoOvertaking) {
    noOvertakingZones.push({
      id: `l${bp.id}_no_ov`,
      x: 0,
      z: -105,
      halfW: 10,
      halfD: 75,
      legalLaneX: 2.5,
      laneHalfW: 2.6,
    });
  }
  if (bp.hasSolidLineCheck) {
    solidLineZones.push({
      id: `l${bp.id}_solid1`,
      x: 0,
      z: -105,
      halfW: 8,
      halfD: 85,
      lineX: 0,
      doubleLine: centerLine === 'double_solid',
    });
  }

  // 9. 3D YPX Traffic Officer
  if (bp.hasOfficer) {
    trafficOfficers.push({
      id: `l${bp.id}_yp1`,
      x: 0,
      z: -135,
      stopLineZ: -127,
      cycleOffset: 2.0,
    });
  }

  // 10. Emergency Vehicle (Tez Yordam / O't o'chirish)
  if (bp.hasEmergency) {
    emergencyPaths.push({
      waypoints: [
        { x: 1.8, z: 18 },
        { x: 1.8, z: -len + 10 },
      ],
      speed: 14.5,
      kind: bp.hasEmergency,
      triggerDelaySec: 2.5,
    });
  }

  // 11. AYOQSH Service Station (6.3)
  if (bp.hasServiceStation) {
    serviceStations.push({
      id: `l${bp.id}_gas1`,
      x: 6.4,
      z: -115,
      halfW: 3.6,
      halfD: 7.5,
      labelUz: 'AYOQSH (6.3) — Yoqilg‘i / Zaryad',
    });
    signs.push({ id: `l${bp.id}_gas_sign`, type: 'gas_station', x: 8.8, z: -102, rotY: 0 });
  }

  // 12. Quiz Orbs
  const qSigns = bp.quizSigns ?? bp.signTypes.slice(0, 2);
  if (bp.layout === 's_turn') {
    quizOrbs.push(
      { id: `l${bp.id}_q1`, x: 34, z: -67.5, signType: qSigns[0] },
      { id: `l${bp.id}_q2`, x: 72.5, z: -112, signType: qSigns[1] ?? qSigns[0] }
    );
  } else if (bp.layout === 'detour') {
    quizOrbs.push(
      { id: `l${bp.id}_q1`, x: 32, z: -47.5, signType: qSigns[0] },
      { id: `l${bp.id}_q2`, x: 62.5, z: -85, signType: qSigns[1] ?? qSigns[0] }
    );
  } else if (bp.layout === 'roundabout') {
    quizOrbs.push(
      { id: `l${bp.id}_q1`, x: 2.5, z: -22, signType: qSigns[0] },
      { id: `l${bp.id}_q2`, x: 2.5, z: -135, signType: qSigns[1] ?? qSigns[0] }
    );
  } else {
    quizOrbs.push(
      { id: `l${bp.id}_q1`, x: 2.5, z: -78, signType: qSigns[0] },
      { id: `l${bp.id}_q2`, x: 2.5, z: -158, signType: qSigns[1] ?? qSigns[0] }
    );
  }

  // 13. NPC Traffic
  const density = bp.npcDensity ?? 2;
  if (bp.layout === 'roundabout') {
    npcPaths.push({
      waypoints: [
        { x: 20.5, z: -70 },
        { x: 14.5, z: -84.5 },
        { x: 0, z: -90.5 },
        { x: -14.5, z: -84.5 },
        { x: -20.5, z: -70 },
        { x: -14.5, z: -55.5 },
        { x: 0, z: -49.5 },
        { x: 14.5, z: -55.5 },
      ],
      speed: 7.5,
      colorHex: 0x06b6d4,
      loop: true,
    });
  } else if (bp.layout === 's_turn') {
    npcPaths.push({
      waypoints: [
        { x: 67.5, z: -155 },
        { x: 67.5, z: -72.5 },
        { x: -2.5, z: -72.5 },
        { x: -2.5, z: 12 },
      ],
      speed: 8.5,
      colorHex: NPC_COLORS[bp.id % NPC_COLORS.length],
      loop: true,
    });
  } else {
    // Oncoming lane traffic
    if (!bp.oneWay) {
      npcPaths.push({
        waypoints: [
          { x: -2.5, z: -len + 12 },
          { x: -2.5, z: 12 },
        ],
        speed: bp.layout === 'highway' ? 16.0 : 9.0,
        colorHex: NPC_COLORS[bp.id % NPC_COLORS.length],
        loop: true,
      });
    }
    if (bp.hasSlowPaceCar) {
      npcPaths.push({
        waypoints: [
          { x: 2.5, z: -26 },
          { x: 2.5, z: -len + 20 },
        ],
        speed: 7.2,
        colorHex: 0xf59e0b,
        loop: false,
      });
    }
    if (bp.hasBusNpc) {
      npcPaths.push({
        waypoints: [
          { x: 3.6, z: -18 },
          { x: 3.6, z: -len + 15 },
        ],
        speed: 7.8,
        colorHex: 0x16a34a,
        loop: true,
        isBus: true,
      });
    }
    if (density >= 2 && bp.layout !== 'highway' && bp.layout !== 'detour') {
      const crossZ = bp.layout === 'city_exam' ? -62.5 : -Math.round(len / 3) + 2.5;
      npcPaths.push({
        waypoints: [
          { x: -45, z: crossZ },
          { x: 45, z: crossZ },
        ],
        speed: 8.5,
        colorHex: NPC_COLORS[(bp.id + 2) % NPC_COLORS.length],
        loop: true,
      });
    }
    if (density >= 3 && bp.layout !== 'highway' && bp.layout !== 'detour') {
      const crossZ2 = bp.layout === 'city_exam' ? -137.5 : -Math.round((len * 2) / 3) - 2.5;
      npcPaths.push({
        waypoints: [
          { x: 45, z: crossZ2 },
          { x: -45, z: crossZ2 },
        ],
        speed: 9.0,
        colorHex: NPC_COLORS[(bp.id + 4) % NPC_COLORS.length],
        loop: true,
      });
    }
  }

  return {
    id: bp.id,
    chapter: bp.chapter,
    titleUz: bp.titleUz,
    subtitleUz: bp.subtitleUz,
    objectiveUz: bp.objectiveUz,
    isNight: Boolean(bp.isNight),
    isRain: Boolean(bp.isRain),
    isFog: Boolean(bp.isFog),
    isSnow: Boolean(bp.isSnow),
    zeroMistake: Boolean(bp.zeroMistake),
    timeLimitSec: bp.timeLimitSec,
    hideGps: Boolean(bp.hideGps),
    theoryExamCount: bp.theoryExamCount,
    fuelStart: bp.fuelStart,
    defaultSpeedLimit: bp.defaultSpeedLimit,
    spawn,
    finish,
    gpsWaypoints,
    checkpoints,
    roads,
    roundabout,
    signs,
    trafficLights,
    crosswalks,
    stopZones,
    turnZones,
    noEntryZones,
    speedZones,
    railwayCrossings: railwayCrossings.length ? railwayCrossings : undefined,
    parkingZones: parkingZones.length ? parkingZones : undefined,
    noOvertakingZones: noOvertakingZones.length ? noOvertakingZones : undefined,
    solidLineZones: solidLineZones.length ? solidLineZones : undefined,
    trafficOfficers: trafficOfficers.length ? trafficOfficers : undefined,
    emergencyPaths: emergencyPaths.length ? emergencyPaths : undefined,
    serviceStations: serviceStations.length ? serviceStations : undefined,
    quizOrbs,
    npcPaths,
    bounds,
  };
}

const BLUEPRINTS: LevelBlueprint[] = [
  // ==================== 1-BOB: BOSHLANG'ICH HAYDOVCHILIK (L1–L10) ====================
  {
    id: 1, chapter: 1, layout: 'straight', length: 195, defaultSpeedLimit: 50,
    titleUz: 'Asosiy Boshqaruv va 50 km/h',
    subtitleUz: 'Xavfsizlik kamari (B), gaz-tormoz va 50 km/soat tezlik',
    objectiveUz: 'Xavfsizlik kamarini (B) taqing va 50 km/soat tezlikdan oshirmay marraga yetib boring.',
    signTypes: ['speed_50', 'main_road', 'straight_only'], npcDensity: 1,
  },
  {
    id: 2, chapter: 1, layout: 'straight', length: 205, defaultSpeedLimit: 50,
    centerLine: 'solid', hasSolidLineCheck: true,
    titleUz: 'Yo‘l Chiziqlari (1.1 Uzluksiz)',
    subtitleUz: 'O‘z qatoringizda yurish va 1.1 uzluksiz chiziqni bosmaslik',
    objectiveUz: 'Markazdagi 1.1 uzluksiz oq chiziqni bosmasdan o‘ng bo‘lakda harakatlaning.',
    signTypes: ['speed_50', 'no_overtaking', 'distance_300m'], npcDensity: 1,
  },
  {
    id: 3, chapter: 1, layout: 'straight', length: 235, defaultSpeedLimit: 50,
    trafficLightCount: 3,
    titleUz: 'Svetofor Asoslari',
    subtitleUz: 'Qizil, sariq va yashil chiroqlarga qat’iy rioya',
    objectiveUz: 'Qizil chiroqda oq to‘xtash chizig‘i (1.12) oldida to‘xtang, yashilda yuring.',
    signTypes: ['traffic_light', 'speed_50', 'traffic_light'], npcDensity: 2,
  },
  {
    id: 4, chapter: 1, layout: 'straight', length: 225, defaultSpeedLimit: 50,
    crosswalkCount: 3,
    titleUz: 'Piyodalar O‘tish Joyi (Zebra)',
    subtitleUz: '1.14 zebra va to‘xtash chizig‘ida piyodaga yo‘l berish',
    objectiveUz: 'Piyoda yo‘lda bo‘lganda oq to‘xtash chizig‘i oldida to‘xtab to‘liq o‘tkazing.',
    signTypes: ['pedestrian_warn', 'pedestrian', 'speed_50'], npcDensity: 1,
  },
  {
    id: 5, chapter: 1, layout: 'straight', length: 220, defaultSpeedLimit: 50,
    stopSignCount: 2, giveWayCount: 1,
    titleUz: 'STOP (2.5) va Yo‘l Bering (2.4)',
    subtitleUz: 'Majburiy 2 soniyalik to‘liq to‘xtash va yo‘l berish',
    objectiveUz: 'STOP belgisida 2 soniya to‘liq to‘xtang, «Yo‘l bering»da kesishuvchilarni o‘tkazing.',
    signTypes: ['stop', 'give_way', 'main_road'], npcDensity: 2,
  },
  {
    id: 6, chapter: 1, layout: 's_turn', defaultSpeedLimit: 50,
    titleUz: 'Burilish Chiroqlari (Povorotnik)',
    subtitleUz: 'O‘ng (E) va chap (Q) burilishlardan oldin chiroq yoqish',
    objectiveUz: 'Har bir burilishdan oldin mos povorotnikni (Q/E) oldindan yoqing.',
    signTypes: ['turn_right', 'dangerous_turn', 'turn_left'], npcDensity: 1,
  },
  {
    id: 7, chapter: 1, layout: 'straight', length: 220, defaultSpeedLimit: 30,
    crosswalkCount: 2, isSchoolZone: true,
    titleUz: 'Maktab Hududi va «Bolalar» (1.21)',
    subtitleUz: '30 km/soat tezlik cheklovi va maktab piyodalar yo‘lagi',
    objectiveUz: 'Maktab hududida 30 km/soatdan oshirmang va bolalarga ehtiyotkor yo‘l bering.',
    signTypes: ['school', 'speed_30', 'pedestrian', 'distance_100m'], npcDensity: 1,
  },
  {
    id: 8, chapter: 1, layout: 'detour', defaultSpeedLimit: 50,
    titleUz: 'Kirish Taqiqlangan (Kirpich 3.1)',
    subtitleUz: 'Taqiqlangan ko‘chaga kirmasdan qonuniy aylanma yo‘l topish',
    objectiveUz: 'Kirpich (3.1) belgisiga kirmang — o‘ngga burilib aylanma yo‘ldan marraga boring.',
    signTypes: ['no_entry', 'no_driving', 'one_way'], npcDensity: 1,
  },
  {
    id: 9, chapter: 1, layout: 'straight', length: 200, defaultSpeedLimit: 50,
    hasParkingGoal: true, hasNoStopping: true,
    titleUz: 'Parkovka Qilish (Parking Box)',
    subtitleUz: 'Taqiqlangan joylardan qochib ko‘k «P» hududiga parkovka',
    objectiveUz: '3.27 hududida to‘xtamang va ko‘k «P» avtoturargohga aniq kirib to‘xtang.',
    signTypes: ['no_stopping', 'parking', 'disabled_access'], npcDensity: 1,
  },
  {
    id: 10, chapter: 1, layout: 'city_exam', defaultSpeedLimit: 50,
    trafficLightCount: 2, crosswalkCount: 2, stopSignCount: 1,
    titleUz: '1-BOB IMTIHONI',
    subtitleUz: 'Boshlang‘ich haydovchilik amaliy va nazariy sinovi',
    objectiveUz: 'Svetofor, zebra, STOP va YHQ test savollaridan muvaffaqiyatli o‘ting!',
    signTypes: ['speed_50', 'traffic_light', 'pedestrian', 'stop'], npcDensity: 2,
  },

  // ==================== 2-BOB: SHAHAR HARAKATI VA CHORRAHALAR (L11–L20) ====================
  {
    id: 11, chapter: 2, layout: 'straight', length: 225, defaultSpeedLimit: 50,
    giveWayCount: 1,
    titleUz: 'Asosiy Yo‘l (2.1) va Ikkinchi Darajali',
    subtitleUz: 'Asosiy yo‘l imtiyozi va uning oxiri (2.2) qoidalari',
    objectiveUz: '2.1 belgisida ustuvorlikdan foydalaning, 2.2 dan keyin esa yo‘l bering.',
    signTypes: ['main_road', 'end_main_road', 'give_way'], npcDensity: 3,
  },
  {
    id: 12, chapter: 2, layout: 'straight', length: 225, defaultSpeedLimit: 50,
    giveWayCount: 1,
    titleUz: 'Tartibga Solinmagan Chorrahalar',
    subtitleUz: 'Teng ahamiyatli chorrahada «O‘ng qo‘l qoidasi» (1.6)',
    objectiveUz: 'Teng ahamiyatli chorrahalarda o‘ngdan kelayotgan mashinalarga yo‘l bering.',
    signTypes: ['intersection_warn', 'give_way', 'speed_50'], npcDensity: 3,
  },
  {
    id: 13, chapter: 2, layout: 'straight', length: 230, defaultSpeedLimit: 50,
    trafficLightCount: 3, hasGreenArrow: true,
    titleUz: 'Qo‘shimcha Seksiyali Svetofor',
    subtitleUz: 'Yashil strelka va asosiy svetofor chiroqlarini farqlash',
    objectiveUz: 'Qo‘shimcha yashil strelkali svetoforda qoidalarga rioya qilib harakatlaning.',
    signTypes: ['traffic_light', 'turn_right', 'speed_50'], npcDensity: 2,
  },
  {
    id: 14, chapter: 2, layout: 'roundabout', defaultSpeedLimit: 50,
    titleUz: 'Aylanma Harakat (4.3)',
    subtitleUz: 'Aylanma chorrahaga kirish, yo‘l berish va o‘ng chiroq bilan chiqish',
    objectiveUz: 'Aylanma yo‘lga soat miliga teskari kiring, chiqishda o‘ng povorotnik (E) yoqing.',
    signTypes: ['roundabout', 'give_way', 'speed_50'], npcDensity: 2,
  },
  {
    id: 15, chapter: 2, layout: 'straight', length: 220, defaultSpeedLimit: 50,
    oneWay: true,
    titleUz: 'Bir Tomonlama Harakat (5.5)',
    subtitleUz: 'Bir tomonlama ko‘chada harakatlanish va qator tanlash',
    objectiveUz: '5.5 belgisi ostida barcha bo‘laklarda bir yo‘nalishda xavfsiz harakatlaning.',
    signTypes: ['one_way', 'straight_or_right', 'no_entry', 'end_one_way'], npcDensity: 2,
  },
  {
    id: 16, chapter: 2, layout: 'straight', length: 220, defaultSpeedLimit: 50,
    centerLine: 'solid', hasNoOvertaking: true, hasSlowPaceCar: true,
    titleUz: 'Quvib O‘tish Taqiqlangan (3.20)',
    subtitleUz: 'Sekin mashina ortida sabr bilan o‘z qatoringizda qoling',
    objectiveUz: '3.20 zonasida chap bo‘lakka chiqmang va qarama-qarshi yo‘lga o‘tmang.',
    signTypes: ['no_overtaking', 'speed_50', 'distance_300m', 'end_no_overtaking'], npcDensity: 2,
  },
  {
    id: 17, chapter: 2, layout: 'straight', length: 210, defaultSpeedLimit: 50,
    hasNoStopping: true, hasParkingGoal: true,
    titleUz: 'To‘xtash (3.27) va To‘xtab Turish (3.28)',
    subtitleUz: 'Taqiqlangan zonalardan o‘tib faqat ruxsat etilgan joyda to‘xtash',
    objectiveUz: '3.27 va 3.28 belgilari ostida to‘xtamang — oxiridagi «P» hududiga parkovka qiling.',
    signTypes: ['no_stopping', 'no_parking', 'parking'], npcDensity: 2,
  },
  {
    id: 18, chapter: 2, layout: 'straight', length: 225, defaultSpeedLimit: 50,
    busLane: true, hasBusNpc: true,
    titleUz: 'Avtobus Yo‘lagi (5.9)',
    subtitleUz: 'Jamoat transporti bo‘lagi va avtobusga yo‘l berish',
    objectiveUz: '5.9 avtobus yo‘lagini to‘smang va jamoat transportiga ustuvorlik bering.',
    signTypes: ['bus_lane', 'speed_50', 'pedestrian'], npcDensity: 2,
  },
  {
    id: 19, chapter: 2, layout: 'straight', length: 230, defaultSpeedLimit: 30,
    crosswalkCount: 3, trafficLightCount: 1,
    titleUz: 'Bozor va Markaziy Ko‘cha',
    subtitleUz: 'Piyodalar ko‘p bo‘lgan gavjum shahar markazida haydash',
    objectiveUz: '30 km/soat tezlikda barcha 3 ta gavjum piyodalar o‘tish joyida yo‘l bering.',
    signTypes: ['pedestrian_warn', 'speed_30', 'blind_pedestrians', 'underpass', 'no_horn'], npcDensity: 3,
  },
  {
    id: 20, chapter: 2, layout: 'city_exam', defaultSpeedLimit: 50,
    trafficLightCount: 3, crosswalkCount: 2, stopSignCount: 1, hasNoStopping: true,
    titleUz: '2-BOB IMTIHONI',
    subtitleUz: 'Shahar markazi va murakkab chorrahalar sinovi',
    objectiveUz: 'Shahar markazidagi barcha svetofor, piyoda va imtiyoz qoidalaridan o‘ting!',
    signTypes: ['main_road', 'traffic_light', 'no_stopping', 'bus_lane'], npcDensity: 3,
  },

  // ==================== 3-BOB: MURAKKAB BELGILAR VA XAVFLI HUDUDLAR (L21–L30) ====================
  {
    id: 21, chapter: 3, layout: 's_turn', defaultSpeedLimit: 30,
    titleUz: 'Xavfli Burilishlar (1.11)',
    subtitleUz: 'Keskin burilishlar oldidan tezlikni 30 km/soatgacha pasaytirish',
    objectiveUz: 'Xavfli burilishlarda 30 km/soat tezlik va povorotnik bilan xavfsiz buriling.',
    signTypes: ['dangerous_turn', 'uneven_road', 'speed_30', 'photo_radar'], npcDensity: 2,
  },
  {
    id: 22, chapter: 3, layout: 'straight', length: 225, defaultSpeedLimit: 50,
    hasRailway: true,
    titleUz: 'Temir Yo‘l Kesishmasi (1.1)',
    subtitleUz: 'Shlagbaum va miltillovchi qizil chiroqda to‘liq to‘xtash',
    objectiveUz: 'Shlagbaum yopilganda to‘xtash chizig‘ida kuting, poyezd o‘tib shlagbaum ochilgach yuring.',
    signTypes: ['railway_crossing', 'distance_100m', 'stop'], npcDensity: 2,
  },
  {
    id: 23, chapter: 3, layout: 'detour', defaultSpeedLimit: 30,
    titleUz: 'Yo‘l Ta’mirlash Ishlari (1.23)',
    subtitleUz: 'Ta’mirlash hududi, toraygan yo‘l va aylanib o‘tish',
    objectiveUz: '1.23 hududida 30 km/soat tezlik bilan xavfsiz aylanma yo‘ldan o‘ting.',
    signTypes: ['roadworks', 'oncoming_priority', 'priority_over_oncoming', 'keep_right', 'speed_30'], npcDensity: 2,
  },
  {
    id: 24, chapter: 3, layout: 'straight', length: 230, defaultSpeedLimit: 50,
    centerLine: 'double_solid', hasSolidLineCheck: true,
    titleUz: 'Tik Nishablik va Estakada (1.13)',
    subtitleUz: 'Ko‘prik va tik nishablikda tezlik va 1.3 chiziq nazorati',
    objectiveUz: '1.3 qo‘shaloq chiziqni kesmasdan va tezlikni oshirmasdan marraga yeting.',
    signTypes: ['steep_descent', 'speed_50', 'no_overtaking'], npcDensity: 2,
  },
  {
    id: 25, chapter: 3, layout: 's_turn', defaultSpeedLimit: 50,
    titleUz: 'Burilish va Qayrilish Taqiqlari (3.19)',
    subtitleUz: 'Qayrilib olish (3.19) va burilish taqiqlari (3.18) qoidalari',
    objectiveUz: 'Taqiqlovchi belgilarga amal qilib, ruxsat etilgan yo‘nalishdan marraga boring.',
    signTypes: ['no_uturn', 'no_left_turn', 'no_right_turn'], npcDensity: 2,
  },
  {
    id: 26, chapter: 3, layout: 'highway', length: 280, defaultSpeedLimit: 70, minSpeedKmh: 50,
    titleUz: 'Minimal (4.6) va Maksimal Tezlik',
    subtitleUz: '50 km/soat minimal va 70 km/soat maksimal tezlik koridori',
    objectiveUz: 'Tezlikni 50 dan 70 km/soat oralig‘ida barqaror saqlab harakatlaning.',
    signTypes: ['min_speed_50', 'speed_70', 'photo_radar', 'end_speed_limit'], npcDensity: 2,
  },
  {
    id: 27, chapter: 3, layout: 'straight', length: 190, defaultSpeedLimit: 20,
    crosswalkCount: 2, isSchoolZone: true,
    titleUz: 'Turar-Joy Dahasi (5.38 — 20 km/h)',
    subtitleUz: 'Hovli qoidalari, 20 km/soat tezlik va piyodalar ustunligi',
    objectiveUz: 'Turar-joy dahasida 20 km/soatdan oshirmang va barcha piyodalarga yo‘l bering.',
    signTypes: ['residential_zone', 'speed_20', 'pedestrian', 'no_horn'], npcDensity: 1,
  },
  {
    id: 28, chapter: 3, layout: 'straight', length: 240, defaultSpeedLimit: 50,
    hasEmergency: 'ambulance',
    titleUz: 'Tez Yordamga Yo‘l Bering! (Sirena)',
    subtitleUz: 'Miltillovchi chiroq va sirena eshitilganda o‘ng chetga chiqing',
    objectiveUz: 'Tez Yordam mashinasi yaqinlashganda o‘ng chetga chiqib sekinlashing va o‘tkazing!',
    signTypes: ['hospital', 'first_aid', 'side_road_cross', 'main_road_dir', 'give_way'], npcDensity: 2,
  },
  {
    id: 29, chapter: 3, layout: 'city_exam', defaultSpeedLimit: 50,
    hasOfficer: true,
    titleUz: 'YPX Tartibga Soluvchisi',
    subtitleUz: '3D YPX xodimining qo‘l va tayoqcha ishoralariga amal qilish',
    objectiveUz: 'Chorrahadagi YPX xodimi ishorasiga qarang: tayoqcha yuqorida = TO‘XTANG!',
    signTypes: ['main_road', 'speed_50', 'straight_only'], npcDensity: 2,
  },
  {
    id: 30, chapter: 3, layout: 'city_exam', defaultSpeedLimit: 50,
    hasRailway: true, hasEmergency: 'fire', crosswalkCount: 1, stopSignCount: 1,
    titleUz: '3-BOB IMTIHONI',
    subtitleUz: 'Temir yo‘l, o‘t o‘chirish mashinasi va murakkab belgilar',
    objectiveUz: 'Temir yo‘l shlagbaumi, STOP va maxsus transportga yo‘l berish sinovidan o‘ting!',
    signTypes: ['railway_crossing', 'stop', 'roadworks', 'hospital'], npcDensity: 3,
  },

  // ==================== 4-BOB: EKSTREMAL OB-HAVO VA TUNGI HAYDOVCHILIK (L31–L40) ====================
  {
    id: 31, chapter: 4, layout: 'straight', length: 230, defaultSpeedLimit: 50,
    isNight: true, trafficLightCount: 2,
    titleUz: 'Tungi Shahar va Faralar (L)',
    subtitleUz: 'Tungi harakatda faralarni (L) yoqish majburiyati',
    objectiveUz: 'Faralarni (L) yoqing va tungi ko‘chada svetofor hamda tezlikka rioya qiling.',
    signTypes: ['speed_50', 'traffic_light', 'cyclist_crossing', 'car_wash', 'food_point'], npcDensity: 2,
  },
  {
    id: 32, chapter: 4, layout: 'straight', length: 230, defaultSpeedLimit: 50,
    isRain: true, crosswalkCount: 2, stopSignCount: 1,
    titleUz: 'Kuchli Yomg‘ir va Sirpanchiq Yo‘l',
    subtitleUz: '1.15 sirpanchiq yo‘l, nam qoplama (7.16) va uzun tormoz yo‘li',
    objectiveUz: 'Yomg‘irda faralarni (L) yoqing, oldindan tormoz bosing va piyodalarga yo‘l bering.',
    signTypes: ['slippery_road', 'wet_road', 'speed_50'], npcDensity: 2,
  },
  {
    id: 33, chapter: 4, layout: 's_turn', defaultSpeedLimit: 50,
    isFog: true,
    titleUz: 'Qalin Tuman va Chiroqlar',
    subtitleUz: 'Ko‘rinish cheklangan tumanda fara (L) va ehtiyotkor burilish',
    objectiveUz: 'Tumanda faralarni (L) yoqing va povorotnik bilan xavfsiz buriling.',
    signTypes: ['dangerous_turn', 'speed_50', 'wet_road'], npcDensity: 2,
  },
  {
    id: 34, chapter: 4, layout: 'straight', length: 225, defaultSpeedLimit: 30,
    isSnow: true, stopSignCount: 1, crosswalkCount: 1,
    titleUz: 'Qishki Qor va Muzlama Fizikasi',
    subtitleUz: 'Sirpanchiq muzlamada 30 km/soat va yumshoq boshqaruv',
    objectiveUz: 'Qorli muzlamada faralarni (L) yoqing, 30 km/soatdan oshirmay yumshoq tormozlang.',
    signTypes: ['slippery_road', 'speed_30', 'stop'], npcDensity: 2,
  },
  {
    id: 35, chapter: 4, layout: 'highway', length: 320, defaultSpeedLimit: 100,
    titleUz: 'Avtomagistral (5.1 — 100 km/h)',
    subtitleUz: 'Tezyurar magistralda 100 km/soatgacha barqaror harakat',
    objectiveUz: 'Avtomagistralda 100 km/soatdan oshirmasdan va chiziqdan chiqmay marraga yeting.',
    signTypes: ['highway', 'speed_100', 'rest_area'], npcDensity: 2,
  },
  {
    id: 36, chapter: 4, layout: 'straight', length: 230, defaultSpeedLimit: 50,
    isNight: true, crosswalkCount: 3,
    titleUz: 'Tungi Piyodalar va Chorrahalar',
    subtitleUz: 'Yoritilmagan tungi o‘tish joylarida hushyorlik',
    objectiveUz: 'Tungi faralar (L) bilan barcha 3 ta o‘tish joyida piyodalarga to‘liq yo‘l bering.',
    signTypes: ['pedestrian_warn', 'pedestrian', 'speed_50'], npcDensity: 2,
  },
  {
    id: 37, chapter: 4, layout: 'city_exam', defaultSpeedLimit: 50,
    trafficLightCount: 3, crosswalkCount: 2, hasSlowPaceCar: true,
    titleUz: 'Tig‘iz Vaqt (Rush Hour)',
    subtitleUz: 'Tirbandlikda sabr, oraliq masofa va qoidalarni buzmaslik',
    objectiveUz: 'Tig‘iz harakatda to‘qnashmasdan va svetoforlardan qoidali o‘ting.',
    signTypes: ['traffic_light', 'no_overtaking', 'speed_50'], npcDensity: 4,
  },
  {
    id: 38, chapter: 4, layout: 'straight', length: 235, defaultSpeedLimit: 50,
    fuelStart: 38, hasServiceStation: true,
    titleUz: 'AYOQSH (Servis 6.3) Topib Kirish',
    subtitleUz: 'Yoqilg‘i tugayotganda 6.3 shoxobchasiga kirib to‘ldirish',
    objectiveUz: 'Yoqilg‘i kam! Yo‘l chetidagi AYOQSH (6.3) hududiga kirib to‘ldiring, so‘ng marraga boring.',
    signTypes: ['gas_station', 'auto_service', 'distance_100m'], npcDensity: 2,
  },
  {
    id: 39, chapter: 4, layout: 'roundabout', defaultSpeedLimit: 50,
    hideGps: true,
    titleUz: 'GPS siz Murakkab Chorraha',
    subtitleUz: 'Faqat yo‘l belgilariga qarab to‘g‘ri yo‘nalishni topish',
    objectiveUz: 'GPS o‘chirilgan! 4.3 aylanma belgisi va chiziqlarga qarab marraga yetib boring.',
    signTypes: ['roundabout', 'give_way', 'straight_only'], npcDensity: 2,
  },
  {
    id: 40, chapter: 4, layout: 'city_exam', defaultSpeedLimit: 50,
    isNight: true, isRain: true, trafficLightCount: 2, crosswalkCount: 2, hasRailway: true,
    titleUz: '4-BOB IMTIHONI',
    subtitleUz: 'Tungi yomg‘ir, svetofor, piyodalar va temir yo‘l sinovi',
    objectiveUz: 'Faralarni (L) yoqing va ekstremal ob-havo imtihonidan muvaffaqiyatli o‘ting!',
    signTypes: ['slippery_road', 'wet_road', 'railway_crossing', 'traffic_light'], npcDensity: 3,
  },

  // ==================== 5-BOB: PROFESSIONAL HAYDOVCHI VA KATTA PRAVA IMTIHONI (L41–L50) ====================
  {
    id: 41, chapter: 5, layout: 'city_exam', defaultSpeedLimit: 50,
    trafficLightCount: 3, crosswalkCount: 2, hasEmergency: 'ambulance',
    titleUz: 'Professional Marshrut #1',
    subtitleUz: 'Shahar markazi + Tez Yordam + svetofor va piyodalar',
    objectiveUz: 'Tez Yordamga yo‘l bering, barcha svetofor va piyodalardan xatosiz o‘ting.',
    signTypes: ['main_road', 'hospital', 'traffic_light', 'pedestrian'], npcDensity: 3,
  },
  {
    id: 42, chapter: 5, layout: 'highway', length: 340, defaultSpeedLimit: 90, minSpeedKmh: 50,
    hasSolidLineCheck: true,
    titleUz: 'Professional Marshrut #2 (Trassa)',
    subtitleUz: '90 km/soat shahar tashqarisidagi yo‘l va 1.3 qo‘shaloq chiziq',
    objectiveUz: '50–90 km/soat oralig‘ida 1.3 chiziqni kesmasdan tezkor va qoidali yuring.',
    signTypes: ['speed_90', 'min_speed_50', 'rest_area'], npcDensity: 2,
  },
  {
    id: 43, chapter: 5, layout: 'detour', defaultSpeedLimit: 50,
    isFog: true,
    titleUz: 'Professional Marshrut #3 (Tuman)',
    subtitleUz: 'Qalin tumanda Kirpich (3.1) va ta’mirlash hududini aylanib o‘tish',
    objectiveUz: 'Faralarni (L) yoqing va tumanda taqiqlangan yo‘lga kirmay marraga boring.',
    signTypes: ['roadworks', 'no_entry', 'one_way'], npcDensity: 2,
  },
  {
    id: 44, chapter: 5, layout: 'roundabout', defaultSpeedLimit: 50,
    isSnow: true,
    titleUz: 'Professional Marshrut #4 (Qishki Aylanma)',
    subtitleUz: 'Qorli aylanma chorrahada fara (L), yo‘l berish va povorotnik',
    objectiveUz: 'Sirpanchiq aylanmada faralar (L) va o‘ng povorotnik (E) bilan xavfsiz chiqing.',
    signTypes: ['roundabout', 'slippery_road', 'give_way'], npcDensity: 2,
  },
  {
    id: 45, chapter: 5, layout: 'city_exam', defaultSpeedLimit: 50,
    hasOfficer: true, hasEmergency: 'ambulance', crosswalkCount: 2, stopSignCount: 1,
    titleUz: 'Professional Marshrut #5 (YPX + Sirena)',
    subtitleUz: 'YPX tartibga soluvchi, Tez Yordam va to‘satdan savollar',
    objectiveUz: 'YPX ishorasi va Tez Yordam qoidalarini benuqson bajaring!',
    signTypes: ['stop', 'hospital', 'pedestrian', 'main_road'], npcDensity: 3,
  },
  {
    id: 46, chapter: 5, layout: 'city_exam', defaultSpeedLimit: 50,
    zeroMistake: true, trafficLightCount: 2, crosswalkCount: 2, stopSignCount: 1,
    titleUz: 'Xatosiz Yurish (Zero-Mistake)',
    subtitleUz: '1 ta qoidabuzarlik = darhol qayta urinish!',
    objectiveUz: 'Bitta ham xatoga yo‘l qo‘ymay kamarni taqib barcha qoidalarni mukammal bajaring.',
    signTypes: ['speed_50', 'stop', 'traffic_light', 'pedestrian'], npcDensity: 2,
  },
  {
    id: 47, chapter: 5, layout: 'highway', length: 300, defaultSpeedLimit: 70,
    timeLimitSec: 42,
    titleUz: 'Vaqtga Qarshi Qoidali Yurish',
    subtitleUz: '70 km/soatdan oshirmasdan 42 soniya ichida marraga yetish',
    objectiveUz: 'Tezlik cheklovini buzmasdan vaqt tugashidan oldin marraga yetib boring!',
    signTypes: ['speed_70', 'highway', 'straight_only'], npcDensity: 2,
  },
  {
    id: 48, chapter: 5, layout: 'city_exam', defaultSpeedLimit: 50,
    isNight: true, isRain: true, trafficLightCount: 3, crosswalkCount: 2, hasEmergency: 'fire',
    titleUz: 'Tungi Yomg‘irli Katta Shahar',
    subtitleUz: 'Kechki jala, svetoforlar, piyodalar va o‘t o‘chirish mashinasi',
    objectiveUz: 'Faralar (L) yoniq holda tungi yomg‘irli katta shahar marshrutini tugating.',
    signTypes: ['slippery_road', 'wet_road', 'traffic_light', 'pedestrian'], npcDensity: 3,
  },
  {
    id: 49, chapter: 5, layout: 'straight', length: 160, defaultSpeedLimit: 50,
    theoryExamCount: 20,
    titleUz: 'YHQ Nazariy Katta Test (20 savol)',
    subtitleUz: 'O‘zbekiston YHQ bo‘yicha 20 ta aralash rasm va vaziyatli savol',
    objectiveUz: '20 ta YHQ nazariy test savolidan kamida 16 tasiga to‘g‘ri javob bering!',
    signTypes: ['main_road', 'stop', 'roundabout', 'highway'], npcDensity: 1,
  },
  {
    id: 50, chapter: 5, layout: 'city_exam', defaultSpeedLimit: 50,
    trafficLightCount: 2, crosswalkCount: 2, stopSignCount: 1,
    hasOfficer: true, hasEmergency: 'ambulance', hasParkingGoal: true,
    titleUz: 'YAKUNIY KATTA PRAVA IMTIHONI',
    subtitleUz: 'O‘zbekiston Haydovchilik Guvohnomasi uchun hal qiluvchi final!',
    objectiveUz: 'Kamar, YPX, Tez Yordam, svetofor, piyoda va final parkovkasini mukammal yakunlang!',
    signTypes: ['main_road', 'stop', 'traffic_light', 'pedestrian', 'parking'], npcDensity: 3,
  },
];

export const LEVELS: LevelConfig[] = BLUEPRINTS.map(buildLevelFromBlueprint);

export const FREE_ROAM_LEVEL: LevelConfig = {
  id: 0,
  chapter: 0,
  titleUz: 'Erkin Yurish',
  subtitleUz: 'O‘zbekiston shahri bo‘ylab cheklovsiz sayr va cheksiz YHQ savollari',
  objectiveUz: 'Shaharni erkin aylaning, barcha 7 guruh belgilarini o‘rganing va tanga to‘plang!',
  isNight: false,
  isFreeRoam: true,
  defaultSpeedLimit: 50,
  spawn: { x: 2.5, z: 0, rotY: 0 },
  finish: { x: 0, z: -9999, radius: 1 },
  roads: [
    { x1: 0, z1: 35, x2: 0, z2: -210, width: 10, centerLine: 'dashed' },
    { x1: 90, z1: 35, x2: 90, z2: -210, width: 10, centerLine: 'solid' },
    { x1: -90, z1: 35, x2: -90, z2: -210, width: 10, centerLine: 'dashed' },
    { x1: -100, z1: 20, x2: 100, z2: 20, width: 10, centerLine: 'dashed' },
    { x1: -100, z1: -65, x2: 100, z2: -65, width: 10, centerLine: 'dashed' },
    { x1: -100, z1: -145, x2: 100, z2: -145, width: 10, centerLine: 'dashed' },
    { x1: -100, z1: -200, x2: 100, z2: -200, width: 10, centerLine: 'dashed' },
  ],
  signs: [
    { id: 'fr_s1', type: 'speed_50', x: 6.2, z: -20, rotY: 0 },
    { id: 'fr_s2', type: 'traffic_light', x: 6.2, z: -45, rotY: 0 },
    { id: 'fr_s3', type: 'pedestrian', x: 6.2, z: -105, rotY: 0 },
    { id: 'fr_s4', type: 'school', x: 96.2, z: -30, rotY: 0 },
    { id: 'fr_s5', type: 'speed_30', x: 96.2, z: -42, rotY: 0 },
    { id: 'fr_s6', type: 'stop', x: 96.2, z: -135, rotY: 0 },
    { id: 'fr_s7', type: 'main_road', x: -83.8, z: -50, rotY: 0 },
    { id: 'fr_s8', type: 'give_way', x: -83.8, z: -135, rotY: 0 },
    { id: 'fr_s9', type: 'gas_station', x: 6.2, z: -170, rotY: 0 },
  ],
  trafficLights: [
    {
      id: 'fr_tl1',
      x: 2.5,
      z: -57,
      dirX: 0,
      dirZ: -1,
      poleX: 6.3,
      poleZ: -58,
      cycleOffset: 2,
      greenDur: 7,
      yellowDur: 2,
      redDur: 6,
    },
    {
      id: 'fr_tl2',
      x: 2.5,
      z: -137,
      dirX: 0,
      dirZ: -1,
      poleX: 6.3,
      poleZ: -138,
      cycleOffset: 8,
      greenDur: 7,
      yellowDur: 2,
      redDur: 6,
    },
  ],
  crosswalks: [
    { id: 'fr_cw1', x: 0, z: -105, rotY: 0, roadWidth: 10, pedestrianCount: 2 },
    { id: 'fr_cw2', x: 90, z: -105, rotY: 0, roadWidth: 10, pedestrianCount: 2, isSchoolZone: true },
  ],
  stopZones: [
    { id: 'fr_st1', x: 92.5, z: -135, radius: 5.2, requiredHoldSec: 2.0, kind: 'stop' },
  ],
  turnZones: [],
  noEntryZones: [],
  speedZones: [
    { x: 90, z: -85, halfW: 25, halfD: 65, limitKmh: 30 },
  ],
  quizOrbs: [
    { id: 'fr_q1', x: 2.5, z: -32, signType: 'speed_50' },
    { id: 'fr_q2', x: 2.5, z: -175, signType: 'pedestrian' },
    { id: 'fr_q3', x: 45, z: -62.5, signType: 'main_road' },
    { id: 'fr_q4', x: 92.5, z: -90, signType: 'school' },
    { id: 'fr_q5', x: -45, z: -147.5, signType: 'give_way' },
    { id: 'fr_q6', x: -87.5, z: -100, signType: 'stop' },
  ],
  npcPaths: [
    { waypoints: [{ x: -2.5, z: -195 }, { x: -2.5, z: 25 }], speed: 9.0, colorHex: 0x3b82f6, loop: true },
    { waypoints: [{ x: -95, z: -62.5 }, { x: 95, z: -62.5 }], speed: 9.0, colorHex: 0xf59e0b, loop: true },
    { waypoints: [{ x: 95, z: -147.5 }, { x: -95, z: -147.5 }], speed: 8.5, colorHex: 0x10b981, loop: true },
    { waypoints: [{ x: 87.5, z: -195 }, { x: 87.5, z: 25 }], speed: 8.0, colorHex: 0xef4444, loop: true },
  ],
  bounds: { minX: -112, maxX: 112, minZ: -220, maxZ: 45 },
};
