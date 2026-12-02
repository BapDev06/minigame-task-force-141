import { ENDLESS, PHASE_2, type Biome, type BuffType } from '../config';
import type { PhaseSystem } from '../systems/PhaseSystem';
import { UpgradeSystem } from '../systems/UpgradeSystem';
import type { SegmentPicker } from '../world/SegmentManager';
import { pickSegment } from './CasualMode';

/**
 * Chế độ Endless vô tận:
 * - Mỗi vòng: Truy đuổi 60s → Áp sát 30s → sang vòng mới (không có Phase 3).
 * - Tốc độ: 16 m/s + 2 m/s mỗi vòng, trần 40 m/s (từ vòng 13).
 * - Đổi biome mỗi 4 segment, không lặp 3 segment gần nhất, tỉ lệ độ khó 3 tăng theo vòng.
 * - Áp dụng toàn bộ cấp nâng cấp buff (CSGT, Khiên CSCĐ có hạn 20s+cấp, Máy hút bụi).
 */
export class EndlessMode {
  readonly kind = 'endless' as const;

  private readonly phase: PhaseSystem;
  private spawnedSegments = 0;

  constructor(phase: PhaseSystem) {
    this.phase = phase;
  }

  /** Endless áp dụng cấp nâng cấp từ cửa hàng */
  getBuffUpgradeLevel(buff: BuffType): number {
    return UpgradeSystem.getLevel(buff);
  }

  reset(): void {
    this.spawnedSegments = 0;
    this.phase.reset('endless');
  }

  createSegmentPicker(): SegmentPicker {
    return (ctx) => {
      // Đổi biome mỗi 4 segment
      const biome: Biome =
        Math.floor(this.spawnedSegments / ENDLESS.SEGMENTS_PER_BIOME) % 2 === 0
          ? 'city'
          : 'residential';
      this.spawnedSegments += 1;

      const round = this.phase.round;
      // Tỉ lệ chọn độ khó 3 tăng dần theo số vòng: vòng 1 = 10%, tăng +12%/vòng, tối đa 70%
      const hardChance = Math.min(0.7, 0.1 + (round - 1) * 0.12);
      const roll = ctx.rng.next();

      let allowedDiffs: number[];
      if (roll < hardChance) {
        allowedDiffs = [3, 2];
      } else if (round === 1) {
        allowedDiffs = [1, 2];
      } else {
        allowedDiffs = [2, 1, 3];
      }

      const data = pickSegment(ctx.allSegments, biome, allowedDiffs, ctx.recentIds, ctx.rng);
      // Ở pha Áp sát (Phase 2 của vòng) giảm 50% xe cộ để nhường chỗ cho đồ cướp ném
      const vehicleKeepRatio = this.phase.currentPhase === 2 ? PHASE_2.VEHICLE_KEEP_RATIO : 1;

      return { kind: 'segment', data, vehicleKeepRatio };
    };
  }
}
