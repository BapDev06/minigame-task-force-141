import * as THREE from 'three';
import { COLORS, PLAYER, RENDER } from '../config';
import type { InputAction } from '../input/InputManager';
import { LaneSystem, type LaneIndex } from '../world/LaneSystem';

export type PlayerState = 'Run' | 'LaneChange' | 'Jump' | 'Slide';

/**
 * Thực thể người chơi (CSHS lái xe máy).
 * Phase 2: quản lý 4 trạng thái (Run, LaneChange, Jump, Slide), đổi làn độc lập khi nhảy/chui,
 * hủy nhảy khi bấm chui, lắc nhẹ khi chạm biên, và hitbox AABB cập nhật theo tư thế.
 */
export class Player {
  readonly group = new THREE.Group();
  readonly hitbox = new THREE.Box3();
  readonly debugHelper: THREE.Box3Helper | null;

  private readonly visualRoot = new THREE.Group();
  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];

  // Vị trí logic (cập nhật 60Hz) và vị trí bước trước (dùng nội suy render)
  private _x = LaneSystem.laneToX(PLAYER.START_LANE);
  private _y = 0;
  private _z = 0;
  private prevX = this._x;
  private prevY = 0;
  private prevZ = 0;

  // Vị trí sau nội suy cho camera & đèn pha bám mượt
  private _renderX = this._x;
  private _renderY = 0;
  private _renderZ = 0;

  // Trạng thái làn ngang (chạy độc lập với Jump/Slide)
  private currentLane: LaneIndex = PLAYER.START_LANE;
  private targetLane: LaneIndex = PLAYER.START_LANE;
  private laneStartX = this._x;
  private laneTargetX = this._x;
  private isChangingLane = false;
  private laneChangeTimer = 0;
  private laneDirection: -1 | 0 | 1 = 0;

  // Hiệu ứng lắc nhẹ khi vuốt ra ngoài làn biên
  private edgeShakeTimer = 0;
  private edgeShakeDir: -1 | 0 | 1 = 0;

  // Trạng thái nhảy (parabol) & hủy nhảy rơi nhanh
  private isJumping = false;
  private jumpTimer = 0;
  private isFastFalling = false;

  // Trạng thái chui (hitbox giảm còn 50%)
  private isSliding = false;
  private slideTimer = 0;

  // Chiều cao hiện tại để scale hình khối & tính AABB
  private currentHeight: number = PLAYER.HEIGHT;

  constructor(debug: boolean) {
    this.group.name = 'Player';
    this.group.add(this.visualRoot);
    this.buildPlaceholderMesh();

    this.updateHitbox();
    this.debugHelper = debug
      ? new THREE.Box3Helper(this.hitbox, new THREE.Color(COLORS.DEBUG_HITBOX))
      : null;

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

  /** Hướng nghiêng hiện tại (-1: trái, 0: thẳng, +1: phải) để camera nghiêng theo */
  get leanDirection(): number {
    if (this.isChangingLane) {
      return this.laneDirection;
    }
    return 0;
  }

  get hitboxHeight(): number {
    return this.currentHeight;
  }

  /** Trạng thái chính theo thứ tự ưu tiên hiển thị/animation */
  get state(): PlayerState {
    if (this.isJumping) return 'Jump';
    if (this.isSliding) return 'Slide';
    if (this.isChangingLane) return 'LaneChange';
    return 'Run';
  }

  private buildPlaceholderMesh(): void {
    const bodyGeo = new THREE.BoxGeometry(PLAYER.WIDTH, PLAYER.HEIGHT, PLAYER.LENGTH);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: COLORS.PLAYER_BODY,
      roughness: 0.55,
      metalness: 0.15,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = PLAYER.HEIGHT / 2;
    this.visualRoot.add(body);

    // Dải vàng phản quang ở lưng giúp nhận biết hướng & độ nghiêng rõ ràng
    const stripeGeo = new THREE.BoxGeometry(PLAYER.WIDTH + 0.04, 0.22, 0.18);
    const stripeMat = new THREE.MeshStandardMaterial({
      color: COLORS.PLAYER_ACCENT,
      emissive: COLORS.PLAYER_ACCENT,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(0, PLAYER.HEIGHT * 0.68, PLAYER.LENGTH / 2 - 0.05);
    this.visualRoot.add(stripe);

    // Chóa đèn pha phía mũi xe (-Z)
    const lampGeo = new THREE.BoxGeometry(0.32, 0.18, 0.08);
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: RENDER.HEADLIGHT_COLOR,
      emissiveIntensity: 2.0,
    });
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(0, 0.95, -PLAYER.LENGTH / 2 - 0.02);
    this.visualRoot.add(lamp);

    this.disposableGeometries.push(bodyGeo, stripeGeo, lampGeo);
    this.disposableMaterials.push(bodyMat, stripeMat, lampMat);
  }

  /**
   * Xử lý 1 lệnh từ InputManager.
   * Trả về true nếu lệnh đã được thực hiện ngay, false nếu chưa được phép (để giữ trong buffer 0,15s).
   */
  handleAction(action: InputAction): boolean {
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
        // TAP sẽ dùng ở Phase 3 (húc cướp); hiện tại tiêu thụ luôn để không kẹt buffer
        return true;
    }
  }

  private tryChangeLane(delta: -1 | 1): boolean {
    if (this.isChangingLane) {
      return false;
    }

    const nextLane = this.currentLane + delta;
    if (!LaneSystem.isValidLane(nextLane)) {
      // Đang ở làn ngoài cùng mà vuốt ra ngoài → xe lắc nhẹ, không thua
      this.edgeShakeDir = delta;
      this.edgeShakeTimer = PLAYER.EDGE_SHAKE_DURATION;
      return true;
    }

    this.targetLane = nextLane;
    this.laneStartX = this._x;
    this.laneTargetX = LaneSystem.laneToX(nextLane);
    this.isChangingLane = true;
    this.laneChangeTimer = 0;
    this.laneDirection = delta;
    this.edgeShakeTimer = 0;
    return true;
  }

  private tryJump(): boolean {
    if (this.isJumping) {
      return false;
    }
    // Cho phép nhảy thoát ngay khi đang chui
    this.isSliding = false;
    this.slideTimer = 0;

    this.isJumping = true;
    this.isFastFalling = false;
    this.jumpTimer = 0;
    return true;
  }

  private trySlide(): boolean {
    if (this.isJumping) {
      // Luật: đang nhảy mà SLIDE → hủy nhảy, rơi nhanh xuống rồi vào Slide
      if (!this.isFastFalling) {
        this.isFastFalling = true;
      }
      return true;
    }
    if (this.isSliding) {
      return false;
    }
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

    // 1. Tiến về phía trước theo trục -Z
    this._z -= speed * dt;

    // 2. Cập nhật đổi làn ngang (easing ease-out cubic)
    if (this.isChangingLane) {
      this.laneChangeTimer += dt;
      const t = Math.min(1, this.laneChangeTimer / PLAYER.LANE_CHANGE_DURATION);
      const eased = 1 - Math.pow(1 - t, 3);
      this._x = THREE.MathUtils.lerp(this.laneStartX, this.laneTargetX, eased);

      if (t >= 1) {
        this._x = this.laneTargetX;
        this.currentLane = this.targetLane;
        this.isChangingLane = false;
        this.laneDirection = 0;
      }
    } else if (this.edgeShakeTimer > 0) {
      // Lắc nhẹ ra biên rồi bật về tâm làn
      this.edgeShakeTimer = Math.max(0, this.edgeShakeTimer - dt);
      const progress = 1 - this.edgeShakeTimer / PLAYER.EDGE_SHAKE_DURATION;
      const offset = Math.sin(progress * Math.PI) * PLAYER.EDGE_SHAKE_AMPLITUDE * this.edgeShakeDir;
      this._x = LaneSystem.laneToX(this.currentLane) + offset;
      if (this.edgeShakeTimer === 0) {
        this._x = LaneSystem.laneToX(this.currentLane);
        this.edgeShakeDir = 0;
      }
    }

    // 3. Cập nhật nhảy (parabol) hoặc rơi nhanh hủy nhảy
    if (this.isJumping) {
      if (this.isFastFalling) {
        this._y -= PLAYER.FAST_FALL_SPEED * dt;
        if (this._y <= 0) {
          this._y = 0;
          this.isJumping = false;
          this.isFastFalling = false;
          this.startSlide();
        }
      } else {
        this.jumpTimer += dt;
        const u = Math.min(1, this.jumpTimer / PLAYER.JUMP_DURATION);
        // Cung parabol: đạt đỉnh JUMP_HEIGHT tại u = 0.5
        this._y = 4 * PLAYER.JUMP_HEIGHT * u * (1 - u);
        if (u >= 1) {
          this._y = 0;
          this.isJumping = false;
        }
      }
    }

    // 4. Cập nhật chui
    if (this.isSliding) {
      this.slideTimer -= dt;
      if (this.slideTimer <= 0) {
        this.isSliding = false;
        this.slideTimer = 0;
      }
    }

    // 5. Cập nhật chiều cao & hitbox AABB khớp tư thế
    this.currentHeight = this.isSliding
      ? PLAYER.HEIGHT * PLAYER.SLIDE_HEIGHT_RATIO
      : PLAYER.HEIGHT;
    this.updateHitbox();
  }

  private updateHitbox(): void {
    const halfW = PLAYER.WIDTH / 2;
    const halfL = PLAYER.LENGTH / 2;
    this.hitbox.min.set(this._x - halfW, this._y, this._z - halfL);
    this.hitbox.max.set(this._x + halfW, this._y + this.currentHeight, this._z + halfL);
  }

  /** Đồng bộ transform hiển thị (nội suy giữa 2 bước 60Hz) và tư thế nghiêng/chui */
  syncVisual(alpha: number): void {
    this._renderX = THREE.MathUtils.lerp(this.prevX, this._x, alpha);
    this._renderY = THREE.MathUtils.lerp(this.prevY, this._y, alpha);
    this._renderZ = THREE.MathUtils.lerp(this.prevZ, this._z, alpha);

    this.group.position.set(this._renderX, this._renderY, this._renderZ);

    // Thu thấp chiều cao hình khối còn 50% khi chui để khớp hitbox
    const targetScaleY = this.isSliding ? PLAYER.SLIDE_HEIGHT_RATIO : 1;
    this.visualRoot.scale.set(1, targetScaleY, 1);

    // Nghiêng thân xe khi đổi làn hoặc lắc biên
    let targetRoll = 0;
    if (this.isChangingLane) {
      const t = Math.min(1, this.laneChangeTimer / PLAYER.LANE_CHANGE_DURATION);
      targetRoll = -this.laneDirection * PLAYER.LEAN_ANGLE * Math.sin(t * Math.PI);
    } else if (this.edgeShakeTimer > 0) {
      const p = 1 - this.edgeShakeTimer / PLAYER.EDGE_SHAKE_DURATION;
      targetRoll = -this.edgeShakeDir * (PLAYER.LEAN_ANGLE * 0.65) * Math.sin(p * Math.PI);
    }
    this.visualRoot.rotation.z = targetRoll;

    // Bốc đầu nhẹ khi bay lên, chúi đầu khi rơi nhanh hoặc chui
    let targetPitch = 0;
    if (this.isJumping) {
      if (this.isFastFalling) {
        targetPitch = -0.2;
      } else {
        const u = Math.min(1, this.jumpTimer / PLAYER.JUMP_DURATION);
        targetPitch = (0.5 - u) * 0.45;
      }
    } else if (this.isSliding) {
      targetPitch = -0.1;
    }
    this.visualRoot.rotation.x = targetPitch;

    if (this.debugHelper) {
      this.debugHelper.updateMatrixWorld(true);
    }
  }

  /** Hiệu ứng nhấp nháy trong 1,5s bất tử sau khi vỡ khiên CSCĐ */
  setBlinking(blinking: boolean, timeSec: number): void {
    if (!blinking) {
      this.visualRoot.visible = true;
      return;
    }
    this.visualRoot.visible = Math.floor(timeSec * 16) % 2 === 0;
  }

  /** Đưa xe thẳng về làn giữa và hủy nhảy/chui khi bước vào Phase 3 trên đường đê */
  centerForPhase3(): void {
    this.currentLane = 1;
    this.targetLane = 1;
    this._x = 0;
    this.prevX = 0;
    this._y = 0;
    this.prevY = 0;
    this.isChangingLane = false;
    this.laneDirection = 0;
    this.edgeShakeTimer = 0;
    this.isJumping = false;
    this.isFastFalling = false;
    this.isSliding = false;
    this.currentHeight = PLAYER.HEIGHT;
    this.updateHitbox();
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
    this.isChangingLane = false;
    this.laneChangeTimer = 0;
    this.laneDirection = 0;
    this.edgeShakeTimer = 0;
    this.edgeShakeDir = 0;
    this.isJumping = false;
    this.jumpTimer = 0;
    this.isFastFalling = false;
    this.isSliding = false;
    this.slideTimer = 0;
    this.currentHeight = PLAYER.HEIGHT;
    this.updateHitbox();
    this.syncVisual(1);
  }

  dispose(): void {
    for (const geo of this.disposableGeometries) {
      geo.dispose();
    }
    for (const mat of this.disposableMaterials) {
      mat.dispose();
    }
    this.disposableGeometries.length = 0;
    this.disposableMaterials.length = 0;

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
