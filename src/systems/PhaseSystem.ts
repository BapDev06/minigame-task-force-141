import { PHASE_1 } from '../config';
import type { EventBus } from '../core/EventBus';
import type { LaneIndex } from '../world/LaneSystem';
import type { SegmentPicker } from '../world/SegmentManager';
import type { SegmentData } from '../world/SegmentSchema';

/**
 * Hệ thống điều phối nhịp chơi Phase 1 (0–120s) của chế độ Casual:
 * - Tốc độ tăng theo bậc mỗi 15s (14 → 26 m/s)
 * - Quản lý khoảng cách logic `gap` (150m, không bao giờ < 30m trong Phase 1)
 * - Cướp nghỉ mệt ở giây 45 và 90 (tối đa 6s hoặc khi gap <= 30m)
 * - Chuyển khu vực Thành thị → Cổng chào → Khu dân cư sau giây 60
 */
export class PhaseSystem {
  private readonly events: EventBus;

  private _elapsed = 0;
  private _clockPaused = false;
  private _ended = false;
  private _gap: number = PHASE_1.GAP_INITIAL;

  // Trạng thái nghỉ mệt của tên cướp (giây 45 và 90)
  private nextRestIndex = 0;
  private _isThiefResting = false;
  private restTimer = 0;
  private postRestBoostTimer = 0;

  // Cờ đảm bảo chỉ chèn đúng 1 segment cổng chào chuyển khu vực
  private gateSpawned = false;

  constructor(events: EventBus) {
    this.events = events;
  }

  get elapsed(): number {
    return this._elapsed;
  }

  get remaining(): number {
    return Math.max(0, PHASE_1.DURATION - this._elapsed);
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

  /**
   * Tốc độ người chơi tăng theo bậc mỗi 15s từ 14 m/s → 26 m/s.
   * 120s / 15s = 8 bậc (index 0..7).
   */
  get currentSpeed(): number {
    const totalSteps = Math.floor(PHASE_1.DURATION / PHASE_1.SPEED_STEP_INTERVAL) - 1;
    const step = Math.min(totalSteps, Math.floor(this._elapsed / PHASE_1.SPEED_STEP_INTERVAL));
    const ratio = totalSteps > 0 ? step / totalSteps : 1;
    return PHASE_1.START_SPEED + (PHASE_1.END_SPEED - PHASE_1.START_SPEED) * ratio;
  }

  pauseClock(): void {
    this._clockPaused = true;
  }

  resumeClock(): void {
    this._clockPaused = false;
  }

  /**
   * Tạo hàm chọn segment cho SegmentManager theo đúng luật Phase 1:
   * - 0–60s: city độ khó 1 → 2
   * - Sau mốc 60s: chèn 1 segment cổng chào, rồi residential độ khó 2 → 3
   * Dùng tốc độ tối đa (26 m/s) để ước tính thời điểm tới nơi, đảm bảo dây phơi đồ
   * tuyệt đối không xuất hiện trước giây 60.
   */
  createSegmentPicker(getPlayerZ: () => number): SegmentPicker {
    return (ctx) => {
      const distAhead = Math.max(0, getPlayerZ() - ctx.nextSpawnZ);
      const earliestArrivalSec = this._elapsed + distAhead / PHASE_1.END_SPEED;

      if (!this.gateSpawned && earliestArrivalSec >= PHASE_1.BIOME_SWITCH_TIME) {
        this.gateSpawned = true;
        return { kind: 'transitionGate', toBiome: 'residential' };
      }

      if (!this.gateSpawned) {
        // 0–60s: Thành thị độ khó 1 (0–30s) -> 1..2 (30–60s)
        const allowedDiffs = earliestArrivalSec < 30 ? [1] : [1, 2];
        return {
          kind: 'segment',
          data: this.pickFromCatalog(ctx.allSegments, 'city', allowedDiffs, ctx.recentIds, ctx.rng),
        };
      }

      // 60–120s: Khu dân cư độ khó 2 (60–90s) -> 2..3 (90–120s)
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
    if (pool.length === 0) {
      pool = all.filter((s) => s.biome === biome);
    }
    if (pool.length === 0) {
      pool = [...all];
    }

    const notRecent = pool.filter((s) => !recentIds.includes(s.id));
    if (notRecent.length > 0) {
      return rng.pick(notRecent);
    }

    const lastId = recentIds[recentIds.length - 1];
    const notLast = pool.filter((s) => s.id !== lastId);
    return rng.pick(notLast.length > 0 ? notLast : pool);
  }

  update(dt: number, thiefLane: LaneIndex, extraGapCloseRate = 0): void {
    if (this._ended || this._clockPaused) return;

    this._elapsed += dt;

    // 1. Kiểm tra mốc cướp nghỉ mệt ở giây 45 và 90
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

    // 2. Cập nhật biến khoảng cách logic `gap`
    if (this._isThiefResting) {
      this.restTimer += dt;
      // Cướp dừng xe nên khoảng cách rút nhanh bằng tốc độ người chơi (+ tốc độ buff nếu có)
      this._gap = Math.max(
        PHASE_1.GAP_MIN,
        this._gap - (this.currentSpeed + extraGapCloseRate) * dt,
      );

      // Khi người chơi áp sát tới 30m hoặc hết 6s: cướp giật mình rồ ga chạy tiếp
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
      // Đang trong buff CSGT Dọn đường: rút khoảng cách nhanh (~40m trong 5s), vẫn kẹp >= 30m
      this._gap = Math.max(PHASE_1.GAP_MIN, this._gap - extraGapCloseRate * dt);
    } else if (this.postRestBoostTimer > 0) {
      this.postRestBoostTimer = Math.max(0, this.postRestBoostTimer - dt);
      this._gap = Math.min(
        PHASE_1.GAP_MAX,
        this._gap + PHASE_1.POST_REST_BOOST_RATE * dt,
      );
    } else {
      // Đuổi bình thường: khoảng cách thu hẹp từ từ nhưng luôn kẹp >= 30m trong Phase 1
      this._gap = Math.max(PHASE_1.GAP_MIN, this._gap - PHASE_1.GAP_NATURAL_CLOSE_RATE * dt);
    }

    // Đảm bảo cứng: trong Phase 1 gap tuyệt đối không bao giờ < 30m
    if (this._gap < PHASE_1.GAP_MIN) {
      this._gap = PHASE_1.GAP_MIN;
    }

    // 3. Kiểm tra hết 120s Phase 1
    if (this._elapsed >= PHASE_1.DURATION) {
      this._elapsed = PHASE_1.DURATION;
      this._ended = true;
      this.events.emit('phase:end', { phase: 1, finalGap: this._gap });
    }
  }

  /** Chỉ dùng khi ?debug=1 để tua nhanh thời gian test mốc 45s / 60s / 90s / 120s */
  debugSkipTime(seconds: number): void {
    if (this._ended) return;
    this._elapsed = Math.min(PHASE_1.DURATION - 0.5, this._elapsed + seconds);
  }

  reset(): void {
    this._elapsed = 0;
    this._clockPaused = false;
    this._ended = false;
    this._gap = PHASE_1.GAP_INITIAL;
    this.nextRestIndex = 0;
    this._isThiefResting = false;
    this.restTimer = 0;
    this.postRestBoostTimer = 0;
    this.gateSpawned = false;
  }
}
