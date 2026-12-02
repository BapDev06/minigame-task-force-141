import { DROP, OBSTACLES, ROAD, type ObstacleType } from '../config';
import type { Rng } from '../core/Rng';
import type { LaneIndex } from '../world/LaneSystem';
import type { SegmentManager } from '../world/SegmentManager';
import type { HazardKind } from './HazardWarning';

interface SabotageAction {
  type: ObstacleType;
  /** Các bộ làn có thể chặn (luôn né được vì là vật nhảy / chui) */
  lanes: readonly (readonly LaneIndex[])[];
  weight: number;
}

const ACTIONS: readonly SabotageAction[] = [
  { type: 'fallenPole', lanes: [[0, 1], [1, 2], [0, 1, 2]], weight: 3 },
  { type: 'brokenPole', lanes: [[0, 1], [1, 2], [0, 1, 2]], weight: 3 },
  { type: 'fallenBillboard', lanes: [[0, 1], [1, 2], [0, 1, 2]], weight: 2 },
  { type: 'scaffoldDebris', lanes: [[0, 1], [1, 2], [0, 1, 2]], weight: 2 },
  { type: 'barrels', lanes: [[0, 1], [1, 2]], weight: 1 },
];

export interface SabotageEvent {
  /** 'warn': dấu chấm than nháy tại chỗ, 'drop': vật đổ xuống thật */
  phase: 'warn' | 'drop';
  type: ObstacleType;
  lanes: LaneIndex[];
  z: number;
  /** Phía công trình bị phá: -1 lề trái, 1 lề phải */
  side: -1 | 1;
  /** Vị trí điểm va chạm (mép đường) để phát mảnh vỡ */
  impactX: number;
  hazard: HazardKind;
}

/**
 * Tên cướp "báo" khi truy đuổi: tông sập cột điện, biển quảng cáo, giàn giáo công trình,
 * hất đổ thùng phuy chắn đường phía sau. Vật đổ từ lề xuống (thấy rõ quá trình đổ)
 * và luôn có biển cảnh báo NHẢY / CHUI trên làn bị chặn.
 */
export class ThiefSabotage {
  private timer: number = DROP.START_SEC;
  /** Vụ phá đã báo trước, chờ đổ */
  private pending: (SabotageEvent & { delay: number }) | null = null;

  reset(): void {
    this.timer = DROP.START_SEC;
    this.pending = null;
  }

  /** Trả về sự kiện phá hoại nếu vừa xảy ra trong bước này */
  update(
    dt: number,
    canAct: boolean,
    playerZ: number,
    speed: number,
    rng: Rng,
    segments: SegmentManager,
  ): SabotageEvent | null {
    // Vụ đã báo trước: đếm lùi rồi đổ thật (kể cả khi pha vừa đổi, vì dấu cảnh báo đã hiện)
    if (this.pending) {
      this.pending.delay -= dt;
      if (this.pending.delay > 0) return null;
      const ev = this.pending;
      this.pending = null;
      return { ...ev, phase: 'drop' };
    }
    if (!canAct) return null;
    this.timer -= dt;
    if (this.timer > 0) return null;
    this.timer = rng.range(DROP.INTERVAL_MIN, DROP.INTERVAL_MAX);

    // Rơi trước mặt ~1,5 giây để kịp thấy vật đổ và phản ứng
    const z = playerZ - Math.max(40, speed * (1.5 + DROP.WARN_LEAD_SEC));
    if (!segments.isAreaClear(z, DROP.CLEAR_RADIUS)) return null;

    const action = this.pickWeighted(rng);
    const lanes = [...rng.pick(action.lanes)];
    const side: -1 | 1 = rng.next() < 0.5 ? -1 : 1;
    const avoid = OBSTACLES[action.type].avoid;
    const ev: SabotageEvent = {
      phase: 'warn',
      type: action.type,
      lanes,
      z,
      side,
      impactX: side * (ROAD.WIDTH / 2 + 1.2),
      hazard: avoid === 'jump' ? 'jump' : avoid === 'slide' ? 'duck' : 'lane',
    };
    this.pending = { ...ev, delay: DROP.WARN_LEAD_SEC };
    // Công trình hiện ngay ở lề, chao đảo trong lúc cảnh báo rồi mới đổ xuống (thấy rõ quá trình đổ)
    segments.spawnDynamicObstacle(ev.type, ev.lanes, ev.z, true, ev.side, DROP.WARN_LEAD_SEC);
    return ev;
  }

  private pickWeighted(rng: Rng): SabotageAction {
    const total = ACTIONS.reduce((s, a) => s + a.weight, 0);
    let r = rng.next() * total;
    for (const a of ACTIONS) {
      r -= a.weight;
      if (r <= 0) return a;
    }
    return ACTIONS[0];
  }
}
