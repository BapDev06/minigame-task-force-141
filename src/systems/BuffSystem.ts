import * as THREE from 'three';
import { BUFF, COLORS, PLAYER, ROAD, type BuffType, type ObstacleType } from '../config';
import type { EventBus } from '../core/EventBus';
import type { ProjectileType } from '../entities/Projectile';

export type GameMode = 'casual' | 'endless';

export interface BuffHudState {
  csgtRemaining: number;
  csgtGraceRemaining: number;
  hasShield: boolean;
  shieldRemaining: number;
  shieldPostInvincible: number;
  vacuumRemaining: number;
}

/**
 * Tính thời lượng buff theo chế độ chơi và cấp nâng cấp.
 * Luật GDD: Casual luôn dùng cấp 0 (mức gốc); nâng cấp chỉ áp dụng trong Endless (Phase 7).
 */
export function getBuffDuration(
  buff: BuffType,
  mode: GameMode,
  upgradeLevel = 0,
): number {
  const effectiveLevel = mode === 'casual' ? 0 : Math.max(0, Math.min(10, upgradeLevel));

  switch (buff) {
    case 'csgt':
      return BUFF.CSGT_BASE_DURATION + effectiveLevel;
    case 'vacuum':
      return BUFF.VACUUM_BASE_DURATION + effectiveLevel;
    case 'cscd':
      // Trong Casual khiên giữ tới khi dùng; trong Endless có hạn 20s + 1s/cấp
      return mode === 'casual' ? Infinity : BUFF.CSCD_ENDLESS_BASE_DURATION + effectiveLevel;
  }
}

/**
 * Hệ thống quản lý 3 buff (CSGT Dọn đường, Khiên CSCĐ Hộ tống, Máy hút bụi),
 * bộ đếm pity sinh buff vào `buffSlots`, quy tắc chồng buff và hình khối 3D đi kèm.
 */
export class BuffSystem {
  readonly group = new THREE.Group();

  private readonly events: EventBus;
  private mode: GameMode = 'casual';

  // Thời lượng còn lại của các buff
  private csgtRemaining = 0;
  private csgtGraceRemaining = 0;
  private csgtTotalDuration: number = BUFF.CSGT_BASE_DURATION;

  private _hasShield = false;
  private shieldDurationRemaining = Infinity;
  private shieldPostInvincible = 0;

  private vacuumRemaining = 0;

  // Bộ đếm pity theo thời điểm dự kiến người chơi chạy tới buffSlot (giây)
  private lastCsgtSlotSec = -999;
  private lastCscdSlotSec = -999;
  private lastVacuumSlotSec = -999;
  private csgtScheduledCount = 0;
  private cscdScheduledCount = 0;
  private vacuumScheduledCount = 0;

  // Hình khối 3D đi kèm (tái sử dụng hoàn toàn, không tạo mới khi chạy)
  private readonly csgtCorridorGroup = new THREE.Group();
  private readonly cscdEscortMesh: THREE.Group;
  private readonly vacuumRigMesh: THREE.Mesh;
  private readonly disposables: {
    geos: THREE.BufferGeometry[];
    mats: THREE.Material[];
  } = { geos: [], mats: [] };

  private escortX = 0;

  constructor(scene: THREE.Scene, events: EventBus) {
    this.events = events;
    this.group.name = 'BuffVisuals';

    this.buildCsgtCorridor();
    this.cscdEscortMesh = this.buildCscdEscort();
    this.vacuumRigMesh = this.buildVacuumRig();

    this.group.add(this.csgtCorridorGroup, this.cscdEscortMesh, this.vacuumRigMesh);
    scene.add(this.group);
  }

  /** Đang trong 5s Dọn đường (tăng tốc x1.5 + đẩy vật cản + rút gap nhanh) */
  get isCsgtActive(): boolean {
    return this.csgtRemaining > 0;
  }

  /** Đang trong 1s bất tử chuyển tiếp sau khi hết tăng tốc CSGT */
  get isCsgtGraceActive(): boolean {
    return this.csgtRemaining <= 0 && this.csgtGraceRemaining > 0;
  }

  /** Đang bất tử do CSGT (5s + 1s chuyển tiếp) hoặc 1,5s sau khi vỡ khiên */
  get isInvincible(): boolean {
    return this.csgtRemaining > 0 || this.csgtGraceRemaining > 0 || this.shieldPostInvincible > 0;
  }

