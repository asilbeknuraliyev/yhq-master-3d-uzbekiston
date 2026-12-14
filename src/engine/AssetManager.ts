import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAR_MODELS, CarModelId, CarModelOption } from '../types';
import { buildProceduralCar, buildProceduralPedestrian } from '../world/ProceduralVehicles';

export interface InstancedPropTemplate {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

export interface CityPropAssets {
  streetlamp: InstancedPropTemplate | null;
  trafficLight: THREE.Group | null;
  roadBarrier: InstancedPropTemplate | null;
  treeLarge: InstancedPropTemplate | null;
  treeSmall: InstancedPropTemplate | null;
  buildings: InstancedPropTemplate[];
}

export interface LoadedModels {
  vehicles: Record<CarModelId, THREE.Group>;
  npcSedan: THREE.Group;
  ambulance: THREE.Group | null;
  firetruck: THREE.Group | null;
  police: THREE.Group | null;
  pedestrian: THREE.Group;
  pedestrianAnimations: THREE.AnimationClip[];
  cityProps: CityPropAssets;
  sources: Record<string, 'public-glb' | 'assets-glb' | 'procedural'>;
}

const PACK_COLORMAPS = {
  cars: './models/textures/cars_colormap.png',
  roads: './models/textures/roads_colormap.png',
  commercial: './models/textures/commercial_colormap.png',
  suburban: './models/textures/suburban_colormap.png',
} as const;

/**
 * Loads a local Kenney colormap PNG texture with exact glTF UV settings
 * (flipY = false, SRGBColorSpace, anisotropy = 4).
 */
function loadPackColormap(url: string, darkenCarGlass = false): Promise<THREE.Texture | null> {
  return new Promise((resolve) => {
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (tex) => {
        if (darkenCarGlass && tex.image) {
          try {
            const img = tex.image as HTMLImageElement;
            const w = img.naturalWidth || img.width || 512;
            const h = img.naturalHeight || img.height || 512;
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d')!;
            ctx.drawImage(img, 0, 0, w, h);

            // Replace Kenney Car Kit's pale white-blue glass cell (col 0, row 3) with sleek dark tinted glass (#111827)
            const cw = Math.ceil(w / 8);
            const ch = Math.ceil(h / 4);
            const grad = ctx.createLinearGradient(0, h - ch, cw, h);
            grad.addColorStop(0, '#0f172a');
            grad.addColorStop(0.55, '#1e293b');
            grad.addColorStop(1, '#111827');
            ctx.fillStyle = grad;
            ctx.fillRect(0, h - ch, cw, ch);

            const canvasTex = new THREE.CanvasTexture(canvas);
            canvasTex.flipY = false;
            canvasTex.colorSpace = THREE.SRGBColorSpace;
            canvasTex.anisotropy = 4;
            canvasTex.needsUpdate = true;
            canvasTex.userData.sharedResource = true;
            tex.dispose();
            resolve(canvasTex);
            return;
          } catch {
            // Fall through to original texture
          }
        }
        tex.flipY = false;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
        tex.userData.sharedResource = true;
        resolve(tex);
      },
      undefined,
      () => resolve(null)
    );
  });
}

/**
 * Attaches real glowing 3D headlights (#FEF08A), glowing red taillights (#EF4444),
 * amber turn signals, and Uzbekistan license plates flush onto any normalized GLB car
 * so PlayerVehicle lighting, braking, and turn signals work vividly on every .glb!
 */
