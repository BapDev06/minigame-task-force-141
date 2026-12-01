import * as THREE from 'three';
import { SEGMENT, type Biome } from '../config';
import type { Rng } from '../core/Rng';
import { Obstacle, ObstacleAssets } from '../entities/Obstacle';
import {
  resolveObstacleLanes,
  validateSegmentData,
  type SegmentData,
} from './SegmentSchema';

export interface SegmentPickContext {
  spawnedCount: number;
  currentBiome: Biome;
  recentIds: readonly string[];
  allSegments: readonly SegmentData[];
  rng: Rng;
}

export type SegmentPicker = (ctx: SegmentPickContext) => SegmentData;

interface ActiveSegment {
  data: SegmentData;
  /** Tọa độ Z đầu segment (gần người chơi hơn, ít âm hơn) */
  startZ: number;
  /** Tọa độ Z cuối segment (startZ - length) */
  endZ: number;
  obstacles: Obstacle[];
}

// Tự động nạp toàn bộ file JSON trong src/data/segments/ — thêm segment mới không cần sửa code
const segmentModules = import.meta.glob<SegmentData>('../data/segments/*.json', {
  eager: true,
  import: 'default',
});

/**
 * Quản lý map ghép từ segment JSON thiết kế sẵn.
 * - Luôn duy trì 3 segment hoạt động phía trước người chơi.
 * - Nhận hàm pickNext(context) từ bên ngoài để CasualMode / EndlessMode quyết định playlist.
 * - Dùng object pooling cho Obstacle để không tạo/hủy mesh trong lúc chạy.
 */
export class SegmentManager {
  readonly group = new THREE.Group();

  private readonly assets = new ObstacleAssets();
  private readonly catalog: SegmentData[] = [];
  private readonly activeSegments: ActiveSegment[] = [];
  private readonly obstaclePool: Obstacle[] = [];
  private readonly allObstacles: Obstacle[] = [];

  private readonly scene: THREE.Scene;
  private readonly rng: Rng;
  private readonly debug: boolean;

  private picker: SegmentPicker;
  private nextSpawnZ = -24;
  private spawnedCount = 0;
  private currentBiome: Biome = 'city';
  private readonly recentIds: string[] = [];

  constructor(scene: THREE.Scene, rng: Rng, debug: boolean, picker?: SegmentPicker) {
    this.scene = scene;
    this.rng = rng;
    this.debug = debug;
    this.group.name = 'Segments';
    this.scene.add(this.group);

    this.loadAndValidateCatalog();
    this.picker = picker ?? this.defaultPicker;
    this.ensureAheadSegments(0);
  }

  /** Toàn bộ vật cản đang hoạt động (dùng cho CollisionSystem) */
  get activeObstacles(): readonly Obstacle[] {
    const result: Obstacle[] = [];
    for (const seg of this.activeSegments) {
      for (const obs of seg.obstacles) {
        if (obs.active) {
          result.push(obs);
        }
      }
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

    // Sắp xếp cố định theo id để RNG có seed luôn tái lập cùng thứ tự
    this.catalog.sort((a, b) => a.id.localeCompare(b.id));
  }

  /**
   * Playlist mặc định của Phase 3: đổi biome mỗi 4 segment, tránh lặp lại 3 segment gần nhất.
   */
  private readonly defaultPicker: SegmentPicker = (ctx) => {
    const targetBiome: Biome = Math.floor(ctx.spawnedCount / 4) % 2 === 0 ? 'city' : 'residential';
    const byBiome = ctx.allSegments.filter((s) => s.biome === targetBiome);
    const pool = byBiome.length > 0 ? byBiome : ctx.allSegments;

    // Tránh lặp lại trong 3 segment gần nhất nếu pool đủ rộng
    const notRecent = pool.filter((s) => !ctx.recentIds.includes(s.id));
    if (notRecent.length > 0) {
      return ctx.rng.pick(notRecent);
    }

    // Nếu pool nhỏ (VD: 2 segment/biome ở Phase 3), tránh lặp ngay segment liền trước
    const lastId = ctx.recentIds[ctx.recentIds.length - 1];
    const notLast = pool.filter((s) => s.id !== lastId);
    return ctx.rng.pick(notLast.length > 0 ? notLast : pool);
  };

  private acquireObstacle(): Obstacle {
    const reused = this.obstaclePool.pop();
    if (reused) {
      return reused;
    }

    const created = new Obstacle(this.assets, this.debug);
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

  private spawnNextSegment(): void {
    const data = this.picker({
      spawnedCount: this.spawnedCount,
      currentBiome: this.currentBiome,
      recentIds: this.recentIds,
      allSegments: this.catalog,
      rng: this.rng,
    });

    const startZ = this.nextSpawnZ;
    const endZ = startZ - data.length;
    const obstacles: Obstacle[] = [];

    for (const placement of data.obstacles) {
      const obs = this.acquireObstacle();
      const lanes = resolveObstacleLanes(placement);
      // z trong JSON tăng từ 0 → 120 theo hướng chạy (-Z của thế giới)
      const worldZ = startZ - placement.z;
      obs.activate(this.assets, placement.type, lanes, worldZ);
      obstacles.push(obs);
    }

    this.activeSegments.push({ data, startZ, endZ, obstacles });
    this.nextSpawnZ = endZ;
    this.spawnedCount += 1;
    this.currentBiome = data.biome;

    this.recentIds.push(data.id);
    if (this.recentIds.length > SEGMENT.NO_REPEAT_HISTORY) {
      this.recentIds.shift();
    }
  }

  private ensureAheadSegments(playerZ: number): void {
    // Luôn giữ tối thiểu ACTIVE_AHEAD_COUNT (3) segment phía trước người chơi
    const requiredFrontZ = playerZ - SEGMENT.ACTIVE_AHEAD_COUNT * SEGMENT.LENGTH;
    while (this.nextSpawnZ > requiredFrontZ) {
      this.spawnNextSegment();
    }
  }

  update(playerZ: number): void {
    // 1. Dọn các segment đã đi qua hoàn toàn sau lưng người chơi, trả Obstacle về pool
    while (this.activeSegments.length > 0) {
      const oldest = this.activeSegments[0];
      if (oldest.endZ > playerZ + SEGMENT.DESPAWN_BEHIND_PLAYER) {
        for (const obs of oldest.obstacles) {
          this.releaseObstacle(obs);
        }
        this.activeSegments.shift();
      } else {
        break;
      }
    }

    // 2. Spawn thêm segment phía trước nếu cần
    this.ensureAheadSegments(playerZ);
  }

  /** Reset sạch toàn bộ segment và vật cản về pool (khi bấm Chơi lại) */
  reset(): void {
    for (const seg of this.activeSegments) {
      for (const obs of seg.obstacles) {
        this.releaseObstacle(obs);
      }
    }
    this.activeSegments.length = 0;
    this.recentIds.length = 0;
    this.spawnedCount = 0;
    this.currentBiome = 'city';
    this.nextSpawnZ = -24;
    this.ensureAheadSegments(0);
  }

  dispose(): void {
    for (const obs of this.allObstacles) {
      if (obs.debugHelper) {
        this.scene.remove(obs.debugHelper);
      }
      obs.dispose();
    }
    this.allObstacles.length = 0;
    this.obstaclePool.length = 0;
    this.activeSegments.length = 0;
    this.scene.remove(this.group);
    this.assets.dispose();
  }
}
