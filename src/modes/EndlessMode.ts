import { ENDLESS, OBSTACLES, PHASE_2, SAIGON, type Biome, type BuffType, type ObstacleType, type SaigonZone } from '../config';
import type { PhaseSystem } from '../systems/PhaseSystem';
import { UpgradeSystem } from '../systems/UpgradeSystem';
import type { RoadBiome } from '../world/Road';
import type { SegmentPicker } from '../world/SegmentManager';
import type { SegmentData } from '../world/SegmentSchema';
import { pickSegment, type ModeStrategy } from './ModeStrategy';

const SAIGON_ZONES: readonly SaigonZone[] = ['bason', 'thuthiem', 'benthanh'];
/** Hầm Thủ Thiêm: bỏ xe tải cao (avoid='ramp'), dây phơi, cầu vượt, ngã tư (có trần & tường hầm kín) */
const TUNNEL_BANNED = new Set<ObstacleType>(['clothesline', 'overpass', 'overpassPillar', 'crossroad']);
/** Cầu Ba Son: bỏ ngã tư, dây phơi, cầu vượt (trên cầu vượt sông không có ngã tư/dây phơi) */
const BRIDGE_BANNED = new Set<ObstacleType>(['clothesline', 'overpass', 'overpassPillar', 'crossroad']);

function isSaigonZone(b: RoadBiome): b is SaigonZone {
  return b === 'bason' || b === 'thuthiem' || b === 'benthanh';
}

/**
 * Công thức cân bằng Endless (hàm thuần, PhaseSystem dùng).
 * Vòng = Truy đuổi 60s + Áp sát 30s, lặp vô tận.
 */
export const EndlessBalance = {
  /** Tốc độ nền của vòng (từ vòng 1): 16 m/s, +2 mỗi vòng, trần 40 (vòng 13+) */
  speedForLoop(loop: number): number {
    return Math.min(ENDLESS.SPEED_CAP, ENDLESS.SPEED_BASE + ENDLESS.SPEED_STEP * (loop - 1));
  },

  /** Nhịp ném đồ: nhanh hơn 10% mỗi vòng, tối thiểu 1,5s */
  throwIntervalForLoop(loop: number): number {
    return Math.max(ENDLESS.THROW_MIN_SEC, ENDLESS.THROW_BASE_SEC * Math.pow(ENDLESS.THROW_DECAY, loop - 1));
  },

  /** Tỉ lệ chọn segment độ khó 3 theo vòng */
  hardRatioForLoop(loop: number): number {
    return Math.min(ENDLESS.HARD_RATIO_MAX, ENDLESS.HARD_RATIO_BASE + ENDLESS.HARD_RATIO_STEP * (loop - 1));
  },

  /** Biome phố thường theo số khối đã sinh */
  biomeForSegment(spawnedCount: number): Biome {
    return Math.floor(spawnedCount / ENDLESS.BIOME_SWITCH_SEGMENTS) % 2 === 0 ? 'city' : 'residential';
  },
};

/**
 * Chế độ Endless: áp dụng cấp nâng cấp từ cửa hàng; không có Phase 3.
 * Mỗi khối 4 segment (hoặc khi sang vòng mới) luân phiên ngẫu nhiên giữa phố thường
 * và các địa danh TP.HCM (Cầu Ba Son, Hầm Thủ Thiêm, Chợ Bến Thành) với luật chơi nhẹ riêng.
 */
export class EndlessMode implements ModeStrategy {
  readonly kind = 'endless' as const;

  private readonly phase: PhaseSystem;
  private spawnedSegments = 0;
  /** Pha mà các segment đang sinh phía trước thuộc về (đi trước pha thật 1 đoạn đường trống) */
  private plannedPhase: 1 | 2 = 1;
  /** Khu vực đường hiện tại đang sinh (có thể là địa danh TP.HCM) */
  private currentZone: RoadBiome = 'city';
  /** Số segment còn lại của khu vực hiện tại trước khi đổi ngẫu nhiên */
  private zoneRemaining: number = SAIGON.ZONE_SEGMENTS;
  /** Ghi nhớ địa danh TP.HCM gần nhất để không lặp liền 2 khối giống nhau */
  private lastSaigonZone: SaigonZone | null = null;
  /** Ghi nhớ vòng gần nhất để tự đổi địa danh khi sang vòng mới */
  private lastLoop = 1;

  constructor(phase: PhaseSystem) {
    this.phase = phase;
  }

  getBuffUpgradeLevel(buff: BuffType): number {
    return UpgradeSystem.level(buff);
  }

  reset(): void {
    this.spawnedSegments = 0;
    this.plannedPhase = 1;
    this.currentZone = 'city';
    // 2 segment mở đầu chạy phố thường cho quen nhịp → sau đó vào ngay địa danh TP.HCM ngẫu nhiên!
    this.zoneRemaining = 2;
    this.lastSaigonZone = null;
    this.lastLoop = 1;
    this.phase.reset('endless');
  }

