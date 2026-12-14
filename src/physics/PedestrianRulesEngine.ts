import { LevelConfig, SignType } from '../types';
import { BuiltCity, isPointOnLegalRoad } from '../world/CityBuilder';
import { PlayerPedestrian } from '../world/PlayerPedestrian';
import { DynamicVehicleCollider } from './CollisionSystem';

export interface PedRulesCallbacks {
  onViolation: (id: string, messageUz: string, penalty: number, deductHeart?: boolean) => boolean;
  onGoodAction: (baseCoins: number, bonusScore: number, toastUz?: string) => void;
  onMasteredRule: (label: string) => void;
  onSignNearby: (type: SignType | null) => void;
  onCheckpointPassed: (idx: number, total: number) => void;
  onQuizOrbHit: (signType?: SignType) => void;
  onFinishLevel: (passed: boolean) => void;
  onToastInfo: (msg: string) => void;
}

/**
 * Dedicated Uzbekistan YHQ Pedestrian Traffic Rules Engine ("Piyodalar Qoidalari").
 * Handles all 10 Pedestrian & Hybrid safety mechanics with strict per-rule cooldowns
 * so players get clear educational rewards and zero unfair spam violations.
 */
export class PedestrianRulesEngine {
  public checkpointIdx = 0;
  public lookedLeft = false;
  public lookedRight = false;
  public nearEnterCar = false;
  public onCrosswalk = false;
  public onAsphalt = false;

  private jaywalkCooldown = 0;
  private redLightCooldown = 0;
  private runCooldown = 0;
  private lookCooldown = 0;
  private blindSpotCooldown = 0;
  private prohibitedCooldown = 0;
  private vestCooldown = 0;
  private rainCooldown = 0;
  private infoCooldown = 0;

  private vestRewarded = false;
  private lookRewardedCw = new Set<string>();
  private waitedPedLight = new Set<string>();
  private rewardedPedLight = new Set<string>();
  private activeCwId: string | null = null;

  public reset(): void {
    this.checkpointIdx = 0;
    this.lookedLeft = false;
    this.lookedRight = false;
    this.nearEnterCar = false;
    this.onCrosswalk = false;
    this.onAsphalt = false;

    this.jaywalkCooldown = 0;
    this.redLightCooldown = 0;
    this.runCooldown = 0;
    this.lookCooldown = 0;
    this.blindSpotCooldown = 0;
    this.prohibitedCooldown = 0;
    this.vestCooldown = 0;
    this.rainCooldown = 0;
    this.infoCooldown = 0;

    this.vestRewarded = false;
    this.lookRewardedCw.clear();
    this.waitedPedLight.clear();
    this.rewardedPedLight.clear();
    this.activeCwId = null;
  }

  public recordLookDirection(dir: 'left' | 'right', cb: PedRulesCallbacks): void {
    if (dir === 'left') this.lookedLeft = true;
    else this.lookedRight = true;

    const cwKey = this.activeCwId ?? 'global';
    if (this.lookedLeft && this.lookedRight && !this.lookRewardedCw.has(cwKey)) {
      this.lookRewardedCw.add(cwKey);
      cb.onMasteredRule('O‘tishdan oldin chapga va o‘ngga qarash');
      cb.onGoodAction(10, 15, 'Barakalla! Avval chapga va o‘ngga qaradingiz! (+15 ball)');
    }
  }

  public recordVestEquipped(cb: PedRulesCallbacks): void {
    if (!this.vestRewarded) {
      this.vestRewarded = true;
      cb.onMasteredRule('Kechasi nur qaytaruvchi jilet kiyish');
      cb.onGoodAction(10, 20, 'A’lo! Nur qaytaruvchi jilet kiyildi (+20 ball)!');
    }
  }