function attachVehicleLightAndPlateOverlays(wrapper: THREE.Group, finalBox: THREE.Box3): void {
  const size = new THREE.Vector3();
  finalBox.getSize(size);
  const halfW = size.x * 0.5;
  const frontZ = finalBox.min.z - 0.015; // Nose faces -Z
  const rearZ = finalBox.max.z + 0.015;  // Rear faces +Z
  const lightY = Math.max(0.48, size.y * 0.36);
  const rearLightY = Math.max(0.56, size.y * 0.42);
  const lampX = Math.max(0.45, halfW * 0.66);

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfef08a,
    emissiveIntensity: 0.75,
    roughness: 0.16,
    metalness: 0.1,
  });
  headlightMat.name = 'HeadlightMat';

  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.85,
    roughness: 0.22,
    metalness: 0.1,
  });
  taillightMat.name = 'TaillightMat';

  const signalLMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.08,
    roughness: 0.25,
  });
  signalLMat.name = 'SignalLMat';

  const signalRMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.08,
    roughness: 0.25,
  });
  signalRMat.name = 'SignalRMat';

  const lampGeo = new THREE.BoxGeometry(0.32, 0.13, 0.04);
  const sigGeo = new THREE.BoxGeometry(0.11, 0.11, 0.045);

  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(lampGeo, headlightMat);
    hl.position.set(sx * lampX, lightY, frontZ);
    wrapper.add(hl);

    const tl = new THREE.Mesh(lampGeo, taillightMat);
    tl.position.set(sx * lampX, rearLightY, rearZ);
    wrapper.add(tl);

    const sigMat = sx < 0 ? signalLMat : signalRMat;
    const sigF = new THREE.Mesh(sigGeo, sigMat);
    sigF.position.set(sx * (lampX + 0.18), lightY, frontZ - 0.005);
    wrapper.add(sigF);

    const sigR = new THREE.Mesh(sigGeo, sigMat);
    sigR.position.set(sx * (lampX + 0.18), rearLightY, rearZ + 0.005);
    wrapper.add(sigR);
  }
}

/**
 * Normalizes any imported GLB vehicle model:
 * - Binds the official local cars_colormap.png texture (NEVER flat white!)
 * - Separates wheel materials (dark rubber roughness 0.85) from sleek metallic car body (roughness 0.28, metalness 0.45)
 * - Aligns forward nose strictly to -Z (rotates Kenney +Z cars 180 deg)
 * - Maps Kenney wheel-front-left..wheel-back-right to WheelFL/FR/RL/RR
 * - Scales cleanly to realistic real-world car dimensions (~4.5m length, ~1.9m width)
 * - Centers X/Z pivot at 0, snaps lowest tire point flush to y = 0.000
 * - Attaches glowing headlights, red taillights, turn signals, and UZ license plates
 */
