import * as THREE from 'three';

/**
 * Lightweight 60 FPS 3D Studio Showroom for the Garage.
 * Uses hardware-friendly MeshStandardMaterial (no heavy clearcoat passes)
 * and instanced turntable markers for silky 360° orbit even on laptop GPUs.
 */
export class StudioShowroom {
  public readonly root = new THREE.Group();
  private turntable: THREE.Group;
  private rimMat: THREE.MeshStandardMaterial;
  private spotA: THREE.SpotLight;
  private spotB: THREE.SpotLight;
  private pulseTime = 0;

  constructor() {
    this.root.visible = false;

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(30, 36),
      new THREE.MeshStandardMaterial({ color: 0x090f1d, roughness: 0.28, metalness: 0.42 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    this.root.add(floor);

    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(26, 26, 15, 28, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x0b1324, roughness: 0.88, metalness: 0.08, side: THREE.BackSide })
    );
    wall.position.y = 7.5;
    this.root.add(wall);

    this.turntable = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.45, 3.65, 0.14, 36),
      new THREE.MeshStandardMaterial({ color: 0x111c32, roughness: 0.24, metalness: 0.58 })
    );
    disc.position.y = -0.07;
    disc.receiveShadow = true;
    this.turntable.add(disc);

    this.rimMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(3.48, 0.045, 10, 48), this.rimMat);
    ledRing.rotation.x = Math.PI / 2;
    ledRing.position.y = 0.01;
    this.turntable.add(ledRing);

    // Instanced turntable ticks (16 -> 1 draw call!)
    const tickInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.18, 0.02, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, emissive: 0x38bdf8, emissiveIntensity: 1.2 }),
      16
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 3.15, 0.01, Math.sin(a) * 3.15);
      dummy.rotation.set(0, -a, 0);
      dummy.updateMatrix();
      tickInst.setMatrixAt(i, dummy.matrix);
    }
    tickInst.instanceMatrix.needsUpdate = true;
    this.turntable.add(tickInst);
    this.root.add(this.turntable);

    const softboxMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe0f2fe,
      emissiveIntensity: 1.15,
      roughness: 0.18,
    });
    const softboxGeo = new THREE.BoxGeometry(6.5, 0.12, 0.65);
    const s1 = new THREE.Mesh(softboxGeo, softboxMat);
    s1.position.set(0, 6.2, -1.6);
    this.root.add(s1);
    const s2 = new THREE.Mesh(softboxGeo, softboxMat);
    s2.position.set(0, 6.2, 1.6);
    this.root.add(s2);

    this.spotA = new THREE.SpotLight(0xfff4e0, 50, 28, Math.PI / 4, 0.55, 1.4);
    this.spotA.position.set(5.5, 7.5, 5.5);
    this.spotA.castShadow = false; // Fast showroom rendering
    this.root.add(this.spotA);
    this.root.add(this.spotA.target);

    this.spotB = new THREE.SpotLight(0x60a5fa, 36, 26, Math.PI / 3.5, 0.6, 1.4);
    this.spotB.position.set(-6.0, 5.5, -5.0);
    this.root.add(this.spotB);
    this.root.add(this.spotB.target);
  }

  public setPosition(x: number, z: number): void {
    this.root.position.set(x, 0, z);
    this.spotA.target.position.set(x, 0.6, z);
    this.spotA.target.updateMatrixWorld();
    this.spotB.target.position.set(x, 0.6, z);
    this.spotB.target.updateMatrixWorld();
  }

  public update(dt: number): void {
    if (!this.root.visible) return;
    this.pulseTime += dt;
    this.turntable.rotation.y += dt * 0.22;
    this.rimMat.emissiveIntensity = 1.9 + Math.sin(this.pulseTime * 2.4) * 0.32;
  }
}
