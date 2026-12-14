import * as THREE from 'three';
import {
  CAR_COLORS,
  CAR_MODELS,
  CarColorId,
  CarModelId,
  CarModelOption,
  GearState,
  PaintFinishId,
  RIM_STYLES,
  RimStyleId,
  TINT_LEVELS,
  TintLevelId,
  TransmissionMode,
} from '../types';
import {
  BoxCollider,
  CircleCollider,
  CollisionHit,
  DynamicVehicleCollider,
  WorldBounds,
} from '../physics/CollisionSystem';
import { DriveInput, VehiclePhysics } from '../physics/VehiclePhysics';
import { disposeObjectTree } from '../engine/RendererManager';

export interface CarCustomization {
  colorId: CarColorId;
  paintFinish: PaintFinishId;
  rimStyle: RimStyleId;
  tintLevel: TintLevelId;
  licensePlate: string;
}

export class PlayerVehicle {
  public readonly root = new THREE.Group();
  public readonly physics = new VehiclePhysics();

  private meshContainer: THREE.Group | null = null;
  private templates: Record<CarModelId, THREE.Group>;
  private modelSpec: CarModelOption = CAR_MODELS[0];
  private currentModelId: CarModelId = 'sedan';
  private custom: CarCustomization = {
    colorId: 'white',
    paintFinish: 'metallic',
    rimStyle: 'classic',
    tintLevel: 'light',
    licensePlate: '01 A 777 AA',
  };

  public transmissionMode: TransmissionMode = 'auto';
  public wipersOn = false;
  public wiperPhase = 0;

  public signal: 'none' | 'left' | 'right' = 'none';
  public hazardOn = false;
  public headlightsOn = false;
  public seatbeltOn = false;
  public blinkOn = false;
  private blinkTimer = 0;
  private wheelSpin = 0;

  private bodyMaterials: THREE.MeshStandardMaterial[] = [];
  private glassMaterials: THREE.MeshStandardMaterial[] = [];
  private rimMaterials: THREE.MeshStandardMaterial[] = [];
  private taillightMat: THREE.MeshStandardMaterial | null = null;
  private headlightMat: THREE.MeshStandardMaterial | null = null;
  private signalLMat: THREE.MeshStandardMaterial | null = null;
  private signalRMat: THREE.MeshStandardMaterial | null = null;

  private plateCanvas: HTMLCanvasElement;
  private plateCtx: CanvasRenderingContext2D;
  private plateTex: THREE.CanvasTexture;

  private wheelFL: THREE.Object3D | null = null;
  private wheelFR: THREE.Object3D | null = null;
  private wheelRL: THREE.Object3D | null = null;
  private wheelRR: THREE.Object3D | null = null;

  private spotL: THREE.SpotLight;
  private spotR: THREE.SpotLight;
  private beamConeL: THREE.Mesh;
  private beamConeR: THREE.Mesh;

  // Interactive 3D Cockpit Rig (shown in cockpit camera mode)
  public readonly cockpitGroup = new THREE.Group();
  private steeringWheelPivot: THREE.Group;
  private wiperLPivot: THREE.Group;
  private wiperRPivot: THREE.Group;
  private dashCanvas: HTMLCanvasElement;
  private dashCtx: CanvasRenderingContext2D;
  private dashTex: THREE.CanvasTexture;
  private lastDashSpeed = -1;
  private lastDashGear: GearState = 'D';
  private lastDashBlink = false;

  // Accessors bridged to VehiclePhysics for clean API
  public get speed(): number {
    return this.physics.state.speed;
  }
  public set speed(v: number) {
    this.physics.state.speed = Number.isFinite(v) ? v : 0;
  }
  public get steerAngle(): number {
    return this.physics.state.steerAngle;
  }
  public get gear(): GearState {
    return this.physics.state.gear;
  }
  public get suspPitch(): number {
    return this.physics.state.suspPitch;
  }
  public get suspRoll(): number {
    return this.physics.state.suspRoll;
  }
  public get tireSlipIntensity(): number {
    return this.physics.state.tireSlipIntensity;
  }
  public get isHardBraking(): boolean {
    return this.physics.state.isHardBraking;
  }
  public get isRevving(): boolean {
    return this.physics.state.isRevving;
  }

