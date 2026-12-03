import { PHASE_1, SCORE, TRUCK } from '../config';

export interface RunSummary {
  won: boolean;
  reason: 'win' | 'crash' | 'escape';
  stars: 0 | 1 | 2 | 3;
  finalScore: number;
  moneyEarned: number;
  distance: number;
  nearMissCount: number;
  dodgeCount: number;
  noShieldBonusApplied: boolean;
  phase3RemainingSec: number;
}

/**
 * Hệ thống tính điểm & đếm tiền trong lượt chơi theo đúng công thức GDD:
 * - 1 điểm/m, +25 near-miss, +50 né đồ cướp ném
 * - Cuối Phase 1: (150 - gap) × 10
 * - Bắt gọn (Casual): 1.000 + 100 × giây còn thừa ở Phase 3, kèm thưởng 1.000.000đ vào ví
 * - Không dùng khiên lần nào: ×1,2 tổng điểm
 * - Sao (khi thắng): 1 = bắt được; 2 = còn ≥ 3s ở Phase 3; 3 = 2 sao + không dùng khiên
 */
export class ScoreSystem {
  private _distance = 0;
  private _nearMissCount = 0;
  private _dodgeCount = 0;
  private _money = 0;
  private _bonusPoints = 0;
  private _usedShield = false;
  /** Hệ số điểm hiện tại (buff x2 EXP); phần dư cộng vào điểm thưởng */
  private scoreMult = 1;

  setScoreMultiplier(m: number): void {
    this.scoreMult = m;
  }

  private extra(points: number): void {
    if (this.scoreMult > 1) this._bonusPoints += points * (this.scoreMult - 1);
  }

  get distance(): number {
    return this._distance;
  }

  get nearMissCount(): number {
    return this._nearMissCount;
  }

  get dodgeCount(): number {
    return this._dodgeCount;
  }

  get money(): number {
    return this._money;
  }

  get usedShield(): boolean {
    return this._usedShield;
  }

  get totalScore(): number {
    return (
      Math.floor(this._distance * SCORE.PER_METER) +
      this._nearMissCount * SCORE.NEAR_MISS +
      this._dodgeCount * SCORE.DODGE_PROJECTILE +
      Math.floor(this._bonusPoints)
    );
  }

  addDistance(meters: number): void {
    this._distance += meters;
    this.extra(meters * SCORE.PER_METER);
  }

  addNearMiss(): void {
    this._nearMissCount += 1;
    this.extra(SCORE.NEAR_MISS);
  }

  addDodgeProjectile(): void {
    this._dodgeCount += 1;
    this.extra(SCORE.DODGE_PROJECTILE);
  }

  addTruckSurf(): void {
    this._bonusPoints += TRUCK.SURF_SCORE;
    this.extra(TRUCK.SURF_SCORE);
  }

  addMoney(amount: number): void {
    this._money += amount;
  }

  markShieldUsed(): void {
    this._usedShield = true;
  }

  /** Thưởng khoảng cách cuối Phase 1 theo GDD: (150 - gap) × 10 */
  applyPhase1GapBonus(finalGap: number): number {
    const bonus = Math.max(
      0,
      Math.round((PHASE_1.GAP_MAX - finalGap) * SCORE.PHASE1_GAP_MULTIPLIER),
    );
    this._bonusPoints += bonus;
    return bonus;
  }

  /** Tổng kết kết quả lượt chơi (thắng hoặc thua) */
  finalizeRun(reason: 'win' | 'crash' | 'escape', phase3RemainingSec = 0): RunSummary {
    const won = reason === 'win';
    let stars: 0 | 1 | 2 | 3 = 0;

    if (won) {
      const winBonus = Math.round(
        SCORE.WIN_BASE_BONUS + SCORE.WIN_PER_SEC_BONUS * phase3RemainingSec,
      );
      this._bonusPoints += winBonus;
      this._money += SCORE.WIN_MONEY_BONUS;

      stars = 1;
      if (phase3RemainingSec >= SCORE.STAR_2_MIN_REMAINING_SEC) {
        stars = this._usedShield ? 2 : 3;
      }
    }

    const baseTotal = this.totalScore;
    const noShieldBonusApplied = !this._usedShield && baseTotal > 0;
    const finalScore = noShieldBonusApplied
      ? Math.round(baseTotal * SCORE.NO_SHIELD_MULTIPLIER)
      : baseTotal;

    return {
      won,
      reason,
      stars,
      finalScore,
      moneyEarned: this._money,
      distance: Math.floor(this._distance),
      nearMissCount: this._nearMissCount,
      dodgeCount: this._dodgeCount,
      noShieldBonusApplied,
      phase3RemainingSec,
    };
  }

  reset(): void {
    this._distance = 0;
    this._nearMissCount = 0;
    this._dodgeCount = 0;
    this._money = 0;
    this._bonusPoints = 0;
    this._usedShield = false;
  }
}

/** Định dạng tiền Việt Nam: 1250000 -> "1.250.000đ" */
export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}
