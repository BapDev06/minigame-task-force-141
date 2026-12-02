import { PHASE_1, PHASE_2, type Biome, type BuffType } from '../config';
import type { PhaseSystem } from '../systems/PhaseSystem';
import type { SegmentPicker } from '../world/SegmentManager';
import type { SegmentData } from '../world/SegmentSchema';

/**
 * Chế độ Casual (190s cố định: 120s Truy đuổi + 60s Áp sát + 10s Hạ gục).
 * Luật GDD: luôn dùng buff ở cấp 0 (mức gốc) để mọi người chơi công bằng.
 */
export class CasualMode {
  readonly kind = 'casual' as const;

  private readonly phase: PhaseSystem;
  private gateSpawned = false;
  private phase2SpawnedSegments = 0;

  constructor(phase: PhaseSystem) {
    this.phase = phase;
  }

  /** Casual luôn dùng cấp 0 cho mọi buff */
  getBuffUpgradeLevel(_buff: BuffType): number {
    void _buff;
    return 0;
  }

  reset(): void {
    this.gateSpawned = false;
    this.phase2SpawnedSegments = 0;
    this.phase.reset('casual');
  }

  createSegmentPicker(getPlayerZ: () => number): SegmentPicker {
    return (ctx) => {
      const currentPhase = this.phase.currentPhase;
      if (currentPhase === 3) {
        return { kind: 'emptyDyke' };
      }

      if (currentPhase === 2) {
        const biome: Biome =
          Math.floor(this.phase2SpawnedSegments / 2) % 2 === 0 ? 'city' : 'residential';
        this.phase2SpawnedSegments += 1;
        return {
          kind: 'segment',
          data: pickSegment(ctx.allSegments, biome, [1, 2, 3], ctx.recentIds, ctx.rng),
          vehicleKeepRatio: PHASE_2.VEHICLE_KEEP_RATIO,
        };
      }

      // Phase 1: 0–60s city (1→2), cổng chào chuyển khu vực, 60–120s residential (2→3)
      const distAhead = Math.max(0, getPlayerZ() - ctx.nextSpawnZ);
      const earliestArrivalSec = this.phase.elapsed + distAhead / PHASE_1.END_SPEED;

      if (!this.gateSpawned && earliestArrivalSec >= PHASE_1.BIOME_SWITCH_TIME) {
        this.gateSpawned = true;
        return { kind: 'transitionGate', toBiome: 'residential' };
      }

      if (!this.gateSpawned) {
        const allowedDiffs = earliestArrivalSec < 30 ? [1] : [1, 2];
        return {
          kind: 'segment',
          data: pickSegment(ctx.allSegments, 'city', allowedDiffs, ctx.recentIds, ctx.rng),
        };
      }

      const allowedDiffs = earliestArrivalSec < 90 ? [2] : [2, 3];
      return {
        kind: 'segment',
        data: pickSegment(ctx.allSegments, 'residential', allowedDiffs, ctx.recentIds, ctx.rng),
      };
    };
  }
}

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
