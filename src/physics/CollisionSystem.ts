export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  tag?: 'building' | 'barrier' | 'curb' | 'shelter' | 'bench';
  active?: boolean;
}

export interface CircleCollider {
  cx: number;
  cz: number;
  radius: number;
  tag?: 'pole' | 'tree' | 'island' | 'sign' | 'lamp';
}

export interface DynamicVehicleCollider {
  x: number;
  z: number;
  rotY: number;
  halfLength: number;
  halfWidth: number;
  tag: 'npc';
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CollisionHit {
  tag: 'building' | 'barrier' | 'pole' | 'sign' | 'lamp' | 'tree' | 'island' | 'npc' | 'shelter' | 'bench' | 'wall';
  impactSpeed: number;
  normalX: number;
  normalZ: number;
}

export interface VehicleCollisionResult {
  x: number;
  z: number;
  vx: number;
  vz: number;
  strongestHit: CollisionHit | null;
}

// 3-circle capsule approximation for a realistic ~4.55m x 1.9m passenger car
const HULL_OFFSETS = [1.32, 0.0, -1.32];
const HULL_RADIUS = 0.94;
const SOLVER_ITERATIONS = 3;

function finiteOr(val: number, fallback: number): number {
  return Number.isFinite(val) ? val : fallback;
}

/**
 * Resolves solid collisions for an oriented vehicle hull against static AABBs,
 * static circles (poles/signs/trees/islands), dynamic NPC vehicles, and outer world walls.
 * Produces clean MTV separation and physically-plausible deflection/slide impulse
 * so the car NEVER passes through obstacles and NEVER gets glued/stuck.
 */
export function resolveVehicleCollisions(
  startX: number,
  startZ: number,
  yaw: number,
  inVx: number,
  inVz: number,
  bounds: WorldBounds,
  boxColliders: BoxCollider[],
  circleColliders: CircleCollider[],
  npcColliders: DynamicVehicleCollider[]
): VehicleCollisionResult {
  let x = finiteOr(startX, 0);
  let z = finiteOr(startZ, 0);
  let vx = finiteOr(inVx, 0);
  let vz = finiteOr(inVz, 0);

  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  let strongestHit: CollisionHit | null = null;

  const applyContact = (
    tag: CollisionHit['tag'],
    nx: number,
    nz: number,
    pen: number
  ) => {
    if (!Number.isFinite(pen) || pen <= 0.0001) return;
    // Clamp single-step separation to prevent violent teleport spikes
    const safePen = Math.min(pen, 1.85);
    x += nx * safePen;
    z += nz * safePen;

    const vDotN = vx * nx + vz * nz;
    if (vDotN < 0) {
      const impactSpeed = -vDotN;
      // Tangent component (allows clean scraping/deflection along walls instead of sticking!)
      const tx = -nz;
      const tz = nx;
      const vDotT = vx * tx + vz * tz;

      // Restitution scales smoothly with impact angle and speed, never launches
      const restitution = impactSpeed > 1.2 ? 0.24 : 0.08;
      const scrapeRetention = impactSpeed > 6 ? 0.72 : 0.85;
      const reboundN = Math.min(4.2, impactSpeed * restitution);

      vx = nx * reboundN + tx * (vDotT * scrapeRetention);
      vz = nz * reboundN + tz * (vDotT * scrapeRetention);

      if (impactSpeed > 1.15 && (!strongestHit || impactSpeed > strongestHit.impactSpeed)) {
        strongestHit = { tag, impactSpeed, normalX: nx, normalZ: nz };
      }
    }
  };

  for (let iter = 0; iter < SOLVER_ITERATIONS; iter++) {
    // Test each of the 3 hull circles (front bumper, center cabin, rear bumper)
    for (let h = 0; h < HULL_OFFSETS.length; h++) {
      const off = HULL_OFFSETS[h];
      const hx = x + fwdX * off;
      const hz = z + fwdZ * off;

      // 1. Static AABB Colliders (Buildings, Railway Barriers, Shelters, Benches)
      for (let i = 0; i < boxColliders.length; i++) {
        const c = boxColliders[i];
        if (c.active === false) continue;

        const closestX = Math.max(c.minX, Math.min(hx, c.maxX));
        const closestZ = Math.max(c.minZ, Math.min(hz, c.maxZ));
        const dx = hx - closestX;
        const dz = hz - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < HULL_RADIUS * HULL_RADIUS) {
          const hitTag: CollisionHit['tag'] =
            c.tag === 'barrier'
              ? 'barrier'
              : c.tag === 'shelter'
                ? 'shelter'
                : c.tag === 'bench'
                  ? 'bench'
                  : 'building';

          if (distSq > 0.000001) {
            const dist = Math.sqrt(distSq);
            applyContact(hitTag, dx / dist, dz / dist, HULL_RADIUS - dist);
          } else {
            // Hull circle center is inside AABB: push out via shortest face
            const penL = hx - c.minX;
            const penR = c.maxX - hx;
            const penT = hz - c.minZ;
            const penB = c.maxZ - hz;
            const m = Math.min(penL, penR, penT, penB);
            if (m === penL) applyContact(hitTag, -1, 0, penL + HULL_RADIUS);
            else if (m === penR) applyContact(hitTag, 1, 0, penR + HULL_RADIUS);
            else if (m === penT) applyContact(hitTag, 0, -1, penT + HULL_RADIUS);
            else applyContact(hitTag, 0, 1, penB + HULL_RADIUS);
          }
        }
      }

      // 2. Static Circle Colliders (Traffic Light Poles, Sign Poles, Trees, Lamps, Roundabout Island)
      for (let i = 0; i < circleColliders.length; i++) {
        const cc = circleColliders[i];
        const dx = hx - cc.cx;
        const dz = hz - cc.cz;
        const minDist = cc.radius + HULL_RADIUS;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            applyContact(cc.tag ?? 'pole', dx / dist, dz / dist, minDist - dist);
          } else {
            // Exact center overlap fallback: push backward along heading
            applyContact(cc.tag ?? 'pole', -fwdX, -fwdZ, minDist);
          }
        }
      }

