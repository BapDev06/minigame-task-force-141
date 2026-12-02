import { ENDLESS, PHASE_1, PHASE_2, PHASE_3 } from '../config';
import type { EventBus } from '../core/EventBus';
import { CasualMode } from '../modes/CasualMode';
import { EndlessMode } from '../modes/EndlessMode';
import type { LaneIndex } from '../world/LaneSystem';
import type { SegmentPicker } from '../world/SegmentManager';
import type { SegmentData } from '../world/SegmentSchema';
import type { GameMode } from './UpgradeSystem';

export type CasualPhase = 1 | 2 | 3;

/**
 * Điều phối nhịp chơi theo chế độ:
 * - Casual 190s: P1 Truy đuổi 120s (14→26 m/s, gap 150→≥30m, nghỉ mệt 45s & 90s, city→cổng→residential)
 *   → P2 Áp sát 60s (28 m/s, gap 12–20m) → P3 Hạ gục 10s (đường đê, bấm liên tục 30 nấc).
 * - Endless: vòng = Truy đuổi 60s (phase 1) + Áp sát 30s (phase 2), lặp vô tận, không có phase 3.
 */
export class PhaseSystem {
  private readonly events: EventBus;

  private _mode: GameMode = 'casual';
  private _phase: CasualPhase = 1;
  private _loop = 1;
  private _elapsed = 0;
  private _totalGameplayElapsed = 0;
  private _clockPaused = false;
  private _ended = false;
  private _gap: number = PHASE_1.GAP_INITIAL;

  // Phase 1 (Casual): nghỉ mệt ở giây 45 và 90 + cổng chào
  private nextRestIndex = 0;
  private _isThiefResting = false;
  private restTimer = 0;
  private postRestBoostTimer = 0;
  private gateSpawned = false;

  // Đếm segment để xen kẽ biome
  private phase2SpawnedSegments = 0;
  private endlessSpawnedSegments = 0;

  // Phase 3: thanh húc 0..30 nấc
  private _mashCount = 0;
  private mashIdleTimer = 0;

  constructor(events: EventBus) {
    this.events = events;
  }

  get mode(): GameMode {
    return this._mode;
  }

  get currentPhase(): CasualPhase {
    return this._phase;
  }

  /** Số vòng Endless hiện tại (Casual luôn = 1) */
  get loop(): number {
    return this._loop;
  }

  get elapsed(): number {
    return this._elapsed;
  }

  get totalGameplayElapsed(): number {
    return this._totalGameplayElapsed;
  }

  get duration(): number {
    if (this._mode === 'endless') {
      return this._phase === 1 ? ENDLESS.CHASE_SEC : ENDLESS.CLOSE_SEC;
    }
    return CasualMode.durationOf(this._phase);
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
    if (this._mode === 'endless') {
      return `VÒNG ${this._loop} · ${this._phase === 1 ? 'TRUY ĐUỔI' : 'ÁP SÁT'}`;
    }
    return `PHASE ${this._phase}`;
  }

  /** Đang ở pha cướp ném đồ (Casual P2 hoặc Endless Áp sát) */
  get isThrowPhase(): boolean {
    return this._phase === 2;
  }

  /** Nhịp ném đồ hiện tại (giây) */
  get throwInterval(): number {
    if (this._mode === 'endless') return EndlessMode.throwIntervalForLoop(this._loop);
    return CasualMode.throwInterval(this._elapsed);
  }

  /** Có đang trong cửa sổ ném 2 món liên tiếp không */
  get doubleThrowWindow(): boolean {
    return this.isThrowPhase && this.remaining <= PHASE_2.DOUBLE_THROW_LAST_SEC;
  }

  /** Tốc độ nền hiện tại theo chế độ & phase */
  get currentSpeed(): number {
    if (this._mode === 'endless') return EndlessMode.speedForLoop(this._loop);
    if (this._phase === 1) return CasualMode.phase1Speed(this._elapsed);
    if (this._phase === 2) return PHASE_2.SPEED;
    return PHASE_3.SPEED;
  }

  setMode(mode: GameMode): void {
    this._mode = mode;
  }

  pauseClock(): void {
    this._clockPaused = true;
  }

  resumeClock(): void {
    this._clockPaused = false;
  }

