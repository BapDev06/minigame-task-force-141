import * as THREE from 'three';
import {
  BUFF,
  COLORS,
  MONEY,
  OBSTACLES,
  PHASE_1,
  ROAD,
  SEGMENT,
  type Biome,
  type BuffType,
} from '../config';
import type { Rng } from '../core/Rng';
import { BuffPickup, BuffPickupAssets } from '../entities/BuffPickup';
import { Obstacle, ObstacleAssets } from '../entities/Obstacle';
import { Pickup, PickupAssets, type MoneyKind } from '../entities/Pickup';
import { LaneSystem, type LaneIndex } from './LaneSystem';
import {
  resolveObstacleLanes,
  validateSegmentData,
  type ObstaclePlacement,
  type SegmentData,
} from './SegmentSchema';

export interface SegmentPickContext {
  spawnedCount: number;
  currentBiome: Biome;
  recentIds: readonly string[];
  allSegments: readonly SegmentData[];
  rng: Rng;
  /** Tọa độ Z đầu segment sắp spawn (để PhaseSystem tính ETA chính xác) */
  nextSpawnZ: number;
}

export type SegmentPickResult =
  | { kind: 'segment'; data: SegmentData; vehicleKeepRatio?: number }
  | { kind: 'transitionGate'; toBiome: Biome }
  | { kind: 'emptyDyke' };

export type SegmentPicker = (ctx: SegmentPickContext) => SegmentPickResult;

export interface BuffSlotResolver {
  /** Nhận thời điểm dự kiến người chơi chạm buffSlot (giây), trả về loại buff hoặc null */
  pickBuffForSlot: (slotEtaSec: number) => BuffType | null;
  getTiming: () => { elapsed: number; playerZ: number; speed: number };
}

export interface WorldBuffEffects {
  csgtActive: boolean;
  vacuumActive: boolean;
  playerX: number;
  playerY: number;
  playerZ: number;
}

interface ActiveSegment {
  id: string;
  biome: Biome;
  startZ: number;
  endZ: number;
  obstacles: Obstacle[];
  pickups: Pickup[];
  buffPickups: BuffPickup[];
  isGate: boolean;
}

const segmentModules = import.meta.glob<SegmentData>('../data/segments/*.json', {
  eager: true,
  import: 'default',
});

/**
 * Quản lý map ghép từ segment JSON thiết kế sẵn + cổng chào chuyển khu vực.
 * - Object pooling cho Obstacle, Pickup (tiền) và BuffPickup (3 buff).
 * - Xử lý đẩy vật cản dạt lề khi CSGT Dọn đường và hút tiền trong bán kính 15m khi Máy hút bụi chạy.
 */
export class SegmentManager {
  readonly group = new THREE.Group();

  private readonly obstacleAssets = new ObstacleAssets();
  private readonly pickupAssets = new PickupAssets();
  private readonly buffAssets = new BuffPickupAssets();
  private readonly catalog: SegmentData[] = [];
  private readonly activeSegments: ActiveSegment[] = [];

  private readonly obstaclePool: Obstacle[] = [];
  private readonly allObstacles: Obstacle[] = [];

  private readonly pickupPool: Pickup[] = [];
  private readonly allPickups: Pickup[] = [];
  private readonly loosePickups: Pickup[] = [];

  private readonly buffPool: BuffPickup[] = [];
  private readonly allBuffPickups: BuffPickup[] = [];

  // Mảng đệm tái sử dụng để tránh cấp phát mảng mới mỗi frame (giảm GC)
  private readonly activeObstaclesBuf: Obstacle[] = [];
  private readonly activePickupsBuf: Pickup[] = [];
  private readonly activeBuffsBuf: BuffPickup[] = [];

  private readonly gateGroup = new THREE.Group();
  private readonly gateDisposables: {
    geos: THREE.BufferGeometry[];
    mats: THREE.Material[];
  } = { geos: [], mats: [] };

  private readonly scene: THREE.Scene;
  private readonly rng: Rng;
  private readonly debug: boolean;

  private picker: SegmentPicker;
  private readonly buffResolver?: BuffSlotResolver;
  private nextSpawnZ = -24;
  private spawnedCount = 0;
  private currentBiome: Biome = 'city';
  private readonly recentIds: string[] = [];
  private animTime = 0;

