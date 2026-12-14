import * as THREE from 'three';
import {
  CheckpointDef,
  GraphicsQuality,
  LevelConfig,
  ParkedHazardDef,
  PedestrianLightDef,
  QuizOrbDef,
  RailwayCrossingDef,
  SignType,
  TrafficLightDef,
  TrafficOfficerDef,
  WeatherMode,
} from '../types';
import { BoxCollider, CircleCollider } from '../physics/CollisionSystem';
import { disposeObjectTree } from '../engine/RendererManager';
import { ResourceCache } from '../engine/ResourceCache';
import { CityPropAssets } from '../engine/AssetManager';
import { createSignBoardOnly, setSignNightReflection } from './SignFactory';

export type LightPhase = 'green' | 'yellow' | 'red';
export type OfficerGesture = 'go_straight' | 'stop_all' | 'stop_facing';

export interface TrafficLightRuntime {
  def: TrafficLightDef;
  phase: LightPhase;
  remainingSec: number;
  redMat: THREE.MeshStandardMaterial;
  yellowMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
  arrowMat?: THREE.MeshStandardMaterial;
  countdownCtx: CanvasRenderingContext2D;
  countdownTex: THREE.CanvasTexture;
  lastDisplayedSec: number;
  lastDisplayedPhase: LightPhase | '';
}

export interface TrafficOfficerRuntime {
  def: TrafficOfficerDef;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  armLPivot: THREE.Group;
  armRPivot: THREE.Group;
  gesture: OfficerGesture;
  remainingSec: number;
}

export interface QuizOrbRuntime {
  def: QuizOrbDef;
  group: THREE.Group;
  core: THREE.Mesh;
  ring: THREE.Mesh;
  collected: boolean;
  respawnTimer: number;
}

export interface CheckpointRuntime {
  def: CheckpointDef;
  group: THREE.Group;
  ring: THREE.Mesh;
  passed: boolean;
}

export interface RailwayCrossingRuntime {
  def: RailwayCrossingDef;
  isClosed: boolean;
  gateArmL: THREE.Group;
  gateArmR: THREE.Group;
  lampMatA: THREE.MeshStandardMaterial;
  lampMatB: THREE.MeshStandardMaterial;
  trainGroup: THREE.Group;
  barrierCollider: BoxCollider;
}

export interface PedestrianLightRuntime {
  def: PedestrianLightDef;
  phase: 'red' | 'green';
  remainingSec: number;
  redMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
  countdownCtx: CanvasRenderingContext2D;
  countdownTex: THREE.CanvasTexture;
  lastDisplayedSec: number;
  lastDisplayedPhase: 'red' | 'green' | '';
}

export interface BuiltCity {
  root: THREE.Group;
  trafficLights: TrafficLightRuntime[];
  pedestrianLights: PedestrianLightRuntime[];
  trafficOfficers: TrafficOfficerRuntime[];
  railwayCrossings: RailwayCrossingRuntime[];
  checkpoints: CheckpointRuntime[];
  quizOrbs: QuizOrbRuntime[];
  crosswalkStopLines: Map<string, THREE.MeshStandardMaterial>;
  enterCarRing: THREE.Mesh | null;
  finishRing: THREE.Mesh;
  finishBeam: THREE.Mesh;
  cullableProps: THREE.Object3D[];
  colliders: BoxCollider[];
  circleColliders: CircleCollider[];
  dispose(): void;
}

/**
 * 160m Distance Culling for individual sign boards, parked hazards, officers, and distant dynamic meshes.
 * Zero heap allocations — safe to call at 60 FPS!
 */
export function updateCityDistanceCulling(
  city: BuiltCity,
  px: number,
  pz: number,
  maxDist = 160
): void {
  const maxSq = maxDist * maxDist;
  const list = city.cullableProps;
  for (let i = 0; i < list.length; i++) {
    const obj = list[i];
    const dx = obj.position.x - px;
    const dz = obj.position.z - pz;
    obj.visible = dx * dx + dz * dz <= maxSq;
  }
}

const SIDEWALK_Y = 0.15;
const MARKING_Y = 0.015;

function getSharedTextures() {
  return {
    asphalt: ResourceCache.getProceduralAsphaltTexture(),
    sidewalk: ResourceCache.getProceduralSidewalkTexture(),
    grass: ResourceCache.getProceduralGrassTexture(),
    facade: ResourceCache.loadRepeatingTexture('./assets/textures/facade.png', 1, 1),
  };
}

/** Check if a world (x, z) point lies on any legal asphalt road, roundabout, allowed parking bay, or service station. */
export function isPointOnLegalRoad(x: number, z: number, level: LevelConfig, tolerance = 0.72): boolean {
  for (const r of level.roads) {
    const dx = r.x2 - r.x1;
    const dz = r.z2 - r.z1;
    const lenSq = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - r.x1) * dx + (z - r.z1) * dz) / lenSq));
    const nx = r.x1 + dx * t;
    const nz = r.z1 + dz * t;
    if (Math.hypot(x - nx, z - nz) <= r.width / 2 + tolerance) return true;
  }
  if (level.roundabout) {
    const d = Math.hypot(x - level.roundabout.cx, z - level.roundabout.cz);
    if (d >= level.roundabout.innerRadius - 0.35 && d <= level.roundabout.outerRadius + tolerance) {
      return true;
    }
  }
  if (level.parkingZones) {
    for (const pz of level.parkingZones) {
      if (pz.allowed && Math.abs(x - pz.x) <= pz.halfW + 0.8 && Math.abs(z - pz.z) <= pz.halfD + 0.8) {
        return true;
      }
    }
  }
  if (level.serviceStations) {
    for (const ss of level.serviceStations) {
      if (Math.abs(x - ss.x) <= ss.halfW + 1.2 && Math.abs(z - ss.z) <= ss.halfD + 1.2) {
        return true;
      }
    }
  }
  return false;
}

function createTrafficLightPost(def: TrafficLightDef): {
  group: THREE.Group;
  runtime: TrafficLightRuntime;
} {
  const group = new THREE.Group();
  group.position.set(def.poleX, 0, def.poleZ);
  group.rotation.y = Math.atan2(-def.dirX, -def.dirZ);

  const poleMat = ResourceCache.getMaterial('tl-pole-mat', () => new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.68 }));
  const housingMat = ResourceCache.getMaterial('tl-housing-mat', () => new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.48, metalness: 0.25 }));
  const concreteMat = ResourceCache.getMaterial('tl-concrete-mat', () => new THREE.MeshStandardMaterial({ color: 0x7c828a, roughness: 0.92, metalness: 0.04 }));

  const baseGeo = ResourceCache.getGeometry('tl-base', () => new THREE.CylinderGeometry(0.24, 0.3, 0.42, 10));
  const poleGeo = ResourceCache.getGeometry('tl-pole', () => new THREE.CylinderGeometry(0.11, 0.14, 5.4, 10));
  const armGeo = ResourceCache.getGeometry('tl-arm', () => new THREE.BoxGeometry(3.8, 0.15, 0.15));
  const boxGeo = ResourceCache.getGeometry('tl-box', () => new THREE.BoxGeometry(0.62, 1.56, 0.42));
  const sideBoxGeo = ResourceCache.getGeometry('tl-sidebox', () => new THREE.BoxGeometry(0.48, 1.28, 0.36));
  const lensGeo = ResourceCache.getGeometry('tl-lens', () => new THREE.CircleGeometry(0.175, 14));
  const sideLensGeo = ResourceCache.getGeometry('tl-sidelens', () => new THREE.CircleGeometry(0.135, 12));

  const base = new THREE.Mesh(baseGeo, concreteMat);
  base.position.y = 0.21;
  group.add(base);

  const pole = new THREE.Mesh(poleGeo, poleMat);
  pole.position.y = 2.7 + SIDEWALK_Y;
  group.add(pole);

  const arm = new THREE.Mesh(armGeo, poleMat);
  arm.position.set(-1.85, 5.15 + SIDEWALK_Y, 0);
  group.add(arm);

  const box = new THREE.Mesh(boxGeo, housingMat);
  box.position.set(-3.1, 4.75 + SIDEWALK_Y, 0);
  group.add(box);

  const sideBox = new THREE.Mesh(sideBoxGeo, housingMat);
  sideBox.position.set(0, 3.6 + SIDEWALK_Y, 0.12);
  group.add(sideBox);

  const redMat = new THREE.MeshStandardMaterial({ color: 0x3b0808, emissive: 0xef4444, emissiveIntensity: 0.08, roughness: 0.22 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0x3a1c04, emissive: 0xfacc15, emissiveIntensity: 0.08, roughness: 0.22 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x052912, emissive: 0x22c55e, emissiveIntensity: 0.08, roughness: 0.22 });

  const addLens = (mat: THREE.MeshStandardMaterial, yOff: number) => {
    const m1 = new THREE.Mesh(lensGeo, mat);
    m1.position.set(-3.1, 4.75 + SIDEWALK_Y + yOff, 0.22);
    group.add(m1);

    const m2 = new THREE.Mesh(sideLensGeo, mat);
    m2.position.set(0, 3.6 + SIDEWALK_Y + yOff * 0.82, 0.31);
    group.add(m2);
  };

  addLens(redMat, 0.45);
  addLens(yellowMat, 0.0);
  addLens(greenMat, -0.45);

  let arrowMat: THREE.MeshStandardMaterial | undefined;
  if (def.hasGreenArrow) {
    const arrowBox = new THREE.Mesh(ResourceCache.getGeometry('tl-arrowbox', () => new THREE.BoxGeometry(0.55, 0.55, 0.38)), housingMat);
    arrowBox.position.set(-2.52, 4.3 + SIDEWALK_Y, 0);
    group.add(arrowBox);
    arrowMat = new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 2.6, roughness: 0.22 });
    const arrowLens = new THREE.Mesh(lensGeo, arrowMat);
    arrowLens.position.set(-2.52, 4.3 + SIDEWALK_Y, 0.21);
    group.add(arrowLens);
  }

  const cdCanvas = document.createElement('canvas');
  cdCanvas.width = 64;
  cdCanvas.height = 64;
  const cdCtx = cdCanvas.getContext('2d')!;
  const cdTex = new THREE.CanvasTexture(cdCanvas);
  cdTex.colorSpace = THREE.SRGBColorSpace;

  const cdHousing = new THREE.Mesh(ResourceCache.getGeometry('tl-cdbox', () => new THREE.BoxGeometry(0.75, 0.75, 0.28)), housingMat);
  cdHousing.position.set(-2.3, 4.95 + SIDEWALK_Y, 0);
  group.add(cdHousing);

  const cdFace = new THREE.Mesh(
    ResourceCache.getGeometry('tl-cdface', () => new THREE.PlaneGeometry(0.65, 0.65)),
    new THREE.MeshBasicMaterial({ map: cdTex })
  );
  cdFace.position.set(-2.3, 4.95 + SIDEWALK_Y, 0.15);
  group.add(cdFace);

  return {
    group,
    runtime: {
      def,
      phase: 'green',
      remainingSec: def.greenDur,
      redMat,
      yellowMat,
      greenMat,
      arrowMat,
      countdownCtx: cdCtx,
      countdownTex: cdTex,
      lastDisplayedSec: -1,
      lastDisplayedPhase: '',
    },
  };
}

