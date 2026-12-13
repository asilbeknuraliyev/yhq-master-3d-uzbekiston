import * as THREE from 'three';
import { CarArchetype, CarModelOption } from '../types';

interface CarProportions {
  length: number;
  width: number;
  lowerHeight: number;
  cabinHeight: number;
  hoodLen: number;
  trunkLen: number;
  groundClearance: number;
  wheelRadius: number;
  wheelWidth: number;
  wheelbase: number;
  hasSpoiler: boolean;
  spoilerHigh: boolean;
  isVan: boolean;
  isSuper: boolean;
}

function getProportions(archetype: CarArchetype, targetLen: number, targetW: number): CarProportions {
  switch (archetype) {
    case 'minivan':
      return {
        length: targetLen,
        width: targetW,
        lowerHeight: 0.72,
        cabinHeight: 0.88,
        hoodLen: 0.55,
        trunkLen: 0.25,
        groundClearance: 0.24,
        wheelRadius: 0.34,
        wheelWidth: 0.22,
        wheelbase: 2.55,
        hasSpoiler: false,
        spoilerHigh: false,
        isVan: true,
        isSuper: false,
      };
    case 'crossover':
      return {
        length: targetLen,
        width: targetW,
        lowerHeight: 0.68,
        cabinHeight: 0.66,
        hoodLen: 1.15,
        trunkLen: 0.48,
        groundClearance: 0.28,
        wheelRadius: 0.39,
        wheelWidth: 0.26,
        wheelbase: 2.74,
        hasSpoiler: true,
        spoilerHigh: false,
        isVan: false,
        isSuper: false,
      };
    case 'sport':
      return {
        length: targetLen,
        width: targetW,
        lowerHeight: 0.56,
        cabinHeight: 0.52,
        hoodLen: 1.32,
        trunkLen: 0.78,
        groundClearance: 0.17,
        wheelRadius: 0.35,
        wheelWidth: 0.27,
        wheelbase: 2.75,
        hasSpoiler: true,
        spoilerHigh: false,
        isVan: false,
        isSuper: false,
      };
    case 'supercar':
      return {
        length: targetLen,
        width: targetW,
        lowerHeight: 0.5,
        cabinHeight: 0.44,
        hoodLen: 1.38,
        trunkLen: 0.86,
        groundClearance: 0.13,
        wheelRadius: 0.35,
        wheelWidth: 0.3,
        wheelbase: 2.74,
        hasSpoiler: true,
        spoilerHigh: true,
        isVan: false,
        isSuper: true,
      };
    case 'hypercar':
      return {
        length: targetLen,
        width: targetW,
        lowerHeight: 0.48,
        cabinHeight: 0.45,
        hoodLen: 1.35,
        trunkLen: 0.82,
        groundClearance: 0.13,
        wheelRadius: 0.36,
        wheelWidth: 0.31,
        wheelbase: 2.86,
        hasSpoiler: true,
        spoilerHigh: true,
        isVan: false,
        isSuper: true,
      };
    case 'sedan':
    default:
      return {
        length: targetLen,
        width: targetW,
        lowerHeight: 0.58,
        cabinHeight: 0.56,
        hoodLen: 1.24,
        trunkLen: 0.84,
        groundClearance: 0.19,
        wheelRadius: 0.34,
        wheelWidth: 0.24,
        wheelbase: 2.7,
        hasSpoiler: false,
        spoilerHigh: false,
        isVan: false,
        isSuper: false,
      };
  }
}

