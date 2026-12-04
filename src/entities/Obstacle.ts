import * as THREE from 'three';
import { bakeStatic } from '../world/StaticBaker';
import { BUFF, COLLISION, OUTLINE, COLORS, CROSS, DROP, OBSTACLES, PEDESTRIAN, PHASE_2, ROAD, TRAFFIC, TRUCK, type ObstacleSpec, type ObstacleType, OBSTACLE_LIGHT } from '../config';
import { addSelfLight } from './SelfLight';
import { LaneSystem, type LaneIndex } from '../world/LaneSystem';
import { buildObstacleMesh, type ObstacleAnimRefs } from './ObstacleMeshes';
import { addOutline } from '../systems/HighlightOutline';

export type CrossEnter = 'left' | 'right';

export interface ObstacleActivateOptions {
  /** Đồ cướp hất xuống: rơi từ trên cao xuống mặt đường (0,3s) */
  toss?: boolean;
  /** Lăn về phía người chơi với tốc độ này (m/s) */
  roll?: number;
  /** Xe ngược chiều bị bom: chạy tới, trúng bom rồi xoay ngang chặn làn (chỉ có va chạm khi đã dừng) */
  wreck?: boolean;
  /** Xe ưu tiên (cấp cứu / cứu hoả): lao ngược chiều về phía người chơi với tốc độ này (m/s) */
  rush?: number;
  /** Xe ở ngã tư: chờ trên đường ngang rồi lao ra chặn làn */
  enter?: CrossEnter;
  /** Cột điện do cướp thả: đổ xuống trong DROP.POLE_FALL_SEC rồi mới có va chạm */
  falling?: boolean;
  /** Hệ số chạy của xe (TRAFFIC.K_SAME / K_ONCOMING); 0 = đứng yên */
  traffic?: number;
  /** Phía gốc khi đổ: -1 = lề trái (mặc định), 1 = lề phải */
  fallSide?: -1 | 1;
  /** Đứng rung lắc bao lâu (giây) trước khi bắt đầu đổ — khớp thời gian cảnh báo */
  holdSec?: number;
}

/**
 * Chướng ngại vật tái sử dụng (object pooling theo khóa loại + số làn, vì mỗi loại có hình riêng).
 * Hitbox luôn lấy từ OBSTACLES (nhỏ hơn hình 10%), KHÔNG lấy từ bounding box của mesh.
 */
export class Obstacle {
  readonly group = new THREE.Group();
  readonly hitbox = new THREE.Box3();
  readonly debugHelper: THREE.Box3Helper | null;
  readonly type: ObstacleType;
  readonly laneSpan: number;

  /** Phần hình ảnh: tách riêng để xoay (xe ngã tư) / đổ (cột điện) quanh gốc */
  private readonly body = new THREE.Group();
  private readonly anim: ObstacleAnimRefs;

  lanes: LaneIndex[] = [1];
  active = false;
  nearMissChecked = false;
  /** Người chơi vừa cạ nhẹ vật này (bỏ qua va chạm với nó trong lúc choáng) */
  grazed = false;
  pushedAside = false;
  /** Đã cộng điểm "lướt nóc xe tải" chưa */
  surfAwarded = false;
  /** Đã báo biển cảnh báo cho vật nguy hiểm này chưa */
  warned = false;
  worldZ = 0;
  centerX = 0;

  private pushTargetX = 0;
  private animTime = Math.random() * 10;

  // Ngã tư
  enter: CrossEnter | null = null;
  private crossState: 'wait' | 'dash' | 'stopped' = 'stopped';
  private crossT = 0;
  private crossFromX = 0;
  private crossToX = 0;
  /** Vừa lao ra (để Game phát còi + cảnh báo) */
  crossJustTriggered = false;