  constructor(
    templates: Record<CarModelId, THREE.Group>,
    initialModel: CarModelId,
    initialCustom: CarCustomization
  ) {
    this.templates = templates;
    this.custom = { ...initialCustom };

    this.plateCanvas = document.createElement('canvas');
    this.plateCanvas.width = 256;
    this.plateCanvas.height = 64;
    this.plateCtx = this.plateCanvas.getContext('2d')!;
    this.plateTex = new THREE.CanvasTexture(this.plateCanvas);
    this.plateTex.colorSpace = THREE.SRGBColorSpace;
    this.plateTex.anisotropy = 4;
    this.plateTex.userData.sharedResource = true;
    this.drawLicensePlateTexture(this.custom.licensePlate);

    // Headlight SpotLights
    this.spotL = new THREE.SpotLight(0xfff4d6, 0, 62, Math.PI / 5, 0.5, 1.35);
    this.spotL.position.set(-0.62, 0.72, -2.18);
    const targetL = new THREE.Object3D();
    targetL.position.set(-1.05, 0.08, -18);
    this.root.add(targetL);
    this.spotL.target = targetL;
    this.root.add(this.spotL);

    this.spotR = new THREE.SpotLight(0xfff4d6, 0, 62, Math.PI / 5, 0.5, 1.35);
    this.spotR.position.set(0.62, 0.72, -2.18);
    const targetR = new THREE.Object3D();
    targetR.position.set(1.05, 0.08, -18);
    this.root.add(targetR);
    this.spotR.target = targetR;
    this.root.add(this.spotR);

    const coneGeo = new THREE.ConeGeometry(1.35, 10.5, 16, 1, true);
    coneGeo.translate(0, -5.25, 0);
    coneGeo.rotateX(Math.PI / 2 - 0.06);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff6d6,
      transparent: true,
      opacity: 0.085,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.beamConeL = new THREE.Mesh(coneGeo, coneMat);
    this.beamConeL.position.set(-0.62, 0.68, -2.22);
    this.beamConeL.visible = false;
    this.root.add(this.beamConeL);

    this.beamConeR = new THREE.Mesh(coneGeo, coneMat);
    this.beamConeR.position.set(0.62, 0.68, -2.22);
    this.beamConeR.visible = false;
    this.root.add(this.beamConeR);

    // Interactive 3D Cockpit Rig
    this.dashCanvas = document.createElement('canvas');
    this.dashCanvas.width = 256;
    this.dashCanvas.height = 96;
    this.dashCtx = this.dashCanvas.getContext('2d')!;
    this.dashTex = new THREE.CanvasTexture(this.dashCanvas);
    this.dashTex.colorSpace = THREE.SRGBColorSpace;
    this.dashTex.userData.sharedResource = true;

    const { steeringWheelPivot, wiperLPivot, wiperRPivot } = this.buildCockpitRig();
    this.steeringWheelPivot = steeringWheelPivot;
    this.wiperLPivot = wiperLPivot;
    this.wiperRPivot = wiperRPivot;
    this.cockpitGroup.visible = false;
    this.root.add(this.cockpitGroup);

    this.setModel(initialModel, this.custom);
  }

