import * as THREE from 'three';
import { GraphicsQuality } from '../types';
import { ResourceCache } from './ResourceCache';

export interface SafeRendererResult {
  renderer: THREE.WebGLRenderer;
  canvas: HTMLCanvasElement;
  lowSpec: boolean;
  isWebGL2: boolean;
}

const DEFAULT_MAX_DPR = 1.25;

let singletonRenderer: THREE.WebGLRenderer | null = null;

export function getSingletonRenderer(): THREE.WebGLRenderer | null {
  return singletonRenderer;
}

export function disposeSingletonRenderer(): void {
  if (!singletonRenderer) return;
  try {
    singletonRenderer.setScissorTest(false);
    singletonRenderer.dispose();
  } catch {
    // Context may already be lost or disposed
  }
  singletonRenderer = null;
}

export function replaceGameCanvas(oldCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const fresh = document.createElement('canvas');
  fresh.id = oldCanvas.id || 'game-canvas';
  fresh.className = oldCanvas.className;
  if (oldCanvas.parentNode) {
    oldCanvas.parentNode.replaceChild(fresh, oldCanvas);
  }
  return fresh;
}

export function isRendererContextHealthy(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    return Boolean(gl && !gl.isContextLost());
  } catch {
    return false;
  }
}

export function getQualityDprCap(quality: GraphicsQuality): number {
  if (quality === 'low') return 1.0;
  if (quality === 'high') return 1.25;
  return DEFAULT_MAX_DPR;
}

export function applyRendererQuality(
  renderer: THREE.WebGLRenderer,
  quality: GraphicsQuality,
  autoDowngradeTier = 0
): void {
  const baseCap = getQualityDprCap(quality);
  const dprCap =
    quality === 'auto' && autoDowngradeTier >= 2
      ? 0.9
      : quality === 'auto' && autoDowngradeTier >= 1
      ? 1.0
      : baseCap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
  const disableShadows = quality === 'low' || (quality === 'auto' && autoDowngradeTier >= 2);
  renderer.shadowMap.enabled = !disableShadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.needsUpdate = true;
}

function configureStudioRenderer(renderer: THREE.WebGLRenderer, lowSpec: boolean): void {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowSpec ? 1.0 : DEFAULT_MAX_DPR));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  renderer.shadowMap.enabled = !lowSpec;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  ResourceCache.setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy?.() || 4);
}

/**
 * Creates a singleton WebGLRenderer with safe fallback chain:
 *   1. WebGL2 (standard antialias, DPR <= 1.25)
 *   2. WebGL2 (low-power, no antialias)
 *   3. Explicit WebGL1 ('webgl' / 'experimental-webgl')
 */
export function createSafeWebGLRenderer(initialCanvas: HTMLCanvasElement): SafeRendererResult | null {
  disposeSingletonRenderer();

  let currentCanvas = initialCanvas;

  // Attempt 1: Standard WebGL2 with antialias
  try {
    const gl2 = currentCanvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
    });
    if (gl2 && !gl2.isContextLost()) {
      const renderer = new THREE.WebGLRenderer({
        canvas: currentCanvas,
        context: gl2,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: false,
      });
      if (isRendererContextHealthy(renderer)) {
        configureStudioRenderer(renderer, false);
        singletonRenderer = renderer;
        return { renderer, canvas: currentCanvas, lowSpec: false, isWebGL2: true };
      }
      renderer.dispose();
    }
  } catch {
    // Fall through to lighter WebGL2 profile
  }

  // Attempt 2: Low-power WebGL2 without antialias on fresh canvas
  try {
    currentCanvas = replaceGameCanvas(currentCanvas);
    const renderer = new THREE.WebGLRenderer({
      canvas: currentCanvas,
      antialias: false,
      alpha: false,
      powerPreference: 'low-power',
      failIfMajorPerformanceCaveat: false,
    });
    if (isRendererContextHealthy(renderer)) {
      const isWebGL2 = renderer.capabilities.isWebGL2;
      configureStudioRenderer(renderer, true);
      singletonRenderer = renderer;
      return { renderer, canvas: currentCanvas, lowSpec: true, isWebGL2 };
    }
    renderer.dispose();
  } catch {
    // Fall through to explicit WebGL1 context
  }

  // Attempt 3: Explicit WebGL1 fallback
  try {
    currentCanvas = replaceGameCanvas(currentCanvas);
    const gl1 =
      (currentCanvas.getContext('webgl', {
        antialias: false,
        alpha: false,
        powerPreference: 'low-power',
        failIfMajorPerformanceCaveat: false,
      }) as WebGLRenderingContext | null) ||
      (currentCanvas.getContext('webgl') as WebGLRenderingContext | null) ||
      (currentCanvas.getContext('experimental-webgl') as WebGLRenderingContext | null);

    if (gl1 && !gl1.isContextLost()) {
      const renderer = new THREE.WebGLRenderer({
        canvas: currentCanvas,
        context: gl1,
        antialias: false,
        alpha: false,
        powerPreference: 'low-power',
        failIfMajorPerformanceCaveat: false,
      });
      if (isRendererContextHealthy(renderer)) {
        configureStudioRenderer(renderer, true);
        singletonRenderer = renderer;
        return { renderer, canvas: currentCanvas, lowSpec: true, isWebGL2: false };
      }
      renderer.dispose();
    }
  } catch {
    // All WebGL profiles exhausted
  }

  return null;
}