  /** Cần nhấp nháy người chơi trong 1,5s bất tử sau khi khiên vỡ */
  get isPlayerBlinking(): boolean {
    return this.shieldPostInvincible > 0;
  }

  get hasShield(): boolean {
    return this._hasShield;
  }

  get isVacuumActive(): boolean {
    return this.vacuumRemaining > 0;
  }

  /** Hệ số nhân tốc độ hiện tại (x1.5 trong 5s Dọn đường, hết 5s về x1.0 ngay) */
  get speedMultiplier(): number {
    return this.csgtRemaining > 0 ? BUFF.CSGT_SPEED_MULTIPLIER : 1;
  }

  /** Tốc độ rút ngắn gap thêm khi đang Dọn đường (~40m chia đều cho thời lượng gốc 5s) */
  get extraGapCloseRate(): number {
    if (this.csgtRemaining <= 0) return 0;
    return BUFF.CSGT_GAP_REDUCE_TOTAL / Math.max(1, this.csgtTotalDuration);
  }

  get hudState(): BuffHudState {
    return {
      csgtRemaining: this.csgtRemaining,
      csgtGraceRemaining: this.csgtGraceRemaining,
      hasShield: this._hasShield,
      shieldRemaining: this.shieldDurationRemaining,
      shieldPostInvincible: this.shieldPostInvincible,
      vacuumRemaining: this.vacuumRemaining,
    };
  }

  /** Reset giới hạn số lần CSGT mỗi vòng mới trong chế độ Endless */
  resetCsgtQuotaForNewRound(): void {
    this.csgtScheduledCount = 0;
  }

  setMode(mode: GameMode): void {
    this.mode = mode;
  }

  /**
   * Quyết định buff nào đặt vào 1 `buffSlot` dựa trên bộ đếm pity theo thời gian dự kiến.
   * Đảm bảo ổn định: CSGT 1–2 lần/phase, CSCĐ ~1 lần/30–40s, Máy hút bụi ~1 lần/60s.
   */
  pickBuffForSlot(slotEtaSec: number): BuffType | null {
    const candidates: Array<{ type: BuffType; overdue: number }> = [];

    // 1. CSGT (tối đa 2 lần/phase trong Casual)
    if (this.csgtScheduledCount < BUFF.CSGT_MAX_PER_PHASE) {
      const dueAt =
        this.csgtScheduledCount === 0
          ? BUFF.PITY.CSGT_FIRST_SEC
          : this.lastCsgtSlotSec + BUFF.PITY.CSGT_INTERVAL_SEC;
      if (slotEtaSec >= dueAt) {
        candidates.push({ type: 'csgt', overdue: slotEtaSec - dueAt + 6 });
      }
    }

    // 2. Máy hút bụi (~1 lần/60s)
    const vacuumDueAt =
      this.vacuumScheduledCount === 0
        ? BUFF.PITY.VACUUM_FIRST_SEC
        : this.lastVacuumSlotSec + BUFF.PITY.VACUUM_INTERVAL_SEC;
    if (slotEtaSec >= vacuumDueAt) {
      candidates.push({ type: 'vacuum', overdue: slotEtaSec - vacuumDueAt + 3 });
    }

    // 3. Khiên CSCĐ (~1 lần/30–40s)
    const cscdDueAt =
      this.cscdScheduledCount === 0
        ? BUFF.PITY.CSCD_FIRST_SEC
        : this.lastCscdSlotSec + BUFF.PITY.CSCD_INTERVAL_SEC;
    if (slotEtaSec >= cscdDueAt) {
      candidates.push({ type: 'cscd', overdue: slotEtaSec - cscdDueAt });
    }

    if (candidates.length === 0) {
      return null;
    }

    // Chọn buff đang quá hạn lâu nhất
    candidates.sort((a, b) => b.overdue - a.overdue);
    const chosen = candidates[0].type;

    if (chosen === 'csgt') {
      this.csgtScheduledCount += 1;
      this.lastCsgtSlotSec = slotEtaSec;
    } else if (chosen === 'cscd') {
      this.cscdScheduledCount += 1;
      this.lastCscdSlotSec = slotEtaSec;
    } else {
      this.vacuumScheduledCount += 1;
      this.lastVacuumSlotSec = slotEtaSec;
    }

    return chosen;
  }

