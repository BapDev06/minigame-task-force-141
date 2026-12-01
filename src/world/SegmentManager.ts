import * as THREE from 'three';
import { COLORS, MONEY, OBSTACLES, PHASE_1, ROAD, SEGMENT, type Biome } from '../config';
import type { Rng } from '../core/Rng';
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
  | { kind: 'segment'; data: SegmentData }
  | { kind: 'transitionGate'; toBiome: Biome };

export type SegmentPicker = (ctx: SegmentPickContext) => SegmentPickResult;

interface ActiveSegment {
  id: string;
  biome: Biome;
  startZ: number;
  endZ: number;
  obstacles: Obstacle[];
  pickups: Pickup[];
  isGate: boolean;
}

// Tự động nạp toàn bộ file JSON trong src/data/segments/ — thêm segment mới không cần sửa code
const segmentModules = import.meta.glob<SegmentData>('../data/segments/*.json', {
  eager: true,
  import: 'default',
});

/**
 * Quản lý map ghép từ segment JSON thiết kế sẵn + cổng chào chuyển khu vực.
 * - Object pooling cho cả Obstacle và Pickup (tiền rơi).
 * - Nhận `pickNext(context)` từ bên ngoài (PhaseSystem / EndlessMode).
 */
export class SegmentManager {
  readonly group = new THREE.Group();

  private readonly obstacleAssets = new ObstacleAssets();
  private readonly pickupAssets = new PickupAssets();
  private readonly catalog: SegmentData[] = [];
  private readonly activeSegments: ActiveSegment[] = [];

  private readonly obstaclePool: Obstacle[] = [];
  private readonly allObstacles: Obstacle[] = [];

  private readonly pickupPool: Pickup[] = [];
  private readonly allPickups: Pickup[] = [];
  /** Tiền rơi ngoài segment (VD: đợt tiền dày khi cướp nghỉ mệt rồ ga chạy tiếp) */
  private readonly loosePickups: Pickup[] = [];

  // Cổng chào chuyển khu vực (tái sử dụng 1 group duy nhất)
  private readonly gateGroup = new THREE.Group();
  private readonly gateDisposables: {
    geos: THREE.BufferGeometry[];
    mats: THREE.Material[];
  } = { geos: [], mats: [] };

  private readonly scene: THREE.Scene;
  private readonly rng: Rng;
  private readonly debug: boolean;

  private picker: SegmentPicker;
  private nextSpawnZ = -24;
  private spawnedCount = 0;
  private currentBiome: Biome = 'city';
  private readonly recentIds: string[] = [];
  private animTime = 0;

  constructor(scene: THREE.Scene, rng: Rng, debug: boolean, picker?: SegmentPicker) {
    this.scene = scene;
    this.rng = rng;
    this.debug = debug;
    this.group.name = 'Segments';
    this.scene.add(this.group);

    this.buildTransitionGate();
    this.loadAndValidateCatalog();
    this.picker = picker ?? this.defaultPicker;
    this.ensureAheadSegments(0);
  }

  get activeObstacles(): readonly Obstacle[] {
    const result: Obstacle[] = [];
    for (const seg of this.activeSegments) {
      for (const obs of seg.obstacles) {
        if (obs.active) result.push(obs);
      }
    }
    return result;
  }

  get activePickups(): readonly Pickup[] {
    const result: Pickup[] = [];
    for (const seg of this.activeSegments) {
      for (const p of seg.pickups) {
        if (p.active) result.push(p);
      }
    }
    for (const p of this.loosePickups) {
      if (p.active) result.push(p);
    }
    return result;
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

  /**
   * Kiểm tra vị trí tiền so với danh sách vật cản trong segment:
   * - Nếu trùng vật cản đổi làn → trả về null (không spawn trùng vật cản).
   * - Nếu trùng vật cản nhảy → nâng lên độ cao JUMP_Y (nhảy lên ăn).
   * - Nếu trùng vật cản chui → hạ xuống SLIDE_Y (chui qua ăn).
   * - Đường thoáng → GROUND_Y.
   */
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
        if (spec.avoid === 'lane') {
          return null;
        }
        if (spec.avoid === 'jump') {
          return MONEY.JUMP_Y;
        }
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

      // Rải 1 vệt tiền dẫn đường qua cổng chào ở làn giữa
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
        isGate: true,
      });
      this.nextSpawnZ = endZ;
      this.currentBiome = pick.toBiome;
      return;
    }

    const data = pick.data;
    const startZ = this.nextSpawnZ;
    const endZ = startZ - data.length;
    const obstacles: Obstacle[] = [];
    const pickups: Pickup[] = [];

    for (const placement of data.obstacles) {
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

    this.activeSegments.push({
      id: data.id,
      biome: data.biome,
      startZ,
      endZ,
      obstacles,
      pickups,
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

  /**
   * Rải một đợt tiền dày khi cướp nghỉ mệt rồi giật mình rồ ga chạy tiếp.
   */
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

  update(dt: number, playerZ: number): void {
    this.animTime += dt;

    // 1. Dọn segment cũ đã đi qua sau lưng người chơi
    while (this.activeSegments.length > 0) {
      const oldest = this.activeSegments[0];
      if (oldest.endZ > playerZ + SEGMENT.DESPAWN_BEHIND_PLAYER) {
        for (const obs of oldest.obstacles) this.releaseObstacle(obs);
        for (const p of oldest.pickups) this.releasePickup(p);
        if (oldest.isGate) {
          this.gateGroup.visible = false;
        }
        this.activeSegments.shift();
      } else {
        break;
      }
    }

    // 2. Dọn các tờ tiền rời đã đi qua sau lưng người chơi
    for (let i = this.loosePickups.length - 1; i >= 0; i--) {
      const p = this.loosePickups[i];
      if (!p.active || p.worldZ > playerZ + SEGMENT.DESPAWN_BEHIND_PLAYER) {
        this.releasePickup(p);
        this.loosePickups.splice(i, 1);
      }
    }

    // 3. Spawn thêm segment phía trước
    this.ensureAheadSegments(playerZ);

    // 4. Animation xoay + lắc lư cho toàn bộ tiền đang active
    for (const seg of this.activeSegments) {
      for (const p of seg.pickups) {
        if (p.active) p.animate(this.animTime);
      }
    }
    for (const p of this.loosePickups) {
      if (p.active) p.animate(this.animTime);
    }
  }

  reset(): void {
    for (const seg of this.activeSegments) {
      for (const obs of seg.obstacles) this.releaseObstacle(obs);
      for (const p of seg.pickups) this.releasePickup(p);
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
    this.activeSegments.length = 0;

    for (const geo of this.gateDisposables.geos) geo.dispose();
    for (const mat of this.gateDisposables.mats) mat.dispose();
    this.scene.remove(this.group);
    this.obstacleAssets.dispose();
    this.pickupAssets.dispose();
  }
}
