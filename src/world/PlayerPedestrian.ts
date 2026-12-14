import * as THREE from 'three';
import { LevelConfig } from '../types';
import { BoxCollider, CircleCollider, DynamicVehicleCollider, WorldBounds } from '../physics/CollisionSystem';
import { isPointOnLegalRoad } from './CityBuilder';

export interface PedestrianInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  run: boolean;
  lookLeft: boolean;
  lookRight: boolean;
}

const WALK_SPEED = 3.25; // Brisk realistic human walking speed (m/s)
const RUN_SPEED = 5.65;  // Jog / sprint speed (m/s)
const PED_RADIUS = 0.36;
const SIDEWALK_Y = 0.15;

/**
 * Playable Studio-Grade Articulated 3D Pedestrian Controller:
 * - Distinct colorful PBR parts: dark hair, natural skin, blue jacket, amber backpack,
 *   dark denim jeans, crisp sneakers — NEVER flat white.
 * - Glowing neon-yellow Reflective Vest ("Nur qaytaruvchi jilet") toggled via V key.
 * - Procedural animations: idle breathing, natural arm/leg walk cycle, energetic jog
 *   with forward lean, and smooth head/shoulder turn when pressing Q (Look Left) / E (Look Right).
 * - Smooth camera-relative WASD/Arrow movement with solid sliding collision against
 *   buildings, railings, poles, parked cars, and world bounds.
 */
export class PlayerPedestrian {
  public readonly root = new THREE.Group();
  private bodyGroup = new THREE.Group();
  private torsoPivot = new THREE.Group();
  private headPivot = new THREE.Group();
  private armLPivot = new THREE.Group();
  private armRPivot = new THREE.Group();
  private legLPivot = new THREE.Group();
  private legRPivot = new THREE.Group();
  private vestGroup = new THREE.Group();

  public yaw = 0; // Facing direction (0 = -Z)
  public moveSpeed = 0;
  public isMoving = false;
  public isRunning = false;
  public vestOn = false;
  public lookGlanceYaw = 0; // Smooth [-1.15 .. +1.15] rad when looking Left (Q) or Right (E)
  public lookHoldLeftTimer = 0;
  public lookHoldRightTimer = 0;

  private walkPhase = 0;
  private idleTime = 0;
  private currentY = SIDEWALK_Y;
  private vestGlowMat!: THREE.MeshStandardMaterial;

  constructor() {
    this.buildCharacterMesh();
    this.root.add(this.bodyGroup);
    this.root.visible = false;
  }

