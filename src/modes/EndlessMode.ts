import { ENDLESS } from '../config';

/**
 * Công thức cân bằng của chế độ Endless (vòng = Truy đuổi 60s + Áp sát 30s, lặp vô tận).
 * Tách riêng thành hàm thuần để dễ kiểm tra và chỉnh.
 */
export const EndlessMode = {
  /** Tốc độ nền của vòng (bắt đầu từ vòng 1): 16 m/s, +2 mỗi vòng, trần 40 */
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
  biomeForSegment(spawnedCount: number): 'city' | 'residential' {
    return Math.floor(spawnedCount / ENDLESS.BIOME_SWITCH_SEGMENTS) % 2 === 0 ? 'city' : 'residential';
  },
};