function buildDetailedWheel(
  name: string,
  radius: number,
  width: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  brakeMat: THREE.Material,
  isLeft: boolean
): THREE.Group {
  const wheelGroup = new THREE.Group();
  wheelGroup.name = name;

  // Sculpted tire with rounded sidewall torus + tread cylinder
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMesh = new THREE.Mesh(tireGeo, tireMat);
  tireMesh.name = `${name}_Tire`;
  tireMesh.castShadow = true;
  tireMesh.receiveShadow = true;
  wheelGroup.add(tireMesh);

  // Sidewall bead rings for realistic tire profile
  const beadGeo = new THREE.TorusGeometry(radius * 0.78, width * 0.16, 10, 24);
  beadGeo.rotateY(Math.PI / 2);
  const outerSide = isLeft ? -1 : 1;
  const outerBead = new THREE.Mesh(beadGeo, tireMat);
  outerBead.position.x = outerSide * (width * 0.38);
  wheelGroup.add(outerBead);

  // Metallic alloy rim barrel + recessed dish
  const rimRadius = radius * 0.64;
  const rimBarrelGeo = new THREE.CylinderGeometry(rimRadius, rimRadius, width * 0.82, 20);
  rimBarrelGeo.rotateZ(Math.PI / 2);
  const rimBarrel = new THREE.Mesh(rimBarrelGeo, rimMat);
  rimBarrel.name = `${name}_RimBarrel`;
  wheelGroup.add(rimBarrel);

  // Outer alloy lip ring
  const lipGeo = new THREE.TorusGeometry(rimRadius * 0.96, 0.02, 8, 24);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, rimMat);
  lip.position.x = outerSide * (width * 0.46);
  lip.name = `${name}_RimLip`;
  wheelGroup.add(lip);

  // 5-twin-spoke alloy wheel pattern
  const spokeGeo = new THREE.BoxGeometry(0.032, rimRadius * 1.72, 0.042);
  for (let s = 0; s < 5; s++) {
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.position.x = outerSide * (width * 0.44);
    spoke.rotation.x = (s / 5) * Math.PI;
    spoke.name = `${name}_RimSpoke${s}`;
    wheelGroup.add(spoke);
  }

  // Center hub cap
  const hubGeo = new THREE.CylinderGeometry(rimRadius * 0.24, rimRadius * 0.24, width * 0.96, 14);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, rimMat);
  hub.name = `${name}_RimHub`;
  wheelGroup.add(hub);

  // Inner brake disc rotor
  const discGeo = new THREE.CylinderGeometry(rimRadius * 0.72, rimRadius * 0.72, 0.03, 16);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, brakeMat);
  disc.position.x = outerSide * (width * 0.22);
  wheelGroup.add(disc);

  return wheelGroup;
}

/**
 * High-craft multi-part procedural 3D car generator.
 * Uses beveled extruded automotive profiles, sculpted wheel arches, tinted glass,
 * chrome grilles, side mirrors, spoilers, diffusers, exhausts, headlights/taillights,
 * turn signals, and 4 detailed rotating 3D wheels aligned strictly to y = 0.
 * Forward direction is -Z (matching Three.js + PlayerVehicle convention).
 */
