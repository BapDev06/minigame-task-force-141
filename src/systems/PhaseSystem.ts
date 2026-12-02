import { PHASE_1, PHASE_2, PHASE_3 } from '../config';
import type { EventBus } from '../core/EventBus';
import type { LaneIndex } from '../world/LaneSystem';
import type { SegmentPicker } from '../world/SegmentManager';
import type { SegmentData } from '../world/SegmentSchema';

export type CasualPhase = 1 | 2 | 3;

/**
 * Hệ thống điều phối trọn vòng 3 Phase (190s) của chế độ Casual:
 * - Phase 1 (120s): Truy đuổi, 14→26 m/s, gap 150→≥30m, nghỉ mệt 45s & 90s, city→cổng chào→residential
 * - Phase 2 (60s): Áp sát, tốc cố định 28 m/s, gap 12–20m, xen kẽ biome mỗi 2 segment, giảm 50% xe cộ
 * - Phase 3 (10s): Hạ gục trên đường đê không vật cản, bấm liên tục 30 nấc (ngừng bấm tụt 2 nấc/s)
 */
export class PhaseSystem {
  private readonly events: EventBus;

  private _phase: CasualPhase = 1;
  private _elapsed = 0;
  private _totalGameplayElapsed = 0;
  private _clockPaused = false;
  private _ended = false;
  private _gap: number = PHASE_1.GAP_INITIAL;

  // Phase 1: nghỉ mệt ở giây 45 và 90 + cổng chào
  private nextRestIndex = 0;
  private _isThiefResting = false;
  private restTimer = 0;
  private postRestBoostTimer = 0;
  private gateSpawned = false;

  // Phase 2: đếm segment để xen kẽ biome mỗi 2 segment
  private phase2SpawnedSegments = 0;

  // Phase 3: thanh húc 0..30 nấc
  private _mashCount = 0;
  private mashIdleTimer = 0;

  constructor(events: EventBus) {
    this.events = events;
  }

  get currentPhase(): CasualPhase {
    return this._phase;
  }

  get elapsed(): number {
    return this._elapsed;
  }

  get totalGameplayElapsed(): number {
    return this._totalGameplayElapsed;
  }

  get duration(): number {
    if (this._phase === 1) return PHASE_1.DURATION;
    if (this._phase === 2) return PHASE_2.DURATION;
    return PHASE_3.DURATION;
  }

  get remaining(): number {
    return Math.max(0, this.duration - this._elapsed);
  }

  get gap(): number {
    return this._gap;
  }

  get isThiefResting(): boolean {
    return this._isThiefResting;
  }

  get clockPaused(): boolean {
    return this._clockPaused;
  }

  get ended(): boolean {
    return this._ended;
  }

  get mashCount(): number {
    return this._mashCount;
  }

  get mashRatio(): number {
    return Math.max(0, Math.min(1, this._mashCount / PHASE_3.TARGET_TAPS));
  }

  get phaseLabel(): string {
    return `PHASE ${this._phase}`;
  }

  /** Tốc độ nền hiện tại theo từng Phase */
  get currentSpeed(): number {
    if (this._phase === 1) {
      const totalSteps = Math.floor(PHASE_1.DURATION / PHASE_1.SPEED_STEP_INTERVAL) - 1;
      const step = Math.min(totalSteps, Math.floor(this._elapsed / PHASE_1.SPEED_STEP_INTERVAL));
      const ratio = totalSteps > 0 ? step / totalSteps : 1;
      return PHASE_1.START_SPEED + (PHASE_1.END_SPEED - PHASE_1.START_SPEED) * ratio;
    }
    if (this._phase === 2) {
      return PHASE_2.SPEED;
    }
    return PHASE_3.SPEED;
  }

  pauseClock(): void {
    this._clockPaused = true;
  }

  resumeClock(): void {
    this._clockPaused = false;
  }

