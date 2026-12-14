import * as THREE from 'three';
import { CarModelOption, GearState, TransmissionMode } from '../types';
import {
  BoxCollider,
  CircleCollider,
  CollisionHit,
  DynamicVehicleCollider,
  WorldBounds,
  resolveVehicleCollisions,
} from './CollisionSystem';

export interface DriveInput {
  gas: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
}

export interface VehiclePhysicsState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;          // Signed longitudinal speed along heading (m/s)
  steerAngle: number;     // Visual front wheel angle (radians)
  gear: GearState;
  suspPitch: number;      // Radians (nose dips on braking, lifts on accel)
  suspRoll: number;       // Radians (body leans smoothly outward on turns)
  tireSlipIntensity: number; // 0..1
  isBraking: boolean;
  isHardBraking: boolean;
  isRevving: boolean;
  simTime: number;
  // Lateral/residual deflection velocity from impacts (decays smoothly)
  slideVx: number;
  slideVz: number;
}

export interface VehicleStepContext {
  dt: number;
  input: DriveInput;
  spec: CarModelOption;
  transmissionMode: TransmissionMode;
  bounds: WorldBounds;
  boxColliders: BoxCollider[];
  circleColliders: CircleCollider[];
  npcColliders: DynamicVehicleCollider[];
  isRain: boolean;
  isSnow: boolean;
  isOffRoad: boolean;
  outOfFuel: boolean;
  groundElevation?: number;
  slopePitch?: number;
  slopeGravityAlongCar?: number;
}

// Strict ~25 km/h reverse limit (25 / 3.6 = 6.944 m/s)
const MAX_REVERSE_SPEED_MS = 6.94;
const ZERO_STEER_SPEED_THRESHOLD = 0.08; // Strictly ZERO rotation when car is stationary (0 km/h)
const SIDEWALK_HEIGHT = 0.15;

function clampFinite(val: number, min: number, max: number, fallback = 0): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

/**
 * Ackermann-style Arcade-Sim Vehicle Physics Engine.
 * Guarantees:
 * - Zero turning in place (0 km/h => 0 yaw angular velocity)
 * - Speed-sensitive Ackermann steering that tightens smoothly at highway speeds
 * - Realistic torque curve, rolling resistance, aerodynamic drag, weather braking
 * - Max ~25 km/h reverse gear limit
 * - Grounded elevation (road y=0, sidewalk y=0.15) with damped pitch/roll suspension
 * - Solid, non-sticking 3-circle hull collisions with realistic deflection
 * - Zero NaN/Infinity states
 */
