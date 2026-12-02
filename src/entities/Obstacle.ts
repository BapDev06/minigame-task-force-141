import * as THREE from 'three';
import { BUFF, COLLISION, COLORS, OBSTACLES, ROAD, type ObstacleSpec, type ObstacleType } from '../config';
import { LaneSystem, type LaneIndex } from '../world/LaneSystem';

/**
 * Bộ tài nguyên dùng chung cho toàn bộ Obstacle (unit geometry + material cache theo loại).
 * Giúp object pooling chạy ổn định, không tạo mới geometry/material trong suốt phiên chơi.
 */
export class ObstacleAssets {
  readonly unitBox = new THREE.BoxGeometry(1, 1, 1);
  readonly pillarMat = new THREE.MeshStandardMaterial({
    color: 0x3b4254,
    roughness: 0.85,
  });
  readonly tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xff3b30,
    emissive: 0xff2d20,
    emissiveIntensity: 1.8,
  });

  private readonly mainMats = new Map<ObstacleType, THREE.MeshStandardMaterial>();
  private readonly accentMats = new Map<ObstacleType, THREE.MeshStandardMaterial>();

  getMainMaterial(type: ObstacleType): THREE.MeshStandardMaterial {
    let mat = this.mainMats.get(type);
    if (!mat) {
      const spec = OBSTACLES[type];
      mat = new THREE.MeshStandardMaterial({
        color: spec.color,
        roughness: 0.65,
        metalness: 0.1,
      });
      this.mainMats.set(type, mat);
    }
    return mat;
  }

  getAccentMaterial(type: ObstacleType): THREE.MeshStandardMaterial {
    let mat = this.accentMats.get(type);
    if (!mat) {
      const spec = OBSTACLES[type];
      mat = new THREE.MeshStandardMaterial({
        color: spec.accentColor,
        emissive: spec.accentColor,
        emissiveIntensity: spec.avoid === 'lane' ? 0.15 : 0.45,
        roughness: 0.45,
      });
      this.accentMats.set(type, mat);
    }
    return mat;
  }

  dispose(): void {
    this.unitBox.dispose();
    this.pillarMat.dispose();
    this.tailLightMat.dispose();
    for (const mat of this.mainMats.values()) mat.dispose();
    for (const mat of this.accentMats.values()) mat.dispose();
    this.mainMats.clear();
    this.accentMats.clear();
  }
}

/**
 * Thực thể chướng ngại vật có thể tái sử dụng (object pooling).
 * Hỗ trợ cấu hình lại cho mọi ObstacleType và số làn (1–3 làn) mà không tạo mới mesh.
 */
export class Obstacle {
  readonly group = new THREE.Group();
  readonly hitbox = new THREE.Box3();
  readonly debugHelper: THREE.Box3Helper | null;

  private readonly bodyMesh: THREE.Mesh;
  private readonly accentMesh: THREE.Mesh;
  private readonly leftPillar: THREE.Mesh;
  private readonly rightPillar: THREE.Mesh;

  type: ObstacleType = 'motorbike';
  lanes: LaneIndex[] = [1];
  active = false;
  /** Đánh dấu đã xử lý Near-miss cho vật cản này hay chưa */
  nearMissChecked = false;
  /** Vật cản đã bị CSGT đẩy dạt sang lề hay chưa */
  pushedAside = false;
  private pushTargetX = 0;
  /** Tọa độ Z tâm vật cản trong thế giới */
  worldZ = 0;

  constructor(assets: ObstacleAssets, debug: boolean) {
    this.bodyMesh = new THREE.Mesh(assets.unitBox, assets.getMainMaterial('motorbike'));
    this.accentMesh = new THREE.Mesh(assets.unitBox, assets.getAccentMaterial('motorbike'));
    this.leftPillar = new THREE.Mesh(assets.unitBox, assets.pillarMat);
    this.rightPillar = new THREE.Mesh(assets.unitBox, assets.pillarMat);

    this.group.add(this.bodyMesh, this.accentMesh, this.leftPillar, this.rightPillar);
    this.group.visible = false;

    this.debugHelper = debug
      ? new THREE.Box3Helper(this.hitbox, new THREE.Color(COLORS.DEBUG_OBSTACLE_HITBOX))
      : null;
    if (this.debugHelper) {
      this.debugHelper.visible = false;
    }
  }

  get spec(): ObstacleSpec {
    return OBSTACLES[this.type];
  }