export function buildProceduralCar(spec: Pick<CarModelOption, 'archetype' | 'targetLength' | 'targetWidth'>): THREE.Group {
  const p = getProportions(spec.archetype, spec.targetLength, spec.targetWidth);
  const root = new THREE.Group();
  root.name = `Procedural_${spec.archetype}`;

  // Hardware-friendly MeshStandardMaterial (sleek reflections, zero clearcoat FPS hit!)
  const bodyMat = new THREE.MeshStandardMaterial({
    name: 'BodyPaint',
    color: 0xdce2ea,
    roughness: 0.24,
    metalness: 0.58,
    envMapIntensity: 0.9,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    name: 'CabinGlass',
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.88,
    envMapIntensity: 1.1,
    transparent: true,
    opacity: 0.84,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    name: 'DarkTrim',
    color: 0x1a1d24,
    roughness: 0.82,
    metalness: 0.1,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    name: 'ChromeTrim',
    color: 0xdce4ee,
    roughness: 0.18,
    metalness: 0.92,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    name: 'Tire',
    color: 0x181a1e,
    roughness: 0.85,
    metalness: 0.04,
  });

  const rimMat = new THREE.MeshStandardMaterial({
    name: 'Rim',
    color: 0xd8dee6,
    roughness: 0.22,
    metalness: 0.88,
  });

  const brakeMat = new THREE.MeshStandardMaterial({
    name: 'BrakeDisc',
    color: 0x64748b,
    roughness: 0.35,
    metalness: 0.85,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    name: 'HeadlightMat',
    color: 0xf8fafc,
    emissive: 0xfff8e1,
    emissiveIntensity: 0.65,
    roughness: 0.1,
    metalness: 0.1,
  });

  const taillightMat = new THREE.MeshStandardMaterial({
    name: 'TaillightMat',
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.55,
    roughness: 0.18,
  });

  const signalLMat = new THREE.MeshStandardMaterial({
    name: 'SignalLMat',
    color: 0xb45309,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.0,
    roughness: 0.22,
  });

  const signalRMat = new THREE.MeshStandardMaterial({
    name: 'SignalRMat',
    color: 0xb45309,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.0,
    roughness: 0.22,
  });

  const halfL = p.length / 2;
  const halfW = p.width / 2;
  const beltY = p.groundClearance + p.lowerHeight;
  const roofY = beltY + p.cabinHeight;
  const frontZ = -halfL;
  const rearZ = halfL;

  // 1. Sculpted Beveled Lower Chassis (side profile extruded along X)
  // Shape coords: x = +z (rear is +halfL, front is -halfL), y = elevation
  const bodyShape = new THREE.Shape();
  const noseY = p.groundClearance + p.lowerHeight * (p.isSuper ? 0.45 : p.isVan ? 0.72 : 0.62);
  const hoodEndZ = frontZ + p.hoodLen;
  const trunkStartZ = rearZ - p.trunkLen;
  const deckY = beltY + (p.isSuper ? 0.08 : 0.03);

  bodyShape.moveTo(frontZ + 0.08, p.groundClearance + 0.06);
  bodyShape.lineTo(frontZ, noseY * 0.75);
  bodyShape.quadraticCurveTo(frontZ + 0.05, noseY, frontZ + 0.28, noseY + 0.08);
  bodyShape.lineTo(hoodEndZ, beltY);
  bodyShape.lineTo(trunkStartZ, deckY);
  bodyShape.lineTo(rearZ - 0.14, deckY - 0.04);
  bodyShape.quadraticCurveTo(rearZ, deckY - 0.1, rearZ, p.groundClearance + 0.24);
  bodyShape.lineTo(rearZ - 0.12, p.groundClearance + 0.04);
  bodyShape.lineTo(frontZ + 0.16, p.groundClearance + 0.04);
  bodyShape.closePath();

  const bodyExtrudeW = p.width - 0.2;
  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: bodyExtrudeW,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.06,
    bevelSegments: 3,
    curveSegments: 10,
  });
  bodyGeo.translate(0, 0, -bodyExtrudeW / 2);
  // Rotate so shape's +X aligns with +Z and extrusion Z aligns with X
  bodyGeo.rotateY(-Math.PI / 2);

  const lowerBody = new THREE.Mesh(bodyGeo, bodyMat);
  lowerBody.name = 'ChassisBody';
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  root.add(lowerBody);

  // 2. Sculpted Aerodynamic Cabin Greenhouse (tapered roof & sloped windshield)
  const cabinFrontZ = hoodEndZ - 0.08;
  const cabinRearZ = p.isVan ? rearZ - 0.16 : trunkStartZ + 0.15;
  const roofFrontZ = cabinFrontZ + (p.isVan ? 0.34 : p.isSuper ? 0.85 : 0.62);
  const roofRearZ = cabinRearZ - (p.isVan ? 0.14 : p.isSuper ? 0.65 : 0.45);

  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(cabinFrontZ, beltY - 0.04);
  cabinShape.lineTo(roofFrontZ, roofY);
  cabinShape.lineTo(roofRearZ, roofY - (p.isSuper ? 0.04 : 0.01));
  cabinShape.lineTo(cabinRearZ, deckY - 0.04);
  cabinShape.closePath();

  const cabinW = p.width * (p.isVan ? 0.84 : p.isSuper ? 0.74 : 0.78);
  const cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
    depth: cabinW - 0.12,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  cabinGeo.translate(0, 0, -(cabinW - 0.12) / 2);
  cabinGeo.rotateY(-Math.PI / 2);

  const cabinGlassMesh = new THREE.Mesh(cabinGeo, glassMat);
  cabinGlassMesh.name = 'CabinGlassMesh';
  cabinGlassMesh.castShadow = true;
  root.add(cabinGlassMesh);

  // Painted Roof Cap panel sitting cleanly atop greenhouse
  const roofLen = Math.max(0.6, roofRearZ - roofFrontZ + 0.06);
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(cabinW - 0.06, 0.075, roofLen),
    bodyMat
  );
  roofCap.position.set(0, roofY + 0.025, (roofFrontZ + roofRearZ) / 2);
  roofCap.castShadow = true;
  root.add(roofCap);

  // 3. Sculpted Wheel Arches / Fender Flares & Dark Wheel Wells
  const wheelZFront = -p.wheelbase / 2;
  const wheelZRear = p.wheelbase / 2;
  const wheelX = halfW - p.wheelWidth * 0.46;

  const archGeo = new THREE.TorusGeometry(p.wheelRadius + 0.07, 0.065, 8, 18, Math.PI);
  archGeo.rotateY(Math.PI / 2);

  const wellGeo = new THREE.CylinderGeometry(p.wheelRadius + 0.06, p.wheelRadius + 0.06, p.wheelWidth + 0.14, 16);
  wellGeo.rotateZ(Math.PI / 2);

  for (const wz of [wheelZFront, wheelZRear]) {
    for (const side of [-1, 1]) {
      const arch = new THREE.Mesh(archGeo, spec.archetype === 'crossover' ? trimMat : bodyMat);
      arch.position.set(side * (halfW - 0.05), p.wheelRadius, wz);
      arch.name = 'WheelArch';
      root.add(arch);

      const well = new THREE.Mesh(wellGeo, trimMat);
      well.position.set(side * (halfW - p.wheelWidth * 0.65), p.wheelRadius + 0.02, wz);
      well.name = 'WheelWell';
      root.add(well);
    }
  }

  // 4. Front Grille, Lower Splitter, Side Skirts & Rear Diffuser + Twin Exhausts
  const grilleW = p.width * 0.56;
  const grilleH = p.lowerHeight * 0.36;
  const grille = new THREE.Mesh(new THREE.BoxGeometry(grilleW, grilleH, 0.08), trimMat);
  grille.position.set(0, p.groundClearance + grilleH * 0.65, frontZ - 0.01);
  grille.name = 'FrontGrille';
  root.add(grille);

  // Chrome grille slats
  for (let s = -1; s <= 1; s++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(grilleW * 0.9, 0.018, 0.095), chromeMat);
    slat.position.set(0, p.groundClearance + grilleH * 0.65 + s * (grilleH * 0.24), frontZ - 0.012);
    root.add(slat);
  }

  // Front splitter lip
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.92, 0.06, 0.22), trimMat);
  splitter.position.set(0, p.groundClearance + 0.02, frontZ + 0.06);
  splitter.name = 'FrontBumperSplitter';
  root.add(splitter);

  // Side skirts between wheels
  const skirtLen = Math.max(1.2, p.wheelbase - p.wheelRadius * 2.15);
  const skirtGeo = new THREE.BoxGeometry(0.1, 0.09, skirtLen);
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(skirtGeo, trimMat);
    skirt.position.set(side * (halfW - 0.03), p.groundClearance + 0.04, 0);
    root.add(skirt);
  }

  // Rear diffuser + twin chrome exhaust tips
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.86, 0.16, 0.14), trimMat);
  diffuser.position.set(0, p.groundClearance + 0.09, rearZ - 0.02);
  diffuser.name = 'RearDiffuser';
  root.add(diffuser);

  const exhaustGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.18, 12);
  exhaustGeo.rotateX(Math.PI / 2);
  for (const ex of [-p.width * 0.28, p.width * 0.28]) {
    const tip = new THREE.Mesh(exhaustGeo, chromeMat);
    tip.position.set(ex, p.groundClearance + 0.09, rearZ + 0.05);
    root.add(tip);
  }

  // 5. Aerodynamic Side Mirrors (left & right)
  const mirrorZ = cabinFrontZ + 0.14;
  const mirrorY = beltY + 0.12;
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.06), trimMat);
    stalk.position.set(side * (halfW - 0.02), mirrorY, mirrorZ);
    root.add(stalk);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.095, 0.12), bodyMat);
    cap.position.set(side * (halfW + 0.07), mirrorY + 0.02, mirrorZ + 0.02);
    cap.castShadow = true;
    root.add(cap);
  }

  // 6. Headlights, Taillights, and Left/Right Turn Signals
  const hlY = p.groundClearance + p.lowerHeight * 0.56;
  const hlGeo = new THREE.BoxGeometry(0.36, 0.13, 0.1);
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(side * (halfW - 0.28), hlY, frontZ + 0.02);
    hl.rotation.y = -side * 0.18;
    root.add(hl);
  }

  // Full-width sculpted LED taillights
  const tlY = deckY - 0.14;
  const tlGeo = new THREE.BoxGeometry(0.44, 0.13, 0.08);
  for (const side of [-1, 1]) {
    const tl = new THREE.Mesh(tlGeo, taillightMat);
    tl.position.set(side * (halfW - 0.3), tlY, rearZ - 0.01);
    root.add(tl);
  }
  if (p.isSuper || spec.archetype === 'sport') {
    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.72, 0.045, 0.06), taillightMat);
    lightBar.position.set(0, tlY, rearZ);
    root.add(lightBar);
  }

  // Front & Rear Turn Signals (left/right separately controlled)
  const sigGeo = new THREE.BoxGeometry(0.14, 0.09, 0.09);
  const sigFL = new THREE.Mesh(sigGeo, signalLMat);
  sigFL.position.set(-(halfW - 0.09), hlY - 0.03, frontZ + 0.06);
  root.add(sigFL);
  const sigRL = new THREE.Mesh(sigGeo, signalLMat);
  sigRL.position.set(-(halfW - 0.09), tlY - 0.02, rearZ - 0.02);
  root.add(sigRL);

  const sigFR = new THREE.Mesh(sigGeo, signalRMat);
  sigFR.position.set(halfW - 0.09, hlY - 0.03, frontZ + 0.06);
  root.add(sigFR);
  const sigRR = new THREE.Mesh(sigGeo, signalRMat);
  sigRR.position.set(halfW - 0.09, tlY - 0.02, rearZ - 0.02);
  root.add(sigRR);

  // 7. Rear GT Spoiler (for sport / crossover / supercar / hypercar)
  if (p.hasSpoiler) {
    const wingY = p.spoilerHigh ? deckY + 0.26 : deckY + 0.09;
    const wingZ = rearZ - 0.14;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(p.width * 0.88, 0.055, 0.24), p.spoilerHigh ? trimMat : bodyMat);
    wing.position.set(0, wingY, wingZ);
    wing.rotation.x = 0.09;
    wing.castShadow = true;
    root.add(wing);

    const strutH = wingY - deckY + 0.06;
    const strutGeo = new THREE.BoxGeometry(0.055, strutH, 0.16);
    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(strutGeo, trimMat);
      strut.position.set(side * (p.width * 0.26), deckY + strutH / 2 - 0.03, wingZ);
      root.add(strut);
    }
    if (p.spoilerHigh) {
      const endPlateGeo = new THREE.BoxGeometry(0.035, 0.18, 0.3);
      for (const side of [-1, 1]) {
        const ep = new THREE.Mesh(endPlateGeo, bodyMat);
        ep.position.set(side * (p.width * 0.44), wingY, wingZ);
        root.add(ep);
      }
    }
  }

  // 8. Four Detailed Rotating 3D Wheels strictly flush to y = 0
  const wheelDefs: Array<{ name: string; x: number; z: number; isLeft: boolean }> = [
    { name: 'WheelFL', x: -wheelX, z: wheelZFront, isLeft: true },
    { name: 'WheelFR', x: wheelX, z: wheelZFront, isLeft: false },
    { name: 'WheelRL', x: -wheelX, z: wheelZRear, isLeft: true },
    { name: 'WheelRR', x: wheelX, z: wheelZRear, isLeft: false },
  ];
  for (const wd of wheelDefs) {
    const w = buildDetailedWheel(wd.name, p.wheelRadius, p.wheelWidth, tireMat, rimMat, brakeMat, wd.isLeft);
    w.position.set(wd.x, p.wheelRadius, wd.z);
    root.add(w);
  }

  // Final guarantee: bottom of lowest tire touches y = 0.000
  const box = new THREE.Box3().setFromObject(root);
  if (Math.abs(box.min.y) > 0.0005) {
    root.position.y -= box.min.y;
  }

  return root;
}