  constructor(
    scene: THREE.Scene,
    rng: Rng,
    debug: boolean,
    picker?: SegmentPicker,
    buffResolver?: BuffSlotResolver,
  ) {
    this.scene = scene;
    this.rng = rng;
    this.debug = debug;
    this.buffResolver = buffResolver;
    this.group.name = 'Segments';
    this.scene.add(this.group);

    this.buildTransitionGate();
    this.loadAndValidateCatalog();
    this.picker = picker ?? this.defaultPicker;
    this.ensureAheadSegments(0);
  }

  get activeObstacles(): readonly Obstacle[] {
    this.activeObstaclesBuf.length = 0;
    for (const seg of this.activeSegments) {
      for (const obs of seg.obstacles) {
        if (obs.active) this.activeObstaclesBuf.push(obs);
      }
    }
    return this.activeObstaclesBuf;
  }

  get activePickups(): readonly Pickup[] {
    this.activePickupsBuf.length = 0;
    for (const seg of this.activeSegments) {
      for (const p of seg.pickups) {
        if (p.active) this.activePickupsBuf.push(p);
      }
    }
    for (const p of this.loosePickups) {
      if (p.active) this.activePickupsBuf.push(p);
    }
    return this.activePickupsBuf;
  }

  get activeBuffPickups(): readonly BuffPickup[] {
    this.activeBuffsBuf.length = 0;
    for (const seg of this.activeSegments) {
      for (const b of seg.buffPickups) {
        if (b.active) this.activeBuffsBuf.push(b);
      }
    }
    return this.activeBuffsBuf;
  }

  get activeBiome(): Biome {
    return this.currentBiome;
  }

  get loadedSegmentCount(): number {
    return this.catalog.length;
  }

  setPicker(picker: SegmentPicker): void {
    this.picker = picker;
  }

