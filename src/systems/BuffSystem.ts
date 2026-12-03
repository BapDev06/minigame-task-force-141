import * as THREE from 'three';
import { BUFF, PLAYER, type BuffType, type ObstacleType } from '../config';
import { AnimationLibrary } from '../characters/AnimationLibrary';
import { CharacterFactory, type CharacterInstance } from '../characters/CharacterFactory';
import type { EventBus } from '../core/EventBus';
import type { ProjectileType } from '../entities/Projectile';
import { UpgradeSystem, type GameMode } from './UpgradeSystem';

export interface BuffHudState {
  csgtRemaining: number;
  csgtGraceRemaining: number;
  csgtTotal: number;
  hasShield: boolean;
  shieldRemaining: number;
  shieldTotal: number;
  shieldPostInvincible: number;
  vacuumRemaining: number;
  vacuumTotal: number;
  doubleRemaining: number;
  doubleTotal: number;
}

type EscortState = 'off' | 'arrive' | 'ride' | 'leave';

interface Escort {
  char: CharacterInstance | null;
  root: THREE.Group;
  side: -1 | 1;
  state: EscortState;
  t: number;
  /** Lệch Z so với người chơi (+ = phía sau) */
  offsetZ: number;
  x: number;
}

const ESCORT_BEHIND_Z = 12;

/**
 * Quản lý 3 buff:
 * - CSGT "Dọn đường": 2 xe CSGT phóng từ sau lên hộ tống 2 bên, đẩy vật cản dạt lề.
 * - CSCĐ "Hộ tống": 1 xe CSCĐ chạy ngay phía trước cầm khiên chắn, đỡ 1 lần, CÓ THỜI HẠN.
 * - Máy hút bụi: gắn sau yên, hút tiền 3 làn bán kính 15 m.
 * Bộ đếm pity đặt buff vào `buffSlots` ổn định.
 */
export class BuffSystem {
  readonly group = new THREE.Group();

  private readonly events: EventBus;
  private mode: GameMode = 'casual';

  private csgtRemaining = 0;
  private csgtGraceRemaining = 0;
  private csgtTotalDuration: number = BUFF.CSGT_BASE_DURATION;

  private _hasShield = false;
  private shieldRemaining = 0;
  private shieldTotal: number = BUFF.CSCD_BASE_DURATION;
  private shieldPostInvincible = 0;

  private vacuumRemaining = 0;
  private vacuumTotal: number = BUFF.VACUUM_BASE_DURATION;
  private doubleRemaining = 0;
  private doubleTotal: number = BUFF.DOUBLE_BASE_DURATION;

  // Pity
  private lastCsgtSlotSec = -999;
  private lastCscdSlotSec = -999;
  private lastVacuumSlotSec = -999;
  private csgtScheduledCount = 0;
  private cscdScheduledCount = 0;
  private vacuumScheduledCount = 0;
  private lastDoubleSlotSec = -999;
  private doubleScheduledCount = 0;

  // Hình ảnh đi kèm
  private readonly csgtEscorts: Escort[] = [];
  private readonly cscdEscort: Escort;
  private readonly riotShield: THREE.Group;
  private readonly vacuumRig = new THREE.Group();
  private readonly disposables: { geos: THREE.BufferGeometry[]; mats: THREE.Material[]; texs: THREE.Texture[] } = {
    geos: [],
    mats: [],
    texs: [],
  };
  private animTime = 0;
  private playerBack = 0;
  private shieldBreakTimer = 0;

  constructor(scene: THREE.Scene, events: EventBus) {
    this.events = events;
    this.group.name = 'BuffVisuals';

    for (const side of [-1, 1] as const) {
      this.csgtEscorts.push(this.makeEscort('csgt', side));
    }
    this.cscdEscort = this.makeEscort('cscd', 1);
    this.riotShield = this.buildRiotShield();
    this.cscdEscort.root.add(this.riotShield);
    this.buildVacuumRig();
    this.group.add(this.vacuumRig);

    scene.add(this.group);
  }

