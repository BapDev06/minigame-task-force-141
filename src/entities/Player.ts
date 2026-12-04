import * as THREE from 'three';
import { BUFF, COLORS, PLAYER, COLLISION } from '../config';

const PLAYER_FOLLOW_LAG: number = BUFF.CSCD_FOLLOW_LAG;
import { CharacterFactory, type CharacterInstance } from '../characters/CharacterFactory';
import type { InputAction } from '../input/InputManager';
import { LaneSystem, type LaneIndex } from '../world/LaneSystem';
import { attachToHand } from './StoryProps';

export type PlayerState = 'Run' | 'LaneChange' | 'Jump' | 'Slide';

/** Hàm trả về độ cao mặt đỡ (dốc / nóc xe tải) tại (x, z); 0 = mặt đường */
export type GroundFn = (x: number, z: number) => number;

/**
 * Thực thể người chơi (CSHS lái xe máy, model cáo fox_congan + bike_cshs).
 * - 4 trạng thái (Run, LaneChange, Jump, Slide); đổi làn độc lập khi đang nhảy/chui.
 * - Nhảy theo trọng lực thật (giữ cảm giác cũ: cao 1,6 m / 0,7 s), bám dốc & nóc xe tải, rơi khỏi mép.
 * - Đang nhảy mà chui → rơi nhanh rồi chui ngay khi chạm mặt đỡ.
 * - Hitbox AABB cập nhật theo tư thế (chui còn 50%); mesh chỉ là hình ảnh.
 */
export class Player {
  readonly group = new THREE.Group();
  readonly hitbox = new THREE.Box3();
  readonly debugHelper: THREE.Box3Helper | null;

