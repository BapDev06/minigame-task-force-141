import * as THREE from 'three';
import { BUFF, COLORS, MONEY, PHASE_2, OUTLINE, OBSTACLES, PHASE_1, PLAYER, ROAD, SEGMENT, TRAFFIC, TRUCK, type Biome, type BuffType, type ObstacleType } from '../config';
import type { Rng } from '../core/Rng';
import { BuffPickup, BuffPickupAssets } from '../entities/BuffPickup';
import { Obstacle } from '../entities/Obstacle';
import { castShadows } from '../systems/GraphicsSystem';
import { Pickup, PickupAssets, type MoneyKind } from '../entities/Pickup';
import { LaneSystem, type LaneIndex } from './LaneSystem';
import type { RoadBiome } from './Road';
import {
  resolveObstacleLanes,
  stretchSegment,
  validateSegmentData,
  composeSegmentChains,
  MAX_CHAIN_PARTS,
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
  /** Vị trí người chơi lúc chọn (tính thời gian tới segment) */
  playerZ: number;
}

export type SegmentPickResult =
  | {
      kind: 'segment';
      data: SegmentData;
      /** Biome hiển thị trên Road (mặc định lấy data.biome; Endless có thể đặt địa danh TP.HCM) */
      roadBiome?: RoadBiome;
      vehicleKeepRatio?: number;
      /** Số cụm tiền thưởng bổ sung trên segment (vd. Chợ Bến Thành, Bitexco, Nguyễn Huệ) */
      bonusMoneyRows?: number;
      /** Ưu tiên cọc tiền mệnh giá lớn 100k–500k (Phố tài chính Bitexco) */
      bonusMoneyRich?: boolean;
      /** Pha Áp sát: xe cộ chạy NGƯỢC CHIỀU lao về phía người chơi */
      oncoming?: boolean;
      /** Bỏ vật cản segment cho riêng đoạn này (ngoài cờ chung setSuppressObstacles) */
      suppressObstacles?: boolean;
    }
  | { kind: 'transitionGate'; toBiome: Biome }
  | { kind: 'emptyDyke' }
  /** Đoạn đường trống (Endless đổi pha ở giữa đoạn này) */
  | { kind: 'breather'; length: number };

export type SegmentPicker = (ctx: SegmentPickContext) => SegmentPickResult;

export interface BuffSlotResolver {
  pickBuffForSlot: (slotEtaSec: number) => BuffType | null;
  getTiming: () => { elapsed: number; playerZ: number; speed: number };
}

export interface WorldBuffEffects {
  csgtActive: boolean;
  vacuumActive: boolean;
  /** Đang Nhân đôi tiền: cọc tiền trên đường tách đôi */
  doubleActive?: boolean;
  playerX: number;
  playerY: number;
  playerZ: number;
  speed: number;
}

export interface SegmentWorldHooks {
  /** Có ngã tư mới (Road ẩn nhà/cột đèn trong vùng này) */
  onCrossroad?: (zNear: number, zFar: number) => void;
  /** Xe ngã tư vừa lao ra (còi + cảnh báo trên các làn bị chặn) */
  onCrossTrigger?: (lanes: LaneIndex[]) => void;
  /** Biome của đoạn đường phía trước đổi (Road đổi trang trí) */
  onBiome?: (biome: RoadBiome, fromZ: number) => void;
  /** Chuyển sang / rời khỏi khu vực địa danh TP.HCM (đặt cổng vào, trụ cầu, cửa ra hầm) */
  onLandmarkChange?: (prev: RoadBiome, next: RoadBiome, fromZ: number) => void;
  /** Segment tiếp theo vẫn nằm trong cùng địa danh (vd. đặt thêm trụ tháp Cầu Ba Son) */
  onLandmarkContinue?: (biome: RoadBiome, startZ: number, length: number) => void;
  /** Vật nguy hiểm (viền đỏ) sắp tới: hiện biển cảnh báo nháy 3 lần trên làn của nó */
  onDangerAhead?: (lanes: LaneIndex[], type: ObstacleType) => void;
  /** Vật đổ chạm đất (cột điện / biển quảng cáo): tia lửa, bụi, rung */
  onImpact?: (x: number, z: number, type: ObstacleType) => void;
}

/** Loại xe cộ có thể chạy trên đường */
const MOVING_VEHICLES = new Set<ObstacleType>(['motorbike', 'taxi', 'sedan', 'bus', 'coach', 'cargoTricycle']);

interface ActiveSegment {
  id: string;
  biome: Biome;
  startZ: number;
  endZ: number;
  obstacles: Obstacle[];
  pickups: Pickup[];
  buffPickups: BuffPickup[];
  isGate: boolean;
  /** Đoạn trống chuyển pha Endless: đã đi qua giữa đoạn chưa */
  breather?: { passed: boolean };
}

const segmentModules = import.meta.glob<SegmentData>('../data/segments/*.json', {
  eager: true,
  import: 'default',
});

/**
 * Quản lý map ghép từ segment JSON + cổng chào chuyển khu vực + đường đê.
 * - Object pooling: vật cản theo khóa loại + số làn, tiền, buff.
 * - CSGT Dọn đường đẩy vật cản dạt lề; Máy hút bụi hút tiền bán kính 15m.
 * - Cung cấp mặt đỡ (dốc / nóc xe tải) cho Player và vật cản động do cướp thả.
 */
export class SegmentManager {
  readonly group = new THREE.Group();

  private readonly pickupAssets = new PickupAssets();
  private readonly buffAssets = new BuffPickupAssets();
  private readonly catalog: SegmentData[] = [];
  private readonly activeSegments: ActiveSegment[] = [];