/**
 * Safely disposes GPU resources under an Object3D without destroying shared cached resources.
 */
export function disposeObjectTree(root: THREE.Object3D, includeShared = false): void {
  const seenGeos = new Set<THREE.BufferGeometry>();
  const seenMats = new Set<THREE.Material>();
  const seenTexs = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      if (includeShared || !mesh.geometry.userData?.sharedResource) {
        seenGeos.add(mesh.geometry);
      }
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (m && (includeShared || !m.userData?.sharedResource)) {
          seenMats.add(m);
        }
      }
    } else if (mat && (includeShared || !mat.userData?.sharedResource)) {
      seenMats.add(mat);
    }
  });

  for (const geo of seenGeos) {
    geo.dispose();
  }

  const textureKeys = [
    'map',
    'alphaMap',
    'aoMap',
    'bumpMap',
    'displacementMap',
    'emissiveMap',
    'envMap',
    'lightMap',
    'metalnessMap',
    'normalMap',
    'roughnessMap',
    'specularMap',
  ];

  for (const mat of seenMats) {
    const rec = mat as unknown as Record<string, unknown>;
    for (const key of textureKeys) {
      const val = rec[key];
      if (val instanceof THREE.Texture) {
        if (includeShared || !val.userData?.sharedResource) {
          seenTexs.add(val);
        }
      }
    }
    mat.dispose();
  }

  for (const tex of seenTexs) {
    tex.dispose();
  }
}

export function renderWebGLFallbackNotice(uiRoot: HTMLElement, onRetry: () => void): void {
  uiRoot.innerHTML = `
    <div class="webgl-fallback-overlay" role="alert">
      <div class="webgl-fallback-card">
        <div class="webgl-fallback-badge">YHQ MASTER 3D: O‘ZBEKISTON</div>
        <h1 class="webgl-fallback-title">3D grafika (WebGL) ishga tushmadi</h1>
        <p class="webgl-fallback-desc">
          Qurilmangiz yoki brauzeringizda 3D grafika kontekstini yaratib bo‘lmadi.
          Quyidagi qadamlarni bajarib, o‘yinni qayta ishga tushirib ko‘ring:
        </p>
        <ol class="webgl-fallback-steps">
          <li>Brauzer sozlamalarida <strong>Apparat tezlatish</strong> (Hardware Acceleration) yoqilganligini tekshiring.</li>
          <li>Ortiqcha ochiq oyna va varaqlarni yoping (brauzerda WebGL kontekstlari chegaralangan bo‘lishi mumkin).</li>
          <li>Chrome, Edge, Firefox yoki Safari brauzerining so‘nggi versiyasidan foydalaning.</li>
        </ol>
        <div class="webgl-fallback-actions">
          <button type="button" class="btn btn-primary" id="webgl-retry-btn">Qayta urinish</button>
          <button type="button" class="btn btn-secondary" id="webgl-reload-btn">Sahifani yangilash</button>
        </div>
      </div>
    </div>
  `;

  uiRoot.querySelector('#webgl-retry-btn')?.addEventListener('click', () => {
    uiRoot.innerHTML = '';
    onRetry();
  });
  uiRoot.querySelector('#webgl-reload-btn')?.addEventListener('click', () => {
    window.location.reload();
  });
}