  private buildCharacterMesh(): void {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.62, metalness: 0.02 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x261a12, roughness: 0.78, metalness: 0.05 });
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.52, metalness: 0.08 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6, metalness: 0.08 });
    const jeansMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.78, metalness: 0.04 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55, metalness: 0.05 });
    const soleMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.5, metalness: 0.1 });
    const backpackMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.58, metalness: 0.06 });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.25 });

    // Glowing Neon-Yellow Reflective Vest ("Nur qaytaruvchi jilet")
    this.vestGlowMat = new THREE.MeshStandardMaterial({
      color: 0xd9f99d,
      emissive: 0xbef264,
      emissiveIntensity: 1.6,
      roughness: 0.32,
      metalness: 0.1,
    });
    const vestStripeMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe2e8f0,
      emissiveIntensity: 1.9,
      roughness: 0.18,
      metalness: 0.6,
    });

    // Legs (hip pivot at y = 0.80)
    const buildLeg = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.13, 0.8, 0);

      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.28, 6, 10), jeansMat);
      thigh.position.y = -0.22;
      thigh.castShadow = true;
      pivot.add(thigh);

      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.26, 6, 10), jeansMat);
      shin.position.y = -0.52;
      shin.castShadow = true;
      pivot.add(shin);

      // Sneaker (toes point toward -Z, our character forward axis!)
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.27), shoeMat);
      shoe.position.set(0, -0.74, -0.04);
      shoe.castShadow = true;
      pivot.add(shoe);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.28), soleMat);
      sole.position.set(0, -0.785, -0.04);
      pivot.add(sole);

      return pivot;
    };

    this.legLPivot = buildLeg(-1);
    this.legRPivot = buildLeg(1);
    this.bodyGroup.add(this.legLPivot, this.legRPivot);

    // Torso pivot at hip height (y = 0.80)
    this.torsoPivot.position.set(0, 0.8, 0);
    this.bodyGroup.add(this.torsoPivot);

    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.24), jeansMat);
    pelvis.position.y = 0.05;
    pelvis.castShadow = true;
    this.torsoPivot.add(pelvis);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.26), jacketMat);
    torso.position.y = 0.36;
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.torsoPivot.add(torso);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.08, 10), collarMat);
    collar.position.y = 0.64;
    this.torsoPivot.add(collar);

    // Backpack on the back (+Z since forward is -Z)
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.14), backpackMat);
    pack.position.set(0, 0.37, 0.19);
    pack.castShadow = true;
    this.torsoPivot.add(pack);

    const packPocket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.05), strapMat);
    packPocket.position.set(0, 0.28, 0.27);
    this.torsoPivot.add(packPocket);

    // Reflective Safety Vest overlay (hidden until V is pressed)
    const vestShell = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.48, 0.285), this.vestGlowMat);
    vestShell.position.y = 0.36;
    this.vestGroup.add(vestShell);

    for (const sy of [0.24, 0.42]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.485, 0.055, 0.295), vestStripeMat);
      band.position.y = sy;
      this.vestGroup.add(band);
    }
    this.vestGroup.visible = false;
    this.torsoPivot.add(this.vestGroup);

    // Arms (shoulder pivot at y = 0.56 relative to torsoPivot)
    const buildArm = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.28, 0.56, 0);

      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.22, 6, 8), jacketMat);
      upper.position.y = -0.15;
      upper.castShadow = true;
      pivot.add(upper);

      const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.2, 6, 8), jacketMat);
      fore.position.y = -0.39;
      fore.castShadow = true;
      pivot.add(fore);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), skinMat);
      hand.position.y = -0.53;
      pivot.add(hand);

      return pivot;
    };

    this.armLPivot = buildArm(-1);
    this.armRPivot = buildArm(1);
    this.torsoPivot.add(this.armLPivot, this.armRPivot);

    // Head pivot (neck at y = 0.67 relative to torsoPivot -> world y ~ 1.62)
    this.headPivot.position.set(0, 0.67, 0);
    this.torsoPivot.add(this.headPivot);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.09, 8), skinMat);
    neck.position.y = 0.04;
    this.headPivot.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), skinMat);
    head.position.y = 0.19;
    head.castShadow = true;
    this.headPivot.add(head);

    // Hair cap + bangs
    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.175, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairTop.position.set(0, 0.2, 0.015);
    this.headPivot.add(hairTop);

    // Eyes facing -Z (forward)
    const eyeGeo = new THREE.SphereGeometry(0.02, 6, 6);
    for (const sx of [-0.055, 0.055]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(sx, 0.2, -0.148);
      this.headPivot.add(eye);
    }
  }

  public setFirstPersonVisible(isFirstPerson: boolean): void {
    // Hide own head/body in 1st-person view so camera never clips inside skull
    this.bodyGroup.visible = !isFirstPerson;
  }

  public setVest(on: boolean): void {
    this.vestOn = on;
    this.vestGroup.visible = on;
  }

  public reset(x: number, z: number, rotY = 0, onSidewalk = true): void {
    this.yaw = rotY;
    this.moveSpeed = 0;
    this.isMoving = false;
    this.isRunning = false;
    this.lookGlanceYaw = 0;
    this.lookHoldLeftTimer = 0;
    this.lookHoldRightTimer = 0;
    this.walkPhase = 0;
    this.currentY = onSidewalk ? SIDEWALK_Y : 0;
    this.root.position.set(x, this.currentY, z);
    this.root.rotation.set(0, rotY, 0);
    this.setVest(false);
    this.setFirstPersonVisible(false);
  }

  /**
   * Triggers a quick Look Left (+1) or Look Right (-1) glance pulse (0.85s hold).
   */
  public triggerLookGlance(dir: 'left' | 'right'): void {
    if (dir === 'left') {
      this.lookHoldLeftTimer = 0.85;
      this.lookHoldRightTimer = 0;
    } else {
      this.lookHoldRightTimer = 0.85;
      this.lookHoldLeftTimer = 0;
    }
  }

  public update(
    dt: number,
    input: PedestrianInput,
    cameraYaw: number,
    level: LevelConfig,
    bounds: WorldBounds,
    boxColliders: BoxCollider[],
    circleColliders: CircleCollider[],
    npcColliders: DynamicVehicleCollider[]
  ): { hitNpc: boolean } {
    this.idleTime += dt;

    // 1. Update Look Left / Look Right glance timers (Q / E)
    if (input.lookLeft) this.lookHoldLeftTimer = Math.max(this.lookHoldLeftTimer, 0.25);
    if (input.lookRight) this.lookHoldRightTimer = Math.max(this.lookHoldRightTimer, 0.25);
    if (this.lookHoldLeftTimer > 0) this.lookHoldLeftTimer = Math.max(0, this.lookHoldLeftTimer - dt);
    if (this.lookHoldRightTimer > 0) this.lookHoldRightTimer = Math.max(0, this.lookHoldRightTimer - dt);

    let targetGlance = 0;
    if (this.lookHoldLeftTimer > 0) targetGlance = 1.05; // Look Left (+yaw)
    else if (this.lookHoldRightTimer > 0) targetGlance = -1.05; // Look Right (-yaw)
    this.lookGlanceYaw += (targetGlance - this.lookGlanceYaw) * Math.min(1, dt * 11);

    // 2. Camera-relative WASD / Arrow movement
    const inF = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const inR = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    let moveX = 0;
    let moveZ = 0;
    if (inF !== 0 || inR !== 0) {
      const len = Math.hypot(inF, inR);
      const nf = inF / len;
      const nr = inR / len;
      // Camera forward = (-sin(camYaw), -cos(camYaw)), right = (cos(camYaw), -sin(camYaw))
      const camFwdX = -Math.sin(cameraYaw);
      const camFwdZ = -Math.cos(cameraYaw);
      const camRightX = Math.cos(cameraYaw);
      const camRightZ = -Math.sin(cameraYaw);
      moveX = camFwdX * nf + camRightX * nr;
      moveZ = camFwdZ * nf + camRightZ * nr;
    }

    this.isMoving = Math.hypot(moveX, moveZ) > 0.05;
    this.isRunning = this.isMoving && input.run;
    const targetSpeed = this.isMoving ? (this.isRunning ? RUN_SPEED : WALK_SPEED) : 0;
    this.moveSpeed += (targetSpeed - this.moveSpeed) * Math.min(1, dt * 12);

    let nextX = this.root.position.x + moveX * this.moveSpeed * dt;
    let nextZ = this.root.position.z + moveZ * this.moveSpeed * dt;

    // 3. Smoothly rotate character toward movement direction
    if (this.isMoving) {
      const desiredYaw = Math.atan2(-moveX, -moveZ);
      let diff = desiredYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 12);
    }

    // 4. World boundary clamping
    nextX = THREE.MathUtils.clamp(nextX, bounds.minX + 1.2, bounds.maxX - 1.2);
    nextZ = THREE.MathUtils.clamp(nextZ, bounds.minZ + 1.2, bounds.maxZ - 1.2);

    // 5. Circle vs AABB sliding collisions (buildings, railings, parked buses/cars, benches)
    for (let i = 0; i < boxColliders.length; i++) {
      const b = boxColliders[i];
      if (b.active === false) continue;
      const cx = THREE.MathUtils.clamp(nextX, b.minX, b.maxX);
      const cz = THREE.MathUtils.clamp(nextZ, b.minZ, b.maxZ);
      const dx = nextX - cx;
      const dz = nextZ - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < PED_RADIUS * PED_RADIUS) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = PED_RADIUS - dist;
          nextX += (dx / dist) * push;
          nextZ += (dz / dist) * push;
        } else {
          // Inside box fallback: push out along nearest edge
          const dLeft = Math.abs(nextX - b.minX);
          const dRight = Math.abs(b.maxX - nextX);
          const dTop = Math.abs(nextZ - b.minZ);
          const dBot = Math.abs(b.maxZ - nextZ);
          const m = Math.min(dLeft, dRight, dTop, dBot);
          if (m === dLeft) nextX = b.minX - PED_RADIUS;
          else if (m === dRight) nextX = b.maxX + PED_RADIUS;
          else if (m === dTop) nextZ = b.minZ - PED_RADIUS;
          else nextZ = b.maxZ + PED_RADIUS;
        }
      }
    }

    // Circle vs Circle collisions (poles, trees, streetlamps, signs)
    for (let i = 0; i < circleColliders.length; i++) {
      const c = circleColliders[i];
      const dx = nextX - c.cx;
      const dz = nextZ - c.cz;
      const minD = PED_RADIUS + c.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.00001) {
        const d = Math.sqrt(dSq);
        const push = minD - d;
        nextX += (dx / d) * push;
        nextZ += (dz / d) * push;
      }
    }

    // Check NPC moving car contact (safety pushback + flag)
    let hitNpc = false;
    for (let i = 0; i < npcColliders.length; i++) {
      const nc = npcColliders[i];
      const dx = nextX - nc.x;
      const dz = nextZ - nc.z;
      const cos = Math.cos(-nc.rotY);
      const sin = Math.sin(-nc.rotY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) < nc.halfWidth + PED_RADIUS && Math.abs(lz) < nc.halfLength + PED_RADIUS) {
        hitNpc = true;
        // Push pedestrian safely sideways off the bumper
        const pushSide = lx >= 0 ? 1 : -1;
        nextX += Math.cos(nc.rotY) * pushSide * 0.45;
        nextZ -= Math.sin(nc.rotY) * pushSide * 0.45;
      }
    }

    // 6. Smooth curb elevation (y = 0.0 on asphalt road, y = 0.15 on raised sidewalks/grass)
    const onAsphalt = isPointOnLegalRoad(nextX, nextZ, level, -0.05);
    const targetY = onAsphalt ? 0.0 : SIDEWALK_Y;
    this.currentY += (targetY - this.currentY) * Math.min(1, dt * 14);

    this.root.position.set(nextX, this.currentY, nextZ);
    this.root.rotation.y = this.yaw;

    // 7. Procedural Animations (idle breathing, walk/run stride, head glance, glowing vest pulse)
    this.headPivot.rotation.y = this.lookGlanceYaw;

    if (this.vestOn) {
      this.vestGlowMat.emissiveIntensity = 1.45 + Math.sin(this.idleTime * 5.0) * 0.35;
    }

    if (this.moveSpeed > 0.2) {
      const strideRate = this.isRunning ? 13.5 : 8.2;
      const swingAmp = this.isRunning ? 0.78 : 0.48;
      this.walkPhase += dt * strideRate;
      const s = Math.sin(this.walkPhase);

      this.legLPivot.rotation.x = s * swingAmp;
      this.legRPivot.rotation.x = -s * swingAmp;
      this.armLPivot.rotation.x = -s * swingAmp * 0.85;
      this.armRPivot.rotation.x = s * swingAmp * 0.85;
      this.torsoPivot.rotation.x = this.isRunning ? -0.14 : -0.04;
      this.bodyGroup.position.y = Math.abs(Math.cos(this.walkPhase)) * (this.isRunning ? 0.07 : 0.035);
    } else {
      // Relaxed idle breathing
      const damp = Math.max(0, 1 - dt * 10);
      this.legLPivot.rotation.x *= damp;
      this.legRPivot.rotation.x *= damp;
      this.armLPivot.rotation.x *= damp;
      this.armRPivot.rotation.x *= damp;
      this.torsoPivot.rotation.x *= damp;
      this.bodyGroup.position.y = Math.sin(this.idleTime * 2.6) * 0.014;
    }

    return { hitNpc };
  }
}