  // Cột điện đổ
  private fallT = 1;
  private fallSide: -1 | 1 = -1;
  /** Thời gian còn đứng rung lắc trước khi đổ */
  private holdT = 0;
  /** Đồng hồ cảnh xe mất lái (-1 = không/đã dừng hẳn) */
  private wreckClock = -1;
  /** Làn xe chạy tới trước khi mất lái (lệch so với tâm 2 làn) */
  private wreckFromX = 0;
  /** Tiến trình rơi xuống đường (-1 = không) */
  private tossT = -1;
  private rollV = 0;
  /** Chiều chạy của tàu metro trên cầu vượt */
  private trainDir: -1 | 1 = 1;
  /** Vừa đổ chạm đất (để Game phát tia lửa + bụi) */
  fallJustLanded = false;

  // Giao thông chạy: vị trí thiết kế & hệ số k
  designZ = 0;
  trafficK = 0;
  private wheelSpin = 0;

  constructor(type: ObstacleType, laneSpan: number, debug: boolean) {
    this.type = type;
    this.laneSpan = laneSpan;
    const built = buildObstacleMesh(type, laneSpan);
    this.anim = built.anim;
    this.body.add(built.group);
    this.group.add(this.body);
    // Gộp các khối tĩnh của vật cản (giữ riêng phần có hoạt ảnh)
    const a = built.anim;
    bakeStatic(built.group, [...a.sway, ...a.blink, ...a.wheels, ...a.hazard, ...a.train, ...a.spin, ...a.characters.map((c) => c.root)]);
    addSelfLight(built.group, OBSTACLE_LIGHT.SELF_LIGHT);
    if (this.isDanger) addOutline(built.group, OUTLINE.DANGER_COLOR);
    this.group.visible = false;

    this.debugHelper = debug ? new THREE.Box3Helper(this.hitbox, new THREE.Color(COLORS.DEBUG_OBSTACLE_HITBOX)) : null;
    this.debugHelper?.layers.set(COLORS.DEBUG_LAYER);
    if (this.debugHelper) this.debugHelper.visible = false;
  }

  static poolKey(type: ObstacleType, laneSpan: number): string {
    return `${type}:${laneSpan}`;
  }

  get spec(): ObstacleSpec {
    return OBSTACLES[this.type] as ObstacleSpec;
  }

  /** Vật cản có va chạm AABB thông thường (xe tải dùng kiểm tra thành xe riêng, ngã tư không va chạm) */
  get collidable(): boolean {
    return this.active && !this.pushedAside && this.spec.avoid !== 'none' && this.fallT >= 1 && this.wreckClock < 0;
  }

  /** Vật nguy hiểm: viền đỏ + biển cảnh báo khi tới gần */
  get isDanger(): boolean {
    return OUTLINE.DANGER_OBSTACLES.includes(this.type);
  }

  get isTruck(): boolean {
    return this.spec.avoid === 'ramp';
  }

  /** Xe ngã tư đang đứng chờ ngoài đường (chưa chặn làn) */
  get isWaitingToCross(): boolean {
    return this.enter !== null && this.crossState === 'wait';
  }