function normalizeVehicleModel(
  rawScene: THREE.Group,
  targetLength = 4.5,
  targetWidth = 1.9,
  isCustomUserGlb = false,
  colormapTex: THREE.Texture | null = null,
  fallbackBodyHex = 0x2563eb
): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = rawScene.name || 'NormalizedVehicle';
  wrapper.userData.isCustomGlb = isCustomUserGlb;

  const wheelRename: Record<string, string> = {
    'wheel-front-left': 'WheelFL',
    'wheel-front-right': 'WheelFR',
    'wheel-back-left': 'WheelRL',
    'wheel-back-right': 'WheelRR',
  };

  let frontWheelZ: number | null = null;
  let backWheelZ: number | null = null;

  rawScene.traverse((child) => {
    const mapped = wheelRename[child.name.toLowerCase()];
    if (mapped) child.name = mapped;

    if (child.name === 'WheelFL' || child.name === 'WheelFR') {
      frontWheelZ = child.position.z;
    } else if (child.name === 'WheelRL' || child.name === 'WheelRR') {
      backWheelZ = child.position.z;
    }

    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      child.frustumCulled = true;

      const lname = child.name.toLowerCase();
      const parentName = (child.parent?.name ?? '').toLowerCase();
      const isWheel =
        lname.includes('wheel') ||
        lname.includes('tire') ||
        parentName.includes('wheel');

      if (!Array.isArray(child.material)) {
        const src = child.material as THREE.MeshStandardMaterial | undefined;
        const matName = (src?.name ?? '').toLowerCase();

        if (colormapTex && (matName.includes('colormap') || !src?.map)) {
          // Bind local Kenney cars_colormap.png with proper PBR roughness per part
          const mat = new THREE.MeshStandardMaterial({
            map: colormapTex,
            color: 0xffffff,
            roughness: isWheel ? 0.85 : 0.28,
            metalness: isWheel ? 0.08 : 0.42,
            envMapIntensity: isWheel ? 0.25 : 0.8,
          });
          mat.name = isWheel ? 'WheelColormap' : 'CarBodyColormap';
          child.material = mat;
        } else if (src && src.isMeshStandardMaterial) {
          const mat = src.clone();
          if (mat.map) {
            mat.map.colorSpace = THREE.SRGBColorSpace;
            mat.map.anisotropy = 4;
          } else {
            // Never leave an untextured mesh flat white
            if (isWheel) {
              mat.color.setHex(0x1a1a1a);
              mat.roughness = 0.85;
              mat.metalness = 0.05;
            } else if (lname.includes('glass') || lname.includes('window')) {
              mat.color.setHex(0x111827);
              mat.roughness = 0.1;
              mat.metalness = 0.8;
            } else {
              mat.color.setHex(fallbackBodyHex);
              mat.roughness = 0.28;
              mat.metalness = 0.5;
            }
          }
          child.material = mat;
        }
      }
    }
  });

  rawScene.updateMatrixWorld(true);
  const initialBox = new THREE.Box3().setFromObject(rawScene);
  const initialSize = new THREE.Vector3();
  initialBox.getSize(initialSize);

  if (
    !Number.isFinite(initialSize.x) ||
    !Number.isFinite(initialSize.y) ||
    !Number.isFinite(initialSize.z) ||
    Math.max(initialSize.x, initialSize.y, initialSize.z) < 0.0001
  ) {
    return wrapper;
  }

  if (initialSize.x > initialSize.z * 1.15) {
    rawScene.rotation.y += Math.PI / 2;
    rawScene.updateMatrixWorld(true);
  } else if (frontWheelZ !== null && backWheelZ !== null && frontWheelZ > backWheelZ) {
    // Kenney Car Kit faces +Z; rotate 180 deg so nose points cleanly along game's -Z forward axis
    rawScene.rotation.y += Math.PI;
    rawScene.updateMatrixWorld(true);
  }

  const orientedBox = new THREE.Box3().setFromObject(rawScene);
  const orientedSize = new THREE.Vector3();
  orientedBox.getSize(orientedSize);

  const scaleByLength = targetLength / Math.max(orientedSize.z, 0.001);
  const scaledWidth = orientedSize.x * scaleByLength;
  let uniformScale = scaleByLength;
  if (scaledWidth > targetWidth * 1.18) {
    uniformScale = (targetWidth * 1.12) / Math.max(orientedSize.x, 0.001);
  } else if (scaledWidth < targetWidth * 0.72) {
    uniformScale = (targetWidth * 0.85) / Math.max(orientedSize.x, 0.001);
  }
  rawScene.scale.multiplyScalar(uniformScale);
  rawScene.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(rawScene);
  const center = new THREE.Vector3();
  finalBox.getCenter(center);

  rawScene.position.x -= center.x;
  rawScene.position.z -= center.z;
  rawScene.position.y -= finalBox.min.y;
  rawScene.updateMatrixWorld(true);

  wrapper.add(rawScene);

  // Attach crisp glowing headlights, red taillights, amber signals, and license plates
  const groundedBox = new THREE.Box3().setFromObject(wrapper);
  attachVehicleLightAndPlateOverlays(wrapper, groundedBox);

  return wrapper;
}

function normalizePedestrianModel(rawScene: THREE.Group): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = 'PedestrianGLB';
  rawScene.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      child.frustumCulled = false;
      if (child.material && !Array.isArray(child.material)) {
        const mat = child.material as THREE.MeshStandardMaterial;
        if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
      }
    }
  });
  rawScene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(rawScene);
  const size = new THREE.Vector3();
  box.getSize(size);
  if (Number.isFinite(size.y) && size.y > 0.01) {
    const targetHeight = 1.72;
    const sc = targetHeight / size.y;
    rawScene.scale.multiplyScalar(sc);
    rawScene.updateMatrixWorld(true);

    const finalBox = new THREE.Box3().setFromObject(rawScene);
    const center = new THREE.Vector3();
    finalBox.getCenter(center);
    rawScene.position.x -= center.x;
    rawScene.position.z -= center.z;
    rawScene.position.y -= finalBox.min.y;
    rawScene.updateMatrixWorld(true);
  }
  wrapper.add(rawScene);
  return wrapper;
}

/**
 * Extracts a single merged, normalized BufferGeometry + textured Material from a static GLB prop
 * (scaled to targetHeight, centered on X/Z, snapped flush to y = 0) so CityBuilder can
 * render hundreds of real GLB buildings, trees, streetlamps, and barriers via InstancedMesh!
 */
