import { CrosswalkDef, LevelConfig, SignType } from '../types';
import { BuiltCity, isPointOnLegalRoad } from '../world/CityBuilder';
import { PlayerVehicle } from '../world/PlayerVehicle';
import { PedestrianManager } from '../world/PedestrianAI';
import { DriveInput } from './VehiclePhysics';

export function getLawExplanationUz(violationId: string): string {
  switch (violationId) {
    case 'red_light':
      return 'O‘zbekiston YHQ 34-bandiga ko‘ra, svetoforning qizil chirog‘i harakatni qat’iyan taqiqlaydi va chorrahadagi to‘qnashuvlarning oldini oladi.';
    case 'pedestrian':
      return 'YHQ 109-bandi: Haydovchi piyodalar o‘tish joyiga kirgan piyodalarga yo‘l berishi shart — piyoda hayoti eng oliy ustuvorlikdir.';
    case 'speeding':
      return 'YHQ 78-bandi: Belgilangan tezlikdan oshish tormoz masofasini keskin uzaytiradi va xavfli vaziyatda to‘xtash imkonini kamaytiradi.';
    case 'min_speed':
      return '4.6 belgisi hududida minimal tezlikdan past yurish tezkor oqimga xalaqit beradi va orqadan urilish xavfini oshiradi.';
    case 'stop_sign':
      return '2.5 STOP belgisi oldida g‘ildiraklar to‘liq to‘xtashi shart; bu asosiy yo‘ldagi transportni xavfsiz kuzatish imkonini beradi.';
    case 'turn_signal':
      return 'YHQ 53-bandi: Burilish yoki qator almashishdan oldin burilish chirog‘ini yoqish boshqa haydovchilarni ogohlantiradi.';
    case 'no_entry':
      return '3.1 «Kirish taqiqlangan» (Kirpich) belgisidan o‘tish bir tomonlama ko‘chada qarama-qarshi to‘qnashuvga olib keladi.';
    case 'collision':
      return 'YHQ 12-bandi: Haydovchi xavfsiz oraliq masofa va yon intervalni saqlashi, to‘qnashuvlarga yo‘l qo‘ymasligi shart.';
    case 'off_road':
      return 'Piyodalar yo‘lakchasi (trotuar) va yo‘l chetidan harakatlanish piyodalar xavfsizligiga tahdid soladi va taqiqlanadi.';
    case 'solid_line':
      return '1.1 va 1.3 uzluksiz chiziqlarni kesib o‘tish qarama-qarshi yo‘nalishga chiqish bilan teng bo‘lib, og‘ir YTH xavfini tug‘diradi.';
    case 'no_overtaking':
      return '3.20 «Quvib o‘tish taqiqlangan» hududida ko‘rish masofasi cheklangan bo‘ladi, quvib o‘tish qat’iyan man etiladi.';
    case 'no_stopping':
      return '3.27 «To‘xtash taqiqlangan» hududida to‘xtash ko‘cha o‘tkazuvchanligini to‘sadi va boshqa haydovchilar ko‘rishini yopadi.';
    case 'seatbelt':
      return 'O‘zbekiston YHQ 9-bandiga binoan, haydovchi harakatni boshlashdan oldin xavfsizlik kamarini taqishi majburiydir.';
    case 'headlights':
      return 'YHQ 138-bandi: Kechasi, yomg‘ir, tuman va qorda yaqinni yorituvchi faralarni yoqish ko‘rinishni ta’minlaydi.';
    case 'officer':
      return 'YHQ 38-bandi: YPX tartibga soluvchining ishoralari svetofor va yo‘l belgilaridan ustun turadi va bajarilishi majburiy.';
    case 'emergency_block':
      return 'YHQ 25-bandi: Ko‘k-qizil mayoqcha va sirena yoqqan Tez Yordam yoki O‘t o‘chirish mashinasiga darhol o‘ngga chiqib yo‘l berish shart.';
    case 'no_fuel':
      return 'Yoqilg‘i tugashidan oldin 6.3 AYOQSH servis belgisiga e’tibor berib yonilg‘i quyish lozim.';
    case 'timeout':
      return 'Yo‘nalishni xavfsiz va o‘z vaqtida rejalashtirish samarali shahar haydash ko‘nikmasining bir qismidir.';
    case 'jaywalking':
      return 'YHQ 19-bandi: Piyodalar yo‘lning qatnov qismini faqat belgilangan piyodalar o‘tish joyidan (zebra) kesib o‘tishlari shart.';
    case 'ped_red_light':
      return 'YHQ 20-bandi: Piyodalar svetoforining qizil chirog‘ida yo‘lga chiqish qat’iyan taqiqlanadi — yashil piyoda ishorasini kuting.';
    case 'ped_running':
      return 'Yo‘ldan yugurib o‘tishda haydovchi sizni kech payqashi yoki sirpanib yiqilish xavfi yuqori; tinch, barqaror qadamda o‘ting.';
    case 'ped_no_look':
      return 'Tartibga solinmagan o‘tish joyiga chiqishdan oldin avval chapga (Q), so‘ng o‘ngga (E) qarab mashinalar to‘xtaganiga ishonch hosil qiling.';
    case 'ped_blind_spot':
      return 'To‘xtab turgan avtobus yoki mashina ortidan yo‘lga chiqish haydovchining ko‘rish maydonini yopadi va eng xavfli YTH sabablaridan biridir.';
    case 'ped_prohibited':
      return '3.10 «Piyodalar harakati taqiqlangan» belgisi o‘rnatilgan hududda piyodalar yurishi man etiladi — zebra yoki yer osti o‘tish joyidan foydalaning.';
    case 'ped_no_vest':
      return 'YHQ 19-bandi: Qorong‘i vaqtda nur qaytaruvchi jilet (V) kiyish piyodaning haydovchiga ko‘rinish masofasini 30 metrdan 150 metrgacha oshiradi.';
    case 'ped_npc_hit':
      return 'Harakatlanayotgan avtomobil oldiga to‘satdan chiqish hayot uchun o‘ta xavfli — doim xavfsiz masofa va o‘tish joyidan foydalaning.';
    default:
      return 'O‘zbekiston Respublikasi Yo‘l harakati qoidalariga qat’iy amal qilish barcha ishtirokchilar xavfsizligini ta’minlaydi.';
  }
}

