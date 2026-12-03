import * as THREE from 'three';
import { FX } from '../config';

interface Particle {
  alive: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  /** Kéo dài theo hướng bay (tia lửa) */
  stretch: number;
  gravity: number;
  drag: number;
  /** 0 = nhỏ dần, 1 = to dần rồi tắt (khói) */
  grow: number;
  spin: number;
  rot: number;
  bounce: boolean;
  color: THREE.Color;
}

/** 1 lớp hạt = 1 InstancedMesh (1 draw call) */
class ParticleLayer {
  readonly mesh: THREE.InstancedMesh;
  private readonly parts: Particle[] = [];
  private cursor = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly dir = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, capacity: number) {
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < capacity; i++) {
      this.parts.push({
        alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, size: 0.1,
        stretch: 1, gravity: 0, drag: 0, grow: 0, spin: 0, rot: 0, bounce: false, color: new THREE.Color(),
      });
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, new THREE.Color(1, 1, 1));
    }
    this.mesh.count = capacity;
  }

  /** Lấy 1 hạt (vòng tròn: hết chỗ thì ghi đè hạt cũ nhất) */
  spawn(): Particle {
    const p = this.parts[this.cursor];
    this.cursor = (this.cursor + 1) % this.parts.length;
    p.alive = true;
    return p;
  }

  update(dt: number): void {
    let colorDirty = false;
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        this.dummy.scale.setScalar(0);
        this.dummy.position.set(0, -100, 0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vz *= k;
      p.vy = p.vy * k - p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.bounce && p.y < 0.04) {
        p.y = 0.04;
        p.vy = Math.abs(p.vy) * 0.35;
        p.vx *= 0.6;
        p.vz *= 0.6;
        p.spin *= 0.6;
      }
      p.rot += p.spin * dt;

      const t = 1 - p.life / p.maxLife; // 0 → 1
      const s = p.grow > 0 ? p.size * (0.4 + t * 1.6) * (t > 0.8 ? (1 - t) * 5 : 1) : p.size * (1 - t * t);
      this.dummy.position.set(p.x, p.y, p.z);
      if (p.stretch > 1) {
        // Tia lửa: kéo dài theo hướng vận tốc
        this.dir.set(p.vx, p.vy, p.vz);
        const len = this.dir.length();
        if (len > 0.001) this.dummy.quaternion.setFromUnitVectors(this.up, this.dir.multiplyScalar(1 / len));
        this.dummy.scale.set(s, s * p.stretch, s);
      } else {
        this.dummy.rotation.set(p.rot, p.rot * 0.7, p.rot * 0.3);
        this.dummy.scale.setScalar(s);
      }
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, p.color);
      colorDirty = true;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (colorDirty && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  clear(): void {
    for (let i = 0; i < this.parts.length; i++) {
      this.parts[i].alive = false;
      this.dummy.scale.setScalar(0);
      this.dummy.position.set(0, -100, 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/**
 * Hiệu ứng hạt (InstancedMesh, 3 draw call): tia lửa, nổ, khói, bụi, mảnh vỡ, tiền bay, kính vỡ.
 * Không tạo object mới khi chạy; hạt cũ nhất bị ghi đè khi hết chỗ.
 */
export class FxSystem {
  readonly group = new THREE.Group();
  private readonly hot: ParticleLayer; // tia lửa, lửa nổ (cộng sáng)
  private readonly solid: ParticleLayer; // mảnh vỡ, tiền, kính
  private readonly smoke: ParticleLayer; // khói, bụi
  private readonly flash: THREE.Mesh;
  private flashT = 0;
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  private readonly tmpColor = new THREE.Color();
  /** Giảm số hạt khi đồ họa thấp */
  densityScale = 1;

  constructor(scene: THREE.Scene) {
    this.group.name = 'Fx';
    const sparkGeo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
    const chunkGeo = new THREE.BoxGeometry(0.16, 0.08, 0.12);
    const puffGeo = new THREE.IcosahedronGeometry(0.5, 0);
    const hotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
    const solidMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const smokeMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
    this.geos.push(sparkGeo, chunkGeo, puffGeo);
    this.mats.push(hotMat, solidMat, smokeMat);
    this.hot = new ParticleLayer(sparkGeo, hotMat, FX.MAX_HOT);
    this.solid = new ParticleLayer(chunkGeo, solidMat, FX.MAX_SOLID);
    this.smoke = new ParticleLayer(puffGeo, smokeMat, FX.MAX_SMOKE);

    // Quả cầu lửa chớp sáng khi nổ
    const flashGeo = new THREE.SphereGeometry(1, 16, 12);
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.geos.push(flashGeo);
    this.mats.push(flashMat);
    this.flash = new THREE.Mesh(flashGeo, flashMat);
    this.flash.visible = false;

    this.group.add(this.hot.mesh, this.solid.mesh, this.smoke.mesh, this.flash);
    scene.add(this.group);
  }

  private n(count: number): number {
    return Math.max(1, Math.round(count * this.densityScale));
  }

  /** Tia lửa kim loại (va quẹt, cà mặt đường, nổ) */
  sparks(x: number, y: number, z: number, count = 14, dirZ = 0, color = 0xffc04d): void {
    for (let i = 0; i < this.n(count); i++) {
      const p = this.hot.spawn();
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 6;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(a) * sp * 0.8;
      p.vy = 1.5 + Math.random() * 4;
      p.vz = Math.sin(a) * sp * 0.6 + dirZ * (2 + Math.random() * 4);
      p.maxLife = p.life = 0.25 + Math.random() * 0.35;
      p.size = 0.9 + Math.random() * 0.6;
      p.stretch = 4;
      p.gravity = 14;
      p.drag = 1.5;
      p.grow = 0;
      p.bounce = true;
      p.color.set(color).offsetHSL(0, 0, Math.random() * 0.15);
    }
  }

  /** Tia điện xanh (cột điện đổ, dây đứt) */
  electric(x: number, y: number, z: number, count = 18): void {
    this.sparks(x, y, z, count, 0, 0x9fe8ff);
  }

  /** Mảnh vỡ văng ra (nảy trên mặt đường) */
  debris(x: number, y: number, z: number, count = 12, color = 0x6b7280, power = 1): void {
    for (let i = 0; i < this.n(count); i++) {
      const p = this.solid.spawn();
      const a = Math.random() * Math.PI * 2;
      const sp = (2 + Math.random() * 5) * power;
      p.x = x + (Math.random() - 0.5) * 0.6;
      p.y = y + Math.random() * 0.4;
      p.z = z + (Math.random() - 0.5) * 0.6;
      p.vx = Math.cos(a) * sp;
      p.vy = (3 + Math.random() * 5) * power;
      p.vz = Math.sin(a) * sp;
      p.maxLife = p.life = 1.0 + Math.random() * 0.8;
      // Mảnh vụn nhỏ (to quá nhìn như khối vuông)
      p.size = 0.25 + Math.random() * 0.35;
      p.stretch = 1;
      p.gravity = 16;
      p.drag = 0.6;
      p.grow = 0;
      p.spin = (Math.random() - 0.5) * 18;
      p.bounce = true;
      this.tmpColor.set(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.2);
      p.color.copy(this.tmpColor);
    }
  }

  /** Khói / bụi bốc lên */
  smokePuff(x: number, y: number, z: number, count = 6, color = 0x9ca3af, size = 0.7, rise = 1.6): void {
    for (let i = 0; i < this.n(count); i++) {
      const p = this.smoke.spawn();
      p.x = x + (Math.random() - 0.5) * 0.8;
      p.y = y + Math.random() * 0.3;
      p.z = z + (Math.random() - 0.5) * 0.8;
      p.vx = (Math.random() - 0.5) * 1.6;
      p.vy = rise * (0.6 + Math.random() * 0.8);
      p.vz = (Math.random() - 0.5) * 1.6;
      p.maxLife = p.life = 0.8 + Math.random() * 0.8;
      p.size = size * (0.7 + Math.random() * 0.6);
      p.stretch = 1;
      p.gravity = -0.4;
      p.drag = 1.2;
      p.grow = 1;
      p.spin = (Math.random() - 0.5) * 2;
      p.bounce = false;
      p.color.set(color);
    }
  }

  /** Bụi đường thấp (tiếp đất, xe trượt) */
  dust(x: number, y: number, z: number, count = 6): void {
    this.smokePuff(x, y, z, count, 0xb8a98c, 0.45, 0.7);
  }

  /** Vụ nổ: chớp lửa + tia lửa + khói đen + mảnh vỡ */
  explosion(x: number, y: number, z: number, scale = 1): void {
    this.flash.visible = true;
    this.flash.position.set(x, y + 0.6, z);
    this.flashT = 0.32;
    this.flash.scale.setScalar(0.4 * scale);
    this.sparks(x, y + 0.4, z, 26, 0, 0xffa23a);
    this.smokePuff(x, y + 0.5, z, 10, 0x2b2b30, 1.1 * scale, 2.6);
    this.smokePuff(x, y + 0.3, z, 6, 0xff7a2f, 0.7 * scale, 3);
    this.debris(x, y + 0.2, z, 10, 0x3f3f46, 1.2);
  }

  /** Tiền giấy bay tung tóe (ngã xe / cướp làm rơi) */
  money(x: number, y: number, z: number, count = 16): void {
    for (let i = 0; i < this.n(count); i++) {
      const p = this.solid.spawn();
      const a = Math.random() * Math.PI * 2;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(a) * (1 + Math.random() * 3);
      p.vy = 3 + Math.random() * 4;
      p.vz = Math.sin(a) * (1 + Math.random() * 3);
      p.maxLife = p.life = 1.6 + Math.random();
      p.size = 1.2;
      p.stretch = 1;
      p.gravity = 4; // tờ tiền rơi chậm, bay lả tả
      p.drag = 2.2;
      p.grow = 0;
      p.spin = (Math.random() - 0.5) * 10;
      p.bounce = false;
      p.color.set(Math.random() < 0.5 ? 0x3fae6a : 0xc69a5b);
    }
  }

  /** Lấp lánh khi nhặt tiền */
  sparkle(x: number, y: number, z: number): void {
    for (let i = 0; i < this.n(5); i++) {
      const p = this.hot.spawn();
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = (Math.random() - 0.5) * 3;
      p.vy = 1 + Math.random() * 2;
      p.vz = (Math.random() - 0.5) * 3;
      p.maxLife = p.life = 0.35;
      p.size = 1.4;
      p.stretch = 1;
      p.gravity = 2;
      p.drag = 3;
      p.grow = 0;
      p.spin = 8;
      p.bounce = false;
      p.color.set(0xfff1a8);
    }
  }

  /** Mảnh khiên vỡ màu xanh */
  shards(x: number, y: number, z: number): void {
    this.debris(x, y, z, 14, 0x7dd3fc, 1.1);
    this.sparks(x, y, z, 10, -1, 0x9fe8ff);
  }

  update(dt: number): void {
    this.hot.update(dt);
    this.solid.update(dt);
    this.smoke.update(dt);
    if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt);
      const t = 1 - this.flashT / 0.32;
      this.flash.scale.setScalar(0.4 + t * 2.6);
      (this.flash.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - t);
      if (this.flashT === 0) this.flash.visible = false;
    }
  }

  clear(): void {
    this.hot.clear();
    this.solid.clear();
    this.smoke.clear();
    this.flash.visible = false;
    this.flashT = 0;
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.group.removeFromParent();
  }
}