export function updateTrafficLights(lights: TrafficLightRuntime[], elapsedSec: number): void {
  for (let i = 0; i < lights.length; i++) {
    const tl = lights[i];
    const total = tl.def.greenDur + tl.def.yellowDur + tl.def.redDur;
    const t = (((elapsedSec + tl.def.cycleOffset) % total) + total) % total;

    if (t < tl.def.greenDur) {
      tl.phase = 'green';
      tl.remainingSec = tl.def.greenDur - t;
    } else if (t < tl.def.greenDur + tl.def.yellowDur) {
      tl.phase = 'yellow';
      tl.remainingSec = tl.def.greenDur + tl.def.yellowDur - t;
    } else {
      tl.phase = 'red';
      tl.remainingSec = total - t;
    }

    tl.redMat.emissiveIntensity = tl.phase === 'red' ? 3.2 : 0.05;
    tl.yellowMat.emissiveIntensity = tl.phase === 'yellow' ? 3.2 : 0.05;
    tl.greenMat.emissiveIntensity = tl.phase === 'green' ? 3.2 : 0.05;
    if (tl.arrowMat) {
      tl.arrowMat.emissiveIntensity = tl.phase === 'green' ? 3.2 : 1.4;
    }

    const secInt = Math.max(1, Math.ceil(tl.remainingSec));
    if (secInt !== tl.lastDisplayedSec || tl.phase !== tl.lastDisplayedPhase) {
      tl.lastDisplayedSec = secInt;
      tl.lastDisplayedPhase = tl.phase;
      const ctx = tl.countdownCtx;
      ctx.fillStyle = '#090d14';
      ctx.fillRect(0, 0, 64, 64);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, 60, 60);
      ctx.fillStyle = tl.phase === 'red' ? '#ef4444' : tl.phase === 'yellow' ? '#facc15' : '#22c55e';
      ctx.font = '700 38px "Chakra Petch", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(secInt), 32, 34);
      tl.countdownTex.needsUpdate = true;
    }
  }
}

/**
 * Renders crisp Red Standing Man / Green Walking Man pedestrian traffic light icon texture.
 */
function getPedLightIconTexture(kind: 'red' | 'green'): THREE.CanvasTexture {
  return ResourceCache.getTexture(`ped-light-icon-${kind}`, () => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(64, 64, 56, 0, Math.PI * 2);
    ctx.stroke();

    const col = kind === 'red' ? '#ef4444' : '#22c55e';
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    ctx.lineCap = 'round';

    // Head
    ctx.beginPath();
    ctx.arc(64, 30, 10, 0, Math.PI * 2);
    ctx.fill();

    if (kind === 'red') {
      // Standing pedestrian figure
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(64, 44);
      ctx.lineTo(64, 78);
      ctx.stroke();
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(46, 52);
      ctx.lineTo(64, 48);
      ctx.lineTo(82, 52);
      ctx.moveTo(46, 52);
      ctx.lineTo(46, 74);
      ctx.moveTo(82, 52);
      ctx.lineTo(82, 74);
      ctx.moveTo(57, 78);
      ctx.lineTo(56, 106);
      ctx.moveTo(71, 78);
      ctx.lineTo(72, 106);
      ctx.stroke();
    } else {
      // Walking pedestrian figure
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(64, 44);
      ctx.lineTo(60, 74);
      ctx.stroke();
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(44, 62);
      ctx.lineTo(62, 50);
      ctx.lineTo(82, 60);
      ctx.moveTo(60, 74);
      ctx.lineTo(44, 104);
      ctx.moveTo(60, 74);
      ctx.lineTo(80, 102);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }) as THREE.CanvasTexture;
}

function createPedestrianLightPost(def: PedestrianLightDef): {
  group: THREE.Group;
  runtime: PedestrianLightRuntime;
} {
  const group = new THREE.Group();
  group.position.set(def.x, SIDEWALK_Y, def.z);
  group.rotation.y = def.rotY;

  const poleMat = ResourceCache.getMaterial('ped-tl-pole', () =>
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.65 })
  );
  const housingMat = ResourceCache.getMaterial('ped-tl-box', () =>
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.3 })
  );

  const pole = new THREE.Mesh(
    ResourceCache.getGeometry('ped-tl-pole-geo', () => new THREE.CylinderGeometry(0.065, 0.085, 3.0, 8)),
    poleMat
  );
  pole.position.y = 1.5;
  group.add(pole);

  const housing = new THREE.Mesh(
    ResourceCache.getGeometry('ped-tl-housing', () => new THREE.BoxGeometry(0.46, 0.94, 0.28)),
    housingMat
  );
  housing.position.set(0, 2.55, 0);
  group.add(housing);

  const redTex = getPedLightIconTexture('red');
  const greenTex = getPedLightIconTexture('green');
  const redMat = new THREE.MeshStandardMaterial({
    map: redTex,
    emissive: 0xef4444,
    emissiveMap: redTex,
    emissiveIntensity: 1.8,
    roughness: 0.22,
    side: THREE.DoubleSide,
  });
  const greenMat = new THREE.MeshStandardMaterial({
    map: greenTex,
    emissive: 0x22c55e,
    emissiveMap: greenTex,
    emissiveIntensity: 0.08,
    roughness: 0.22,
    side: THREE.DoubleSide,
  });

  const lensGeo = ResourceCache.getGeometry('ped-tl-lens', () => new THREE.PlaneGeometry(0.36, 0.36));
  for (const dir of [1, -1]) {
    const rFace = new THREE.Mesh(lensGeo, redMat);
    rFace.position.set(0, 2.75, dir * 0.148);
    if (dir < 0) rFace.rotation.y = Math.PI;
    group.add(rFace);

    const gFace = new THREE.Mesh(lensGeo, greenMat);
    gFace.position.set(0, 2.34, dir * 0.148);
    if (dir < 0) gFace.rotation.y = Math.PI;
    group.add(gFace);
  }

  // Countdown box on top of pedestrian signal
  const cdCanvas = document.createElement('canvas');
  cdCanvas.width = 64;
  cdCanvas.height = 64;
  const cdCtx = cdCanvas.getContext('2d')!;
  const cdTex = new THREE.CanvasTexture(cdCanvas);
  cdTex.colorSpace = THREE.SRGBColorSpace;

  const cdBox = new THREE.Mesh(
    ResourceCache.getGeometry('ped-tl-cdbox', () => new THREE.BoxGeometry(0.42, 0.42, 0.24)),
    housingMat
  );
  cdBox.position.set(0, 3.24, 0);
  group.add(cdBox);

  const cdPlaneGeo = ResourceCache.getGeometry('ped-tl-cdface', () => new THREE.PlaneGeometry(0.34, 0.34));
  const cdMat = new THREE.MeshBasicMaterial({ map: cdTex, side: THREE.DoubleSide });
  for (const dir of [1, -1]) {
    const face = new THREE.Mesh(cdPlaneGeo, cdMat);
    face.position.set(0, 3.24, dir * 0.128);
    if (dir < 0) face.rotation.y = Math.PI;
    group.add(face);
  }

  return {
    group,
    runtime: {
      def,
      phase: 'red',
      remainingSec: def.redDur,
      redMat,
      greenMat,
      countdownCtx: cdCtx,
      countdownTex: cdTex,
      lastDisplayedSec: -1,
      lastDisplayedPhase: '',
    },
  };
}

export function updatePedestrianLights(lights: PedestrianLightRuntime[], elapsedSec: number): void {
  for (let i = 0; i < lights.length; i++) {
    const pl = lights[i];
    const total = pl.def.redDur + pl.def.greenDur;
    const t = (((elapsedSec + pl.def.cycleOffset) % total) + total) % total;

    if (t < pl.def.redDur) {
      pl.phase = 'red';
      pl.remainingSec = pl.def.redDur - t;
    } else {
      pl.phase = 'green';
      pl.remainingSec = total - t;
    }

    pl.redMat.emissiveIntensity = pl.phase === 'red' ? 2.4 : 0.06;
    pl.greenMat.emissiveIntensity = pl.phase === 'green' ? 2.4 : 0.06;

    const secInt = Math.max(1, Math.ceil(pl.remainingSec));
    if (secInt !== pl.lastDisplayedSec || pl.phase !== pl.lastDisplayedPhase) {
      pl.lastDisplayedSec = secInt;
      pl.lastDisplayedPhase = pl.phase;
      const ctx = pl.countdownCtx;
      ctx.fillStyle = '#090d14';
      ctx.fillRect(0, 0, 64, 64);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, 60, 60);
      ctx.fillStyle = pl.phase === 'red' ? '#ef4444' : '#22c55e';
      ctx.font = '700 38px "Plus Jakarta Sans", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(secInt), 32, 34);
      pl.countdownTex.needsUpdate = true;
    }
  }
}

function createParkedHazardMesh(def: ParkedHazardDef): THREE.Group {
  const g = new THREE.Group();
  g.position.set(def.x, 0, def.z);
  g.rotation.y = def.rotY;

  const isBus = def.kind === 'bus';
  const w = isBus ? 2.35 : 1.86;
  const h = isBus ? 2.75 : 1.42;
  const l = isBus ? 7.8 : 4.4;

  const bodyMat = new THREE.MeshStandardMaterial({ color: def.colorHex, roughness: 0.34, metalness: 0.32 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.82 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.86, metalness: 0.04 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.8 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.72, l), bodyMat);
  body.position.y = 0.4 + h * 0.36;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  if (isBus) {
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h * 0.32, l * 0.86), glassMat);
    winBand.position.y = 0.4 + h * 0.56;
    g.add(winBand);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.14, l + 0.02), stripeMat);
    stripe.position.y = 0.4 + h * 0.32;
    g.add(stripe);
  } else {
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, h * 0.46, l * 0.54), glassMat);
    cabin.position.set(0, 0.4 + h * 0.68, 0.15);
    cabin.castShadow = true;
    g.add(cabin);
  }

  const wheelGeo = ResourceCache.getGeometry('parked-wheel', () => {
    const wg = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12);
    wg.rotateZ(Math.PI / 2);
    return wg;
  });
  const rimGeo = ResourceCache.getGeometry('parked-rim', () => {
    const rg = new THREE.CylinderGeometry(0.2, 0.2, 0.26, 10);
    rg.rotateZ(Math.PI / 2);
    return rg;
  });
  const wzs = isBus ? [-2.4, 2.4] : [-1.35, 1.35];
  for (const wx of [-w * 0.48, w * 0.48]) {
    for (const wz of wzs) {
      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.position.set(wx, 0.36, wz);
      g.add(tire);
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.set(wx, 0.36, wz);
      g.add(rim);
    }
  }
  return g;
}