export interface RulesCallbacks {
  onViolation: (id: string, messageUz: string, penalty: number, deductHeart?: boolean, skipSound?: boolean) => boolean;
  onGoodAction: (baseCoins: number, bonusScore: number, toastUz?: string) => void;
  onMasteredRule: (label: string) => void;
  onPedestrianYielded: () => void;
  onSignNearby: (type: SignType | null) => void;
  onOfficerHint: (gesture: 'go_straight' | 'stop_all' | 'stop_facing' | null) => void;
  onStopProgress: (ratio: number | null, label?: string) => void;
  onOffRoadAudio: () => void;
  onCheckpointPassed: (idx: number, total: number) => void;
  onQuizOrbHit: (signType?: SignType) => void;
  onFinishLevel: (passed: boolean) => void;
  onToastViolationInfo: (msg: string) => void;
}

const TRAFFIC_LIGHT_COOLDOWN_SEC = 4.0;

// Exact Pedestrian Crosswalk OBB & State Machine Constants
export const CROSSWALK_ZEBRA_HALF_D = 1.8; // Painted zebra stripes span [-1.8m, +1.8m]
export const CROSSWALK_STOP_LINE_DIST = 3.5; // White STOP line sits 3.5m before zebra edge -> ±5.3m
export const CROSSWALK_STOP_LINE_Z = CROSSWALK_ZEBRA_HALF_D + CROSSWALK_STOP_LINE_DIST; // 5.3m
export const CROSSWALK_WAIT_MIN_BEFORE_STOP = 1.5; // Box A starts 1.5m before stop line
export const CROSSWALK_WAIT_MAX_BEFORE_STOP = 12.0; // Box A extends 12m before stop line
export const CROSSWALK_YIELD_LOCK_SEC = 8.0; // 8-second immunity after YIELDED_OK
export const CROSSWALK_VIOLATION_COOLDOWN_SEC = 6.0; // 6-second cooldown after violation
export const PLAYER_FRONT_BUMPER_OFFSET = 2.25; // Half-length of ~4.5m car

export type CrosswalkState = 'IDLE' | 'WAITING' | 'YIELDED_OK' | 'VIOLATED';

export interface CrosswalkTracker {
  state: CrosswalkState;
  lockTimer: number;
  cooldownTimer: number;
}

export interface CrosswalkEvalResult {
  state: CrosswalkState;
  inWaitZone: boolean;
  stoppedBeforeZebra: boolean;
  bumperInZebraZone: boolean;
  rewardTriggered: boolean;
  violationTriggered: boolean;
}

/**
 * Pure, deterministic OBB + State Machine evaluator for pedestrian crosswalks.
 * Exported directly so automated tests verify the exact same production logic!
 *
 * Box A (WAIT_ZONE): 1.5m to 12m BEFORE the white STOP line in the car's approach direction
 *   (plus any stop strictly before ZEBRA_ZONE up to 12m before the stop line).
 * Box B (ZEBRA_ZONE): Strictly ON the painted white zebra stripes only (|lx| <= roadWidth/2, |lz| <= 1.8m).
 */