export class VehiclePhysics {
  public state: VehiclePhysicsState = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    steerAngle: 0,
    gear: 'D',
    suspPitch: 0,
    suspRoll: 0,
    tireSlipIntensity: 0,
    isBraking: false,
    isHardBraking: false,
    isRevving: false,
    simTime: 0,
    slideVx: 0,
    slideVz: 0,
  };

  private prevSpeed = 0;

  public reset(x: number, z: number, yaw: number): void {
    this.state.x = clampFinite(x, -10000, 10000, 0);
    this.state.y = 0;
    this.state.z = clampFinite(z, -10000, 10000, 0);
    this.state.yaw = clampFinite(yaw, -Math.PI * 100, Math.PI * 100, 0);
    this.state.speed = 0;
    this.state.steerAngle = 0;
    this.state.gear = 'D';
    this.state.suspPitch = 0;
    this.state.suspRoll = 0;
    this.state.tireSlipIntensity = 0;
    this.state.isBraking = false;
    this.state.isHardBraking = false;
    this.state.isRevving = false;
    this.state.simTime = 0;
    this.state.slideVx = 0;
    this.state.slideVz = 0;
    this.prevSpeed = 0;
  }

  public setGear(g: GearState): void {
    this.state.gear = g;
    if (g === 'P' && Math.abs(this.state.speed) < 3.0) {
      this.state.speed *= 0.15;
    }
  }

  public getSpeedKmh(): number {
    return Math.abs(this.state.speed) * 3.6;
  }

  public step(ctx: VehicleStepContext): CollisionHit | null {
    const dt = clampFinite(ctx.dt, 0.0001, 0.05, 1 / 60);
    const { input, spec, isRain, isSnow, isOffRoad, outOfFuel } = ctx;
    const s = this.state;
    s.simTime += dt;

    // 1. Surface grip & weather physics coefficients
    const brakeGrip = isSnow ? 0.42 : isRain ? 0.62 : 1.0;
    const tractionGrip = isSnow ? 0.68 : isRain ? 0.84 : 1.0;
    const lateralGrip = isSnow ? 0.66 : isRain ? 0.84 : 1.0;

    // Sidewalk / off-road slows the car significantly and resists acceleration
    const maxForward = isOffRoad ? Math.min(spec.maxForwardMs, 6.2) : spec.maxForwardMs;
    const maxReverse = isOffRoad ? -4.2 : -MAX_REVERSE_SPEED_MS;

    // Realistic torque curve: lively launch torque tapering cleanly near top speed
    const speedRatio = clampFinite(Math.abs(s.speed) / Math.max(1, spec.maxForwardMs), 0, 1.2, 0);
    const torqueCurve = Math.max(0.32, 1.08 - 0.64 * Math.pow(speedRatio, 1.5));
    const effectiveAccel = spec.accel * torqueCurve * tractionGrip * (isOffRoad ? 0.52 : 1.0);
    const reverseAccel = spec.accel * 0.58 * tractionGrip * (isOffRoad ? 0.55 : 1.0);
    const brakeDecel = spec.brakeDecel * brakeGrip;
    const handbrakeDecel = (spec.brakeDecel * 1.28) * brakeGrip;

    // Rolling resistance + quadratic aerodynamic drag
    const rollingDrag = (isSnow ? 0.85 : isRain ? 1.15 : 1.35) + (isOffRoad ? 5.8 : 0);
    const aeroDrag = 0.0042 * s.speed * Math.abs(s.speed);
    const totalPassiveDrag = rollingDrag + Math.abs(aeroDrag);

    let braking = false;
    s.isRevving = false;

    const applyCoast = () => {
      const dec = totalPassiveDrag * dt;
      if (Math.abs(s.speed) <= dec) s.speed = 0;
      else s.speed -= Math.sign(s.speed) * dec;
    };

    const applyBrake = (decelRate: number) => {
      braking = true;
      const dec = (decelRate + rollingDrag * 0.5) * dt;
      if (Math.abs(s.speed) <= dec) s.speed = 0;
      else s.speed -= Math.sign(s.speed) * dec;
    };

    if (ctx.transmissionMode === 'realistic') {
      if (s.gear === 'P') {
        applyBrake(handbrakeDecel);
      } else if (s.gear === 'N') {
        if (input.gas && !outOfFuel) s.isRevving = true;
        if (input.handbrake) applyBrake(handbrakeDecel);
        else if (input.brake) applyBrake(brakeDecel);
        else applyCoast();
      } else if (s.gear === 'R') {
        if (input.handbrake) applyBrake(handbrakeDecel);
        else if (input.brake) applyBrake(brakeDecel);
        else if (input.gas && !outOfFuel) {
          if (s.speed > 0.1) {
            applyBrake(brakeDecel);
          } else {
            s.speed = Math.max(maxReverse, s.speed - reverseAccel * dt);
          }
        } else {
          applyCoast();
        }
      } else {
        // Drive ('D')
        if (input.handbrake) applyBrake(handbrakeDecel);
        else if (input.brake) applyBrake(brakeDecel);
        else if (input.gas && !outOfFuel) {
          if (s.speed < -0.1) {
            applyBrake(brakeDecel);
          } else {
            const netAccel = effectiveAccel - Math.abs(aeroDrag) * 0.4;
            s.speed = Math.min(maxForward, s.speed + Math.max(0.5, netAccel) * dt);
          }
        } else {
          applyCoast();
        }
      }
    } else {
      // Automatic (Easy) Transmission Mode
      if (input.handbrake) {
        applyBrake(handbrakeDecel);
      } else if (input.gas && !outOfFuel) {
        if (s.speed < -0.12) {
          applyBrake(brakeDecel);
        } else {
          const netAccel = effectiveAccel - Math.abs(aeroDrag) * 0.4;
          s.speed = Math.min(maxForward, s.speed + Math.max(0.5, netAccel) * dt);
        }
      } else if (input.brake) {
        if (s.speed > 0.25) {
          applyBrake(brakeDecel);
        } else if (!outOfFuel) {
          s.speed = Math.max(maxReverse, s.speed - reverseAccel * dt);
        } else {
          applyBrake(brakeDecel);
        }
      } else {
        applyCoast();
      }

      // Auto-sync display gear
      if (s.speed < -0.15) s.gear = 'R';
      else if (Math.abs(s.speed) < 0.06 && !input.gas && !input.brake) s.gear = 'P';
      else s.gear = 'D';
    }

    // Smoothly cap excess speed when driving onto sidewalks/grass
    if (isOffRoad && Math.abs(s.speed) > maxForward) {
      const excess = Math.abs(s.speed) - maxForward;
      s.speed -= Math.sign(s.speed) * Math.min(excess, 12.0 * dt);
    }

    // Slope gravity on Estakada incline (causes realistic rollback if brake/handbrake released without gas)
    if (ctx.slopeGravityAlongCar && !input.handbrake && !braking) {
      s.speed = clampFinite(
        s.speed + ctx.slopeGravityAlongCar * dt,
        maxReverse,
        maxForward,
        0
      );
    }

    s.isBraking = braking;
    s.isHardBraking = braking && Math.abs(s.speed) > 8.5 && (input.handbrake || (input.brake && !isSnow));

    // 2. Speed-Sensitive Ackermann Steering (NO turning in place + NO high-speed spinout!)
    const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    const absSpeed = Math.abs(s.speed);

    // Tightens max steering smoothly with speed: full lock at parking speeds, calm precision at 100 km/h
    const speedTighten = 1 / (1 + Math.pow(absSpeed / 12.8, 1.55));
    const maxSteerNow = spec.maxSteer * (0.22 + 0.78 * speedTighten) * (isSnow ? 0.84 : isRain ? 0.92 : 1.0);
    const desiredSteer = steerInput * maxSteerNow;

    // Self-centering returns steering wheel smoothly when input released (faster when moving)
    const steerResponse = steerInput !== 0
      ? (isSnow ? 3.2 : isRain ? 4.0 : 5.4)
      : (4.8 + Math.min(4.0, absSpeed * 0.25));
    s.steerAngle += (desiredSteer - s.steerAngle) * (1 - Math.exp(-steerResponse * dt));
    if (Math.abs(s.steerAngle) < 0.001 && steerInput === 0) s.steerAngle = 0;

    // Strictly ZERO yaw rotation when speed is ~0 km/h
    if (absSpeed >= ZERO_STEER_SPEED_THRESHOLD) {
      // Smooth low-speed ramp from 0.08 to 1.2 m/s so takeoff steering feels silky
      const lowSpeedBlend = Math.min(1, (absSpeed - ZERO_STEER_SPEED_THRESHOLD) / 1.1);
      const rawAngularVel = (s.speed / Math.max(1.8, spec.wheelbase)) * Math.tan(s.steerAngle) * lateralGrip;

      // Physical lateral G-force cap prevents uncontrollable spinout at high speed
      const maxLatAccel = (isSnow ? 4.8 : isRain ? 6.8 : 9.4) * (spec.statHandling / 85);
      const maxYawRate = maxLatAccel / Math.max(absSpeed, 1.8);
      const clampedAngularVel = clampFinite(rawAngularVel, -maxYawRate, maxYawRate, 0) * lowSpeedBlend;

      s.yaw += clampedAngularVel * dt;
      // Normalize yaw to [-PI, PI] to avoid float precision drift
      if (s.yaw > Math.PI) s.yaw -= Math.PI * 2;
      else if (s.yaw < -Math.PI) s.yaw += Math.PI * 2;
    }

    // Tire slip / screech telemetry
    const latAccelEstimate = absSpeed * Math.abs((absSpeed / spec.wheelbase) * Math.tan(s.steerAngle));
    const cornerSlip = Math.max(0, (latAccelEstimate - (isSnow ? 3.5 : isRain ? 5.0 : 6.8)) / 5.0);
    const brakeSlip = input.handbrake && absSpeed > 5.5 ? 0.85 : s.isHardBraking ? 0.35 : 0;
    s.tireSlipIntensity = clampFinite(Math.max(cornerSlip, brakeSlip), 0, 1, 0);

    // 3. Integrate World Position + Decay Lateral Impact Slide
    const fwdX = -Math.sin(s.yaw);
    const fwdZ = -Math.cos(s.yaw);
    const rawVx = fwdX * s.speed + s.slideVx;
    const rawVz = fwdZ * s.speed + s.slideVz;

    const nextX = s.x + rawVx * dt;
    const nextZ = s.z + rawVz * dt;

    // 4. Solid Multi-Sphere Collision Resolution
    const colRes = resolveVehicleCollisions(
      nextX,
      nextZ,
      s.yaw,
      rawVx,
      rawVz,
      ctx.bounds,
      ctx.boxColliders,
      ctx.circleColliders,
      ctx.npcColliders
    );

    s.x = colRes.x;
    s.z = colRes.z;

    if (colRes.strongestHit) {
      // Project resolved velocity cleanly into longitudinal speed & short-lived lateral slide
      const projectedForward = colRes.vx * fwdX + colRes.vz * fwdZ;
      s.speed = clampFinite(projectedForward, maxReverse, maxForward, 0);
      s.slideVx = clampFinite(colRes.vx - fwdX * s.speed, -6.5, 6.5, 0);
      s.slideVz = clampFinite(colRes.vz - fwdZ * s.speed, -6.5, 6.5, 0);
    } else if (Math.abs(colRes.vx - rawVx) > 0.05 || Math.abs(colRes.vz - rawVz) > 0.05) {
      // Gentle scrape/wall contact
      const projectedForward = colRes.vx * fwdX + colRes.vz * fwdZ;
      s.speed = clampFinite(projectedForward, maxReverse, maxForward, 0);
      s.slideVx = clampFinite(colRes.vx - fwdX * s.speed, -3.5, 3.5, 0);
      s.slideVz = clampFinite(colRes.vz - fwdZ * s.speed, -3.5, 3.5, 0);
    }

    // Exponential damping on lateral slide velocity
    const slideDecay = Math.exp(-8.5 * dt);
    s.slideVx *= slideDecay;
    s.slideVz *= slideDecay;
    if (Math.abs(s.slideVx) < 0.01) s.slideVx = 0;
    if (Math.abs(s.slideVz) < 0.01) s.slideVz = 0;

    // 5. Grounded Elevation & Subtle Suspension Pitch/Roll (supports smooth Estakada ramps!)
    const targetY =
      ctx.groundElevation !== undefined ? ctx.groundElevation : isOffRoad ? SIDEWALK_HEIGHT : 0.0;
    const elevAlpha = 1 - Math.exp(-16 * dt);
    s.y = clampFinite(s.y + (targetY - s.y) * elevAlpha, 0.0, 4.5, 0.0);

    const longAccel = clampFinite((s.speed - this.prevSpeed) / dt, -26, 20, 0);
    this.prevSpeed = s.speed;

    // Positive rotation.x tilts nose UP (acceleration squat / climbing ramp), negative dips nose DOWN
    const baseSlopePitch = clampFinite(ctx.slopePitch ?? 0, -0.35, 0.35, 0);
    const targetPitch = baseSlopePitch + THREE.MathUtils.clamp(longAccel * 0.0028, -0.048, 0.036);
    const latForce = clampFinite(s.speed * s.steerAngle, -14, 14, 0);
    const targetRoll = THREE.MathUtils.clamp(-latForce * 0.0058, -0.062, 0.062);

    s.suspPitch += (targetPitch - s.suspPitch) * (1 - Math.exp(-11 * dt));
    s.suspRoll += (targetRoll - s.suspRoll) * (1 - Math.exp(-10 * dt));

    // Final NaN sanity firewall
    s.x = clampFinite(s.x, ctx.bounds.minX, ctx.bounds.maxX, 0);
    s.z = clampFinite(s.z, ctx.bounds.minZ, ctx.bounds.maxZ, 0);
    s.speed = clampFinite(s.speed, maxReverse - 1, maxForward + 1, 0);

    return colRes.strongestHit;
  }
}
