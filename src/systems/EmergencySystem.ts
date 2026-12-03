import { EMERGENCY, OBSTACLES } from '../config';
import type { Rng } from '../core/Rng';
import type { LaneIndex } from '../world/LaneSystem';
import type { SegmentManager } from '../world/SegmentManager';

export interface EmergencyEvent {
  type: 'ambulance' | 'fireTruck';
  lane: LaneIndex;
}

/**
 * Xe cấp cứu / cứu hoả hú còi lao NGƯỢC CHIỀU tốc độ cao.
 * Tính khoảng né: xe sinh cách người chơi (tốc độ mình + tốc độ xe) × WARN_SEC, nên từ lúc nghe còi + thấy
 * biển cảnh báo luôn còn đúng WARN_SEC giây. Chỉ chọn làn mà suốt quãng đường xe chạy không có vật cản
 * (xe không đi xuyên vật khác) và còn ít nhất 1 làn khác trống cho người chơi né sang.
 */
export class EmergencySystem {
  private timer: number = EMERGENCY.FIRST_SEC;

  reset(): void {
    this.timer = EMERGENCY.FIRST_SEC;
  }

  update(dt: number, canAct: boolean, playerLane: LaneIndex, playerZ: number, speed: number, rng: Rng, segments: SegmentManager): EmergencyEvent | null {
    if (!canAct) return null;
    this.timer -= dt;
    if (this.timer > 0) return null;

    const type = rng.next() < EMERGENCY.FIRE_CHANCE ? 'fireTruck' : 'ambulance';
    const len = OBSTACLES[type].length;
    const dist = (Math.max(10, speed) + EMERGENCY.SPEED) * EMERGENCY.WARN_SEC + len;
    const spawnZ = playerZ - dist;
    // Làn bận suốt từ ngay trước mặt tới chỗ sinh xe
    const busy = segments.busyLanes(playerZ - 2, spawnZ - len);
    const free = ([0, 1, 2] as LaneIndex[]).filter((l) => !busy[l]);
    // Làn xe chạy phải trống, và còn ≥ 1 làn trống khác để né
    const candidates = free.filter((l) => free.some((o) => o !== l));
    if (candidates.length === 0) {
      this.timer = EMERGENCY.RETRY_SEC;
      return null;
    }
    this.timer = rng.range(EMERGENCY.INTERVAL_MIN, EMERGENCY.INTERVAL_MAX);
    // Ưu tiên lao thẳng vào làn người chơi cho có cảm giác phải né
    const lane = candidates.includes(playerLane) ? playerLane : rng.pick(candidates);
    segments.spawnRushVehicle(type, lane, spawnZ, EMERGENCY.SPEED);
    return { type, lane };
  }
}
