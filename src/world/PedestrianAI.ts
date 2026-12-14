import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { CrosswalkDef } from '../types';
import { BoxCollider } from '../physics/CollisionSystem';
import { TrafficLightRuntime } from './CityBuilder';

interface PedestrianAgent {
  root: THREE.Group;
  crosswalk: CrosswalkDef;
  side: 1 | -1;
  state: 'waiting' | 'looking' | 'crossing';
  stateTimer: number;
  offsetAlongCross: number;
  zOffset: number;
  walkPhase: number;
  mixer: THREE.AnimationMixer | null;
  walkAction: THREE.AnimationAction | null;
  headPivot: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  shirtMat: THREE.MeshStandardMaterial | null;
}

const SIDEWALK_Y = 0.15;
const ROAD_Y = 0.0;

/**
 * Pooled Pedestrian AI Manager:
 * - Strictly grounded on raised sidewalks (y = 0.15) and steps smoothly onto crosswalk (y = 0.0)
 * - Looks toward oncoming traffic before stepping off the curb
 * - Respects linked traffic lights and refuses to step directly into a fast-moving or overlapping car
 * - Never walks into solid buildings or spawns inside the player's car
 * - Walks at realistic human speed (~1.55 - 1.75 m/s)
 */
export class PedestrianManager {
  public readonly root = new THREE.Group();
  private template: THREE.Group;
  private animations: THREE.AnimationClip[];
  private pool: PedestrianAgent[] = [];
  private activeCount = 0;

  constructor(template: THREE.Group, animations: THREE.AnimationClip[] = []) {
    this.template = template;
    this.animations = animations;
  }

  public configure(crosswalks: CrosswalkDef[], playerSpawn?: { x: number; z: number }): void {
    const shirtPalette = [0x0ea5e9, 0xf97316, 0x10b981, 0x8b5cf6, 0xef4444, 0xeab308];
    let idx = 0;

    for (const cw of crosswalks) {
      const halfSpan = cw.roadWidth / 2 + 1.35;
      for (let i = 0; i < cw.pedestrianCount; i++) {
        let agent = this.pool[idx];
        if (!agent) {
          const cloned =
            this.animations.length > 0
              ? (SkeletonUtils.clone(this.template) as THREE.Group)
              : this.template.clone(true);
          const ped = cloned instanceof THREE.Group ? cloned : new THREE.Group().add(cloned);
          let shirtMat: THREE.MeshStandardMaterial | null = null;
          ped.traverse((obj) => {
            if (obj instanceof THREE.Mesh && obj.material && !Array.isArray(obj.material)) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              const mat = (obj.material as THREE.MeshStandardMaterial).clone();
              if (mat.name === 'Shirt') shirtMat = mat;
              obj.material = mat;
            }
          });
          let mixer: THREE.AnimationMixer | null = null;
          let walkAction: THREE.AnimationAction | null = null;
          if (this.animations.length > 0) {
            mixer = new THREE.AnimationMixer(ped);
            walkAction = mixer.clipAction(this.animations[0]);
            walkAction.play();
            walkAction.paused = true;
          }
          agent = {
            root: ped,
            crosswalk: cw,
            side: 1,
            state: 'waiting',
            stateTimer: 0,
            offsetAlongCross: 0,
            zOffset: 0,
            walkPhase: 0,
            mixer,
            walkAction,
            headPivot: ped.getObjectByName('HeadPivot') ?? null,
            armL: ped.getObjectByName('ArmLPivot') ?? null,
            armR: ped.getObjectByName('ArmRPivot') ?? null,
            legL: ped.getObjectByName('LegLPivot') ?? null,
            legR: ped.getObjectByName('LegRPivot') ?? null,
            shirtMat,
          };
          this.root.add(ped);
          this.pool.push(agent);
        }

        if (agent.shirtMat) {
          agent.shirtMat.color.setHex(shirtPalette[idx % shirtPalette.length]);
        }
        agent.root.scale.setScalar(cw.isSchoolZone ? 0.84 : 1.0);
        agent.root.visible = true;
        agent.crosswalk = cw;
        agent.side = i % 2 === 0 ? 1 : -1;
        agent.offsetAlongCross = -agent.side * halfSpan;
        agent.zOffset = i === 0 ? -0.7 : i === 1 ? 0.7 : 0;
        agent.state = i === 0 ? 'looking' : 'waiting';
        agent.stateTimer = 0.8 + i * 1.4;
        agent.walkPhase = idx * 1.7;

        // Guarantee pedestrian never spawns near the player car spawn point
        if (playerSpawn) {
          const wx = cw.x + agent.offsetAlongCross * Math.cos(cw.rotY) + agent.zOffset * Math.sin(cw.rotY);
          const wz = cw.z - agent.offsetAlongCross * Math.sin(cw.rotY) + agent.zOffset * Math.cos(cw.rotY);
          if (Math.hypot(wx - playerSpawn.x, wz - playerSpawn.z) < 5.0) {
            agent.side = agent.side === 1 ? -1 : 1;
            agent.offsetAlongCross = -agent.side * halfSpan;
          }
        }

        this.positionAgent(agent);
        idx++;
      }
    }