  activate(lanes: LaneIndex[], worldZ: number, opts: ObstacleActivateOptions = {}): void {
    this.lanes = lanes;
    this.worldZ = worldZ;
    this.active = true;
    this.nearMissChecked = false;
    this.grazed = false;
    this.pushedAside = false;
    this.surfAwarded = false;
    this.warned = false;
    this.crossJustTriggered = false;
    this.fallJustLanded = false;
    this.enter = opts.enter ?? null;
    this.fallT = opts.falling ? 0 : 1;
    this.fallSide = opts.fallSide ?? -1;
    this.holdT = opts.falling ? (opts.holdSec ?? 0) : 0;
    this.trainDir = Math.floor(Math.abs(worldZ)) % 2 === 0 ? 1 : -1;
    // Đổ từ lề phải: lật gương hình (gốc cột / khung biển nằm bên phải)
    this.body.scale.x = -this.fallSide;
    this.designZ = worldZ;
    this.trafficK = this.enter ? 0 : (opts.traffic ?? 0);
    // Xe chưa tới tầm: đứng chờ ở vị trí xa (ẩn trong sương)
    if (this.trafficK !== 0) this.worldZ = worldZ + this.trafficK * TRAFFIC.ENGAGE_DIST;

    const minLane = lanes[0];
    const maxLane = lanes[lanes.length - 1];
    this.centerX = (LaneSystem.laneToX(minLane) + LaneSystem.laneToX(maxLane)) / 2;
    if (this.type === 'crossroad') this.centerX = 0;

    this.group.position.set(this.centerX, 0, this.worldZ);
    // Xe ngược chiều quay đầu về phía người chơi
    this.group.rotation.set(0, this.trafficK < 0 ? Math.PI : 0, 0);
    this.body.rotation.set(0, 0, 0);
    this.body.position.set(0, 0, 0);
    for (const h of this.anim.hazard) h.visible = false;
    this.tossT = opts.toss ? 0 : -1;
    this.rollV = opts.roll ?? opts.rush ?? 0;
    // Xe ưu tiên: đầu xe quay về phía người chơi, bánh xe quay theo tốc độ
    if (opts.rush) this.group.rotation.set(0, Math.PI, 0);
    for (const s of this.anim.spin) s.rotation.x = 0;
    this.wreckClock = -1;
    if (opts.wreck) {
      this.wreckClock = 0;
      this.wreckFromX = (Math.random() < 0.5 ? -1 : 1) * (ROAD.LANE_WIDTH / 2);
      this.body.position.x = this.wreckFromX;
      this.body.rotation.y = Math.PI; // đầu xe quay về phía người chơi
    }

    if (this.enter) {
      // Xe quay ngang 90°, đứng chờ trên đường ngang; điểm dừng: mép trong chạm ranh làn `lane`
      const side = this.enter === 'left' ? -1 : 1;
      const lane = this.enter === 'left' ? maxLane : minLane;
      const len = this.spec.length;
      const boundary = LaneSystem.laneToX(lane) - side * (ROAD.LANE_WIDTH / 2);
      this.crossToX = boundary + side * (len / 2);
      this.crossFromX = side * (ROAD.WIDTH / 2 + CROSS.WAIT_OFFSET_X);
      this.centerX = this.crossFromX;
      this.group.position.x = this.crossFromX;
      this.group.rotation.y = side * (Math.PI / 2);
      this.crossState = 'wait';
      this.crossT = 0;
      if (this.type === 'pedestrian') {
        // Người đi bộ đứng chờ ngay mép vỉa hè, bước thẳng vào giữa làn
        this.crossFromX = side * (ROAD.WIDTH / 2 + 1.1);
        this.crossToX = LaneSystem.laneToX(lane);
        this.group.position.x = this.crossFromX;
        for (const ch of this.anim.characters) ch.controller?.hardReset('stand_idle');
      }
    } else {
      this.crossState = 'stopped';
    }

    this.applyFall();
    this.updateHitbox();
    this.group.visible = true;
    if (this.debugHelper) {
      this.debugHelper.visible = this.spec.avoid !== 'none';
      this.debugHelper.updateMatrixWorld(true);
    }
  }

  /** Bề rộng phủ của vật cản (1–3 làn) */
  get spanWidth(): number {
    const spec = this.spec;
    if (this.type === 'crossroad') return ROAD.WIDTH;
    return this.laneSpan === 1 ? spec.width : (this.laneSpan - 1) * ROAD.LANE_WIDTH + spec.width;
  }

  private updateHitbox(): void {
    const spec = this.spec;
    const shrink = 1 - COLLISION.OBSTACLE_HITBOX_SHRINK;
    // Xe ngã tư quay ngang: đổi trục dài sang X
    const sideways = this.enter !== null;
    const w = sideways ? spec.length : this.spanWidth;
    const l = sideways ? spec.width : spec.length;
    const hitH = spec.height * shrink;
    const yOff = (spec.height - hitH) / 2;
    const x = this.group.position.x;
    this.hitbox.min.set(x - (w * shrink) / 2, spec.yBottom + yOff, this.worldZ - (l * shrink) / 2);
    this.hitbox.max.set(x + (w * shrink) / 2, spec.yBottom + yOff + hitH, this.worldZ + (l * shrink) / 2);
    if (this.debugHelper) this.debugHelper.updateMatrixWorld(true);
  }