  private buildCockpitRig(): {
    steeringWheelPivot: THREE.Group;
    wiperLPivot: THREE.Group;
    wiperRPivot: THREE.Group;
  } {
    const dashMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65, metalness: 0.15 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.55 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });

    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.34, 0.58), dashMat);
    dash.position.set(0, 0.86, -0.78);
    this.cockpitGroup.add(dash);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.016, 0.02), accentMat);
    strip.position.set(0, 1.03, -0.52);
    this.cockpitGroup.add(strip);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.22), trimMat);
    hood.position.set(-0.34, 1.08, -0.68);
    this.cockpitGroup.add(hood);

    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.14), new THREE.MeshBasicMaterial({ map: this.dashTex }));
    screen.position.set(-0.34, 1.08, -0.568);
    this.cockpitGroup.add(screen);

    const infoScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.18, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.8, roughness: 0.15 })
    );
    infoScreen.position.set(0.16, 1.08, -0.56);
    this.cockpitGroup.add(infoScreen);

    const pillarGeo = new THREE.BoxGeometry(0.08, 0.72, 0.08);
    const pillarL = new THREE.Mesh(pillarGeo, dashMat);
    pillarL.position.set(-0.74, 1.32, -0.68);
    pillarL.rotation.x = 0.42;
    this.cockpitGroup.add(pillarL);

    const pillarR = new THREE.Mesh(pillarGeo, dashMat);
    pillarR.position.set(0.74, 1.32, -0.68);
    pillarR.rotation.x = 0.42;
    this.cockpitGroup.add(pillarR);

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.07, 0.1), dashMat);
    topBar.position.set(0, 1.62, -0.52);
    this.cockpitGroup.add(topBar);

    const steeringWheelPivot = new THREE.Group();
    steeringWheelPivot.position.set(-0.34, 0.99, -0.44);
    steeringWheelPivot.rotation.x = -0.26;

    const rimMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55, metalness: 0.25 });
    steeringWheelPivot.add(new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.022, 12, 32), rimMat));

    const marker = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.036, 0.048), accentMat);
    marker.position.set(0, 0.175, 0);
    steeringWheelPivot.add(marker);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 16), trimMat);
    hub.rotation.x = Math.PI / 2;
    steeringWheelPivot.add(hub);
    steeringWheelPivot.add(new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.028, 0.02), trimMat));
    const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.16, 0.02), trimMat);
    spokeV.position.set(0, -0.08, 0);
    steeringWheelPivot.add(spokeV);
    this.cockpitGroup.add(steeringWheelPivot);

    const wiperMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.5 });
    const makeWiper = (xPos: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(xPos, 1.05, -0.94);
      pivot.rotation.x = 0.45;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.56, 0.02), wiperMat);
      arm.position.set(0, 0.28, 0);
      pivot.add(arm);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.42, 0.024), wiperMat);
      blade.position.set(0, 0.36, 0.01);
      pivot.add(blade);
      pivot.rotation.z = -1.15;
      this.cockpitGroup.add(pivot);
      return pivot;
    };

    const wiperLPivot = makeWiper(-0.46);
    const wiperRPivot = makeWiper(0.08);
    this.drawCockpitDashboard(0, 'D', 'none', false, false);
    return { steeringWheelPivot, wiperLPivot, wiperRPivot };
  }

  private drawCockpitDashboard(
    speedKmh: number,
    gear: GearState,
    signal: 'none' | 'left' | 'right',
    hazardOn: boolean,
    blinkOn: boolean
  ): void {
    const ctx = this.dashCtx;
    ctx.fillStyle = '#070d19';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 252, 92);

    const rpmFrac = Math.min(1, speedKmh / 110);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.fillRect(16, 12, 224, 10);
    const grad = ctx.createLinearGradient(16, 0, 240, 0);
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(0.7, '#22c55e');
    grad.addColorStop(1, '#ef4444');
    ctx.fillStyle = grad;
    ctx.fillRect(16, 12, Math.round(224 * rpmFrac), 10);

    const leftLit = (hazardOn || signal === 'left') && blinkOn;
    const rightLit = (hazardOn || signal === 'right') && blinkOn;
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = leftLit ? '#22c55e' : '#1e293b';
    ctx.fillText('◀', 34, 58);
    ctx.fillStyle = rightLit ? '#22c55e' : '#1e293b';
    ctx.fillText('▶', 222, 58);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText(String(Math.round(speedKmh)), 112, 66);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('km/s', 112, 84);

    ctx.fillStyle = gear === 'R' ? '#ef4444' : gear === 'P' ? '#f59e0b' : '#38bdf8';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(gear, 174, 66);
    this.dashTex.needsUpdate = true;
  }

  private drawLicensePlateTexture(plateText: string): void {
    const ctx = this.plateCtx;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 60);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(58, 4, 2, 56);

    ctx.fillStyle = '#0284c7';
    ctx.fillRect(216, 8, 30, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(216, 18, 30, 10);
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(216, 28, 30, 10);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('UZ', 231, 54);

    const parts = plateText.trim().split(' ');
    const region = parts[0]?.slice(0, 2) || '01';
    const rest = parts.slice(1).join(' ') || 'A 777 AA';

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(region, 30, 44);
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(rest.slice(0, 9), 137, 43);
    this.plateTex.needsUpdate = true;
  }

  public setCockpitVisible(visible: boolean): void {
    this.cockpitGroup.visible = visible;
    if (this.meshContainer) {
      this.meshContainer.visible = !visible;
    }
  }

  public setModel(modelId: CarModelId, custom?: Partial<CarCustomization>): void {
    this.currentModelId = modelId;
    if (custom) {
      this.custom = { ...this.custom, ...custom };
    }
    this.modelSpec = CAR_MODELS.find((m) => m.id === modelId) ?? CAR_MODELS[0];

    if (this.meshContainer) {
      this.root.remove(this.meshContainer);
      disposeObjectTree(this.meshContainer, false);
      this.meshContainer = null;
    }

    this.bodyMaterials = [];
    this.glassMaterials = [];
    this.rimMaterials = [];
    this.taillightMat = null;
    this.headlightMat = null;
    this.signalLMat = null;
    this.signalRMat = null;

    const template = this.templates[modelId] ?? this.templates.sedan;
    const isCustomUserGlb = Boolean(template.userData?.isCustomGlb);
    const cloned = template.clone(true);

    cloned.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.material) return;
      obj.castShadow = true;
      obj.receiveShadow = true;

      // Preserve authored PBR textures on user-dropped custom .glb cars unless explicitly named
      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((m) => m.clone());
        return;
      }

      const srcMat = obj.material as THREE.MeshStandardMaterial;
      const name = srcMat.name || '';
      const objName = obj.name || '';
      const lname = name.toLowerCase();
      const loname = objName.toLowerCase();

      if (name === 'BodyPaint' || (isCustomUserGlb && !srcMat.map && (lname.includes('body') || lname.includes('paint')))) {
        const std = new THREE.MeshStandardMaterial({
          color: srcMat.color ? srcMat.color.clone() : new THREE.Color(0xdce2ea),
          roughness: 0.24,
          metalness: 0.58,
          envMapIntensity: 0.85,
        });
        std.name = 'BodyPaint';
        obj.material = std;
        this.bodyMaterials.push(std);
      } else if (lname.includes('glass') || loname.includes('glass') || loname.includes('window')) {
        const glass = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.08,
          metalness: 0.86,
          envMapIntensity: 0.9,
          transparent: true,
          opacity: 0.84,
        });
        glass.name = 'CabinGlass';
        obj.material = glass;
        this.glassMaterials.push(glass);
      } else if (!isCustomUserGlb && (lname.includes('trim') || loname.includes('grille') || loname.includes('bumper') || loname.includes('arch'))) {
        const trim = new THREE.MeshStandardMaterial({
          color: 0x1a1a1a,
          roughness: 0.85,
          metalness: 0.06,
        });
        trim.name = 'DarkTrim';
        obj.material = trim;
      } else if (!isCustomUserGlb && (lname.includes('tire') || (loname.startsWith('wheel') && !loname.includes('rim')))) {
        const tire = new THREE.MeshStandardMaterial({
          color: 0x181a1e,
          roughness: 0.84,
          metalness: 0.03,
        });
        tire.name = 'Tire';
        obj.material = tire;
      } else if (lname.includes('rim') || lname.includes('alloy') || loname.includes('rim')) {
        const rimMat = new THREE.MeshStandardMaterial({
          color: 0xd8dee6,
          roughness: 0.22,
          metalness: 0.88,
        });
        rimMat.name = 'Rim';
        obj.material = rimMat;
        this.rimMaterials.push(rimMat);
      } else {
        const mat = srcMat.clone();
        obj.material = mat;
        if (name === 'TaillightMat' || lname.includes('tail') || lname.includes('brake_light')) {
          this.taillightMat = mat;
        }
        if (name === 'HeadlightMat' || lname.includes('headlight')) {
          this.headlightMat = mat;
        }
        if (name === 'SignalLMat') this.signalLMat = mat;
        if (name === 'SignalRMat') this.signalRMat = mat;
      }
    });

    this.wheelFL = cloned.getObjectByName('WheelFL') ?? null;
    this.wheelFR = cloned.getObjectByName('WheelFR') ?? null;
    this.wheelRL = cloned.getObjectByName('WheelRL') ?? null;
    this.wheelRR = cloned.getObjectByName('WheelRR') ?? null;

    // Ensure flush ground alignment (minY = 0.000)
    cloned.updateMatrixWorld(true);
    const preBox = new THREE.Box3().setFromObject(cloned);
    if (Number.isFinite(preBox.min.y) && Math.abs(preBox.min.y) > 0.001) {
      cloned.position.y -= preBox.min.y;
    }

    this.attachDetailsToModel(cloned);

    this.meshContainer = cloned;
    this.meshContainer.visible = !this.cockpitGroup.visible;
    this.root.add(cloned);

    this.applyCustomization(this.custom);
    this.setHeadlights(this.headlightsOn);
  }

  private attachDetailsToModel(container: THREE.Group): void {
    container.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(container);
    const size = new THREE.Vector3();
    box.getSize(size);
    const frontZ = box.min.z;
    const rearZ = box.max.z;

    const drlMat = new THREE.MeshStandardMaterial({
      color: 0xf0f9ff,
      emissive: 0xbae6fd,
      emissiveIntensity: 1.4,
      roughness: 0.12,
    });
    const drlGeo = new THREE.BoxGeometry(0.3, 0.036, 0.045);
    const drlL = new THREE.Mesh(drlGeo, drlMat);
    drlL.position.set(-size.x * 0.28, 0.56, frontZ + 0.05);
    container.add(drlL);
    const drlR = new THREE.Mesh(drlGeo, drlMat);
    drlR.position.set(size.x * 0.28, 0.56, frontZ + 0.05);
    container.add(drlR);

    const plateMat = new THREE.MeshStandardMaterial({
      map: this.plateTex,
      roughness: 0.42,
      metalness: 0.1,
    });
    const plateGeo = new THREE.PlaneGeometry(0.52, 0.13);

    const frontPlate = new THREE.Mesh(plateGeo, plateMat);
    frontPlate.position.set(0, 0.42, frontZ - 0.014);
    frontPlate.rotation.y = Math.PI;
    container.add(frontPlate);

    const rearPlate = new THREE.Mesh(plateGeo, plateMat);
    rearPlate.position.set(0, 0.5, rearZ + 0.014);
    container.add(rearPlate);

    const caliperMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.35,
      metalness: 0.55,
    });
    const wheels = [this.wheelFL, this.wheelFR, this.wheelRL, this.wheelRR];
    for (const w of wheels) {
      if (!w) continue;
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.08), caliperMat);
      caliper.position.set(0, 0.07, 0.11);
      w.add(caliper);
    }
  }

  public getModelId(): CarModelId {
    return this.currentModelId;
  }

  public applyCustomization(partial: Partial<CarCustomization>): void {
    this.custom = { ...this.custom, ...partial };
    const colorOpt = CAR_COLORS.find((c) => c.id === this.custom.colorId) ?? CAR_COLORS[0];

    for (const mat of this.bodyMaterials) {
      mat.color.setHex(colorOpt.hex);
      if (this.custom.paintFinish === 'matte') {
        mat.metalness = 0.14;
        mat.roughness = 0.7;
        mat.envMapIntensity = 0.35;
      } else if (this.custom.paintFinish === 'pearl') {
        mat.metalness = 0.68;
        mat.roughness = 0.18;
        mat.envMapIntensity = 1.05;
      } else {
        mat.metalness = 0.56;
        mat.roughness = 0.24;
        mat.envMapIntensity = 0.85;
      }
      mat.needsUpdate = true;
    }

    const tintOpt = TINT_LEVELS.find((t) => t.id === this.custom.tintLevel) ?? TINT_LEVELS[1];
    for (const gm of this.glassMaterials) {
      gm.color.setHex(tintOpt.id === 'none' ? 0x3b4d63 : tintOpt.id === 'light' ? 0x111822 : tintOpt.colorHex);
      gm.opacity = Math.max(0.72, tintOpt.opacity);
      gm.roughness = 0.08;
      gm.metalness = 0.86;
      gm.envMapIntensity = 0.75;
      gm.needsUpdate = true;
    }

    const rimOpt = RIM_STYLES.find((r) => r.id === this.custom.rimStyle) ?? RIM_STYLES[0];
    for (const rm of this.rimMaterials) {
      rm.color.setHex(rimOpt.colorHex);
      rm.metalness = rimOpt.metalness;
      rm.roughness = rimOpt.roughness;
      rm.needsUpdate = true;
    }

    this.drawLicensePlateTexture(this.custom.licensePlate);
  }

  public setColor(colorId: CarColorId): void {
    this.applyCustomization({ colorId });
  }

  public setHeadlights(on: boolean, showCones = false): void {
    this.headlightsOn = on;
    this.spotL.intensity = on ? 54 : 0;
    this.spotR.intensity = on ? 54 : 0;
    this.beamConeL.visible = on && showCones;
    this.beamConeR.visible = on && showCones;
    if (this.headlightMat) {
      this.headlightMat.emissiveIntensity = on ? 3.0 : 0.45;
    }
  }

  public setGear(g: GearState): void {
    this.physics.setGear(g);
  }

  public reset(x: number, z: number, rotY: number): void {
    this.physics.reset(x, z, rotY);
    this.root.position.set(x, 0, z);
    this.root.rotation.set(0, rotY, 0);
    this.wipersOn = false;
    this.wiperPhase = 0;
    this.signal = 'none';
    this.hazardOn = false;
    this.seatbeltOn = false;
    this.blinkOn = false;
    this.blinkTimer = 0;
    if (this.meshContainer) {
      this.meshContainer.rotation.set(0, 0, 0);
    }
  }

  public getSpeedKmh(): number {
    return this.physics.getSpeedKmh();
  }

  public update(
    dt: number,
    input: DriveInput,
    bounds: WorldBounds,
    boxColliders: BoxCollider[],
    circleColliders: CircleCollider[],
    npcColliders: DynamicVehicleCollider[],
    isRain: boolean,
    isSnow: boolean,
    isOffRoad: boolean,
    outOfFuel: boolean,
    onBlinkTick?: (high: boolean) => void,
    onWiperCycle?: () => void,
    rampSample?: { y: number; slopePitch: number; slopeGravityAlongCar: number } | null
  ): CollisionHit | null {
    const hit = this.physics.step({
      dt,
      input,
      spec: this.modelSpec,
      transmissionMode: this.transmissionMode,
      bounds,
      boxColliders,
      circleColliders,
      npcColliders,
      isRain,
      isSnow,
      isOffRoad,
      outOfFuel,
      groundElevation: rampSample ? rampSample.y : undefined,
      slopePitch: rampSample ? rampSample.slopePitch : undefined,
      slopeGravityAlongCar: rampSample ? rampSample.slopeGravityAlongCar : undefined,
    });

    const st = this.physics.state;
    this.root.position.set(st.x, st.y, st.z);
    this.root.rotation.set(0, st.yaw, 0);

    // Subtle grounded body pitch/roll + deterministic off-road rumble (using simTime)
    if (this.meshContainer) {
      const offRoadBounce =
        isOffRoad && Math.abs(st.speed) > 0.4 ? Math.sin(st.simTime * 28) * 0.012 : 0;
      this.meshContainer.rotation.x = st.suspPitch + offRoadBounce;
      this.meshContainer.rotation.z = st.suspRoll;
    }

    // Wheel rotation & Ackermann front-wheel turn angle
    this.wheelSpin -= (st.speed * dt) / 0.34;
    if (this.wheelFL) {
      this.wheelFL.rotation.order = 'YXZ';
      this.wheelFL.rotation.y = st.steerAngle * 0.85;
      this.wheelFL.rotation.x = this.wheelSpin;
    }
    if (this.wheelFR) {
      this.wheelFR.rotation.order = 'YXZ';
      this.wheelFR.rotation.y = st.steerAngle * 0.85;
      this.wheelFR.rotation.x = this.wheelSpin;
    }
    if (this.wheelRL) this.wheelRL.rotation.x = this.wheelSpin;
    if (this.wheelRR) this.wheelRR.rotation.x = this.wheelSpin;

    // Interactive cockpit steering wheel, wipers & digital instrument cluster
    this.steeringWheelPivot.rotation.z = st.steerAngle * 3.8;
    if (this.wipersOn) {
      const prevSin = Math.sin(this.wiperPhase);
      this.wiperPhase += dt * 4.4;
      const curSin = Math.sin(this.wiperPhase);
      if (prevSin < 0 && curSin >= 0) onWiperCycle?.();
      const sweep = -1.15 + (curSin * 0.5 + 0.5) * 1.45;
      this.wiperLPivot.rotation.z = sweep;
      this.wiperRPivot.rotation.z = sweep;
    } else {
      this.wiperLPivot.rotation.z += (-1.15 - this.wiperLPivot.rotation.z) * Math.min(1, dt * 8);
      this.wiperRPivot.rotation.z += (-1.15 - this.wiperRPivot.rotation.z) * Math.min(1, dt * 8);
    }

    if (this.cockpitGroup.visible) {
      const spdInt = Math.round(this.getSpeedKmh());
      if (spdInt !== this.lastDashSpeed || st.gear !== this.lastDashGear || this.blinkOn !== this.lastDashBlink) {
        this.lastDashSpeed = spdInt;
        this.lastDashGear = st.gear;
        this.lastDashBlink = this.blinkOn;
        this.drawCockpitDashboard(spdInt, st.gear, this.signal, this.hazardOn, this.blinkOn);
      }
    }

    if (this.taillightMat) {
      this.taillightMat.emissiveIntensity = st.isBraking ? 3.8 : this.headlightsOn ? 1.3 : 0.45;
    }

    const blinkerActive = this.hazardOn || this.signal !== 'none';
    if (blinkerActive) {
      this.blinkTimer += dt;
      if (this.blinkTimer >= 0.42) {
        this.blinkTimer = 0;
        this.blinkOn = !this.blinkOn;
        onBlinkTick?.(this.blinkOn);
      }
    } else {
      this.blinkOn = false;
      this.blinkTimer = 0;
    }

    if (this.signalLMat) {
      this.signalLMat.emissiveIntensity = (this.hazardOn || this.signal === 'left') && this.blinkOn ? 4.4 : 0.0;
    }
    if (this.signalRMat) {
      this.signalRMat.emissiveIntensity = (this.hazardOn || this.signal === 'right') && this.blinkOn ? 4.4 : 0.0;
    }

    return hit;
  }

  public dispose(): void {
    this.plateTex.dispose();
    this.dashTex.dispose();
  }
}
