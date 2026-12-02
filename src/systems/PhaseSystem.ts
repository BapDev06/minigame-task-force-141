import { ENDLESS, PHASE_1, PHASE_2, PHASE_3 } from '../config';
import type { EventBus } from '../core/EventBus';
import type { LaneIndex } from '../world/LaneSystem';
import type { GameMode } from './BuffSystem';

export type CasualPhase = 1 | 2 | 3;

/**
 * Hệ thống điều phối nhịp phase dùng chung cho cả CasualMode và EndlessMode:
 * - Casual: Phase 1 (120s) → Phase 2 (60s) → Phase 3 (10s)
 * - Endless: vòng lặp vô tận Truy đuổi (Phase 1, 60s) → Áp sát (Phase 2, 30s) → tăng round
 */
export class PhaseSystem {
  private readonly events: EventBus;

  private _mode: GameMode = 'casual';
  private _phase: CasualPhase = 1;
  private _round = 1;
  private _elapsed = 0;
  private _totalGameplayElapsed = 0;
  private _clockPaused = false;
  private _ended = false;
  private _gap: number = PHASE_1.GAP_INITIAL;

  // Phase 1 Casual: nghỉ mệt ở giây 45 và 90
  private nextRestIndex = 0;
  private _isThiefResting = false;
  private restTimer = 0;
  private postRestBoostTimer = 0;

  // Phase 3 Casual: thanh húc 0..30 nấc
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

  get round(): number {
    return this._round;
  }

  get elapsed(): number {
    return this._elapsed;
  }

  get totalGameplayElapsed(): number {
    return this._totalGameplayElapsed;
  }

  get duration(): number {
    if (this._mode === 'endless') {
      return this._phase === 1 ? ENDLESS.CHASE_DURATION : ENDLESS.CLOSEUP_DURATION;
    }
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
    if (this._mode === 'endless') {
      return this._phase === 1 ? `VÒNG ${this._round} · ĐUỔI` : `VÒNG ${this._round} · ÁP SÁT`;
    }
    return `PHASE ${this._phase}`;
  }

  /** Tốc độ nền hiện tại theo chế độ chơi & phase */
  get currentSpeed(): number {
    if (this._mode === 'endless') {
      // Vòng 1 = 16 m/s, +2 m/s mỗi vòng, trần 40 m/s (từ vòng 13 trở đi)
      return Math.min(
        ENDLESS.MAX_SPEED,
        ENDLESS.START_SPEED + (this._round - 1) * ENDLESS.SPEED_PER_ROUND,
      );
    }

    if (this._phase === 1) {
      const totalSteps = Math.floor(PHASE_1.DURATION / PHASE_1.SPEED_STEP_INTERVAL) - 1;
      const step = Math.min(totalSteps, Math.floor(this._elapsed / PHASE_1.SPEED_STEP_INTERVAL));
      const ratio = totalSteps > 0 ? step / totalSteps : 1;
      return PHASE_1.START_SPEED + (PHASE_1.END_SPEED - PHASE_1.START_SPEED) * ratio;
    }
    if (this._phase === 2) return PHASE_2.SPEED;
    return PHASE_3.SPEED;
  }

  /** Nhịp ném đồ của tên cướp khi đang ở pha Áp sát (Phase 2) */
  get projectileThrowInterval(): number {
    if (this._mode === 'endless') {
      return Math.max(
        ENDLESS.THROW_MIN_INTERVAL,
        ENDLESS.THROW_BASE_INTERVAL * Math.pow(ENDLESS.THROW_DECAY_PER_ROUND, this._round - 1),
      );
    }
    return this._elapsed < 30 ? PHASE_2.THROW_INTERVAL_EARLY : PHASE_2.THROW_INTERVAL_LATE;
  }

  pauseClock(): void {
    this._clockPaused = true;
  }

  resumeClock(): void {
    this._clockPaused = false;
  }

  setMode(mode: GameMode): void {
    this._mode = mode;
  }

  startPhase(phase: CasualPhase): void {
    this._phase = phase;
    this._elapsed = 0;
    this._ended = false;
    this._isThiefResting = false;
    this.restTimer = 0;
    this.postRestBoostTimer = 0;

    if (phase === 1) {
      this._gap = this._mode === 'endless' ? 95 : PHASE_1.GAP_INITIAL;
      this.nextRestIndex = 0;
    } else if (phase === 2) {
      this._gap = 16;
    } else {
      this._gap = 6;
      this._mashCount = 0;
      this.mashIdleTimer = 0;
    }
  }

