import * as THREE from 'three';
import { CrosswalkDef, EmergencyPathDef, NpcPathDef } from '../types';
import { DynamicVehicleCollider } from '../physics/CollisionSystem';
import { RailwayCrossingRuntime, TrafficLightRuntime } from './CityBuilder';

interface NpcCar {
  root: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial | null;
  taillightMat: THREE.MeshStandardMaterial | null;
  wheels: THREE.Object3D[];
  wheelSpin: number;
  path: NpcPathDef;
  wpIndex: number;
  speed: number;
  halfLength: number;
  halfWidth: number;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(1, alpha);
}

export interface PedPlayerContext {
  pos: THREE.Vector3;
  active: boolean;
  vestOn: boolean;
  isNight: boolean;
  isRain: boolean;
  onHonk?: () => void;
}

/**
 * Pooled NPC Traffic Manager with realistic lane discipline:
 * - Safe following distance to Player car, Player pedestrian (stopping at crosswalks!), AND every other NPC car
 * - Clean stop-line-aware traffic light stopping (stops behind stop line, never freezes inside intersection)
 * - Stops for active pedestrians on crosswalks and closed railway gates
 * - Smooth interpolated turning, spinning wheels, working brake lights, and urgent honking on jaywalking
 */
export class NpcTrafficManager {
  public readonly root = new THREE.Group();
  private template: THREE.Group;
  private pool: NpcCar[] = [];
  private activeCount = 0;
  private collidersBuf: DynamicVehicleCollider[] = [];
  private honkCooldown = 0;

  constructor(template: THREE.Group) {
    this.template = template;
  }