    this.activeCount = idx;
    for (let i = idx; i < this.pool.length; i++) {
      this.pool[i].root.visible = false;
    }
  }

  private computeWorldPos(a: PedestrianAgent, offsetAlong: number): { x: number; z: number } {
    const cos = Math.cos(a.crosswalk.rotY);
    const sin = Math.sin(a.crosswalk.rotY);
    return {
      x: a.crosswalk.x + offsetAlong * cos + a.zOffset * sin,
      z: a.crosswalk.z - offsetAlong * sin + a.zOffset * cos,
    };
  }

  private positionAgent(a: PedestrianAgent): void {
    const { x: wx, z: wz } = this.computeWorldPos(a, a.offsetAlongCross);
    // Smoothly transition between raised sidewalk (y = 0.15) and road asphalt (y = 0.0)
    const roadEdge = a.crosswalk.roadWidth / 2 + 0.05;
    const overCurb = THREE.MathUtils.clamp((Math.abs(a.offsetAlongCross) - roadEdge) / 0.45, 0, 1);
    const groundY = ROAD_Y + overCurb * SIDEWALK_Y;
    a.root.position.set(wx, groundY, wz);
    a.root.rotation.y = a.crosswalk.rotY + (a.side > 0 ? Math.PI / 2 : -Math.PI / 2);
  }

  private isInsideBuilding(x: number, z: number, buildings: BoxCollider[]): boolean {
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (b.active === false) continue;
      if (x >= b.minX - 0.35 && x <= b.maxX + 0.35 && z >= b.minZ - 0.35 && z <= b.maxZ + 0.35) {
        return true;
      }
    }
    return false;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerSpeedKmh = 0,
    trafficLights: TrafficLightRuntime[] = [],
    buildings: BoxCollider[] = []
  ): void {
    for (let i = 0; i < this.activeCount; i++) {
      const a = this.pool[i];
      const halfSpan = a.crosswalk.roadWidth / 2 + 1.35;
      const distToCrosswalk = Math.hypot(playerPos.x - a.crosswalk.x, playerPos.z - a.crosswalk.z);

      // 160m Distance Culling: hide & pause distant pedestrians to lock 60 FPS
      if (distToCrosswalk > 160) {
        a.root.visible = false;
        continue;
      }
      a.root.visible = true;

      // Check linked traffic light if configured
      let lightForbidsCrossing = false;
      if (a.crosswalk.linkedLightId) {
        const linked = trafficLights.find((tl) => tl.def.id === a.crosswalk.linkedLightId);
        if (linked && linked.phase === 'green') {
          lightForbidsCrossing = true;
        }
      }

      if (a.state === 'waiting') {
        a.stateTimer -= dt;
        if (!lightForbidsCrossing && (distToCrosswalk < 36 || a.stateTimer <= 0)) {
          a.state = 'looking';
          a.stateTimer = 0.9;
        }
        if (a.headPivot) a.headPivot.rotation.y *= 0.9;
        this.animateIdle(a);
      } else if (a.state === 'looking') {
        a.stateTimer -= dt;
        if (a.headPivot) {
          const toCarX = playerPos.x - a.root.position.x;
          const toCarZ = playerPos.z - a.root.position.z;
          const worldAngleToCar = Math.atan2(toCarX, toCarZ);
          let relYaw = worldAngleToCar - a.root.rotation.y;
          while (relYaw > Math.PI) relYaw -= Math.PI * 2;
          while (relYaw < -Math.PI) relYaw += Math.PI * 2;
          const targetHeadYaw = THREE.MathUtils.clamp(relYaw, -1.15, 1.15);
          a.headPivot.rotation.y += (targetHeadYaw - a.headPivot.rotation.y) * Math.min(1, dt * 8);
        }
        this.animateIdle(a);

        // Safety check before stepping off curb: never step straight into a car occupying the zebra
        const carOnCrosswalk = distToCrosswalk < 4.8;
        const fastCarTooClose = distToCrosswalk < 8.0 && playerSpeedKmh > 28;
        if (a.stateTimer <= 0 && !lightForbidsCrossing && !carOnCrosswalk && !fastCarTooClose) {
          a.state = 'crossing';
        }
      } else {
        // Realistic human walking speed (~1.55 - 1.75 m/s)
        const walkSpeed = a.crosswalk.isSchoolZone ? 1.72 : 1.56;
        const nextOffset = a.offsetAlongCross + a.side * walkSpeed * dt;
        const nextPos = this.computeWorldPos(a, nextOffset);

        // Never walk directly through the player's car chassis or a solid building
        const distToPlayerNext = Math.hypot(nextPos.x - playerPos.x, nextPos.z - playerPos.z);
        const blockedByCar = distToPlayerNext < 2.25;
        const blockedByBuilding = this.isInsideBuilding(nextPos.x, nextPos.z, buildings);

          if (!blockedByCar && !blockedByBuilding) {
          a.offsetAlongCross = nextOffset;
          a.walkPhase += dt * (walkSpeed * 4.2);
          if (a.headPivot) {
            a.headPivot.rotation.y += (0 - a.headPivot.rotation.y) * Math.min(1, dt * 6);
          }
          if (a.mixer && a.walkAction) {
            a.walkAction.paused = false;
            a.mixer.update(dt * 1.15);
          } else {
            this.animateWalk(a);
          }
        } else {
          if (a.walkAction) a.walkAction.paused = true;
          this.animateIdle(a);
        }

        if (Math.abs(a.offsetAlongCross) >= halfSpan) {
          a.offsetAlongCross = Math.sign(a.offsetAlongCross) * halfSpan;
          a.side = a.side > 0 ? -1 : 1;
          a.state = 'waiting';
          a.stateTimer = 3.5;
        }
      }
      this.positionAgent(a);
    }
  }

  private animateIdle(a: PedestrianAgent): void {
    if (a.walkAction) a.walkAction.paused = true;
    if (a.armL) a.armL.rotation.x *= 0.85;
    if (a.armR) a.armR.rotation.x *= 0.85;
    if (a.legL) a.legL.rotation.x *= 0.85;
    if (a.legR) a.legR.rotation.x *= 0.85;
  }

  private animateWalk(a: PedestrianAgent): void {
    const swing = Math.sin(a.walkPhase) * 0.56;
    if (a.legL) a.legL.rotation.x = swing;
    if (a.legR) a.legR.rotation.x = -swing;
    if (a.armL) a.armL.rotation.x = -swing * 0.8;
    if (a.armR) a.armR.rotation.x = swing * 0.8;
  }

  /**
   * True STRICTLY when at least one pedestrian is physically on the asphalt road
   * strictly between Curb A and Curb B (NEVER while standing on the sidewalk).
   */
  public isCrosswalkOccupied(crosswalkId: string): boolean {
    for (let i = 0; i < this.activeCount; i++) {
      const a = this.pool[i];
      if (a.crosswalk.id !== crosswalkId) continue;
      const curbInnerHalf = Math.max(0.5, a.crosswalk.roadWidth / 2 - 0.15);
      if (a.state === 'crossing' && Math.abs(a.offsetAlongCross) <= curbInnerHalf) {
        return true;
      }
    }
    return false;
  }
}