  /** Chuyển sang Phase 1 / 2 / 3 (dùng cho luồng chơi và phím debug 1/2/3) */
  startPhase(phase: CasualPhase): void {
    if (this._mode === 'endless' && phase === 3) phase = 2;
    this._phase = phase;
    this._elapsed = 0;
    this._ended = false;
    this._isThiefResting = false;
    this.restTimer = 0;
    this.postRestBoostTimer = 0;

    if (phase === 1) {
      this._gap = this._mode === 'endless' ? ENDLESS.CHASE_GAP_START : PHASE_1.GAP_INITIAL;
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

  /** Endless: hết Áp sát thì sang vòng mới (Truy đuổi) */
  advanceEndless(): void {
    if (this._phase === 2) {
      this._loop += 1;
      this.startPhase(1);
    } else {
      this.startPhase(2);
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
   * Hàm chọn segment cho SegmentManager theo chế độ & phase:
   * - Casual P1: 0–60s city (1→2), cổng chào, 60–120s residential (2→3)
   * - Casual P2 / Endless Áp sát: giảm 50% xe cộ
   * - Casual P3: đường đê trống
   * - Endless: đổi biome mỗi 4 segment, tỉ lệ độ khó 3 tăng theo vòng
   */
  createSegmentPicker(getPlayerZ: () => number): SegmentPicker {
    return (ctx) => {
      if (this._phase === 3) {
        return { kind: 'emptyDyke' };
      }

      if (this._mode === 'endless') {
        const biome = EndlessMode.biomeForSegment(this.endlessSpawnedSegments);
        this.endlessSpawnedSegments += 1;
        const early = this._loop === 1 && this.endlessSpawnedSegments <= 2;
        const diffs = early ? [1] : ctx.rng.next() < EndlessMode.hardRatioForLoop(this._loop) ? [3] : [1, 2];
        return {
          kind: 'segment',
          data: this.pickFromCatalog(ctx.allSegments, biome, diffs, ctx.recentIds, ctx.rng),
          vehicleKeepRatio: this._phase === 2 ? PHASE_2.VEHICLE_KEEP_RATIO : 1,
        };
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

      // Casual Phase 1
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
        data: this.pickFromCatalog(ctx.allSegments, 'residential', allowedDiffs, ctx.recentIds, ctx.rng),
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
    const casual = this._mode === 'casual';
    if (
      casual &&
      !this._isThiefResting &&
      this.nextRestIndex < PHASE_1.REST_TIMES.length &&
      this._elapsed >= PHASE_1.REST_TIMES[this.nextRestIndex]
    ) {
      this._isThiefResting = true;
      this.restTimer = 0;
      this.postRestBoostTimer = 0;
      this.events.emit('thief:restStart', { index: this.nextRestIndex });
    }

    // Endless: gap tự thu hẹp đều từ 110m về 30m trong 60s
    const naturalRate = casual
      ? PHASE_1.GAP_NATURAL_CLOSE_RATE
      : (ENDLESS.CHASE_GAP_START - PHASE_1.GAP_MIN) / ENDLESS.CHASE_SEC;

    if (this._isThiefResting) {
      this.restTimer += dt;
      this._gap = Math.max(PHASE_1.GAP_MIN, this._gap - (this.currentSpeed + extraGapCloseRate) * dt);

      if (this._gap <= PHASE_1.GAP_MIN || this.restTimer >= PHASE_1.REST_MAX_DURATION) {
        const finishedIndex = this.nextRestIndex;
        this.nextRestIndex += 1;
        this._isThiefResting = false;
        this.restTimer = 0;
        this.postRestBoostTimer = PHASE_1.POST_REST_BOOST_DURATION;
        this.events.emit('thief:restEnd', { index: finishedIndex, burstLane: thiefLane });
      }
    } else if (extraGapCloseRate > 0) {
      this._gap = Math.max(PHASE_1.GAP_MIN, this._gap - extraGapCloseRate * dt);
    } else if (this.postRestBoostTimer > 0) {
      this.postRestBoostTimer = Math.max(0, this.postRestBoostTimer - dt);
      this._gap = Math.min(PHASE_1.GAP_MAX, this._gap + PHASE_1.POST_REST_BOOST_RATE * dt);
    } else {
      this._gap = Math.max(PHASE_1.GAP_MIN, this._gap - naturalRate * dt);
    }

    if (this._gap < PHASE_1.GAP_MIN) this._gap = PHASE_1.GAP_MIN;

    if (this._elapsed >= this.duration) {
      this._elapsed = this.duration;
      this._ended = true;
      this.events.emit('phase:end', { phase: 1, finalGap: this._gap });
    }
  }

  private updatePhase2(): void {
    // Giữ khoảng cách bám sát cướp trong 12–20m
    const mid = (PHASE_2.GAP_MIN + PHASE_2.GAP_MAX) / 2;
    const amp = (PHASE_2.GAP_MAX - PHASE_2.GAP_MIN) / 2;
    this._gap = mid + Math.sin(this._elapsed * 1.1) * amp;

    if (this._elapsed >= this.duration) {
      this._elapsed = this.duration;
      this._ended = true;
      this.events.emit('phase:end', { phase: 2, finalGap: this._gap });
    }
  }

  private updatePhase3(dt: number): void {
    // Kiểm tra thắng trước khi trừ suy giảm (tránh kẹt ở 29,97 nấc)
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

  reset(mode: GameMode = this._mode): void {
    this._mode = mode;
    this._loop = 1;
    this._totalGameplayElapsed = 0;
    this._clockPaused = false;
    this.endlessSpawnedSegments = 0;
    this.startPhase(1);
  }
}