  /**
   * Độ cao mặt nóc xe tải tại tọa độ thế giới z (0 nếu ngoài xe).
   * Dốc nằm ở đuôi xe (+Z, phía người chơi), cabin ở đầu (-Z).
   */
  truckSurfaceAt(z: number): number {
    if (!this.isTruck) return 0;
    const L = this.spec.length;
    const d = this.worldZ + L / 2 - z; // khoảng cách từ đuôi xe về phía đầu
    if (d < 0 || d > L) return 0;
    const R = this.type === 'rampTruck' ? TRUCK.RAMP_LEN : 0;
    const cargoEnd = L - TRUCK.CAB_LEN;
    if (d < R) return (TRUCK.DECK_H * d) / R;
    if (d < cargoEnd) return TRUCK.DECK_H;
    return TRUCK.CAB_H;
  }

  /** Người chơi có nằm trong bề ngang xe tải không */
  /** Bề ngang (m) chồng lên nhau giữa khoảng [minX, maxX] và vật cản */
  overlapX(minX: number, maxX: number): number {
    const cx = this.isTruck ? this.group.position.x : (this.hitbox.min.x + this.hitbox.max.x) / 2;
    const hw = this.isTruck ? this.spec.width / 2 : (this.hitbox.max.x - this.hitbox.min.x) / 2;
    return Math.min(maxX, cx + hw) - Math.max(minX, cx - hw);
  }

  overlapsTruckX(x: number, halfPlayerW: number): boolean {
    return Math.abs(x - this.group.position.x) < this.spec.width / 2 + halfPlayerW * 0.6;
  }

  triggerPushAside(): void {
    if (this.pushedAside || !this.active || this.spec.avoid === 'none') return;
    this.pushedAside = true;
    this.nearMissChecked = true;
    const dir = this.group.position.x < 0 ? -1 : 1;
    this.pushTargetX = dir * BUFF.CSGT_PUSH_OFFSET_X;
    for (const h of this.anim.hazard) h.visible = true;
    if (this.debugHelper) this.debugHelper.visible = false;
  }

  /** Cập nhật mỗi bước: tween đẩy lề, xe ngã tư, cột đổ, hiệu ứng nháy/lắc */
  update(dt: number, playerZ: number, speed: number): void {
    if (!this.active) return;
    this.animTime += dt;

    if (this.trafficK !== 0 && !this.pushedAside) this.updateTraffic(dt, playerZ, speed);

    // Nhân vật có hoạt ảnh (chỉ cập nhật khi ở gần cho nhẹ)
    if (this.anim.characters.length > 0 && Math.abs(playerZ - this.worldZ) < 80) {
      for (const ch of this.anim.characters) ch.controller?.update(dt, 0, 0);
    }

    if (this.pushedAside) {
      const a = 1 - Math.exp(-BUFF.CSGT_PUSH_LERP * dt);
      this.group.position.x = THREE.MathUtils.lerp(this.group.position.x, this.pushTargetX, a);
      const dir = this.pushTargetX < 0 ? 1 : -1;
      this.group.rotation.y = THREE.MathUtils.lerp(this.group.rotation.y, dir * 0.45, a);
    } else if (this.enter) {
      this.updateCross(dt, playerZ, speed);
    }

    if (this.holdT > 0) {
      // Bị cướp tông: đứng chao đảo ở lề đường, càng lúc càng nghiêng
      this.holdT = Math.max(0, this.holdT - dt);
      this.applyFall(Math.sin(this.animTime * 26) * 0.05 + 0.12 * Math.min(1, this.animTime / 0.9));
    } else if (this.fallT < 1) {
      this.fallT = Math.min(1, this.fallT + dt / DROP.POLE_FALL_SEC);
      this.applyFall();
      if (this.fallT >= 1) this.fallJustLanded = true;
    }

    if (this.wreckClock >= 0) this.updateWreck(dt);
    if (this.tossT >= 0 || this.rollV > 0) this.updateThrown(dt);

    // Tàu metro chạy ngang trên cầu vượt, qua đúng lúc người chơi chui dưới cầu
    for (const t of this.anim.train) {
      const d = playerZ - this.worldZ;
      t.visible = Math.abs(d) < 110;
      t.position.x = -this.trainDir * d * 0.9;
    }

    // Đèn nháy / vải phơi lắc / bánh xe
    const blinkOn = Math.floor(this.animTime * 3) % 2 === 0;
    for (const b of this.anim.blink) b.visible = blinkOn;
    for (let i = 0; i < this.anim.sway.length; i++) {
      this.anim.sway[i].rotation.x = Math.sin(this.animTime * 3 + i) * 0.18;
    }
    if (this.pushedAside || (this.type === 'wreck' && this.wreckClock < 0)) {
      const on = Math.floor(this.animTime * 4) % 2 === 0;
      for (const h of this.anim.hazard) h.visible = on;
    }
  }

