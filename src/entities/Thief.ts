import * as THREE from 'three';
import { COLORS, PHASE_1, PHASE_2, PHASE_3, PLAYER, THIEF } from '../config';
import { CharacterFactory, type CharacterInstance } from '../characters/CharacterFactory';
import type { Rng } from '../core/Rng';
import type { Obstacle } from './Obstacle';
import { LaneSystem, type LaneIndex } from '../world/LaneSystem';

/** Phase 3: cướp chạy song song bên phải xe mình (x mét) */
export const PHASE3_SIDE_X = 1.65;

/**
 * Tên cướp (fox_cuop trên bike_xeso, ôm bao tiền rách) luôn chạy phía trước người chơi.
 * Khoảng cách thực là biến logic `gap` (PhaseSystem); vị trí 3D suy ra từ gap.
 * Áp sát: cướp chạy cách ~30–37 m để đồ ném có thời gian bay tới, người chơi kịp né.
 */
export class Thief {
  readonly group = new THREE.Group();
  readonly visualRoot = new THREE.Group();
  character: CharacterInstance | null = null;
  /** Cutscene đang điều khiển vị trí → bỏ qua update gameplay */
  scripted = false;
  /** 1 → 0: độ loạng choạng sau khi trúng gậy */
  private hitT = 0;
  /** Loạng choạng sau khi tông công trình (1 → 0) */
  private staggerT = 0;