  private readonly obstaclePools = new Map<string, Obstacle[]>();
  private readonly allObstacles: Obstacle[] = [];
  /** Vật cản động (cướp thả) không thuộc segment nào */
  private readonly looseObstacles: Obstacle[] = [];

  private readonly pickupPool: Pickup[] = [];
  private readonly allPickups: Pickup[] = [];
  private readonly loosePickups: Pickup[] = [];

  private readonly buffPool: BuffPickup[] = [];
  private readonly allBuffPickups: BuffPickup[] = [];

  private readonly activeObstaclesBuf: Obstacle[] = [];
  private readonly activePickupsBuf: Pickup[] = [];
  private readonly activeBuffsBuf: BuffPickup[] = [];

  private readonly gateGroup = new THREE.Group();
  private readonly gateDisposables: { geos: THREE.BufferGeometry[]; mats: THREE.Material[] } = { geos: [], mats: [] };

  private readonly scene: THREE.Scene;
  private readonly rng: Rng;
  private readonly debug: boolean;
  private readonly hooks: SegmentWorldHooks;

  private picker: SegmentPicker;
  private readonly buffResolver?: BuffSlotResolver;
  private nextSpawnZ = -40;
  private spawnedCount = 0;
  private currentBiome: Biome = 'city';
  private currentRoadBiome: RoadBiome = 'city';
  private readonly recentIds: string[] = [];
  private animTime = 0;
  /** Cutscene CSGT lần đầu: ngừng sinh vật cản */
  private suppressObstacles = false;
  private lastPlayerZ = 0;
  /** Cutscene chuyển phase: đường trống hoàn toàn (không vật cản, không xe, không tiền / buff) */
  private clearRoad = false;
  /** ?debug=1&seg=<id>: luôn dùng 1 segment */
  private readonly forcedSegmentId: string | null;

  constructor(
    scene: THREE.Scene,
    rng: Rng,
    debug: boolean,
    picker?: SegmentPicker,
    buffResolver?: BuffSlotResolver,
    hooks: SegmentWorldHooks = {},
  ) {
    this.scene = scene;
    this.rng = rng;
    this.debug = debug;
    this.buffResolver = buffResolver;
    this.hooks = hooks;
    this.group.name = 'Segments';
    this.scene.add(this.group);
    this.forcedSegmentId = debug ? new URLSearchParams(window.location.search).get('seg') : null;

    this.buildTransitionGate();
    this.loadAndValidateCatalog();
    this.picker = picker ?? this.defaultPicker;
  }

  get activeObstacles(): readonly Obstacle[] {
    this.activeObstaclesBuf.length = 0;
    for (const seg of this.activeSegments) {
      for (const obs of seg.obstacles) if (obs.active) this.activeObstaclesBuf.push(obs);
    }
    for (const obs of this.looseObstacles) if (obs.active) this.activeObstaclesBuf.push(obs);
    return this.activeObstaclesBuf;
  }

  get activePickups(): readonly Pickup[] {
    this.activePickupsBuf.length = 0;
    for (const seg of this.activeSegments) {
      for (const p of seg.pickups) if (p.active) this.activePickupsBuf.push(p);
    }
    for (const p of this.loosePickups) if (p.active) this.activePickupsBuf.push(p);
    return this.activePickupsBuf;
  }

  get activeBuffPickups(): readonly BuffPickup[] {
    this.activeBuffsBuf.length = 0;
    for (const seg of this.activeSegments) {
      for (const b of seg.buffPickups) if (b.active) this.activeBuffsBuf.push(b);
    }
    return this.activeBuffsBuf;
  }

  get activeBiome(): Biome {
    return this.currentBiome;
  }

  /** Id segment đang chứa vị trí z (null nếu ngoài mọi segment) */
  segmentIdAt(z: number): string | null {
    for (const s of this.activeSegments) if (z <= s.startZ && z > s.endZ) return s.id;
    return null;
  }

  get loadedSegmentCount(): number {
    return this.catalog.length;
  }

  setPicker(picker: SegmentPicker): void {
    this.picker = picker;
  }

  setSuppressObstacles(suppress: boolean): void {
    this.suppressObstacles = suppress;
  }

  /** Bật khi chiếu cutscene chuyển phase: đoạn sinh mới để trống hoàn toàn (gọi clearAndRefillAhead sau đó) */
  setClearRoad(clear: boolean): void {
    this.clearRoad = clear;
  }

  private buildTransitionGate(): void {
    const halfSpan = ROAD.WIDTH / 2 + 0.55;
    const pillarGeo = new THREE.BoxGeometry(0.45, 5.2, 0.45);
    const pillarMat = new THREE.MeshLambertMaterial({ color: COLORS.GATE_PILLAR, emissive: COLORS.GATE_PILLAR, emissiveIntensity: 0.35 });
    const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
    leftPillar.position.set(-halfSpan, 2.6, 0);
    const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
    rightPillar.position.set(halfSpan, 2.6, 0);

    // Biển cổng chào có chữ
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 96;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = '#0e7490';
      g.fillRect(0, 0, 512, 96);
      g.fillStyle = '#fef9c3';
      g.font = 'bold 54px "Anton SC", Impact, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('KHU DÂN CƯ VĂN HÓA', 256, 50);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const beamGeo = new THREE.BoxGeometry(ROAD.WIDTH + 1.6, 0.95, 0.5);
    const beamMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 4.9, 0);