  /** Nhảy nhanh tới vòng cụ thể trong Endless (dùng khi debug) */
  debugSetEndlessRound(round: number): void {
    if (this._mode !== 'endless') return;
    this._round = Math.max(1, Math.floor(round));
  }

  registerPhase3Tap(): void {
    if (this._mode !== 'casual' || this._phase !== 3 || this._ended || this._clockPaused) return;
    this._mashCount = Math.min(PHASE_3.TARGET_TAPS, this._mashCount + 1);
    this.mashIdleTimer = 0;

    if (this._mashCount >= PHASE_3.TARGET_TAPS) {
      this._ended = true;
      this.events.emit('phase3:win', { remainingSec: this.remaining });
    }
  }

  update(dt: number, thiefLane: LaneIndex, extraGapCloseRate = 0): void {
    if (this._ended || this._clockPaused) return;

    this._elapsed += dt;
    this._totalGameplayElapsed += dt;

    if (this._mode === 'endless') {
      this.updateEndless(dt, extraGapCloseRate);
      return;
    }

    if (this._phase === 1) {
      this.updateCasualPhase1(dt, thiefLane, extraGapCloseRate);
    } else if (this._phase === 2) {
      this.updateCasualPhase2();
    } else {
      this.updateCasualPhase3(dt);
    }
  }

  private updateEndless(dt: number, extraGapCloseRate: number): void {
    if (this._phase === 1) {
      // Truy đuổi 60s: gap thu hẹp dần về 30m
      const closeRate =
        extraGapCloseRate > 0 ? extraGapCloseRate : PHASE_1.GAP_NATURAL_CLOSE_RATE;
      this._gap = Math.max(PHASE_1.GAP_MIN, this._gap - closeRate * dt);

      if (this._elapsed >= ENDLESS.CHASE_DURATION) {
        this._phase = 2;
        this._elapsed = 0;
        this._gap = 16;
        this.events.emit('endless:stageChange', { round: this._round, stage: 'closeup' });
      }
      return;
    }

    // Áp sát 30s: bám sát 12–20m, hết 30s tăng vòng mới → quay lại Truy đuổi
    const mid = (PHASE_2.GAP_MIN + PHASE_2.GAP_MAX) / 2;
    const amp = (PHASE_2.GAP_MAX - PHASE_2.GAP_MIN) / 2;
    this._gap = mid + Math.sin(this._elapsed * 1.1) * amp;

    if (this._elapsed >= ENDLESS.CLOSEUP_DURATION) {
      this._round += 1;
      this._phase = 1;
      this._elapsed = 0;
      this._gap = 95;
      this.events.emit('endless:stageChange', { round: this._round, stage: 'chase' });
    }
  }

  private updateCasualPhase1(dt: number, thiefLane: LaneIndex, extraGapCloseRate: number): void {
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

  private updateCasualPhase2(): void {
    const mid = (PHASE_2.GAP_MIN + PHASE_2.GAP_MAX) / 2;
    const amp = (PHASE_2.GAP_MAX - PHASE_2.GAP_MIN) / 2;
    this._gap = mid + Math.sin(this._elapsed * 1.1) * amp;

    if (this._elapsed >= PHASE_2.DURATION) {
      this._elapsed = PHASE_2.DURATION;
      this._ended = true;
      this.events.emit('phase:end', { phase: 2, finalGap: this._gap });
    }
  }

  private updateCasualPhase3(dt: number): void {
    this.mashIdleTimer += dt;
    if (this.mashIdleTimer > PHASE_3.IDLE_GRACE_SEC && this._mashCount > 0) {
      this._mashCount = Math.max(0, this._mashCount - PHASE_3.DECAY_PER_SEC * dt);
    }

    this._gap = 6 - this.mashRatio * 3.9;

    if (this._elapsed >= PHASE_3.DURATION) {
      this._elapsed = PHASE_3.DURATION;
      this._ended = true;
      this.events.emit('phase3:escape', {});
    }
  }

  debugSkipTime(seconds: number): void {
    if (this._ended) return;
    this._elapsed = Math.min(this.duration - 0.5, this._elapsed + seconds);
  }

  reset(mode: GameMode = this._mode): void {
    this._mode = mode;
    this._round = 1;
    this._totalGameplayElapsed = 0;
    this._clockPaused = false;
    this.startPhase(1);
  }
}