  /** Chuyển sang Phase 1 / 2 / 3 (dùng cả cho luồng Casual và phím debug 1/2/3) */
  startPhase(phase: CasualPhase): void {
    this._phase = phase;
    this._elapsed = 0;
    this._ended = false;
    this._isThiefResting = false;
    this.restTimer = 0;
    this.postRestBoostTimer = 0;

    if (phase === 1) {
      this._gap = PHASE_1.GAP_INITIAL;
      this.nextRestIndex = 0;
      this.gateSpawned = false;
    } else if (phase === 2) {
      this._gap = 16;
      this.phase2SpawnedSegments = 0;
    } else {
      // Phase 3: sát đuôi cướp, xe nhích lên húc theo % thanh
      this._gap = 6;
      this._mashCount = 0;
      this.mashIdleTimer = 0;
    }
  }

  /** Ghi nhận 1 lần bấm liên tục ở Phase 3 (+1 nấc, đủ 30 nấc = thắng ngay) */
  registerPhase3Tap(): void {
    if (this._phase !== 3 || this._ended || this._clockPaused) return;
    this._mashCount = Math.min(PHASE_3.TARGET_TAPS, this._mashCount + 1);
    this.mashIdleTimer = 0;

    if (this._mashCount >= PHASE_3.TARGET_TAPS) {
      this._ended = true;
      this.events.emit('phase3:win', { remainingSec: this.remaining });
    }
  }

  /**
   * Hàm chọn segment cho SegmentManager theo Phase hiện tại:
   * - Phase 1: 0–60s city (1→2), cổng chào, 60–120s residential (2→3)
   * - Phase 2: xen kẽ city/residential mỗi 2 segment, giảm 50% xe cộ
   * - Phase 3: đường đê trống không vật cản
   */
  createSegmentPicker(getPlayerZ: () => number): SegmentPicker {
    return (ctx) => {
      if (this._phase === 3) {
        return { kind: 'emptyDyke' };
      }

      if (this._phase === 2) {
        const biome = Math.floor(this.phase2SpawnedSegments / 2) % 2 === 0 ? 'city' : 'residential';
        this.phase2SpawnedSegments += 1;
        return {
          kind: 'segment',
          data: this.pickFromCatalog(ctx.allSegments, biome, [1, 2, 3], ctx.recentIds, ctx.rng),
          vehicleKeepRatio: PHASE_2.VEHICLE_KEEP_RATIO,
        };
      }

      // Phase 1
      const distAhead = Math.max(0, getPlayerZ() - ctx.nextSpawnZ);
      const earliestArrivalSec = this._elapsed + distAhead / PHASE_1.END_SPEED;

      if (!this.gateSpawned && earliestArrivalSec >= PHASE_1.BIOME_SWITCH_TIME) {
        this.gateSpawned = true;
        return { kind: 'transitionGate', toBiome: 'residential' };
      }

      if (!this.gateSpawned) {
        const allowedDiffs = earliestArrivalSec < 30 ? [1] : [1, 2];
        return {
          kind: 'segment',
          data: this.pickFromCatalog(ctx.allSegments, 'city', allowedDiffs, ctx.recentIds, ctx.rng),
        };
      }

      const allowedDiffs = earliestArrivalSec < 90 ? [2] : [2, 3];
      return {
        kind: 'segment',
        data: this.pickFromCatalog(
          ctx.allSegments,
          'residential',
          allowedDiffs,
          ctx.recentIds,
          ctx.rng,
        ),
      };
    };
  }

