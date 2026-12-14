import * as THREE from 'three';
import { AutodromeExerciseId } from '../types';
import {
  AUTODROME_EXERCISES,
  AutodromeExerciseMeta,
  AutodromeSceneData,
  sampleAutodromeRamp,
} from '../world/AutodromeBuilder';

export interface AutodromeEvent {
  type: 'info' | 'success' | 'penalty' | 'exercise_done' | 'exam_done';
  messageUz: string;
  deltaScore?: number;
  exerciseId?: AutodromeExerciseId;
  nextSpawn?: { x: number; z: number; rotY: number };
}

export interface AutodromeHudSnapshot {
  isFullExam: boolean;
  activeExercise: AutodromeExerciseMeta;
  completedIds: AutodromeExerciseId[];
  stepHintUz: string;
  progressPct: number;
  score: number;
  conesHit: number;
  rollbackWarning: boolean;
}

const SLALOM_GATES: Array<{ x: number; z: number }> = [
  { x: 35.2, z: 20 },
  { x: 40.8, z: 6 },
  { x: 35.2, z: -8 },
  { x: 40.2, z: -22 },
];

export class AutodromeEngine {
  private isFullExam = true;
  private queue: AutodromeExerciseId[] = [];
  private activeIdx = 0;
  public completedIds: AutodromeExerciseId[] = [];
  public score = 100;
  public conesHit = 0;
  public finished = false;

  // Per-exercise state machines
  private estakadaStopped = false;
  private estakadaHoldSec = 0;
  private estakadaStopZ = 0;
  private estakadaRollbackWarned = false;

  private parallelUsedReverse = false;
  private parallelHoldSec = 0;

  private garageUsedReverse = false;
  private garageHoldSec = 0;

  private slalomGateIdx = 0;

  private turn3EnteredBox = false;
  private turn3UsedReverse = false;
  private turn3TurnedAround = false;

  private stepHintUz = '';
  private progressPct = 0;
  private transitionDelay = 0;
  private pendingNextSpawn: { x: number; z: number; rotY: number } | null = null;
  private animTime = 0;

  public start(mode: AutodromeExerciseId | 'all'): { x: number; z: number; rotY: number } {
    this.isFullExam = mode === 'all';
    this.queue =
      mode === 'all'
        ? ['estakada', 'parallel', 'garage', 'slalom', 'turn3']
        : [mode];
    this.activeIdx = 0;
    this.completedIds = [];
    this.score = 100;
    this.conesHit = 0;
    this.finished = false;
    this.transitionDelay = 0;
    this.pendingNextSpawn = null;
    this.resetExerciseSubState();
    const meta = this.getActiveMeta();
    return { ...meta.spawn };
  }

  public getActiveId(): AutodromeExerciseId {
    return this.queue[Math.min(this.activeIdx, this.queue.length - 1)] ?? 'estakada';
  }

  public getActiveMeta(): AutodromeExerciseMeta {
    const id = this.getActiveId();
    return AUTODROME_EXERCISES.find((e) => e.id === id) ?? AUTODROME_EXERCISES[0];
  }

  private resetExerciseSubState(): void {
    this.estakadaStopped = false;
    this.estakadaHoldSec = 0;
    this.estakadaStopZ = 0;
    this.estakadaRollbackWarned = false;
    this.parallelUsedReverse = false;
    this.parallelHoldSec = 0;
    this.garageUsedReverse = false;
    this.garageHoldSec = 0;
    this.slalomGateIdx = 0;
    this.turn3EnteredBox = false;
    this.turn3UsedReverse = false;
    this.turn3TurnedAround = false;
    this.progressPct = 0;
    this.stepHintUz = this.getActiveMeta().instructionUz;
  }