  public configure(paths: NpcPathDef[]): void {
    let idx = 0;
    for (const path of paths) {
      if (path.waypoints.length < 2) continue;
      let car = this.pool[idx];
      if (!car) {
        const mesh = this.template.clone(true);
        let bodyMat: THREE.MeshStandardMaterial | null = null;
        let taillightMat: THREE.MeshStandardMaterial | null = null;

        mesh.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.material && !Array.isArray(obj.material)) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            const src = obj.material as THREE.MeshStandardMaterial;
            if (src.name === 'BodyPaint') {
              bodyMat = new THREE.MeshStandardMaterial({
                color: src.color.clone(),
                roughness: 0.26,
                metalness: 0.52,
              });
              obj.material = bodyMat;
            } else if (src.name === 'TaillightMat') {
              taillightMat = src.clone();
              obj.material = taillightMat;
            } else if (src.name.toLowerCase().includes('glass')) {
              obj.material = new THREE.MeshStandardMaterial({
                color: 0x111822,
                roughness: 0.1,
                metalness: 0.85,
                transparent: true,
                opacity: 0.82,
              });
            } else if (src.name === 'DarkTrim') {
              obj.material = new THREE.MeshStandardMaterial({
                color: 0x1a1a1a,
                roughness: 0.85,
                metalness: 0.05,
              });
            } else {
              obj.material = src.clone();
            }
          }
        });

        const wheels: THREE.Object3D[] = [];
        for (const wn of ['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR']) {
          const w = mesh.getObjectByName(wn);
          if (w) wheels.push(w);
        }

        car = {
          root: mesh,
          bodyMat,
          taillightMat,
          wheels,
          wheelSpin: 0,
          path,
          wpIndex: 1,
          speed: path.speed,
          halfLength: 2.25,
          halfWidth: 0.95,
        };
        this.root.add(mesh);
        this.pool.push(car);
      }

      car.path = path;
      car.wpIndex = 1;
      car.speed = path.speed;
      if (car.bodyMat) car.bodyMat.color.setHex(path.colorHex);
      const sx = path.isBus ? 1.14 : 1.0;
      const sy = path.isBus ? 1.46 : 1.0;
      const sz = path.isBus ? 1.62 : 1.0;
      car.root.scale.set(sx, sy, sz);
      car.halfLength = 2.25 * sz;
      car.halfWidth = 0.95 * sx;

      const start = path.waypoints[0];
      const next = path.waypoints[1];
      car.root.position.set(start.x, 0, start.z);
      const initUx = next.x - start.x;
      const initUz = next.z - start.z;
      car.root.rotation.y = Math.atan2(-initUx, -initUz);
      car.root.visible = true;
      idx++;
    }

    this.activeCount = idx;
    for (let i = idx; i < this.pool.length; i++) {
      this.pool[i].root.visible = false;
    }
  }

  public getColliders(): DynamicVehicleCollider[] {
    this.collidersBuf.length = 0;
    for (let i = 0; i < this.activeCount; i++) {
      const c = this.pool[i];
      if (!c.root.visible) continue;
      this.collidersBuf.push({
        x: c.root.position.x,
        z: c.root.position.z,
        rotY: c.root.rotation.y,
        halfLength: c.halfLength,
        halfWidth: c.halfWidth,
        tag: 'npc',
      });
    }
    return this.collidersBuf;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    trafficLights: TrafficLightRuntime[],
    railwayCrossings: RailwayCrossingRuntime[] = [],
    crosswalks: CrosswalkDef[] = [],
    isCrosswalkOccupied?: (id: string) => boolean,
    pedPlayer?: PedPlayerContext
  ): void {
    if (this.honkCooldown > 0) this.honkCooldown = Math.max(0, this.honkCooldown - dt);

    for (let i = 0; i < this.activeCount; i++) {
      const car = this.pool[i];
      const target = car.path.waypoints[car.wpIndex];
      const dx = target.x - car.root.position.x;
      const dz = target.z - car.root.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 1.35) {
        car.wpIndex++;
        if (car.wpIndex >= car.path.waypoints.length) {
          if (car.path.loop) {
            const p0 = car.path.waypoints[0];
            // Never loop-respawn directly onto the player's car!
            const playerDistToStart = Math.hypot(playerPos.x - p0.x, playerPos.z - p0.z);
            if (playerDistToStart < 9.0) {
              car.wpIndex = car.path.waypoints.length - 1;
              car.speed *= 0.85;
              continue;
            }
            car.wpIndex = 1;
            car.root.position.set(p0.x, 0, p0.z);
            const p1 = car.path.waypoints[1];
            car.root.rotation.y = Math.atan2(-(p1.x - p0.x), -(p1.z - p0.z));
          } else {
            car.wpIndex = car.path.waypoints.length - 1;
            car.speed = 0;
          }
        }
        continue;
      }

      const ux = dx / dist;
      const uz = dz / dist;
      const targetYaw = Math.atan2(-ux, -uz);
      car.root.rotation.y = lerpAngle(car.root.rotation.y, targetYaw, dt * 8.5);

      let desiredSpeed = car.path.speed;
      const safeLookAhead = car.halfLength + 7.5 + car.speed * 0.45;

      // 1. Safe following / obstacle check against Player vehicle (when player is driving)
      if (!pedPlayer?.active) {
        const toPlayerX = playerPos.x - car.root.position.x;
        const toPlayerZ = playerPos.z - car.root.position.z;
        const forwardPlayer = toPlayerX * ux + toPlayerZ * uz;
        const lateralPlayer = Math.abs(toPlayerX * -uz + toPlayerZ * ux);
        if (forwardPlayer > 0 && forwardPlayer < safeLookAhead && lateralPlayer < car.halfWidth + 1.45) {
          desiredSpeed = 0;
        }
      } else {
        // Smart NPC Interaction with Playable 3D Pedestrian:
        // - If player pedestrian is waiting at or crossing a zebra crossing (and visible: daylight OR wearing Reflective Vest at night),
        //   oncoming NPC cars smoothly brake with glowing red taillights and stop before the stop line!
        // - If player steps directly in front of the car outside a zebra (jaywalking), slam brakes & honk!
        const pp = pedPlayer.pos;
        const visibleRange = pedPlayer.isNight && !pedPlayer.vestOn ? 9.5 : 22.0;

        // Check if pedestrian is near/on any crosswalk ahead of this NPC car
        for (const cw of crosswalks) {
          const pedDistCw = Math.hypot(pp.x - cw.x, pp.z - cw.z);
          if (pedDistCw > cw.roadWidth / 2 + 2.6) continue;
          const cx = cw.x - car.root.position.x;
          const cz = cw.z - car.root.position.z;
          const fwdCw = cx * ux + cz * uz;
          const latCw = Math.abs(cx * -uz + cz * ux);
          if (
            latCw < cw.roadWidth / 2 + 1.0 &&
            fwdCw > car.halfLength + 2.8 &&
            fwdCw < Math.min(visibleRange, car.halfLength + 17.0)
          ) {
            desiredSpeed = 0;
            break;
          }
        }

        // Emergency stop + honk if pedestrian walks directly into our lane
        const toPedX = pp.x - car.root.position.x;
        const toPedZ = pp.z - car.root.position.z;
        const fwdPed = toPedX * ux + toPedZ * uz;
        const latPed = Math.abs(toPedX * -uz + toPedZ * ux);
        const emergDist = pedPlayer.isNight && !pedPlayer.vestOn ? 6.5 : 10.5;
        if (fwdPed > 0 && fwdPed < car.halfLength + emergDist && latPed < car.halfWidth + 0.95) {
          desiredSpeed = 0;
          if (car.speed > 2.2 && this.honkCooldown <= 0) {
            this.honkCooldown = 2.6;
            pedPlayer.onHonk?.();
          }
        }
      }

      // 2. Safe following distance against ALL OTHER NPC cars (never drive through each other!)
      if (desiredSpeed > 0) {
        for (let j = 0; j < this.activeCount; j++) {
          if (i === j) continue;
          const other = this.pool[j];
          const ox = other.root.position.x - car.root.position.x;
          const oz = other.root.position.z - car.root.position.z;
          const fwdOther = ox * ux + oz * uz;
          const latOther = Math.abs(ox * -uz + oz * ux);
          const minGap = car.halfLength + other.halfLength + 4.8;
          if (fwdOther > 0 && fwdOther < minGap + 4.0 && latOther < car.halfWidth + other.halfWidth + 0.55) {
            if (fwdOther < minGap) {
              desiredSpeed = 0;
              break;
            }
            desiredSpeed = Math.min(desiredSpeed, other.speed * 0.85);
          }
        }
      }

      // 3. Stop-line-aware Traffic Lights (stop cleanly BEHIND stop line, never freeze mid-intersection!)
      if (desiredSpeed > 0) {
        for (const tl of trafficLights) {
          if (tl.phase === 'green') continue;
          const align = ux * tl.def.dirX + uz * tl.def.dirZ;
          if (align < 0.72) continue;
          const relX = car.root.position.x - tl.def.x;
          const relZ = car.root.position.z - tl.def.z;
          // proj < 0 means car is BEFORE the stop line; proj >= 0 means already past it
          const proj = relX * tl.def.dirX + relZ * tl.def.dirZ;
          const lat = Math.abs(relX * -tl.def.dirZ + relZ * tl.def.dirX);
          if (lat < 4.2 && proj < -0.6 && proj > -(car.halfLength + 11.5)) {
            desiredSpeed = 0;
            break;
          }
        }
      }

      // 4. Stop cleanly for occupied Crosswalks ahead
      if (desiredSpeed > 0 && isCrosswalkOccupied && crosswalks.length > 0) {
        for (const cw of crosswalks) {
          if (!isCrosswalkOccupied(cw.id)) continue;
          const cx = cw.x - car.root.position.x;
          const cz = cw.z - car.root.position.z;
          const fwdCw = cx * ux + cz * uz;
          const latCw = Math.abs(cx * -uz + cz * ux);
          if (latCw < cw.roadWidth / 2 + 1.0 && fwdCw > car.halfLength + 2.5 && fwdCw < car.halfLength + 12.0) {
            desiredSpeed = 0;
            break;
          }
        }
      }

      // 5. Stop cleanly before closed Railway Crossings
      if (desiredSpeed > 0) {
        for (const rw of railwayCrossings) {
          if (!rw.isClosed) continue;
          const rx = rw.def.x - car.root.position.x;
          const rz = rw.def.z - car.root.position.z;
          const fwdRw = rx * ux + rz * uz;
          const latRw = Math.abs(rx * -uz + rz * ux);
          if (latRw < rw.def.roadWidth / 2 + 1.5 && fwdRw > 4.2 && fwdRw < 15.0) {
            desiredSpeed = 0;
            break;
          }
        }
      }

      const refX = pedPlayer?.active ? pedPlayer.pos.x : playerPos.x;
      const refZ = pedPlayer?.active ? pedPlayer.pos.z : playerPos.z;
      const distPlayerSq =
        (car.root.position.x - refX) * (car.root.position.x - refX) +
        (car.root.position.z - refZ) * (car.root.position.z - refZ);
      const isFarCulled = distPlayerSq > 160 * 160;
      car.root.visible = !isFarCulled;

      if (isFarCulled) {
        // Lightweight coarse waypoint drift while hidden > 160m away
        car.root.position.x += ux * car.path.speed * 0.5 * dt;
        car.root.position.z += uz * car.path.speed * 0.5 * dt;
        continue;
      }

      const isBraking = desiredSpeed < car.speed - 0.5 || desiredSpeed === 0;
      const rainBrakeFactor = pedPlayer?.isRain ? 0.52 : 1.0;
      const rate = desiredSpeed === 0 ? 7.5 * rainBrakeFactor : 3.8;
      car.speed += (desiredSpeed - car.speed) * (1 - Math.exp(-rate * dt));
      if (car.speed < 0.04 && desiredSpeed === 0) car.speed = 0;

      car.root.position.x += ux * car.speed * dt;
      car.root.position.z += uz * car.speed * dt;

      if (car.taillightMat) {
        car.taillightMat.emissiveIntensity = isBraking ? 3.4 : 0.35;
      }

      car.wheelSpin -= (car.speed * dt) / 0.33;
      for (const w of car.wheels) {
        w.rotation.x = car.wheelSpin;
      }
    }
  }
}