  private pickFromCatalog(
    all: readonly SegmentData[],
    biome: 'city' | 'residential',
    allowedDiffs: number[],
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

  update(dt: number, thiefLane: LaneIndex, extraGapCloseRate = 0): void {
    if (this._ended || this._clockPaused) return;

    this._elapsed += dt;
    this._totalGameplayElapsed += dt;

    if (this._phase === 1) {
      this.updatePhase1(dt, thiefLane, extraGapCloseRate);
    } else if (this._phase === 2) {
      this.updatePhase2();
    } else {
      this.updatePhase3(dt);
    }
  }

  private updatePhase1(dt: number, thiefLane: LaneIndex, extraGapCloseRate: number): void {
    if (
      !this._isThiefResting &&
      this.nextRestIndex < PHASE_1.REST_TIMES.length &&
      this._elapsed >= PHASE_1.REST_TIMES[this.nextRestIndex]
    ) {
      this._isThiefResting = true;
      this.restTimer = 0;
      this.postRestBoostTimer = 0;
      this.events.emit('thief:restStart', { index: this.nextRestIndex });
    }

    if (this._isThiefResting) {
      this.restTimer += dt;
      this._gap = Math.max(
        PHASE_1.GAP_MIN,
        this._gap - (this.currentSpeed + extraGapCloseRate) * dt,
      );

      if (this._gap <= PHASE_1.GAP_MIN || this.restTimer >= PHASE_1.REST_MAX_DURATION) {
        const finishedIndex = this.nextRestIndex;
        this.nextRestIndex += 1;
        this._isThiefResting = false;
        this.restTimer = 0;
        this.postRestBoostTimer = PHASE_1.POST_REST_BOOST_DURATION;
        this.events.emit('thief:restEnd', {
          index: finishedIndex,
          burstLane: thiefLane,
        });
      }
    } else if (extraGapCloseRate > 0) {
      this._gap = Math.max(PHASE_1.GAP_MIN, this._gap - extraGapCloseRate * dt);
    } else if (this.postRestBoostTimer > 0) {
      this.postRestBoostTimer = Math.max(0, this.postRestBoostTimer - dt);
      this._gap = Math.min(PHASE_1.GAP_MAX, this._gap + PHASE_1.POST_REST_BOOST_RATE * dt);
    } else {
      this._gap = Math.max(PHASE_1.GAP_MIN, this._gap - PHASE_1.GAP_NATURAL_CLOSE_RATE * dt);
    }

    if (this._gap < PHASE_1.GAP_MIN) this._gap = PHASE_1.GAP_MIN;

    if (this._elapsed >= PHASE_1.DURATION) {
      this._elapsed = PHASE_1.DURATION;
      this._ended = true;
      this.events.emit('phase:end', { phase: 1, finalGap: this._gap });
    }
  }

  private updatePhase2(): void {
    // Giữ khoảng cách bám sát cướp trong 12–20m
    const mid = (PHASE_2.GAP_MIN + PHASE_2.GAP_MAX) / 2;
    const amp = (PHASE_2.GAP_MAX - PHASE_2.GAP_MIN) / 2;
    this._gap = mid + Math.sin(this._elapsed * 1.1) * amp;

    if (this._elapsed >= PHASE_2.DURATION) {
      this._elapsed = PHASE_2.DURATION;
      this._ended = true;
      this.events.emit('phase:end', { phase: 2, finalGap: this._gap });
    }
  }

  private updatePhase3(dt: number): void {
    // Ngừng bấm quá IDLE_GRACE_SEC (0,38s) thì thanh tụt 2 nấc/giây
    this.mashIdleTimer += dt;
    if (this.mashIdleTimer > PHASE_3.IDLE_GRACE_SEC && this._mashCount > 0) {
      this._mashCount = Math.max(0, this._mashCount - PHASE_3.DECAY_PER_SEC * dt);
    }

    // Khoảng cách xe người chơi nhích sát đuôi xe cướp theo % thanh húc (6m -> 2.1m)
    this._gap = 6 - this.mashRatio * 3.9;

    if (this._elapsed >= PHASE_3.DURATION) {
      this._elapsed = PHASE_3.DURATION;
      this._ended = true;
      this.events.emit('phase3:escape', {});
    }
  }

  /** Chỉ dùng khi ?debug=1 để tua nhanh thời gian trong phase hiện tại */
  debugSkipTime(seconds: number): void {
    if (this._ended) return;
    this._elapsed = Math.min(this.duration - 0.5, this._elapsed + seconds);
  }

  reset(): void {
    this._totalGameplayElapsed = 0;
    this._clockPaused = false;
    this.startPhase(1);
  }
}