/**
 * Articulated procedural pedestrian fallback (grounded strictly at y = 0)
 * with named pivots (HeadPivot, ArmLPivot, ArmRPivot, LegLPivot, LegRPivot)
 * and named 'Shirt' material for color variation.
 */
export function buildProceduralPedestrian(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'ProceduralPedestrian';

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xefc097, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.85 });
  const shirtMat = new THREE.MeshStandardMaterial({ name: 'Shirt', color: 0x0ea5e9, roughness: 0.68 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), shirtMat);
  torso.position.y = 1.08;
  torso.castShadow = true;
  root.add(torso);

  // Head pivot
  const headPivot = new THREE.Group();
  headPivot.name = 'HeadPivot';
  headPivot.position.set(0, 1.42, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 14), skinMat);
  head.position.y = 0.14;
  head.castShadow = true;
  headPivot.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.set(0, 0.16, -0.01);
  headPivot.add(hair);
  root.add(headPivot);

  // Arms
  for (const [name, x] of [
    ['ArmLPivot', -0.27],
    ['ArmRPivot', 0.27],
  ] as const) {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(x, 1.32, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.12), shirtMat);
    arm.position.y = -0.24;
    arm.castShadow = true;
    pivot.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
    hand.position.y = -0.52;
    pivot.add(hand);
    root.add(pivot);
  }

  // Legs
  for (const [name, x] of [
    ['LegLPivot', -0.11],
    ['LegRPivot', 0.11],
  ] as const) {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(x, 0.8, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.72, 0.16), pantsMat);
    leg.position.y = -0.36;
    leg.castShadow = true;
    pivot.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.24), shoeMat);
    shoe.position.set(0, -0.755, 0.03);
    shoe.castShadow = true;
    pivot.add(shoe);
    root.add(pivot);
  }

  return root;
}