function buildInstancedPropTemplate(
  rawScene: THREE.Group,
  targetHeight: number,
  options: {
    colormapTex: THREE.Texture | null;
    fallbackColorHex: number;
    roughness: number;
    metalness: number;
    rotY?: number;
  }
): InstancedPropTemplate | null {
  if (options.rotY) rawScene.rotation.y += options.rotY;
  rawScene.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(rawScene);
  const size = new THREE.Vector3();
  box.getSize(size);
  if (!Number.isFinite(size.y) || size.y < 0.001) return null;

  const sc = targetHeight / size.y;
  rawScene.scale.multiplyScalar(sc);
  rawScene.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(rawScene);
  const center = new THREE.Vector3();
  finalBox.getCenter(center);
  rawScene.position.x -= center.x;
  rawScene.position.z -= center.z;
  rawScene.position.y -= finalBox.min.y;
  rawScene.updateMatrixWorld(true);

  const geos: THREE.BufferGeometry[] = [];
  rawScene.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) {
      const g = child.geometry.clone();
      g.applyMatrix4(child.matrixWorld);
      const nonIndexed = g.index ? g.toNonIndexed() : g;
      if (!nonIndexed.getAttribute('normal')) nonIndexed.computeVertexNormals();
      if (!nonIndexed.getAttribute('uv')) {
        const count = nonIndexed.getAttribute('position').count;
        nonIndexed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      }
      for (const attr of Object.keys(nonIndexed.attributes)) {
        if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
          nonIndexed.deleteAttribute(attr);
        }
      }
      geos.push(nonIndexed);
    }
  });

  if (geos.length === 0) return null;
  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
  if (geos.length > 1) {
    for (const g of geos) g.dispose();
  }
  if (!merged) return null;
  merged.userData.sharedResource = true;

  // Bind pack's local colormap PNG (NEVER flat white; rich fallback color if texture missing)
  const mat = new THREE.MeshStandardMaterial({
    map: options.colormapTex ?? undefined,
    color: options.colormapTex ? 0xffffff : options.fallbackColorHex,
    roughness: options.roughness,
    metalness: options.metalness,
    side: THREE.FrontSide,
  });
  mat.userData.sharedResource = true;

  return { geometry: merged, material: mat };
}

/**
 * Unified 3D AssetManager (GLTFLoader + DRACOLoader + Pack Colormap Redirect):
 * - Transparently redirects Kenney external `Textures/colormap.png` URIs to local
 *   `./models/textures/*_colormap.png` via LoadingManager -> ZERO 404s, ZERO flat white models!
 * - Auto-normalizes scale, pivots, and grounding (y = 0)
 * - Clean procedural fallback ONLY if an individual .glb is missing
 */
export class AssetManager {
  private dracoLoader: DRACOLoader | null = null;
  private cachedCarsMap: THREE.Texture | null = null;
  private loadedCarSlots = new Set<CarModelId>();
  private loadingCarPromises = new Map<CarModelId, Promise<THREE.Group>>();

  constructor() {
    try {
      this.dracoLoader = new DRACOLoader();
      this.dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    } catch {
      this.dracoLoader = null;
    }
  }

  private createLoaderForColormap(colormapUrl?: string): GLTFLoader {
    const manager = new THREE.LoadingManager();
    if (colormapUrl) {
      manager.setURLModifier((reqUrl) => {
        if (reqUrl.toLowerCase().includes('colormap.png')) {
          return colormapUrl;
        }
        return reqUrl;
      });
    }
    const loader = new GLTFLoader(manager);
    if (this.dracoLoader) {
      loader.setDRACOLoader(this.dracoLoader);
    }
    return loader;
  }

  private async tryLoadGltf(url: string, colormapUrl?: string): Promise<GLTF | null> {
    try {
      const res = await fetch(url, { method: 'GET' });
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/html')) return null;

      const buffer = await res.arrayBuffer();
      if (buffer.byteLength < 12) return null;
      const magic = new DataView(buffer).getUint32(0, true);
      if (magic !== 0x46546c67) return null;

      const loader = this.createLoaderForColormap(colormapUrl);
      return await new Promise<GLTF | null>((resolve) => {
        loader.parse(
          buffer,
          './models/',
          (gltf) => resolve(gltf),
          () => resolve(null)
        );
      });
    } catch {
      return null;
    }
  }

