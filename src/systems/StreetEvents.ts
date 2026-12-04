import { PHASE_2 } from '../config';
import type { Rng } from '../core/Rng';
import type { LaneIndex } from '../world/LaneSystem';
import type { SegmentManager } from '../world/SegmentManager';

export interface StreetEvent {
  kind: 'wreck' | 'crosser';
  /** Làn bị chặn */
  lanes: LaneIndex[];
  /** Vị trí (gần đúng) chỗ bị chặn — để đặt biển cảnh báo */
  z: number;
}

/**
 * Sự kiện đường phố ở pha ném đồ (Casual Phase 2 / Endless Áp sát), xen giữa các đợt ném:
 * - Xe ngược chiều: cướp ném bom trúng xe đang lao tới → xe mất lái xoay ngang chặn 2 làn, chừa 1 làn.
 * - Người dân sang đường: đứng chờ ở lề rồi bước ra chặn làn sát lề (tận dụng cơ chế người đi bộ cũ).
 */
export class StreetEvents {
  private timer: number = PHASE_2.WRECK_FIRST_SEC;

  reset(): void {
    this.timer = PHASE_2.WRECK_FIRST_SEC;
  }

  /** Lùi lần kế tiếp ít nhất `sec` giây (nhường chỗ cho sự kiện khác) */
  holdOff(sec: number): void {
    this.timer = Math.max(this.timer, sec);
  }

  update(dt: number, canAct: boolean, playerLane: LaneIndex, playerZ: number, speed: number, rng: Rng, segments: SegmentManager): StreetEvent | null {
    if (!canAct) return null;
    this.timer -= dt;
    if (this.timer > 0) return null;
    this.timer = rng.range(PHASE_2.WRECK_INTERVAL_MIN, PHASE_2.WRECK_INTERVAL_MAX);
    const lead = Math.max(14, speed) * PHASE_2.WRECK_LEAD_SEC;

    // Vật cản map quanh chỗ sự kiện: phải chừa được ≥ 1 làn sạch
    const busy = segments.busyLanes(playerZ - lead + 30, playerZ - lead - 30);
    if (rng.next() < PHASE_2.STREET_CROSSER_CHANCE) {
      // Người bước ra làn sát lề phía mình (ưu tiên làn người chơi đang đứng nếu đó là làn lề)
      const lane: LaneIndex = playerLane === 1 ? (rng.next() < 0.5 ? 0 : 2) : playerLane;
      if (busy.filter((b, l) => !b && l !== lane).length === 0) return null;
      const count = rng.next() < PHASE_2.CROSSER_PAIR_CHANCE ? 2 : 1;
      segments.spawnCrosser(lane, playerZ - lead, lane === 0 ? 'left' : 'right', count);
      return { kind: 'crosser', lanes: [lane], z: playerZ - lead };
    }

    // Cặp làn bị chặn luôn chứa làn người chơi đang đứng
    const pairs: LaneIndex[][] = [
      [0, 1],
      [1, 2],
    ];
    // Làn còn lại (không bị xe chặn) phải sạch vật cản map
    const ok = pairs.filter((p) => !busy[([0, 1, 2] as LaneIndex[]).find((l) => !p.includes(l)) ?? 0]);
    if (ok.length === 0) return null;
    const mine = ok.filter((p) => p.includes(playerLane));
    const lanes = rng.pick(mine.length > 0 ? mine : ok);
    const z = playerZ - lead;
    segments.spawnDynamicObstacle('wreck', lanes, z, false, -1, 0, true);
    const travel = PHASE_2.WRECK_ONCOMING_SPEED * (PHASE_2.WRECK_DRIVE_SEC + PHASE_2.WRECK_SPIN_SEC / 4);
    return { kind: 'wreck', lanes, z: z + travel };
  }
}
