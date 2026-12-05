import { BUFF, STORAGE_KEYS, UPGRADE, type BuffType } from '../config';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface SaveSettings {
  muted: boolean;
  /** Âm lượng hiệu ứng / nhạc (0..1) */
  sfxVolume: number;
  musicVolume: number;
  vibrate: boolean;
  quality: GraphicsQuality;
  /** Bóng đổ động */
  shadows: boolean;
  /** Toả sáng đèn neon / đèn xe */
  bloom: boolean;
  /** Độ sâu trường ảnh (xa mờ) */
  dof: boolean;
  /** Mẹo: game tự chơi (không tính điểm) */
  autoPlay: boolean;
  /** Chơi ban ngày (false = đêm) */
  dayMode: boolean;
  /** Tỉ lệ render so với độ phân giải màn hình (0.5..1) */
  renderScale: number;
  /** Khử răng cưa (áp dụng khi tải lại trang) */
  antialias: boolean;
  /** Độ sáng (nhân độ phơi sáng) */
  brightness: number;
}

/** Hồ sơ cán bộ cho bảng xếp hạng: tên có thể trùng, id sinh theo timestamp */
export interface SaveProfile {
  playerId: string;
  name: string;
}

/** Tiến độ nhiệm vụ hằng ngày */
export interface SaveDaily {
  date: string;
  ids: string[];
  progress: Record<string, number>;
  claimed: string[];
}

export interface SaveData {
  version: number;
  wallet: number;
  upgrades: Record<BuffType, number>;
  bestScoreCasual: number;
  bestScoreEndless: number;
  bestDistance: number;
  csgtIntroSeen: boolean;
  tutorialSeen: boolean;
  /** Đã xem hộp giới thiệu x2 EXP (lần đầu vào Endless) */
  expGuideSeen: boolean;
  /** Easter egg: đã gom đủ 5 huy hiệu OU 1 lần → các ván Thường sau có thể gặp mưa ngập (kết Nhà Bè) */
  floodEnding: boolean;
  /** Đã mở trang CLB → mỗi ván được 1 lần hồi sinh miễn phí */
  clubPerk: boolean;
  /** Trường cũ giữ lại cho tương thích save; từ chối không còn ẩn lời mời CLB */
  clubPromptShown: boolean;
  playCount: number;
  settings: SaveSettings;
  profile: SaveProfile;
  /** Điểm cao nhất mọi chế độ (để đẩy lên bảng xếp hạng) */
  bestOverall: { score: number; mode: string };
  /** Thống kê tích lũy (thành tựu) */
  stats: Record<string, number>;
  daily: SaveDaily;
  achievementsClaimed: string[];
}

function defaultSave(): SaveData {
  return {
    version: STORAGE_KEYS.SAVE_VERSION,
    wallet: 0,
    upgrades: { csgt: 0, cscd: 0, vacuum: 0, double: 0, exp: 0 },
    bestScoreCasual: 0,
    bestScoreEndless: 0,
    bestDistance: 0,
    csgtIntroSeen: false,
    tutorialSeen: false,
    expGuideSeen: false,
    floodEnding: false,
    clubPerk: false,
    clubPromptShown: false,
    playCount: 0,
    // Điện thoại (cảm ứng): mặc định tắt bóng đổ để giữ 60fps; máy tính bật sẵn
    // Mặc định đồ họa THẤP và chơi BAN NGÀY cho mọi máy (mượt & sáng rõ, tự đổi trong Cài đặt)
    settings: { muted: false, sfxVolume: 0.8, musicVolume: 0.7, vibrate: true, quality: 'low', shadows: false, bloom: false, dof: false, autoPlay: false, dayMode: true, renderScale: 1, antialias: true, brightness: 1 },
    profile: { playerId: '', name: '' },
    bestOverall: { score: 0, mode: '' },
    stats: {},
    daily: { date: '', ids: [], progress: {}, claimed: [] },
    achievementsClaimed: [],
  };
}

/** Đọc 1 key localStorage, trả null nếu trình duyệt chặn storage */
function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function vol(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
}