  private readonly placeholder = new THREE.Group();
  private readonly bag: THREE.Mesh;
  private readonly tailLightGlow: THREE.PointLight;
  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];

  private currentLane: LaneIndex = 1;
  private x = LaneSystem.laneToX(1);
  private z = -THIEF.VISUAL_DIST_MAX;
  private aiTimer = 2.0;
  private animTime = 0;
  private _isResting = false;
  private lastPlayerSpeed = 20;
  /** Mặt đỡ (dốc / nóc xe tải) như người chơi */
  groundFn: ((x: number, z: number) => number) | null = null;
  private y = 0;
  private vy = 0;
  private grounded = true;
  private duckTimer = 0;
  private duck = 0;
  private lookBackTimer = 4;

  constructor() {
    this.group.name = 'Thief';
    this.group.add(this.visualRoot);
    this.visualRoot.add(this.placeholder);

    const bodyGeo = new THREE.BoxGeometry(THIEF.WIDTH, THIEF.HEIGHT, THIEF.LENGTH);
    const bodyMat = new THREE.MeshLambertMaterial({ color: COLORS.THIEF_BODY });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = THIEF.HEIGHT / 2;
    this.placeholder.add(body);

    // Bao tiền rách ôm sau yên (luôn hiện, kể cả khi đã có model)
    const bagGeo = new THREE.DodecahedronGeometry(0.34, 0);
    bagGeo.scale(1, 0.85, 1);
    const bagMat = new THREE.MeshLambertMaterial({ color: COLORS.THIEF_BAG });
    this.bag = new THREE.Mesh(bagGeo, bagMat);
    this.bag.position.set(0, 1.0, 0.62);
    this.visualRoot.add(this.bag);

    // Đèn hậu đỏ hắt xuống đường phía sau xe cướp
    const tailGeo = new THREE.BoxGeometry(0.4, 0.14, 0.06);
    const tailMat = new THREE.MeshBasicMaterial({ color: COLORS.THIEF_TAILLIGHT, toneMapped: false });
    const tail = new THREE.Mesh(tailGeo, tailMat);
    tail.position.set(0, 0.72, THIEF.LENGTH / 2 - 0.15);
    this.visualRoot.add(tail);
    this.tailLightGlow = new THREE.PointLight(COLORS.THIEF_TAILLIGHT, 5.5, 11, 1.6);
    this.tailLightGlow.position.set(0, 0.9, THIEF.LENGTH / 2 + 0.4);
    this.visualRoot.add(this.tailLightGlow);

    this.disposableGeometries.push(bodyGeo, bagGeo, tailGeo);
    this.disposableMaterials.push(bodyMat, bagMat, tailMat);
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
  /** Đồ họa thấp: tắt PointLight đuôi xe (mỗi đèn động làm nặng mọi vật liệu) */
  setDynamicLight(on: boolean): void {
    this.tailLightGlow.visible = on;
  }

  get bagMesh(): THREE.Mesh {
    return this.bag;
  }

  attachCharacter(): void {
    if (this.character) return;
    this.character = CharacterFactory.create('thief', true);
    this.visualRoot.add(this.character.root);
    this.placeholder.visible = false;
  }

  /** Cướp quay lại ném / bắn (clip one-shot) */
  playThrow(): void {
    this.character?.controller?.playOnce('throw_back', 'ride_idle');
  }

  setResting(resting: boolean): void {
    this._isResting = resting;
    if (resting) {
      // Tấp vào lề khi nghỉ mệt
      this.currentLane = this.currentLane === 1 ? 2 : this.currentLane;
      this.character?.controller?.play('rest_pant');
    } else {
      this.character?.controller?.playOnce('rest_startle', 'ride_idle');
    }
  }

  /** Ánh xạ gap logic (30..150m) sang khoảng cách hiển thị phía trước người chơi */
  private gapToVisualDistance(gap: number): number {
    const ratio = THREE.MathUtils.clamp((gap - PHASE_1.GAP_MIN) / (PHASE_1.GAP_MAX - PHASE_1.GAP_MIN), 0, 1);
    return THREE.MathUtils.lerp(THIEF.VISUAL_DIST_MIN, THIEF.VISUAL_DIST_MAX, ratio);
  }

  /** Vị trí Z hiển thị theo phase (dùng chung cho Projectile để phóng đúng chỗ xe cướp) */
  visualDistanceFor(phase: 1 | 2 | 3, gap: number, mashRatio: number): number {
    // Phase 3: chạy ngay trước mũi xe mình, phải cùng làn mới với gậy tới
    if (phase === 3) return THREE.MathUtils.lerp(PHASE_3.THIEF_DIST_START, PHASE_3.THIEF_DIST_END, mashRatio);
    if (phase === 2) {
      const r = (gap - PHASE_2.GAP_MIN) / (PHASE_2.GAP_MAX - PHASE_2.GAP_MIN);
      return THREE.MathUtils.lerp(PHASE_2.THIEF_VISUAL_MIN, PHASE_2.THIEF_VISUAL_MAX, THREE.MathUtils.clamp(r, 0, 1));
    }
    return this.gapToVisualDistance(gap);
  }

  /** Cập nhật hoạt ảnh khi cutscene điều khiển (không đổi vị trí) */
  animateOnly(dt: number, speed: number): void {
    if (!this.character) return;
    this.character.controller?.update(dt, speed, 0);
    CharacterFactory.spinWheels(this.character, speed, dt);
  }

  update(
    dt: number,
    playerZ: number,
    gap: number,
    obstacles: readonly Obstacle[],
    rng: Rng,
    phase: 1 | 2 | 3 = 1,
    mashRatio = 0,
    playerSpeed = 20,
  ): void {
    this.animTime += dt;
    this.lastPlayerSpeed = playerSpeed;
    this.animateOnly(dt, playerSpeed);
    if (this.scripted) return;

    this.z = playerZ - this.visualDistanceFor(phase, gap, mashRatio);

    // Phase 3: cướp lạng lách giữa 3 làn đường đê, loạng choạng dần theo % thanh húc
    if (phase === 3) {
      this.hitT = Math.max(0, this.hitT - dt * 4);
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) {
        // Càng bị đánh nhiều càng hoảng, lạng làn dày hơn
        this.aiTimer = rng.range(PHASE_3.THIEF_HOLD_MIN, PHASE_3.THIEF_HOLD_MAX) * (1 - mashRatio * 0.35);
        const cur = this.currentLane;
        const options = ([0, 1, 2] as LaneIndex[]).filter((l) => Math.abs(l - cur) === 1);
        this.currentLane = rng.pick(options);
      }
      const prevX = this.x;
      this.x = THREE.MathUtils.lerp(this.x, LaneSystem.laneToX(this.currentLane), 1 - Math.exp(-PHASE_3.THIEF_LANE_SPEED * dt));
      const vx = (this.x - prevX) / Math.max(dt, 0.001);
      const wobble = Math.sin(this.animTime * (8 + mashRatio * 14)) * (0.05 + mashRatio * 0.12);
      // Trúng gậy: nghiêng lắc
      this.visualRoot.rotation.z = THREE.MathUtils.clamp(-vx * 0.05, -0.25, 0.25) - wobble * 0.35 - this.hitT * 0.42;
      this.visualRoot.rotation.y = this.hitT * 0.25;
      this.visualRoot.position.y = Math.abs(Math.sin(this.animTime * 16)) * 0.05 * mashRatio;
      this.tailLightGlow.intensity = 6.5;
      this.group.position.set(this.x + wobble, 0, this.z);
      return;
    }

    // Phase 1 & 2: lái như người thật — nhìn trước, chọn làn thoáng nhất, nhảy / cúi / leo nóc xe tải
    const speed = Math.max(10, playerSpeed);
    const clear = this.laneClearance(obstacles);
    const cur = this.currentLane;
    // Vật chặn làn hiện tại gần hơn ~0,8s → đổi sang làn kề thoáng nhất (ưu tiên làn kề, không nhảy cóc 2 làn)
    if (!this._isResting && clear[cur] < speed * 0.8 + 6) {
      const options = ([0, 1, 2] as LaneIndex[]).filter((l) => Math.abs(l - cur) === 1);
      options.sort((p, q) => clear[q] - clear[p]);
      if (options.length > 0 && clear[options[0]] > clear[cur] + 4) {
        this.currentLane = options[0];
        this.aiTimer = rng.range(THIEF.AI_MIN_HOLD_TIME, THIEF.AI_MAX_HOLD_TIME);
      }
    } else if (!this._isResting) {
      // Thỉnh thoảng đổi làn cho sinh động, chỉ khi làn mới đủ thoáng
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) {
        this.aiTimer = rng.range(THIEF.AI_MIN_HOLD_TIME, THIEF.AI_MAX_HOLD_TIME);
        const options = ([0, 1, 2] as LaneIndex[]).filter((l) => Math.abs(l - cur) === 1 && clear[l] > speed * 1.6);
        if (options.length > 0) this.currentLane = rng.pick(options);
      }
    }
    this.handleVerticalDodge(dt, obstacles, speed);

    // Thỉnh thoảng ngoái lại nhìn
    this.lookBackTimer -= dt;
    if (this.lookBackTimer <= 0 && !this._isResting) {
      this.lookBackTimer = rng.range(4, 7);
      this.character?.controller?.playOnce('ride_look_back', 'ride_idle');
    }

    const targetX = LaneSystem.laneToX(this.currentLane);
    const prevX = this.x;
    this.x = THREE.MathUtils.lerp(this.x, targetX, 1 - Math.exp(-THIEF.LANE_CHANGE_SPEED * dt));
    const vx = (this.x - prevX) / Math.max(dt, 0.001);

    this.visualRoot.rotation.z = THREE.MathUtils.clamp(-vx * 0.05, -0.25, 0.25) + this.duck * 0.5;
    this.visualRoot.rotation.y = this.duck * 0.55;
    this.visualRoot.rotation.x = !this.grounded ? THREE.MathUtils.clamp(this.vy * 0.03, -0.25, 0.25) : 0;
    if (this.staggerT > 0) {
      this.staggerT = Math.max(0, this.staggerT - dt / 1.3);
      const s = this.staggerT;
      this.visualRoot.rotation.z += Math.sin(this.animTime * 21) * 0.32 * s;
      this.visualRoot.rotation.y += Math.sin(this.animTime * 13) * 0.22 * s;
      this.visualRoot.rotation.x -= 0.18 * s * s;
    }
    if (this._isResting) {
      this.visualRoot.position.y = Math.abs(Math.sin(this.animTime * 14) * 0.06);
      this.tailLightGlow.intensity = 3.5 + Math.sin(this.animTime * 10) * 1.5;
    } else {
      this.visualRoot.position.y = 0;
      this.tailLightGlow.intensity = 5.5;
    }
    this.bag.rotation.y = Math.sin(this.animTime * 7) * 0.2;

    this.group.position.set(this.x, this.y, this.z);
  }

  /**
   * Khoảng trống phía trước trên từng làn (m) tính tới vật phải ĐỔI LÀN mới qua được
   * (xe cộ, thành xe tải khi đang ở mặt đường). Vật nhảy / chui không tính vì cướp tự nhảy / cúi.
   */
  private laneClearance(obstacles: readonly Obstacle[]): number[] {
    const clear = [999, 999, 999];
    for (const obs of obstacles) {
      if (!obs.active || obs.pushedAside) continue;
      const avoid = obs.spec.avoid;
      if (avoid === 'none' || avoid === 'jump' || avoid === 'slide') continue;
      // Xe tải có dốc: lên được bằng dốc nên không chặn; xe container chặn nếu đang ở mặt đường
      if (obs.type === 'rampTruck' && !obs.isWaitingToCross) continue;
      if (obs.isTruck && this.y > 1.8) continue;
      if (obs.isWaitingToCross) continue;
      const ahead = this.z - (obs.worldZ + obs.spec.length / 2); // khoảng tới mép sau vật
      if (ahead < -obs.spec.length - 2 || ahead > 60) continue;
      const lanes = obs.enter ? (obs.enter === 'left' ? [0, 1, 2].filter((l) => l <= obs.lanes[0]) : [0, 1, 2].filter((l) => l >= obs.lanes[0])) : obs.lanes;
      for (const ln of lanes) clear[ln] = Math.min(clear[ln], Math.max(0, ahead));
    }
    return clear;
  }

  /** Nhảy qua vật thấp, cúi rạp qua vật treo, bám dốc / nóc xe tải như người chơi */
  private handleVerticalDodge(dt: number, obstacles: readonly Obstacle[], speed: number): void {
    const ground = this.groundFn ? this.groundFn(this.x, this.z) : 0;
    for (const obs of obstacles) {
      if (!obs.active || obs.pushedAside || !obs.lanes.includes(this.currentLane)) continue;
      const ahead = this.z - (obs.worldZ + obs.spec.length / 2);
      if (ahead < 0 || ahead > speed * 0.35 + 2) continue;
      if (obs.spec.avoid === 'jump' && this.grounded) {
        this.grounded = false;
        this.vy = PLAYER.JUMP_VELOCITY;
      } else if (obs.spec.avoid === 'slide') {
        this.duckTimer = 0.6;
      }
    }
    if (this.duckTimer > 0) this.duckTimer = Math.max(0, this.duckTimer - dt);
    this.duck += ((this.duckTimer > 0 ? 1 : 0) - this.duck) * (1 - Math.exp(-14 * dt));

    if (this.grounded) {
      const rise = ground - this.y;
      if (rise >= -0.05 && rise <= PLAYER.STEP_UP) this.y = ground;
      else if (rise < -0.05) {
        this.grounded = false;
        this.vy = 0;
      } else this.y = ground; // tránh kẹt trong thành xe (hình ảnh)
    } else {
      this.vy -= PLAYER.GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= ground) {
        this.y = ground;
        this.vy = 0;
        this.grounded = true;
      }
    }
  }

  /** Tông vào công trình: xe lắc mạnh, người chúi về trước rồi mới lấy lại thăng bằng */
  stagger(): void {
    this.staggerT = 1;
    this.character?.controller?.playOnce('wobble_hit', 'ride_idle');
  }

  /** Bắt đầu Phase 3: đứng làn phải (cạnh xe mình sau CS3), cho người chơi 1 nhịp làm quen rồi mới lạng */
  startPhase3(): void {
    this.currentLane = 2;
    this.aiTimer = 1.4;
  }

  /** Phase 3: cướp đang ở đúng làn này (đã lạng gần xong) → đập trúng được */
  hittableFrom(lane: LaneIndex): boolean {
    return this.currentLane === lane && Math.abs(this.x - LaneSystem.laneToX(lane)) < PHASE_3.HIT_TOLERANCE_X;
  }

  /** Trúng gậy baton: loạng choạng, dạt ra */
  takeHit(): void {
    this.hitT = 1;
    this.character?.controller?.playOnce('wobble_hit', 'ride_idle');
  }

  /** Đặt vị trí trực tiếp (cutscene) */
  placeAt(x: number, z: number): void {
    this.x = x;
    this.z = z;
    this.group.position.set(x, 0, z);
  }

  get speedHint(): number {
    return this.lastPlayerSpeed;
  }

  reset(): void {
    this.scripted = false;
    this.y = 0;
    this.vy = 0;
    this.grounded = true;
    this.duck = 0;
    this.duckTimer = 0;
    this.currentLane = 1;
    this.x = LaneSystem.laneToX(1);
    this.z = -THIEF.VISUAL_DIST_MAX;
    this.aiTimer = 2.0;
    this.animTime = 0;
    this._isResting = false;
    this.visualRoot.position.set(0, 0, 0);
    this.visualRoot.rotation.set(0, 0, 0);
    this.visualRoot.visible = true;
    this.group.visible = true;
    this.bag.visible = true;
    if (this.bag.parent !== this.visualRoot) this.visualRoot.add(this.bag);
    this.bag.position.set(0, 1.0, 0.62);
    const ch = this.character;
    if (ch && ch.bikeGroup) {
      ch.bikeGroup.position.set(0, 0, 0);
      ch.bikeGroup.rotation.set(0, 0, 0);
      if (ch.foxGroup.parent !== ch.bikeGroup) ch.bikeGroup.add(ch.foxGroup);
      ch.foxGroup.position.set(0, 0.27, 0.1);
      ch.foxGroup.rotation.set(0, Math.PI, 0);
      ch.foxGroup.scale.setScalar(1);
      ch.controller?.hardReset('ride_idle');
    }
    this.group.position.set(this.x, 0, this.z);
  }

  dispose(): void {
    for (const geo of this.disposableGeometries) geo.dispose();
    for (const mat of this.disposableMaterials) mat.dispose();
    this.disposableGeometries.length = 0;
    this.disposableMaterials.length = 0;
    this.character?.controller?.dispose();
  }
}
