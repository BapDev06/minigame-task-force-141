import { ENDLESS, PHASE_2, type Biome, type BuffType } from '../config';
import type { PhaseSystem } from '../systems/PhaseSystem';
import { UpgradeSystem } from '../systems/UpgradeSystem';
import type { SegmentPicker } from '../world/SegmentManager';
import { pickSegment, type ModeStrategy } from './ModeStrategy';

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

  /** Biome theo số segment đã sinh: đổi mỗi 4 segment */
  biomeForSegment(spawnedCount: number): Biome {
    return Math.floor(spawnedCount / ENDLESS.BIOME_SWITCH_SEGMENTS) % 2 === 0 ? 'city' : 'residential';
  },
};

/**
 * Chế độ Endless: áp dụng cấp nâng cấp từ cửa hàng; không có Phase 3.
 * Segment: đổi biome mỗi 4 segment, không lặp 3 segment gần nhất,
 * tỉ lệ độ khó 3 tăng theo vòng; pha Áp sát giảm 50% xe cộ.
 */
export class EndlessMode implements ModeStrategy {
  readonly kind = 'endless' as const;

  private readonly phase: PhaseSystem;
  private spawnedSegments = 0;

  constructor(phase: PhaseSystem) {
    this.phase = phase;
  }

  getBuffUpgradeLevel(buff: BuffType): number {
    return UpgradeSystem.level(buff);
  }

  reset(): void {
    this.spawnedSegments = 0;
    this.phase.reset('endless');
  }

  readonly segmentPicker: SegmentPicker = (ctx) => {
    const biome = EndlessBalance.biomeForSegment(this.spawnedSegments);
    this.spawnedSegments += 1;

    const loop = this.phase.loop;
    // 2 segment đầu vòng 1 luôn dễ để làm quen
    const early = loop === 1 && this.spawnedSegments <= 2;
    const diffs = early ? [1] : ctx.rng.next() < EndlessBalance.hardRatioForLoop(loop) ? [3] : [1, 2];

    return {
      kind: 'segment',
      data: pickSegment(ctx.allSegments, biome, diffs, ctx.recentIds, ctx.rng),
      vehicleKeepRatio: this.phase.currentPhase === 2 ? PHASE_2.VEHICLE_KEEP_RATIO : 1,
      oncoming: this.phase.currentPhase === 2,
    };
  };
}