  /**
   * Kích hoạt buff khi người chơi nhặt được (CSGT có thể gọi sau khi kết thúc EV-CSGT).
   */
  activateBuff(type: BuffType, upgradeLevel = 0): void {
    const duration = getBuffDuration(type, this.mode, upgradeLevel);

    if (type === 'csgt') {
      // Nhặt lại CSGT đang chạy → reset đủ thời lượng
      this.csgtTotalDuration = duration;
      this.csgtRemaining = duration;
      this.csgtGraceRemaining = BUFF.CSGT_GRACE_DURATION;
      this.csgtCorridorGroup.visible = true;
      return;
    }

    if (type === 'vacuum') {
      // Nhặt lại Máy hút bụi đang chạy → reset đủ thời lượng
      this.vacuumRemaining = duration;
      this.vacuumRigMesh.visible = true;
      return;
    }

    // CSCĐ — Hộ tống: tối đa 1 khiên; đã có khiên mà nhặt thêm → +100.000đ
    if (this._hasShield) {
      this.events.emit('buff:duplicateShield', { bonus: BUFF.CSCD_DUPLICATE_BONUS });
      return;
    }

    this._hasShield = true;
    this.shieldDurationRemaining = duration;
    this.cscdEscortMesh.visible = true;
  }

  /**
   * Thử dùng Khiên CSCĐ để đỡ 1 lần va chạm.
   * Luật: đang Dọn đường (hoặc grace 1s) thì KHÔNG gọi hàm này (khiên không tiêu hao).
   * Trả về true nếu khiên đã đỡ giúp thành công.
   */
  tryAbsorbCrash(source: ObstacleType | ProjectileType): boolean {
    if (!this._hasShield) return false;

    this._hasShield = false;
    this.shieldDurationRemaining = Infinity;
    this.shieldPostInvincible = BUFF.CSCD_POST_INVINCIBLE;
    this.cscdEscortMesh.visible = false;
    this.events.emit('buff:shieldBreak', { source });
    return true;
  }

  update(dt: number, playerX: number, playerY: number, playerZ: number): void {
    // 1. Đếm lùi CSGT (5s Dọn đường -> 1s chuyển tiếp bất tử)
    if (this.csgtRemaining > 0) {
      this.csgtRemaining = Math.max(0, this.csgtRemaining - dt);
      if (this.csgtRemaining === 0) {
        this.csgtCorridorGroup.visible = false;
      }
    } else if (this.csgtGraceRemaining > 0) {
      this.csgtGraceRemaining = Math.max(0, this.csgtGraceRemaining - dt);
    }

    // 2. Đếm lùi bất tử sau khi vỡ khiên (1,5s)
    if (this.shieldPostInvincible > 0) {
      this.shieldPostInvincible = Math.max(0, this.shieldPostInvincible - dt);
    }

    // 3. Thời hạn khiên (chỉ áp dụng ở Endless — Casual là Infinity)
    if (this._hasShield && Number.isFinite(this.shieldDurationRemaining)) {
      this.shieldDurationRemaining -= dt;
      if (this.shieldDurationRemaining <= 0) {
        this._hasShield = false;
        this.cscdEscortMesh.visible = false;
      }
    }

    // 4. Đếm lùi Máy hút bụi (30s)
    if (this.vacuumRemaining > 0) {
      this.vacuumRemaining = Math.max(0, this.vacuumRemaining - dt);
      if (this.vacuumRemaining === 0) {
        this.vacuumRigMesh.visible = false;
      }
    }

    // 5. Đồng bộ vị trí các hình khối 3D đi kèm theo người chơi
    if (this.csgtCorridorGroup.visible) {
      // Khóa theo bước 8m để tạo cảm giác hàng CSGT đứng cố định hai bên lề đường đang trôi qua
      const snappedZ = Math.floor(playerZ / 8) * 8;
      this.csgtCorridorGroup.position.set(0, 0, snappedZ);
    }

    if (this.cscdEscortMesh.visible) {
      const targetEscortX = playerX + (playerX > 0 ? -1.1 : 1.1);
      const alpha = 1 - Math.exp(-8 * dt);
      this.escortX = THREE.MathUtils.lerp(this.escortX, targetEscortX, alpha);
      this.cscdEscortMesh.position.set(this.escortX, 0, playerZ + 2.45);
    }

    if (this.vacuumRigMesh.visible) {
      this.vacuumRigMesh.position.set(playerX, playerY + 1.15, playerZ + PLAYER.LENGTH / 2 + 0.35);
      this.vacuumRigMesh.rotation.y += dt * 5;
    }
  }