export function evaluateCrosswalkStateMachine(
  tracker: CrosswalkTracker,
  cw: CrosswalkDef,
  carX: number,
  carZ: number,
  carRotY: number,
  carSpeedKmh: number,
  isPedestrianOnRoad: boolean,
  dt: number
): CrosswalkEvalResult {
  // 1. Tick lock & cooldown timers
  if (tracker.lockTimer > 0) {
    tracker.lockTimer = Math.max(0, tracker.lockTimer - dt);
    if (tracker.lockTimer === 0 && tracker.state === 'YIELDED_OK') {
      tracker.state = 'IDLE';
    }
  }
  if (tracker.cooldownTimer > 0) {
    tracker.cooldownTimer = Math.max(0, tracker.cooldownTimer - dt);
    if (tracker.cooldownTimer === 0 && tracker.state === 'VIOLATED') {
      tracker.state = 'IDLE';
    }
  }

  // 2. Transform car center & front bumper into crosswalk OBB local space
  const cos = Math.cos(cw.rotY);
  const sin = Math.sin(cw.rotY);

  const dx = carX - cw.x;
  const dz = carZ - cw.z;
  const carLx = dx * cos - dz * sin;
  const carLz = dx * sin + dz * cos;

  // Car forward vector (rotY = 0 faces -Z)
  const fwdX = -Math.sin(carRotY);
  const fwdZ = -Math.cos(carRotY);
  const bumperX = carX + fwdX * PLAYER_FRONT_BUMPER_OFFSET;
  const bumperZ = carZ + fwdZ * PLAYER_FRONT_BUMPER_OFFSET;

  const bdx = bumperX - cw.x;
  const bdz = bumperZ - cw.z;
  const bumperLx = bdx * cos - bdz * sin;
  const bumperLz = bdx * sin + bdz * cos;

  // Determine which side of the crosswalk the car is approaching from (+1 = approaching from +Z toward -Z)
  const fwdLz = fwdX * sin + fwdZ * cos;
  const approachSign = fwdLz <= 0 ? 1 : -1;

  const halfRoad = cw.roadWidth / 2;
  const bumperSignedZ = bumperLz * approachSign;
  const carSignedZ = carLz * approachSign;

  // Box A (WAIT_ZONE): 1.5m to 12m before the white STOP line (in approach direction)
  const distBeforeStopLine = bumperSignedZ - CROSSWALK_STOP_LINE_Z;
  const inWaitZone =
    Math.abs(carLx) <= halfRoad + 1.2 &&
    distBeforeStopLine >= CROSSWALK_WAIT_MIN_BEFORE_STOP &&
    distBeforeStopLine <= CROSSWALK_WAIT_MAX_BEFORE_STOP;

  // Also count stopping cleanly right at the stop line / anywhere strictly before ZEBRA_ZONE
  const stoppedBeforeZebra =
    Math.abs(carLx) <= halfRoad + 1.2 &&
    bumperSignedZ > CROSSWALK_ZEBRA_HALF_D + 0.05 &&
    carSignedZ <= CROSSWALK_STOP_LINE_Z + CROSSWALK_WAIT_MAX_BEFORE_STOP;

  // Box B (ZEBRA_ZONE): Strictly ON the painted white zebra stripes only (front bumper past stop line)
  const bumperInZebraZone =
    Math.abs(bumperLx) <= halfRoad + 0.05 && Math.abs(bumperLz) <= CROSSWALK_ZEBRA_HALF_D;

  // Reset WAITING if player drove/backed far away without crossing
  if (tracker.state === 'WAITING' && Math.hypot(dx, dz) > 26) {
    tracker.state = 'IDLE';
  }

  let rewardTriggered = false;
  let violationTriggered = false;

  // 3. YIELDED_OK 8-second lock: ZERO chance of false violation while driving through!
  if (tracker.state === 'YIELDED_OK') {
    return {
      state: tracker.state,
      inWaitZone,
      stoppedBeforeZebra,
      bumperInZebraZone,
      rewardTriggered: false,
      violationTriggered: false,
    };
  }

  // 4. Reward Path (Yielding)
  if (isPedestrianOnRoad) {
    if ((inWaitZone || stoppedBeforeZebra) && !bumperInZebraZone && carSpeedKmh < 3.0) {
      if (tracker.state === 'IDLE') {
        tracker.state = 'WAITING';
      }
    }
  } else if (tracker.state === 'WAITING') {
    // Pedestrian just finished crossing while player waited cleanly!
    tracker.state = 'YIELDED_OK';
    tracker.lockTimer = CROSSWALK_YIELD_LOCK_SEC;
    rewardTriggered = true;
    return {
      state: tracker.state,
      inWaitZone,
      stoppedBeforeZebra,
      bumperInZebraZone,
      rewardTriggered: true,
      violationTriggered: false,
    };
  }

  // 5. Violation Path — ALL FOUR conditions must be simultaneously true:
  //    (1) isPedestrianOnRoad === true
  //    (2) Front bumper enters ZEBRA_ZONE (past the white stop line)
  //    (3) carSpeedKmh > 4.0
  //    (4) Crosswalk state is NOT YIELDED_OK and NOT on cooldown
  if (
    isPedestrianOnRoad &&
    bumperInZebraZone &&
    carSpeedKmh > 4.0 &&
    tracker.cooldownTimer <= 0
  ) {
    tracker.state = 'VIOLATED';
    tracker.cooldownTimer = CROSSWALK_VIOLATION_COOLDOWN_SEC;
    violationTriggered = true;
  }

  return {
    state: tracker.state,
    inWaitZone,
    stoppedBeforeZebra,
    bumperInZebraZone,
    rewardTriggered,
    violationTriggered,
  };
}