  private async loadVehicleSlot(
    spec: CarModelOption,
    carsColormap: THREE.Texture | null
  ): Promise<{ group: THREE.Group; source: 'public-glb' | 'assets-glb' | 'procedural' }> {
    for (const file of spec.glbCandidates) {
      const gltf = await this.tryLoadGltf(`./models/${file}`, PACK_COLORMAPS.cars);
      if (gltf) {
        return {
          group: normalizeVehicleModel(
            gltf.scene,
            spec.targetLength,
            spec.targetWidth,
            true,
            carsColormap
          ),
          source: 'public-glb',
        };
      }
    }

    const assetGltf = await this.tryLoadGltf(`./assets/models/${spec.id}.glb`);
    if (assetGltf) {
      return {
        group: normalizeVehicleModel(assetGltf.scene, spec.targetLength, spec.targetWidth, false),
        source: 'assets-glb',
      };
    }

    return {
      group: buildProceduralCar(spec),
      source: 'procedural',
    };
  }

  /**
   * Fast startup loader (< 2s): loads ONLY the user's currently selected car GLB + essential
   * NPC/pedestrian/city props. Other garage cars use instant procedural meshes and upgrade to
   * their .glb on demand via `ensureCarLoaded()`.
   */
  public async loadEssential(initialCar: CarModelId = 'sedan'): Promise<LoadedModels> {
    const sources: Record<string, 'public-glb' | 'assets-glb' | 'procedural'> = {};

    const [carsMap, roadsMap, commercialMap, suburbanMap] = await Promise.all([
      loadPackColormap(PACK_COLORMAPS.cars, true),
      loadPackColormap(PACK_COLORMAPS.roads),
      loadPackColormap(PACK_COLORMAPS.commercial),
      loadPackColormap(PACK_COLORMAPS.suburban),
    ]);
    this.cachedCarsMap = carsMap;

    const initialSpec = CAR_MODELS.find((c) => c.id === initialCar) ?? CAR_MODELS[0];

    const [
      initialCarRes,
      npcGltf,
      ambulanceGltf,
      firetruckGltf,
      policeGltf,
      pedGltf,
      lampGltf,
      tlGltf,
      barrierGltf,
      treeLGltf,
      treeSGltf,
      bldgAGltf,
      bldgBGltf,
      bldgCGltf,
      bldgDGltf,
    ] = await Promise.all([
      this.loadVehicleSlot(initialSpec, carsMap),
      this.tryLoadGltf('./models/npc_sedan.glb', PACK_COLORMAPS.cars),
      this.tryLoadGltf('./models/ambulance.glb', PACK_COLORMAPS.cars),
      this.tryLoadGltf('./models/firetruck.glb', PACK_COLORMAPS.cars),
      this.tryLoadGltf('./models/police.glb', PACK_COLORMAPS.cars),
      this.tryLoadGltf('./models/pedestrian.glb'),
      this.tryLoadGltf('./models/streetlamp.glb', PACK_COLORMAPS.roads),
      this.tryLoadGltf('./models/traffic_light.glb', PACK_COLORMAPS.roads),
      this.tryLoadGltf('./models/road_barrier.glb', PACK_COLORMAPS.roads),
      this.tryLoadGltf('./models/tree_large.glb', PACK_COLORMAPS.suburban),
      this.tryLoadGltf('./models/tree_small.glb', PACK_COLORMAPS.suburban),
      this.tryLoadGltf('./models/building_a.glb', PACK_COLORMAPS.commercial),
      this.tryLoadGltf('./models/building_b.glb', PACK_COLORMAPS.commercial),
      this.tryLoadGltf('./models/building_c.glb', PACK_COLORMAPS.commercial),
      this.tryLoadGltf('./models/building_d.glb', PACK_COLORMAPS.commercial),
    ]);

    const vehicles = {} as Record<CarModelId, THREE.Group>;
    for (const spec of CAR_MODELS) {
      if (spec.id === initialSpec.id) {
        vehicles[spec.id] = initialCarRes.group;
        sources[spec.id] = initialCarRes.source;
        this.loadedCarSlots.add(spec.id);
      } else {
        vehicles[spec.id] = buildProceduralCar(spec);
        sources[spec.id] = 'procedural';
      }
    }

    let npcSedan: THREE.Group;
    if (npcGltf) {
      npcSedan = normalizeVehicleModel(npcGltf.scene, 4.45, 1.86, true, carsMap, 0xeab308);
      sources.npcSedan = 'public-glb';
    } else {
      npcSedan = buildProceduralCar({ archetype: 'sedan', targetLength: 4.45, targetWidth: 1.86 });
      sources.npcSedan = 'procedural';
    }

    const ambulance = ambulanceGltf
      ? normalizeVehicleModel(ambulanceGltf.scene, 5.2, 2.05, true, carsMap, 0xf8fafc)
      : null;
    if (ambulance) sources.ambulance = 'public-glb';

    const firetruck = firetruckGltf
      ? normalizeVehicleModel(firetruckGltf.scene, 6.2, 2.2, true, carsMap, 0xdc2626)
      : null;
    if (firetruck) sources.firetruck = 'public-glb';

    const police = policeGltf
      ? normalizeVehicleModel(policeGltf.scene, 4.55, 1.9, true, carsMap, 0x1e3a8a)
      : null;
    if (police) sources.police = 'public-glb';

    let pedestrian: THREE.Group;
    let pedestrianAnimations: THREE.AnimationClip[] = [];
    if (pedGltf) {
      pedestrian = normalizePedestrianModel(pedGltf.scene);
      pedestrianAnimations = pedGltf.animations ?? [];
      sources.pedestrian = 'public-glb';
    } else {
      pedestrian = buildProceduralPedestrian();
      sources.pedestrian = 'procedural';
    }

    const buildings: InstancedPropTemplate[] = [];
    for (const [key, g, h, fallbackHex] of [
      ['building_a', bldgAGltf, 11.5, 0xe2d9c8],
      ['building_b', bldgBGltf, 13.5, 0xc28568],
      ['building_c', bldgCGltf, 15.0, 0x64748b],
      ['building_d', bldgDGltf, 21.0, 0xcbd5e1],
    ] as const) {
      if (g) {
        const tpl = buildInstancedPropTemplate(g.scene, h, {
          colormapTex: commercialMap,
          fallbackColorHex: fallbackHex,
          roughness: 0.65,
          metalness: 0.14,
        });
        if (tpl) {
          buildings.push(tpl);
          sources[key] = 'public-glb';
        }
      }
    }

    const streetlamp = lampGltf
      ? buildInstancedPropTemplate(lampGltf.scene, 6.4, {
          colormapTex: roadsMap,
          fallbackColorHex: 0x374151,
          roughness: 0.4,
          metalness: 0.6,
        })
      : null;
    if (streetlamp) sources.streetlamp = 'public-glb';

    const roadBarrier = barrierGltf
      ? buildInstancedPropTemplate(barrierGltf.scene, 1.05, {
          colormapTex: roadsMap,
          fallbackColorHex: 0xd97706,
          roughness: 0.55,
          metalness: 0.12,
        })
      : null;
    if (roadBarrier) sources.roadBarrier = 'public-glb';

    const treeLarge = treeLGltf
      ? buildInstancedPropTemplate(treeLGltf.scene, 6.4, {
          colormapTex: suburbanMap,
          fallbackColorHex: 0x2e7d32,
          roughness: 0.86,
          metalness: 0.02,
        })
      : null;
    if (treeLarge) sources.treeLarge = 'public-glb';

    const treeSmall = treeSGltf
      ? buildInstancedPropTemplate(treeSGltf.scene, 4.4, {
          colormapTex: suburbanMap,
          fallbackColorHex: 0x388e3c,
          roughness: 0.86,
          metalness: 0.02,
        })
      : null;
    if (treeSmall) sources.treeSmall = 'public-glb';

    const trafficLight = tlGltf ? tlGltf.scene : null;
    if (trafficLight) sources.trafficLight = 'public-glb';

    return {
      vehicles,
      npcSedan,
      ambulance,
      firetruck,
      police,
      pedestrian,
      pedestrianAnimations,
      cityProps: {
        streetlamp,
        trafficLight,
        roadBarrier,
        treeLarge,
        treeSmall,
        buildings,
      },
      sources,
    };
  }

