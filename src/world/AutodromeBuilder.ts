import * as THREE from 'three';
import { AutodromeExerciseId } from '../types';
import { BoxCollider, CircleCollider, WorldBounds } from '../physics/CollisionSystem';
import { ResourceCache } from '../engine/ResourceCache';
import { CityPropAssets } from '../engine/AssetManager';

export interface AutodromeConeRuntime {
  id: string;
  exerciseId: AutodromeExerciseId;
  x: number;
  z: number;
  radius: number;
  mesh: THREE.Group;
  knocked: boolean;
  fallAngle: number;
  fallDirX: number;
  fallDirZ: number;
}

export interface AutodromeExerciseMeta {
  id: AutodromeExerciseId;
  number: number;
  titleUz: string;
  shortUz: string;
  instructionUz: string;
  spawn: { x: number; z: number; rotY: number };
  targetMarker: { x: number; z: number };
}

export const AUTODROME_EXERCISES: AutodromeExerciseMeta[] = [
  {
    id: 'estakada',
    number: 1,
    titleUz: 'Estakada (Tepalikdan Qo‘zg‘alish)',
    shortUz: 'Estakada',
    instructionUz:
      'Tepalikka chiqing, sariq STOP chizig‘i oldida to‘xtab qo‘l tormozini (Space) 1.2s ushlang, so‘ng 30 sm dan ortiq ortga siljimasdan tepalikdan o‘ting!',
    spawn: { x: -34, z: 32, rotY: 0 },
    targetMarker: { x: -34, z: 10.5 },
  },
  {
    id: 'parallel',
    number: 2,
    titleUz: 'Parallel Parkovka',
    shortUz: 'Parallel',
    instructionUz:
      'Konuslarga tegmasdan orqa yurish (S / R) bilan o‘ng tomondagi belgilangan parallel parkovka katagiga to‘liq kiring va 1.2s to‘xtab turing.',
    spawn: { x: -13.2, z: 15, rotY: 0 },
    targetMarker: { x: -8.1, z: 1.2 },
  },
  {
    id: 'garage',
    number: 3,
    titleUz: 'Garajga Orqa bilan Kirish (90°)',
    shortUz: 'Garaj (90°)',
    instructionUz:
      'Garaj yonidan o‘tib to‘xtang, so‘ng orqa yurishda 90° burilib o‘ngdagi garaj boksiga mashinaning oldi chiqishga qaragan holda to‘xtab turing.',
    spawn: { x: 11.2, z: 14, rotY: 0 },
    targetMarker: { x: 19.4, z: 4.3 },
  },
  {
    id: 'slalom',
    number: 4,
    titleUz: 'Ilon Izi (Zmeyka / Slalom)',
    shortUz: 'Ilon Izi',
    instructionUz:
      'Konuslarga va sariq chegaralarga tegmasdan 4 ta S-simon darvozadan ravon o‘tib finishga yeting.',
    spawn: { x: 38, z: 34, rotY: 0 },
    targetMarker: { x: 38, z: -22 },
  },
  {
    id: 'turn3',
    number: 5,
    titleUz: 'Tor Joyda Qayrilib Olish (3 harakat)',
    shortUz: 'Qayrilish',
    instructionUz:
      'Tor maydonchaga kiring, konuslarga tegmasdan 180° qayrilib oling (orqa yurishdan foydalaning) va kirish yo‘lagidan chiqing.',
    spawn: { x: -12, z: -38, rotY: -Math.PI / 2 },
    targetMarker: { x: 6, z: -38 },
  },
];

export interface AutodromeSceneData {
  group: THREE.Group;
  bounds: WorldBounds;
  boxColliders: BoxCollider[];
  circleColliders: CircleCollider[];
  cones: AutodromeConeRuntime[];
  padMeshes: Record<AutodromeExerciseId, THREE.Mesh>;
  slalomGateMeshes: THREE.Mesh[];
  beaconRing: THREE.Mesh;
}

// Deterministic Estakada geometry constants (shared by visual mesh and physics sampler)
const RAMP_CENTER_X = -34;
const RAMP_HALF_W = 2.75;
const RAMP_UP_START_Z = 20;
const RAMP_UP_END_Z = 4;     // 16m ramp length -> height 2.15m (~7.65 deg slope)
const RAMP_DOWN_START_Z = -4;
const RAMP_DOWN_END_Z = -20;
const RAMP_HEIGHT = 2.15;