/**
 * Dedicated Uzbekistan YHQ Traffic Rules Engine.
 * Features foolproof State-Machine + OBB Pedestrian Crosswalk Detection:
 *   - Box A (WAIT_ZONE): 1.5m..12m before the white STOP line (plus stopping cleanly before ZEBRA_ZONE)
 *   - Box B (ZEBRA_ZONE): strictly ON the painted white zebra stripes only
 *   - YIELDED_OK awards +30 ball / +15 tanga and locks the crosswalk for 8.0 seconds
 *   - Violation requires all 4 strict conditions and applies a 6.0-second cooldown
 */
export class TrafficRulesEngine {
  public currentSpeedLimit = 50;
  public currentMinSpeed = 0;
  public isOffRoad = false;
  public fuelPercent: number | null = null;
  public timeRemainingSec: number | null = null;
  public checkpointIdx = 0;

  private speedGraceTimer = 0;
  private fuelRefilled = false;
  private speedingCooldown = 0;
  private minSpeedCooldown = 0;
  private offRoadCooldown = 0;
  private noOvertakeCooldown = 0;
  private solidLineCooldown = 0;
  private noStoppingCooldown = 0;
  private headlightCooldown = 0;
  private seatbeltCooldown = 0;
  private parkingHoldTimer = 0;

  private trafficLightCooldown = new Map<string, number>();
  private officerCooldown = new Map<string, number>();
  private officerWaited = new Set<string>();
  private prevZByOfficer = new Map<string, number>();

  private crosswalkTrackers = new Map<string, CrosswalkTracker>();

  private rwWaitedClosed = new Set<string>();
  private rwRewarded = new Set<string>();
  private tlWaitedRed = new Set<string>();
  private prevProjByLight = new Map<string, number>();

  private stopZoneHold = new Map<string, number>();
  private stopZoneCompleted = new Set<string>();
  private stopZoneViolated = new Set<string>();
  private turnZoneChecked = new Set<string>();
  private noEntryViolated = new Set<string>();

  public reset(level: LevelConfig): void {
    this.currentSpeedLimit = level.defaultSpeedLimit;
    this.currentMinSpeed = 0;
    this.speedGraceTimer = 0;
    this.isOffRoad = false;
    this.fuelPercent = level.fuelStart ?? null;
    this.fuelRefilled = false;
    this.timeRemainingSec = level.timeLimitSec ?? null;
    this.checkpointIdx = 0;

    this.speedingCooldown = 0;
    this.minSpeedCooldown = 0;
    this.offRoadCooldown = 0;
    this.noOvertakeCooldown = 0;
    this.solidLineCooldown = 0;
    this.noStoppingCooldown = 0;
    this.headlightCooldown = 0;
    this.seatbeltCooldown = 0;
    this.parkingHoldTimer = 0;

    this.trafficLightCooldown.clear();
    this.officerCooldown.clear();
    this.officerWaited.clear();
    this.prevZByOfficer.clear();
    this.crosswalkTrackers.clear();
    this.rwWaitedClosed.clear();
    this.rwRewarded.clear();
    this.tlWaitedRed.clear();
    this.prevProjByLight.clear();
    this.stopZoneHold.clear();
    this.stopZoneCompleted.clear();
    this.stopZoneViolated.clear();
    this.turnZoneChecked.clear();
    this.noEntryViolated.clear();
  }