function createTrafficOfficer(def: TrafficOfficerDef): TrafficOfficerRuntime {
  const group = new THREE.Group();
  group.position.set(def.x, 0, def.z);

  const podium = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.1, 0.3, 14),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
  );
  podium.position.y = 0.15;
  podium.receiveShadow = true;
  group.add(podium);

  const podiumStripe = new THREE.Mesh(
    new THREE.TorusGeometry(0.98, 0.06, 6, 20),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.5 })
  );
  podiumStripe.rotation.x = Math.PI / 2;
  podiumStripe.position.y = 0.28;
  group.add(podiumStripe);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.3;
  group.add(bodyPivot);

  const uniformMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.55 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0xa3e635, emissive: 0x65a30d, emissiveIntensity: 0.45, roughness: 0.4 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.6 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45 });

  for (const lx of [-0.14, 0.14]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.78, 0.22), uniformMat);
    leg.position.set(lx, 0.39, 0);
    bodyPivot.add(leg);
  }
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.68, 0.32), vestMat);
  torso.position.y = 1.1;
  torso.castShadow = true;
  bodyPivot.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 10), skinMat);
  head.position.y = 1.65;
  bodyPivot.add(head);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.14, 10), capMat);
  cap.position.y = 1.84;
  bodyPivot.add(cap);

  const armLPivot = new THREE.Group();
  armLPivot.position.set(-0.34, 1.38, 0);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.16), uniformMat);
  armL.position.y = -0.26;
  armLPivot.add(armL);
  bodyPivot.add(armLPivot);

  const armRPivot = new THREE.Group();
  armRPivot.position.set(0.34, 1.38, 0);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.16), uniformMat);
  armR.position.y = -0.26;
  armRPivot.add(armR);

  const baton = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.52, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.35 })
  );
  baton.position.set(0, -0.82, 0);
  armRPivot.add(baton);
  bodyPivot.add(armRPivot);

  return { def, group, bodyPivot, armLPivot, armRPivot, gesture: 'go_straight', remainingSec: 6 };
}

export function updateTrafficOfficers(officers: TrafficOfficerRuntime[], elapsedSec: number): void {
  const cycle = 15;
  for (let i = 0; i < officers.length; i++) {
    const off = officers[i];
    const t = (((elapsedSec + off.def.cycleOffset) % cycle) + cycle) % cycle;
    let targetBodyY = 0;
    let targetArmLZ = 0;
    let targetArmRZ = 0;

    if (t < 6.5) {
      off.gesture = 'go_straight';
      off.remainingSec = 6.5 - t;
      targetBodyY = Math.PI / 2;
      targetArmLZ = -Math.PI / 2;
      targetArmRZ = Math.PI / 2;
    } else if (t < 9.5) {
      off.gesture = 'stop_all';
      off.remainingSec = 9.5 - t;
      targetBodyY = 0;
      targetArmLZ = -0.15;
      targetArmRZ = Math.PI - 0.05;
    } else {
      off.gesture = 'stop_facing';
      off.remainingSec = cycle - t;
      targetBodyY = 0;
      targetArmLZ = -Math.PI / 2;
      targetArmRZ = Math.PI / 2;
    }

    off.bodyPivot.rotation.y += (targetBodyY - off.bodyPivot.rotation.y) * 0.12;
    off.armLPivot.rotation.z += (targetArmLZ - off.armLPivot.rotation.z) * 0.14;
    off.armRPivot.rotation.z += (targetArmRZ - off.armRPivot.rotation.z) * 0.14;
  }
}

function createRailwayCrossing(
  def: RailwayCrossingDef,
  colliders: BoxCollider[],
  circleColliders: CircleCollider[],
  dummy: THREE.Object3D
): { group: THREE.Group; runtime: RailwayCrossingRuntime } {
  const group = new THREE.Group();
  group.position.set(def.x, 0, def.z);
  group.rotation.y = def.rotY;

  const railMat = ResourceCache.getMaterial('rw-rail', () => new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.82, roughness: 0.3 }));
  const sleeperMat = ResourceCache.getMaterial('rw-sleeper', () => new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 }));
  const postMat = ResourceCache.getMaterial('rw-post', () => new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.4 }));
  const redStripeMat = ResourceCache.getMaterial('rw-red', () => new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }));

  for (const rz of [-0.75, 0.75]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(62, 0.1, 0.14), railMat);
    rail.position.set(0, 0.05, rz);
    group.add(rail);
  }

  // Instanced sleepers: 36 sleepers -> 1 draw call!
  const sleeperCount = 36;
  const sleeperInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.06, 2.4), sleeperMat, sleeperCount);
  for (let i = 0; i < sleeperCount; i++) {
    dummy.position.set(-28 + i * 1.6, 0.025, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sleeperInst.setMatrixAt(i, dummy.matrix);
  }
  sleeperInst.instanceMatrix.needsUpdate = true;
  group.add(sleeperInst);

  const makeGate = (sideX: number, zOff: number): THREE.Group => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.45, 0.45), postMat);
    base.position.set(sideX, 0.725, zOff);
    group.add(base);

    const armPivot = new THREE.Group();
    armPivot.position.set(sideX, 1.22, zOff);
    const dir = sideX > 0 ? -1 : 1;
    // Single clean striped bar instead of 6 separate meshes
    const armBar = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 0.1), redStripeMat);
    armBar.position.set(dir * 3.0, 0, 0);
    armPivot.add(armBar);
    group.add(armPivot);
    return armPivot;
  };

  const gateOffX = def.roadWidth / 2 + 0.85;
  const gateArmR = makeGate(gateOffX, 3.0);
  const gateArmL = makeGate(-gateOffX, -3.0);

  const cos = Math.cos(def.rotY);
  const sin = Math.sin(def.rotY);
  const toWorld = (lx: number, lz: number) => ({
    cx: def.x + lx * cos + lz * sin,
    cz: def.z - lx * sin + lz * cos,
  });
  const pR = toWorld(gateOffX, 3.0);
  const pL = toWorld(-gateOffX, -3.0);
  circleColliders.push(
    { cx: pR.cx, cz: pR.cz, radius: 0.36, tag: 'pole' },
    { cx: pL.cx, cz: pL.cz, radius: 0.36, tag: 'pole' }
  );

  const lampMatA = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0.1 });
  const lampMatB = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0.1 });
  const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.7, 8), postMat);
  lampPost.position.set(def.roadWidth / 2 + 1.1, 1.85, 3.6);
  group.add(lampPost);
  const lampA = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), lampMatA);
  lampA.position.set(def.roadWidth / 2 + 0.85, 3.15, 3.72);
  group.add(lampA);
  const lampB = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), lampMatB);
  lampB.position.set(def.roadWidth / 2 + 1.35, 3.15, 3.72);
  group.add(lampB);

  const trainGroup = new THREE.Group();
  const trainBodyMat = ResourceCache.getMaterial('rw-train-body', () => new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.35 }));
  const trainAccentMat = ResourceCache.getMaterial('rw-train-acc', () => new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32 }));
  const trainWinMat = ResourceCache.getMaterial('rw-train-win', () => new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 }));
  for (let c = 0; c < 3; c++) {
    const car = new THREE.Mesh(new THREE.BoxGeometry(10.5, 3.0, 2.5), c === 0 ? trainBodyMat : trainAccentMat);
    car.position.set(c * 11.4, 1.65, 0);
    trainGroup.add(car);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.55, 2.54), trainWinMat);
    stripe.position.set(c * 11.4, 2.1, 0);
    trainGroup.add(stripe);
  }
  trainGroup.position.set(-48, 0, 0);
  group.add(trainGroup);

  const barrierCollider: BoxCollider = {
    minX: def.x - def.roadWidth / 2,
    maxX: def.x + def.roadWidth / 2,
    minZ: def.z - 3.15,
    maxZ: def.z + 3.15,
    tag: 'barrier',
    active: false,
  };
  colliders.push(barrierCollider);

  return {
    group,
    runtime: { def, isClosed: false, gateArmL, gateArmR, lampMatA, lampMatB, trainGroup, barrierCollider },
  };
}

export function updateRailwayCrossings(crossings: RailwayCrossingRuntime[], elapsedSec: number): void {
  for (let i = 0; i < crossings.length; i++) {
    const rw = crossings[i];
    const total = rw.def.closedDur + rw.def.openDur;
    const t = (((elapsedSec + rw.def.cycleOffset) % total) + total) % total;
    const closed = t < rw.def.closedDur;
    rw.isClosed = closed;
    rw.barrierCollider.active = closed;

    const targetRotR = closed ? 0 : -1.35;
    const targetRotL = closed ? 0 : 1.35;
    rw.gateArmR.rotation.z += (targetRotR - rw.gateArmR.rotation.z) * 0.14;
    rw.gateArmL.rotation.z += (targetRotL - rw.gateArmL.rotation.z) * 0.14;

    if (closed) {
      const blink = Math.floor(elapsedSec * 4) % 2 === 0;
      rw.lampMatA.emissiveIntensity = blink ? 3.8 : 0.08;
      rw.lampMatB.emissiveIntensity = blink ? 0.08 : 3.8;
      rw.trainGroup.visible = true;
      rw.trainGroup.position.x = -55 + (t / rw.def.closedDur) * 110;
    } else {
      rw.lampMatA.emissiveIntensity = 0.05;
      rw.lampMatB.emissiveIntensity = 0.05;
      rw.trainGroup.visible = false;
    }
  }
}

function createQuizOrbMesh(def: QuizOrbDef): QuizOrbRuntime {
  const group = new THREE.Group();
  group.position.set(def.x, 0, def.z);

  const coreMat = ResourceCache.getMaterial('orb-core', () => new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 2.0,
    roughness: 0.18,
    metalness: 0.2,
  }));
  const ringMat = ResourceCache.getMaterial('orb-ring', () => new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.5,
    roughness: 0.25,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }));

  const core = new THREE.Mesh(ResourceCache.getGeometry('orb-octa', () => new THREE.OctahedronGeometry(0.72, 1)), coreMat);
  core.position.y = 1.6;
  group.add(core);

  const ring = new THREE.Mesh(ResourceCache.getGeometry('orb-ring-geo', () => new THREE.RingGeometry(1.15, 1.48, 20)), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  group.add(ring);

  return { def, group, core, ring, collected: false, respawnTimer: 0 };
}

function createCheckpointMesh(def: CheckpointDef): CheckpointRuntime {
  const group = new THREE.Group();
  group.position.set(def.x, 0, def.z);

  const ringMat = ResourceCache.getMaterial('cp-ring-mat', () => new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.4,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }));
  const ring = new THREE.Mesh(ResourceCache.getGeometry('cp-ring-geo', () => new THREE.RingGeometry(2.6, 3.25, 24)), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  group.add(ring);

  return { def, group, ring, passed: false };
}