  private buildCsgtCorridor(): void {
    const officerGeo = new THREE.BoxGeometry(0.65, 1.65, 0.55);
    const officerMat = new THREE.MeshStandardMaterial({
      color: COLORS.BUFF_CSGT,
      emissive: COLORS.BUFF_CSGT,
      emissiveIntensity: 0.45,
      roughness: 0.4,
    });
    const batonGeo = new THREE.BoxGeometry(0.12, 0.7, 0.12);
    const batonMat = new THREE.MeshStandardMaterial({
      color: 0xff3b30,
      emissive: 0xff3b30,
      emissiveIntensity: 1.6,
    });

    const sideX = ROAD.WIDTH / 2 + 0.85;
    // Hai hàng mỗi bên 8 khối vàng dọc hai bên lề từ sau lưng tới xa phía trước
    for (let i = -1; i <= 6; i++) {
      const z = -i * 8;
      for (const side of [-1, 1] as const) {
        const officer = new THREE.Mesh(officerGeo, officerMat);
        officer.position.set(side * sideX, 0.825, z);
        this.csgtCorridorGroup.add(officer);

        const baton = new THREE.Mesh(batonGeo, batonMat);
        baton.position.set(side * (sideX - 0.42), 1.35, z);
        this.csgtCorridorGroup.add(baton);
      }
    }

    this.csgtCorridorGroup.visible = false;
    this.disposables.geos.push(officerGeo, batonGeo);
    this.disposables.mats.push(officerMat, batonMat);
  }

  private buildCscdEscort(): THREE.Group {
    const group = new THREE.Group();
    const bodyGeo = new THREE.BoxGeometry(0.85, 1.5, 1.9);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: COLORS.BUFF_CSCD,
      emissive: 0x2d4a1e,
      emissiveIntensity: 0.35,
      roughness: 0.5,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.75;

    const shieldGeo = new THREE.BoxGeometry(0.75, 0.95, 0.12);
    const shieldMat = new THREE.MeshStandardMaterial({
      color: 0x29e3f0,
      emissive: 0x29e3f0,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.75,
    });
    const shield = new THREE.Mesh(shieldGeo, shieldMat);
    shield.position.set(0, 1.0, -1.02);

    group.add(body, shield);
    group.visible = false;
    this.disposables.geos.push(bodyGeo, shieldGeo);
    this.disposables.mats.push(bodyMat, shieldMat);
    return group;
  }

  private buildVacuumRig(): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(0.24, 0.32, 0.55, 10);
    const mat = new THREE.MeshStandardMaterial({
      color: COLORS.BUFF_VACUUM,
      emissive: COLORS.BUFF_VACUUM,
      emissiveIntensity: 0.8,
      roughness: 0.3,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    this.disposables.geos.push(geo);
    this.disposables.mats.push(mat);
    return mesh;
  }

  reset(): void {
    this.csgtRemaining = 0;
    this.csgtGraceRemaining = 0;
    this._hasShield = false;
    this.shieldDurationRemaining = Infinity;
    this.shieldPostInvincible = 0;
    this.vacuumRemaining = 0;

    this.lastCsgtSlotSec = -999;
    this.lastCscdSlotSec = -999;
    this.lastVacuumSlotSec = -999;
    this.csgtScheduledCount = 0;
    this.cscdScheduledCount = 0;
    this.vacuumScheduledCount = 0;

    this.csgtCorridorGroup.visible = false;
    this.cscdEscortMesh.visible = false;
    this.vacuumRigMesh.visible = false;
    this.escortX = 0;
  }

  dispose(): void {
    for (const geo of this.disposables.geos) geo.dispose();
    for (const mat of this.disposables.mats) mat.dispose();
    this.disposables.geos.length = 0;
    this.disposables.mats.length = 0;
    this.group.removeFromParent();
  }
}