  public update(
    dt: number,
    levelElapsed: number,
    level: LevelConfig,
    city: BuiltCity,
    player: PlayerVehicle,
    pedestrians: PedestrianManager | null,
    headlightsRequired: boolean,
    _drive: DriveInput,
    cb: RulesCallbacks
  ): void {
    const px = player.root.position.x;
    const pz = player.root.position.z;
    const speedKmh = player.getSpeedKmh();

    // Tick cooldowns
    if (this.speedingCooldown > 0) this.speedingCooldown -= dt;
    if (this.minSpeedCooldown > 0) this.minSpeedCooldown -= dt;
    if (this.offRoadCooldown > 0) this.offRoadCooldown -= dt;
    if (this.noOvertakeCooldown > 0) this.noOvertakeCooldown -= dt;
    if (this.solidLineCooldown > 0) this.solidLineCooldown -= dt;
    if (this.noStoppingCooldown > 0) this.noStoppingCooldown -= dt;
    if (this.headlightCooldown > 0) this.headlightCooldown -= dt;
    if (this.seatbeltCooldown > 0) this.seatbeltCooldown -= dt;

    for (const [id, cd] of this.trafficLightCooldown.entries()) {
      if (cd > 0) this.trafficLightCooldown.set(id, Math.max(0, cd - dt));
    }
    for (const [id, cd] of this.officerCooldown.entries()) {
      if (cd > 0) this.officerCooldown.set(id, Math.max(0, cd - dt));
    }

    // Time-trial countdown
    if (this.timeRemainingSec !== null) {
      this.timeRemainingSec -= dt;
      if (this.timeRemainingSec <= 0) {
        if (cb.onViolation('timeout', 'Belgilangan vaqt tugadi!', 50)) return;
        cb.onFinishLevel(false);
        return;
      }
    }

    // Fuel drain & AYOQSH (6.3) refill
    if (this.fuelPercent !== null) {
      if (speedKmh > 2) {
        this.fuelPercent = Math.max(0, this.fuelPercent - dt * 1.65);
      }
      if (level.serviceStations) {
        for (const ss of level.serviceStations) {
          if (Math.abs(px - ss.x) <= ss.halfW && Math.abs(pz - ss.z) <= ss.halfD) {
            if (!this.fuelRefilled) {
              this.fuelRefilled = true;
              this.fuelPercent = 100;
              cb.onMasteredRule('AYOQSH (6.3) — Yoqilg‘i to‘ldirildi');
              cb.onGoodAction(20, 30, 'AYOQSH: Yoqilg‘i 100% to‘ldirildi! (+30 ball)');
            }
          }
        }
      }
      if (this.fuelPercent <= 0) {
        if (cb.onViolation('no_fuel', 'Yoqilg‘i tugab qoldi! AYOQSH (6.3) ga kiring!', 40)) return;
        cb.onFinishLevel(false);
        return;
      }
    }

    // Seatbelt check
    if (!player.seatbeltOn && speedKmh > 14 && this.seatbeltCooldown <= 0) {
      this.seatbeltCooldown = 8.0;
      if (cb.onViolation('seatbelt', 'Xavfsizlik kamarini taqing! (B tugmasi)', 10)) return;
    }

    // Headlights check
    if (headlightsRequired && !player.headlightsOn && speedKmh > 12 && this.headlightCooldown <= 0) {
      this.headlightCooldown = 7.0;
      if (cb.onViolation('headlights', 'Kechasi/yomon ob-havoda faralarni (L) yoqing!', 15)) return;
    }

    // Off-Road / Sidewalk Detection
    this.isOffRoad = !isPointOnLegalRoad(px, pz, level, 0.72);
    if (this.isOffRoad && speedKmh > 1.8 && this.offRoadCooldown <= 0) {
      this.offRoadCooldown = 4.0;
      cb.onOffRoadAudio();
      if (
        cb.onViolation(
          'off_road',
          'Yo‘ldan chiqib ketdingiz! Faqat belgilangan yo‘lda harakatlaning!',
          20,
          false,
          true
        )
      ) {
        return;
      }
    }

    // Speed limit & Minimal speed lookup
    let activeLimit = level.defaultSpeedLimit;
    let activeMin = 0;
    for (const sz of level.speedZones) {
      if (Math.abs(px - sz.x) <= sz.halfW && Math.abs(pz - sz.z) <= sz.halfD) {
        activeLimit = sz.limitKmh;
        if (sz.minKmh) activeMin = sz.minKmh;
      }
    }
    if (activeLimit < this.currentSpeedLimit) this.speedGraceTimer = 3.0;
    this.currentSpeedLimit = activeLimit;
    this.currentMinSpeed = activeMin;
    if (this.speedGraceTimer > 0) this.speedGraceTimer = Math.max(0, this.speedGraceTimer - dt);

    if (speedKmh > activeLimit + 5 && this.speedGraceTimer <= 0 && this.speedingCooldown <= 0) {
      this.speedingCooldown = 4.0;
      if (cb.onViolation('speeding', 'Tezlikni oshirdingiz!', 10)) return;
    }

    if (
      activeMin > 0 &&
      levelElapsed > 6.5 &&
      speedKmh > 5 &&
      speedKmh < activeMin - 8 &&
      this.minSpeedCooldown <= 0
    ) {
      this.minSpeedCooldown = 5.5;
      if (cb.onViolation('min_speed', `Minimal tezlik (${activeMin} km/soat) talabini buzdingiz!`, 10)) {
        return;
      }
    }

    // Solid white line crossing (1.1 / 1.3)
    if (level.solidLineZones) {
      for (const slz of level.solidLineZones) {
        if (
          Math.abs(px - slz.x) <= slz.halfW &&
          Math.abs(pz - slz.z) <= slz.halfD &&
          px < slz.lineX + 0.55 &&
          speedKmh > 4 &&
          this.solidLineCooldown <= 0
        ) {
          this.solidLineCooldown = 4.0;
          if (
            cb.onViolation(
              'solid_line',
              slz.doubleLine
                ? '1.3 qo‘shaloq uzluksiz chiziqni kesib o‘tdingiz!'
                : '1.1 uzluksiz oq chiziqni bosdingiz!',
              20
            )
          ) {
            return;
          }
        }
      }
    }

    // Nearest traffic sign card & voice announcement
    let nearestSign: { type: SignType; dist: number } | null = null;
    for (const s of level.signs) {
      const dist = Math.hypot(px - s.x, pz - s.z);
      if (dist <= 25 && (!nearestSign || dist < nearestSign.dist)) {
        nearestSign = { type: s.type, dist };
      }
    }
    cb.onSignNearby(nearestSign ? nearestSign.type : null);

    // Traffic Lights (strict 4-second violation cooldown per light)
    for (const tl of city.trafficLights) {
      const dx = px - tl.def.x;
      const dz = pz - tl.def.z;
      const proj = dx * tl.def.dirX + dz * tl.def.dirZ;
      const lat = Math.abs(dx * -tl.def.dirZ + dz * tl.def.dirX);
      const prevProj = this.prevProjByLight.get(tl.def.id);
      this.prevProjByLight.set(tl.def.id, proj);

      if (lat < 4.5 && proj <= -0.8 && proj >= -12.0 && speedKmh < 2.2 && tl.phase === 'red') {
        this.tlWaitedRed.add(tl.def.id);
      }
      if (prevProj === undefined) continue;

      const crossedStopLine = lat < 4.5 && prevProj < 0 && proj >= 0;
      if (crossedStopLine) {
        const cd = this.trafficLightCooldown.get(tl.def.id) ?? 0;
        if (tl.phase === 'red' && cd <= 0) {
          this.trafficLightCooldown.set(tl.def.id, TRAFFIC_LIGHT_COOLDOWN_SEC);
          this.tlWaitedRed.delete(tl.def.id);
          if (cb.onViolation('red_light', 'Qizil chiroqdan o‘tdingiz!', 30)) return;
        } else if (tl.phase === 'green') {
          cb.onMasteredRule('Svetofor chiroqlariga rioya');
          if (this.tlWaitedRed.has(tl.def.id)) {
            this.tlWaitedRed.delete(tl.def.id);
            cb.onGoodAction(10, 10, 'Svetoforda to‘g‘ri to‘xtadingiz! (+10 tanga)');
          }
        }
      }
    }

    // 3D YPX Traffic Officer Gestures
    let activeOfficerGesture: 'go_straight' | 'stop_all' | 'stop_facing' | null = null;
    for (const off of city.trafficOfficers) {
      const dist = Math.hypot(px - off.def.x, pz - off.def.z);
      if (dist < 46) activeOfficerGesture = off.gesture;

      const stopZ = off.def.stopLineZ;
      const prevZ = this.prevZByOfficer.get(off.def.id);
      this.prevZByOfficer.set(off.def.id, pz);

      const isStopGesture = off.gesture !== 'go_straight';
      if (pz > stopZ && pz < stopZ + 12 && speedKmh < 2.5 && isStopGesture) {
        this.officerWaited.add(off.def.id);
      }

      if (prevZ !== undefined && prevZ > stopZ && pz <= stopZ) {
        const cd = this.officerCooldown.get(off.def.id) ?? 0;
        if (isStopGesture && cd <= 0) {
          this.officerCooldown.set(off.def.id, 4.0);
          if (cb.onViolation('officer', 'YPX tartibga soluvchi ishorasiga bo‘ysunmadingiz!', 30)) return;
        } else if (!isStopGesture && this.officerWaited.has(off.def.id)) {
          this.officerWaited.delete(off.def.id);
          cb.onMasteredRule('YPX tartibga soluvchi ishoralariga amal');
          cb.onGoodAction(15, 25, 'YPX ishorasiga to‘g‘ri amal qildingiz! (+25 ball)');
        }
      }
    }
    cb.onOfficerHint(activeOfficerGesture);

    // FOOLPROOF STATE-MACHINE & OBB PEDESTRIAN CROSSWALK DETECTION
    if (pedestrians) {
      for (const cw of level.crosswalks) {
        let tracker = this.crosswalkTrackers.get(cw.id);
        if (!tracker) {
          tracker = { state: 'IDLE', lockTimer: 0, cooldownTimer: 0 };
          this.crosswalkTrackers.set(cw.id, tracker);
        }

        const isPedestrianOnRoad = pedestrians.isCrosswalkOccupied(cw.id);
        const evalRes = evaluateCrosswalkStateMachine(
          tracker,
          cw,
          px,
          pz,
          player.root.rotation.y,
          speedKmh,
          isPedestrianOnRoad,
          dt
        );

        // Visual Aid: subtly glow the white STOP LINE amber/green when a pedestrian is crossing
        const stopMat = city.crosswalkStopLines.get(cw.id);
        if (stopMat) {
          if (evalRes.state === 'YIELDED_OK' || evalRes.state === 'WAITING') {
            stopMat.emissive.setHex(0x22c55e);
            stopMat.emissiveIntensity = evalRes.state === 'WAITING' ? 0.95 : 0.65;
          } else if (isPedestrianOnRoad) {
            stopMat.emissive.setHex(0xf59e0b);
            stopMat.emissiveIntensity = 0.55 + Math.sin(levelElapsed * 6.0) * 0.25;
          } else {
            stopMat.emissive.setHex(0x000000);
            stopMat.emissiveIntensity = 0;
          }
        }

        if (evalRes.rewardTriggered) {
          cb.onMasteredRule('Piyodalarga yo‘l berish');
          cb.onPedestrianYielded();
          cb.onGoodAction(15, 30, 'Barakalla! Piyodaga to‘g‘ri yo‘l berdingiz! (+30 ball, +15 tanga)');
        }

        if (evalRes.violationTriggered) {
          if (cb.onViolation('pedestrian', 'Piyodaga yo‘l bermadingiz!', 30)) return;
        }
      }
    }

    // Railway Crossing Yielding Reward
    for (const rw of city.railwayCrossings) {
      const dist = Math.hypot(px - rw.def.x, pz - rw.def.z);
      if (rw.isClosed && dist >= 4.5 && dist <= 15 && speedKmh < 2.2) {
        this.rwWaitedClosed.add(rw.def.id);
      }
      if (!rw.isClosed && this.rwWaitedClosed.has(rw.def.id) && !this.rwRewarded.has(rw.def.id)) {
        this.rwRewarded.add(rw.def.id);
        cb.onMasteredRule('Temir yo‘l kesishmasida to‘g‘ri kutish');
        cb.onGoodAction(15, 25, 'Temir yo‘lda qoidaga rioya qildingiz! (+25 ball)');
      }
    }

    // STOP & Give Way Zones
    let showingStopBar = false;
    for (const sz of level.stopZones) {
      const dist = Math.hypot(px - sz.x, pz - sz.z);
      if (dist <= sz.radius && !this.stopZoneCompleted.has(sz.id)) {
        if (speedKmh < 2.5) {
          const held = (this.stopZoneHold.get(sz.id) ?? 0) + dt;
          this.stopZoneHold.set(sz.id, held);
          showingStopBar = true;
          cb.onStopProgress(
            held / sz.requiredHoldSec,
            sz.kind === 'stop'
              ? `STOP: ${Math.max(0, sz.requiredHoldSec - held).toFixed(1)} soniya kuting`
              : 'Yo‘l bering: tekshirilmoqda...'
          );
          if (held >= sz.requiredHoldSec) {
            this.stopZoneCompleted.add(sz.id);
            cb.onMasteredRule(
              sz.kind === 'stop' ? 'STOP belgisida to‘liq to‘xtash' : 'Yo‘l bering qoidasi'
            );
            cb.onGoodAction(
              10,
              0,
              sz.kind === 'stop' ? 'STOP qoidasi bajarildi! (+10 tanga)' : 'Yo‘l berish bajarildi!'
            );
          }
        } else if (sz.kind === 'stop') {
          showingStopBar = true;
          cb.onStopProgress(0, 'STOP belgisida to‘liq to‘xtang!');
        }
      } else if (
        dist > sz.radius + 3 &&
        pz < sz.z - 4 &&
        !this.stopZoneCompleted.has(sz.id) &&
        !this.stopZoneViolated.has(sz.id) &&
        sz.kind === 'stop'
      ) {
        this.stopZoneViolated.add(sz.id);
        if (cb.onViolation('stop_sign', 'STOP belgisida to‘xtamadingiz!', 20)) return;
      }
    }

    // No-Overtaking Zones
    if (level.noOvertakingZones) {
      for (const noz of level.noOvertakingZones) {
        if (
          Math.abs(px - noz.x) <= noz.halfW &&
          Math.abs(pz - noz.z) <= noz.halfD &&
          Math.abs(px - noz.legalLaneX) > noz.laneHalfW &&
          speedKmh > 5.0 &&
          this.noOvertakeCooldown <= 0
        ) {
          this.noOvertakeCooldown = 4.0;
          if (
            cb.onViolation(
              'no_overtaking',
              'Quvib o‘tish taqiqlangan (3.20) hududda qarama-qarshi bo‘lakka chiqdingiz!',
              25
            )
          ) {
            return;
          }
        }
      }
    }

    // Parking & No-Stopping Zones
    if (level.parkingZones) {
      let inAllowedBay = false;
      for (const pzDef of level.parkingZones) {
        const inside = Math.abs(px - pzDef.x) <= pzDef.halfW && Math.abs(pz - pzDef.z) <= pzDef.halfD;
        if (!inside) continue;
        if (!pzDef.allowed && speedKmh < 2.0 && this.noStoppingCooldown <= 0) {
          this.noStoppingCooldown = 4.0;
          if (cb.onViolation('no_stopping', 'To‘xtash taqiqlangan (3.27) hududda to‘xtadingiz!', 20)) {
            return;
          }
        } else if (pzDef.allowed) {
          inAllowedBay = true;
          if (speedKmh < 2.0) {
            this.parkingHoldTimer += dt;
            showingStopBar = true;
            cb.onStopProgress(this.parkingHoldTimer / 1.5, 'Avtoturargoh (P): Parkovka tasdiqlanmoqda...');
            if (this.parkingHoldTimer >= 1.5) {
              cb.onMasteredRule('Qonuniy avtoturargohga parkovka');
              cb.onFinishLevel(true);
              return;
            }
          } else {
            showingStopBar = true;
            cb.onStopProgress(0, 'Parkovka uchun to‘liq to‘xtang!');
          }
        }
      }
      if (!inAllowedBay) this.parkingHoldTimer = 0;
    }

    if (!showingStopBar) cb.onStopProgress(null);

    // Turn Signal Zones (Q / E)
    for (const tz of level.turnZones) {
      if (this.turnZoneChecked.has(tz.id)) continue;
      if (Math.hypot(px - tz.x, pz - tz.z) <= tz.radius) {
        this.turnZoneChecked.add(tz.id);
        if (player.signal === tz.expectedSignal) {
          cb.onMasteredRule(`Burilish chirog‘i: ${tz.labelUz}`);
          cb.onGoodAction(10, 0, 'Burilish chirog‘i to‘g‘ri yoqildi! (+10 tanga)');
        } else {
          if (cb.onViolation('turn_signal', 'Burilish chirog‘ini yoqmadingiz!', 10)) return;
        }
      }
    }

    // No Entry ("Kirpich" 3.1) Zones
    for (const ne of level.noEntryZones) {
      if (this.noEntryViolated.has(ne.id)) continue;
      if (Math.hypot(px - ne.x, pz - ne.z) <= ne.radius) {
        this.noEntryViolated.add(ne.id);
        if (cb.onViolation('no_entry', 'Kirish taqiqlangan (Kirpich 3.1) ko‘chaga kirdingiz!', 30)) {
          return;
        }
      }
    }

    // Sequential Ordered Checkpoints
    const cps = city.checkpoints;
    if (this.checkpointIdx < cps.length) {
      const activeCp = cps[this.checkpointIdx];
      if (Math.hypot(px - activeCp.def.x, pz - activeCp.def.z) <= activeCp.def.radius) {
        activeCp.passed = true;
        activeCp.group.visible = false;
        this.checkpointIdx++;
        cb.onCheckpointPassed(this.checkpointIdx, cps.length);
      }
    }
    for (let i = 0; i < cps.length; i++) {
      cps[i].group.visible = i === this.checkpointIdx;
    }

    // Quiz Orbs
    for (const qo of city.quizOrbs) {
      if (qo.collected) {
        if (level.isFreeRoam) {
          qo.respawnTimer -= dt;
          if (qo.respawnTimer <= 0) {
            qo.collected = false;
            qo.group.visible = true;
          }
        }
        continue;
      }
      if (Math.hypot(px - qo.def.x, pz - qo.def.z) <= 3.1) {
        qo.collected = true;
        qo.group.visible = false;
        qo.respawnTimer = 25;
        cb.onQuizOrbHit(qo.def.signType);
        return;
      }
    }

    // Finish Zone Check
    if (!level.isFreeRoam) {
      const distFinish = Math.hypot(px - level.finish.x, pz - level.finish.z);
      if (distFinish <= level.finish.radius) {
        if (this.checkpointIdx < cps.length) {
          if (this.offRoadCooldown <= 0) {
            this.offRoadCooldown = 3.0;
            cb.onToastViolationInfo('Avval yo‘ldagi barcha nazorat nuqtalaridan o‘ting!');
          }
        } else {
          cb.onMasteredRule(`${level.defaultSpeedLimit} km/soat tezlik nazorati`);
          cb.onFinishLevel(true);
        }
      }
    }
  }
}
