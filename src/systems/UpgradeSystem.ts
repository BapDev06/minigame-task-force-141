import { BUFF, UPGRADE, type BuffType } from '../config';
import { Storage } from '../save/Storage';

export type GameMode = 'casual' | 'endless';

/** Giá lên cấp n (1..10) = 500.000 × 1,5^(n−1), làm tròn đến 1.000đ */
export function upgradeCost(level: number): number {
  const raw = UPGRADE.BASE_COST * Math.pow(UPGRADE.COST_MULT, level - 1);
  return Math.round(raw / UPGRADE.ROUND_TO) * UPGRADE.ROUND_TO;
}

/** Thời lượng gốc mỗi buff (giây) */
export function baseBuffDuration(buff: BuffType): number {
  switch (buff) {
    case 'csgt':
      return BUFF.CSGT_BASE_DURATION;
    case 'cscd':
      return BUFF.CSCD_BASE_DURATION;
    case 'vacuum':
      return BUFF.VACUUM_BASE_DURATION;
    case 'double':
      return BUFF.DOUBLE_BASE_DURATION;
    case 'exp':
      return BUFF.EXP_BASE_DURATION;
  }
}

/**
 * Thời lượng buff theo chế độ: Casual luôn mức gốc; Endless cộng thêm 1s/cấp.
 */
export function getBuffDuration(buff: BuffType, mode: GameMode, upgradeLevel = 0): number {
  const level = mode === 'endless' ? Math.max(0, Math.min(UPGRADE.MAX_LEVEL, upgradeLevel)) : 0;
  return baseBuffDuration(buff) + level;
}

/** Dữ liệu 1 thẻ nâng cấp cho UI (không chứa chữ hiển thị) */
export interface UpgradeCardInfo {
  buff: BuffType;
  level: number;
  maxLevel: number;
  currentDurationSec: number;
  /** null khi đã tối đa */
  nextDurationSec: number | null;
  nextCost: number | null;
  canAfford: boolean;
}

const BUFF_ORDER: readonly BuffType[] = ['csgt', 'cscd', 'vacuum', 'double', 'exp'];

/**
 * Cửa hàng nâng cấp 3 buff (0–10 cấp), trừ tiền ví và lưu cấp vào save.
 */
export const UpgradeSystem = {
  /** Trạng thái 3 thẻ nâng cấp (thời lượng tính theo Endless, nơi nâng cấp có hiệu lực) */
  getCards(): UpgradeCardInfo[] {
    return BUFF_ORDER.map((buff) => {
      const level = this.level(buff);
      const maxed = level >= UPGRADE.MAX_LEVEL;
      return {
        buff,
        level,
        maxLevel: UPGRADE.MAX_LEVEL,
        currentDurationSec: getBuffDuration(buff, 'endless', level),
        nextDurationSec: maxed ? null : getBuffDuration(buff, 'endless', level + 1),
        nextCost: this.nextCost(buff),
        canAfford: this.canAfford(buff),
      };
    });
  },

  level(buff: BuffType): number {
    return Storage.getUpgradeLevel(buff);
  },

  isMaxed(buff: BuffType): boolean {
    return this.level(buff) >= UPGRADE.MAX_LEVEL;
  },

  /** Giá cấp kế tiếp, null nếu đã tối đa */
  nextCost(buff: BuffType): number | null {
    const lv = this.level(buff);
    return lv >= UPGRADE.MAX_LEVEL ? null : upgradeCost(lv + 1);
  },

  canAfford(buff: BuffType): boolean {
    const cost = this.nextCost(buff);
    return cost !== null && Storage.getWallet() >= cost;
  },

  /** Mua 1 cấp; trả về true nếu thành công */
  buy(buff: BuffType): boolean {
    const cost = this.nextCost(buff);
    if (cost === null || !Storage.spendWallet(cost)) return false;
    Storage.setUpgradeLevel(buff, this.level(buff) + 1);
    return true;
  },

  durationFor(buff: BuffType, mode: GameMode): number {
    return getBuffDuration(buff, mode, this.level(buff));
  },
};