  /**
   * Kích hoạt và cấu hình lại vật cản từ pool.
   */
  activate(
    assets: ObstacleAssets,
    type: ObstacleType,
    lanes: LaneIndex[],
    worldZ: number,
  ): void {
    this.type = type;
    this.lanes = lanes;
    this.worldZ = worldZ;
    this.active = true;
    this.nearMissChecked = false;
    this.pushedAside = false;
    this.pushTargetX = 0;
    this.group.rotation.set(0, 0, 0);

    const spec = OBSTACLES[type];
    const minLane = lanes[0];
    const maxLane = lanes[lanes.length - 1];
    const centerX = (LaneSystem.laneToX(minLane) + LaneSystem.laneToX(maxLane)) / 2;
    const spanWidth =
      lanes.length === 1 ? spec.width : (maxLane - minLane) * ROAD.LANE_WIDTH + spec.width;

    this.group.position.set(centerX, 0, worldZ);

    // 1. Thân chính vật cản
    this.bodyMesh.material = assets.getMainMaterial(type);
    this.bodyMesh.scale.set(spanWidth, spec.height, spec.length);
    this.bodyMesh.position.set(0, spec.yBottom + spec.height / 2, 0);

    // 2. Chi tiết nhấn (gợi rõ cách né: đèn hậu cho xe, viền sáng cho vật nhảy/chui)
    if (spec.avoid === 'lane') {
      // Đèn hậu đỏ sáng ở mặt sau (+Z hướng về người chơi)
      this.accentMesh.material = assets.tailLightMat;
      this.accentMesh.scale.set(spanWidth * 0.72, 0.2, 0.08);
      this.accentMesh.position.set(0, spec.yBottom + spec.height * 0.48, spec.length / 2 + 0.02);
    } else if (spec.avoid === 'jump') {
      // Thanh/viền phản quang ở mép trên cùng cho vật cản thấp
      this.accentMesh.material = assets.getAccentMaterial(type);
      this.accentMesh.scale.set(spanWidth + 0.04, Math.min(0.14, spec.height * 0.45), spec.length + 0.04);
      this.accentMesh.position.set(0, spec.yBottom + spec.height - 0.05, 0);
    } else {
      // Viền sáng ở cạnh dưới vật treo để người chơi nhận ra khoảng trống chui qua
      this.accentMesh.material = assets.getAccentMaterial(type);
      this.accentMesh.scale.set(spanWidth + 0.04, 0.12, spec.length + 0.04);
      this.accentMesh.position.set(0, spec.yBottom + 0.06, 0);
    }

    // 3. Hai cột chống mỏng cho vật cản treo cao (chỉ trang trí, không nằm trong hitbox)
    const showPillars = spec.avoid === 'slide';
    this.leftPillar.visible = showPillars;
    this.rightPillar.visible = showPillars;
    if (showPillars) {
      const pillarHeight = spec.yBottom + spec.height;
      const halfSpan = spanWidth / 2 + 0.08;
      this.leftPillar.scale.set(0.1, pillarHeight, 0.1);
      this.leftPillar.position.set(-halfSpan, pillarHeight / 2, 0);
      this.rightPillar.scale.set(0.1, pillarHeight, 0.1);
      this.rightPillar.position.set(halfSpan, pillarHeight / 2, 0);
    }

    // 4. Tính hitbox AABB thu nhỏ 10% so với mesh (luật Hitbox công bằng trong GDD)
    const shrink = 1 - COLLISION.OBSTACLE_HITBOX_SHRINK;
    const hitHalfW = (spanWidth * shrink) / 2;
    const hitHalfL = (spec.length * shrink) / 2;
    const hitHeight = spec.height * shrink;
    const hitYOffset = (spec.height - hitHeight) / 2;

    this.hitbox.min.set(
      centerX - hitHalfW,
      spec.yBottom + hitYOffset,
      worldZ - hitHalfL,
    );
    this.hitbox.max.set(
      centerX + hitHalfW,
      spec.yBottom + hitYOffset + hitHeight,
      worldZ + hitHalfL,
    );

    this.group.visible = true;
    if (this.debugHelper) {
      this.debugHelper.visible = true;
      this.debugHelper.updateMatrixWorld(true);
    }
  }

  /** CSGT Dọn đường: đánh dấu đẩy vật cản trượt dạt sang lề gần nhất */
  triggerPushAside(): void {
    if (this.pushedAside || !this.active) return;
    this.pushedAside = true;
    this.nearMissChecked = true;
    const dir = this.group.position.x < 0 ? -1 : 1;
    this.pushTargetX = dir * BUFF.CSGT_PUSH_OFFSET_X;
    if (this.debugHelper) {
      this.debugHelper.visible = false;
    }
  }

  /** Cập nhật tween trượt sang lề cho vật cản bị CSGT đẩy */
  updatePush(dt: number): void {
    if (!this.active || !this.pushedAside) return;
    const alpha = 1 - Math.exp(-BUFF.CSGT_PUSH_LERP * dt);
    this.group.position.x = THREE.MathUtils.lerp(this.group.position.x, this.pushTargetX, alpha);
    const dir = this.pushTargetX < 0 ? 1 : -1;
    this.group.rotation.y = THREE.MathUtils.lerp(this.group.rotation.y, dir * 0.45, alpha);
  }

  /** Khiên CSCĐ đỡ đòn: phá vỡ/ẩn ngay vật cản vừa va chạm */
  shatter(): void {
    this.deactivate();
  }

  deactivate(): void {
    this.active = false;
    this.pushedAside = false;
    this.group.visible = false;
    if (this.debugHelper) {
      this.debugHelper.visible = false;
    }
  }

  dispose(): void {
    if (this.debugHelper) {
      this.debugHelper.geometry.dispose();
      const mat = this.debugHelper.material;
      if (Array.isArray(mat)) {
        for (const m of mat) m.dispose();
      } else {
        mat.dispose();
      }
    }
  }
}