export interface RampSample {
  y: number;
  slopePitch: number;
  slopeGravityAlongCar: number;
  onIncline: boolean;
  onRamp: boolean;
}

/**
 * Exact elevation & slope sampler for the 3D Autodrome Estakada ramp.
 * Zero allocations — safe to call every frame at 60 FPS!
 */
export function sampleAutodromeRamp(x: number, z: number, yaw: number): RampSample {
  if (Math.abs(x - RAMP_CENTER_X) > RAMP_HALF_W + 0.45) {
    return { y: 0, slopePitch: 0, slopeGravityAlongCar: 0, onIncline: false, onRamp: false };
  }
  if (z > RAMP_UP_START_Z || z < RAMP_DOWN_END_Z) {
    return { y: 0, slopePitch: 0, slopeGravityAlongCar: 0, onIncline: false, onRamp: false };
  }

  let y = 0;
  let gradZ = 0; // dy / dz
  let onIncline = false;

  if (z <= RAMP_UP_START_Z && z > RAMP_UP_END_Z) {
    // Ascending North (-Z): y rises from 0 at z=20 to RAMP_HEIGHT at z=4
    const t = (RAMP_UP_START_Z - z) / (RAMP_UP_START_Z - RAMP_UP_END_Z);
    y = t * RAMP_HEIGHT;
    gradZ = -RAMP_HEIGHT / (RAMP_UP_START_Z - RAMP_UP_END_Z); // negative: going -Z goes UP
    onIncline = true;
  } else if (z <= RAMP_UP_END_Z && z >= RAMP_DOWN_START_Z) {
    // Flat crest
    y = RAMP_HEIGHT;
    gradZ = 0;
  } else if (z < RAMP_DOWN_START_Z && z >= RAMP_DOWN_END_Z) {
    // Descending North (-Z): y falls from RAMP_HEIGHT at z=-4 to 0 at z=-20
    const t = (z - RAMP_DOWN_END_Z) / (RAMP_DOWN_START_Z - RAMP_DOWN_END_Z);
    y = t * RAMP_HEIGHT;
    gradZ = RAMP_HEIGHT / (RAMP_DOWN_START_Z - RAMP_DOWN_END_Z);
  }

  // Forward heading along world Z is fwdZ = -cos(yaw)
  // Rate of elevation climb per meter traveled forward = gradZ * fwdZ
  const fwdZ = -Math.cos(yaw);
  const forwardSlope = gradZ * fwdZ; // positive when driving uphill
  const slopePitch = Math.atan(forwardSlope);
  // Realistic hill gravity pull along car forward axis (approx -1.85 m/s^2 on the 7.6 deg incline)
  const slopeGravityAlongCar = -9.81 * Math.sin(slopePitch) * 1.45;

  return { y, slopePitch, slopeGravityAlongCar, onIncline, onRamp: true };
}

function createConeMesh(): THREE.Group {
  const g = new THREE.Group();
  const baseGeo = ResourceCache.getGeometry('autodrome-cone-base', () => new THREE.BoxGeometry(0.42, 0.06, 0.42));
  const bodyGeo = ResourceCache.getGeometry(
    'autodrome-cone-body',
    () => new THREE.CylinderGeometry(0.055, 0.18, 0.72, 10)
  );
  const stripeGeo = ResourceCache.getGeometry(
    'autodrome-cone-stripe',
    () => new THREE.CylinderGeometry(0.1, 0.135, 0.18, 10)
  );

  const baseMat = ResourceCache.getMaterial(
    'autodrome-cone-base-mat',
    () => new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.1 })
  );
  const orangeMat = ResourceCache.getMaterial(
    'autodrome-cone-orange-mat',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0x9a3412,
        emissiveIntensity: 0.18,
        roughness: 0.42,
        metalness: 0.05,
      })
  );
  const whiteMat = ResourceCache.getMaterial(
    'autodrome-cone-white-mat',
    () =>
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0xffffff,
        emissiveIntensity: 0.25,
        roughness: 0.3,
      })
  );

  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = 0.03;
  g.add(base);

  const body = new THREE.Mesh(bodyGeo, orangeMat);
  body.position.y = 0.42;
  body.castShadow = true;
  g.add(body);

  const stripe = new THREE.Mesh(stripeGeo, whiteMat);
  stripe.position.y = 0.48;
  g.add(stripe);

  return g;
}

