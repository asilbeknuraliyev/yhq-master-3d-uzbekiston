import * as THREE from 'three';
import { GraphicsQuality, LevelConfig, WeatherMode } from '../types';

interface TireParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
}

/**
 * Balanced, 60-FPS-Optimized Studio Lighting + Sky Dome + Pooled Rain / Snow / Tire Particles.
 * - Single DirectionalLight with tight 1024x1024 shadow frustum following the player car
 * - HemisphereLight 0.5 + Warm Sun 1.5
 * - Supports GraphicsQuality ('low' | 'medium' | 'high')
 * - Zero per-frame heap allocations!
 */
export class WeatherEffects {
  public readonly ambientLight: THREE.AmbientLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly sunLight: THREE.DirectionalLight;
  public readonly skyDome: THREE.Mesh;

  private readonly skyUniforms: {
    uTopColor: { value: THREE.Color };
    uMidColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
  };

  public readonly rainPoints: THREE.LineSegments;
  private readonly rainPositions: Float32Array;
  public readonly snowPoints: THREE.Points;
  private readonly snowPositions: Float32Array;

  private readonly tireParticleInst: THREE.InstancedMesh;
  private readonly tireParticleMat: THREE.MeshBasicMaterial;
  private readonly tireParticles: TireParticle[] = [];
  private readonly tireDummy = new THREE.Object3D();
  private tireEmitTimer = 0;
  private quality: GraphicsQuality = 'medium';