  /** Debug nhảy vòng: các segment sinh tiếp theo đúng pha hiện tại */
  syncPlan(): void {
    this.plannedPhase = this.phase.currentPhase === 2 ? 2 : 1;
    this.lastLoop = this.phase.loop;
  }

  /** Debug: ép chuyển ngay sang 1 địa danh TP.HCM cụ thể ở các segment kế tiếp */
  debugForceZone(zone: SaigonZone): void {
    this.currentZone = zone;
    this.zoneRemaining = SAIGON.ZONE_SEGMENTS;
    this.lastSaigonZone = zone;
  }

  private pickNextZone(rng: { next: () => number }, forceSaigon = false): RoadBiome {
    // Luân phiên phố thường ↔ địa danh TP.HCM ngẫu nhiên (không bao giờ ghép 2 địa danh đặc biệt sát nhau trừ khi ép debug)
    const wantSaigon = forceSaigon || !isSaigonZone(this.currentZone);
    if (wantSaigon) {
      const choices = SAIGON_ZONES.filter((z) => z !== this.lastSaigonZone);
      const picked = choices[Math.floor(rng.next() * choices.length)] ?? SAIGON_ZONES[0];
      this.lastSaigonZone = picked;
      return picked;
    }
    return rng.next() < 0.5 ? 'city' : 'residential';
  }

  private filterPoolForZone(all: readonly SegmentData[], zone: RoadBiome): readonly SegmentData[] {
    if (zone === 'thuthiem') {
      const safe = all.filter((s) => !s.obstacles.some((o) => OBSTACLES[o.type].avoid === 'ramp' || TUNNEL_BANNED.has(o.type)));
      return safe.length > 0 ? safe : all;
    }
    if (zone === 'bason') {
      const safe = all.filter((s) => !s.obstacles.some((o) => BRIDGE_BANNED.has(o.type)));
      return safe.length > 0 ? safe : all;
    }
    return all;
  }

  /**
   * Chọn segment kế. Gần hết pha hiện tại thì chèn 1 đoạn đường trống: người chơi chạy tới giữa đoạn
   * này mới đổi pha (Game gọi advanceEndless), các segment sau nó đã sinh sẵn theo pha mới → không còn
   * cảnh xoá map rồi sinh lại.
   */
  readonly segmentPicker: SegmentPicker = (ctx) => {
    const loop = this.phase.loop;
    // Sang vòng mới hoặc hết khối 4 segment → đổi khu vực ngẫu nhiên
    if (loop !== this.lastLoop) {
      this.lastLoop = loop;
      this.currentZone = this.pickNextZone(ctx.rng, true);
      this.zoneRemaining = SAIGON.ZONE_SEGMENTS;
    } else if (this.zoneRemaining <= 0) {
      this.currentZone = this.pickNextZone(ctx.rng, false);
      this.zoneRemaining = SAIGON.ZONE_SEGMENTS;
    }

    const zone = this.currentZone;
    const segmentBiome: Biome = zone === 'residential' ? 'residential' : 'city';
    const pool = this.filterPoolForZone(ctx.allSegments, zone);
    // 2 segment đầu vòng 1 luôn dễ để làm quen
    const early = loop === 1 && this.spawnedSegments < 2;
    const diffs = early ? [1] : ctx.rng.next() < EndlessBalance.hardRatioForLoop(loop) ? [3] : [1, 2];
    const data = pickSegment(pool, segmentBiome, diffs, ctx.recentIds, ctx.rng);

    if (this.plannedPhase === this.phase.currentPhase) {
      // Segment này chạy xong sau thời điểm hết pha → thay bằng đoạn trống chuyển pha
      const speed = Math.max(1, this.phase.currentSpeed);
      const endEta = (ctx.playerZ - (ctx.nextSpawnZ - data.length)) / speed;
      if (endEta > this.phase.remaining) {
        this.plannedPhase = this.plannedPhase === 1 ? 2 : 1;
        return { kind: 'breather', length: Math.max(ENDLESS.BREATHER_MIN_LEN, speed * ENDLESS.BREATHER_SEC) };
      }
    }

    this.spawnedSegments += 1;
    this.zoneRemaining -= 1;
    const close = this.plannedPhase === 2;
    const baseKeep = close ? PHASE_2.VEHICLE_KEEP_RATIO : 1;
    const vehicleKeepRatio = zone === 'bason' ? Math.min(baseKeep, SAIGON.BASON_VEHICLE_KEEP_RATIO) : baseKeep;
    return {
      kind: 'segment',
      data,
      roadBiome: zone,
      vehicleKeepRatio,
      bonusMoneyRows: zone === 'benthanh' ? SAIGON.BENTHANH_BONUS_MONEY_ROWS : 0,
      oncoming: close,
      // Áp sát: chỉ còn đồ cướp ném (giữ vật cản chui + xe ngã tư như Casual P2)
      suppressObstacles: close,
    };
  };
}
