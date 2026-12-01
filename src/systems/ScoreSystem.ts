import { PHASE_1, SCORE } from '../config';

/**
 * Hệ thống tính điểm & đếm tiền trong lượt chơi.
 * Công thức GDD: 1 điểm/m + 25 điểm/near-miss + thưởng khoảng cách cuối Phase 1.
 */
export class ScoreSystem {
  private _distance = 0;
  private _nearMissCount = 0;
  private _money = 0;
  private _bonusPoints = 0;

  get distance(): number {
    return this._distance;
  }

  get nearMissCount(): number {
    return this._nearMissCount;
  }

  get money(): number {
    return this._money;
  }

  get totalScore(): number {
    return (
      Math.floor(this._distance * SCORE.PER_METER) +
      this._nearMissCount * SCORE.NEAR_MISS +
      this._bonusPoints
    );
  }

  addDistance(meters: number): void {
    this._distance += meters;
  }

  addNearMiss(): void {
    this._nearMissCount += 1;
  }

  addMoney(amount: number): void {
    this._money += amount;
  }

  /** Thưởng khoảng cách cuối Phase 1 theo GDD: (150 - gap) × 10 */
  applyPhase1GapBonus(finalGap: number): number {
    const bonus = Math.max(0, Math.round((PHASE_1.GAP_MAX - finalGap) * SCORE.PHASE1_GAP_MULTIPLIER));
    this._bonusPoints += bonus;
    return bonus;
  }

  reset(): void {
    this._distance = 0;
    this._nearMissCount = 0;
    this._money = 0;
    this._bonusPoints = 0;
  }
}

/** Định dạng tiền Việt Nam: 1250000 -> "1.250.000đ" */
export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}