  private buildTransitionGate(): void {
    const halfSpan = ROAD.WIDTH / 2 + 0.55;
    const pillarGeo = new THREE.BoxGeometry(0.45, 5.2, 0.45);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: COLORS.GATE_PILLAR,
      emissive: COLORS.GATE_PILLAR,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });

    const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
    leftPillar.position.set(-halfSpan, 2.6, 0);
    const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
    rightPillar.position.set(halfSpan, 2.6, 0);

    const beamGeo = new THREE.BoxGeometry(ROAD.WIDTH + 1.6, 0.85, 0.5);
    const beamMat = new THREE.MeshStandardMaterial({
      color: COLORS.GATE_BANNER,
      emissive: COLORS.GATE_BANNER,
      emissiveIntensity: 0.8,
      roughness: 0.3,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 4.9, 0);

    this.gateGroup.add(leftPillar, rightPillar, beam);
    this.gateGroup.visible = false;
    this.group.add(this.gateGroup);

    this.gateDisposables.geos.push(pillarGeo, beamGeo);
    this.gateDisposables.mats.push(pillarMat, beamMat);
  }

  private loadAndValidateCatalog(): void {
    for (const [path, data] of Object.entries(segmentModules)) {
      const errors = validateSegmentData(data);
      if (errors.length > 0) {
        throw new Error(`Segment lỗi (${path}):\n- ${errors.join('\n- ')}`);
      }
      this.catalog.push(data);
    }

    if (this.catalog.length === 0) {
      throw new Error('Không tìm thấy segment JSON nào trong src/data/segments/');
    }

    this.catalog.sort((a, b) => a.id.localeCompare(b.id));
  }

  private readonly defaultPicker: SegmentPicker = (ctx) => {
    const targetBiome: Biome = Math.floor(ctx.spawnedCount / 4) % 2 === 0 ? 'city' : 'residential';
    const byBiome = ctx.allSegments.filter((s) => s.biome === targetBiome);
    const pool = byBiome.length > 0 ? byBiome : ctx.allSegments;

    const notRecent = pool.filter((s) => !ctx.recentIds.includes(s.id));
    if (notRecent.length > 0) {
      return { kind: 'segment', data: ctx.rng.pick(notRecent) };
    }

    const lastId = ctx.recentIds[ctx.recentIds.length - 1];
    const notLast = pool.filter((s) => s.id !== lastId);
    return { kind: 'segment', data: ctx.rng.pick(notLast.length > 0 ? notLast : pool) };
  };

  private acquireObstacle(): Obstacle {
    const reused = this.obstaclePool.pop();
    if (reused) return reused;

    const created = new Obstacle(this.obstacleAssets, this.debug);
    this.allObstacles.push(created);
    this.group.add(created.group);
    if (created.debugHelper) {
      this.scene.add(created.debugHelper);
    }
    return created;
  }

  private releaseObstacle(obs: Obstacle): void {
    obs.deactivate();
    this.obstaclePool.push(obs);
  }

  private acquirePickup(): Pickup {
    const reused = this.pickupPool.pop();
    if (reused) return reused;

    const created = new Pickup(this.pickupAssets);
    this.allPickups.push(created);
    this.group.add(created.mesh);
    return created;
  }

  private releasePickup(pickup: Pickup): void {
    pickup.deactivate();
    this.pickupPool.push(pickup);
  }

  private acquireBuffPickup(): BuffPickup {
    const reused = this.buffPool.pop();
    if (reused) return reused;

    const created = new BuffPickup(this.buffAssets);
    this.allBuffPickups.push(created);
    this.group.add(created.group);
    return created;
  }

  private releaseBuffPickup(buff: BuffPickup): void {
    buff.deactivate();
    this.buffPool.push(buff);
  }

  private resolveSafeMoneyY(
    lane: LaneIndex,
    localZ: number,
    obstacles: readonly ObstaclePlacement[],
  ): number | null {
    for (const obs of obstacles) {
      const spec = OBSTACLES[obs.type];
      const lanes = resolveObstacleLanes(obs);
      if (!lanes.includes(lane)) continue;

      const halfLen = spec.length / 2 + 0.8;
      if (Math.abs(localZ - obs.z) <= halfLen) {
        if (spec.avoid === 'lane') return null;
        if (spec.avoid === 'jump') return MONEY.JUMP_Y;
        return MONEY.SLIDE_Y;
      }
    }
    return MONEY.GROUND_Y;
  }

  private spawnNextSegment(): void {
    const pick = this.picker({
      spawnedCount: this.spawnedCount,
      currentBiome: this.currentBiome,
      recentIds: this.recentIds,
      allSegments: this.catalog,
      rng: this.rng,
      nextSpawnZ: this.nextSpawnZ,
    });

    if (pick.kind === 'transitionGate') {
      const len = PHASE_1.TRANSITION_GATE_LENGTH;
      const startZ = this.nextSpawnZ;
      const endZ = startZ - len;

      this.gateGroup.position.set(0, 0, startZ - len / 2);
      this.gateGroup.visible = true;

      const pickups: Pickup[] = [];
      for (let i = 0; i < 6; i++) {
        const p = this.acquirePickup();
        p.activate(
          this.pickupAssets,
          'trail',
          LaneSystem.laneToX(1),
          MONEY.GROUND_Y,
          startZ - 10 - i * MONEY.TRAIL_SPACING,
        );
        pickups.push(p);
      }

      this.activeSegments.push({
        id: 'transition-gate',
        biome: pick.toBiome,
        startZ,
        endZ,
        obstacles: [],
        pickups,
        buffPickups: [],
        isGate: true,
      });
      this.nextSpawnZ = endZ;
      this.currentBiome = pick.toBiome;
      return;
    }

    if (pick.kind === 'emptyDyke') {
      // Phase 3: đoạn đường đê trống hoàn toàn vật cản
      const startZ = this.nextSpawnZ;
      const endZ = startZ - SEGMENT.LENGTH;
      this.activeSegments.push({
        id: 'empty-dyke',
        biome: 'residential',
        startZ,
        endZ,
        obstacles: [],
        pickups: [],
        buffPickups: [],
        isGate: false,
      });
      this.nextSpawnZ = endZ;
      return;
    }

    const data = pick.data;
    const vehicleKeepRatio = pick.vehicleKeepRatio ?? 1;
    const startZ = this.nextSpawnZ;
    const endZ = startZ - data.length;
    const obstacles: Obstacle[] = [];
    const pickups: Pickup[] = [];
    const buffPickups: BuffPickup[] = [];

    let vehicleSeen = 0;
    for (const placement of data.obstacles) {
      const spec = OBSTACLES[placement.type];
      // Phase 2 giảm 50% xe cộ (nhóm 'lane') để nhường chỗ cho đồ cướp ném
      if (vehicleKeepRatio < 1 && spec.avoid === 'lane') {
        vehicleSeen += 1;
        if (vehicleSeen % 2 === 0) continue;
      }

      const obs = this.acquireObstacle();
      const lanes = resolveObstacleLanes(placement);
      const worldZ = startZ - placement.z;
      obs.activate(this.obstacleAssets, placement.type, lanes, worldZ);
      obstacles.push(obs);
    }

    for (const m of data.money) {
      const count = m.kind === 'trail' ? Math.max(1, m.count ?? 5) : 1;
      const worldX = LaneSystem.laneToX(m.lane);

      for (let i = 0; i < count; i++) {
        const localZ = m.z + i * MONEY.TRAIL_SPACING;
        if (localZ > data.length - 4) break;
        const safeY = this.resolveSafeMoneyY(m.lane, localZ, data.obstacles);
        if (safeY === null) continue;

        const p = this.acquirePickup();
        p.activate(this.pickupAssets, m.kind, worldX, safeY, startZ - localZ);
        pickups.push(p);
      }
    }

    // Spawn buff vào `buffSlots` theo bộ đếm pity của BuffSystem
    if (this.buffResolver && data.buffSlots.length > 0) {
      const timing = this.buffResolver.getTiming();
      const refSpeed = Math.max(14, timing.speed);

      for (const slot of data.buffSlots) {
        const worldZ = startZ - slot.z;
        const distAhead = Math.max(0, timing.playerZ - worldZ);
        const slotEtaSec = timing.elapsed + distAhead / refSpeed;
        const chosenBuff = this.buffResolver.pickBuffForSlot(slotEtaSec);
        if (!chosenBuff) continue;

        const b = this.acquireBuffPickup();
        b.activate(this.buffAssets, chosenBuff, LaneSystem.laneToX(slot.lane), worldZ);
        buffPickups.push(b);
      }
    }

    this.activeSegments.push({
      id: data.id,
      biome: data.biome,
      startZ,
      endZ,
      obstacles,
      pickups,
      buffPickups,
      isGate: false,
    });
    this.nextSpawnZ = endZ;
    this.spawnedCount += 1;
    this.currentBiome = data.biome;

    this.recentIds.push(data.id);
    if (this.recentIds.length > SEGMENT.NO_REPEAT_HISTORY) {
      this.recentIds.shift();
    }
  }

  spawnMoneyBurst(lane: LaneIndex, startWorldZ: number): void {
    const worldX = LaneSystem.laneToX(lane);
    for (let i = 0; i < 8; i++) {
      const worldZ = startWorldZ - i * 2.2;
      const kind: MoneyKind = i === 7 ? 'bundle' : 'trail';
      const p = this.acquirePickup();
      p.activate(this.pickupAssets, kind, worldX, MONEY.GROUND_Y, worldZ);
      this.loosePickups.push(p);
    }
  }

  private ensureAheadSegments(playerZ: number): void {
    const requiredFrontZ = playerZ - SEGMENT.ACTIVE_AHEAD_COUNT * SEGMENT.LENGTH;
    while (this.nextSpawnZ > requiredFrontZ) {
      this.spawnNextSegment();
    }
  }

  update(dt: number, effects: WorldBuffEffects): void {
    this.animTime += dt;
    const { playerX, playerY, playerZ, csgtActive, vacuumActive } = effects;

    // 1. Dọn segment cũ đã đi qua sau lưng người chơi
    while (this.activeSegments.length > 0) {
      const oldest = this.activeSegments[0];
      if (oldest.endZ > playerZ + SEGMENT.DESPAWN_BEHIND_PLAYER) {
        for (const obs of oldest.obstacles) this.releaseObstacle(obs);
        for (const p of oldest.pickups) this.releasePickup(p);
        for (const b of oldest.buffPickups) this.releaseBuffPickup(b);
        if (oldest.isGate) {
          this.gateGroup.visible = false;
        }
        this.activeSegments.shift();
      } else {
        break;
      }
    }

    // 2. Dọn tiền rời đã đi qua sau lưng
    for (let i = this.loosePickups.length - 1; i >= 0; i--) {
      const p = this.loosePickups[i];
      if (!p.active || p.worldZ > playerZ + SEGMENT.DESPAWN_BEHIND_PLAYER) {
        this.releasePickup(p);
        this.loosePickups.splice(i, 1);
      }
    }

    // 3. Spawn thêm segment phía trước
    this.ensureAheadSegments(playerZ);

    // 4. Hiệu ứng CSGT đẩy vật cản dạt sang lề + cập nhật tween trượt lề
    for (const seg of this.activeSegments) {
      for (const obs of seg.obstacles) {
        if (!obs.active) continue;
        if (csgtActive && !obs.pushedAside) {
          const distAhead = playerZ - obs.worldZ;
          if (distAhead > -4 && distAhead <= BUFF.CSGT_PUSH_RANGE) {
            obs.triggerPushAside();
          }
        }
        if (obs.pushedAside) {
          obs.updatePush(dt);
        }
      }
    }

    // 5. Hiệu ứng Máy hút bụi hút toàn bộ tiền cả 3 làn trong bán kính 15m + xoay tiền
    const vacuumRadiusSq = BUFF.VACUUM_RADIUS * BUFF.VACUUM_RADIUS;
    const handlePickup = (p: Pickup): void => {
      if (!p.active) return;
      if (vacuumActive) {
        const dx = p.worldX - playerX;
        const dz = p.worldZ - playerZ;
        if (dx * dx + dz * dz <= vacuumRadiusSq) {
          p.pullTowards(playerX, playerY + 0.85, playerZ, dt, BUFF.VACUUM_PULL_SPEED);
        }
      }
      p.animate(this.animTime);
    };

    for (const seg of this.activeSegments) {
      for (const p of seg.pickups) handlePickup(p);
      for (const b of seg.buffPickups) {
        if (b.active) b.animate(this.animTime);
      }
    }
    for (const p of this.loosePickups) handlePickup(p);
  }

  /** Dọn toàn bộ vật cản/tiền/buff hiện có và spawn lại phía trước `playerZ` (khi chuyển Phase) */
  clearAndRefillAhead(playerZ: number): void {
    for (const seg of this.activeSegments) {
      for (const obs of seg.obstacles) this.releaseObstacle(obs);
      for (const p of seg.pickups) this.releasePickup(p);
      for (const b of seg.buffPickups) this.releaseBuffPickup(b);
    }
    for (const p of this.loosePickups) {
      this.releasePickup(p);
    }
    this.loosePickups.length = 0;
    this.activeSegments.length = 0;
    this.gateGroup.visible = false;
    this.nextSpawnZ = playerZ - 26;
    this.ensureAheadSegments(playerZ);
  }

  reset(): void {
    for (const seg of this.activeSegments) {
      for (const obs of seg.obstacles) this.releaseObstacle(obs);
      for (const p of seg.pickups) this.releasePickup(p);
      for (const b of seg.buffPickups) this.releaseBuffPickup(b);
    }
    for (const p of this.loosePickups) {
      this.releasePickup(p);
    }
    this.loosePickups.length = 0;
    this.activeSegments.length = 0;
    this.recentIds.length = 0;
    this.gateGroup.visible = false;
    this.spawnedCount = 0;
    this.currentBiome = 'city';
    this.nextSpawnZ = -24;
    this.animTime = 0;
    this.ensureAheadSegments(0);
  }

  dispose(): void {
    for (const obs of this.allObstacles) {
      if (obs.debugHelper) this.scene.remove(obs.debugHelper);
      obs.dispose();
    }
    this.allObstacles.length = 0;
    this.obstaclePool.length = 0;
    this.allPickups.length = 0;
    this.pickupPool.length = 0;
    this.loosePickups.length = 0;
    this.allBuffPickups.length = 0;
    this.buffPool.length = 0;
    this.activeSegments.length = 0;

    for (const geo of this.gateDisposables.geos) geo.dispose();
    for (const mat of this.gateDisposables.mats) mat.dispose();
    this.scene.remove(this.group);
    this.obstacleAssets.dispose();
    this.pickupAssets.dispose();
    this.buffAssets.dispose();
  }
}
