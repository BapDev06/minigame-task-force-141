import type { Biome, BuffType } from '../config';
import type { SegmentPicker } from '../world/SegmentManager';
import type { SegmentData } from '../world/SegmentSchema';
import type { GameMode } from '../systems/UpgradeSystem';

/**
 * Hợp đồng chung của 1 chế độ chơi (Casual / Endless).
 * Mỗi chế độ tự quyết định cách chọn segment và cấp nâng cấp buff;
 * PhaseSystem chỉ lo đồng hồ, tốc độ và khoảng cách.
 */
export interface ModeStrategy {
  readonly kind: GameMode;
  /** Đặt lại trạng thái riêng của chế độ (và PhaseSystem) khi bắt đầu ván mới */
  reset(): void;
  /** Hàm chọn segment kế tiếp cho SegmentManager */
  readonly segmentPicker: SegmentPicker;
  /** Cấp nâng cấp áp dụng cho buff (Casual luôn 0) */
  getBuffUpgradeLevel(buff: BuffType): number;
}

/** Chọn segment theo biome + độ khó, tránh lặp các segment gần nhất */
export function pickSegment(
  all: readonly SegmentData[],
  biome: Biome,
  allowedDiffs: readonly number[],
  recentIds: readonly string[],
  rng: { pick: <T>(arr: readonly T[]) => T },
): SegmentData {
  let pool = all.filter((s) => s.biome === biome && allowedDiffs.includes(s.difficulty));
  if (pool.length === 0) pool = all.filter((s) => s.biome === biome);
  if (pool.length === 0) pool = [...all];

  const notRecent = pool.filter((s) => !recentIds.includes(s.id));
  if (notRecent.length > 0) return rng.pick(notRecent);

  const lastId = recentIds[recentIds.length - 1];
  const notLast = pool.filter((s) => s.id !== lastId);
  return rng.pick(notLast.length > 0 ? notLast : pool);
}
