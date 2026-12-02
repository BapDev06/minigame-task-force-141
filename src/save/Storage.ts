import { STORAGE_KEYS, UPGRADE, type BuffType } from '../config';

export const SAVE_VERSION = 1;

export interface UpgradeLevels {
  csgt: number;
  cscd: number;
  vacuum: number;
}

export interface SaveSettings {
  muted: boolean;
}

export interface SaveData {
  version: number;
  wallet: number;
  upgrades: UpgradeLevels;
  bestScoreCasual: number;
  bestDistance: number;
  playCount: number;
  csgtIntroSeen: boolean;
  settings: SaveSettings;
}

function createDefaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    wallet: 0,
    upgrades: { csgt: 0, cscd: 0, vacuum: 0 },
    bestScoreCasual: 0,
    bestDistance: 0,
    playCount: 0,
    csgtIntroSeen: false,
    settings: { muted: false },
  };
}

function clampInt(val: unknown, min: number, max: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, Math.floor(num)));
}

function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage (ẩn danh / đầy bộ nhớ)
  }
}

function safeRemoveItem(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Bỏ qua
  }
}

/**
 * Làm sạch dữ liệu đọc từ localStorage và nâng cấp schema nếu version cũ.
 */
function normalizeAndMigrate(raw: unknown): SaveData {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  const obj = raw as Record<string, unknown>;
  const rawUpgrades =
    obj.upgrades && typeof obj.upgrades === 'object'
      ? (obj.upgrades as Record<string, unknown>)
      : {};
  const rawSettings =
    obj.settings && typeof obj.settings === 'object'
      ? (obj.settings as Record<string, unknown>)
      : {};

  return {
    version: SAVE_VERSION,
    wallet: clampInt(obj.wallet, 0, Number.MAX_SAFE_INTEGER),
    upgrades: {
      csgt: clampInt(rawUpgrades.csgt, 0, UPGRADE.MAX_LEVEL),
      cscd: clampInt(rawUpgrades.cscd, 0, UPGRADE.MAX_LEVEL),
      vacuum: clampInt(rawUpgrades.vacuum, 0, UPGRADE.MAX_LEVEL),
    },
    bestScoreCasual: clampInt(obj.bestScoreCasual, 0, Number.MAX_SAFE_INTEGER),
    bestDistance: clampInt(obj.bestDistance, 0, Number.MAX_SAFE_INTEGER),
    playCount: clampInt(obj.playCount, 0, Number.MAX_SAFE_INTEGER),
    csgtIntroSeen: Boolean(obj.csgtIntroSeen),
    settings: {
      muted: Boolean(rawSettings.muted),
    },
  };
}

/**
 * Lưu trữ toàn bộ dữ liệu người chơi vào một object có version (`cd141.save`).
 * Tự động migrate các key `cd141.*` cũ và chịu lỗi hoàn toàn khi xóa localStorage giữa chừng.
 */
export const Storage = {
  load(): SaveData {
    const rawJson = safeGetItem(STORAGE_KEYS.SAVE);
    if (rawJson) {
      try {
        const parsed = JSON.parse(rawJson) as unknown;
        const normalized = normalizeAndMigrate(parsed);
        // Nếu version khác hoặc thiếu trường, ghi lại bản chuẩn hóa
        if ((parsed as { version?: number })?.version !== SAVE_VERSION) {
          this.save(normalized);
        }
        return normalized;
      } catch {
        // Dữ liệu JSON hỏng → trả về mặc định, không crash
        return createDefaultSave();
      }
    }

    // Migrate từ các key cũ của Phase 5–6 nếu có
    const legacyWallet = safeGetItem(STORAGE_KEYS.LEGACY_WALLET);
    const legacyPlayCount = safeGetItem(STORAGE_KEYS.LEGACY_PLAY_COUNT);
    const legacyCsgtSeen = safeGetItem(STORAGE_KEYS.LEGACY_CSGT_INTRO_SEEN);

    const data = createDefaultSave();
    if (legacyWallet || legacyPlayCount || legacyCsgtSeen) {
      data.wallet = clampInt(legacyWallet, 0, Number.MAX_SAFE_INTEGER);
      data.playCount = clampInt(legacyPlayCount, 0, Number.MAX_SAFE_INTEGER);
      data.csgtIntroSeen = legacyCsgtSeen === '1';
      this.save(data);
      safeRemoveItem(STORAGE_KEYS.LEGACY_WALLET);
      safeRemoveItem(STORAGE_KEYS.LEGACY_PLAY_COUNT);
      safeRemoveItem(STORAGE_KEYS.LEGACY_CSGT_INTRO_SEEN);
    }

    return data;
  },

  save(data: SaveData): void {
    const clean = normalizeAndMigrate(data);
    safeSetItem(STORAGE_KEYS.SAVE, JSON.stringify(clean));
  },

  getWallet(): number {
    return this.load().wallet;
  },

  addWallet(amount: number): number {
    const data = this.load();
    data.wallet += Math.max(0, Math.floor(amount));
    this.save(data);
    return data.wallet;
  },

  spendWallet(amount: number): boolean {
    const cost = Math.max(0, Math.floor(amount));
    const data = this.load();
    if (data.wallet < cost) return false;
    data.wallet -= cost;
    this.save(data);
    return true;
  },

  getUpgrades(): UpgradeLevels {
    return { ...this.load().upgrades };
  },

  getUpgradeLevel(buff: BuffType): number {
    return this.load().upgrades[buff];
  },

  setUpgradeLevel(buff: BuffType, level: number): void {
    const data = this.load();
    data.upgrades[buff] = clampInt(level, 0, UPGRADE.MAX_LEVEL);
    this.save(data);
  },

  getBestScoreCasual(): number {
    return this.load().bestScoreCasual;
  },

  updateBestScoreCasual(score: number): { best: number; isNewRecord: boolean } {
    const data = this.load();
    const clean = Math.max(0, Math.floor(score));
    const isNewRecord = clean > data.bestScoreCasual;
    if (isNewRecord) {
      data.bestScoreCasual = clean;
      this.save(data);
    }
    return { best: data.bestScoreCasual, isNewRecord };
  },

  getBestDistance(): number {
    return this.load().bestDistance;
  },

  updateBestDistance(distance: number): { best: number; isNewRecord: boolean } {
    const data = this.load();
    const clean = Math.max(0, Math.floor(distance));
    const isNewRecord = clean > data.bestDistance;
    if (isNewRecord) {
      data.bestDistance = clean;
      this.save(data);
    }
    return { best: data.bestDistance, isNewRecord };
  },

  getPlayCount(): number {
    return this.load().playCount;
  },

  incrementPlayCount(): number {
    const data = this.load();
    data.playCount += 1;
    this.save(data);
    return data.playCount;
  },

  canSkipCutscene(): boolean {
    return this.getPlayCount() >= 1;
  },

  hasSeenCsgtIntro(): boolean {
    return this.load().csgtIntroSeen;
  },

  markCsgtIntroSeen(): void {
    const data = this.load();
    data.csgtIntroSeen = true;
    this.save(data);
  },
};