function safeInt(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function numberRecord(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (v && typeof v === 'object') {
    for (const [k, n] of Object.entries(v as Record<string, unknown>)) if (typeof n === 'number' && Number.isFinite(n)) out[k] = n;
  }
  return out;
}

function stringList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

/** Chuẩn hóa dữ liệu đọc được (thiếu trường / sai kiểu → dùng mặc định) */
function sanitize(raw: Partial<SaveData>): SaveData {
  const d = defaultSave();
  const up = (raw.upgrades ?? {}) as Partial<Record<BuffType, number>>;
  const st = (raw.settings ?? {}) as Partial<SaveSettings>;
  const legacy = typeof st.sfxVolume !== 'number';
  const legacyDay = safeInt(raw.version) < 3;
  const overallScore = safeInt(raw.bestOverall?.score);
  const overallMode = typeof raw.bestOverall?.mode === 'string' ? raw.bestOverall.mode : '';
  return {
    version: STORAGE_KEYS.SAVE_VERSION,
    wallet: safeInt(raw.wallet),
    upgrades: {
      csgt: safeInt(up.csgt, 0, UPGRADE.MAX_LEVEL),
      cscd: safeInt(up.cscd, 0, UPGRADE.MAX_LEVEL),
      vacuum: safeInt(up.vacuum, 0, UPGRADE.MAX_LEVEL),
      double: safeInt(up.double, 0, UPGRADE.MAX_LEVEL),
      exp: safeInt(up.exp, 0, UPGRADE.MAX_LEVEL),
    },
    bestScoreCasual: Math.max(safeInt(raw.bestScoreCasual), overallMode === 'casual' ? overallScore : 0),
    bestScoreEndless: Math.max(safeInt(raw.bestScoreEndless), overallMode === 'endless' ? overallScore : 0),
    bestDistance: safeInt(raw.bestDistance),
    csgtIntroSeen: raw.csgtIntroSeen === true,
    tutorialSeen: raw.tutorialSeen === true,
    expGuideSeen: raw.expGuideSeen === true,
    floodEnding: raw.floodEnding === true,
    clubPerk: raw.clubPerk === true,
    clubPromptShown: raw.clubPromptShown === true,
    playCount: safeInt(raw.playCount),
    settings: {
      muted: st.muted === true,
      sfxVolume: vol(st.sfxVolume, d.settings.sfxVolume),
      musicVolume: vol(st.musicVolume, d.settings.musicVolume),
      vibrate: st.vibrate !== false,
      // Bản lưu cũ (chưa có âm lượng): chuyển 1 lần sang đồ họa THẤP mặc định
      quality: !legacy && (st.quality === 'low' || st.quality === 'medium' || st.quality === 'high') ? st.quality : d.settings.quality,
      shadows: !legacy && typeof st.shadows === 'boolean' ? st.shadows : d.settings.shadows,
      bloom: !legacy && typeof st.bloom === 'boolean' ? st.bloom : d.settings.bloom,
      dof: typeof st.dof === 'boolean' ? st.dof : d.settings.dof,
      autoPlay: st.autoPlay === true,
      // Bản lưu v2 trở về trước (khi mặc định là đêm): chuyển 1 lần sang mặc định BAN NGÀY
      dayMode: !legacyDay && typeof st.dayMode === 'boolean' ? st.dayMode : d.settings.dayMode,
      renderScale: typeof st.renderScale === 'number' && st.renderScale >= 0.5 && st.renderScale <= 1 ? st.renderScale : 1,
      antialias: st.antialias !== false,
      brightness: typeof st.brightness === 'number' && st.brightness >= 0.5 && st.brightness <= 2 ? st.brightness : 1,
    },
    profile: {
      playerId: typeof raw.profile?.playerId === 'string' ? raw.profile.playerId : '',
      name: typeof raw.profile?.name === 'string' ? raw.profile.name.slice(0, 24) : '',
    },
    bestOverall: {
      score: safeInt(raw.bestOverall?.score),
      mode: typeof raw.bestOverall?.mode === 'string' ? raw.bestOverall.mode : '',
    },
    stats: numberRecord(raw.stats),
    daily: {
      date: typeof raw.daily?.date === 'string' ? raw.daily.date : '',
      ids: stringList(raw.daily?.ids),
      progress: numberRecord(raw.daily?.progress),
      claimed: stringList(raw.daily?.claimed),
    },
    achievementsClaimed: stringList(raw.achievementsClaimed),
  };
}

/**
 * Migrate từ các key lẻ của Phase 4–6 (`cd141.wallet`, `cd141.playCount`, `cd141.csgtIntroSeen`)
 * sang 1 object save có version.
 */
function migrateLegacy(): SaveData {
  const d = defaultSave();
  d.wallet = safeInt(readRaw(STORAGE_KEYS.WALLET));
  d.playCount = safeInt(readRaw(STORAGE_KEYS.PLAY_COUNT));
  d.csgtIntroSeen = readRaw(BUFF.STORAGE_KEY_CSGT_INTRO) === '1';
  return d;
}

let cache: SaveData | null = null;
/** Chuỗi JSON gần nhất đã đồng bộ với localStorage (phát hiện khi người dùng xóa/sửa từ bên ngoài) */
let lastRaw: string | null = null;

function load(): SaveData {
  const raw = readRaw(STORAGE_KEYS.SAVE);
  if (cache && raw === lastRaw) return cache;

  // Người dùng vừa xóa localStorage từ bên ngoài (không cần F5): reset sạch về mặc định, không ghi đè ngược cache cũ
  if (raw === null && lastRaw !== null) {
    lastRaw = null;
    cache = defaultSave();
    return cache;
  }

  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      cache = sanitize(parsed);
      lastRaw = raw;
      if (parsed.version !== STORAGE_KEYS.SAVE_VERSION) persist();
      return cache;
    } catch {
      // JSON hỏng → thử migrate key cũ bên dưới
    }
  }

  // Trường hợp trình duyệt chặn localStorage: vẫn giữ cache trong phiên chơi
  if (cache) return cache;
  cache = migrateLegacy();
  persist();
  return cache;
}