    this.gateGroup.add(leftPillar, rightPillar, beam);
    this.gateGroup.visible = false;
    this.group.add(this.gateGroup);
    this.gateDisposables.geos.push(pillarGeo, beamGeo);
    this.gateDisposables.mats.push(pillarMat, beamMat);
  }

  private loadAndValidateCatalog(): void {
    // Map nối map: ghép chuỗi `next` thành 1 segment dài rồi mới kiểm tra (chỗ nối không cần 10m trống)
    const { playable, errors: chainErrors } = composeSegmentChains(Object.values(segmentModules));
    if (chainErrors.length > 0) throw new Error(`Chuỗi segment lỗi:\n- ${chainErrors.join('\n- ')}`);
    for (const data of playable) {
      const composite = data.id.includes('+');
      const errors = validateSegmentData(data, undefined, SEGMENT.LENGTH * 3 * (composite ? MAX_CHAIN_PARTS : 1));
      if (errors.length > 0) throw new Error(`Segment lỗi (${data.id}):\n- ${errors.join('\n- ')}`);
      this.catalog.push(data);
    }
    if (this.catalog.length === 0) throw new Error('Không tìm thấy segment JSON nào trong src/data/segments/');
    this.catalog.sort((a, b) => a.id.localeCompare(b.id));
  }

  private readonly defaultPicker: SegmentPicker = (ctx) => {
    const targetBiome: Biome = Math.floor(ctx.spawnedCount / 4) % 2 === 0 ? 'city' : 'residential';
    const byBiome = ctx.allSegments.filter((s) => s.biome === targetBiome);
    const pool = byBiome.length > 0 ? byBiome : ctx.allSegments;
    const notRecent = pool.filter((s) => !ctx.recentIds.includes(s.id));
    if (notRecent.length > 0) return { kind: 'segment', data: ctx.rng.pick(notRecent) };
    return { kind: 'segment', data: ctx.rng.pick(pool) };
  };

  private acquireObstacle(type: ObstacleType, span: number): Obstacle {
    const key = Obstacle.poolKey(type, span);
    const reused = this.obstaclePools.get(key)?.pop();
    if (reused) return reused;
    const created = new Obstacle(type, span, this.debug);
    if (OBSTACLES[type].avoid !== 'none') castShadows(created.group);
    this.allObstacles.push(created);
    this.group.add(created.group);
    if (created.debugHelper) this.scene.add(created.debugHelper);
    return created;
  }

  /**
   * Tạo sẵn vật cản cho mọi loại có trong map (mỗi loại đủ dùng cho 1 segment, tối đa SEGMENT.PREWARM_MAX),
   * đặt hiện trước camera để biên dịch shader + đẩy lưới lên GPU lúc đang tải → hết khựng khi gặp lần đầu.
   * Trả hàm dọn (ẩn và trả về pool) để gọi sau khi đã render/biên dịch.
   */
  prewarm(): () => void {
    const need = new Map<string, { type: ObstacleType; span: number; count: number }>();
    for (const data of this.catalog) {
      const local = new Map<string, number>();
      for (const p of data.obstacles) {
        const span = OBSTACLES[p.type].avoid === 'none' || p.type === 'overpass' ? 3 : resolveObstacleLanes(p).length;
        const key = Obstacle.poolKey(p.type, span);
        const n = (local.get(key) ?? 0) + 1;
        local.set(key, n);
        const cur = need.get(key);
        if (!cur || cur.count < n) need.set(key, { type: p.type, span, count: Math.min(n, SEGMENT.PREWARM_MAX) });
      }
    }
    const made: Obstacle[] = [];
    let i = 0;
    for (const { type, span, count } of need.values()) {
      for (let k = 0; k < count; k++) {
        const obs = this.acquireObstacle(type, span);
        // Xếp dọc phía trước camera (trong tầm nhìn) để render biên dịch được
        obs.activate(span === 3 ? [0, 1, 2] : span === 2 ? [0, 1] : [((i % 3) as LaneIndex)], -20 - (i % 40) * 4);
        obs.group.visible = true;
        made.push(obs);
        i++;
      }
    }
    return () => {
      for (const obs of made) this.releaseObstacle(obs);
    };
  }

  private releaseObstacle(obs: Obstacle): void {
    obs.deactivate();
    const key = Obstacle.poolKey(obs.type, obs.laneSpan);
    let list = this.obstaclePools.get(key);
    if (!list) {
      list = [];
      this.obstaclePools.set(key, list);
    }
    list.push(obs);
  }

  private acquirePickup(): Pickup {
    const reused = this.pickupPool.pop();
    if (reused) return reused;
    const created = new Pickup();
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

  /**
   * Độ cao an toàn đặt tiền: trên nóc xe tải, trên đầu vật nhảy, dưới vật chui; null nếu trùng xe đổi làn.
   */
  private resolveSafeMoneyY(lane: LaneIndex, localZ: number, obstacles: readonly ObstaclePlacement[]): number | null {
    for (const obs of obstacles) {
      const spec = OBSTACLES[obs.type];
      if (spec.avoid === 'none' || obs.enter) continue;
      const lanes = resolveObstacleLanes(obs);
      if (!lanes.includes(lane)) continue;

      if (spec.avoid === 'ramp') {
        // Tiền trên dốc / nóc thùng xe tải (đuôi xe ở obs.z - L/2, localZ tăng về phía trước)
        const back = obs.z - spec.length / 2;
        const into = localZ - back;
        if (into >= 0 && into <= spec.length) {
          const surface = this.truckProfileLocal(obs.type, into);
          return surface + MONEY.GROUND_Y;
        }
        continue;
      }

      const halfLen = spec.length / 2 + 0.8;
      if (Math.abs(localZ - obs.z) <= halfLen) {
        if (spec.avoid === 'lane') return null;
        if (spec.avoid === 'jump') return MONEY.JUMP_Y;
        return MONEY.SLIDE_Y;
      }
    }
    return MONEY.GROUND_Y;
  }

  /** Mặt nóc xe tải theo khoảng cách tính từ đuôi xe (dùng khi đặt tiền) */
  private truckProfileLocal(type: ObstacleType, d: number): number {
    const L = OBSTACLES[type].length;
    const R = type === 'rampTruck' ? TRUCK.RAMP_LEN : 0;
    if (d < R) return (TRUCK.DECK_H * d) / R;
    if (d < L - TRUCK.CAB_LEN) return TRUCK.DECK_H;
    return TRUCK.CAB_H;
  }

  private spawnNextSegment(): void {
    let pick = this.picker({
      spawnedCount: this.spawnedCount,
      currentBiome: this.currentBiome,
      recentIds: this.recentIds,
      allSegments: this.catalog,
      rng: this.rng,
      nextSpawnZ: this.nextSpawnZ,
      playerZ: this.lastPlayerZ,
    });
    if (this.forcedSegmentId && pick.kind === 'segment') {
      const forced = this.catalog.find((s) => s.id === this.forcedSegmentId || s.id.split('+').includes(this.forcedSegmentId ?? ''));
      if (forced) pick = { kind: 'segment', data: forced };
    }

    if (pick.kind === 'transitionGate') {
      const len = PHASE_1.TRANSITION_GATE_LENGTH;
      const startZ = this.nextSpawnZ;
      const endZ = startZ - len;
      this.gateGroup.position.set(0, 0, startZ - len / 2);
      this.gateGroup.visible = true;

      const pickups: Pickup[] = [];
      for (let i = 0; i < (this.clearRoad ? 0 : 6); i++) {
        const p = this.acquirePickup();
        p.activate(this.pickupAssets, 'trail', LaneSystem.laneToX(1), MONEY.GROUND_Y, startZ - 10 - i * MONEY.TRAIL_SPACING);
        pickups.push(p);
      }
      this.activeSegments.push({ id: 'transition-gate', biome: pick.toBiome, startZ, endZ, obstacles: [], pickups, buffPickups: [], isGate: true });
      this.hooks.onBiome?.(pick.toBiome, startZ - len / 2);
      this.nextSpawnZ = endZ;
      this.currentBiome = pick.toBiome;
      this.currentRoadBiome = pick.toBiome;
      return;
    }

    if (pick.kind === 'breather') {
      const startZ = this.nextSpawnZ;
      const endZ = startZ - pick.length;
      // Chỉ 1 vệt tiền giữa làn giữa cho đỡ trống trải
      const pickups: Pickup[] = [];
      for (let i = 0; i < (this.clearRoad ? 0 : 8); i++) {
        const p = this.acquirePickup();
        p.activate(this.pickupAssets, 'trail', LaneSystem.laneToX(1), MONEY.GROUND_Y, startZ - pick.length * 0.3 - i * MONEY.TRAIL_SPACING);
        pickups.push(p);
      }
      this.activeSegments.push({
        id: 'endless-breather',
        biome: this.currentBiome,
        startZ,
        endZ,
        obstacles: [],
        pickups,
        buffPickups: [],
        isGate: false,
        breather: { passed: false },
      });
      this.nextSpawnZ = endZ;
      return;
    }

    if (pick.kind === 'emptyDyke') {
      const startZ = this.nextSpawnZ;
      const endZ = startZ - SEGMENT.LENGTH;
      this.activeSegments.push({ id: 'empty-dyke', biome: 'residential', startZ, endZ, obstacles: [], pickups: [], buffPickups: [], isGate: false });
      this.hooks.onBiome?.('dyke', startZ);
      this.currentRoadBiome = 'dyke';
      this.nextSpawnZ = endZ;
      return;
    }

    const data = this.stretched(pick.data);
    const vehicleKeepRatio = pick.vehicleKeepRatio ?? 1;
    const suppress = pick.suppressObstacles === true || this.suppressObstacles || this.clearRoad;
    const startZ = this.nextSpawnZ;
    const endZ = startZ - data.length;
    const obstacles: Obstacle[] = [];
    const pickups: Pickup[] = [];
    const buffPickups: BuffPickup[] = [];

    const nextRoadBiome: RoadBiome = pick.roadBiome ?? data.biome;
    if (nextRoadBiome !== this.currentRoadBiome || this.spawnedCount === 0) {
      this.hooks.onBiome?.(nextRoadBiome, startZ);
      if (nextRoadBiome !== this.currentRoadBiome) {
        this.hooks.onLandmarkChange?.(this.currentRoadBiome, nextRoadBiome, startZ);
      }
    } else {
      this.hooks.onLandmarkContinue?.(nextRoadBiome, startZ, data.length);
    }

    let vehicleSeen = 0;
    for (const placement of data.obstacles) {
      // Đường trống cho cutscene: chỉ giữ mặt cầu vượt (cảnh), bỏ mọi xe / vật cản
      if (this.clearRoad && placement.type !== 'overpass') continue;
      const spec = OBSTACLES[placement.type];
      const worldZ = startZ - placement.z;

      // Cầu vượt: mặt cầu (cảnh) + trụ chặn mọi làn trừ làn `lane`
      if (placement.type === 'overpass') {
        const deck = this.acquireObstacle('overpass', 3);
        deck.activate([0, 1, 2], worldZ);
        obstacles.push(deck);
        this.hooks.onCrossroad?.(worldZ + 5, worldZ - 5);
        if (suppress) continue;
        for (const ln of [0, 1, 2] as LaneIndex[]) {
          if (ln === placement.lane) continue;
          const pillar = this.acquireObstacle('overpassPillar', 1);
          pillar.activate([ln], worldZ);
          obstacles.push(pillar);
        }
        continue;
      }
      if (spec.avoid === 'none') {
        // Cảnh ngã tư vẫn dựng kể cả khi ngừng sinh vật cản
        const obs = this.acquireObstacle(placement.type, 3);
        obs.activate([0, 1, 2], worldZ);
        obstacles.push(obs);
        this.hooks.onCrossroad?.(worldZ + spec.length / 2, worldZ - spec.length / 2);
        continue;
      }
      // Pha ném đồ: vẫn giữ vật cản CHUI (biển treo, barie, dây phơi) và xe ngã tư lao ra cho đa dạng
      if (suppress && !(spec.avoid === 'slide' || placement.enter)) continue;
      // Giảm mật độ xe cộ theo vehicleKeepRatio (Áp sát 0,5; Cầu Ba Son 0,72)
      if (vehicleKeepRatio < 1 && spec.avoid === 'lane' && MOVING_VEHICLES.has(placement.type)) {
        vehicleSeen += 1;
        if (Math.floor(vehicleSeen * vehicleKeepRatio) === Math.floor((vehicleSeen - 1) * vehicleKeepRatio)) continue;
      }
      // Hệ số chạy: xe tải luôn cùng chiều; xe cộ cùng/ngược chiều; 'parked' đứng yên
      let k = 0;
      if (placement.dir !== 'parked' && !placement.enter) {
        if (spec.avoid === 'ramp') k = TRAFFIC.K_SAME;
        else if (MOVING_VEHICLES.has(placement.type)) {
          const oncoming = placement.dir === 'oncoming' || (pick.oncoming === true && placement.dir !== 'same');
          k = oncoming ? TRAFFIC.K_ONCOMING : TRAFFIC.K_SAME;
        }
      }
      const lanes = resolveObstacleLanes(placement);
      const obs = this.acquireObstacle(placement.type, lanes.length);
      obs.activate(lanes, worldZ, { enter: placement.enter, traffic: k });
      obstacles.push(obs);
    }
    this.resolveTraffic(obstacles);

    for (const m of this.clearRoad ? [] : data.money) {
      const count = m.kind === 'trail' ? Math.max(1, m.count ?? 5) : 1;
      const worldX = LaneSystem.laneToX(m.lane);
      for (let i = 0; i < count; i++) {
        const localZ = m.z + i * MONEY.TRAIL_SPACING;
        if (localZ > data.length - 4) break;
        const safeY = this.resolveSafeMoneyY(m.lane, localZ, suppress ? [] : data.obstacles);
        if (safeY === null) continue;
        const p = this.acquirePickup();
        p.activate(this.pickupAssets, m.kind, worldX, safeY, startZ - localZ);
        this.attachToTruck(p, m.lane, startZ - localZ, obstacles);
        pickups.push(p);
      }
    }

    // Tiền thưởng bổ sung cho khu vực Chợ Bến Thành (nhiều cọc tiền hơn trên các làn thoáng)
    const bonusRows = this.clearRoad ? 0 : (pick.bonusMoneyRows ?? 0);
    if (bonusRows > 0) {
      const spanLen = Math.max(20, data.length - 28);
      for (let r = 0; r < bonusRows; r++) {
        const baseLocalZ = 14 + (spanLen * (r + 0.5)) / bonusRows;
        const lane = ((r + this.spawnedCount) % 3) as LaneIndex;
        const worldX = LaneSystem.laneToX(lane);
        const kind: MoneyKind = pick.bonusMoneyRich ? (r % 2 === 0 ? 'stack' : 'bundle') : r % 2 === 0 ? 'bundle' : 'trail';
        const cnt = kind === 'trail' ? 3 : 1;
        for (let i = 0; i < cnt; i++) {
          const localZ = baseLocalZ + i * MONEY.TRAIL_SPACING;
          if (localZ > data.length - 6) break;
          const safeY = this.resolveSafeMoneyY(lane, localZ, suppress ? [] : data.obstacles);
          if (safeY === null) continue;
          const p = this.acquirePickup();
          p.activate(this.pickupAssets, kind, worldX, safeY, startZ - localZ);
          this.attachToTruck(p, lane, startZ - localZ, obstacles);
          pickups.push(p);
        }
      }
    }

    if (this.buffResolver && data.buffSlots.length > 0 && !this.clearRoad) {
      const timing = this.buffResolver.getTiming();
      const refSpeed = Math.max(14, timing.speed);
      for (const slot of data.buffSlots) {
        const worldZ = startZ - slot.z;
        const distAhead = Math.max(0, timing.playerZ - worldZ);
        const chosenBuff = this.buffResolver.pickBuffForSlot(timing.elapsed + distAhead / refSpeed);
        if (!chosenBuff) continue;
        const y = this.resolveSafeMoneyY(slot.lane, slot.z, suppress ? [] : data.obstacles);
        const b = this.acquireBuffPickup();
        b.activate(this.buffAssets, chosenBuff, LaneSystem.laneToX(slot.lane), worldZ, y !== null && y > 1.5 ? y - MONEY.GROUND_Y : 0);
        this.attachToTruck(b, slot.lane, worldZ, obstacles);
        buffPickups.push(b);
      }
    }

    this.activeSegments.push({ id: data.id, biome: data.biome, startZ, endZ, obstacles, pickups, buffPickups, isGate: false });
    this.nextSpawnZ = endZ;
    this.spawnedCount += 1;
    this.currentBiome = data.biome;
    this.currentRoadBiome = nextRoadBiome;
    this.recentIds.push(data.id);
    if (this.recentIds.length > SEGMENT.NO_REPEAT_HISTORY) this.recentIds.shift();
  }

  /** Bản segment đã giãn theo tốc độ hiện tại (cache theo id + hệ số) */
  private readonly stretchCache = new Map<string, SegmentData>();

  private stretched(data: SegmentData): SegmentData {
    const speed = this.buffResolver?.getTiming().speed ?? SEGMENT.STRETCH_REF_SPEED;
    const raw = Math.min(SEGMENT.STRETCH_MAX, Math.max(1, speed / SEGMENT.STRETCH_REF_SPEED));
    const factor = Math.round(raw / SEGMENT.STRETCH_STEP) * SEGMENT.STRETCH_STEP;
    if (factor <= 1.001) return data;
    const key = `${data.id}@${factor.toFixed(2)}`;
    let out = this.stretchCache.get(key);
    if (!out) {
      out = stretchSegment(data, factor);
      this.stretchCache.set(key, out);
    }
    return out;
  }

  /**
   * Xe đang chạy mà quãng đường quét qua cắt vật cản khác cùng làn → cho đỗ lại (bật đèn khẩn cấp).
   * Xe cùng hệ số k chạy song song nên không bao giờ đụng nhau.
   */
  private resolveTraffic(list: readonly Obstacle[]): void {
    const prevSeg = this.activeSegments[this.activeSegments.length - 1];
    const others = [...list, ...(prevSeg ? prevSeg.obstacles : [])];
    const range = (o: Obstacle): [number, number] => {
      const half = o.spec.length / 2 + 1.5;
      const a = o.designZ + o.trafficK * TRAFFIC.ENGAGE_DIST;
      const b = o.designZ + o.trafficK * TRAFFIC.PASSED_DIST;
      return [Math.min(a, b) - half, Math.max(a, b) + half];
    };
    for (let pass = 0; pass < 2; pass++) {
      for (const o of list) {
        if (o.trafficK === 0) continue;
        const [lo, hi] = range(o);
        for (const p of others) {
          if (p === o || !p.active || p.spec.avoid === 'none' || p.trafficK === o.trafficK) continue;
          if (!p.enter && !p.lanes.some((l) => o.lanes.includes(l))) continue;
          const [plo, phi] = p.trafficK === 0 ? [p.designZ - p.spec.length / 2, p.designZ + p.spec.length / 2] : range(p);
          if (plo <= hi && phi >= lo) {
            o.park();
            break;
          }
        }
      }
    }
  }

  /** Tiền / buff đặt trên nóc xe tải thì chạy theo xe */
  private attachToTruck(
    item: { follow: { worldZ: number; active: boolean } | null; followOffset: number },
    lane: LaneIndex,
    z: number,
    list: readonly Obstacle[],
  ): void {
    for (const o of list) {
      if (!o.isTruck || !o.lanes.includes(lane)) continue;
      if (Math.abs(z - o.designZ) <= o.spec.length / 2 + 0.5) {
        item.follow = o;
        item.followOffset = z - o.designZ;
        return;
      }
    }
  }

  spawnMoneyBurst(lane: LaneIndex, startWorldZ: number): void {
    const worldX = LaneSystem.laneToX(lane);
    for (let i = 0; i < 8; i++) {
      const kind: MoneyKind = i === 7 ? 'bundle' : 'trail';
      const p = this.acquirePickup();
      p.activate(this.pickupAssets, kind, worldX, MONEY.GROUND_Y, startWorldZ - i * 2.2);
      this.loosePickups.push(p);
    }
  }

  /** Khu vực quanh worldZ không có vật cản (để cướp thả đồ không chồng lên segment) */
  isAreaClear(worldZ: number, radius: number): boolean {
    for (const obs of this.activeObstacles) {
      if (obs.spec.avoid === 'none') continue;
      if (Math.abs(obs.worldZ - worldZ) < radius + obs.spec.length / 2) return false;
    }
    return true;
  }

  /** Vật cản động do cướp thả (cột điện đổ / thùng phuy) */
  spawnDynamicObstacle(type: ObstacleType, lanes: LaneIndex[], worldZ: number, falling: boolean, fallSide: -1 | 1 = -1, holdSec = 0, wreck = false): void {
    const obs = this.acquireObstacle(type, lanes.length);
    obs.activate(lanes, worldZ, { falling, fallSide, holdSec, wreck });
    this.looseObstacles.push(obs);
  }

  /**
   * Làn đang có vật cản (kể cả xe ngã tư / người đi bộ đang chờ lao ra, xe mất lái đang trượt tới)
   * trong khoảng z từ zNear (gần người chơi) tới zFar (xa phía trước). Xe mất lái tính mọi khoảng cách phía trước.
   */
  busyLanes(zNear: number, zFar: number): boolean[] {
    const out = [false, false, false];
    for (const obs of this.activeObstacles) {
      if (obs.pushedAside || obs.spec.avoid === 'none' || !obs.group.visible) continue;
      const half = obs.spec.length / 2 + 3;
      const ahead = obs.worldZ - half < zNear;
      if (!ahead) continue;
      if (obs.type !== 'wreck' && obs.worldZ + half < zFar) continue;
      if (obs.enter) {
        // Xe / người từ đường ngang: chặn từ lề phía đó tới làn dừng
        for (const l of [0, 1, 2] as LaneIndex[]) if (obs.enter === 'left' ? l <= obs.lanes[0] : l >= obs.lanes[0]) out[l] = true;
      } else for (const l of obs.lanes) out[l] = true;
    }
    return out;
  }

  /** Đồ cướp hất xuống đường (thùng phi lăn / bao cát) ở pha ném */
  spawnThrownObstacle(type: ObstacleType, lane: LaneIndex, worldZ: number, roll = 0): void {
    const obs = this.acquireObstacle(type, 1);
    obs.activate([lane], worldZ, { toss: true, roll });
    this.looseObstacles.push(obs);
  }

  /** Xe ưu tiên lao ngược chiều trên làn `lane` từ `worldZ` (tốc độ `speed` m/s về phía người chơi) */
  spawnRushVehicle(type: 'ambulance' | 'fireTruck', lane: LaneIndex, worldZ: number, speed: number): void {
    const obs = this.acquireObstacle(type, 1);
    obs.activate([lane], worldZ, { rush: speed });
    this.looseObstacles.push(obs);
  }

  /** Người đi bộ sang đường (từ lề `enter` bước vào làn `lane` khi người chơi tới gần) */
  spawnCrosser(lane: LaneIndex, worldZ: number, enter: 'left' | 'right', count = 1): void {
    // Nhiều người thì nối đuôi nhau dọc làn (người sau cách PHASE_2.CROSSER_PAIR_GAP m)
    for (let i = 0; i < count; i++) {
      const obs = this.acquireObstacle('pedestrian', 1);
      obs.activate([lane], worldZ - i * PHASE_2.CROSSER_PAIR_GAP, { enter });
      this.looseObstacles.push(obs);
    }
  }

  /** Cảnh thua: ẩn vật cản quanh chỗ ngã (không để vật đè lên chiến sĩ đứng trong cảnh nền) */
  hideObstaclesNear(z: number, radius: number): void {
    for (const obs of this.activeObstacles) {
      if (obs.spec.avoid === 'none' || obs.type === 'overpassPillar') continue;
      if (Math.abs(obs.worldZ - z) < radius + obs.spec.length / 2) obs.group.visible = false;
    }
  }

  /** Có xe tải trên làn `lane` quanh z (± nửa thân xe + margin) không */
  truckNear(lane: LaneIndex, z: number, margin: number): boolean {
    for (const obs of this.activeObstacles) {
      if (!obs.isTruck || obs.pushedAside || !obs.lanes.includes(lane)) continue;
      if (Math.abs(obs.worldZ - z) < obs.spec.length / 2 + margin) return true;
    }
    return false;
  }

  /** Độ cao mặt đỡ (dốc / nóc xe tải) tại (x, z) */
  groundHeightAt(x: number, z: number): number {
    let h = 0;
    const halfW = PLAYER.WIDTH / 2;
    for (const seg of this.activeSegments) {
      // Xe tải chạy nên có thể lệch khỏi biên segment tối đa ~k·ENGAGE mét
      if (z > seg.startZ + 20 || z < seg.endZ - 20) continue;
      for (const obs of seg.obstacles) {
        if (!obs.active || !obs.isTruck || obs.pushedAside) continue;
        if (!obs.overlapsTruckX(x, halfW)) continue;
        const s = obs.truckSurfaceAt(z);
        if (s > h) h = s;
      }
    }
    return h;
  }

  /** Endless: người chơi vừa qua giữa đoạn đường trống chuyển pha (trả true đúng 1 lần mỗi đoạn) */
  consumeBreatherAt(playerZ: number): boolean {
    for (const s of this.activeSegments) {
      if (!s.breather || s.breather.passed) continue;
      if (playerZ <= (s.startZ + s.endZ) / 2) {
        s.breather.passed = true;
        return true;
      }
    }
    return false;
  }

  private ensureAheadSegments(playerZ: number): void {
    this.lastPlayerZ = playerZ;
    const requiredFrontZ = playerZ - SEGMENT.ACTIVE_AHEAD_COUNT * SEGMENT.LENGTH;
    while (this.nextSpawnZ > requiredFrontZ) this.spawnNextSegment();
  }

  /** Đẩy dạt mọi vật cản phía trước trong `range` mét (cutscene CSGT) */
  pushAsideAhead(playerZ: number, range: number): void {
    for (const obs of this.activeObstacles) {
      const d = playerZ - obs.worldZ;
      if (d > -6 && d < range) obs.triggerPushAside();
    }
  }

  update(dt: number, effects: WorldBuffEffects): void {
    this.animTime += dt;
    const { playerX, playerY, playerZ, csgtActive, vacuumActive, speed } = effects;

    // 1. Dọn segment cũ
    while (this.activeSegments.length > 0) {
      const oldest = this.activeSegments[0];
      if (oldest.endZ <= playerZ + SEGMENT.DESPAWN_BEHIND_PLAYER) break;
      for (const obs of oldest.obstacles) this.releaseObstacle(obs);
      for (const p of oldest.pickups) this.releasePickup(p);
      for (const b of oldest.buffPickups) this.releaseBuffPickup(b);
      if (oldest.isGate) this.gateGroup.visible = false;
      this.activeSegments.shift();
    }
    for (let i = this.loosePickups.length - 1; i >= 0; i--) {
      const p = this.loosePickups[i];
      if (!p.active || p.worldZ > playerZ + SEGMENT.DESPAWN_BEHIND_PLAYER) {
        this.releasePickup(p);
        this.loosePickups.splice(i, 1);
      }
    }
    for (let i = this.looseObstacles.length - 1; i >= 0; i--) {
      const o = this.looseObstacles[i];
      if (!o.active || o.worldZ > playerZ + SEGMENT.DESPAWN_BEHIND_PLAYER) {
        this.releaseObstacle(o);
        this.looseObstacles.splice(i, 1);
      }
    }

    // 2. Spawn thêm segment phía trước
    this.ensureAheadSegments(playerZ);

    // 3. Vật cản: CSGT đẩy dạt, xe ngã tư, cột đổ, hiệu ứng
    const all = this.activeObstacles;
    for (const obs of all) {
      if (csgtActive && !obs.pushedAside) {
        const distAhead = playerZ - obs.worldZ;
        if (distAhead > -4 - obs.spec.length / 2 && distAhead <= BUFF.CSGT_PUSH_RANGE) obs.triggerPushAside();
      }
      obs.update(dt, playerZ, speed);
      if (obs.isDanger && !obs.warned && !obs.pushedAside) {
        const ahead = playerZ - obs.worldZ;
        if (ahead > 0 && ahead <= Math.max(18, speed * OUTLINE.WARN_LEAD_SEC)) {
          obs.warned = true;
          this.hooks.onDangerAhead?.(obs.lanes, obs.type);
        }
      }
      if (obs.fallJustLanded) {
        obs.fallJustLanded = false;
        this.hooks.onImpact?.(obs.group.position.x, obs.worldZ, obs.type);
      }
      if (obs.crossJustTriggered) {
        obs.crossJustTriggered = false;
        if (!obs.pushedAside) {
          const lanes = obs.enter === 'left' ? ([0, 1, 2] as LaneIndex[]).filter((l) => l <= obs.lanes[0]) : ([0, 1, 2] as LaneIndex[]).filter((l) => l >= obs.lanes[0]);
          this.hooks.onCrossTrigger?.(lanes);
        }
      }
    }

    // 4. Máy hút bụi hút tiền 3 làn bán kính 15m + xoay tiền
    // Tốc độ kéo thích ứng theo tốc độ xe để khi CSGT tăng tốc x1,5 (lên tới 60 m/s) tiền vẫn kịp bay về xe
    const vacuumRadiusSq = BUFF.VACUUM_RADIUS * BUFF.VACUUM_RADIUS;
    const vacuumPullSpeed = Math.max(BUFF.VACUUM_PULL_SPEED, speed * 2.2 + 16);
    const handlePickup = (p: Pickup): void => {
      if (!p.active) return;
      p.syncFollow();
      if (vacuumActive) {
        const dx = p.worldX - playerX;
        const dz = p.worldZ - playerZ;
        if (dx * dx + dz * dz <= vacuumRadiusSq) p.pullTowards(playerX, playerY + 0.85, playerZ, dt, vacuumPullSpeed);
      }
      p.animate(this.animTime, effects.doubleActive === true, dt);
    };
    for (const seg of this.activeSegments) {
      for (const p of seg.pickups) handlePickup(p);
      for (const b of seg.buffPickups) {
        if (!b.active) continue;
        b.syncFollow();
        b.animate(this.animTime);
      }
    }
    for (const p of this.loosePickups) handlePickup(p);
  }

  /** Dọn toàn bộ vật cản/tiền/buff hiện có và spawn lại phía trước `playerZ` (khi chuyển Phase / nhảy địa danh DEV) */
  clearAndRefillAhead(playerZ: number, gap = 26, resetRoadBiome = false): void {
    this.releaseAll();
    if (resetRoadBiome) this.currentRoadBiome = 'city';
    this.nextSpawnZ = playerZ - gap;
    this.ensureAheadSegments(playerZ);
  }

  private releaseAll(): void {
    for (const seg of this.activeSegments) {
      for (const obs of seg.obstacles) this.releaseObstacle(obs);
      for (const p of seg.pickups) this.releasePickup(p);
      for (const b of seg.buffPickups) this.releaseBuffPickup(b);
    }
    for (const p of this.loosePickups) this.releasePickup(p);
    for (const o of this.looseObstacles) this.releaseObstacle(o);
    this.loosePickups.length = 0;
    this.looseObstacles.length = 0;
    this.activeSegments.length = 0;
    this.gateGroup.visible = false;
  }

  reset(): void {
    this.releaseAll();
    this.recentIds.length = 0;
    this.spawnedCount = 0;
    this.currentBiome = 'city';
    this.currentRoadBiome = 'city';
    this.suppressObstacles = false;
    this.clearRoad = false;
    this.nextSpawnZ = -40;
    this.animTime = 0;
    this.ensureAheadSegments(0);
  }

  dispose(): void {
    for (const obs of this.allObstacles) {
      if (obs.debugHelper) this.scene.remove(obs.debugHelper);
      obs.dispose();
    }
    this.allObstacles.length = 0;
    this.obstaclePools.clear();
    this.allPickups.length = 0;
    this.pickupPool.length = 0;
    this.loosePickups.length = 0;
    this.looseObstacles.length = 0;
    this.allBuffPickups.length = 0;
    this.buffPool.length = 0;
    this.activeSegments.length = 0;
    for (const geo of this.gateDisposables.geos) geo.dispose();
    for (const mat of this.gateDisposables.mats) mat.dispose();
    this.scene.remove(this.group);
    this.pickupAssets.dispose();
    this.buffAssets.dispose();
  }
}
