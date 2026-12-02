import { PHASE_1, PHASE_2, PHASE_3 } from '../config';

/**
 * Thông số luồng Casual 190s: P1 Truy đuổi 120s → P2 Áp sát 60s → P3 Hạ gục 10s.
 * Cutscene và sự kiện thoại dừng đồng hồ.
 */
export const CasualMode = {
  TOTAL_SEC: PHASE_1.DURATION + PHASE_2.DURATION + PHASE_3.DURATION,

  durationOf(phase: 1 | 2 | 3): number {
    if (phase === 1) return PHASE_1.DURATION;
    if (phase === 2) return PHASE_2.DURATION;
    return PHASE_3.DURATION;
  },

  /** Tốc độ Phase 1 tăng theo bậc mỗi 15s: 14 → 26 m/s */
  phase1Speed(elapsed: number): number {
    const totalSteps = Math.floor(PHASE_1.DURATION / PHASE_1.SPEED_STEP_INTERVAL) - 1;
    const step = Math.min(totalSteps, Math.floor(elapsed / PHASE_1.SPEED_STEP_INTERVAL));
    const ratio = totalSteps > 0 ? step / totalSteps : 1;
    return PHASE_1.START_SPEED + (PHASE_1.END_SPEED - PHASE_1.START_SPEED) * ratio;
  },

  /** Nhịp ném Phase 2: 4s trong 30s đầu, 2,5s về sau */
  throwInterval(phase2Elapsed: number): number {
    return phase2Elapsed < 30 ? PHASE_2.THROW_INTERVAL_EARLY : PHASE_2.THROW_INTERVAL_LATE;
  },
};
