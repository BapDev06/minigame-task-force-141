import { PHASE_1, PHASE_2, PHASE_3, type Biome, type BuffType } from '../config';
import type { PhaseSystem } from '../systems/PhaseSystem';
import type { SegmentPicker } from '../world/SegmentManager';
import { pickSegment, type ModeStrategy } from './ModeStrategy';

/**
 * Công thức cân bằng Casual 190s (hàm thuần, PhaseSystem dùng):
 * P1 Truy đuổi 120s → P2 Áp sát 60s → P3 Hạ gục 10s.
 */
export const CasualBalance = {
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

/**
 * Chế độ Casual: luôn dùng buff cấp 0 để mọi người chơi công bằng.
 * Segment: P1 0–60s city (1→2) → cổng chào → 60–120s residential (2→3);
 * P2 xen kẽ biome mỗi 2 segment, giảm 50% xe cộ; P3 đường đê trống.
 */
export class CasualMode implements ModeStrategy {
  readonly kind = 'casual' as const;

  private readonly phase: PhaseSystem;
  private readonly getPlayerZ: () => number;
  private gateSpawned = false;
  private phase2SpawnedSegments = 0;
  private lastPhase: 1 | 2 | 3 = 1;

  constructor(phase: PhaseSystem, getPlayerZ: () => number) {
    this.phase = phase;
    this.getPlayerZ = getPlayerZ;
  }

  getBuffUpgradeLevel(buff: BuffType): number {
    void buff;
    return 0;
  }

  reset(): void {
    this.gateSpawned = false;
    this.phase2SpawnedSegments = 0;
    this.lastPhase = 1;
    this.phase.reset('casual');
  }

  readonly segmentPicker: SegmentPicker = (ctx) => {
    const current = this.phase.currentPhase;
    // Sang phase mới (kể cả phím debug) → đếm lại từ đầu
    if (current !== this.lastPhase) {
      this.lastPhase = current;
      if (current === 1) this.gateSpawned = false;
      if (current === 2) this.phase2SpawnedSegments = 0;
    }

    if (current === 3) return { kind: 'emptyDyke' };

    if (current === 2) {
      const biome: Biome = Math.floor(this.phase2SpawnedSegments / 2) % 2 === 0 ? 'city' : 'residential';
      this.phase2SpawnedSegments += 1;
      return {
        kind: 'segment',
        data: pickSegment(ctx.allSegments, biome, [1, 2, 3], ctx.recentIds, ctx.rng),
        vehicleKeepRatio: PHASE_2.VEHICLE_KEEP_RATIO,
        // Áp sát: xe cộ chạy ngược chiều lao tới (tăng độ khó)
        oncoming: true,
      };
    }

    // Phase 1: ước tính thời điểm sớm nhất người chơi tới segment (theo tốc độ tối đa)
    const distAhead = Math.max(0, this.getPlayerZ() - ctx.nextSpawnZ);
    const earliestArrivalSec = this.phase.elapsed + distAhead / PHASE_1.END_SPEED;

    if (!this.gateSpawned && earliestArrivalSec >= PHASE_1.BIOME_SWITCH_TIME) {
      this.gateSpawned = true;
      return { kind: 'transitionGate', toBiome: 'residential' };
    }
    if (!this.gateSpawned) {
      const diffs = earliestArrivalSec < 30 ? [1] : [1, 2];
      return { kind: 'segment', data: pickSegment(ctx.allSegments, 'city', diffs, ctx.recentIds, ctx.rng) };
    }
    const diffs = earliestArrivalSec < 90 ? [2] : [2, 3];
    return { kind: 'segment', data: pickSegment(ctx.allSegments, 'residential', diffs, ctx.recentIds, ctx.rng) };
  };
}