  /** Phần hình ảnh (nghiêng / drift) — tách khỏi group để group luôn đúng vị trí logic */
  readonly visualRoot = new THREE.Group();
  private readonly placeholder = new THREE.Group();
  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];

  character: CharacterInstance | null = null;
  /** Cutscene điều khiển vị trí xe (bỏ qua đồng bộ theo vị trí logic) */
  visualOverride = false;
  groundFn: GroundFn | null = null;

  private _x = LaneSystem.laneToX(PLAYER.START_LANE);
  private _y = 0;
  private _z = 0;
  private prevX = this._x;
  private prevY = 0;
  private prevZ = 0;
  private _renderX = this._x;
  private _renderY = 0;
  private _renderZ = 0;

  // Làn ngang
  private currentLane: LaneIndex = PLAYER.START_LANE;
  private targetLane: LaneIndex = PLAYER.START_LANE;
  private laneStartX = this._x;
  private laneTargetX = this._x;
  private changingLaneFlag = false;
  private laneChangeTimer = 0;
  private laneDirection: -1 | 0 | 1 = 0;
  private edgeShakeTimer = 0;
  private edgeShakeDir: -1 | 0 | 1 = 0;
  // Gậy baton (Phase 3): cầm tay phải, mỗi lần chạm vung đánh sang phải
  private baton: THREE.Group | null = null;
  private swingT = -1;
  private readonly swingQ = new THREE.Quaternion();
  private readonly swingAxis = new THREE.Vector3();
  // Choáng sau khi cạ nhẹ góc cạnh vật cản
  private stunTimer = 0;
  private stunTotal = 0;

  // Trục đứng (vật lý)
  private vy = 0;
  private _grounded = true;
  private _groundHeight = 0;
  private coyoteTimer = 0;
  private isFastFalling = false;
  private airTime = 0;

  // Chui
  private isSliding = false;
  private slideTimer = 0;
  private slideVisual = 0;

  private currentHeight: number = PLAYER.HEIGHT;
  private lastSpeed = 0;
  private bobPhase = 0;
  private landSquash = 0;
  private visualBack = 0;
  /** Lịch sử tư thế (x, y, chui) 60Hz để xe mình làm theo xe CSCĐ trễ một nhịp */
  private readonly trail: Array<{ x: number; y: number; s: number }> = [];

  /** Gọi khi chạm đất (độ mạnh va chạm) để phát âm thanh / bụi */
  onLand: ((impact: number) => void) | null = null;

  constructor(debug: boolean) {
    this.group.name = 'Player';
    this.group.add(this.visualRoot);
    this.visualRoot.add(this.placeholder);
    this.buildPlaceholderMesh();

    this.updateHitbox();
    this.debugHelper = debug ? new THREE.Box3Helper(this.hitbox, new THREE.Color(COLORS.DEBUG_HITBOX)) : null;
    this.debugHelper?.layers.set(COLORS.DEBUG_LAYER);
    this.syncVisual(1);
  }

  get x(): number {
    return this._x;
  }
  get y(): number {
    return this._y;
  }
  get z(): number {
    return this._z;
  }
  get renderX(): number {
    return this._renderX;
  }
  get renderY(): number {
    return this._renderY;
  }
  get renderZ(): number {
    return this._renderZ;
  }
  get lane(): LaneIndex {
    return this.targetLane;
  }
  get grounded(): boolean {
    return this._grounded;
  }
  /** Độ cao mặt đỡ ngay dưới xe (để camera nâng theo khi lướt nóc xe tải) */
  get groundHeight(): number {
    return this._groundHeight;
  }
  get isOnTruck(): boolean {
    return this._grounded && this._groundHeight > 1.5;
  }

  get leanDirection(): number {
    return this.changingLaneFlag ? this.laneDirection : 0;
  }

  get hitboxHeight(): number {
    return this.currentHeight;
  }

  get state(): PlayerState {
    if (!this._grounded) return 'Jump';
    if (this.isSliding) return 'Slide';
    if (this.changingLaneFlag) return 'LaneChange';
    return 'Run';
  }

  /** Gắn model cáo sau khi AnimationLibrary đã tải xong */
  attachCharacter(): void {
    if (this.character) return;
    this.character = CharacterFactory.create('cshs', true);
    // Bỏ áo khoác jean ngụy trang: trong gameplay CSHS mặc quân phục
    if (this.character.jacketProp) this.character.jacketProp.visible = false;
    this.visualRoot.add(this.character.root);
    this.placeholder.visible = false;
  }

  private buildPlaceholderMesh(): void {
    const bodyGeo = new THREE.BoxGeometry(PLAYER.WIDTH, PLAYER.HEIGHT, PLAYER.LENGTH);
    const bodyMat = new THREE.MeshLambertMaterial({ color: COLORS.PLAYER_BODY });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = PLAYER.HEIGHT / 2;
    this.placeholder.add(body);
    this.disposableGeometries.push(bodyGeo);
    this.disposableMaterials.push(bodyMat);
  }

  /**
   * Xử lý 1 lệnh từ InputManager.
   * Trả về true nếu đã thực hiện, false nếu chưa được phép (giữ trong buffer 0,15s).
   */
  handleAction(action: InputAction): boolean {
    // Đang choáng: bỏ qua mọi lệnh
    if (this.stunTimer > 0) return true;
    switch (action) {
      case 'LEFT':
        return this.tryChangeLane(-1);
      case 'RIGHT':
        return this.tryChangeLane(1);
      case 'JUMP':
        return this.tryJump();
      case 'SLIDE':
        return this.trySlide();
      case 'TAP':
        return true;
    }
  }

  private tryChangeLane(delta: -1 | 1): boolean {
    if (this.changingLaneFlag) return false;

    const nextLane = this.currentLane + delta;
    if (!LaneSystem.isValidLane(nextLane)) {
      // Làn ngoài cùng mà vuốt ra ngoài → xe lắc nhẹ, không thua
      this.edgeShakeDir = delta;
      this.edgeShakeTimer = PLAYER.EDGE_SHAKE_DURATION;
      return true;
    }

    this.targetLane = nextLane;
    this.laneStartX = this._x;
    this.laneTargetX = LaneSystem.laneToX(nextLane);
    this.changingLaneFlag = true;
    this.laneChangeTimer = 0;
    this.laneDirection = delta;
    this.edgeShakeTimer = 0;
    this.character?.controller?.playOnce(delta < 0 ? 'ride_lean_left' : 'ride_lean_right', 'ride_idle');
    return true;
  }

  get isChangingLane(): boolean {
    return this.changingLaneFlag;
  }

  get isStunned(): boolean {
    return this.stunTimer > 0;
  }

  /** Hệ số tốc độ khi choáng: tụt rồi hồi dần về 1 */
  get stunSpeedFactor(): number {
    if (this.stunTimer <= 0 || this.stunTotal <= 0) return 1;
    return 1 - (1 - COLLISION.GRAZE_SPEED_FACTOR) * (this.stunTimer / this.stunTotal);
  }

  /** Rút / cất gậy baton (gậy đeo hông ẩn đi khi đang cầm tay) */
  setBatonOut(on: boolean): void {
    const fox = this.character?.foxGroup;
    if (!fox) return;
    if (on && !this.baton) {
      const g = new THREE.Group();
      const black = new THREE.MeshPhongMaterial({ color: 0x111827, shininess: 60, specular: 0x555555 });
      const grip = new THREE.MeshLambertMaterial({ color: 0x374151 });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.56, 8), black);
      shaft.position.y = 0.3;
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.13, 8), grip);
      handle.position.y = 0.02;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), black);
      tip.position.y = 0.58;
      g.add(shaft, handle, tip);
      fox.updateMatrixWorld(true);
      attachToHand(fox, g, new THREE.Vector3(0, 0.02, 0));
      this.baton = g;
    }
    if (this.baton) this.baton.visible = on;
    const hip = fox.getObjectByName('ACC_Baton');
    if (hip) hip.visible = !on;
    if (!on) this.swingT = -1;
  }

  /** Vung gậy 1 nhát (gọi mỗi lần chạm ở Phase 3) */
  private armBone: THREE.Object3D | null | undefined = undefined;

  swingBaton(): void {
    this.swingT = 0;
  }

  /** Xoay cánh tay phải theo nhịp vung: giơ lên → bổ xuống sang phải → về */
  private applySwing(dt: number): void {
    if (this.swingT < 0 || !this.character) return;
    this.swingT += dt;
    const T = 0.22;
    const p = this.swingT / T;
    if (p >= 1) {
      this.swingT = -1;
      return;
    }
    const fox = this.character.foxGroup;
    // Tìm xương 1 lần rồi nhớ lại (duyệt cây xương mỗi khung hình rất tốn khi bấm liên tục)
    if (this.armBone === undefined) {
      this.armBone = fox.getObjectByName('upper_armR') ?? fox.getObjectByName('upper_arm_R') ?? fox.getObjectByName('upper_armr') ?? null;
    }
    const arm = this.armBone;
    if (!arm?.parent) return;
    // giơ cao nhanh (0–0,25) → bổ xuống quá đà (0,25–0,55) → thu về
    let angle: number;
    if (p < 0.25) angle = THREE.MathUtils.lerp(0.6, 1.7, p / 0.25);
    else if (p < 0.55) angle = THREE.MathUtils.lerp(1.7, -0.55, (p - 0.25) / 0.3);
    else angle = THREE.MathUtils.lerp(-0.55, 0, (p - 0.55) / 0.45);
    // Trục quay = trục Z thế giới (đổi sang hệ toạ độ của xương cha) → tay phải (+X) giơ lên / bổ xuống
    arm.parent.getWorldQuaternion(this.swingQ).invert();
    this.swingAxis.set(0, 0, 1).applyQuaternion(this.swingQ).normalize();
    this.swingQ.setFromAxisAngle(this.swingAxis, angle);
    arm.quaternion.premultiply(this.swingQ);
  }

  /** Cạ nhẹ góc cạnh lúc đổi làn: bật ngược về làn xuất phát và choáng `duration` giây */
  graze(duration: number): void {
    this.stunTimer = duration;
    this.stunTotal = duration;
    this.targetLane = this.currentLane;
    this.laneStartX = this._x;
    this.laneTargetX = LaneSystem.laneToX(this.currentLane);
    this.laneChangeTimer = 0;
    this.laneDirection = this.laneDirection === 1 ? -1 : this.laneDirection === -1 ? 1 : 0;
    this.changingLaneFlag = true;
    this.isSliding = false;
    this.slideTimer = 0;
  }

  /** Vận tốc nhảy trên nóc: giữ quãng bay ≤ ROOF_JUMP_MAX_DIST (bay ngắn lại khi chạy nhanh) */
  static roofJumpVelocity(speed: number): number {
    const g = PLAYER.GRAVITY;
    const fullAir = (2 * PLAYER.ROOF_JUMP_VELOCITY) / g;
    const air = Math.max(PLAYER.ROOF_JUMP_MIN_AIR, Math.min(fullAir, PLAYER.ROOF_JUMP_MAX_DIST / Math.max(1, speed)));
    return (g * air) / 2;
  }

  private tryJump(): boolean {
    const canJump = this._grounded || this.coyoteTimer > 0;
    if (!canJump) return false;
    this.isSliding = false;
    this.slideTimer = 0;
    this._grounded = false;
    this.coyoteTimer = 0;
    this.isFastFalling = false;
    this.airTime = 0;
    // Trên nóc xe tải (kể cả vừa rời mép) nhảy cao hơn để nối sang thùng kế
    this.vy = this._groundHeight > 1.5 ? Player.roofJumpVelocity(this.lastSpeed) : PLAYER.JUMP_VELOCITY;
    return true;
  }

  private trySlide(): boolean {
    if (!this._grounded) {
      // Đang nhảy mà chui → hủy nhảy, rơi nhanh rồi vào Slide khi chạm mặt đỡ
      this.isFastFalling = true;
      return true;
    }
    if (this.isSliding) return false;
    this.startSlide();
    return true;
  }

  private startSlide(): void {
    this.isSliding = true;
    this.slideTimer = PLAYER.SLIDE_DURATION;
  }

  update(dt: number, speed: number): void {
    this.prevX = this._x;
    this.prevY = this._y;
    this.prevZ = this._z;
    this.lastSpeed = speed;

    // 1. Tiến về phía trước theo trục -Z
    this._z -= speed * dt;

    // 2. Đổi làn ngang (ease-out cubic)
    if (this.changingLaneFlag) {
      this.laneChangeTimer += dt;
      const t = Math.min(1, this.laneChangeTimer / PLAYER.LANE_CHANGE_DURATION);
      const eased = 1 - Math.pow(1 - t, 3);
      this._x = THREE.MathUtils.lerp(this.laneStartX, this.laneTargetX, eased);
      if (t >= 1) {
        this._x = this.laneTargetX;
        this.currentLane = this.targetLane;
        this.changingLaneFlag = false;
        this.laneDirection = 0;
      }
    } else if (this.edgeShakeTimer > 0) {
      this.edgeShakeTimer = Math.max(0, this.edgeShakeTimer - dt);
      const progress = 1 - this.edgeShakeTimer / PLAYER.EDGE_SHAKE_DURATION;
      const offset = Math.sin(progress * Math.PI) * PLAYER.EDGE_SHAKE_AMPLITUDE * this.edgeShakeDir;
      this._x = LaneSystem.laneToX(this.currentLane) + offset;
      if (this.edgeShakeTimer === 0) {
        this._x = LaneSystem.laneToX(this.currentLane);
        this.edgeShakeDir = 0;
      }
    }

    if (this.stunTimer > 0) this.stunTimer = Math.max(0, this.stunTimer - dt);

    // 3. Trục đứng: bám mặt đỡ / rơi tự do
    this.updateVertical(dt);

    // 4. Chui
    if (this.isSliding) {
      this.slideTimer -= dt;
      if (this.slideTimer <= 0) {
        this.isSliding = false;
        this.slideTimer = 0;
      }
    }

    this.currentHeight = this.isSliding ? PLAYER.HEIGHT * PLAYER.SLIDE_HEIGHT_RATIO : PLAYER.HEIGHT;
    this.updateHitbox();

    // 5. Hoạt ảnh nhân vật + bánh xe
    if (this.character) {
      this.character.controller?.update(dt, speed, this.leanDirection);
      CharacterFactory.spinWheels(this.character, speed, dt);
      this.applySwing(dt);
    }
    this.trail.push({ x: this._x, y: this._y, s: this.slideVisual });
    if (this.trail.length > 40) this.trail.shift();
    this.bobPhase += dt * (6 + speed * 0.3);
    this.landSquash = Math.max(0, this.landSquash - dt * 4);
    const slideTarget = this.isSliding ? 1 : 0;
    this.slideVisual += (slideTarget - this.slideVisual) * (1 - Math.exp(-18 * dt));
  }

  private updateVertical(dt: number): void {
    const ground = this.groundFn ? this.groundFn(this._x, this._z) : 0;
    this._groundHeight = ground;

    if (this._grounded) {
      const rise = ground - this._y;
      if (rise >= -0.05 && rise <= PLAYER.STEP_UP) {
        this._y = ground; // bám dốc / nóc xe
      } else if (rise > PLAYER.STEP_UP) {
        // Tông vào thành xe: giữ nguyên độ cao (CollisionSystem quyết định thua)
      } else if (rise < -0.05) {
        // Mặt đỡ hụt (rời nóc xe tải) → bắt đầu rơi
        this._grounded = false;
        this.vy = 0;
        this.airTime = 0;
        this.coyoteTimer = PLAYER.COYOTE_SEC;
      }
      return;
    }

    this.airTime += dt;
    if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    this.vy -= PLAYER.GRAVITY * dt;
    if (this.isFastFalling) this.vy = Math.min(this.vy, -PLAYER.FAST_FALL_SPEED);
    this._y += this.vy * dt;

    // Chạm / lên được mặt đỡ (kể cả nhảy lên nóc xe tải từ phía sau nếu đủ cao)
    // Sâu hơn AIR_CLIMB dưới mặt nóc = đang đâm vào thành xe (CollisionSystem xử lý), chỉ đỡ ở mặt đường
    const landOn = this._y <= ground && ground - this._y <= PLAYER.AIR_CLIMB ? ground : this._y <= 0 ? 0 : null;
    if (landOn !== null) this.landAt(landOn);
  }

  /** Đang bay chạm mép nóc xe tải (kể cả lúc đổi làn ngang sang): bám lên chạy tiếp */
  climbOnto(surface: number): void {
    if (this._grounded && this._y >= surface - 0.05) return;
    this.landAt(surface);
  }

  private landAt(landOn: number): void {
    const impact = Math.abs(this.vy);
    this._y = landOn;
    this.vy = 0;
    this._grounded = true;
    this.coyoteTimer = 0;
    this.landSquash = Math.min(1, impact / 14);
    if (this.airTime > 0.12) this.onLand?.(impact);
    if (this.isFastFalling) {
      this.isFastFalling = false;
      this.startSlide();
    }
  }

  private updateHitbox(): void {
    const halfW = PLAYER.WIDTH / 2;
    const halfL = PLAYER.LENGTH / 2;
    this.hitbox.min.set(this._x - halfW, this._y, this._z - halfL);
    this.hitbox.max.set(this._x + halfW, this._y + this.currentHeight, this._z + halfL);
  }

  /** Đồng bộ transform hiển thị (nội suy giữa 2 bước 60Hz) và tư thế nghiêng / drift */
  syncVisual(alpha: number): void {
    this._renderX = THREE.MathUtils.lerp(this.prevX, this._x, alpha);
    this._renderY = THREE.MathUtils.lerp(this.prevY, this._y, alpha);
    this._renderZ = THREE.MathUtils.lerp(this.prevZ, this._z, alpha);
    // Cutscene đang tự đặt vị trí / tư thế xe
    if (this.visualOverride) return;
    // Có xe CSCĐ chạy phía trước: xe mình lặp lại động tác của nó trễ một nhịp (kiểu làn sóng)
    let lagX = this._renderX;
    let lagY = this._renderY;
    let lagS = this.slideVisual;
    if (this.visualBack > 0.05 && this.trail.length > 0) {
      const steps = Math.round((PLAYER_FOLLOW_LAG / (1 / 60)) * Math.min(1, this.visualBack / 3));
      const sample = this.trail[Math.max(0, this.trail.length - 1 - steps)];
      lagX = sample.x;
      lagY = sample.y;
      lagS = sample.s;
    }
    this.group.position.set(lagX, lagY, this._renderZ);

    // Nghiêng khi đổi làn / lắc biên
    let roll = 0;
    if (this.changingLaneFlag) {
      const t = Math.min(1, this.laneChangeTimer / PLAYER.LANE_CHANGE_DURATION);
      roll = -this.laneDirection * PLAYER.LEAN_ANGLE * Math.sin(t * Math.PI);
    } else if (this.edgeShakeTimer > 0) {
      const p = 1 - this.edgeShakeTimer / PLAYER.EDGE_SHAKE_DURATION;
      roll = -this.edgeShakeDir * (PLAYER.LEAN_ANGLE * 0.65) * Math.sin(p * Math.PI);
    }

    // Choáng: lắc lư loạng choạng
    if (this.stunTimer > 0 && this.stunTotal > 0) {
      const k = this.stunTimer / this.stunTotal;
      roll += Math.sin(this.stunTimer * 42) * 0.2 * k;
    }

    // Chui = drift ngang rạp người (hitbox vẫn là hộp 50%)
    const s = lagS;
    roll += s * 0.55;
    this.visualRoot.rotation.set(0, s * 0.62, roll, 'YXZ');

    // Bốc đầu khi bay lên, chúi khi rơi; ngóc theo dốc
    let pitch = 0;
    if (!this._grounded) {
      pitch = THREE.MathUtils.clamp(this.vy * 0.035, -0.3, 0.3);
    } else if (this.groundFn) {
      const ahead = this.groundFn(this._x, this._z - 0.7);
      const behind = this.groundFn(this._x, this._z + 0.7);
      pitch = Math.atan2(ahead - behind, 1.4);
    }
    this.visualRoot.rotation.x = pitch;

    const bob = this._grounded && !this.isSliding ? Math.sin(this.bobPhase) * 0.025 : 0;
    this.visualRoot.position.y = bob - s * 0.12;
    this.visualRoot.position.z = this.visualBack;
    const squash = 1 - this.landSquash * 0.12;
    this.visualRoot.scale.set(1 + this.landSquash * 0.05, squash, 1);

    if (this.debugHelper) this.debugHelper.updateMatrixWorld(true);
  }

  /** Mức độ chui hiện tại (0..1) để xe CSCĐ phía trước làm theo */
  get slideAmount(): number {
    return this.slideVisual;
  }

  /** Lùi hình ảnh xe ra sau (xe CSCĐ đang chạy thay vị trí) — hitbox không đổi */
  setVisualBack(z: number): void {
    this.visualBack = z;
  }

  /** Nhấp nháy trong 1,5s bất tử sau khi vỡ khiên CSCĐ */
  setBlinking(blinking: boolean, timeSec: number): void {
    this.visualRoot.visible = blinking ? Math.floor(timeSec * 16) % 2 === 0 : true;
  }

  /** Đưa xe về làn giữa, hủy nhảy/chui khi vào Phase 3 trên đường đê */
  centerForPhase3(): void {
    this.currentLane = 1;
    this.targetLane = 1;
    this._x = 0;
    this.prevX = 0;
    this._y = 0;
    this.prevY = 0;
    this.vy = 0;
    this._grounded = true;
    this.changingLaneFlag = false;
    this.laneDirection = 0;
    this.edgeShakeTimer = 0;
    this.isFastFalling = false;
    this.isSliding = false;
    this.currentHeight = PLAYER.HEIGHT;
    this.updateHitbox();
  }

  /** Đặt lại tư thế hình ảnh sau cutscene (ngã xe / xuống xe) */
  restoreVisual(): void {
    this.group.rotation.set(0, 0, 0);
    this.visualRoot.rotation.set(0, 0, 0);
    this.visualRoot.position.set(0, 0, 0);
    this.visualRoot.scale.set(1, 1, 1);
    this.visualRoot.visible = true;
    const ch = this.character;
    if (ch && ch.bikeGroup) {
      ch.root.position.set(0, 0, 0);
      ch.root.rotation.set(0, 0, 0);
      ch.bikeGroup.position.set(0, 0, 0);
      ch.bikeGroup.rotation.set(0, 0, 0);
      if (ch.foxGroup.parent !== ch.bikeGroup) ch.bikeGroup.add(ch.foxGroup);
      ch.foxGroup.visible = true;
      ch.foxGroup.position.set(0, 0.27, 0.1);
      ch.foxGroup.rotation.set(0, Math.PI, 0);
      ch.foxGroup.scale.setScalar(1);
      ch.controller?.hardReset('ride_idle');
    }
  }

  /** Cập nhật hoạt ảnh khi đang chiếu cutscene (không đổi vị trí logic) */
  animateOnly(dt: number, speed: number): void {
    if (!this.character) return;
    this.character.controller?.update(dt, speed, 0);
    this.applySwing(dt);
    CharacterFactory.spinWheels(this.character, speed, dt);
  }

  get speed(): number {
    return this.lastSpeed;
  }

  reset(): void {
    this.currentLane = PLAYER.START_LANE;
    this.targetLane = PLAYER.START_LANE;
    this._x = LaneSystem.laneToX(PLAYER.START_LANE);
    this._y = 0;
    this._z = 0;
    this.prevX = this._x;
    this.prevY = 0;
    this.prevZ = 0;
    this.changingLaneFlag = false;
    this.laneChangeTimer = 0;
    this.laneDirection = 0;
    this.edgeShakeTimer = 0;
    this.edgeShakeDir = 0;
    this.vy = 0;
    this._grounded = true;
    this._groundHeight = 0;
    this.coyoteTimer = 0;
    this.isFastFalling = false;
    this.isSliding = false;
    this.slideTimer = 0;
    this.slideVisual = 0;
    this.landSquash = 0;
    this.currentHeight = PLAYER.HEIGHT;
    this.updateHitbox();
    this.restoreVisual();
    this.syncVisual(1);
  }

  dispose(): void {
    for (const geo of this.disposableGeometries) geo.dispose();
    for (const mat of this.disposableMaterials) mat.dispose();
    this.disposableGeometries.length = 0;
    this.disposableMaterials.length = 0;
    this.character?.controller?.dispose();
    if (this.debugHelper) {
      this.debugHelper.geometry.dispose();
      const mat = this.debugHelper.material;
      if (Array.isArray(mat)) for (const m of mat) m.dispose();
      else mat.dispose();
    }
  }
}
