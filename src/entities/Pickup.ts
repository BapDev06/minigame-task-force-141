import * as THREE from 'three';
import { MONEY } from '../config';
import { AnimationLibrary } from '../characters/AnimationLibrary';

/** Cọc tiền trong cash_stacks.glb cho từng mệnh giá */
const CASH_NODE: Record<'trail' | 'bundle' | 'stack', { node: string; scale: number; count: number }> = {
  trail: { node: 'Cash_10000', scale: 3.0, count: 1 },
  bundle: { node: 'Cash_100000', scale: 3.4, count: 2 },
  stack: { node: 'Cash_500000', scale: 3.8, count: 3 },
};

export type MoneyKind = 'trail' | 'bundle' | 'stack';

/**
 * Tài nguyên dùng chung cho toàn bộ tiền rơi (object pooling, không tạo mới geometry/material).
 */
export class PickupAssets {
  readonly trailGeo = new THREE.BoxGeometry(0.68, 0.34, 0.06);
  readonly bundleGeo = new THREE.BoxGeometry(0.76, 0.42, 0.24);
  readonly stackGeo = new THREE.BoxGeometry(0.86, 0.56, 0.42);

  readonly trailMat = new THREE.MeshLambertMaterial({
    color: MONEY.COLORS.trail,
    emissive: MONEY.COLORS.trail,
    emissiveIntensity: 0.45,
  });

  readonly bundleMat = new THREE.MeshLambertMaterial({
    color: MONEY.COLORS.bundle,
    emissive: MONEY.COLORS.bundle,
    emissiveIntensity: 0.55,
  });

  readonly stackMat = new THREE.MeshLambertMaterial({
    color: MONEY.COLORS.stack,
    emissive: MONEY.COLORS.stack,
    emissiveIntensity: 0.85,
  });

  private readonly cashMats = new Map<MoneyKind, THREE.MeshStandardMaterial>();

  /** Dựng hình 1 mệnh giá: cọc tiền GLB dựng đứng, tự phát sáng nhẹ; thiếu model → khối màu */
  buildKind(kind: MoneyKind): THREE.Object3D {
    const gltf = AnimationLibrary.getInstance().getModel('cash_stacks');
    const src = gltf?.scene.getObjectByName(CASH_NODE[kind].node) as THREE.Mesh | undefined;
    if (!src?.isMesh) {
      const geo = kind === 'trail' ? this.trailGeo : kind === 'bundle' ? this.bundleGeo : this.stackGeo;
      const mat = kind === 'trail' ? this.trailMat : kind === 'bundle' ? this.bundleMat : this.stackMat;
      return new THREE.Mesh(geo, mat);
    }
    let mat = this.cashMats.get(kind);
    if (!mat) {
      mat = (src.material as THREE.MeshStandardMaterial).clone();
      mat.emissive = new THREE.Color(0xffffff);
      mat.emissiveMap = mat.map;
      mat.emissiveIntensity = 0.5;
      mat.metalness = 0;
      this.cashMats.set(kind, mat);
    }
    const g = new THREE.Group();
    const { scale, count } = CASH_NODE[kind];
    for (let i = 0; i < count; i++) {
      const cash = new THREE.Mesh(src.geometry, mat);
      cash.scale.copy(src.scale).multiplyScalar(scale);
      cash.rotation.x = Math.PI / 2;
      cash.position.set((i - (count - 1) / 2) * 0.08, i * 0.06 - 0.2, -i * 0.05);
      cash.rotation.z = (i - (count - 1) / 2) * 0.25;
      g.add(cash);
    }
    return g;
  }

  dispose(): void {
    for (const m of this.cashMats.values()) m.dispose();
    this.trailGeo.dispose();
    this.bundleGeo.dispose();
    this.stackGeo.dispose();
    this.trailMat.dispose();
    this.bundleMat.dispose();
    this.stackMat.dispose();
  }
}

/**
 * Vật phẩm tiền rơi có thể tái sử dụng (trail 10k, bundle 100k, stack 500k).
 * Tự xoay tròn + lắc lư nhấp nhô, hitbox rộng để người chơi dễ nhặt.
 */
export class Pickup {
  readonly mesh = new THREE.Group();
  private readonly kindMeshes = new Map<MoneyKind, THREE.Object3D>();
  /** Bản sao cọc tiền hiện ra khi đang Nhân đôi tiền */
  private readonly twinMeshes = new Map<MoneyKind, THREE.Object3D>();
  /** Độ dày 1 cọc tiền (đo 1 lần theo loại) để chồng cọc thứ 2 lên trên */
  private readonly stackHeight = new Map<MoneyKind, number>();
  /** 0 → 1: tiến trình tách đôi (hoạt ảnh bật nảy) */
  private split = 0;
  readonly hitbox = new THREE.Box3();

  kind: MoneyKind = 'trail';
  amount: number = MONEY.VALUES.trail;
  active = false;
  worldX = 0;
  baseY: number = MONEY.GROUND_Y;
  worldZ = 0;

  private phaseOffset = 0;

  constructor() {
    this.mesh.visible = false;
  }