  // Reusable pre-allocated colors to avoid per-call allocations
  private readonly bgColor = new THREE.Color(0xd8e7f5);

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, lowSpec: boolean) {
    this.quality = lowSpec ? 'low' : 'medium';

    this.ambientLight = new THREE.AmbientLight(0xdbeafe, 0.12);
    scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xa8d0ff, 0x454a52, 0.5);
    scene.add(this.hemiLight);

    // Single DirectionalLight with tightly fitted 1024x1024 shadow frustum around player
    this.sunLight = new THREE.DirectionalLight(0xfff4e0, 1.5);
    this.sunLight.position.set(24, 42, 18);
    this.sunLight.castShadow = !lowSpec;

    const maxTex = renderer.capabilities.maxTextureSize || 1024;
    const shadowSize = Math.min(1024, maxTex);
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 110;
    const d = 24;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(0x2a74db) },
      uMidColor: { value: new THREE.Color(0x7ab8ee) },
      uHorizonColor: { value: new THREE.Color(0xd8e7f5) },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = position;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
          col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(280, 24, 16), skyMat);
    scene.add(this.skyDome);

    // Pooled Tire Smoke / Rain Spray (32 instances, zero GC)
    const maxTireParticles = 32;
    this.tireParticleMat = new THREE.MeshBasicMaterial({
      color: 0xd1d5db,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.tireParticleInst = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.2, 0),
      this.tireParticleMat,
      maxTireParticles
    );
    this.tireParticleInst.frustumCulled = false;
    for (let i = 0; i < maxTireParticles; i++) {
      this.tireParticles.push({ x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.45, size: 0.001 });
      this.tireDummy.position.set(0, -100, 0);
      this.tireDummy.scale.setScalar(0.001);
      this.tireDummy.updateMatrix();
      this.tireParticleInst.setMatrixAt(i, this.tireDummy.matrix);
    }
    this.tireParticleInst.instanceMatrix.needsUpdate = true;
    scene.add(this.tireParticleInst);

    const rainCount = 220;
    this.rainPositions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 40;
      const ry = Math.random() * 17;
      const rz = (Math.random() - 0.5) * 40;
      this.rainPositions[i * 6] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx;
      this.rainPositions[i * 6 + 4] = ry - 0.9;
      this.rainPositions[i * 6 + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainPoints = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.46 })
    );
    this.rainPoints.visible = false;
    scene.add(this.rainPoints);

    const snowCount = 240;
    this.snowPositions = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 44;
      this.snowPositions[i * 3 + 1] = Math.random() * 17;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    this.snowPoints = new THREE.Points(
      snowGeo,
      new THREE.PointsMaterial({ color: 0xf1f5f9, size: 0.22, transparent: true, opacity: 0.76 })
    );
    this.snowPoints.visible = false;
    scene.add(this.snowPoints);
  }

  public setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    this.sunLight.castShadow = quality !== 'low';
    this.tireParticleInst.visible = quality !== 'low';
  }

  public applyLighting(scene: THREE.Scene, effWeather: WeatherMode, level: LevelConfig): void {
    const isNight = effWeather === 'night' || Boolean(level.isNight);
    const isRain = effWeather === 'rain' || Boolean(level.isRain);
    const isFog = effWeather === 'fog' || Boolean(level.isFog);
    const isSnow = effWeather === 'snow' || Boolean(level.isSnow);

    if (isNight) {
      this.bgColor.setHex(0x0d1729);
      scene.background = this.bgColor;
      scene.fog = new THREE.FogExp2(0x0d1729, isFog ? 0.011 : 0.0042);
      this.skyUniforms.uTopColor.value.setHex(0x060b16);
      this.skyUniforms.uMidColor.value.setHex(0x10203a);
      this.skyUniforms.uHorizonColor.value.setHex(0x1c2f4d);
      this.ambientLight.intensity = 0.22;
      this.hemiLight.color.setHex(0x3b5998);
      this.hemiLight.groundColor.setHex(0x1e293b);
      this.hemiLight.intensity = 0.54;
      this.sunLight.color.setHex(0x93c5fd);
      this.sunLight.intensity = 0.9;
    } else if (isFog) {
      this.bgColor.setHex(0xbcc7d4);
      scene.background = this.bgColor;
      scene.fog = new THREE.FogExp2(0xbcc7d4, 0.014);
      this.skyUniforms.uTopColor.value.setHex(0x94a3b8);
      this.skyUniforms.uMidColor.value.setHex(0xb0bcc9);
      this.skyUniforms.uHorizonColor.value.setHex(0xbcc7d4);
      this.ambientLight.intensity = 0.16;
      this.hemiLight.color.setHex(0xcbd5e1);
      this.hemiLight.groundColor.setHex(0x4a4e54);
      this.hemiLight.intensity = 0.52;
      this.sunLight.color.setHex(0xf1f5f9);
      this.sunLight.intensity = 1.25;
    } else if (isSnow) {
      this.bgColor.setHex(0xc5d8eb);
      scene.background = this.bgColor;
      scene.fog = new THREE.FogExp2(0xc5d8eb, 0.0048);
      this.skyUniforms.uTopColor.value.setHex(0x6e98c4);
      this.skyUniforms.uMidColor.value.setHex(0xa8c6e0);
      this.skyUniforms.uHorizonColor.value.setHex(0xc5d8eb);
      this.ambientLight.intensity = 0.15;
      this.hemiLight.color.setHex(0xcce0f5);
      this.hemiLight.groundColor.setHex(0x5b6470);
      this.hemiLight.intensity = 0.55;
      this.sunLight.color.setHex(0xf4f8ff);
      this.sunLight.intensity = 1.45;
    } else if (isRain) {
      this.bgColor.setHex(0x5b6b7d);
      scene.background = this.bgColor;
      scene.fog = new THREE.FogExp2(0x5b6b7d, 0.0046);
      this.skyUniforms.uTopColor.value.setHex(0x334155);
      this.skyUniforms.uMidColor.value.setHex(0x4f5f73);
      this.skyUniforms.uHorizonColor.value.setHex(0x64748b);
      this.ambientLight.intensity = 0.16;
      this.hemiLight.color.setHex(0x94a3b8);
      this.hemiLight.groundColor.setHex(0x3f454d);
      this.hemiLight.intensity = 0.5;
      this.sunLight.color.setHex(0xdbeafe);
      this.sunLight.intensity = 1.3;
    } else {
      this.bgColor.setHex(0xd8e7f5);
      scene.background = this.bgColor;
      scene.fog = new THREE.FogExp2(0xd8e7f5, 0.0024);
      this.skyUniforms.uTopColor.value.setHex(0x2a74db);
      this.skyUniforms.uMidColor.value.setHex(0x7ab8ee);
      this.skyUniforms.uHorizonColor.value.setHex(0xd8e7f5);
      this.ambientLight.intensity = 0.12;
      this.hemiLight.color.setHex(0xa8d0ff);
      this.hemiLight.groundColor.setHex(0x454a52);
      this.hemiLight.intensity = 0.5;
      this.sunLight.color.setHex(0xfff4e0);
      this.sunLight.intensity = 1.5;
    }

    this.rainPoints.visible = isRain;
    this.snowPoints.visible = isSnow;
  }

  public updateSunTarget(px: number, pz: number): void {
    this.sunLight.position.set(px + 22, 42, pz + 18);
    this.sunLight.target.position.set(px, 0, pz);
    this.sunLight.target.updateMatrixWorld();
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerYaw: number,
    speedKmh: number,
    tireSlip: number,
    isRain: boolean,
    isSnow: boolean
  ): void {
    if (this.rainPoints.visible) {
      const pos = this.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= 28 * dt;
        arr[i + 4] -= 28 * dt;
        if (arr[i + 1] < 0) {
          const rx = playerPos.x + (Math.random() - 0.5) * 40;
          const ry = 16 + Math.random() * 3;
          const rz = playerPos.z + (Math.random() - 0.5) * 40;
          arr[i] = rx;
          arr[i + 1] = ry;
          arr[i + 2] = rz;
          arr[i + 3] = rx;
          arr[i + 4] = ry - 0.9;
          arr[i + 5] = rz;
        }
      }
      pos.needsUpdate = true;
    }

    if (this.snowPoints.visible) {
      const pos = this.snowPoints.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= 4.2 * dt;
        arr[i] += Math.sin(elapsed * 1.5 + i) * 0.6 * dt;
        if (arr[i + 1] < 0) {
          arr[i] = playerPos.x + (Math.random() - 0.5) * 44;
          arr[i + 1] = 16 + Math.random() * 3;
          arr[i + 2] = playerPos.z + (Math.random() - 0.5) * 44;
        }
      }
      pos.needsUpdate = true;
    }

    if (this.quality === 'low') return;

    const shouldEmit = tireSlip > 0.28 || ((isRain || isSnow) && speedKmh > 26);
    if (shouldEmit) {
      this.tireParticleMat.color.setHex(isRain ? 0xcbd5e1 : isSnow ? 0xe2e8f0 : 0xd1d5db);
      this.tireEmitTimer -= dt;
      if (this.tireEmitTimer <= 0) {
        this.tireEmitTimer = tireSlip > 0.28 ? 0.055 : 0.085;
        const fwdX = -Math.sin(playerYaw);
        const fwdZ = -Math.cos(playerYaw);
        const rightX = Math.cos(playerYaw);
        const rightZ = -Math.sin(playerYaw);
        for (const side of [-0.82, 0.82]) {
          let slot: TireParticle | null = null;
          for (let k = 0; k < this.tireParticles.length; k++) {
            if (this.tireParticles[k].life <= 0) {
              slot = this.tireParticles[k];
              break;
            }
          }
          if (!slot) break;
          slot.x = playerPos.x - fwdX * 1.35 + rightX * side;
          slot.y = playerPos.y + 0.16;
          slot.z = playerPos.z - fwdZ * 1.35 + rightZ * side;
          slot.vx = (Math.random() - 0.5) * 1.0 - fwdX * 1.1;
          slot.vy = 0.75 + Math.random() * 0.8;
          slot.vz = (Math.random() - 0.5) * 1.0 - fwdZ * 1.1;
          slot.maxLife = 0.4 + Math.random() * 0.18;
          slot.life = slot.maxLife;
          slot.size = tireSlip > 0.28 ? 0.62 : 0.4;
        }
      }
    }

    let anyUpdated = false;
    for (let i = 0; i < this.tireParticles.length; i++) {
      const pt = this.tireParticles[i];
      if (pt.life > 0) {
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.z += pt.vz * dt;
        const t = Math.max(0, pt.life / pt.maxLife);
        const sc = pt.life > 0 ? pt.size * (1.35 - t * 0.65) * t : 0.001;
        this.tireDummy.position.set(pt.x, pt.life > 0 ? pt.y : -100, pt.z);
        this.tireDummy.scale.setScalar(Math.max(0.001, sc));
        this.tireDummy.updateMatrix();
        this.tireParticleInst.setMatrixAt(i, this.tireDummy.matrix);
        anyUpdated = true;
      }
    }
    if (anyUpdated) {
      this.tireParticleInst.instanceMatrix.needsUpdate = true;
    }
  }
}