export interface EmergencyUpdateResult {
  approaching: boolean;
  sirenProximity01: number;
  yieldRewarded: boolean;
  blockedViolation: boolean;
  labelUz: string;
}

/** Manages Tez Yordam / O't o'chirish emergency vehicles with flashing roof lightbar & yield detection. */
export class EmergencyVehicleManager {
  public readonly root = new THREE.Group();
  private vehicleGroup: THREE.Group;
  private bodyMat: THREE.MeshStandardMaterial;
  private redBarMat: THREE.MeshStandardMaterial;
  private blueBarMat: THREE.MeshStandardMaterial;
  private activePath: EmergencyPathDef | null = null;
  private wpIndex = 1;
  private delayTimer = 0;
  private active = false;
  private finished = false;
  private yieldedByPlayer = false;
  private rewarded = false;
  private blockCooldown = 0;

  constructor(template: THREE.Group) {
    this.vehicleGroup = template.clone(true);
    this.bodyMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.22,
      metalness: 0.3,
    });
    this.vehicleGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material && !Array.isArray(obj.material)) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mat = (obj.material as THREE.MeshStandardMaterial).clone();
        if (mat.name === 'BodyPaint') obj.material = this.bodyMat;
        else obj.material = mat;
      }
    });
    this.vehicleGroup.scale.set(1.06, 1.26, 1.15);

    this.redBarMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 3.5,
    });
    this.blueBarMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 3.5,
    });
    const barBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.1, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x111827 })
    );
    barBase.position.set(0, 1.48, -0.2);
    this.vehicleGroup.add(barBase);

    const redLamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.24), this.redBarMat);
    redLamp.position.set(-0.28, 1.56, -0.2);
    this.vehicleGroup.add(redLamp);

    const blueLamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.24), this.blueBarMat);
    blueLamp.position.set(0.28, 1.56, -0.2);
    this.vehicleGroup.add(blueLamp);

    this.vehicleGroup.visible = false;
    this.root.add(this.vehicleGroup);
  }

  public configure(paths?: EmergencyPathDef[]): void {
    this.activePath = paths && paths.length > 0 ? paths[0] : null;
    this.wpIndex = 1;
    this.delayTimer = this.activePath?.triggerDelaySec ?? 2.5;
    this.active = false;
    this.finished = false;
    this.yieldedByPlayer = false;
    this.rewarded = false;
    this.blockCooldown = 0;

    if (this.activePath) {
      this.bodyMat.color.setHex(this.activePath.kind === 'fire' ? 0xdc2626 : 0xf8fafc);
      const start = this.activePath.waypoints[0];
      this.vehicleGroup.position.set(start.x, 0, start.z);
    }
    this.vehicleGroup.visible = false;
  }

  public update(
    dt: number,
    elapsedSec: number,
    playerPos: THREE.Vector3,
    playerSpeedKmh: number
  ): EmergencyUpdateResult {
    const empty: EmergencyUpdateResult = {
      approaching: false,
      sirenProximity01: 0,
      yieldRewarded: false,
      blockedViolation: false,
      labelUz: '',
    };
    if (!this.activePath || this.finished) return empty;
    if (this.blockCooldown > 0) this.blockCooldown -= dt;

    if (!this.active) {
      this.delayTimer -= dt;
      if (this.delayTimer <= 0) {
        this.active = true;
        this.vehicleGroup.visible = true;
      }
      return empty;
    }

    const blink = Math.floor(elapsedSec * 7) % 2 === 0;
    this.redBarMat.emissiveIntensity = blink ? 4.5 : 0.2;
    this.blueBarMat.emissiveIntensity = blink ? 0.2 : 4.5;

    const target = this.activePath.waypoints[this.wpIndex];
    const dx = target.x - this.vehicleGroup.position.x;
    const dz = target.z - this.vehicleGroup.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 1.5) {
      this.wpIndex++;
      if (this.wpIndex >= this.activePath.waypoints.length) {
        this.finished = true;
        this.vehicleGroup.visible = false;
        return empty;
      }
    }

    const ux = dx / (dist || 1);
    const uz = dz / (dist || 1);
    this.vehicleGroup.rotation.y = lerpAngle(this.vehicleGroup.rotation.y, Math.atan2(-ux, -uz), dt * 8);

    const pDist = Math.hypot(
      playerPos.x - this.vehicleGroup.position.x,
      playerPos.z - this.vehicleGroup.position.z
    );

    const playerPulledRight = playerPos.x >= 2.8 && playerSpeedKmh <= 14;
    let blockedViolation = false;
    let yieldRewarded = false;

    const dzAhead = this.vehicleGroup.position.z - playerPos.z;
    const blockingLane =
      Math.abs(playerPos.x - this.vehicleGroup.position.x) < 2.25 && dzAhead > 0 && dzAhead < 9.0;

    // Never drive through the player's car if blocked — brake behind them cleanly
    const moveSpeed = blockingLane ? (dzAhead < 5.2 ? 0 : 2.0) : this.activePath.speed;
    this.vehicleGroup.position.x += ux * moveSpeed * dt;
    this.vehicleGroup.position.z += uz * moveSpeed * dt;

    if (pDist < 42 && playerPulledRight) {
      this.yieldedByPlayer = true;
    }
    if (blockingLane && !playerPulledRight && this.blockCooldown <= 0) {
      this.blockCooldown = 4.5;
      blockedViolation = true;
    }
    if (this.yieldedByPlayer && !this.rewarded && this.vehicleGroup.position.z < playerPos.z - 6) {
      this.rewarded = true;
      yieldRewarded = true;
    }

    const approaching = pDist < 55 && this.vehicleGroup.position.z > playerPos.z - 5;
    const sirenProximity01 = Math.max(0, 1 - pDist / 65);
    const labelUz =
      this.activePath.kind === 'fire'
        ? '🚒 O‘t o‘chirish mashinasi yaqinlashmoqda! O‘ngga chiqib yo‘l bering!'
        : '🚑 Tez Yordam yaqinlashmoqda! O‘ngga chiqib yo‘l bering!';

    return { approaching, sirenProximity01, yieldRewarded, blockedViolation, labelUz };
  }
}