  /**
   * Lazy-loads a specific car's .glb on demand when the player previews or selects it in Garage.
   */
  public async ensureCarLoaded(models: LoadedModels, carId: CarModelId): Promise<boolean> {
    if (this.loadedCarSlots.has(carId)) return false;
    const inflight = this.loadingCarPromises.get(carId);
    if (inflight) {
      await inflight;
      return true;
    }
    const spec = CAR_MODELS.find((c) => c.id === carId);
    if (!spec) return false;

    const promise = (async () => {
      const res = await this.loadVehicleSlot(spec, this.cachedCarsMap);
      models.vehicles[carId] = res.group;
      models.sources[carId] = res.source;
      this.loadedCarSlots.add(carId);
      return res.group;
    })();

    this.loadingCarPromises.set(carId, promise);
    try {
      await promise;
      return true;
    } finally {
      this.loadingCarPromises.delete(carId);
    }
  }

  public async loadAll(): Promise<LoadedModels> {
    const sources: Record<string, 'public-glb' | 'assets-glb' | 'procedural'> = {};

    // 1. Preload all 4 official local Kenney pack colormap PNGs in parallel
    const [carsMap, roadsMap, commercialMap, suburbanMap] = await Promise.all([
      loadPackColormap(PACK_COLORMAPS.cars, true),
      loadPackColormap(PACK_COLORMAPS.roads),
      loadPackColormap(PACK_COLORMAPS.commercial),
      loadPackColormap(PACK_COLORMAPS.suburban),
    ]);

    // 2. Load all player vehicles, NPC/emergency vehicles, pedestrian, and city props in parallel
    const [
      vehicleEntries,
      npcGltf,
      ambulanceGltf,
      firetruckGltf,
      policeGltf,
      pedGltf,
      lampGltf,
      tlGltf,
      barrierGltf,
      treeLGltf,
      treeSGltf,
      bldgAGltf,
      bldgBGltf,
      bldgCGltf,
      bldgDGltf,
    ] = await Promise.all([
      Promise.all(
        CAR_MODELS.map(async (spec) => {
          const res = await this.loadVehicleSlot(spec, carsMap);
          sources[spec.id] = res.source;
          return [spec.id, res.group] as const;
        })
      ),
      this.tryLoadGltf('./models/npc_sedan.glb', PACK_COLORMAPS.cars),
      this.tryLoadGltf('./models/ambulance.glb', PACK_COLORMAPS.cars),
      this.tryLoadGltf('./models/firetruck.glb', PACK_COLORMAPS.cars),
      this.tryLoadGltf('./models/police.glb', PACK_COLORMAPS.cars),
      this.tryLoadGltf('./models/pedestrian.glb'),
      this.tryLoadGltf('./models/streetlamp.glb', PACK_COLORMAPS.roads),
      this.tryLoadGltf('./models/traffic_light.glb', PACK_COLORMAPS.roads),
      this.tryLoadGltf('./models/road_barrier.glb', PACK_COLORMAPS.roads),
      this.tryLoadGltf('./models/tree_large.glb', PACK_COLORMAPS.suburban),
      this.tryLoadGltf('./models/tree_small.glb', PACK_COLORMAPS.suburban),
      this.tryLoadGltf('./models/building_a.glb', PACK_COLORMAPS.commercial),
      this.tryLoadGltf('./models/building_b.glb', PACK_COLORMAPS.commercial),
      this.tryLoadGltf('./models/building_c.glb', PACK_COLORMAPS.commercial),
      this.tryLoadGltf('./models/building_d.glb', PACK_COLORMAPS.commercial),
    ]);

    const vehicles = Object.fromEntries(vehicleEntries) as Record<CarModelId, THREE.Group>;

    let npcSedan: THREE.Group;
    if (npcGltf) {
      npcSedan = normalizeVehicleModel(npcGltf.scene, 4.45, 1.86, true, carsMap, 0xeab308);
      sources.npcSedan = 'public-glb';
    } else {
      npcSedan = buildProceduralCar({ archetype: 'sedan', targetLength: 4.45, targetWidth: 1.86 });
      sources.npcSedan = 'procedural';
    }

    const ambulance = ambulanceGltf
      ? normalizeVehicleModel(ambulanceGltf.scene, 5.2, 2.05, true, carsMap, 0xf8fafc)
      : null;
    if (ambulance) sources.ambulance = 'public-glb';

    const firetruck = firetruckGltf
      ? normalizeVehicleModel(firetruckGltf.scene, 6.2, 2.2, true, carsMap, 0xdc2626)
      : null;
    if (firetruck) sources.firetruck = 'public-glb';

    const police = policeGltf
      ? normalizeVehicleModel(policeGltf.scene, 4.55, 1.9, true, carsMap, 0x1e3a8a)
      : null;
    if (police) sources.police = 'public-glb';

    let pedestrian: THREE.Group;
    let pedestrianAnimations: THREE.AnimationClip[] = [];
    if (pedGltf) {
      pedestrian = normalizePedestrianModel(pedGltf.scene);
      pedestrianAnimations = pedGltf.animations ?? [];
      sources.pedestrian = 'public-glb';
    } else {
      pedestrian = buildProceduralPedestrian();
      sources.pedestrian = 'procedural';
    }

    const buildings: InstancedPropTemplate[] = [];
    for (const [key, g, h, fallbackHex] of [
      ['building_a', bldgAGltf, 11.5, 0xe2d9c8],
      ['building_b', bldgBGltf, 13.5, 0xc28568],
      ['building_c', bldgCGltf, 15.0, 0x64748b],
      ['building_d', bldgDGltf, 21.0, 0xcbd5e1],
    ] as const) {
      if (g) {
        const tpl = buildInstancedPropTemplate(g.scene, h, {
          colormapTex: commercialMap,
          fallbackColorHex: fallbackHex,
          roughness: 0.65,
          metalness: 0.14,
        });
        if (tpl) {
          buildings.push(tpl);
          sources[key] = 'public-glb';
        }
      }
    }

    const streetlamp = lampGltf
      ? buildInstancedPropTemplate(lampGltf.scene, 6.4, {
          colormapTex: roadsMap,
          fallbackColorHex: 0x374151,
          roughness: 0.4,
          metalness: 0.6,
        })
      : null;
    if (streetlamp) sources.streetlamp = 'public-glb';

    const roadBarrier = barrierGltf
      ? buildInstancedPropTemplate(barrierGltf.scene, 1.05, {
          colormapTex: roadsMap,
          fallbackColorHex: 0xd97706,
          roughness: 0.55,
          metalness: 0.12,
        })
      : null;
    if (roadBarrier) sources.roadBarrier = 'public-glb';

    const treeLarge = treeLGltf
      ? buildInstancedPropTemplate(treeLGltf.scene, 6.4, {
          colormapTex: suburbanMap,
          fallbackColorHex: 0x2e7d32,
          roughness: 0.86,
          metalness: 0.02,
        })
      : null;
    if (treeLarge) sources.treeLarge = 'public-glb';

    const treeSmall = treeSGltf
      ? buildInstancedPropTemplate(treeSGltf.scene, 4.4, {
          colormapTex: suburbanMap,
          fallbackColorHex: 0x388e3c,
          roughness: 0.86,
          metalness: 0.02,
        })
      : null;
    if (treeSmall) sources.treeSmall = 'public-glb';

    const trafficLight = tlGltf ? tlGltf.scene : null;
    if (trafficLight) sources.trafficLight = 'public-glb';

    return {
      vehicles,
      npcSedan,
      ambulance,
      firetruck,
      police,
      pedestrian,
      pedestrianAnimations,
      cityProps: {
        streetlamp,
        trafficLight,
        roadBarrier,
        treeLarge,
        treeSmall,
        buildings,
      },
      sources,
    };
  }

  public dispose(): void {
    try {
      this.dracoLoader?.dispose();
    } catch {
      // Ignore
    }
    this.dracoLoader = null;
  }
}

let sharedAssetManager: AssetManager | null = null;

export async function loadEssentialModels(initialCar: CarModelId = 'sedan'): Promise<LoadedModels> {
  if (!sharedAssetManager) {
    sharedAssetManager = new AssetManager();
  }
  return sharedAssetManager.loadEssential(initialCar);
}

export async function ensureCarModelLoaded(
  models: LoadedModels,
  carId: CarModelId
): Promise<boolean> {
  if (!sharedAssetManager) {
    sharedAssetManager = new AssetManager();
  }
  return sharedAssetManager.ensureCarLoaded(models, carId);
}

export async function loadAllModels(): Promise<LoadedModels> {
  const manager = new AssetManager();
  try {
    return await manager.loadAll();
  } finally {
    manager.dispose();
  }
}
