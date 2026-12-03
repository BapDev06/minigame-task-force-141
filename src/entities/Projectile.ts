import * as THREE from 'three';
import { OUTLINE, PHASE_2, ROAD } from '../config';
import { addOutline } from '../systems/HighlightOutline';
import { glowSprite } from './GlowSprite';
import type { EventBus } from '../core/EventBus';
import type { Rng } from '../core/Rng';
import type { Player } from './Player';
import { LaneSystem, type LaneIndex } from '../world/LaneSystem';

export type ProjectileType = 'bomb' | 'rocket' | 'gun' | 'nails' | 'crate' | 'barrel' | 'sandbag';

/** Đồ bay thẳng dọc làn từ xe cướp (có vạch ngắm đỏ trên mặt đường) */
const AIMED_TYPES: readonly ProjectileType[] = ['rocket', 'gun'];

/** Đồ hất xuống thành vật cản thật trên đường (không bay như đạn) */
const DROP_TYPES: readonly ProjectileType[] = ['barrel', 'sandbag'];

/** Đồ nhảy qua được */
export function isJumpableThrow(type: ProjectileType): boolean {
  return type === 'nails' || type === 'crate' || type === 'barrel' || type === 'sandbag';
}

/** Thời gian cướp quay lại vung tay trước khi đồ rời tay (cảnh báo hiện trước) */
const WINDUP_SEC = 0.35;
/** Thời gian bay vòng cầu của bom / túi đinh / két bia từ tay cướp xuống đường */
const LOB_SEC = 0.55;

interface ActiveProjectile {
  type: ProjectileType;
  lanes: LaneIndex[];
  mesh: THREE.Group;
  warnMesh?: THREE.Mesh;
  effectMesh?: THREE.Object3D;
  blast?: THREE.Mesh;
  /** Độ cao điểm rơi (mặt đường hoặc nóc xe tải) */
  landY?: number;
  /** Điểm xuất phát (vị trí xe cướp lúc ném) */
  fromX: number;
  fromZ: number;
  /** Điểm rơi / mục tiêu */
  toX: number;
  worldZ: number;
  x: number;
  y: number;
  timer: number;
  state: 'lob' | 'armed' | 'active' | 'done';
  hitChecked: boolean;
  dodgedEmitted: boolean;
  startDist: number;
  /** Vạch ngắm đỏ trên mặt đường (phóng lợn / súng) */
  aim?: THREE.Mesh;
}

interface PendingThrow {
  type: ProjectileType;
  lanes: LaneIndex[];
  delay: number;
  aim?: THREE.Mesh;
}

export interface ProjectileCollisionOptions {
  invincible: boolean;
  tryAbsorbCrash?: (source: ProjectileType) => boolean;
}

/** Mối nguy từ đồ ném (cho chế độ Tự chơi): 'lane' = phải đổi làn, 'jump' = nhảy qua */
export interface ProjectileThreat {
  lanes: LaneIndex[];
  z: number;
  kind: 'lane' | 'jump';
}

export interface ProjectileContext {
  /** Đang ở pha ném đồ và không bị CSGT dọn đường */
  canThrow: boolean;
  interval: number;
  doubleWindow: boolean;
  speed: number;
  thiefX: number;
  thiefZ: number;
  player: Player;
  rng: Rng;
  options: ProjectileCollisionOptions;
  /** Cướp bắt đầu ném (để Game phát hoạt ảnh, âm thanh, cảnh báo làn) */
  onThrow?: (type: ProjectileType, lanes: LaneIndex[]) => void;
  /** Bom nổ / đạn trúng mặt đường (rung camera + âm thanh) */
  onExplode?: (x: number, z: number) => void;
  /** Độ cao mặt đỡ (nóc xe tải) tại (x, z) — bom rơi lên nóc xe thì nổ ở đó */
  groundAt?: (x: number, z: number) => number;
  /** Làn có vật cản map trong khoảng z (zNear gần người chơi, zFar xa) — để đợt ném luôn chừa đường */
  busyLanes?: (zNear: number, zFar: number) => boolean[];
  /** Đồ bay thẳng rời tay (phóng lợn / súng) tại vị trí xe cướp */
  onFire?: (type: ProjectileType, x: number, z: number) => void;
  /** Cướp hất thùng phi / bao cát xuống làn `lane` tại z (thành vật cản trên đường) */
  dropObstacle?: (type: ProjectileType, lane: LaneIndex, z: number) => void;
  /** Có xe tải che khuất quanh (làn, z) không — tránh ném đồ ngay sau thùng xe */
  truckNear?: (lane: LaneIndex, z: number) => boolean;
}