  public update(
    dt: number,
    level: LevelConfig,
    city: BuiltCity,
    ped: PlayerPedestrian,
    npcColliders: DynamicVehicleCollider[],
    hitNpc: boolean,
    cb: PedRulesCallbacks
  ): void {
    if (this.jaywalkCooldown > 0) this.jaywalkCooldown -= dt;
    if (this.redLightCooldown > 0) this.redLightCooldown -= dt;
    if (this.runCooldown > 0) this.runCooldown -= dt;
    if (this.lookCooldown > 0) this.lookCooldown -= dt;
    if (this.blindSpotCooldown > 0) this.blindSpotCooldown -= dt;
    if (this.prohibitedCooldown > 0) this.prohibitedCooldown -= dt;
    if (this.vestCooldown > 0) this.vestCooldown -= dt;
    if (this.rainCooldown > 0) this.rainCooldown -= dt;
    if (this.infoCooldown > 0) this.infoCooldown -= dt;

    const px = ped.root.position.x;
    const pz = ped.root.position.z;

    if (hitNpc && this.jaywalkCooldown <= 0) {
      this.jaywalkCooldown = 3.5;
      if (cb.onViolation('ped_npc_hit', 'Avtomobil yo‘liga chiqib xavfli vaziyat yaratdingiz!', 30, true)) {
        return;
      }
    }

    // 1. Nearest traffic sign card
    let nearestSign: { type: SignType; dist: number } | null = null;
    for (const s of level.signs) {
      const d = Math.hypot(px - s.x, pz - s.z);
      if (d <= 16 && (!nearestSign || d < nearestSign.dist)) {
        nearestSign = { type: s.type, dist: d };
      }
    }
    cb.onSignNearby(nearestSign ? nearestSign.type : null);

    // 2. Check if pedestrian is on asphalt road and/or inside any legal zebra crosswalk
    this.onAsphalt = isPointOnLegalRoad(px, pz, level, -0.35);
    let insideCwId: string | null = null;
    let nearCwId: string | null = null;

    for (const cw of level.crosswalks) {
      const dx = px - cw.x;
      const dz = pz - cw.z;
      const cos = Math.cos(cw.rotY);
      const sin = Math.sin(cw.rotY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;

      if (Math.abs(lx) <= cw.roadWidth / 2 + 0.6 && Math.abs(lz) <= 2.4) {
        insideCwId = cw.id;
      }
      if (Math.abs(lx) <= cw.roadWidth / 2 + 4.5 && Math.abs(lz) <= 6.5) {
        nearCwId = cw.id;
      }
    }
    this.onCrosswalk = insideCwId !== null;
    if (nearCwId !== this.activeCwId) {
      this.activeCwId = nearCwId;
      // Reset look checkmarks when approaching a fresh unvisited crosswalk
      if (nearCwId && !this.lookRewardedCw.has(nearCwId)) {
        this.lookedLeft = false;
        this.lookedRight = false;
      }
    }

    // 3. Prohibited Pedestrian Zone (3.10) check (Level 6)
    if (level.prohibitedPedZones) {
      for (const pzDef of level.prohibitedPedZones) {
        if (
          Math.abs(px - pzDef.x) <= pzDef.halfW &&
          Math.abs(pz - pzDef.z) <= pzDef.halfD &&
          this.prohibitedCooldown <= 0
        ) {
          this.prohibitedCooldown = 5.0;
          if (
            cb.onViolation(
              'ped_prohibited',
              '3.10 «Piyodalar harakati taqiqlangan» hududga kirdingiz! Qonuniy o‘tish joyidan foydalaning!',
              25
            )
          ) {
            return;
          }
        }
      }
    }

    // 4. Night Reflective Vest check (Level 8)
    if (level.requireVestAtNight && !ped.vestOn && (this.onAsphalt || nearCwId) && this.vestCooldown <= 0) {
      this.vestCooldown = 6.5;
      if (
        cb.onViolation(
          'ped_no_vest',
          'Kechasi nur qaytaruvchi jiletni (V tugmasi) kiyib harakatlaning!',
          15
        )
      ) {
        return;
      }
    }

    // 5. School Zone Blind-Spot check behind parked buses/cars (Level 5)
    if (level.parkedHazards && this.onAsphalt && !this.onCrosswalk && this.blindSpotCooldown <= 0) {
      for (const ph of level.parkedHazards) {
        if (Math.hypot(px - ph.x, pz - ph.z) <= (ph.kind === 'bus' ? 5.2 : 3.6)) {
          this.blindSpotCooldown = 5.0;
          if (
            cb.onViolation(
              'ped_blind_spot',
              'To‘xtab turgan avtobus/mashina ortidan ko‘rmasdan yo‘lga chiqdingiz!',
              25
            )
          ) {
            return;
          }
        }
      }
    }

    // 6. Jaywalking check (stepping onto asphalt road outside zebra stripes — except courtyard L7!)
    if (this.onAsphalt && !this.onCrosswalk && !level.isResidentialZone && this.jaywalkCooldown <= 0) {
      this.jaywalkCooldown = 5.0;
      if (cb.onViolation('jaywalking', 'Belgilanmagan joydan yo‘lni kesib o‘tdingiz!', 20)) {
        return;
      }
    }

    // 7. Pedestrian Traffic Lights (Red Standing Man vs Green Walking Man — L2, L10)
    for (const pl of city.pedestrianLights) {
      const cwId = pl.def.crosswalkId;
      const distLight = Math.hypot(px - pl.def.x, pz - pl.def.z);

      if (distLight < 11.0 && !this.onAsphalt && pl.phase === 'red') {
        this.waitedPedLight.add(pl.def.id);
      }

      const crossingThis = cwId ? insideCwId === cwId : this.onCrosswalk && distLight < 10.5;
      if (crossingThis) {
        if (pl.phase === 'red' && this.redLightCooldown <= 0) {
          this.redLightCooldown = 5.0;
          if (cb.onViolation('ped_red_light', 'Qizil chiroqda o‘tdingiz! Yashil piyoda chirog‘ini kuting!', 30)) {
            return;
          }
        } else if (
          pl.phase === 'green' &&
          this.waitedPedLight.has(pl.def.id) &&
          !this.rewardedPedLight.has(pl.def.id)
        ) {
          this.rewardedPedLight.add(pl.def.id);
          cb.onMasteredRule('Piyodalar svetoforiga rioya');
          cb.onGoodAction(10, 25, 'Barakalla! Yashil piyoda chirog‘ida xavfsiz o‘tdingiz! (+25 ball)');
        }
      }
    }

    // 8. Look Left / Right (Q / E) check before crossing uncontrolled zebra (L3, L10)
    if (
      level.requireLookBothWays &&
      this.onCrosswalk &&
      insideCwId &&
      !this.lookRewardedCw.has(insideCwId) &&
      !(this.lookedLeft && this.lookedRight) &&
      this.lookCooldown <= 0
    ) {
      this.lookCooldown = 5.5;
      if (
        cb.onViolation(
          'ped_no_look',
          'Yo‘ldan o‘tishdan oldin chapga (Q) va o‘ngga (E) qarang!',
          15
        )
      ) {
        return;
      }
    }

    // 9. Running on crosswalk warning (L4 & all pedestrian levels)
    if (this.onAsphalt && ped.isRunning && this.runCooldown <= 0) {
      this.runCooldown = 5.0;
      if (cb.onViolation('ped_running', 'Yo‘ldan yugurib o‘tish xavfli! Tinch yurib o‘ting!', 15)) {
        return;
      }
    }

    // 10. Rain extra braking safety margin check (L9)
    if (level.isRain && this.onCrosswalk && this.rainCooldown <= 0) {
      for (const nc of npcColliders) {
        const d = Math.hypot(px - nc.x, pz - nc.z);
        if (d < 11.5 && d > 3.2) {
          this.rainCooldown = 5.5;
          cb.onToastInfo('Yomg‘irda mashinalar sekinroq to‘xtaydi — ehtiyot bo‘ling!');
          break;
        }
      }
    }

    // 11. Sequential Checkpoints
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

    // 12. Quiz Orbs
    for (const qo of city.quizOrbs) {
      if (qo.collected) continue;
      if (Math.hypot(px - qo.def.x, pz - qo.def.z) <= 2.3) {
        qo.collected = true;
        qo.group.visible = false;
        cb.onQuizOrbHit(qo.def.signType);
        return;
      }
    }

    // 13. Hybrid Enter-Car Zone detection (Level 10)
    if (level.enterCarZone) {
      const ez = level.enterCarZone;
      this.nearEnterCar = Math.hypot(px - ez.x, pz - ez.z) <= ez.radius;
    } else {
      this.nearEnterCar = false;
    }

    // 14. Finish Zone (for pure Pedestrian levels L1-L9; Hybrid L10 finishes by driving!)
    if (level.levelMode === 'pedestrian') {
      const distFinish = Math.hypot(px - level.finish.x, pz - level.finish.z);
      if (distFinish <= Math.max(2.8, level.finish.radius)) {
        if (this.checkpointIdx < cps.length) {
          if (this.infoCooldown <= 0) {
            this.infoCooldown = 3.0;
            cb.onToastInfo('Avval yo‘ldagi barcha nazorat nuqtalaridan o‘ting!');
          }
        } else {
          cb.onMasteredRule('Piyodalar YHQ xavfsizligi');
          cb.onFinishLevel(true);
        }
      }
    }
  }
}
