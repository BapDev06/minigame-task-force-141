import { UPGRADE, type BuffType } from '../config';
import { Storage } from '../save/Storage';
import { getBuffDuration } from './BuffSystem';

export interface UpgradeCardInfo {
  buff: BuffType;
  title: string;
  description: string;
  level: number;
  maxLevel: number;
  currentDurationSec: number;
  nextDurationSec: number | null;
  nextPrice: number | null;
  canAfford: boolean;
}

const BUFF_META: Record<BuffType, { title: string; description: string }> = {
  csgt: {
    title: 'CSGT — Dọn đường',
    description: 'Tăng tốc x1,5, bất tử và đẩy dạt mọi vật cản sang lề.',
  },
  cscd: {
    title: 'CSCĐ — Hộ tống',
    description: 'Thời gian khiên tồn tại nếu chưa dùng (chỉ Endless).',
  },
  vacuum: {
    title: 'Máy hút bụi',
    description: 'Hút toàn bộ tiền ở cả 3 làn trong bán kính 15 m.',
  },
};

const BUFF_ORDER: readonly BuffType[] = ['csgt', 'cscd', 'vacuum'];

/**
 * Hệ thống nâng cấp 3 buff (0 → 10 cấp), chỉ áp dụng trong chế độ Endless.
 * Công thức giá lên cấp n: 500.000đ × 1,5^(n−1), làm tròn đến 1.000đ.
 * Kiểm tra chuẩn: cấp 1 = 500.000đ, cấp 5 = 2.531.000đ, cấp 10 = 19.222.000đ.
 */
export const UpgradeSystem = {
  getPriceForLevel(targetLevel: number): number {
    if (targetLevel < 1 || targetLevel > UPGRADE.MAX_LEVEL) {
      return 0;
    }
    const raw = UPGRADE.BASE_PRICE * Math.pow(UPGRADE.PRICE_MULTIPLIER, targetLevel - 1);
    return Math.round(raw / UPGRADE.PRICE_ROUND_UNIT) * UPGRADE.PRICE_ROUND_UNIT;
  },

  getLevel(buff: BuffType): number {
    return Storage.getUpgradeLevel(buff);
  },

  getCards(): UpgradeCardInfo[] {
    const wallet = Storage.getWallet();
    const levels = Storage.getUpgrades();

    return BUFF_ORDER.map((buff) => {
      const level = levels[buff];
      const isMax = level >= UPGRADE.MAX_LEVEL;
      const nextPrice = isMax ? null : this.getPriceForLevel(level + 1);
      const currentDurationSec = getBuffDuration(buff, 'endless', level);
      const nextDurationSec = isMax ? null : getBuffDuration(buff, 'endless', level + 1);

      return {
        buff,
        title: BUFF_META[buff].title,
        description: BUFF_META[buff].description,
        level,
        maxLevel: UPGRADE.MAX_LEVEL,
        currentDurationSec,
        nextDurationSec,
        nextPrice,
        canAfford: nextPrice !== null && wallet >= nextPrice,
      };
    });
  },

  /** Mua nâng cấp 1 cấp cho `buff`. Trả về true nếu giao dịch thành công. */
  purchase(buff: BuffType): boolean {
    const level = Storage.getUpgradeLevel(buff);
    if (level >= UPGRADE.MAX_LEVEL) return false;

    const price = this.getPriceForLevel(level + 1);
    if (!Storage.spendWallet(price)) return false;

    Storage.setUpgradeLevel(buff, level + 1);
    return true;
  },
};