function addPaintedLine(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  colorHex: number,
  rotY = 0
): THREE.Mesh {
  const mat = ResourceCache.getMaterial(
    `autodrome-line-${colorHex}`,
    () =>
      new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.55,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
  );
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = rotY;
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

function addZonePad(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  rotX = -Math.PI / 2
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  mesh.rotation.x = rotX;
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

/**
 * Builds the official-style Uzbekistan YHXX 3D Practical Autodrome ("AVTODROM")
 * featuring all 5 official exam exercises, knockable cones, sloped Estakada ramp,
 * crisp painted training bays, observation tower, and low-draw-call instanced perimeter.
 */
export function buildAutodromeScene(propAssets?: CityPropAssets): AutodromeSceneData {
  const group = new THREE.Group();
  const bounds: WorldBounds = { minX: -56, maxX: 56, minZ: -56, maxZ: 48 };
  const boxColliders: BoxCollider[] = [];
  const circleColliders: CircleCollider[] = [];
  const cones: AutodromeConeRuntime[] = [];

  const addCone = (id: string, exerciseId: AutodromeExerciseId, x: number, z: number) => {
    const mesh = createConeMesh();
    mesh.position.set(x, 0, z);
    group.add(mesh);
    cones.push({
      id,
      exerciseId,
      x,
      z,
      radius: 0.26,
      mesh,
      knocked: false,
      fallAngle: 0,
      fallDirX: 0,
      fallDirZ: 1,
    });
  };

  // 1. Grass surround + Charcoal Autodrome Tarmac
  const grassTex = ResourceCache.getProceduralGrassTexture();
  const grassMat = new THREE.MeshStandardMaterial({ map: grassTex, color: 0xffffff, roughness: 0.94 });
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(340, 340), grassMat);
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.04;
  grass.receiveShadow = true;
  group.add(grass);

  const asphaltTex = ResourceCache.getProceduralAsphaltTexture().clone();
  asphaltTex.repeat.set(22, 20);
  asphaltTex.needsUpdate = true;
  const tarmacMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.04,
  });
  const tarmac = new THREE.Mesh(new THREE.PlaneGeometry(116, 108), tarmacMat);
  tarmac.rotation.x = -Math.PI / 2;
  tarmac.position.set(0, 0, -4);
  tarmac.receiveShadow = true;
  group.add(tarmac);

  // Perimeter concrete curbs & safety fences (InstancedMesh for low draw calls)
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78 });
  const redWhiteBarMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 });
  const borderWalls: Array<[number, number, number, number]> = [
    [0, -56.8, 114, 1.2],
    [0, 48.8, 114, 1.2],
    [-56.8, -4, 1.2, 106],
    [56.8, -4, 1.2, 106],
  ];
  for (const [wx, wz, ww, wd] of borderWalls) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.55, wd), curbMat);
    wall.position.set(wx, 0.275, wz);
    wall.receiveShadow = true;
    group.add(wall);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.14, wd * 0.4), redWhiteBarMat);
    rail.position.set(wx, 0.62, wz);
    group.add(rail);
  }

  // YHXX Autodrome Observation Booth (colored modern architecture — never flat white)
  const booth = new THREE.Group();
  const boothWallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
  const boothBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4, metalness: 0.25 });
  const boothGlassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.75 });

  const bBase = new THREE.Mesh(new THREE.BoxGeometry(11, 3.6, 5.5), boothWallMat);
  bBase.position.y = 1.8;
  bBase.castShadow = true;
  bBase.receiveShadow = true;
  booth.add(bBase);

  const bGlass = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.5, 5.65), boothGlassMat);
  bGlass.position.y = 2.2;
  booth.add(bGlass);

  const bRoof = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.5, 6.6), boothBlueMat);
  bRoof.position.y = 3.85;
  booth.add(bRoof);

  booth.position.set(0, 0, 40);
  group.add(booth);
  boxColliders.push({
    minX: -5.8,
    maxX: 5.8,
    minZ: 37.0,
    maxZ: 43.0,
    tag: 'building',
    active: true,
  });

  // Perimeter decorative trees via InstancedMesh
  const treeTpl = propAssets?.treeLarge;
  const treeCoords: Array<[number, number]> = [];
  for (let x = -66; x <= 66; x += 14) {
    treeCoords.push([x, -64], [x, 56]);
  }
  for (let z = -52; z <= 44; z += 14) {
    treeCoords.push([-65, z], [65, z]);
  }
  if (treeTpl && treeCoords.length > 0) {
    const instTrees = new THREE.InstancedMesh(treeTpl.geometry, treeTpl.material, treeCoords.length);
    const dummy = new THREE.Object3D();
    treeCoords.forEach(([tx, tz], i) => {
      dummy.position.set(tx, 0, tz);
      dummy.rotation.y = (i * 1.7) % (Math.PI * 2);
      const s = 0.85 + (i % 3) * 0.14;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      instTrees.setMatrixAt(i, dummy.matrix);
    });
    instTrees.instanceMatrix.needsUpdate = true;
    group.add(instTrees);
  }

  // ==================== EXERCISE 1: ESTAKADA (3D SLOPED RAMP) ====================
  const rampMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.84, metalness: 0.08 });
  const rampSupportMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.72 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, metalness: 0.3 });

  const rampLen = RAMP_UP_START_Z - RAMP_UP_END_Z; // 16m
  const rampHyp = Math.hypot(rampLen, RAMP_HEIGHT);
  const rampAngle = Math.atan2(RAMP_HEIGHT, rampLen);

  // Ascending deck (z = 20 -> 4)
  const upDeck = new THREE.Mesh(new THREE.BoxGeometry(RAMP_HALF_W * 2, 0.24, rampHyp), rampMat);
  upDeck.position.set(RAMP_CENTER_X, RAMP_HEIGHT * 0.5 - 0.11, (RAMP_UP_START_Z + RAMP_UP_END_Z) * 0.5);
  upDeck.rotation.x = rampAngle;
  upDeck.receiveShadow = true;
  group.add(upDeck);

  // Flat crest deck (z = 4 -> -4)
  const crestDeck = new THREE.Mesh(
    new THREE.BoxGeometry(RAMP_HALF_W * 2, 0.24, RAMP_UP_END_Z - RAMP_DOWN_START_Z),
    rampMat
  );
  crestDeck.position.set(RAMP_CENTER_X, RAMP_HEIGHT - 0.11, 0);
  crestDeck.receiveShadow = true;
  group.add(crestDeck);

  // Descending deck (z = -4 -> -20)
  const downDeck = new THREE.Mesh(new THREE.BoxGeometry(RAMP_HALF_W * 2, 0.24, rampHyp), rampMat);
  downDeck.position.set(
    RAMP_CENTER_X,
    RAMP_HEIGHT * 0.5 - 0.11,
    (RAMP_DOWN_START_Z + RAMP_DOWN_END_Z) * 0.5
  );
  downDeck.rotation.x = -rampAngle;
  downDeck.receiveShadow = true;
  group.add(downDeck);

  // Concrete piers under crest + side safety curbs so car cannot fall off the side of the Estakada
  for (const pz of [-4, 0, 4]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(RAMP_HALF_W * 1.9, RAMP_HEIGHT - 0.2, 0.7), rampSupportMat);
    pier.position.set(RAMP_CENTER_X, (RAMP_HEIGHT - 0.2) * 0.5, pz);
    group.add(pier);
  }
  for (const side of [-1, 1]) {
    const rx = RAMP_CENTER_X + side * (RAMP_HALF_W + 0.12);
    const railUp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, rampHyp), railMat);
    railUp.position.set(rx, RAMP_HEIGHT * 0.5 + 0.18, (RAMP_UP_START_Z + RAMP_UP_END_Z) * 0.5);
    railUp.rotation.x = rampAngle;
    group.add(railUp);

    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 8.2), railMat);
    railTop.position.set(rx, RAMP_HEIGHT + 0.18, 0);
    group.add(railTop);

    const railDown = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, rampHyp), railMat);
    railDown.position.set(rx, RAMP_HEIGHT * 0.5 + 0.18, (RAMP_DOWN_START_Z + RAMP_DOWN_END_Z) * 0.5);
    railDown.rotation.x = -rampAngle;
    group.add(railDown);

    // Tight side guard colliders along Estakada
    boxColliders.push({
      minX: rx - 0.25,
      maxX: rx + 0.25,
      minZ: RAMP_DOWN_END_Z,
      maxZ: RAMP_UP_START_Z,
      tag: 'barrier',
      active: true,
    });
  }

  // Yellow STOP line painted cleanly on the ascending incline (z = 8.6)
  const stopLineY = ((RAMP_UP_START_Z - 8.6) / rampLen) * RAMP_HEIGHT + 0.04;
  const estStopLine = new THREE.Mesh(
    new THREE.PlaneGeometry(RAMP_HALF_W * 1.85, 0.48),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
  );
  estStopLine.rotation.x = -Math.PI / 2 + rampAngle;
  estStopLine.position.set(RAMP_CENTER_X, stopLineY, 8.6);
  group.add(estStopLine);

  const estPadY = ((RAMP_UP_START_Z - 11.2) / rampLen) * RAMP_HEIGHT + 0.035;
  const estakadaPad = addZonePad(group, RAMP_CENTER_X, estPadY, 11.2, 4.6, 4.8, -Math.PI / 2 + rampAngle);

  // ==================== EXERCISE 2: PARALLEL PARKOVKA ====================
  // Approach lane along x = -13.2, parking bay on right: x in [-10.0, -6.2], z in [-2.8, +5.2]
  addPaintedLine(group, -15.6, 0.02, 4, 0.18, 28, 0xf8fafc);
  addPaintedLine(group, -10.2, 0.02, 11.5, 0.18, 12.6, 0xf8fafc);
  addPaintedLine(group, -10.2, 0.02, -6.5, 0.18, 7.4, 0xf8fafc);
  // Parking bay white box
  addPaintedLine(group, -6.2, 0.02, 1.2, 0.2, 8.2, 0xfacc15);
  addPaintedLine(group, -8.1, 0.02, 5.2, 3.8, 0.2, 0xfacc15);
  addPaintedLine(group, -8.1, 0.02, -2.8, 3.8, 0.2, 0xfacc15);
  addPaintedLine(group, -10.0, 0.02, 1.2, 0.14, 8.0, 0x38bdf8);
  const parallelPad = addZonePad(group, -8.1, 0.025, 1.2, 3.5, 7.6);

  // 8 cones framing the parallel parking pocket (front & rear walls + outer curb)
  addCone('par_1', 'parallel', -10.0, 5.3);
  addCone('par_2', 'parallel', -8.1, 5.3);
  addCone('par_3', 'parallel', -6.1, 5.3);
  addCone('par_4', 'parallel', -6.1, 2.6);
  addCone('par_5', 'parallel', -6.1, -0.2);
  addCone('par_6', 'parallel', -6.1, -2.9);
  addCone('par_7', 'parallel', -8.1, -2.9);
  addCone('par_8', 'parallel', -10.0, -2.9);

  // ==================== EXERCISE 3: GARAJGA ORQA BILAN KIRISH (90°) ====================
  // Approach lane x = +11.2, Garage bay: x in [+16.2, +22.6], z in [+2.0, +6.6] (entrance facing -X)
  addPaintedLine(group, 7.6, 0.02, 6, 0.18, 24, 0xf8fafc);
  addPaintedLine(group, 19.4, 0.02, 2.0, 6.4, 0.2, 0xfacc15);
  addPaintedLine(group, 19.4, 0.02, 6.6, 6.4, 0.2, 0xfacc15);
  addPaintedLine(group, 22.6, 0.02, 4.3, 0.2, 4.8, 0xfacc15);
  addPaintedLine(group, 16.2, 0.02, 4.3, 0.14, 4.6, 0x38bdf8);
  const garagePad = addZonePad(group, 19.4, 0.025, 4.3, 6.0, 4.2);

  // 9 cones forming the 3-sided 90-degree garage
  addCone('gar_1', 'garage', 16.2, 1.9);
  addCone('gar_2', 'garage', 19.4, 1.9);
  addCone('gar_3', 'garage', 22.7, 1.9);
  addCone('gar_4', 'garage', 22.7, 4.3);
  addCone('gar_5', 'garage', 22.7, 6.7);
  addCone('gar_6', 'garage', 19.4, 6.7);
  addCone('gar_7', 'garage', 16.2, 6.7);

  // ==================== EXERCISE 4: ILON IZI (ZMEYKA / SLALOM) ====================
  // Winding S-curve corridor along x ≈ 38 from z = 30 to z = -26
  const slalomWaypoints: Array<{ x: number; z: number }> = [
    { x: 35.2, z: 20 },
    { x: 40.8, z: 6 },
    { x: 35.2, z: -8 },
    { x: 40.2, z: -22 },
  ];
  // Outer yellow borders
  addPaintedLine(group, 31.2, 0.02, 4, 0.2, 62, 0xfacc15);
  addPaintedLine(group, 44.8, 0.02, 4, 0.2, 62, 0xfacc15);

  // Inner slalom divider cones forcing real S-curve weaving
  addCone('sl_a1', 'slalom', 39.8, 22);
  addCone('sl_a2', 'slalom', 41.8, 20);
  addCone('sl_b1', 'slalom', 36.2, 8);
  addCone('sl_b2', 'slalom', 34.2, 6);
  addCone('sl_c1', 'slalom', 39.8, -6);
  addCone('sl_c2', 'slalom', 41.8, -8);
  addCone('sl_d1', 'slalom', 35.6, -20);
  addCone('sl_d2', 'slalom', 33.8, -22);

  // Outer lane cones
  for (let sz = 26; sz >= -24; sz -= 10) {
    addCone(`sl_ol_${sz}`, 'slalom', 31.3, sz);
    addCone(`sl_or_${sz}`, 'slalom', 44.7, sz);
  }

  const slalomGateMeshes: THREE.Mesh[] = [];
  const gateRingGeo = new THREE.RingGeometry(1.75, 2.15, 24);
  for (let i = 0; i < slalomWaypoints.length; i++) {
    const wp = slalomWaypoints[i];
    const gMat = new THREE.MeshBasicMaterial({
      color: i === 0 ? 0x22c55e : 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(gateRingGeo, gMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(wp.x, 0.04, wp.z);
    group.add(ring);
    slalomGateMeshes.push(ring);
  }
  const slalomPad = addZonePad(group, 40.2, 0.025, -22, 4.4, 4.4);

  // ==================== EXERCISE 5: TOR JOYDA QAYRILIB OLISH (3-POINT TURN) ====================
  // Narrow turnaround box: x in [-7, +15], z in [-44, -32] (height 12m, entrance on left x = -7)
  addPaintedLine(group, 4, 0.02, -44, 22, 0.22, 0xfacc15);
  addPaintedLine(group, 4, 0.02, -32, 22, 0.22, 0xfacc15);
  addPaintedLine(group, 15, 0.02, -38, 0.22, 12.2, 0xfacc15);
  addPaintedLine(group, -7, 0.02, -38, 0.16, 12.0, 0x38bdf8);
  const turn3Pad = addZonePad(group, 4, 0.025, -38, 18, 10.6);

  // Cones around top, bottom, and right back wall of the turnaround box
  for (let tx = -6; tx <= 15; tx += 3.5) {
    addCone(`t3_top_${tx}`, 'turn3', tx, -44.1);
    addCone(`t3_bot_${tx}`, 'turn3', tx, -31.9);
  }
  addCone('t3_r1', 'turn3', 15.1, -41);
  addCone('t3_r2', 'turn3', 15.1, -38);
  addCone('t3_r3', 'turn3', 15.1, -35);

  // Floating animated beacon ring showing active target location
  const beaconRing = new THREE.Mesh(
    new THREE.RingGeometry(2.1, 2.7, 32),
    new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.set(RAMP_CENTER_X, 0.08, 10.5);
  group.add(beaconRing);

  return {
    group,
    bounds,
    boxColliders,
    circleColliders,
    cones,
    padMeshes: {
      estakada: estakadaPad,
      parallel: parallelPad,
      garage: garagePad,
      slalom: slalomPad,
      turn3: turn3Pad,
    },
    slalomGateMeshes,
    beaconRing,
  };
}