  /** Gọi sau khi AnimationLibrary tải xong GLB để thay khối màu bằng model CSGT / CSCĐ / máy hút bụi thật */
  attachModels(): void {
    const lib = AnimationLibrary.getInstance();
    for (const esc of this.csgtEscorts) {
      if (!esc.char && lib.getModel('fox_csgt')) {
        esc.root.clear();
        esc.char = CharacterFactory.create('csgt', true);
        esc.root.add(esc.char.root);
      }
    }
    if (!this.cscdEscort.char && lib.getModel('fox_cscd')) {
      this.cscdEscort.root.clear();
      this.cscdEscort.char = CharacterFactory.create('cscd', true);
      this.cscdEscort.root.add(this.cscdEscort.char.root);
      this.cscdEscort.root.add(this.riotShield);
    }
    const vacGltf = lib.getModel('item_vacuum');
    if (vacGltf) {
      this.vacuumRig.clear();
      const v = vacGltf.scene.clone(true);
      v.scale.multiplyScalar(1.1);
      this.vacuumRig.add(v);
    }
  }

  private makeEscort(role: 'csgt' | 'cscd', side: -1 | 1): Escort {
    const root = new THREE.Group();
    let char: CharacterInstance | null = null;
    if (AnimationLibrary.getInstance().getModel(role === 'csgt' ? 'fox_csgt' : 'fox_cscd')) {
      char = CharacterFactory.create(role, true);
      root.add(char.root);
    } else {
      // Dự phòng khi thiếu model: khối màu
      const geo = new THREE.BoxGeometry(0.8, 1.5, 1.8);
      const mat = new THREE.MeshLambertMaterial({ color: role === 'csgt' ? 0xf5d90a : 0x4f6b3a });
      const box = new THREE.Mesh(geo, mat);
      box.position.y = 0.75;
      root.add(box);
      this.disposables.geos.push(geo);
      this.disposables.mats.push(mat);
    }
    root.visible = false;
    this.group.add(root);
    return { char, root, side, state: 'off', t: 0, offsetZ: ESCORT_BEHIND_Z, x: 0 };
  }

  /**
   * Khiên chống bạo động: tấm polycarbonate trong suốt cong, viền cao su đen + viền sáng xanh nhạt,
   * chữ CẢNH SÁT / CƠ ĐỘNG + huy hiệu sao vàng (đọc xuôi từ máy quay phía sau), tay cầm phía trong.
   * children[0] là cả tấm khiên (được nhún nhẹ khi chạy).
   */
  private buildRiotShield(): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Group();
    g.add(body);
    const R = 1.6; // bán kính cong
    const H = 1.45; // chiều cao
    const HALF = 0.34; // nửa góc cong (rad) → rộng ~1,07 m
    const keep = <T extends THREE.BufferGeometry>(geo: T): T => {
      this.disposables.geos.push(geo);
      return geo;
    };
    const keepM = <T extends THREE.Material>(m: T): T => {
      this.disposables.mats.push(m);
      return m;
    };
    // Tâm trụ đặt sau tấm khiên để mặt lồi hướng ra trước (-Z)
    const curve = new THREE.Group();
    curve.position.set(0, 1.15, -1.25 + R);
    body.add(curve);