interface MarkingRect {
  x: number;
  y: number;
  z: number;
  w: number;
  len: number;
  rotY: number;
}

interface SignPostInstance {
  type: SignType;
  x: number;
  y: number;
  z: number;
  rotY: number;
}

/**
 * Ultra-optimized InstancedMesh City Builder targeting < 80 draw calls per frame:
 * - Batches ALL road dashes, zebra stripes, stop lines, tactile mats, curbs, raised sidewalks,
 *   sign poles/bases/backings, streetlamps, benches, bus stops, buildings, and trees!
 * - Official Uzbekistan SVG signs rendered crisp on 3D boards via ResourceCache.
 * - Strictly disables castShadow on small props & road markings for locked 60 FPS!
 */
export function buildCityForLevel(
  level: LevelConfig,
  weather: WeatherMode,
  quality: GraphicsQuality = 'medium',
  cityProps?: CityPropAssets
): BuiltCity {
  const root = new THREE.Group();
  const tex = getSharedTextures();
  const colliders: BoxCollider[] = [];
  const circleColliders: CircleCollider[] = [];
  const trafficLights: TrafficLightRuntime[] = [];
  const pedestrianLights: PedestrianLightRuntime[] = [];
  const trafficOfficers: TrafficOfficerRuntime[] = [];
  const railwayCrossings: RailwayCrossingRuntime[] = [];
  const checkpoints: CheckpointRuntime[] = [];
  const quizOrbs: QuizOrbRuntime[] = [];
  const cullableProps: THREE.Object3D[] = [];
  const crosswalkStopLines = new Map<string, THREE.MeshStandardMaterial>();
  const dummy = new THREE.Object3D();

  const isNight = weather === 'night' || (level.isNight && weather === 'sunny');
  setSignNightReflection(isNight);
  const isRain = weather === 'rain' || Boolean(level.isRain);
  const isSnow = weather === 'snow' || Boolean(level.isSnow);
  const castEnvShadows = quality === 'high';

  const bw = level.bounds.maxX - level.bounds.minX;
  const bd = level.bounds.maxZ - level.bounds.minZ;
  const cx = (level.bounds.minX + level.bounds.maxX) / 2;
  const cz = (level.bounds.minZ + level.bounds.maxZ) / 2;

  // Natural green grass terrain (#3F7D3E) outside roads & raised concrete sidewalks
  const groundMat = new THREE.MeshStandardMaterial({
    map: tex.grass,
    color: isSnow ? 0xdbe6f2 : isNight ? 0x5c7060 : isRain ? 0x8aa88c : 0xffffff,
    roughness: isRain ? 0.72 : 0.92,
    metalness: 0.01,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(bw + 180, bd + 180), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, -0.02, cz);
  ground.receiveShadow = true;
  root.add(ground);

  const curbMat = new THREE.MeshStandardMaterial({ color: 0xd4a017, roughness: isRain ? 0.5 : 0.8, metalness: 0.04 });
  const curbStoneMat = new THREE.MeshStandardMaterial({ color: isSnow ? 0xd0dbe8 : 0x94a3b8, roughness: 0.85, metalness: 0.03 });
  const raisedSidewalkMat = new THREE.MeshStandardMaterial({
    map: tex.sidewalk,
    color: isSnow ? 0xdce6f0 : isNight ? 0x6b7785 : isRain ? 0x8d9aa8 : 0xffffff,
    roughness: 0.85,
    metalness: 0.02,
  });
  const whiteLineMat = new THREE.MeshStandardMaterial({
    color: 0xeef2f6,
    emissive: isNight ? 0x1e293b : 0x000000,
    emissiveIntensity: isNight ? 0.35 : 0,
    roughness: 0.6,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const yellowLineMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    emissive: 0xa16207,
    emissiveIntensity: isNight ? 0.3 : 0.05,
    roughness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const isPointNearRoad = (px: number, pz: number, margin: number): boolean => {
    for (const r of level.roads) {
      const dx = r.x2 - r.x1;
      const dz = r.z2 - r.z1;
      const lenSq = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((px - r.x1) * dx + (pz - r.z1) * dz) / lenSq));
      const nx = r.x1 + dx * t;
      const nz = r.z1 + dz * t;
      if (Math.hypot(px - nx, pz - nz) < r.width / 2 + margin) return true;
    }
    if (level.roundabout) {
      if (Math.hypot(px - level.roundabout.cx, pz - level.roundabout.cz) < level.roundabout.outerRadius + margin) {
        return true;
      }
    }
    return false;
  };

  const isPointOnOtherRoad = (px: number, pz: number, ignoreIdx: number): boolean => {
    for (let i = 0; i < level.roads.length; i++) {
      if (i === ignoreIdx) continue;
      const r = level.roads[i];
      const dx = r.x2 - r.x1;
      const dz = r.z2 - r.z1;
      const lenSq = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((px - r.x1) * dx + (pz - r.z1) * dz) / lenSq));
      const nx = r.x1 + dx * t;
      const nz = r.z1 + dz * t;
      if (Math.hypot(px - nx, pz - nz) < r.width / 2 + 0.65) return true;
    }
    if (level.roundabout) {
      if (Math.hypot(px - level.roundabout.cx, pz - level.roundabout.cz) < level.roundabout.outerRadius + 0.5) {
        return true;
      }
    }
    return false;
  };

  const whiteMarkings: MarkingRect[] = [];
  const yellowMarkings: MarkingRect[] = [];
  const tactilePads: Array<{ x: number; z: number; rotY: number }> = [];
  const signPosts: SignPostInstance[] = [];
  const yellowCurbTransforms: Array<{ x: number; z: number; rotY: number }> = [];
  const stoneCurbTransforms: Array<{ x: number; z: number; rotY: number }> = [];
  const sidewalkTransforms: Array<{ x: number; z: number; rotY: number }> = [];
  const curbStep = 4.0;

  // Roads + batched markings
  level.roads.forEach((seg, segIdx) => {
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const length = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const midX = (seg.x1 + seg.x2) / 2;
    const midZ = (seg.z1 + seg.z2) / 2;
    const ux = dx / (length || 1);
    const uz = dz / (length || 1);
    const perpX = -uz;
    const perpZ = ux;

    const roadTex = tex.asphalt.clone();
    roadTex.userData.sharedResource = false;
    roadTex.needsUpdate = true;
    roadTex.repeat.set(Math.max(1, seg.width / 5), Math.max(1, length / 6));

    // Realistic dark charcoal gray asphalt (#2F343D from procedural texture — never pitch black!)
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      color: isSnow ? 0xb8c4d0 : isNight ? 0x9aa4b2 : isRain ? 0xc2cad4 : 0xffffff,
      roughness: isRain ? 0.34 : isSnow ? 0.55 : 0.88,
      metalness: isRain ? 0.14 : 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const surface = new THREE.Mesh(new THREE.PlaneGeometry(seg.width, length), roadMat);
    surface.rotation.order = 'YXZ';
    surface.rotation.y = angle;
    surface.rotation.x = -Math.PI / 2;
    surface.position.set(midX, segIdx * 0.0006, midZ);
    surface.receiveShadow = true;
    root.add(surface);

    const lineStyle = seg.centerLine ?? 'dashed';
    const yMark = MARKING_Y + segIdx * 0.0006;
    if (lineStyle === 'solid') {
      whiteMarkings.push({ x: midX, y: yMark, z: midZ, w: 0.22, len: Math.max(2, length - 4), rotY: angle });
    } else if (lineStyle === 'double_solid') {
      for (const ox of [-0.18, 0.18]) {
        whiteMarkings.push({
          x: midX + perpX * ox,
          y: yMark,
          z: midZ + perpZ * ox,
          w: 0.16,
          len: Math.max(2, length - 4),
          rotY: angle,
        });
      }
    } else if (lineStyle === 'dashed') {
      const dashStep = 6.5;
      const dashCount = Math.floor(length / dashStep);
      for (let i = 0; i < dashCount; i++) {
        const d = (i + 0.5) * dashStep;
        whiteMarkings.push({
          x: seg.x1 + ux * d,
          y: yMark,
          z: seg.z1 + uz * d,
          w: 0.18,
          len: 3.0,
          rotY: angle,
        });
      }
    }

    if (seg.busLane) {
      const off = seg.width / 2 - 2.3;
      yellowMarkings.push({
        x: midX + perpX * off,
        y: yMark + 0.002,
        z: midZ + perpZ * off,
        w: 0.22,
        len: Math.max(2, length - 4),
        rotY: angle,
      });
    }

    const steps = Math.max(1, Math.floor(length / curbStep));
    for (const side of [-1, 1]) {
      for (let i = 0; i < steps; i++) {
        const d = (i + 0.5) * curbStep;
        const wx = seg.x1 + ux * d + perpX * side * (seg.width / 2 + 0.22);
        const wz = seg.z1 + uz * d + perpZ * side * (seg.width / 2 + 0.22);
        if (isPointOnOtherRoad(wx, wz, segIdx)) continue;

        let inOpening = false;
        if (level.parkingZones) {
          for (const pz of level.parkingZones) {
            if (pz.allowed && Math.abs(wx - pz.x) <= pz.halfW + 1.6 && Math.abs(wz - pz.z) <= pz.halfD + 1.0) {
              inOpening = true;
            }
          }
        }
        if (level.serviceStations) {
          for (const ss of level.serviceStations) {
            if (Math.abs(wx - ss.x) <= ss.halfW + 1.8 && Math.abs(wz - ss.z) <= ss.halfD + 1.5) {
              inOpening = true;
            }
          }
        }
        if (inOpening) continue;

        if (i % 2 === 0) yellowCurbTransforms.push({ x: wx, z: wz, rotY: angle });
        else stoneCurbTransforms.push({ x: wx, z: wz, rotY: angle });

        const swx = seg.x1 + ux * d + perpX * side * (seg.width / 2 + 2.25);
        const swz = seg.z1 + uz * d + perpZ * side * (seg.width / 2 + 2.25);
        if (!isPointOnOtherRoad(swx, swz, segIdx)) {
          sidewalkTransforms.push({ x: swx, z: swz, rotY: angle });
        }
      }
    }
  });

  // Curbs & Sidewalks (receiveShadow only — no castShadow overhead)
  const buildCurbInstances = (list: Array<{ x: number; z: number; rotY: number }>, mat: THREE.Material) => {
    if (list.length === 0) return;
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, SIDEWALK_Y, curbStep - 0.04), mat, list.length);
    inst.receiveShadow = true;
    list.forEach((item, idx) => {
      dummy.position.set(item.x, SIDEWALK_Y / 2, item.z);
      dummy.rotation.set(0, item.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    root.add(inst);
  };
  buildCurbInstances(yellowCurbTransforms, curbMat);
  buildCurbInstances(stoneCurbTransforms, curbStoneMat);

  if (sidewalkTransforms.length > 0) {
    const swInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.7, SIDEWALK_Y, curbStep), raisedSidewalkMat, sidewalkTransforms.length);
    swInst.receiveShadow = true;
    sidewalkTransforms.forEach((item, idx) => {
      dummy.position.set(item.x, SIDEWALK_Y / 2, item.z);
      dummy.rotation.set(0, item.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      swInst.setMatrixAt(idx, dummy.matrix);
    });
    swInst.instanceMatrix.needsUpdate = true;
    root.add(swInst);
  }

  // Roundabout
  if (level.roundabout) {
    const rb = level.roundabout;
    const rbMat = new THREE.MeshStandardMaterial({
      map: tex.asphalt,
      color: isSnow ? 0xb8c4d0 : isNight ? 0x9aa4b2 : isRain ? 0xc2cad4 : 0xffffff,
      roughness: isRain ? 0.34 : 0.88,
      metalness: isRain ? 0.14 : 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(rb.innerRadius, rb.outerRadius, 40), rbMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(rb.cx, 0.005, rb.cz);
    ring.receiveShadow = true;
    root.add(ring);

    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(rb.innerRadius, rb.innerRadius + 0.3, 0.45, 32),
      new THREE.MeshStandardMaterial({ color: isSnow ? 0xcfdbe8 : 0x2a6f4b, roughness: 0.85 })
    );
    island.position.set(rb.cx, 0.225, rb.cz);
    island.receiveShadow = true;
    root.add(island);
    circleColliders.push({ cx: rb.cx, cz: rb.cz, radius: rb.innerRadius + 0.25, tag: 'island' });

    const innerCurb = new THREE.Mesh(new THREE.TorusGeometry(rb.innerRadius + 0.12, 0.15, 6, 36), curbMat);
    innerCurb.rotation.x = Math.PI / 2;
    innerCurb.position.set(rb.cx, 0.1, rb.cz);
    root.add(innerCurb);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 3.2, 1.2, 12),
      new THREE.MeshStandardMaterial({ color: 0xd8dee6, roughness: 0.55 })
    );
    pedestal.position.set(rb.cx, 0.9, rb.cz);
    root.add(pedestal);

    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 1.4, 6.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.32, metalness: 0.35 })
    );
    spire.position.set(rb.cx, 4.7, rb.cz);
    root.add(spire);
  }

  // Zebra Crosswalks -> batched into global whiteMarkings, yellowMarkings, tactilePads, and signPosts!
  for (const cw of level.crosswalks) {
    const cos = Math.cos(cw.rotY);
    const sin = Math.sin(cw.rotY);
    const toWorld = (lx: number, lz: number) => ({
      x: cw.x + lx * cos + lz * sin,
      z: cw.z - lx * sin + lz * cos,
    });

    const stripeCount = 7;
    const span = cw.roadWidth - 0.9;
    for (let i = 0; i < stripeCount; i++) {
      const sx = -span / 2 + (i + 0.5) * (span / stripeCount);
      const wp = toWorld(sx, 0);
      whiteMarkings.push({ x: wp.x, y: MARKING_Y + 0.006, z: wp.z, w: 0.72, len: 3.6, rotY: cw.rotY });
    }

    for (const side of [-1, 1]) {
      const tp = toWorld(side * (cw.roadWidth / 2 + 0.95), 0);
      tactilePads.push({ x: tp.x, z: tp.z, rotY: cw.rotY });
    }

    // Crisp white STOP LINE strictly 3.5m before zebra stripes (zebra edge = ±1.8m -> stop line = ±5.3m)
    // Uses a dedicated per-crosswalk material so it can subtly glow amber/green when pedestrians cross!
    const stopLineMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.48,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    crosswalkStopLines.set(cw.id, stopLineMat);

    const stopLineGeo = ResourceCache.getGeometry(`cw-stopline-${Math.round(cw.roadWidth * 10)}`, () => {
      const g = new THREE.PlaneGeometry(cw.roadWidth / 2 - 0.28, 0.65);
      g.rotateX(-Math.PI / 2);
      return g;
    });

    const slBefore = toWorld(cw.roadWidth / 4, 5.3);
    const slBeforeMesh = new THREE.Mesh(stopLineGeo, stopLineMat);
    slBeforeMesh.position.set(slBefore.x, MARKING_Y + 0.009, slBefore.z);
    slBeforeMesh.rotation.y = cw.rotY;
    root.add(slBeforeMesh);

    const slOpp = toWorld(-cw.roadWidth / 4, -5.3);
    const slOppMesh = new THREE.Mesh(stopLineGeo, stopLineMat);
    slOppMesh.position.set(slOpp.x, MARKING_Y + 0.009, slOpp.z);
    slOppMesh.rotation.y = cw.rotY;
    root.add(slOppMesh);

    if (cw.isSchoolZone) {
      for (const lz of [2.25, -2.25]) {
        const bp = toWorld(0, lz);
        yellowMarkings.push({ x: bp.x, y: MARKING_Y + 0.004, z: bp.z, w: cw.roadWidth - 0.4, len: 0.45, rotY: cw.rotY });
      }
    }

    for (const side of [-1, 1]) {
      const sp = toWorld(side * (cw.roadWidth / 2 + 1.45), side > 0 ? 2.4 : -2.4);
      signPosts.push({ type: 'pedestrian', x: sp.x, y: SIDEWALK_Y, z: sp.z, rotY: cw.rotY + (side > 0 ? 0 : Math.PI) });
      circleColliders.push({ cx: sp.x, cz: sp.z, radius: 0.24, tag: 'sign' });
    }
  }

  // Railway Crossings
  if (level.railwayCrossings) {
    for (const rw of level.railwayCrossings) {
      const { group, runtime } = createRailwayCrossing(rw, colliders, circleColliders, dummy);
      root.add(group);
      railwayCrossings.push(runtime);
      const cos = Math.cos(rw.rotY);
      const sin = Math.sin(rw.rotY);
      const lx = rw.roadWidth / 4;
      const lz = 5.5;
      whiteMarkings.push({
        x: rw.x + lx * cos + lz * sin,
        y: MARKING_Y + 0.008,
        z: rw.z - lx * sin + lz * cos,
        w: rw.roadWidth / 2 - 0.4,
        len: 0.65,
        rotY: rw.rotY,
      });
    }
  }

  // 3D YPX Traffic Officers
  if (level.trafficOfficers) {
    for (const offDef of level.trafficOfficers) {
      const runtime = createTrafficOfficer(offDef);
      root.add(runtime.group);
      trafficOfficers.push(runtime);
      whiteMarkings.push({ x: 2.5, y: MARKING_Y + 0.008, z: offDef.stopLineZ, w: 4.8, len: 0.65, rotY: 0 });
      circleColliders.push({ cx: offDef.x, cz: offDef.z, radius: 1.05, tag: 'pole' });
    }
  }

  // Parking Zones
  if (level.parkingZones) {
    for (const pz of level.parkingZones) {
      const pMat = new THREE.MeshStandardMaterial({
        color: pz.allowed ? 0x0ea5e9 : 0xdc2626,
        emissive: pz.allowed ? 0x0284c7 : 0x991b1b,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.42,
        roughness: 0.55,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const bay = new THREE.Mesh(new THREE.PlaneGeometry(pz.halfW * 2, pz.halfD * 2), pMat);
      bay.rotation.x = -Math.PI / 2;
      bay.position.set(pz.x, MARKING_Y + 0.005, pz.z);
      root.add(bay);
    }
  }

  // AYOQSH Service Stations (6.3)
  if (level.serviceStations) {
    const canopyMat = ResourceCache.getMaterial('ss-canopy', () => new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.38, metalness: 0.25 }));
    const pillarMat = ResourceCache.getMaterial('ss-pillar', () => new THREE.MeshStandardMaterial({ color: 0xd8dee6, roughness: 0.5 }));
    const bayMat = ResourceCache.getMaterial('ss-bay', () => new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.4,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }));
    for (const ss of level.serviceStations) {
      const bay = new THREE.Mesh(new THREE.PlaneGeometry(ss.halfW * 2, ss.halfD * 2), bayMat);
      bay.rotation.x = -Math.PI / 2;
      bay.position.set(ss.x, MARKING_Y + 0.006, ss.z);
      root.add(bay);

      const canopy = new THREE.Mesh(new THREE.BoxGeometry(ss.halfW * 2.1, 0.55, ss.halfD * 1.9), canopyMat);
      canopy.position.set(ss.x + 1.5, 4.4, ss.z);
      root.add(canopy);

      for (const dz of [-ss.halfD * 0.65, ss.halfD * 0.65]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.4, 0.45), pillarMat);
        pillar.position.set(ss.x + ss.halfW + 0.4, 2.2, ss.z + dz);
        root.add(pillar);
        circleColliders.push({ cx: ss.x + ss.halfW + 0.4, cz: ss.z + dz, radius: 0.32, tag: 'pole' });
      }
    }
  }

  // Traffic Lights & Stop Lines
  for (const tl of level.trafficLights) {
    whiteMarkings.push({ x: tl.x, y: MARKING_Y + 0.008, z: tl.z, w: 4.8, len: 0.65, rotY: 0 });
    const { group, runtime } = createTrafficLightPost(tl);
    root.add(group);
    trafficLights.push(runtime);
    circleColliders.push({ cx: tl.poleX, cz: tl.poleZ, radius: 0.3, tag: 'pole' });
  }

  // Dedicated 3D Pedestrian Traffic Lights (Red Standing Man / Green Walking Man + Countdown)
  if (level.pedestrianLights) {
    for (const plDef of level.pedestrianLights) {
      const { group, runtime } = createPedestrianLightPost(plDef);
      root.add(group);
      pedestrianLights.push(runtime);
      circleColliders.push({ cx: plDef.x, cz: plDef.z, radius: 0.24, tag: 'pole' });
    }
  }

  // Sidewalk Safety Railings (InstancedMesh guardrails preventing jaywalking)
  if (level.railings && level.railings.length > 0) {
    const railMat = ResourceCache.getMaterial('safety-rail-mat', () =>
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.38, metalness: 0.68 })
    );
    const railAccentMat = ResourceCache.getMaterial('safety-rail-cap', () =>
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.2 })
    );
    const railSegs: Array<{ x: number; z: number; len: number; rotY: number }> = [];
    const postPts: Array<{ x: number; z: number }> = [];

    for (const r of level.railings) {
      const dx = r.x2 - r.x1;
      const dz = r.z2 - r.z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.5) continue;
      const rotY = Math.atan2(dx, dz);
      const midX = (r.x1 + r.x2) / 2;
      const midZ = (r.z1 + r.z2) / 2;
      railSegs.push({ x: midX, z: midZ, len, rotY });

      const count = Math.max(2, Math.round(len / 2.2) + 1);
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        postPts.push({ x: r.x1 + dx * t, z: r.z1 + dz * t });
      }

      // Solid collider matching the railing span
      const minX = Math.min(r.x1, r.x2) - 0.16;
      const maxX = Math.max(r.x1, r.x2) + 0.16;
      const minZ = Math.min(r.z1, r.z2) - 0.16;
      const maxZ = Math.max(r.z1, r.z2) + 0.16;
      colliders.push({ minX, maxX, minZ, maxZ, tag: 'barrier', active: true });
    }

    const barGeo = ResourceCache.getGeometry('rail-bar-unit', () => new THREE.BoxGeometry(0.08, 0.08, 1));
    const topBars = new THREE.InstancedMesh(barGeo, railMat, railSegs.length);
    const midBars = new THREE.InstancedMesh(barGeo, railMat, railSegs.length);
    railSegs.forEach((s, i) => {
      dummy.position.set(s.x, SIDEWALK_Y + 0.92, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(1, 1, s.len);
      dummy.updateMatrix();
      topBars.setMatrixAt(i, dummy.matrix);

      dummy.position.set(s.x, SIDEWALK_Y + 0.52, s.z);
      dummy.updateMatrix();
      midBars.setMatrixAt(i, dummy.matrix);
    });
    topBars.instanceMatrix.needsUpdate = true;
    midBars.instanceMatrix.needsUpdate = true;
    root.add(topBars, midBars);

    const postGeo = ResourceCache.getGeometry('rail-post-geo', () => new THREE.BoxGeometry(0.09, 0.96, 0.09));
    const capGeo = ResourceCache.getGeometry('rail-cap-geo', () => new THREE.BoxGeometry(0.11, 0.08, 0.11));
    const postInst = new THREE.InstancedMesh(postGeo, railMat, postPts.length);
    const capInst = new THREE.InstancedMesh(capGeo, railAccentMat, postPts.length);
    postPts.forEach((p, i) => {
      dummy.position.set(p.x, SIDEWALK_Y + 0.48, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(p.x, SIDEWALK_Y + 0.98, p.z);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);
    });
    postInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    root.add(postInst, capInst);
  }

  // Parked Hazard Buses & Cars (Level 5 School Zone blind-spot training)
  if (level.parkedHazards) {
    for (const ph of level.parkedHazards) {
      const phMesh = createParkedHazardMesh(ph);
      root.add(phMesh);
      cullableProps.push(phMesh);
      const alongZ = Math.abs(Math.cos(ph.rotY)) > 0.5;
      const hw = ph.kind === 'bus' ? (alongZ ? 1.2 : 3.95) : (alongZ ? 0.96 : 2.25);
      const hd = ph.kind === 'bus' ? (alongZ ? 3.95 : 1.2) : (alongZ ? 2.25 : 0.96);
      colliders.push({
        minX: ph.x - hw,
        maxX: ph.x + hw,
        minZ: ph.z - hd,
        maxZ: ph.z + hd,
        tag: 'barrier',
        active: true,
      });
    }
  }

  for (const st of level.stopZones) {
    whiteMarkings.push({ x: st.x, y: MARKING_Y + 0.008, z: st.z, w: 4.6, len: st.kind === 'stop' ? 0.62 : 0.38, rotY: 0 });
  }

  // Collect all Level Traffic Signs into batched InstancedMesh posts + official SVG boards!
  for (const s of level.signs) {
    signPosts.push({ type: s.type, x: s.x, y: SIDEWALK_Y, z: s.z, rotY: s.rotY });
    circleColliders.push({ cx: s.x, cz: s.z, radius: 0.22, tag: 'sign' });
  }

  // Build Batched White & Yellow Road Markings (ALL dashes, zebras, stop lines = just 2 draw calls!)
  const unitPlaneGeo = ResourceCache.getGeometry('unit-mark-plane', () => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const buildMarkingInst = (list: MarkingRect[], mat: THREE.Material) => {
    if (list.length === 0) return;
    const inst = new THREE.InstancedMesh(unitPlaneGeo, mat, list.length);
    list.forEach((m, i) => {
      dummy.position.set(m.x, m.y, m.z);
      dummy.rotation.set(0, m.rotY, 0);
      dummy.scale.set(m.w, 1, m.len);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    root.add(inst);
  };
  buildMarkingInst(whiteMarkings, whiteLineMat);
  buildMarkingInst(yellowMarkings, yellowLineMat);

  if (tactilePads.length > 0) {
    const tactInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.15, 0.03, 3.8), yellowLineMat, tactilePads.length);
    tactilePads.forEach((tp, i) => {
      dummy.position.set(tp.x, SIDEWALK_Y + 0.015, tp.z);
      dummy.rotation.set(0, tp.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tactInst.setMatrixAt(i, dummy.matrix);
    });
    tactInst.instanceMatrix.needsUpdate = true;
    root.add(tactInst);
  }

  // Build Batched Traffic Sign Poles, Concrete Bases & Metallic Backings (3 draw calls total!)
  if (signPosts.length > 0) {
    const poleMat = ResourceCache.getMaterial('sign-pole-mat', () => new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.36, metalness: 0.78 }));
    const baseMat = ResourceCache.getMaterial('sign-base-mat', () => new THREE.MeshStandardMaterial({ color: 0x7c828a, roughness: 0.92, metalness: 0.04 }));
    const backMat = ResourceCache.getMaterial('sign-back-mat', () => new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.48, metalness: 0.45 }));

    const poleGeo = ResourceCache.getGeometry('sign-pole-geo-v2', () => new THREE.CylinderGeometry(0.05, 0.06, 2.35, 8));
    const baseGeo = ResourceCache.getGeometry('sign-base-geo', () => new THREE.CylinderGeometry(0.16, 0.22, 0.34, 8));
    const backGeo = ResourceCache.getGeometry('sign-back-geo', () => {
      const g = new THREE.CylinderGeometry(0.46, 0.46, 0.03, 14);
      g.rotateX(Math.PI / 2);
      return g;
    });

    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, signPosts.length);
    const baseInst = new THREE.InstancedMesh(baseGeo, baseMat, signPosts.length);
    const backInst = new THREE.InstancedMesh(backGeo, backMat, signPosts.length);

    signPosts.forEach((sp, i) => {
      dummy.position.set(sp.x, sp.y + 1.175, sp.z);
      dummy.rotation.set(0, sp.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(sp.x, sp.y + 0.05, sp.z);
      dummy.updateMatrix();
      baseInst.setMatrixAt(i, dummy.matrix);

      // Dark metallic backplate sits cleanly behind the DoubleSide sign board at eye-level y + 2.2m
      dummy.position.set(sp.x + Math.sin(sp.rotY) * 0.045, sp.y + 2.2, sp.z + Math.cos(sp.rotY) * 0.045);
      dummy.updateMatrix();
      backInst.setMatrixAt(i, dummy.matrix);

      // Official Uzbekistan SVG face mesh (shares cached geometry & material per SignType)
      const board = createSignBoardOnly(sp.type, sp.x, sp.y, sp.z, sp.rotY);
      root.add(board);
      cullableProps.push(board);
    });

    poleInst.instanceMatrix.needsUpdate = true;
    baseInst.instanceMatrix.needsUpdate = true;
    backInst.instanceMatrix.needsUpdate = true;
    root.add(poleInst, baseInst, backInst);
  }

  // Sequential Checkpoints & Quiz Orbs
  if (level.checkpoints) {
    for (const cp of level.checkpoints) {
      const runtime = createCheckpointMesh(cp);
      root.add(runtime.group);
      checkpoints.push(runtime);
    }
  }
  for (const qo of level.quizOrbs) {
    const runtime = createQuizOrbMesh(qo);
    root.add(runtime.group);
    quizOrbs.push(runtime);
  }

  // Streetlamps, Benches & Bus Stops via InstancedMesh (zero castShadow overhead)
  const lampPositions: Array<{ x: number; z: number; perpX: number; perpZ: number; rotY: number }> = [];
  const benchPositions: Array<{ x: number; z: number; rotY: number }> = [];
  const busStopPositions: Array<{ x: number; z: number; rotY: number }> = [];

  for (const seg of level.roads) {
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const ux = dx / (len || 1);
    const uz = dz / (len || 1);
    const perpX = -uz;
    const perpZ = ux;
    const step = 38;
    let propCount = 0;

    for (let d = 18; d < len - 12; d += step) {
      propCount++;
      const lx = seg.x1 + ux * d + perpX * (seg.width / 2 + 2.0);
      const lz = seg.z1 + uz * d + perpZ * (seg.width / 2 + 2.0);
      if (!isPointNearRoad(lx, lz, 0.85)) {
        lampPositions.push({ x: lx, z: lz, perpX, perpZ, rotY: angle });
        circleColliders.push({ cx: lx, cz: lz, radius: 0.24, tag: 'lamp' });
      }

      const bx = seg.x1 + ux * (d + 8) - perpX * (seg.width / 2 + 2.65);
      const bz = seg.z1 + uz * (d + 8) - perpZ * (seg.width / 2 + 2.65);
      if (!isPointNearRoad(bx, bz, 1.45)) {
        benchPositions.push({ x: bx, z: bz, rotY: angle + Math.PI / 2 });
        colliders.push({ minX: bx - 0.85, maxX: bx + 0.85, minZ: bz - 0.85, maxZ: bz + 0.85, tag: 'bench', active: true });
      }

      if (propCount % 3 === 1 && len > 55) {
        const bsx = seg.x1 + ux * (d + 14) + perpX * (seg.width / 2 + 3.25);
        const bsz = seg.z1 + uz * (d + 14) + perpZ * (seg.width / 2 + 3.25);
        if (!isPointNearRoad(bsx, bsz, 2.05)) {
          busStopPositions.push({ x: bsx, z: bsz, rotY: angle });
          const alongZ = Math.abs(Math.cos(angle)) > 0.5;
          const hw = alongZ ? 0.82 : 2.2;
          const hd = alongZ ? 2.2 : 0.82;
          colliders.push({ minX: bsx - hw, maxX: bsx + hw, minZ: bsz - hd, maxZ: bsz + hd, tag: 'shelter', active: true });
        }
      }
    }
  }

  if (lampPositions.length > 0) {
    if (cityProps?.streetlamp) {
      const lampInst = new THREE.InstancedMesh(
        cityProps.streetlamp.geometry,
        cityProps.streetlamp.material,
        lampPositions.length
      );
      const lampGlowMat = new THREE.MeshStandardMaterial({
        color: 0xfff7ed,
        emissive: 0xfde68a,
        emissiveIntensity: isNight ? 3.2 : 0.7,
        roughness: 0.2,
      });
      const lampGlowInst = new THREE.InstancedMesh(
        ResourceCache.getGeometry('lamp-glow-head', () => new THREE.BoxGeometry(0.55, 0.12, 0.26)),
        lampGlowMat,
        lampPositions.length
      );
      lampPositions.forEach((lp, i) => {
        dummy.position.set(lp.x, SIDEWALK_Y, lp.z);
        dummy.rotation.set(0, lp.rotY + Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(lp.x - lp.perpX * 0.65, SIDEWALK_Y + 6.08, lp.z - lp.perpZ * 0.65);
        dummy.rotation.set(0, lp.rotY, 0);
        dummy.updateMatrix();
        lampGlowInst.setMatrixAt(i, dummy.matrix);
      });
      lampInst.instanceMatrix.needsUpdate = true;
      lampGlowInst.instanceMatrix.needsUpdate = true;
      root.add(lampInst, lampGlowInst);
    } else {
      const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x3b4452, roughness: 0.45, metalness: 0.62 });
      const lampBulbMat = new THREE.MeshStandardMaterial({ color: 0xfff7ed, emissive: 0xfde68a, emissiveIntensity: isNight ? 3.0 : 0.12 });
      const poleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.13, 6.2, 7), lampPoleMat, lampPositions.length);
      const armInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 0.1, 0.12), lampPoleMat, lampPositions.length);
      const bulbInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.14, 0.28), lampBulbMat, lampPositions.length);

      lampPositions.forEach((lp, i) => {
        dummy.position.set(lp.x, 3.1 + SIDEWALK_Y, lp.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poleInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(lp.x - lp.perpX * 0.35, 6.12 + SIDEWALK_Y, lp.z - lp.perpZ * 0.35);
        dummy.rotation.set(0, lp.rotY, 0);
        dummy.updateMatrix();
        armInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(lp.x - lp.perpX * 0.65, 6.02 + SIDEWALK_Y, lp.z - lp.perpZ * 0.65);
        dummy.rotation.set(0, lp.rotY, 0);
        dummy.updateMatrix();
        bulbInst.setMatrixAt(i, dummy.matrix);
      });
      poleInst.instanceMatrix.needsUpdate = true;
      armInst.instanceMatrix.needsUpdate = true;
      bulbInst.instanceMatrix.needsUpdate = true;
      root.add(poleInst, armInst, bulbInst);
    }
  }

  if (benchPositions.length > 0) {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.84, metalness: 0.04 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.58, metalness: 0.55 });
    const seatInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 0.1, 0.52), woodMat, benchPositions.length);
    const backInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 0.42, 0.08), woodMat, benchPositions.length);
    const legInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.45, 0.42, 0.44), frameMat, benchPositions.length);
    benchPositions.forEach((b, i) => {
      dummy.position.set(b.x, SIDEWALK_Y + 0.46, b.z);
      dummy.rotation.set(0, b.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      seatInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(b.x - Math.sin(b.rotY) * 0.22, SIDEWALK_Y + 0.72, b.z - Math.cos(b.rotY) * 0.22);
      dummy.updateMatrix();
      backInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(b.x, SIDEWALK_Y + 0.21, b.z);
      dummy.updateMatrix();
      legInst.setMatrixAt(i, dummy.matrix);
    });
    seatInst.instanceMatrix.needsUpdate = true;
    backInst.instanceMatrix.needsUpdate = true;
    legInst.instanceMatrix.needsUpdate = true;
    root.add(seatInst, backInst, legInst);
  }

  if (busStopPositions.length > 0) {
    const shelterFrameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.65 });
    const shelterRoofMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.38, metalness: 0.3 });
    // Lightweight MeshStandardMaterial (NO expensive MeshPhysicalMaterial!)
    const shelterGlassMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.14,
      metalness: 0.35,
      transparent: true,
      opacity: 0.52,
    });
    const roofInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.55, 0.14, 4.4), shelterRoofMat, busStopPositions.length);
    const backInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 2.35, 4.0), shelterGlassMat, busStopPositions.length);
    const postInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 2.5, 4.1), shelterFrameMat, busStopPositions.length);
    busStopPositions.forEach((bs, i) => {
      dummy.position.set(bs.x, SIDEWALK_Y + 2.55, bs.z);
      dummy.rotation.set(0, bs.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      roofInst.setMatrixAt(i, dummy.matrix);

      const ox = Math.cos(bs.rotY) * 0.58;
      const oz = -Math.sin(bs.rotY) * 0.58;
      dummy.position.set(bs.x + ox, SIDEWALK_Y + 1.25, bs.z + oz);
      dummy.updateMatrix();
      backInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(bs.x + ox * 1.06, SIDEWALK_Y + 1.25, bs.z + oz * 1.06);
      dummy.scale.set(1, 1, 0.06);
      dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
    });
    roofInst.instanceMatrix.needsUpdate = true;
    backInst.instanceMatrix.needsUpdate = true;
    postInst.instanceMatrix.needsUpdate = true;
    root.add(roofInst, backInst, postInst);
  }

  // Sidewalk Trash Bins & Colorful Flowerbeds via InstancedMesh (grounded on y = 0.15)
  const trashBinPositions: Array<{ x: number; z: number }> = [];
  const flowerbedPositions: Array<{ x: number; z: number; rotY: number }> = [];
  for (let i = 0; i < benchPositions.length; i++) {
    const b = benchPositions[i];
    const tx = b.x + Math.cos(b.rotY) * 1.35;
    const tz = b.z - Math.sin(b.rotY) * 1.35;
    if (!isPointNearRoad(tx, tz, 1.35)) {
      trashBinPositions.push({ x: tx, z: tz });
      circleColliders.push({ cx: tx, cz: tz, radius: 0.25, tag: 'pole' });
    }
    if (i % 2 === 0) {
      const fx = b.x - Math.cos(b.rotY) * 1.9;
      const fz = b.z + Math.sin(b.rotY) * 1.9;
      if (!isPointNearRoad(fx, fz, 1.4)) {
        flowerbedPositions.push({ x: fx, z: fz, rotY: b.rotY });
      }
    }
  }

  if (trashBinPositions.length > 0) {
    const binMat = ResourceCache.getMaterial('trash-bin-mat', () =>
      new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.45, metalness: 0.55 })
    );
    const binRimMat = ResourceCache.getMaterial('trash-rim-mat', () =>
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.32, metalness: 0.75 })
    );
    const binInst = new THREE.InstancedMesh(
      ResourceCache.getGeometry('trash-bin-geo', () => new THREE.CylinderGeometry(0.22, 0.18, 0.72, 10)),
      binMat,
      trashBinPositions.length
    );
    const rimInst = new THREE.InstancedMesh(
      ResourceCache.getGeometry('trash-rim-geo', () => new THREE.TorusGeometry(0.22, 0.03, 6, 12)),
      binRimMat,
      trashBinPositions.length
    );
    trashBinPositions.forEach((tb, i) => {
      dummy.position.set(tb.x, SIDEWALK_Y + 0.36, tb.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      binInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tb.x, SIDEWALK_Y + 0.72, tb.z);
      dummy.rotation.set(Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      rimInst.setMatrixAt(i, dummy.matrix);
    });
    binInst.instanceMatrix.needsUpdate = true;
    rimInst.instanceMatrix.needsUpdate = true;
    root.add(binInst, rimInst);
  }

  if (flowerbedPositions.length > 0) {
    const planterMat = ResourceCache.getMaterial('planter-stone', () =>
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.78 })
    );
    const foliageMat = ResourceCache.getMaterial('planter-leaf', () =>
      new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.85 })
    );
    const bloomMat = ResourceCache.getMaterial('planter-bloom', () =>
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 })
    );
    const planterInst = new THREE.InstancedMesh(
      ResourceCache.getGeometry('planter-box', () => new THREE.BoxGeometry(1.4, 0.34, 0.72)),
      planterMat,
      flowerbedPositions.length
    );
    const leafInst = new THREE.InstancedMesh(
      ResourceCache.getGeometry('planter-bush', () => new THREE.BoxGeometry(1.22, 0.24, 0.56)),
      foliageMat,
      flowerbedPositions.length
    );
    const bloomInst = new THREE.InstancedMesh(
      ResourceCache.getGeometry('planter-flowers', () => new THREE.BoxGeometry(1.05, 0.14, 0.4)),
      bloomMat,
      flowerbedPositions.length
    );
    const bloomPalette = [0xef4444, 0xfacc15, 0x38bdf8, 0xf97316, 0xec4899];
    const tmpBloomCol = new THREE.Color();
    flowerbedPositions.forEach((fb, i) => {
      dummy.position.set(fb.x, SIDEWALK_Y + 0.17, fb.z);
      dummy.rotation.set(0, fb.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      planterInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(fb.x, SIDEWALK_Y + 0.42, fb.z);
      dummy.updateMatrix();
      leafInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(fb.x, SIDEWALK_Y + 0.54, fb.z);
      dummy.updateMatrix();
      bloomInst.setMatrixAt(i, dummy.matrix);
      tmpBloomCol.setHex(bloomPalette[i % bloomPalette.length]);
      bloomInst.setColorAt(i, tmpBloomCol);
    });
    planterInst.instanceMatrix.needsUpdate = true;
    leafInst.instanceMatrix.needsUpdate = true;
    bloomInst.instanceMatrix.needsUpdate = true;
    if (bloomInst.instanceColor) bloomInst.instanceColor.needsUpdate = true;
    root.add(planterInst, leafInst, bloomInst);
  }

  // Limit night point lights to max 4 for smooth 60 FPS on integrated GPUs
  if (isNight && quality !== 'low') {
    const maxLights = quality === 'high' ? 5 : 3;
    const stride = Math.max(1, Math.floor(lampPositions.length / maxLights));
    for (let i = 0; i < lampPositions.length; i += stride) {
      const lp = lampPositions[i];
      const pl = new THREE.PointLight(0xffd79a, 24, 34, 1.5);
      pl.position.set(lp.x, 5.8 + SIDEWALK_Y, lp.z);
      root.add(pl);
    }
  }

  // Buildings & Layered 3D Trees via InstancedMesh
  const buildingTransforms: Array<{ x: number; z: number; w: number; h: number; d: number; color: number }> = [];
  const treeTransforms: Array<{ x: number; z: number; scale: number; rotY: number }> = [];
  const buildingTints = [0xd9ccb8, 0xcad6e2, 0xdfd0bc, 0xc4d0dc, 0xcbdad2];
  let seed = (level.id + 1) * 9301 + 49297;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const gridStep = 23;
  for (let gx = level.bounds.minX - 10; gx <= level.bounds.maxX + 10; gx += gridStep) {
    for (let gz = level.bounds.minZ - 10; gz <= level.bounds.maxZ + 10; gz += gridStep) {
      const px = gx + (rand() - 0.5) * 4;
      const pz = gz + (rand() - 0.5) * 4;

      if (isPointNearRoad(px, pz, 10.8)) continue;
      if (Math.hypot(px - level.spawn.x, pz - level.spawn.z) < 15) continue;
      if (!level.isFreeRoam && Math.hypot(px - level.finish.x, pz - level.finish.z) < 15) continue;

      if (rand() < 0.65) {
        const w = 10 + rand() * 5.5;
        const d = 10 + rand() * 5.5;
        const h = 11 + Math.floor(rand() * 4) * 5;
        const tint = isNight ? 0x738294 : buildingTints[Math.floor(rand() * buildingTints.length)];
        buildingTransforms.push({ x: px, z: pz, w, h, d, color: tint });
        colliders.push({
          minX: px - w / 2 - 0.08,
          maxX: px + w / 2 + 0.08,
          minZ: pz - d / 2 - 0.08,
          maxZ: pz + d / 2 + 0.08,
          tag: 'building',
          active: true,
        });
      } else {
        const sc = 0.88 + rand() * 0.34;
        treeTransforms.push({ x: px, z: pz, scale: sc, rotY: rand() * Math.PI * 2 });
        circleColliders.push({ cx: px, cz: pz, radius: 0.42 * sc, tag: 'tree' });
      }
    }
  }

  if (buildingTransforms.length > 0) {
    if (cityProps && cityProps.buildings.length > 0) {
      // Real CC0 Kenney Commercial GLB buildings via InstancedMesh with subtle warm architectural tints
      const buckets: Array<typeof buildingTransforms> = cityProps.buildings.map(() => []);
      buildingTransforms.forEach((b, idx) => {
        buckets[idx % buckets.length].push(b);
      });
      const subtleArchTints = [0xffffff, 0xf7eee3, 0xedf2f7, 0xf3e2d8, 0xe8eff5];
      const tmpTint = new THREE.Color();
      buckets.forEach((bucket, bIdx) => {
        if (bucket.length === 0) return;
        const tpl = cityProps.buildings[bIdx];
        const inst = new THREE.InstancedMesh(tpl.geometry, tpl.material, bucket.length);
        inst.castShadow = castEnvShadows;
        inst.receiveShadow = true;
        bucket.forEach((b, i) => {
          const sx = b.w / 10.5;
          const sz = b.d / 10.5;
          const sy = Math.max(0.75, b.h / 14.0);
          dummy.position.set(b.x, 0, b.z);
          dummy.rotation.set(0, ((i + bIdx) % 4) * (Math.PI / 2), 0);
          dummy.scale.set(sx, sy, sz);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
          tmpTint.setHex(isNight ? 0x8ea0b5 : subtleArchTints[(i + bIdx) % subtleArchTints.length]);
          inst.setColorAt(i, tmpTint);
        });
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        root.add(inst);
      });
    } else {
      const bMat = new THREE.MeshStandardMaterial({
        map: tex.facade,
        emissive: isNight ? 0xfef08a : 0x000000,
        emissiveIntensity: isNight ? 0.16 : 0,
        roughness: 0.74,
        metalness: 0.05,
      });
      const shopfrontMat = new THREE.MeshStandardMaterial({
        color: isNight ? 0x1e293b : 0x2a3441,
        emissive: isNight ? 0xf59e0b : 0x000000,
        emissiveIntensity: isNight ? 0.25 : 0,
        roughness: 0.35,
        metalness: 0.32,
      });
      const roofMat = new THREE.MeshStandardMaterial({ color: isSnow ? 0xd0dbe8 : 0x525d6b, roughness: 0.84 });

      const unitBox = ResourceCache.getGeometry('unit-box', () => new THREE.BoxGeometry(1, 1, 1));
      const bodyInst = new THREE.InstancedMesh(unitBox, bMat, buildingTransforms.length);
      bodyInst.castShadow = castEnvShadows;
      bodyInst.receiveShadow = true;
      const shopInst = new THREE.InstancedMesh(unitBox, shopfrontMat, buildingTransforms.length);
      const roofInst = new THREE.InstancedMesh(unitBox, roofMat, buildingTransforms.length);

      const tmpColor = new THREE.Color();
      buildingTransforms.forEach((b, i) => {
        dummy.position.set(b.x, b.h / 2 - 0.02, b.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(b.w, b.h + 0.04, b.d);
        dummy.updateMatrix();
        bodyInst.setMatrixAt(i, dummy.matrix);
        tmpColor.setHex(b.color);
        bodyInst.setColorAt(i, tmpColor);

        dummy.position.set(b.x, 1.55, b.z);
        dummy.scale.set(b.w + 0.16, 3.14, b.d + 0.16);
        dummy.updateMatrix();
        shopInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(b.x, b.h + 0.24, b.z);
        dummy.scale.set(b.w + 0.45, 0.48, b.d + 0.45);
        dummy.updateMatrix();
        roofInst.setMatrixAt(i, dummy.matrix);
      });
      bodyInst.instanceMatrix.needsUpdate = true;
      if (bodyInst.instanceColor) bodyInst.instanceColor.needsUpdate = true;
      shopInst.instanceMatrix.needsUpdate = true;
      roofInst.instanceMatrix.needsUpdate = true;
      root.add(bodyInst, shopInst, roofInst);
    }
  }

  if (treeTransforms.length > 0) {
    if (cityProps?.treeLarge) {
      const largeList: typeof treeTransforms = [];
      const smallList: typeof treeTransforms = [];
      treeTransforms.forEach((t, i) => {
        if (i % 3 === 0 && cityProps.treeSmall) smallList.push(t);
        else largeList.push(t);
      });
      if (largeList.length > 0) {
        const instL = new THREE.InstancedMesh(cityProps.treeLarge.geometry, cityProps.treeLarge.material, largeList.length);
        instL.castShadow = castEnvShadows;
        instL.receiveShadow = true;
        largeList.forEach((t, i) => {
          dummy.position.set(t.x, 0, t.z);
          dummy.rotation.set(0, t.rotY, 0);
          dummy.scale.setScalar(t.scale);
          dummy.updateMatrix();
          instL.setMatrixAt(i, dummy.matrix);
        });
        instL.instanceMatrix.needsUpdate = true;
        root.add(instL);
      }
      if (smallList.length > 0 && cityProps.treeSmall) {
        const instS = new THREE.InstancedMesh(cityProps.treeSmall.geometry, cityProps.treeSmall.material, smallList.length);
        instS.castShadow = castEnvShadows;
        instS.receiveShadow = true;
        smallList.forEach((t, i) => {
          dummy.position.set(t.x, 0, t.z);
          dummy.rotation.set(0, t.rotY, 0);
          dummy.scale.setScalar(t.scale);
          dummy.updateMatrix();
          instS.setMatrixAt(i, dummy.matrix);
        });
        instS.instanceMatrix.needsUpdate = true;
        root.add(instS);
      }
    } else {
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.92 });
      const leafDarkMat = new THREE.MeshStandardMaterial({
        color: isSnow ? 0xc2d5e8 : isNight ? 0x163b2c : 0x246b44,
        roughness: 0.84,
      });
      const leafLightMat = new THREE.MeshStandardMaterial({
        color: isSnow ? 0xdbeafe : isNight ? 0x1e523d : 0x368a58,
        roughness: 0.8,
      });
      const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.34, 2.7, 7), trunkMat, treeTransforms.length);
      const crown1Inst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.68, 1), leafDarkMat, treeTransforms.length);
      crown1Inst.castShadow = castEnvShadows;
      const crown2Inst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.28, 1), leafLightMat, treeTransforms.length);

      treeTransforms.forEach((t, i) => {
        const s = t.scale;
        dummy.position.set(t.x, 1.3 * s - 0.04, t.z);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, 3.25 * s, t.z);
        dummy.scale.set(s * 1.05, s * 0.92, s * 1.05);
        dummy.updateMatrix();
        crown1Inst.setMatrixAt(i, dummy.matrix);

        const cx2 = Math.cos(t.rotY) * 0.55 * s;
        const cz2 = Math.sin(t.rotY) * 0.55 * s;
        dummy.position.set(t.x + cx2, 4.25 * s, t.z + cz2);
        dummy.scale.set(s, s * 0.95, s);
        dummy.updateMatrix();
        crown2Inst.setMatrixAt(i, dummy.matrix);
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      crown1Inst.instanceMatrix.needsUpdate = true;
      crown2Inst.instanceMatrix.needsUpdate = true;
      root.add(trunkInst, crown1Inst, crown2Inst);
    }
  }

  // Real CC0 GLB Road Barriers at No-Entry / closed street zones
  if (cityProps?.roadBarrier && level.noEntryZones.length > 0) {
    const barrierInst = new THREE.InstancedMesh(
      cityProps.roadBarrier.geometry,
      cityProps.roadBarrier.material,
      level.noEntryZones.length
    );
    level.noEntryZones.forEach((ne, i) => {
      dummy.position.set(ne.x, 0, ne.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1.35, 1.15, 1.35);
      dummy.updateMatrix();
      barrierInst.setMatrixAt(i, dummy.matrix);
    });
    barrierInst.instanceMatrix.needsUpdate = true;
    root.add(barrierInst);
  }

  // Finish Zone Beacon
  const finishGroup = new THREE.Group();
  finishGroup.position.set(level.finish.x, 0, level.finish.z);
  finishGroup.visible = !level.isFreeRoam;

  const finishRing = new THREE.Mesh(
    new THREE.RingGeometry(level.finish.radius - 0.7, level.finish.radius, 32),
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.5,
      roughness: 0.25,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  finishRing.rotation.x = -Math.PI / 2;
  finishRing.position.y = 0.04;
  finishGroup.add(finishRing);

  const finishBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(level.finish.radius * 0.85, level.finish.radius * 0.92, 9.5, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  finishBeam.position.y = 4.75;
  finishGroup.add(finishBeam);
  root.add(finishGroup);

  // Hybrid Mode Enter-Car Beacon Ring (glowing cyan ring around parked player car)
  let enterCarRing: THREE.Mesh | null = null;
  if (level.enterCarZone) {
    enterCarRing = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.2, 28),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.8,
        roughness: 0.25,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    enterCarRing.rotation.x = -Math.PI / 2;
    enterCarRing.position.set(level.enterCarZone.x, 0.05, level.enterCarZone.z);
    root.add(enterCarRing);
  }

  return {
    root,
    trafficLights,
    pedestrianLights,
    trafficOfficers,
    railwayCrossings,
    checkpoints,
    quizOrbs,
    crosswalkStopLines,
    enterCarRing,
    finishRing,
    finishBeam,
    cullableProps,
    colliders,
    circleColliders,
    dispose() {
      disposeObjectTree(root, false);
      for (const tl of trafficLights) {
        tl.countdownTex.dispose();
      }
      for (const pl of pedestrianLights) {
        pl.countdownTex.dispose();
      }
    },
  };
}
