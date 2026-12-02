import * as THREE from 'three';
import { BUFF, COLORS, type BuffType } from '../config';
import { AnimationLibrary } from '../characters/AnimationLibrary';

/**
 * Tài nguyên dùng chung cho 3 biểu tượng buff trên đường (object pooling).
 */
export class BuffPickupAssets {
  // CSGT: trụ gậy chỉ huy / còi vàng
  readonly csgtGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.9, 10);
  // CSCĐ: tấm khiên xanh lục
  readonly cscdGeo = new THREE.BoxGeometry(0.76, 0.92, 0.22);
  // Máy hút bụi: khối trụ ngang + bầu cyan
  readonly vacuumGeo = new THREE.OctahedronGeometry(0.46, 0);

  readonly csgtMat = new THREE.MeshStandardMaterial({
    color: COLORS.BUFF_CSGT,
    emissive: COLORS.BUFF_CSGT,
    emissiveIntensity: 0.95,
    roughness: 0.25,
  });

  readonly cscdMat = new THREE.MeshStandardMaterial({
    color: COLORS.BUFF_CSCD,
    emissive: 0x6ea84f,
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });

  readonly vacuumMat = new THREE.MeshStandardMaterial({
    color: COLORS.BUFF_VACUUM,
    emissive: COLORS.BUFF_VACUUM,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });

  readonly ringGeo = new THREE.TorusGeometry(0.62, 0.05, 8, 20);
  readonly ringMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0.65,
  });

  dispose(): void {
    this.csgtGeo.dispose();
    this.cscdGeo.dispose();
    this.vacuumGeo.dispose();
    this.ringGeo.dispose();
    this.csgtMat.dispose();
    this.cscdMat.dispose();
    this.vacuumMat.dispose();
    this.ringMat.dispose();
  }
}

/**
 * Vật phẩm buff đặt vào `buffSlots` của segment (object pooling).
 */
export class BuffPickup {
  readonly group = new THREE.Group();
  readonly hitbox = new THREE.Box3();

  private readonly iconMesh: THREE.Mesh;
  private readonly ringMesh: THREE.Mesh;
  private vacuumModel: THREE.Object3D | null = null;
  private baseY: number = BUFF.PICKUP_Y;

  type: BuffType = 'cscd';
  active = false;
  worldX = 0;
  worldZ = 0;
  private phaseOffset = 0;

  constructor(assets: BuffPickupAssets) {
    this.iconMesh = new THREE.Mesh(assets.cscdGeo, assets.cscdMat);
    this.ringMesh = new THREE.Mesh(assets.ringGeo, assets.ringMat);
    this.ringMesh.rotation.x = Math.PI / 2;
    this.ringMesh.position.y = -0.5;

    this.group.add(this.iconMesh, this.ringMesh);
    this.group.visible = false;
  }

  /** yOffset: đặt trên nóc xe tải (độ cao mặt đỡ) */
  activate(assets: BuffPickupAssets, type: BuffType, worldX: number, worldZ: number, yOffset = 0): void {
    this.baseY = BUFF.PICKUP_Y + yOffset;
    this.type = type;
    this.worldX = worldX;
    this.worldZ = worldZ;
    this.active = true;
    this.phaseOffset = worldZ * 0.2;

    if (type === 'csgt') {
      this.iconMesh.geometry = assets.csgtGeo;
      this.iconMesh.material = assets.csgtMat;
    } else if (type === 'cscd') {
      this.iconMesh.geometry = assets.cscdGeo;
      this.iconMesh.material = assets.cscdMat;
    } else {
      this.iconMesh.geometry = assets.vacuumGeo;
      this.iconMesh.material = assets.vacuumMat;
    }
    // Máy hút bụi: dùng model item_vacuum.glb nếu có
    if (type === 'vacuum' && !this.vacuumModel) {
      const gltf = AnimationLibrary.getInstance().getModel('item_vacuum');
      if (gltf) {
        this.vacuumModel = gltf.scene.clone(true);
        this.vacuumModel.userData.shared = true;
        this.vacuumModel.scale.multiplyScalar(1.25);
        this.vacuumModel.position.set(0, -0.3, 0);
        this.group.add(this.vacuumModel);
      }
    }
    if (this.vacuumModel) this.vacuumModel.visible = type === 'vacuum';
    this.iconMesh.visible = !(type === 'vacuum' && this.vacuumModel);

    this.group.position.set(worldX, this.baseY, worldZ);
    this.group.visible = true;

    this.hitbox.min.set(
      worldX - BUFF.HITBOX_HALF_WIDTH,
      this.baseY - BUFF.HITBOX_HALF_HEIGHT,
      worldZ - BUFF.HITBOX_HALF_LENGTH,
    );
    this.hitbox.max.set(
      worldX + BUFF.HITBOX_HALF_WIDTH,
      this.baseY + BUFF.HITBOX_HALF_HEIGHT,
      worldZ + BUFF.HITBOX_HALF_LENGTH,
    );
  }

  animate(time: number): void {
    if (!this.active) return;
    this.iconMesh.rotation.y = time * 2.6 + this.phaseOffset;
    this.group.position.y = this.baseY + Math.sin(time * 4 + this.phaseOffset) * 0.16;
    if (this.vacuumModel?.visible) this.vacuumModel.rotation.y = time * 2.6 + this.phaseOffset;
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
    this.group.position.z += dz;
  }

  /** Cập nhật vị trí theo vật đang bám */
  syncFollow(): void {
    if (!this.follow || !this.follow.active) return;
    this.shiftZ(this.follow.worldZ + this.followOffset - this.worldZ);
  }

  deactivate(): void {
    this.follow = null;
    this.active = false;
    this.group.visible = false;
  }
}