function persist(): void {
  if (!cache) return;
  try {
    const json = JSON.stringify(cache);
    window.localStorage.setItem(STORAGE_KEYS.SAVE, json);
    lastRaw = json;
  } catch {
    // Bỏ qua nếu không thể ghi (ẩn danh / đầy bộ nhớ)
  }
}

/**
 * Lưu trữ dữ liệu người chơi: 1 object có version trong `cd141.save`.
 * Mọi thao tác đều an toàn khi localStorage bị chặn hoặc bị xóa giữa chừng.
 */
export const Storage = {
  /** Đọc lại từ localStorage (gọi khi nghi dữ liệu bị xóa từ bên ngoài) */
  reload(): void {
    cache = null;
    lastRaw = null;
    load();
  },

  /** Dữ liệu save (các hệ thống nội bộ có thể sửa rồi gọi save()) */
  get data(): SaveData {
    return load();
  },

  getWallet(): number {
    return load().wallet;
  },

  addWallet(amount: number): number {
    const s = load();
    s.wallet += Math.max(0, Math.floor(amount));
    persist();
    return s.wallet;
  },

  /** Trừ tiền nếu đủ, trả về true khi thành công */
  spendWallet(amount: number): boolean {
    const s = load();
    if (s.wallet < amount) return false;
    s.wallet -= amount;
    persist();
    return true;
  },

  getUpgradeLevel(buff: BuffType): number {
    return load().upgrades[buff];
  },

  setUpgradeLevel(buff: BuffType, level: number): void {
    load().upgrades[buff] = safeInt(level, 0, UPGRADE.MAX_LEVEL);
    persist();
  },

  getPlayCount(): number {
    return load().playCount;
  },

  incrementPlayCount(): number {
    const s = load();
    s.playCount += 1;
    persist();
    return s.playCount;
  },

  /** Cutscene bỏ qua được bằng 1 chạm từ lần chơi thứ 2 trở đi */
  canSkipCutscene(): boolean {
    return load().playCount >= 1;
  },

  hasSeenCsgtIntro(): boolean {
    return load().csgtIntroSeen;
  },

  hasFloodEnding(): boolean {
    return load().floodEnding;
  },

  unlockFloodEnding(): void {
    load().floodEnding = true;
    persist();
  },

  markCsgtIntroSeen(): void {
    load().csgtIntroSeen = true;
    persist();
  },

  hasClubPerk(): boolean {
    return load().clubPerk;
  },

  /** Bấm mở trang CLB: nhận quà hồi sinh và không mời lại nữa */
  grantClubPerk(): void {
    const s = load();
    s.clubPerk = true;
    s.clubPromptShown = true;
    persist();
  },

  /** Đặt lại trạng thái lời mời CLB (dùng khi test trong MENU DEV) */
  resetClubPerk(): void {
    const s = load();
    s.clubPerk = false;
    s.clubPromptShown = false;
    persist();
  },

  hasSeenTutorial(): boolean {
    return load().tutorialSeen;
  },

  markTutorialSeen(): void {
    load().tutorialSeen = true;
    persist();
  },

  hasSeenExpGuide(): boolean {
    return load().expGuideSeen;
  },

  markExpGuideSeen(): void {
    load().expGuideSeen = true;
    persist();
  },

  /** Cập nhật kỷ lục, trả về true nếu là kỷ lục mới */
  submitCasualScore(score: number): boolean {
    const s = load();
    if (score <= s.bestScoreCasual) return false;
    s.bestScoreCasual = Math.floor(score);
    persist();
    return true;
  },

  submitEndlessScore(score: number): boolean {
    const s = load();
    if (score <= s.bestScoreEndless) return false;
    s.bestScoreEndless = Math.floor(score);
    persist();
    return true;
  },

  submitEndlessDistance(meters: number): boolean {
    const s = load();
    if (meters <= s.bestDistance) return false;
    s.bestDistance = Math.floor(meters);
    persist();
    return true;
  },

  /** Ghi lại sau khi các hệ thống (nhiệm vụ, thành tựu) sửa trực tiếp vào data */
  save(): void {
    persist();
  },

  /** Hồ sơ cán bộ; tự sinh id theo timestamp lần đầu */
  getProfile(): Readonly<SaveProfile> {
    const s = load();
    if (!s.profile.playerId) {
      s.profile.playerId = `cb-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
      persist();
    }
    return s.profile;
  },

  setProfileName(name: string): void {
    this.getProfile();
    load().profile.name = name.trim().slice(0, 24);
    persist();
  },

  /** Ghi điểm cao nhất mọi chế độ; trả về true nếu là kỷ lục mới */
  submitOverall(score: number, mode: string): boolean {
    const s = load();
    if (score <= s.bestOverall.score) return false;
    s.bestOverall = { score: Math.floor(score), mode };
    persist();
    return true;
  },

  getSettings(): Readonly<SaveSettings> {
    return load().settings;
  },

  updateSettings(patch: Partial<SaveSettings>): void {
    const s = load();
    s.settings = { ...s.settings, ...patch };
    persist();
  },
};
