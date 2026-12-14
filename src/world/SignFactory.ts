import * as THREE from 'three';
import { SignType } from '../types';
import { ResourceCache } from '../engine/ResourceCache';
import {
  ALL_SIGN_TYPES,
  ROAD_MARKINGS,
  SIGN_CATALOG,
  SIGN_CATEGORIES,
  getSignImagePath,
} from '../data/signs';

export {
  ALL_SIGN_TYPES,
  ROAD_MARKINGS,
  SIGN_CATALOG,
  SIGN_CATEGORIES,
  getSignImagePath,
};

const signBoardMaterials: THREE.MeshStandardMaterial[] = [];
let currentSignNightReflective = false;

/**
 * Returns the cached, print-grade 512x512 3D Texture loaded from `public/signs/*.svg`
 * with synchronous vector fallback so NO traffic sign is ever blank or invisible.
 */
export function getSignTexture(type: SignType): THREE.Texture {
  const def = SIGN_CATALOG[type];
  return ResourceCache.loadSignSvgTexture(getSignImagePath(type), {
    code: def?.code ?? '!',
    category: def?.category ?? 'warning',
    nameUz: def?.nameUz ?? '',
  });
}

/**
 * Returns the local official SVG path (`./signs/...`) for 2D UI usage
 * (HUD Sign Notification Card, Encyclopedia, Speed Limit badge, Quiz Modals).
 */
export function getSignDataUrl(type: SignType): string {
  return getSignImagePath(type);
}

/**
 * Enables realistic retro-reflective headlight sheen on all 3D traffic sign faces at night.
 */
export function setSignNightReflection(isNight: boolean): void {
  currentSignNightReflective = isNight;
  const intensity = isNight ? 0.58 : 0.04;
  for (let i = 0; i < signBoardMaterials.length; i++) {
    signBoardMaterials[i].emissiveIntensity = intensity;
  }
}

/**
 * Returns the cached shared Material for a given official traffic sign board.
 * Uses DoubleSide + retro-reflective emissiveMap so signs stay legible day and night.
 */
export function getSignBoardMaterial(type: SignType): THREE.MeshStandardMaterial {
  return ResourceCache.getMaterial(`sign-mat:${type}`, () => {
    const tex = getSignTexture(type);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: tex,
      emissiveIntensity: currentSignNightReflective ? 0.58 : 0.04,
      transparent: true,
      alphaTest: 0.12,
      roughness: 0.28,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    signBoardMaterials.push(mat);
    return mat;
  });
}

export function getSharedSignBoardGeometry(): THREE.PlaneGeometry {
  return ResourceCache.getGeometry('sign-board-plane', () => new THREE.PlaneGeometry(1.18, 1.18));
}

/**
 * Creates a standalone 3D sign board mesh at proper driver eye-level (y + 2.2m),
 * facing directly toward oncoming traffic cleanly in front of the metallic backplate.
 */
export function createSignBoardOnly(type: SignType, x: number, y: number, z: number, rotY: number): THREE.Mesh {
  const board = new THREE.Mesh(getSharedSignBoardGeometry(), getSignBoardMaterial(type));
  // Sit cleanly in front of the metallic backplate (backplate is at offZ = 0.045, board at 0.095)
  const offZ = 0.095;
  board.position.set(x + Math.sin(rotY) * offZ, y + 2.2, z + Math.cos(rotY) * offZ);
  board.rotation.y = rotY;
  board.castShadow = false;
  board.receiveShadow = false;
  return board;
}