  activate(
    assets: PickupAssets,
    kind: MoneyKind,
    worldX: number,
    baseY: number,
    worldZ: number,
  ): void {
    this.kind = kind;
    this.amount = MONEY.VALUES[kind];
    this.worldX = worldX;
    this.baseY = baseY;
    this.worldZ = worldZ;
    this.active = true;
    this.phaseOffset = worldZ * 0.35;

    let child = this.kindMeshes.get(kind);
    if (!child) {
      child = assets.buildKind(kind);
      this.kindMeshes.set(kind, child);
      this.mesh.add(child);
    }
    for (const [k, m] of this.kindMeshes) m.visible = k === kind;
    let twin = this.twinMeshes.get(kind);
    if (!twin) {
      twin = assets.buildKind(kind);
      this.twinMeshes.set(kind, twin);
      this.mesh.add(twin);
    }
    for (const m of this.twinMeshes.values()) m.visible = false;
    this.split = 0;
    this.applySplit();

    this.mesh.position.set(worldX, baseY, worldZ);
    this.mesh.rotation.set(0.18, this.phaseOffset, 0);
    this.mesh.visible = true;

    this.hitbox.min.set(
      worldX - MONEY.HITBOX_HALF_WIDTH,
      baseY - MONEY.HITBOX_HALF_HEIGHT,
      worldZ - MONEY.HITBOX_HALF_LENGTH,
    );
    this.hitbox.max.set(
      worldX + MONEY.HITBOX_HALF_WIDTH,
      baseY + MONEY.HITBOX_HALF_HEIGHT,
      worldZ + MONEY.HITBOX_HALF_LENGTH,
    );
  }

  /** Đặt vị trí 2 cọc tiền theo tiến trình tách đôi (easeOutBack để bật nảy) */
  private applySplit(): void {
    const main = this.kindMeshes.get(this.kind);
    const twin = this.twinMeshes.get(this.kind);
    if (!main || !twin) return;
    const t = this.split;
    const c = 2.2;
    const e = t <= 0 ? 0 : 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
    // Cọc thứ 2 bật lên chồng đúng trên cọc gốc (xếp dọc như cọc tiền)
    let h = this.stackHeight.get(this.kind);
    if (h === undefined) {
      main.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(main);
      const sy = this.mesh.scale.y || 1;
      h = Math.max(0.08, ((box.max.y - box.min.y) / sy) * 0.92);
      this.stackHeight.set(this.kind, h);
    }
    main.position.x = 0;
    twin.position.x = 0;
    twin.position.y = main.position.y + h * e;
    twin.visible = t > 0.01;
    twin.scale.setScalar(Math.max(0.001, Math.min(1, t * 3)));
  }

  /** Xoay tròn & nhấp nhô mượt mỗi frame; doubled = đang Nhân đôi tiền (tách thành 2 cọc) */
  animate(time: number, doubled = false, dt = 1 / 60): void {
    if (!this.active) return;
    const target = doubled ? 1 : 0;
    if (this.split !== target) {
      this.split = doubled ? Math.min(1, this.split + dt / 0.35) : Math.max(0, this.split - dt / 0.2);
      this.applySplit();
    }
    this.mesh.rotation.y = time * MONEY.SPIN_SPEED + this.phaseOffset;
    this.mesh.position.y =
      this.baseY + Math.sin(time * MONEY.BOB_SPEED + this.phaseOffset) * MONEY.BOB_AMPLITUDE;
  }

  /** Hút tờ tiền bay về phía xe người chơi khi đang bật buff Máy hút bụi */
  pullTowards(targetX: number, targetY: number, targetZ: number, dt: number, speed: number): void {
    if (!this.active) return;
    // Gỡ bám nóc xe tải để tiền bay tự do về phía xe (nhất là khi CSGT đẩy xe tải dạt lề)
    this.follow = null;
    const dx = targetX - this.worldX;
    const dy = targetY - this.baseY;
    const dz = targetZ - this.worldZ;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.001) return;

    const step = Math.min(dist, speed * dt);
    const ratio = step / dist;
    this.worldX += dx * ratio;
    this.baseY += dy * ratio;
    this.worldZ += dz * ratio;

    this.mesh.position.set(this.worldX, this.baseY, this.worldZ);
    this.hitbox.min.set(
      this.worldX - MONEY.HITBOX_HALF_WIDTH,
      this.baseY - MONEY.HITBOX_HALF_HEIGHT,
      this.worldZ - MONEY.HITBOX_HALF_LENGTH,
    );
    this.hitbox.max.set(
      this.worldX + MONEY.HITBOX_HALF_WIDTH,
      this.baseY + MONEY.HITBOX_HALF_HEIGHT,
      this.worldZ + MONEY.HITBOX_HALF_LENGTH,
    );
  }


  /** Bám theo 1 vật đang chạy (tiền / buff trên nóc xe tải) */
  follow: { worldZ: number; active: boolean } | null = null;
  followOffset = 0;

  /** Dịch theo trục Z (cả hình lẫn hitbox) */
  shiftZ(dz: number): void {
    if (dz === 0) return;
    this.worldZ += dz;
    this.hitbox.min.z += dz;
    this.hitbox.max.z += dz;
    this.mesh.position.z += dz;
  }

  /** Cập nhật vị trí theo vật đang bám */
  syncFollow(): void {
    if (!this.follow || !this.follow.active) return;
    this.shiftZ(this.follow.worldZ + this.followOffset - this.worldZ);
  }

  deactivate(): void {
    this.follow = null;
    this.active = false;
    this.mesh.visible = false;
  }
}