/**
 * Đồ cướp ném trong Áp sát (Casual Phase 2 / Endless):
 * - bomb: ném vòng cầu xuống làn trước mặt, vòng đỏ nháy, nổ khi người chơi chạy tới (đổi làn)
 * - rocket: súng phóng lựu — đạn bay CHẬM từ đúng vị trí xe cướp về phía người chơi (đổi làn)
 * - nails: túi đinh rải ngang 1–2 làn ngay sau xe cướp (nhảy)
 * - crate: két bia rơi xuống rồi lăn chậm ngược về phía người chơi (nhảy / đổi làn)
 * Luôn chừa ít nhất 1 làn an toàn; né thành công +50 điểm; CSGT quét sạch; khiên đỡ được.
 */
export class ProjectileManager {
  readonly group = new THREE.Group();

  private readonly events: EventBus;
  private readonly items: ActiveProjectile[] = [];
  private readonly pending: PendingThrow[] = [];
  private readonly hitbox = new THREE.Box3();

  private throwCooldown = 2.0;
  private animTime = 0;

  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];

  private readonly bombRingGeo: THREE.RingGeometry;
  private readonly bombGeo: THREE.SphereGeometry;
  private readonly blastGeo: THREE.SphereGeometry;
  private readonly rocketBodyGeo: THREE.CylinderGeometry;
  private readonly rocketTipGeo: THREE.BoxGeometry;
  private readonly flameGeo: THREE.CylinderGeometry;
  private readonly trailGeo: THREE.PlaneGeometry;
  private readonly nailsGeo: THREE.BoxGeometry;
  private readonly spikeGeo: THREE.ConeGeometry;
  private readonly crateGeo: THREE.BoxGeometry;
  private readonly bottleGeo: THREE.CylinderGeometry;

  private readonly warnRedMat: THREE.MeshBasicMaterial;
  private readonly bombMat: THREE.MeshLambertMaterial;
  private readonly blastMat: THREE.MeshBasicMaterial;
  private readonly rocketMat: THREE.MeshLambertMaterial;
  private readonly tipMat: THREE.MeshLambertMaterial;
  private readonly flameMat: THREE.MeshBasicMaterial;
  private readonly trailMat: THREE.MeshBasicMaterial;
  private readonly nailsMat: THREE.MeshLambertMaterial;
  private readonly spikeMat: THREE.MeshLambertMaterial;
  private readonly crateMat: THREE.MeshLambertMaterial;
  private readonly bottleMat: THREE.MeshLambertMaterial;
  private readonly aimGeo: THREE.PlaneGeometry;
  private readonly aimRocketMat: THREE.MeshBasicMaterial;
  private readonly aimGunMat: THREE.MeshBasicMaterial;
  private readonly tracerGeo: THREE.BoxGeometry;
  private readonly tracerMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene, events: EventBus) {
    this.events = events;
    this.group.name = 'Projectiles';
    scene.add(this.group);

    const g = <T extends THREE.BufferGeometry>(geo: T): T => {
      this.geos.push(geo);
      return geo;
    };
    const m = <T extends THREE.Material>(mat: T): T => {
      this.mats.push(mat);
      return mat;
    };

    this.bombRingGeo = g(new THREE.RingGeometry(0.7, 1.05, 28));
    this.bombRingGeo.rotateX(-Math.PI / 2);
    this.bombGeo = g(new THREE.SphereGeometry(0.26, 12, 10));
    this.blastGeo = g(new THREE.SphereGeometry(1.2, 14, 10));
    // Dao phóng lợn: cán tuýp sắt dài + lưỡi dao bầu nhọn sáng bóng + băng vải đỏ + vệt cảnh báo
    this.rocketBodyGeo = g(new THREE.CylinderGeometry(0.045, 0.045, 1.45, 8));
    this.rocketBodyGeo.rotateX(Math.PI / 2);
    this.rocketTipGeo = g(new THREE.BoxGeometry(0.035, 0.24, 0.62));
    this.flameGeo = g(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 8));
    this.flameGeo.rotateX(Math.PI / 2);
    this.trailGeo = g(new THREE.PlaneGeometry(0.28, 3.6));
    this.trailGeo.rotateX(-Math.PI / 2);
    this.nailsGeo = g(new THREE.BoxGeometry(1, 0.08, PHASE_2.NAILS_LENGTH));
    this.spikeGeo = g(new THREE.ConeGeometry(0.06, PHASE_2.NAILS_HEIGHT, 4));
    this.crateGeo = g(new THREE.BoxGeometry(1.15, PHASE_2.CRATE_HEIGHT * 0.7, PHASE_2.CRATE_LENGTH));
    this.bottleGeo = g(new THREE.CylinderGeometry(0.06, 0.07, 0.34, 6));

    this.warnRedMat = m(new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.9, side: THREE.DoubleSide, toneMapped: false }));
    this.bombMat = m(new THREE.MeshLambertMaterial({ color: 0x111318 }));
    this.blastMat = m(new THREE.MeshBasicMaterial({ color: 0xffa23a, transparent: true, opacity: 0.85, toneMapped: false }));
    // Phóng lợn: cán cam sáng tự phát sáng cho nổi trên nền đường tối
    this.rocketMat = m(new THREE.MeshLambertMaterial({ color: 0xff8a1f, emissive: 0xff5a00, emissiveIntensity: 0.8 }));
    this.tipMat = m(new THREE.MeshLambertMaterial({ color: 0xf1f5f9, emissive: 0xe2e8f0, emissiveIntensity: 0.9 }));
    this.flameMat = m(new THREE.MeshBasicMaterial({ color: 0xe23b2e, toneMapped: false }));
    this.trailMat = m(new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.nailsMat = m(new THREE.MeshLambertMaterial({ color: 0x4b5563 }));
    this.spikeMat = m(new THREE.MeshLambertMaterial({ color: 0xe5e7eb, emissive: 0x7f1d1d, emissiveIntensity: 0.4 }));
    this.crateMat = m(new THREE.MeshLambertMaterial({ color: 0xd97706 }));
    this.bottleMat = m(new THREE.MeshLambertMaterial({ color: 0x15803d, emissive: 0x14532d, emissiveIntensity: 0.3 }));
    // Vạch ngắm: dải đỏ mờ (phóng lợn) / tia laser mảnh (súng) dọc làn
    this.aimGeo = g(new THREE.PlaneGeometry(1, 1));
    this.aimGeo.rotateX(-Math.PI / 2);
    const aimMat = (opacity: number): THREE.MeshBasicMaterial =>
      m(new THREE.MeshBasicMaterial({ color: 0xff2a1f, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.aimRocketMat = aimMat(0.42);
    this.aimGunMat = aimMat(0.6);
    this.tracerGeo = g(new THREE.BoxGeometry(0.14, 0.14, 1.6));
    this.tracerMat = m(new THREE.MeshBasicMaterial({ color: 0xfff1a8, toneMapped: false }));
  }

  /** Các mối nguy đang hoạt động */
  threats(): ProjectileThreat[] {
    const out: ProjectileThreat[] = [];
    for (const it of this.items) {
      if (it.state === 'done' || (it.state === 'lob' && it.type !== 'bomb')) continue;
      const kind = isJumpableThrow(it.type) ? 'jump' : 'lane';
      out.push({ lanes: it.lanes, z: it.worldZ, kind });
    }
    for (const p of this.pending) out.push({ lanes: p.lanes, z: -1e9, kind: 'lane' });
    return out.filter((t) => t.z > -1e8);
  }

  get activeCount(): number {
    return this.items.length + this.pending.length;
  }

  /** Tạm hoãn đợt ném kế tiếp ít nhất `sec` giây (nhường chỗ cho cột điện đổ) */
  holdOff(sec: number): void {
    this.throwCooldown = Math.max(this.throwCooldown, sec);
  }

  /** CSGT Dọn đường quét sạch mọi đồ cướp ném */
  clearAll(): void {
    for (const item of this.items) {
      this.group.remove(item.mesh);
      if (item.aim) this.group.remove(item.aim);
    }
    for (const p of this.pending) if (p.aim) this.group.remove(p.aim);
    this.items.length = 0;
    this.pending.length = 0;
  }

  reset(): void {
    this.clearAll();
    this.throwCooldown = 2.0;
    this.animTime = 0;
  }

  /** Cập nhật lịch ném, chuyển động và va chạm. Trả về true nếu người chơi vừa trúng đòn và thua. */
  update(dt: number, ctx: ProjectileContext): boolean {
    this.animTime += dt;
    const { player } = ctx;

    // 1. Lịch ném: hết cooldown → cướp vung tay (cảnh báo) → WINDUP_SEC sau đồ rời tay
    if (ctx.canThrow) {
      this.throwCooldown -= dt;
      if (this.throwCooldown <= 0) {
        this.throwCooldown = ctx.interval;
        // Mỗi đợt: 2–3 món tung ra cùng lúc, luôn có đường thoát — kể cả khi trên đường có vật cản map
        // (vùng từ trước mũi xe tới quá xe cướp một đoạn: nơi đồ ném sẽ rơi / bay qua)
        const busy = ctx.busyLanes?.(player.z + 2, ctx.thiefZ - 35) ?? [false, false, false];
        // Nhịp ném dày nên đợt trước có thể chưa qua: làn còn đồ đang bay / chờ rời tay cũng tính là kẹt
        // (chỉ tính món còn xa > 18 m — món sắp tới thì đã qua trước khi đợt mới rơi xuống)
        for (const it of this.items) if (it.state !== 'done' && player.z - it.worldZ > 18) for (const l of it.lanes) busy[l] = true;
        for (const p of this.pending) for (const l of p.lanes) busy[l] = true;
        const volley = this.planVolley(player, ctx.rng, ctx.doubleWindow, busy);
        if (volley.length === 0) {
          this.throwCooldown = 0.4; // đường đang kẹt: chờ chút rồi thử lại
        } else {
          const windup = Math.max(...volley.map((v) => this.windupFor(v.type)));
          volley.forEach((v, i) => {
            const aim = AIMED_TYPES.includes(v.type) ? this.makeAim(v.type) : undefined;
            this.pending.push({ type: v.type, lanes: [v.lane], delay: windup + i * PHASE_2.VOLLEY_STAGGER_SEC, aim });
            ctx.onThrow?.(v.type, [v.lane]);
          });
        }
      }
    }
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      p.delay -= dt;
      if (p.delay <= 0) {
        this.pending.splice(i, 1);
        this.spawn(p.type, p.lanes, ctx, p.aim);
      } else if (p.aim) {
        this.placeAim(p.aim, LaneSystem.laneToX(p.lanes[0]), player.z - 1, ctx.thiefZ);
      }
    }
    // Vạch ngắm nhấp nháy (súng nháy nhanh hơn)
    this.aimRocketMat.opacity = 0.2 + Math.abs(Math.sin(this.animTime * 7)) * 0.16;
    this.aimGunMat.opacity = 0.4 + Math.abs(Math.sin(this.animTime * 16)) * 0.4;

    // 2. Cập nhật từng món
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      const crashed =
        item.type === 'bomb'
          ? this.updateBomb(item, dt, ctx)
          : item.type === 'rocket' || item.type === 'gun'
            ? this.updateRocket(item, dt, ctx)
            : item.type === 'nails'
              ? this.updateNails(item, dt, ctx)
              : this.updateCrate(item, dt, ctx);
      if (crashed) return true;

      if (item.state === 'done') {
        this.group.remove(item.mesh);
        if (item.aim) this.group.remove(item.aim);
        this.items.splice(i, 1);
      }
    }
    return false;
  }

  /**
   * Lên 1 đợt ném 2–3 món (mỗi món 1 làn):
   * - 2 món: chừa 1 làn trống (ưu tiên không phải làn người chơi đang đứng để buộc phải né)
   * - 3 món: phủ cả 3 làn nhưng ít nhất 1 món là túi đinh / két bia (nhảy qua được)
   * Đang trên cao (nhảy) thì không dùng đồ cần nhảy làm lối thoát duy nhất — vẫn còn đổi làn/nhảy kịp vì cảnh báo 0,5–0,9s.
   */
  private planVolley(player: Player, rng: Rng, late: boolean, busy: boolean[]): Array<{ type: ProjectileType; lane: LaneIndex }> {
    const any: ProjectileType[] = ['bomb', 'rocket', 'gun', 'nails', 'crate', 'bomb', 'barrel', 'sandbag', 'gun'];
    const jumpable: ProjectileType[] = ['nails', 'crate', 'barrel', 'sandbag'];
    // Có vật cản map trên đường: chỉ ném 1 món vào làn trống, luôn chừa ≥ 1 làn sạch hoàn toàn
    const open = ([0, 1, 2] as LaneIndex[]).filter((l) => !busy[l]);
    if (open.length < 3) {
      if (open.length < 2) return [];
      const lane = open.includes(player.lane) ? player.lane : rng.pick(open);
      return [{ type: rng.pick(any), lane }];
    }
    const lanes: LaneIndex[] = [0, 1, 2];
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }
    const triple = rng.next() < (late ? PHASE_2.VOLLEY_TRIPLE_CHANCE_LATE : PHASE_2.VOLLEY_TRIPLE_CHANCE);
    if (!triple) {
      // làn trống: khác làn người chơi nếu được
      const freeIdx = lanes.findIndex((l) => l !== player.lane);
      const free = lanes[freeIdx >= 0 ? freeIdx : 0];
      return lanes.filter((l) => l !== free).map((lane) => ({ type: rng.pick(any), lane }));
    }
    const escape = lanes[Math.floor(rng.next() * 3)];
    return lanes.map((lane) => ({ type: lane === escape ? rng.pick(jumpable) : rng.pick(any), lane }));
  }

  /** Thời gian cướp vung tay / ngắm trước khi đồ rời tay (phóng lợn ngắm lâu hơn vì bay rất nhanh) */

  private windupFor(type: ProjectileType): number {
    return type === 'rocket' ? PHASE_2.ROCKET_WINDUP_SEC : type === 'gun' ? PHASE_2.GUN_WINDUP_SEC : WINDUP_SEC;
  }

  private makeAim(type: ProjectileType): THREE.Mesh {
    const aim = new THREE.Mesh(this.aimGeo, type === 'gun' ? this.aimGunMat : this.aimRocketMat);
    aim.userData.width = type === 'gun' ? 0.14 : 1.3;
    aim.renderOrder = 2;
    this.group.add(aim);
    return aim;
  }

  /** Trải vạch ngắm dọc làn từ nearZ (trước mũi xe mình) tới farZ (xe cướp / đầu đạn) */
  private placeAim(aim: THREE.Mesh, x: number, nearZ: number, farZ: number): void {
    const len = nearZ - farZ;
    aim.visible = len > 0.5;
    if (!aim.visible) return;
    aim.position.set(x, 0.05, (nearZ + farZ) / 2);
    aim.scale.set(aim.userData.width as number, 1, len);
  }

  private spawn(type: ProjectileType, lanes: LaneIndex[], ctx: ProjectileContext, aim?: THREE.Mesh): void {
    if (DROP_TYPES.includes(type)) {
      ctx.dropObstacle?.(type, lanes[0], ctx.thiefZ + 3);
      return;
    }
    const mesh = new THREE.Group();
    const playerZ = ctx.player.z;
    const minLane = lanes[0];
    const maxLane = lanes[lanes.length - 1];
    const toX = (LaneSystem.laneToX(minLane) + LaneSystem.laneToX(maxLane)) / 2;
    const item: ActiveProjectile = {
      type,
      lanes,
      mesh,
      fromX: ctx.thiefX,
      fromZ: ctx.thiefZ + 1.2,
      toX,
      worldZ: ctx.thiefZ + 1.2,
      x: ctx.thiefX,
      y: 1.3,
      timer: 0,
      state: 'lob',
      hitChecked: false,
      dodgedEmitted: false,
      startDist: Math.max(1, playerZ - ctx.thiefZ),
    };

    if (type === 'bomb') {
      // Điểm rơi: nơi người chơi sẽ tới sau ~1,2s
      item.worldZ = Math.min(ctx.thiefZ + 3, playerZ - ctx.speed * PHASE_2.BOMB_WARN_SEC);
      item.landY = ctx.groundAt?.(toX, item.worldZ) ?? 0;
      const bomb = new THREE.Mesh(this.bombGeo, this.bombMat);
      const ring = new THREE.Mesh(this.bombRingGeo, this.warnRedMat);
      ring.visible = false;
      const blast = new THREE.Mesh(this.blastGeo, this.blastMat);
      blast.visible = false;
      mesh.add(bomb, ring, blast);
      item.effectMesh = bomb;
      item.warnMesh = ring;
      item.blast = blast;
    } else if (type === 'gun') {
      // Loạt 3 viên đạn vạch sáng bay thẳng dọc làn (không lượn như phóng lợn)
      for (let i = 0; i < 3; i++) {
        const tr = new THREE.Mesh(this.tracerGeo, this.tracerMat);
        tr.position.z = -i * PHASE_2.GUN_SPACING;
        // Quầng vàng quanh mỗi viên cho dễ thấy
        tr.add(glowSprite(0xffd23f, 1.1, 0, 0, 0, 0.9));
        mesh.add(tr);
      }
      item.fromX = toX;
      item.x = toX;
      item.y = PHASE_2.GUN_Y;
      item.state = 'active';
    } else if (type === 'rocket') {
      // Dao phóng lợn bay hướng mũi (+Z) về phía người chơi từ đúng vị trí xe cướp
      const pipe = new THREE.Mesh(this.rocketBodyGeo, this.rocketMat);
      pipe.position.z = -0.35;
      const blade = new THREE.Mesh(this.rocketTipGeo, this.tipMat);
      blade.position.set(0, 0.04, 0.62);
      const wrap = new THREE.Mesh(this.flameGeo, this.flameMat);
      wrap.position.z = 0.25;
      const trail = new THREE.Mesh(this.trailGeo, this.trailMat);
      trail.position.set(0, -0.02, -2.3);
      const spear = new THREE.Group();
      spear.add(pipe, blade, wrap, trail);
      // To hơn + quầng đỏ cam bám theo để nhìn rõ từ xa
      spear.scale.setScalar(1.6);
      spear.add(glowSprite(0xff5a1f, 1.6, 0, 0.05, 0.2, 0.85));
      mesh.add(spear);
      item.effectMesh = spear;
      item.y = PHASE_2.ROCKET_Y;
      item.state = 'active';
    } else if (type === 'nails') {
      item.worldZ = ctx.thiefZ + 2.5;
      const span = lanes.length === 1 ? 1.75 : (maxLane - minLane) * ROAD.LANE_WIDTH + 1.75;
      const strip = new THREE.Group();
      const base = new THREE.Mesh(this.nailsGeo, this.nailsMat);
      base.scale.x = span;
      strip.add(base);
      const n = Math.round(span / 0.28);
      for (let i = 0; i < n; i++) {
        for (const dz of [-0.4, 0, 0.4]) {
          const spike = new THREE.Mesh(this.spikeGeo, this.spikeMat);
          spike.position.set(-span / 2 + (i + 0.5) * (span / n), PHASE_2.NAILS_HEIGHT / 2, dz + (i % 2) * 0.12);
          strip.add(spike);
        }
      }
      mesh.add(strip);
      item.effectMesh = strip;
    } else {
      item.worldZ = ctx.thiefZ + 2.5;
      const crate = new THREE.Group();
      const box = new THREE.Mesh(this.crateGeo, this.crateMat);
      box.position.y = PHASE_2.CRATE_HEIGHT * 0.35;
      crate.add(box);
      for (let i = 0; i < 6; i++) {
        const b = new THREE.Mesh(this.bottleGeo, this.bottleMat);
        b.position.set(-0.4 + (i % 3) * 0.4, PHASE_2.CRATE_HEIGHT * 0.78, -0.25 + Math.floor(i / 3) * 0.5);
        crate.add(b);
      }
      mesh.add(crate);
      item.effectMesh = crate;
    }

    mesh.position.set(item.x, item.y, item.fromZ);
    // Viền đỏ nhấp nháy cho đồ nguy hiểm (túi đinh quá nhiều gai nhỏ nên bỏ qua)
    if (type !== 'nails') addOutline(mesh, OUTLINE.DANGER_COLOR);
    this.group.add(mesh);
    item.aim = aim;
    if (AIMED_TYPES.includes(type)) ctx.onFire?.(type, ctx.thiefX, ctx.thiefZ);
    this.items.push(item);
  }

  /** Bay vòng cầu từ tay cướp xuống điểm rơi; trả về true khi đã chạm đất */
  private updateLob(item: ActiveProjectile, dt: number): boolean {
    item.timer += dt;
    const t = Math.min(1, item.timer / LOB_SEC);
    item.x = THREE.MathUtils.lerp(item.fromX, item.toX, t);
    const z = THREE.MathUtils.lerp(item.fromZ, item.worldZ, t);
    const ly = item.landY ?? 0;
    item.y = THREE.MathUtils.lerp(1.3, ly, t) + Math.sin(t * Math.PI) * 1.6;
    item.mesh.position.set(item.x, Math.max(ly, item.y), z);
    if (item.effectMesh) item.effectMesh.rotation.x += dt * 9;
    if (t >= 1) {
      item.y = ly;
      item.mesh.position.set(item.x, ly, item.worldZ);
      if (item.effectMesh) item.effectMesh.rotation.set(0, 0, 0);
      return true;
    }
    return false;
  }

  private crashOrAbsorb(item: ActiveProjectile, ctx: ProjectileContext): boolean {
    item.hitChecked = true;
    if (ctx.options.invincible) return false;
    if (ctx.options.tryAbsorbCrash?.(item.type)) {
      item.state = 'done';
      return false;
    }
    this.events.emit('player:crash', { source: item.type, z: ctx.player.z });
    return true;
  }

  private emitDodge(item: ActiveProjectile): void {
    if (item.hitChecked || item.dodgedEmitted) return;
    item.dodgedEmitted = true;
    this.events.emit('score:dodgeProjectile', { projectileType: item.type });
  }

  private updateBomb(item: ActiveProjectile, dt: number, ctx: ProjectileContext): boolean {
    const blast = item.blast;
    const { player } = ctx;
    if (item.state === 'lob') {
      if (this.updateLob(item, dt)) {
        item.state = 'armed';
        if (item.warnMesh) item.warnMesh.visible = true;
        if (item.effectMesh) item.effectMesh.position.y = 0.26;
      }
      return false;
    }
    if (item.state === 'armed') {
      if (item.warnMesh) {
        const pulse = 0.85 + Math.sin(this.animTime * 22) * 0.2;
        item.warnMesh.scale.set(pulse, pulse, 1);
        item.warnMesh.position.y = 0.04;
      }
      // Nổ khi người chơi chạy tới điểm rơi
      if (player.z - item.worldZ <= 1.0) {
        item.state = 'active';
        item.timer = PHASE_2.BOMB_ACTIVE_SEC;
        if (item.warnMesh) item.warnMesh.visible = false;
        if (item.effectMesh) item.effectMesh.visible = false;
        if (blast) {
          blast.visible = true;
          blast.position.y = 0.9;
        }
        ctx.onExplode?.(item.x, item.worldZ);
        // Chỉ trúng khi cùng làn, cùng đoạn VÀ cùng độ cao (bom nổ dưới đường thì người trên nóc xe tải không sao)
        const hit =
          player.lane === item.lanes[0] &&
          Math.abs(player.z - item.worldZ) <= PHASE_2.BOMB_HIT_HALF_LENGTH &&
          Math.abs(player.y - (item.landY ?? 0)) < 1.3;
        if (hit) return this.crashOrAbsorb(item, ctx);
      }
      return false;
    }
    if (item.state === 'active') {
      item.timer -= dt;
      if (blast) blast.scale.setScalar(1 + (PHASE_2.BOMB_ACTIVE_SEC - item.timer) * 3);
      if (item.timer <= 0) {
        item.state = 'done';
        this.emitDodge(item);
      }
    }
    return false;
  }

  private updateRocket(item: ActiveProjectile, dt: number, ctx: ProjectileContext): boolean {
    const { player } = ctx;
    const gun = item.type === 'gun';
    // Bay về phía người chơi với tốc độ tương đối cố định (súng nhanh hơn nhiều)
    item.worldZ += ((gun ? PHASE_2.GUN_REL_SPEED : PHASE_2.ROCKET_REL_SPEED) - ctx.speed) * dt;
    const dist = player.z - item.worldZ;
    // Nửa đầu quãng bay: lượn từ làn xe cướp sang làn mục tiêu
    const steer = THREE.MathUtils.smoothstep(1 - dist / item.startDist, 0, 0.45);
    item.x = THREE.MathUtils.lerp(item.fromX, item.toX, steer);
    item.mesh.position.set(item.x, item.y + Math.sin(this.animTime * 18) * 0.03, item.worldZ);
    if (item.effectMesh) {
      item.effectMesh.rotation.z += dt * 7;
    }

    if (item.aim) this.placeAim(item.aim, item.toX, player.z - 1, item.worldZ);
    // Súng: hộp va chạm phủ cả loạt 3 viên (viên đầu ở worldZ, các viên sau lùi về -Z)
    const halfL = gun ? PHASE_2.GUN_SPACING + 0.6 : PHASE_2.ROCKET_HALF_LENGTH;
    const cz = gun ? item.worldZ - PHASE_2.GUN_SPACING : item.worldZ;
    this.hitbox.min.set(item.x - PHASE_2.ROCKET_HALF_WIDTH, item.y - PHASE_2.ROCKET_HALF_HEIGHT, cz - halfL);
    this.hitbox.max.set(item.x + PHASE_2.ROCKET_HALF_WIDTH, item.y + PHASE_2.ROCKET_HALF_HEIGHT, cz + halfL);
    if (!item.hitChecked && player.hitbox.intersectsBox(this.hitbox)) {
      ctx.onExplode?.(item.x, item.worldZ);
      const crashed = this.crashOrAbsorb(item, ctx);
      item.state = 'done';
      return crashed;
    }
    if (dist < -3) {
      this.emitDodge(item);
      if (dist < -14) item.state = 'done';
    }
    return false;
  }

  private updateNails(item: ActiveProjectile, dt: number, ctx: ProjectileContext): boolean {
    const { player } = ctx;
    if (item.state === 'lob') {
      if (this.updateLob(item, dt)) item.state = 'active';
      return false;
    }
    const minLane = item.lanes[0];
    const maxLane = item.lanes[item.lanes.length - 1];
    const spanWidth = item.lanes.length === 1 ? 1.6 : (maxLane - minLane) * ROAD.LANE_WIDTH + 1.6;
    this.hitbox.min.set(item.toX - spanWidth / 2, 0, item.worldZ - PHASE_2.NAILS_LENGTH * 0.45);
    this.hitbox.max.set(item.toX + spanWidth / 2, PHASE_2.NAILS_HEIGHT, item.worldZ + PHASE_2.NAILS_LENGTH * 0.45);

    if (!item.hitChecked && player.hitbox.intersectsBox(this.hitbox)) return this.crashOrAbsorb(item, ctx);
    if (player.z < item.worldZ - 2.2) {
      this.emitDodge(item);
      if (player.z < item.worldZ - 14) item.state = 'done';
    }
    return false;
  }

  private updateCrate(item: ActiveProjectile, dt: number, ctx: ProjectileContext): boolean {
    const { player } = ctx;
    if (item.state === 'lob') {
      if (this.updateLob(item, dt)) item.state = 'active';
      return false;
    }
    // Két bia lăn chậm ngược về phía người chơi
    item.worldZ += PHASE_2.CRATE_REL_ROLL * dt;
    item.mesh.position.z = item.worldZ;
    if (item.effectMesh) item.effectMesh.rotation.x += dt * 4;

    const x = item.toX;
    this.hitbox.min.set(x - 0.56, 0, item.worldZ - PHASE_2.CRATE_LENGTH * 0.45);
    this.hitbox.max.set(x + 0.56, PHASE_2.CRATE_HEIGHT * 0.9, item.worldZ + PHASE_2.CRATE_LENGTH * 0.45);
    if (!item.hitChecked && player.hitbox.intersectsBox(this.hitbox)) return this.crashOrAbsorb(item, ctx);
    if (player.z < item.worldZ - 2.2) {
      this.emitDodge(item);
      if (player.z < item.worldZ - 12) item.state = 'done';
    }
    return false;
  }

  dispose(): void {
    this.clearAll();
    for (const geo of this.geos) geo.dispose();
    for (const mat of this.mats) mat.dispose();
    this.geos.length = 0;
    this.mats.length = 0;
    this.group.removeFromParent();
  }
}