  public update(
    dt: number,
    sceneData: AutodromeSceneData,
    carX: number,
    carZ: number,
    carYaw: number,
    signedSpeedMs: number,
    handbrakeOrBrake: boolean
  ): AutodromeEvent[] {
    const events: AutodromeEvent[] = [];
    if (this.finished) return events;

    this.animTime += dt;

    // Smooth cone tipping animation + 3-circle hull collision against standing cones
    const fwdX = -Math.sin(carYaw);
    const fwdZ = -Math.cos(carYaw);
    const carCenters: Array<[number, number]> = [
      [carX + fwdX * 1.35, carZ + fwdZ * 1.35],
      [carX, carZ],
      [carX - fwdX * 1.35, carZ - fwdZ * 1.35],
    ];

    for (let i = 0; i < sceneData.cones.length; i++) {
      const cone = sceneData.cones[i];
      if (cone.knocked) {
        if (cone.fallAngle < Math.PI * 0.48) {
          cone.fallAngle = Math.min(Math.PI * 0.48, cone.fallAngle + dt * 6.5);
          cone.mesh.rotation.x = cone.fallDirZ * cone.fallAngle;
          cone.mesh.rotation.z = -cone.fallDirX * cone.fallAngle;
        }
        continue;
      }

      let hit = false;
      for (let c = 0; c < 3; c++) {
        const dx = cone.x - carCenters[c][0];
        const dz = cone.z - carCenters[c][1];
        const minD = 0.88 + cone.radius;
        if (dx * dx + dz * dz < minD * minD) {
          hit = true;
          const len = Math.hypot(dx, dz) || 1;
          cone.fallDirX = dx / len;
          cone.fallDirZ = dz / len;
          break;
        }
      }

      if (hit) {
        cone.knocked = true;
        this.conesHit++;
        this.score = Math.max(0, this.score - 15);
        events.push({
          type: 'penalty',
          messageUz: 'Konusni urib yubordingiz! (-15 ball)',
          deltaScore: -15,
        });
      }
    }

    // Handle smooth transition to next exercise in Full Exam mode
    if (this.transitionDelay > 0) {
      this.transitionDelay -= dt;
      if (this.transitionDelay <= 0 && this.pendingNextSpawn) {
        const nextSpawn = this.pendingNextSpawn;
        this.pendingNextSpawn = null;
        this.resetExerciseSubState();
        events.push({
          type: 'info',
          messageUz: `Keyingi mashq: ${this.getActiveMeta().titleUz}`,
          nextSpawn,
        });
      }
      return events;
    }

    const activeId = this.getActiveId();
    const absSpeed = Math.abs(signedSpeedMs);
    let completedNow = false;

    // Highlight active target beacon
    const meta = this.getActiveMeta();
    const pulse = 0.92 + Math.sin(this.animTime * 4.5) * 0.12;
    sceneData.beaconRing.scale.set(pulse, pulse, 1);

    if (activeId === 'estakada') {
      const ramp = sampleAutodromeRamp(carX, carZ, carYaw);
      sceneData.beaconRing.position.set(
        -34,
        this.estakadaStopped ? 2.22 : 1.15,
        this.estakadaStopped ? -1.5 : 10.8
      );
      sceneData.beaconRing.visible = true;

      const inStopZone = Math.abs(carX - -34) < 2.6 && carZ >= 8.0 && carZ <= 14.5;
      if (!this.estakadaStopped) {
        if (inStopZone) {
          if (absSpeed < 0.35 && handbrakeOrBrake) {
            this.estakadaHoldSec += dt;
            this.progressPct = Math.min(50, Math.round((this.estakadaHoldSec / 1.2) * 50));
            this.stepHintUz = `Qo‘l tormozini ushlab turing... (${Math.min(1.2, this.estakadaHoldSec).toFixed(1)}s / 1.2s)`;
            if (this.estakadaHoldSec >= 1.2) {
              this.estakadaStopped = true;
              this.estakadaStopZ = carZ;
              this.progressPct = 55;
              this.stepHintUz = 'Ajoyib! Endi ortga 30 sm dan ortiq siljimasdan gaz bosib tepalikdan o‘ting!';
              events.push({
                type: 'success',
                messageUz: 'Estakadada to‘g‘ri to‘xtadingiz! Endi ortga siljimasdan tepaga chiqing.',
              });
            }
          } else {
            this.estakadaHoldSec = Math.max(0, this.estakadaHoldSec - dt * 0.6);
            this.stepHintUz = 'Sariq chiziq oldida to‘liq to‘xtab, Space (Qo‘l tormozi) ni bosib turing!';
          }
        } else if (ramp.onRamp && carZ < 8.0) {
          this.stepHintUz = 'Sariq STOP chizig‘ida to‘xtamadingiz — orqaga qaytib qiyalikda to‘xtang!';
        } else {
          this.stepHintUz = 'Estakada tepaligiga chiqing va sariq STOP chizig‘i oldida to‘xtang.';
        }
      } else {
        // Check 30 cm rollback limit!
        const rollbackMeters = carZ - this.estakadaStopZ;
        if (rollbackMeters > 0.30 && !this.estakadaRollbackWarned) {
          this.estakadaRollbackWarned = true;
          this.score = Math.max(0, this.score - 20);
          events.push({
            type: 'penalty',
            messageUz: 'Estakadada 30 sm dan ortiq ortga siljidingiz! (-20 ball)',
            deltaScore: -20,
          });
        }
        const climbFrac = THREE.MathUtils.clamp((this.estakadaStopZ - carZ) / (this.estakadaStopZ - 1.0), 0, 1);
        this.progressPct = 55 + Math.round(climbFrac * 45);
        if (Math.abs(carX - -34) < 2.8 && carZ < 1.5) {
          completedNow = true;
        }
      }
    } else if (activeId === 'parallel') {
      sceneData.beaconRing.position.set(-8.1, 0.08, 1.2);
      sceneData.beaconRing.visible = true;
      if (signedSpeedMs < -0.2) this.parallelUsedReverse = true;

      const inBay = carX >= -10.1 && carX <= -6.1 && carZ >= -2.9 && carZ <= 5.2;
      const aligned = Math.abs(Math.sin(carYaw)) < 0.34;

      if (inBay && aligned) {
        if (!this.parallelUsedReverse) {
          this.stepHintUz = 'Parallel parkovkaga ORQA YURISH (S / R) bilan kirish shart!';
        } else if (absSpeed < 0.45) {
          this.parallelHoldSec += dt;
          this.progressPct = Math.min(100, Math.round((this.parallelHoldSec / 1.2) * 100));
          this.stepHintUz = `Zo‘r! Katak ichida to‘xtab turing (${Math.min(1.2, this.parallelHoldSec).toFixed(1)}s / 1.2s)`;
          if (this.parallelHoldSec >= 1.2) completedNow = true;
        } else {
          this.stepHintUz = 'Katak ichidasiz — to‘liq to‘xtang!';
        }
      } else {
        this.parallelHoldSec = 0;
        this.progressPct = this.parallelUsedReverse ? 35 : 10;
        this.stepHintUz = this.parallelUsedReverse
          ? 'Konuslarga tegmasdan o‘ngdagi yashil katakka orqa bilan joylashing.'
          : 'Katak yonidan o‘ting va orqa yurish (S / R) bilan parallel joylashing.';
      }
    } else if (activeId === 'garage') {
      sceneData.beaconRing.position.set(19.4, 0.08, 4.3);
      sceneData.beaconRing.visible = true;
      if (signedSpeedMs < -0.2) this.garageUsedReverse = true;

      const inGarage = carX >= 16.3 && carX <= 22.4 && carZ >= 2.1 && carZ <= 6.5;
      // Car nose should face -X (exiting the garage, fwdX < -0.76)
      const facingOut = fwdX < -0.74;

      if (inGarage && facingOut) {
        if (!this.garageUsedReverse) {
          this.stepHintUz = 'Garajga ORQA YURISH (S / R) bilan kirish majburiy!';
        } else if (absSpeed < 0.45) {
          this.garageHoldSec += dt;
          this.progressPct = Math.min(100, Math.round((this.garageHoldSec / 1.2) * 100));
          this.stepHintUz = `Garaj ichida to‘g‘ri joylashdingiz (${Math.min(1.2, this.garageHoldSec).toFixed(1)}s / 1.2s)`;
          if (this.garageHoldSec >= 1.2) completedNow = true;
        } else {
          this.stepHintUz = 'Garaj ichidasiz — to‘liq to‘xtang!';
        }
      } else {
        this.garageHoldSec = 0;
        this.progressPct = this.garageUsedReverse ? 40 : 10;
        this.stepHintUz = inGarage && !facingOut
          ? 'Mashinaning orqa qismi bilan (oldi chiqishga qaragan holda) kiring!'
          : 'Garaj qarshisidan 90° burilib, orqa bilan (S / R) garajga kiring.';
      }
    } else if (activeId === 'slalom') {
      const targetGate = SLALOM_GATES[Math.min(this.slalomGateIdx, SLALOM_GATES.length - 1)];
      sceneData.beaconRing.position.set(targetGate.x, 0.08, targetGate.z);
      sceneData.beaconRing.visible = true;

      for (let i = 0; i < sceneData.slalomGateMeshes.length; i++) {
        const mat = sceneData.slalomGateMeshes[i].material as THREE.MeshBasicMaterial;
        if (i < this.slalomGateIdx) {
          mat.color.setHex(0x10b981);
          mat.opacity = 0.25;
        } else if (i === this.slalomGateIdx) {
          mat.color.setHex(0x22c55e);
          mat.opacity = 0.85;
        } else {
          mat.color.setHex(0x38bdf8);
          mat.opacity = 0.45;
        }
      }

      const dist = Math.hypot(carX - targetGate.x, carZ - targetGate.z);
      if (dist < 3.4) {
        this.slalomGateIdx++;
        this.progressPct = Math.round((this.slalomGateIdx / SLALOM_GATES.length) * 100);
        if (this.slalomGateIdx >= SLALOM_GATES.length) {
          completedNow = true;
        } else {
          events.push({
            type: 'success',
            messageUz: `Ilon izi darvozasi ${this.slalomGateIdx}/${SLALOM_GATES.length} o‘tildi!`,
          });
        }
      }
      this.stepHintUz = `S-simon yo‘lakdan konuslarga tegmasdan o‘ting (${this.slalomGateIdx}/${SLALOM_GATES.length} darvoza).`;
    } else if (activeId === 'turn3') {
      sceneData.beaconRing.position.set(this.turn3TurnedAround ? -10 : 6, 0.08, -38);
      sceneData.beaconRing.visible = true;

      const inBox = carX >= -7.0 && carX <= 15.0 && carZ >= -44.0 && carZ <= -32.0;
      if (inBox) this.turn3EnteredBox = true;
      if (inBox && signedSpeedMs < -0.2) this.turn3UsedReverse = true;

      // Entered heading East (fwdX > 0.7). Turning around 180° means nose faces West (fwdX < -0.78)
      if (this.turn3EnteredBox && fwdX < -0.76) {
        this.turn3TurnedAround = true;
      }

      if (!this.turn3EnteredBox) {
        this.progressPct = 10;
        this.stepHintUz = 'Tor maydonchaga kiring (oldinga yuring).';
      } else if (!this.turn3TurnedAround) {
        this.progressPct = this.turn3UsedReverse ? 55 : 30;
        this.stepHintUz = 'Konuslarga tegmasdan orqa yurish (S / R) yordamida 180° qayrilib oling!';
      } else {
        this.progressPct = 80;
        this.stepHintUz = 'Ajoyib qayrildingiz! Endi kirish yo‘lagidan chapga (G‘arbga) chiqing.';
        if (carX < -8.2 && fwdX < -0.65) {
          completedNow = true;
        }
      }
    }

    // Update pad highlights
    for (const ex of AUTODROME_EXERCISES) {
      const pad = sceneData.padMeshes[ex.id];
      const mat = pad.material as THREE.MeshBasicMaterial;
      if (this.completedIds.includes(ex.id)) {
        mat.color.setHex(0x10b981);
        mat.opacity = 0.16;
      } else if (ex.id === activeId) {
        mat.color.setHex(0x22c55e);
        mat.opacity = 0.24 + Math.sin(this.animTime * 4) * 0.07;
      } else {
        mat.color.setHex(0x64748b);
        mat.opacity = 0.08;
      }
    }

    if (completedNow) {
      if (!this.completedIds.includes(activeId)) {
        this.completedIds.push(activeId);
      }
      this.progressPct = 100;
      events.push({
        type: 'exercise_done',
        exerciseId: activeId,
        messageUz: `Barakalla! "${meta.titleUz}" muvaffaqiyatli topshirildi!`,
      });

      if (this.activeIdx + 1 < this.queue.length) {
        this.activeIdx++;
        const nextMeta = this.getActiveMeta();
        this.pendingNextSpawn = { ...nextMeta.spawn };
        this.transitionDelay = 1.6;
      } else {
        this.finished = true;
        events.push({
          type: 'exam_done',
          messageUz: this.isFullExam
            ? 'TABRIKLAYMIZ! 3D Avtodrom Amaliy Imtihoni (5/5 mashq) muvaffaqiyatli topshirildi!'
            : `Mashq yakunlandi: ${meta.titleUz}!`,
        });
      }
    }

    return events;
  }

  public getHudSnapshot(): AutodromeHudSnapshot {
    return {
      isFullExam: this.isFullExam,
      activeExercise: this.getActiveMeta(),
      completedIds: [...this.completedIds],
      stepHintUz: this.stepHintUz,
      progressPct: this.progressPct,
      score: this.score,
      conesHit: this.conesHit,
      rollbackWarning: this.estakadaRollbackWarned,
    };
  }
}