  /** Đồ cướp hất xuống: rơi nảy 1 nhịp rồi (nếu là thùng phi) lăn về phía người chơi */
  private updateThrown(dt: number): void {
    if (this.tossT >= 0) {
      this.tossT = Math.min(1, this.tossT + dt / 0.3);
      const k = this.tossT;
      this.body.position.y = k < 0.7 ? 1.3 * (1 - (k / 0.7) * (k / 0.7)) : Math.sin(((k - 0.7) / 0.3) * Math.PI) * 0.18;
      if (k >= 1) {
        this.tossT = -1;
        this.body.position.y = 0;
      }
    }
    if (this.rollV > 0 && !this.pushedAside) {
      this.worldZ += this.rollV * dt;
      this.group.position.z = this.worldZ;
      const r = this.spec.height / 2;
      for (const s of this.anim.spin) s.rotation.x += (this.rollV * dt) / r;
      this.updateHitbox();
    }
  }

  /** Xe ngược chiều: chạy tới → trúng bom (báo impact) → xoay ngang trượt rồi nằm chắn 2 làn */
  private updateWreck(dt: number): void {
    const D = PHASE_2.WRECK_DRIVE_SEC;
    const v = PHASE_2.WRECK_ONCOMING_SPEED;
    const prev = this.wreckClock;
    this.wreckClock += dt;
    const t = this.wreckClock;
    if (t < D) {
      this.worldZ += v * dt;
    } else {
      if (prev < D) this.fallJustLanded = true; // bom nổ trúng xe
      const k = Math.min(1, (t - D) / PHASE_2.WRECK_SPIN_SEC);
      const e = 1 - Math.pow(1 - k, 3);
      this.worldZ += v * (1 - k) * dt;
      this.body.rotation.y = Math.PI + (Math.PI / 2 + 0.22) * e;
      this.body.rotation.z = Math.sin(k * Math.PI) * 0.22;
      this.body.position.x = this.wreckFromX * (1 - e);
      if (k >= 1) {
        this.wreckClock = -1;
        this.body.rotation.z = 0;
      }
    }
    this.group.position.z = this.worldZ;
    this.updateHitbox();
  }

  /** Đứng yên tại vị trí thiết kế, bật đèn khẩn cấp (xe bị kẹt đường) */
  park(): void {
    this.trafficK = 0;
    this.worldZ = this.designZ;
    this.group.position.z = this.designZ;
    this.group.rotation.y = 0;
    for (const h of this.anim.hazard) h.visible = true;
    this.updateHitbox();
  }

  /** Xe chạy theo "điểm gặp": z = zThiếtKế + k·kẹp(zNgười − zThiếtKế) */
  private updateTraffic(dt: number, playerZ: number, speed: number): void {
    const d = THREE.MathUtils.clamp(playerZ - this.designZ, TRAFFIC.PASSED_DIST, TRAFFIC.ENGAGE_DIST);
    const prev = this.worldZ;
    this.worldZ = this.designZ + this.trafficK * d;
    this.group.position.z = this.worldZ;
    this.updateHitbox();
    // Bánh xe quay theo quãng thực xe đi được trên mặt đường
    this.wheelSpin += Math.abs(this.worldZ - prev) / 0.33;
    void dt;
    void speed;
    for (const w of this.anim.wheels) w.rotation.x = -this.wheelSpin;
  }

