import * as THREE from 'three';
import { COLORS, PHASE_1, THIEF } from '../config';
import type { Rng } from '../core/Rng';
import type { Obstacle } from './Obstacle';
import { LaneSystem, type LaneIndex } from '../world/LaneSystem';

/**
 * Thực thể Tên cướp (Kền Kền) luôn chạy phía trước người chơi.
 * Khoảng cách thực tế là biến logic `gap` (mét) do PhaseSystem quản lý;
 * vị trí hiển thị 3D suy ra từ `gap` để người chơi luôn thấy đèn hậu đỏ phía trước.
 */
export class Thief {
  readonly group = new THREE.Group();

  private readonly visualRoot = new THREE.Group();
  private readonly tailLightGlow: THREE.PointLight;
  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];

  private currentLane: LaneIndex = 1;
  private x = LaneSystem.laneToX(1);
  private z = -THIEF.VISUAL_DIST_MAX;
  private aiTimer = 2.0;
  private animTime = 0;
  private _isResting = false;

  constructor() {
    this.group.name = 'Thief';
    this.group.add(this.visualRoot);
    this.tailLightGlow = this.buildPlaceholderMesh();
    this.group.position.set(this.x, 0, this.z);
  }

  get lane(): LaneIndex {
    return this.currentLane;
  }

  get worldZ(): number {
    return this.z;
  }

  get worldX(): number {
    return this.x;
  }

  get isResting(): boolean {
    return this._isResting;
  }

  private buildPlaceholderMesh(): THREE.PointLight {
    // Thân xe + áo khoác đen
    const bodyGeo = new THREE.BoxGeometry(THIEF.WIDTH, THIEF.HEIGHT, THIEF.LENGTH);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: COLORS.THIEF_BODY,
      roughness: 0.45,
      metalness: 0.25,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = THIEF.HEIGHT / 2;
    this.visualRoot.add(body);

    // Bao tiền rách ôm sau yên
    const bagGeo = new THREE.BoxGeometry(0.62, 0.52, 0.58);
    const bagMat = new THREE.MeshStandardMaterial({
      color: COLORS.THIEF_BAG,
      roughness: 0.8,
    });
    const bag = new THREE.Mesh(bagGeo, bagMat);
    bag.position.set(0, 1.05, 0.55);
    this.visualRoot.add(bag);

    // Đèn hậu đỏ nổi bật hướng về người chơi (+Z)
    const tailGeo = new THREE.BoxGeometry(0.54, 0.2, 0.1);
    const tailMat = new THREE.MeshStandardMaterial({
      color: COLORS.THIEF_TAILLIGHT,
      emissive: COLORS.THIEF_TAILLIGHT,
      emissiveIntensity: 3.0,
    });
    const tail = new THREE.Mesh(tailGeo, tailMat);
    tail.position.set(0, 0.82, THIEF.LENGTH / 2 + 0.04);
    this.visualRoot.add(tail);

    // Ánh sáng đỏ hắt nhẹ xuống mặt đường phía sau xe cướp
    const glow = new THREE.PointLight(COLORS.THIEF_TAILLIGHT, 5.5, 11, 1.6);
    glow.position.set(0, 0.9, THIEF.LENGTH / 2 + 0.4);
    this.visualRoot.add(glow);

    this.disposableGeometries.push(bodyGeo, bagGeo, tailGeo);
    this.disposableMaterials.push(bodyMat, bagMat, tailMat);
    return glow;
  }

  setResting(resting: boolean): void {
    this._isResting = resting;
    if (resting) {
      // Tấp vào lề phải hoặc trái khi nghỉ mệt cho đúng kịch bản GDD
      this.currentLane = this.currentLane === 1 ? 2 : this.currentLane;
    }
  }

  /**
   * Ánh xạ gap logic (30..150m) sang khoảng cách hiển thị trực quan phía trước người chơi.
   */
  private gapToVisualDistance(gap: number): number {
    const ratio = THREE.MathUtils.clamp(
      (gap - PHASE_1.GAP_MIN) / (PHASE_1.GAP_MAX - PHASE_1.GAP_MIN),
      0,
      1,
    );
    return THREE.MathUtils.lerp(THIEF.VISUAL_DIST_MIN, THIEF.VISUAL_DIST_MAX, ratio);
  }

  update(
    dt: number,
    playerZ: number,
    gap: number,
    obstacles: readonly Obstacle[],
    rng: Rng,
    phase: 1 | 2 | 3 = 1,
    mashRatio = 0,
  ): void {
    this.animTime += dt;

    // 1. Vị trí Z hiển thị suy ra từ biến logic gap & phase hiện tại
    let visualDist: number;
    if (phase === 3) {
      // Phase 3: xe người chơi nhích sát đuôi xe cướp theo % thanh húc (5.2m -> 2.15m)
      visualDist = THREE.MathUtils.lerp(5.2, 2.15, mashRatio);
    } else if (phase === 2) {
      // Phase 2: cướp luôn hiện rõ ngay trước mặt 10–15m
      visualDist = THREE.MathUtils.clamp(gap * 0.72, 9.5, 15.5);
    } else {
      visualDist = this.gapToVisualDistance(gap);
    }
    this.z = playerZ - visualDist;

    // 2. Phase 3: cướp chạy giữa đường đê và loạng choạng dần theo % thanh húc
    if (phase === 3) {
      this.currentLane = 1;
      const wobble = Math.sin(this.animTime * (8 + mashRatio * 14)) * (0.25 + mashRatio * 0.65);
      this.x = wobble;
      this.visualRoot.rotation.z = -wobble * 0.35;
      this.visualRoot.position.y = Math.abs(Math.sin(this.animTime * 16)) * 0.05 * mashRatio;
      this.tailLightGlow.intensity = 6.5;
      this.group.position.set(this.x, 0, this.z);
      return;
    }

    // 3. Phase 1 & 2: chủ động né vật cản gần phía trước; nếu không nghỉ thì đổi làn ngẫu nhiên
    const safeLane = this.findSafeLane(obstacles, rng);
    if (safeLane !== null && safeLane !== this.currentLane) {
      this.currentLane = safeLane;
      this.aiTimer = rng.range(THIEF.AI_MIN_HOLD_TIME, THIEF.AI_MAX_HOLD_TIME);
    } else if (!this._isResting) {
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) {
        this.aiTimer = rng.range(THIEF.AI_MIN_HOLD_TIME, THIEF.AI_MAX_HOLD_TIME);
        const candidates = this.getSafeLanes(obstacles).filter((ln) => ln !== this.currentLane);
        if (candidates.length > 0) {
          this.currentLane = rng.pick(candidates);
        }
      }
    }

    // 4. Di chuyển ngang mượt sang làn mục tiêu
    const targetX = LaneSystem.laneToX(this.currentLane);
    const prevX = this.x;
    const lerpAlpha = 1 - Math.exp(-THIEF.LANE_CHANGE_SPEED * dt);
    this.x = THREE.MathUtils.lerp(this.x, targetX, lerpAlpha);
    const vx = (this.x - prevX) / Math.max(dt, 0.001);

    // 5. Nghiêng thân xe khi lạng & nhịp thở dốc khi đang nghỉ mệt
    this.visualRoot.rotation.z = THREE.MathUtils.clamp(-vx * 0.05, -0.25, 0.25);
    if (this._isResting) {
      const pant = Math.sin(this.animTime * 14) * 0.06;
      this.visualRoot.position.y = Math.abs(pant);
      this.tailLightGlow.intensity = 3.5 + Math.sin(this.animTime * 10) * 1.5;
    } else {
      this.visualRoot.position.y = 0;
      this.tailLightGlow.intensity = 5.5;
    }

    this.group.position.set(this.x, 0, this.z);
  }

  /** Trả về danh sách các làn không bị vật cản chặn trong tầm gần xe cướp */
  private getSafeLanes(obstacles: readonly Obstacle[]): LaneIndex[] {
    const blocked = [false, false, false];
    for (const obs of obstacles) {
      if (!obs.active) continue;
      // Kiểm tra vật cản nằm gần vị trí hiện tại hoặc sắp tới trước mặt cướp (14m)
      const dz = this.z - obs.worldZ; // > 0 nghĩa là vật cản ở phía trước cướp
      if (dz > -3 && dz < 16) {
        for (const ln of obs.lanes) {
          blocked[ln] = true;
        }
      }
    }
    const safe: LaneIndex[] = [];
    for (const ln of [0, 1, 2] as const) {
      if (!blocked[ln]) safe.push(ln);
    }
    return safe;
  }

  /** Nếu làn hiện tại sắp vướng vật cản, chọn 1 làn an toàn để né */
  private findSafeLane(obstacles: readonly Obstacle[], rng: Rng): LaneIndex | null {
    const safe = this.getSafeLanes(obstacles);
    if (safe.includes(this.currentLane) || safe.length === 0) {
      return null;
    }
    return rng.pick(safe);
  }

  reset(): void {
    this.currentLane = 1;
    this.x = LaneSystem.laneToX(1);
    this.z = -THIEF.VISUAL_DIST_MAX;
    this.aiTimer = 2.0;
    this.animTime = 0;
    this._isResting = false;
    this.visualRoot.position.set(0, 0, 0);
    this.visualRoot.rotation.set(0, 0, 0);
    this.group.position.set(this.x, 0, this.z);
  }

  dispose(): void {
    for (const geo of this.disposableGeometries) geo.dispose();
    for (const mat of this.disposableMaterials) mat.dispose();
    this.disposableGeometries.length = 0;
    this.disposableMaterials.length = 0;
  }
}
