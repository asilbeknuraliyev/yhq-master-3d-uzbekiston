import * as THREE from 'three';
import { CameraMode, PedCameraMode, ScreenState } from '../types';
import { PlayerVehicle } from '../world/PlayerVehicle';
import { PlayerPedestrian } from '../world/PlayerPedestrian';

/**
 * Zero-allocation spring-damped multi-mode Camera Rig.
 * Eliminates per-frame `new THREE.PerspectiveCamera()` and `new THREE.Vector3()` allocations
 * so the 60 FPS loop stays GC-free.
 */
export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly rearCamera: THREE.PerspectiveCamera;
  public mode: CameraMode = 'third';
  public pedMode: PedCameraMode = 'third';
  public pedOrbitYaw = 0; // Stable camera heading for intuitive WASD pedestrian walking

  private camPosSmooth = new THREE.Vector3(2.5, 5, 12);
  private camLookSmooth = new THREE.Vector3(2.5, 1.5, -10);
  private camQuatSmooth = new THREE.Quaternion();
  private camFovSmooth = 58;

  // Pre-allocated scratch math objects (ZERO per-frame heap allocations)
  private readonly desiredPos = new THREE.Vector3();
  private readonly desiredLook = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly lookMat = new THREE.Matrix4();
  private readonly targetQuat = new THREE.Quaternion();
  private readonly rollQuat = new THREE.Quaternion();
  private readonly zAxis = new THREE.Vector3(0, 0, 1);

  // Camera shake state
  private shakeTimer = 0;
  private shakeDuration = 0.38;
  private shakeIntensity = 0;

  // Garage 360° orbit state
  public garageOrbitYaw = 0.65;
  public garageOrbitPitch = 0.24;
  public garageOrbitDist = 5.6;
  public garageDragging = false;
  public showcaseAngle = 0;

  constructor(width: number, height: number) {
    this.camera = new THREE.PerspectiveCamera(58, width / Math.max(1, height), 0.12, 360);
    this.rearCamera = new THREE.PerspectiveCamera(62, 280 / 78, 0.3, 180);
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  public resetToSpawn(x: number, z: number, rotY = 0): void {
    const fwdX = -Math.sin(rotY);
    const fwdZ = -Math.cos(rotY);
    this.camPosSmooth.set(x - fwdX * 8.2, 4.2, z - fwdZ * 8.2);
    this.camLookSmooth.set(x + fwdX * 12, 1.3, z + fwdZ * 12);
    this.camQuatSmooth.set(0, 0, 0, 0); // Force immediate snap on next frame
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
  }

  public triggerShake(duration: number, intensity: number): void {
    this.shakeDuration = Math.max(0.05, duration);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  public cycleMode(): CameraMode {
    if (this.mode === 'third') this.mode = 'cockpit';
    else if (this.mode === 'cockpit') this.mode = 'hood';
    else if (this.mode === 'hood') this.mode = 'top';
    else this.mode = 'third';
    return this.mode;
  }

  public cyclePedMode(): PedCameraMode {
    this.pedMode = this.pedMode === 'third' ? 'first' : 'third';
    return this.pedMode;
  }

  public resetToPedestrian(x: number, z: number, rotY = 0): void {
    this.pedOrbitYaw = rotY;
    const fwdX = -Math.sin(rotY);
    const fwdZ = -Math.cos(rotY);
    this.camPosSmooth.set(x - fwdX * 4.8, 2.7, z - fwdZ * 4.8);
    this.camLookSmooth.set(x + fwdX * 8, 1.45, z + fwdZ * 8);
    this.camQuatSmooth.set(0, 0, 0, 0);
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
  }

  /**
   * Smooth 3rd-person / 1st-person Pedestrian Camera with Look Left / Look Right (Q / E) glance!
   */
  public updatePedestrian(dt: number, screen: ScreenState, ped: PlayerPedestrian): void {
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    const p = ped.root.position;

    if (
      screen === 'title' ||
      screen === 'levels' ||
      screen === 'encyclopedia' ||
      screen === 'license' ||
      screen === 'achievements' ||
      screen === 'settings'
    ) {
      const r = 5.2;
      this.camera.position.set(
        p.x + Math.sin(this.showcaseAngle) * r,
        2.3,
        p.z + Math.cos(this.showcaseAngle) * r
      );
      this.camera.lookAt(p.x, 1.15, p.z);
      return;
    }

    // Gently follow pedestrian heading when walking (never whips disorientingly)
    if (ped.isMoving) {
      let diff = ped.yaw - this.pedOrbitYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.pedOrbitYaw += diff * Math.min(1, dt * 1.45);
    }

    const viewYaw = this.pedOrbitYaw + ped.lookGlanceYaw * 0.72;
    const fwdX = -Math.sin(viewYaw);
    const fwdZ = -Math.cos(viewYaw);
    const baseFwdX = -Math.sin(this.pedOrbitYaw);
    const baseFwdZ = -Math.cos(this.pedOrbitYaw);

    let targetFov = 60;
    let lerpRate = 10;

    if (this.pedMode === 'first') {
      ped.setFirstPersonVisible(true);
      const eyeY = p.y + 1.62 + (ped.isMoving ? Math.sin(performance.now() * 0.012) * 0.025 : 0);
      this.desiredPos.set(p.x + fwdX * 0.1, eyeY, p.z + fwdZ * 0.1);
      this.desiredLook.set(p.x + fwdX * 14, eyeY - 0.12, p.z + fwdZ * 14);
      targetFov = 68;
      lerpRate = 22;
    } else {
      ped.setFirstPersonVisible(false);
      // 3rd-person over-shoulder follow camera; smoothly pans left/right when pressing Q/E!
      const backDist = 4.6;
      this.desiredPos.set(p.x - baseFwdX * backDist, p.y + 2.65, p.z - baseFwdZ * backDist);
      this.desiredLook.set(p.x + fwdX * 10, p.y + 1.38, p.z + fwdZ * 10);
      targetFov = ped.isRunning ? 64 : 60;
      lerpRate = 9.5;
    }

    const posAlpha = 1 - Math.exp(-lerpRate * dt);
    this.camPosSmooth.lerp(this.desiredPos, posAlpha);
    this.camLookSmooth.lerp(this.desiredLook, posAlpha);

    this.camFovSmooth += (targetFov - this.camFovSmooth) * (1 - Math.exp(-6 * dt));
    if (Math.abs(this.camera.fov - this.camFovSmooth) > 0.05) {
      this.camera.fov = this.camFovSmooth;
      this.camera.updateProjectionMatrix();
    }

    let sx = 0;
    let sy = 0;
    if (this.shakeTimer > 0) {
      const ratio = Math.min(1, this.shakeTimer / this.shakeDuration);
      const s = this.shakeIntensity * ratio;
      sx = (Math.random() - 0.5) * 2 * s;
      sy = (Math.random() - 0.5) * 1.4 * s;
    }

    this.camera.position.set(this.camPosSmooth.x + sx, this.camPosSmooth.y + sy, this.camPosSmooth.z);
    this.lookMat.lookAt(this.camera.position, this.camLookSmooth, this.upVec);
    this.targetQuat.setFromRotationMatrix(this.lookMat);

    if (this.camQuatSmooth.lengthSq() < 0.5) {
      this.camQuatSmooth.copy(this.targetQuat);
    } else {
      this.camQuatSmooth.slerp(this.targetQuat, Math.min(1, posAlpha * 1.25));
    }
    this.camera.quaternion.copy(this.camQuatSmooth);
  }

  public update(dt: number, screen: ScreenState, player: PlayerVehicle | null): void {
    if (!player) return;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    const p = player.root.position;
    const yaw = player.root.rotation.y;
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    if (
      screen === 'title' ||
      screen === 'levels' ||
      screen === 'encyclopedia' ||
      screen === 'license' ||
      screen === 'achievements' ||
      screen === 'settings'
    ) {
      const r = 8.2;
      if (Math.abs(this.camera.fov - 58) > 0.05) {
        this.camera.fov = 58;
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.set(
        p.x + Math.sin(this.showcaseAngle) * r,
        3.3,
        p.z + Math.cos(this.showcaseAngle) * r
      );
      this.camera.lookAt(p.x, 1.0, p.z - 2.0);
      return;
    }

    if (screen === 'garage') {
      const r = this.garageOrbitDist;
      const cy = 0.72 + Math.sin(this.garageOrbitPitch) * r;
      const horiz = Math.cos(this.garageOrbitPitch) * r;
      this.desiredPos.set(
        p.x + Math.sin(this.garageOrbitYaw) * horiz,
        cy,
        p.z + Math.cos(this.garageOrbitYaw) * horiz
      );
      if (Math.abs(this.camera.fov - 46) > 0.05) {
        this.camera.fov = 46;
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.lerp(this.desiredPos, Math.min(1, dt * 10));
      this.camera.lookAt(p.x, 0.78, p.z);
      return;
    }

    // Update Rearview Mirror camera
    this.rearCamera.position.set(p.x - fwdX * 0.6, p.y + 1.65, p.z - fwdZ * 0.6);
    this.rearCamera.lookAt(p.x - fwdX * 30, p.y + 1.2, p.z - fwdZ * 30);

    const speed01 = Math.min(1, player.getSpeedKmh() / 110);
    let targetFov = 58;
    let lerpRate = 7.5;

    if (this.mode === 'cockpit') {
      this.desiredPos.set(
        p.x - rightX * 0.34 - fwdX * 0.14,
        p.y + 1.27 + player.suspPitch * 0.3,
        p.z - rightZ * 0.34 - fwdZ * 0.14
      );
      this.desiredLook.set(
        p.x - rightX * 0.34 + fwdX * 26,
        p.y + 1.14 - player.suspPitch * 2.0,
        p.z - rightZ * 0.34 + fwdZ * 26
      );
      targetFov = 64 + speed01 * 4;
      lerpRate = 24;
    } else if (this.mode === 'hood') {
      this.desiredPos.set(p.x + fwdX * 1.05, p.y + 1.48, p.z + fwdZ * 1.05);
      this.desiredLook.set(p.x + fwdX * 26, p.y + 1.2, p.z + fwdZ * 26);
      targetFov = 60 + speed01 * 5;
      lerpRate = 20;
    } else if (this.mode === 'top') {
      this.desiredPos.set(p.x - fwdX * 4, p.y + 24, p.z - fwdZ * 4);
      this.desiredLook.set(p.x + fwdX * 6, p.y, p.z + fwdZ * 6);
      targetFov = 52;
      lerpRate = 8.5;
    } else {
      const dynamicBack = 7.6 + speed01 * 1.45;
      const turnLean = -player.steerAngle * (0.65 + speed01 * 0.75);
      this.desiredPos.set(
        p.x - fwdX * dynamicBack + rightX * turnLean,
        p.y + 3.75 - speed01 * 0.25,
        p.z - fwdZ * dynamicBack + rightZ * turnLean
      );
      this.desiredLook.set(
        p.x + fwdX * (10 + speed01 * 4) - rightX * turnLean * 0.35,
        p.y + 1.32,
        p.z + fwdZ * (10 + speed01 * 4) - rightZ * turnLean * 0.35
      );
      targetFov = 58 + speed01 * 7;
      lerpRate = 7.2;
    }

    const posAlpha = 1 - Math.exp(-lerpRate * dt);
    this.camPosSmooth.lerp(this.desiredPos, posAlpha);
    this.camLookSmooth.lerp(this.desiredLook, posAlpha);

    this.camFovSmooth += (targetFov - this.camFovSmooth) * (1 - Math.exp(-5 * dt));
    if (Math.abs(this.camera.fov - this.camFovSmooth) > 0.05) {
      this.camera.fov = this.camFovSmooth;
      this.camera.updateProjectionMatrix();
    }

    let sx = 0;
    let sy = 0;
    if (this.shakeTimer > 0) {
      const ratio = Math.min(1, this.shakeTimer / this.shakeDuration);
      const s = this.shakeIntensity * ratio;
      sx = (Math.random() - 0.5) * 2 * s;
      sy = (Math.random() - 0.5) * 1.4 * s;
    }

    this.camera.position.set(this.camPosSmooth.x + sx, this.camPosSmooth.y + sy, this.camPosSmooth.z);

    // Zero-allocation LookAt -> Quaternion Slerp
    this.lookMat.lookAt(this.camera.position, this.camLookSmooth, this.upVec);
    this.targetQuat.setFromRotationMatrix(this.lookMat);

    if (this.mode === 'third' || this.mode === 'cockpit') {
      const rollBank = THREE.MathUtils.clamp(player.steerAngle * speed01 * 0.038, -0.035, 0.035);
      this.rollQuat.setFromAxisAngle(this.zAxis, rollBank);
      this.targetQuat.multiply(this.rollQuat);
    }

    if (this.camQuatSmooth.lengthSq() < 0.5) {
      this.camQuatSmooth.copy(this.targetQuat);
    } else {
      this.camQuatSmooth.slerp(this.targetQuat, Math.min(1, posAlpha * 1.15));
    }
    this.camera.quaternion.copy(this.camQuatSmooth);
  }
}