  private updateCross(dt: number, playerZ: number, speed: number): void {
    const walker = this.type === 'pedestrian';
    if (this.crossState === 'wait') {
      const distAhead = playerZ - this.worldZ;
      const lead = walker ? PEDESTRIAN.TRIGGER_SEC : CROSS.TRIGGER_SEC;
      if (distAhead > 0 && distAhead <= Math.max(14, speed * lead)) {
        this.crossState = 'dash';
        this.crossT = 0;
        this.crossJustTriggered = true;
        if (walker) for (const ch of this.anim.characters) ch.controller?.play('walk', { loop: true });
      }
      return;
    }
    if (this.crossState === 'dash') {
      this.crossT = Math.min(1, this.crossT + dt / (walker ? PEDESTRIAN.WALK_SEC : CROSS.DASH_SEC));
      const e = walker ? this.crossT : 1 - Math.pow(1 - this.crossT, 3);
      if (walker && this.crossT >= 1) {
        // Khựng lại giữa làn, hốt hoảng gọi điện / vẫy tay
        for (const ch of this.anim.characters) ch.controller?.play('call', { loop: true });
      }
      this.group.position.x = THREE.MathUtils.lerp(this.crossFromX, this.crossToX, e);
      // Phanh gấp: thân xe lắc nhẹ cuối pha lao ra
      if (!walker) this.body.rotation.z = Math.sin(this.crossT * Math.PI) * 0.06;
      if (this.crossT >= 1) {
        this.crossState = 'stopped';
        for (const h of this.anim.hazard) h.visible = true;
      }
      this.updateHitbox();
    }
  }

  /** Cột điện đổ: xoay quanh gốc cột ở lề trái, từ thẳng đứng đổ xuống nằm ngang */
  private applyFall(tilt = 0): void {
    if (this.fallT >= 1) {
      this.body.rotation.z = 0;
      this.body.position.set(0, 0, 0);
      return;
    }
    const e = this.fallT * this.fallT; // rơi nhanh dần như vật đổ thật
    // Bắt đầu dựng đứng (+90°, ngọn cột chĩa lên trời) rồi đổ xuống nằm ngang
    // tilt: nghiêng thêm về phía lòng đường (lúc đang chao đảo)
    const angle = -this.fallSide * ((1 - e) * (Math.PI / 2) - tilt);
    const pivot = new THREE.Vector3(this.fallSide * (this.spanWidth / 2 + 0.9), this.spec.yBottom + this.spec.height / 2, 0);
    this.body.rotation.z = angle;
    // Giữ gốc cột cố định: p = pivot - R·pivot
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    this.body.position.set(pivot.x - (c * pivot.x - s * pivot.y), pivot.y - (s * pivot.x + c * pivot.y), 0);
  }

  /** Khiên CSCĐ đỡ đòn: phá vỡ / ẩn vật cản vừa va chạm */
  shatter(): void {
    this.deactivate();
  }

  deactivate(): void {
    this.active = false;
    this.pushedAside = false;
    this.enter = null;
    this.group.visible = false;
    if (this.debugHelper) this.debugHelper.visible = false;
  }

  dispose(): void {
    // Không dispose phần nhân vật GLB (dùng chung geometry với model gốc)
    const visit = (o: THREE.Object3D): void => {
      if (o.userData.shared) return;
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) mat.dispose();
      }
      for (const c of o.children) visit(c);
    };
    visit(this.group);
    if (this.debugHelper) {
      this.debugHelper.geometry.dispose();
      const mat = this.debugHelper.material;
      if (Array.isArray(mat)) for (const m of mat) m.dispose();
      else mat.dispose();
    }
  }
}
