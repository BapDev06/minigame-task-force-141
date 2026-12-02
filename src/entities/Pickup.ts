import * as THREE from 'three';
import { MONEY } from '../config';

export type MoneyKind = 'trail' | 'bundle' | 'stack';

/**
 * Tài nguyên dùng chung cho toàn bộ tiền rơi (object pooling, không tạo mới geometry/material).
 */
export class PickupAssets {
  readonly trailGeo = new THREE.BoxGeometry(0.68, 0.34, 0.06);
  readonly bundleGeo = new THREE.BoxGeometry(0.76, 0.42, 0.24);
  readonly stackGeo = new THREE.BoxGeometry(0.86, 0.56, 0.42);

  readonly trailMat = new THREE.MeshStandardMaterial({
    color: MONEY.COLORS.trail,
    emissive: MONEY.COLORS.trail,
    emissiveIntensity: 0.45,
    roughness: 0.35,
  });

  readonly bundleMat = new THREE.MeshStandardMaterial({
    color: MONEY.COLORS.bundle,
    emissive: MONEY.COLORS.bundle,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });

  readonly stackMat = new THREE.MeshStandardMaterial({
    color: MONEY.COLORS.stack,
    emissive: MONEY.COLORS.stack,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });

  dispose(): void {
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
  readonly mesh: THREE.Mesh;
  readonly hitbox = new THREE.Box3();

  kind: MoneyKind = 'trail';
  amount: number = MONEY.VALUES.trail;
  active = false;
  worldX = 0;
  baseY: number = MONEY.GROUND_Y;
  worldZ = 0;

  private phaseOffset = 0;

  constructor(assets: PickupAssets) {
    this.mesh = new THREE.Mesh(assets.trailGeo, assets.trailMat);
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

    if (kind === 'trail') {
      this.mesh.geometry = assets.trailGeo;
      this.mesh.material = assets.trailMat;
    } else if (kind === 'bundle') {
      this.mesh.geometry = assets.bundleGeo;
      this.mesh.material = assets.bundleMat;
    } else {
      this.mesh.geometry = assets.stackGeo;
      this.mesh.material = assets.stackMat;
    }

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

  /** Xoay tròn & nhấp nhô mượt mỗi frame */
  animate(time: number): void {
    if (!this.active) return;
    this.mesh.rotation.y = time * MONEY.SPIN_SPEED + this.phaseOffset;
    this.mesh.position.y =
      this.baseY + Math.sin(time * MONEY.BOB_SPEED + this.phaseOffset) * MONEY.BOB_AMPLITUDE;
  }

  /** Hút tờ tiền bay về phía xe người chơi khi đang bật buff Máy hút bụi */
  pullTowards(targetX: number, targetY: number, targetZ: number, dt: number, speed: number): void {
    if (!this.active) return;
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

  deactivate(): void {
    this.active = false;
    this.mesh.visible = false;
  }
}