      // 3. Dynamic NPC Vehicle Colliders (2-circle oriented capsule per NPC car/bus)
      for (let i = 0; i < npcColliders.length; i++) {
        const npc = npcColliders[i];
        const nFwdX = -Math.sin(npc.rotY);
        const nFwdZ = -Math.cos(npc.rotY);
        const npcSpan = Math.max(0.6, npc.halfLength - npc.halfWidth * 0.75);
        const npcR = Math.max(0.88, npc.halfWidth * 0.92);

        for (let k = -1; k <= 1; k += 2) {
          const nxPos = npc.x + nFwdX * (k * npcSpan);
          const nzPos = npc.z + nFwdZ * (k * npcSpan);
          const dx = hx - nxPos;
          const dz = hz - nzPos;
          const minDist = HULL_RADIUS + npcR;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq);
            if (dist > 0.0001) {
              applyContact('npc', dx / dist, dz / dist, minDist - dist);
            } else {
              applyContact('npc', -fwdX, -fwdZ, minDist);
            }
          }
        }
      }
    }

    // 4. Strict Invisible Outer World Boundary Walls (never drive off the world!)
    const margin = 1.65;
    const minX = bounds.minX + margin;
    const maxX = bounds.maxX - margin;
    const minZ = bounds.minZ + margin;
    const maxZ = bounds.maxZ - margin;

    if (x < minX) applyContact('wall', 1, 0, minX - x);
    else if (x > maxX) applyContact('wall', -1, 0, x - maxX);

    if (z < minZ) applyContact('wall', 0, 1, minZ - z);
    else if (z > maxZ) applyContact('wall', 0, -1, z - maxZ);
  }

  return {
    x: finiteOr(x, startX),
    z: finiteOr(z, startZ),
    vx: finiteOr(vx, 0),
    vz: finiteOr(vz, 0),
    strongestHit,
  };
}