    // 1. Tấm trong suốt có ánh phản chiếu
    const panelGeo = keep(new THREE.CylinderGeometry(R, R, H, 24, 1, true, Math.PI - HALF, HALF * 2));
    const panelMat = keepM(
      new THREE.MeshPhongMaterial({
        color: 0xcfe8ff,
        specular: 0xffffff,
        shininess: 140,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    curve.add(new THREE.Mesh(panelGeo, panelMat));

    // 2. Chữ + huy hiệu (texture lật ngang để đọc xuôi từ phía sau)
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 440;
    const ctx = c.getContext('2d');
    if (ctx) {
      // vệt phản chiếu chéo
      const glare = ctx.createLinearGradient(0, 0, 320, 440);
      glare.addColorStop(0.0, 'rgba(255,255,255,0)');
      glare.addColorStop(0.28, 'rgba(255,255,255,0.16)');
      glare.addColorStop(0.34, 'rgba(255,255,255,0)');
      glare.addColorStop(0.62, 'rgba(255,255,255,0)');
      glare.addColorStop(0.66, 'rgba(255,255,255,0.1)');
      glare.addColorStop(0.7, 'rgba(255,255,255,0)');
      ctx.fillStyle = glare;
      ctx.fillRect(0, 0, 320, 440);
      // huy hiệu: vòng đỏ + sao vàng
      ctx.beginPath();
      ctx.arc(160, 78, 40, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(200,24,30,0.95)';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(255,205,0,0.95)';
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 26 : 10.5;
        ctx.lineTo(160 + Math.cos(a) * r, 78 + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,205,0,1)';
      ctx.fill();
      // chữ
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.font = 'bold 66px "Anton SC", Impact, sans-serif';
      ctx.lineWidth = 9;
      ctx.strokeStyle = 'rgba(10,20,40,0.85)';
      ctx.strokeText('CẢNH SÁT', 160, 196);
      ctx.fillStyle = 'rgba(255,255,255,0.98)';
      ctx.fillText('CẢNH SÁT', 160, 196);
      ctx.fillStyle = 'rgba(255,205,0,0.95)';
      ctx.fillRect(40, 214, 240, 10);
      ctx.font = 'bold 40px "Anton SC", Impact, sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeText('CƠ ĐỘNG', 160, 270);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.fillText('CƠ ĐỘNG', 160, 270);
      // 2 sọc phản quang dưới chân khiên
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(30, 380, 260, 8);
      ctx.fillRect(30, 398, 260, 8);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.x = -1;
    tex.offset.x = 1;
    this.disposables.texs.push(tex);
    const decalGeo = keep(new THREE.CylinderGeometry(R - 0.004, R - 0.004, H, 24, 1, true, Math.PI - HALF, HALF * 2));
    const decalMat = keepM(
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
    );
    curve.add(new THREE.Mesh(decalGeo, decalMat));

    // 3. Viền cao su đen bo theo mép cong + viền sáng mảnh
    const pts: THREE.Vector3[] = [];
    const onArc = (t: number, y: number): THREE.Vector3 => {
      const th = Math.PI - HALF + t * HALF * 2;
      return new THREE.Vector3(R * Math.sin(th), y, R * Math.cos(th));
    };
    const N = 10;
    const top = H / 2;
    for (let i = 0; i <= N; i++) pts.push(onArc(i / N, top));
    for (let i = 1; i < 4; i++) pts.push(onArc(1, top - (H * i) / 4));
    for (let i = N; i >= 0; i--) pts.push(onArc(i / N, -top));
    for (let i = 3; i >= 1; i--) pts.push(onArc(0, top - (H * i) / 4));
    const edge = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.1);
    const rimGeo = keep(new THREE.TubeGeometry(edge, 96, 0.03, 6, true));
    const rimMat = keepM(new THREE.MeshLambertMaterial({ color: 0x1f2937 }));
    curve.add(new THREE.Mesh(rimGeo, rimMat));
    const glowGeo = keep(new THREE.TubeGeometry(edge, 96, 0.012, 4, true));
    const glowMat = keepM(
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.scale.setScalar(0.992);
    curve.add(glow);

    // 4. Tay cầm phía trong
    const handleGeo = keep(new THREE.BoxGeometry(0.08, 0.32, 0.06));
    const handle = new THREE.Mesh(handleGeo, rimMat);
    handle.position.set(0.12, 0, -R + 0.08);
    curve.add(handle);

    return g;
  }

  private buildVacuumRig(): void {
    const gltf = AnimationLibrary.getInstance().getModel('item_vacuum');
    if (gltf) {
      const v = gltf.scene.clone(true);
      v.scale.multiplyScalar(1.1);
      this.vacuumRig.add(v);
    } else {
      const geo = new THREE.CylinderGeometry(0.24, 0.32, 0.55, 10);
      const mat = new THREE.MeshLambertMaterial({ color: 0x29e3f0, emissive: 0x29e3f0, emissiveIntensity: 0.6 });
      this.vacuumRig.add(new THREE.Mesh(geo, mat));
      this.disposables.geos.push(geo);
      this.disposables.mats.push(mat);
    }
    this.vacuumRig.visible = false;
  }

  get isCsgtActive(): boolean {
    return this.csgtRemaining > 0;
  }

  get isCsgtGraceActive(): boolean {
    return this.csgtRemaining <= 0 && this.csgtGraceRemaining > 0;
  }

  get isInvincible(): boolean {
    return this.csgtRemaining > 0 || this.csgtGraceRemaining > 0 || this.shieldPostInvincible > 0;
  }

  get isPlayerBlinking(): boolean {
    return this.shieldPostInvincible > 0;
  }

  get hasShield(): boolean {
    return this._hasShield;
  }

  /** Máy hút bụi hút tiền — tạm ngưng trong lúc CSGT Dọn đường (bất tử không kèm hút tiền) */
  /** Đang nhân đôi tiền */
  get isDoubleActive(): boolean {
    return this.doubleRemaining > 0;
  }

  get moneyMultiplier(): number {
    return this.doubleRemaining > 0 ? BUFF.DOUBLE_MULTIPLIER : 1;
  }

  get isVacuumActive(): boolean {
    return this.vacuumRemaining > 0 && this.csgtRemaining <= 0;
  }

  get speedMultiplier(): number {
    return this.csgtRemaining > 0 ? BUFF.CSGT_SPEED_MULTIPLIER : 1;
  }

  get extraGapCloseRate(): number {
    if (this.csgtRemaining <= 0) return 0;
    return BUFF.CSGT_GAP_REDUCE_TOTAL / Math.max(1, this.csgtTotalDuration);
  }

  get hudState(): BuffHudState {
    return {
      csgtRemaining: this.csgtRemaining,
      csgtGraceRemaining: this.csgtGraceRemaining,
      csgtTotal: this.csgtTotalDuration,
      hasShield: this._hasShield,
      shieldRemaining: this.shieldRemaining,
      shieldTotal: this.shieldTotal,
      shieldPostInvincible: this.shieldPostInvincible,
      vacuumRemaining: this.vacuumRemaining,
      vacuumTotal: this.vacuumTotal,
      doubleRemaining: this.doubleRemaining,
      doubleTotal: this.doubleTotal,
    };
  }

  setMode(mode: GameMode): void {
    this.mode = mode;
  }

  /** Pity: CSGT 1–2 lần/phase, CSCĐ ~1 lần/30–40s, Máy hút bụi ~1 lần/60s */
  pickBuffForSlot(slotEtaSec: number): BuffType | null {
    const candidates: Array<{ type: BuffType; overdue: number }> = [];
    const csgtCap = this.mode === 'endless' ? Infinity : BUFF.CSGT_MAX_PER_PHASE;
    // Không xếp CSGT (bất tử) sát ngay sau Máy hút bụi và ngược lại, để 2 buff không chồng nhau
    const vacuumBusyUntil = this.lastVacuumSlotSec + BUFF.VACUUM_BASE_DURATION;
    if (this.csgtScheduledCount < csgtCap && slotEtaSec > vacuumBusyUntil) {
      const dueAt = this.csgtScheduledCount === 0 ? BUFF.PITY.CSGT_FIRST_SEC : this.lastCsgtSlotSec + BUFF.PITY.CSGT_INTERVAL_SEC;
      if (slotEtaSec >= dueAt) candidates.push({ type: 'csgt', overdue: slotEtaSec - dueAt + 6 });
    }
    const vacuumDueAt = this.vacuumScheduledCount === 0 ? BUFF.PITY.VACUUM_FIRST_SEC : this.lastVacuumSlotSec + BUFF.PITY.VACUUM_INTERVAL_SEC;
    if (slotEtaSec >= vacuumDueAt && slotEtaSec > this.lastCsgtSlotSec + 12) candidates.push({ type: 'vacuum', overdue: slotEtaSec - vacuumDueAt + 3 });
    const cscdDueAt = this.cscdScheduledCount === 0 ? BUFF.PITY.CSCD_FIRST_SEC : this.lastCscdSlotSec + BUFF.PITY.CSCD_INTERVAL_SEC;
    if (slotEtaSec >= cscdDueAt) candidates.push({ type: 'cscd', overdue: slotEtaSec - cscdDueAt });
    const doubleDueAt = this.doubleScheduledCount === 0 ? BUFF.PITY.DOUBLE_FIRST_SEC : this.lastDoubleSlotSec + BUFF.PITY.DOUBLE_INTERVAL_SEC;
    if (slotEtaSec >= doubleDueAt) candidates.push({ type: 'double', overdue: slotEtaSec - doubleDueAt + 1 });
    if (candidates.length === 0) return null;

    candidates.sort((a, b) => b.overdue - a.overdue);
    const chosen = candidates[0].type;
    if (chosen === 'csgt') {
      this.csgtScheduledCount += 1;
      this.lastCsgtSlotSec = slotEtaSec;
    } else if (chosen === 'cscd') {
      this.cscdScheduledCount += 1;
      this.lastCscdSlotSec = slotEtaSec;
    } else if (chosen === 'double') {
      this.doubleScheduledCount += 1;
      this.lastDoubleSlotSec = slotEtaSec;
    } else {
      this.vacuumScheduledCount += 1;
      this.lastVacuumSlotSec = slotEtaSec;
    }
    return chosen;
  }

  /** Kích hoạt buff khi nhặt (thời lượng theo chế độ + cấp nâng cấp) */
  activateBuff(type: BuffType): void {
    const duration = UpgradeSystem.durationFor(type, this.mode);

    if (type === 'csgt') {
      this.csgtTotalDuration = duration;
      this.csgtRemaining = duration;
      this.csgtGraceRemaining = BUFF.CSGT_GRACE_DURATION;
      for (const e of this.csgtEscorts) {
        if (e.state === 'off') {
          e.offsetZ = ESCORT_BEHIND_Z;
          e.x = 0;
        }
        e.state = 'arrive';
        e.t = 0;
        e.root.visible = true;
        e.char?.controller?.play('ride_boost');
      }
      return;
    }

    if (type === 'double') {
      this.doubleRemaining = duration;
      this.doubleTotal = duration;
      return;
    }

    if (type === 'vacuum') {
      this.vacuumRemaining = duration;
      this.vacuumTotal = duration;
      this.vacuumRig.visible = true;
      return;
    }

    // CSCĐ: tối đa 1 khiên; đang có mà nhặt thêm → +100.000đ (và làm mới thời hạn)
    if (this._hasShield) {
      this.shieldRemaining = duration;
      this.events.emit('buff:duplicateShield', { bonus: BUFF.CSCD_DUPLICATE_BONUS });
      return;
    }
    this._hasShield = true;
    this.shieldRemaining = duration;
    this.shieldTotal = duration;
    this.riotShield.visible = true;
    this.shieldBreakTimer = 0;
    const e = this.cscdEscort;
    if (e.state === 'off') e.offsetZ = ESCORT_BEHIND_Z;
    e.state = 'arrive';
    e.t = 0;
    e.root.visible = true;
  }

  /** Thử dùng khiên đỡ 1 lần va chạm. Đang Dọn đường thì KHÔNG gọi (khiên không tiêu hao). */
  tryAbsorbCrash(source: ObstacleType | ProjectileType): boolean {
    if (!this._hasShield) return false;
    this._hasShield = false;
    this.shieldRemaining = 0;
    this.shieldPostInvincible = BUFF.CSCD_POST_INVINCIBLE;
    this.shieldBreakTimer = 0.5;
    this.cscdEscort.char?.controller?.playOnce('shield_block', 'ride_idle');
    this.events.emit('buff:shieldBreak', { source });
    return true;
  }

  update(dt: number, playerX: number, playerY: number, playerZ: number, speed = 20, slide = 0, lean = 0): void {
    this.animTime += dt;

    if (this.csgtRemaining > 0) {
      this.csgtRemaining = Math.max(0, this.csgtRemaining - dt);
      if (this.csgtRemaining === 0) {
        for (const e of this.csgtEscorts) {
          e.state = 'leave';
          e.t = 0;
        }
      }
    } else if (this.csgtGraceRemaining > 0) {
      this.csgtGraceRemaining = Math.max(0, this.csgtGraceRemaining - dt);
    }

    if (this.shieldPostInvincible > 0) this.shieldPostInvincible = Math.max(0, this.shieldPostInvincible - dt);

    // Khiên CSCĐ có hạn ở cả 2 chế độ
    if (this._hasShield) {
      this.shieldRemaining = Math.max(0, this.shieldRemaining - dt);
      if (this.shieldRemaining === 0) {
        this._hasShield = false;
        this.cscdEscort.state = 'leave';
        this.cscdEscort.t = 0;
      }
    }
    // Khiên vỡ: rung, mờ dần rồi xe CSCĐ tách ra
    if (this.shieldBreakTimer > 0) {
      this.shieldBreakTimer = Math.max(0, this.shieldBreakTimer - dt);
      this.riotShield.scale.setScalar(1 + (0.5 - this.shieldBreakTimer) * 0.6);
      this.riotShield.visible = Math.floor(this.animTime * 20) % 2 === 0;
      if (this.shieldBreakTimer === 0) {
        this.riotShield.visible = false;
        this.riotShield.scale.setScalar(1);
        this.cscdEscort.state = 'leave';
        this.cscdEscort.t = 0;
      }
    }

    if (this.doubleRemaining > 0) this.doubleRemaining = Math.max(0, this.doubleRemaining - dt);

    // Máy hút bụi: tạm dừng đếm & ẩn trong lúc CSGT Dọn đường, hết CSGT thì chạy tiếp
    if (this.vacuumRemaining > 0) {
      const paused = this.csgtRemaining > 0;
      if (!paused) this.vacuumRemaining = Math.max(0, this.vacuumRemaining - dt);
      this.vacuumRig.visible = this.vacuumRemaining > 0 && !paused;
    }

    // Xe CSGT 2 bên
    for (const e of this.csgtEscorts) {
      this.updateEscort(e, dt, playerX + e.side * BUFF.CSGT_ESCORT_SIDE_X, playerZ, -BUFF.CSGT_ESCORT_LEAD_Z, speed);
    }
    // Xe CSCĐ chạy ngay trước mũi xe người chơi
    // Xe CSCĐ chạy đúng vị trí xe chính (nhảy / lên nóc xe tải theo), xe chính lùi ra sau
    this.updateEscort(this.cscdEscort, dt, playerX, playerZ, 0, speed);
    if (this.cscdEscort.state === 'ride') {
      // Xe CSCĐ phía trước làm động tác trước tiên: bám đúng làn, nhảy, chui drift, nghiêng
      this.cscdEscort.x = playerX;
      this.cscdEscort.root.position.x = playerX;
      this.cscdEscort.root.rotation.set(0, slide * 0.62, -lean * 0.24 + slide * 0.55, 'YXZ');
    }
    this.cscdEscort.root.position.y = playerY;
    const wantBack = this.cscdEscort.state === 'arrive' || this.cscdEscort.state === 'ride' ? BUFF.CSCD_PLAYER_BACK_Z : 0;
    this.playerBack += (wantBack - this.playerBack) * (1 - Math.exp(-6 * dt));
    if (this.cscdEscort.state !== 'off') {
      this.riotShield.children[0].position.y = Math.sin(this.animTime * 6) * 0.03;
    }

    if (this.vacuumRig.visible) {
      // Gắn ở đầu xe (người chơi chạy về -Z), ngang tay lái
      this.vacuumRig.position.set(playerX, playerY + BUFF.VACUUM_RIG_Y, playerZ - PLAYER.LENGTH / 2 - BUFF.VACUUM_RIG_FRONT);
    }

    CharacterFactory.tickSirens(this.animTime);
  }

  /**
   * Di chuyển 1 xe hộ tống: phóng từ sau camera lên vị trí, bám theo, hết buff thì tụt lại sau rồi ẩn.
   */
  private updateEscort(e: Escort, dt: number, targetX: number, playerZ: number, leadZ: number, speed: number): void {
    if (e.state === 'off') return;
    e.t += dt;
    const arrive = BUFF.CSGT_ESCORT_ARRIVE_SEC;
    if (e.state === 'arrive') {
      const k = Math.min(1, e.t / arrive);
      e.offsetZ = THREE.MathUtils.lerp(e.offsetZ, leadZ, 1 - Math.pow(1 - k, 3));
      if (k >= 1) {
        e.state = 'ride';
        e.offsetZ = leadZ;
      }
    } else if (e.state === 'ride') {
      e.offsetZ = leadZ + Math.sin(this.animTime * 1.3 + e.side) * 0.3;
      // Thỉnh thoảng thổi còi / vẫy dẹp đường
      if (Math.random() < dt * 0.25) e.char?.controller?.playOnce('whistle_push', 'ride_idle');
    } else if (e.state === 'leave') {
      e.offsetZ += dt * 14;
      if (e.offsetZ > ESCORT_BEHIND_Z + 4) {
        e.state = 'off';
        e.root.visible = false;
        return;
      }
    }
    e.x = THREE.MathUtils.lerp(e.x, targetX, 1 - Math.exp(-9 * dt));
    e.root.position.set(e.x, 0, playerZ + e.offsetZ);
    const lean = THREE.MathUtils.clamp((targetX - e.x) * -0.25, -0.3, 0.3);
    e.root.rotation.z = lean;
    if (e.char) {
      e.char.controller?.update(dt, speed, 0);
      CharacterFactory.spinWheels(e.char, speed, dt);
    }
  }

  /** Bất tử ngắn (hồi sinh), nhấp nháy như sau khi vỡ khiên */
  grantInvincible(sec: number): void {
    this.shieldPostInvincible = Math.max(this.shieldPostInvincible, sec);
  }

  /** Xe chính lùi ra sau bao nhiêu mét (hình ảnh) khi xe CSCĐ đang chạy thay vị trí */
  get playerVisualBack(): number {
    return this.playerBack;
  }

  /** Các xe hộ tống đang hiển thị (để cutscene CSGT lần đầu quay camera vào) */
  get csgtEscortRoots(): THREE.Object3D[] {
    return this.csgtEscorts.map((e) => e.root);
  }

  reset(): void {
    this.csgtRemaining = 0;
    this.csgtGraceRemaining = 0;
    this._hasShield = false;
    this.shieldRemaining = 0;
    this.shieldPostInvincible = 0;
    this.shieldBreakTimer = 0;
    this.vacuumRemaining = 0;
    this.doubleRemaining = 0;
    this.lastDoubleSlotSec = -999;
    this.doubleScheduledCount = 0;
    this.lastCsgtSlotSec = -999;
    this.lastCscdSlotSec = -999;
    this.lastVacuumSlotSec = -999;
    this.csgtScheduledCount = 0;
    this.cscdScheduledCount = 0;
    this.vacuumScheduledCount = 0;
    for (const e of [...this.csgtEscorts, this.cscdEscort]) {
      e.state = 'off';
      e.root.visible = false;
      e.offsetZ = ESCORT_BEHIND_Z;
    }
    this.riotShield.visible = true;
    this.riotShield.scale.setScalar(1);
    this.vacuumRig.visible = false;
    this.playerBack = 0;
  }

  /** Reset bộ đếm pity khi sang phase mới (CSGT tối đa 2 lần / phase) */
  resetPityForPhase(): void {
    this.csgtScheduledCount = 0;
  }

  dispose(): void {
    for (const geo of this.disposables.geos) geo.dispose();
    for (const mat of this.disposables.mats) mat.dispose();
    for (const t of this.disposables.texs) t.dispose();
    for (const e of [...this.csgtEscorts, this.cscdEscort]) e.char?.controller?.dispose();
    this.group.removeFromParent();
  }
}
