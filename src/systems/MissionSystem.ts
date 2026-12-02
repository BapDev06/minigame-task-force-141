import { ACHIEVEMENTS, DAILY_COUNT, DAILY_POOL, type MissionDef, type RunStatKey } from '../data/missions';
import { Storage } from '../save/Storage';

export type RunStats = Record<RunStatKey, number>;

export interface MissionView {
  id: string;
  text: string;
  progress: number;
  target: number;
  reward: number;
  done: boolean;
  claimed: boolean;
}

/** Ngày địa phương dạng YYYY-MM-DD (nhiệm vụ đổi lúc 0h) */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Băm chuỗi ngày thành số để chọn nhiệm vụ cố định theo ngày */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function label(def: MissionDef): string {
  return def.text.replace('{n}', def.target.toLocaleString('vi-VN'));
}

/**
 * Nhiệm vụ hằng ngày (3 nhiệm vụ/ngày) + thành tựu vĩnh viễn.
 * Ghi nhận theo từng ván qua `recordRun`, người chơi bấm Nhận để cộng tiền vào ví.
 */
export const MissionSystem = {
  /** Đảm bảo danh sách nhiệm vụ đúng ngày hôm nay (sang ngày mới thì đổi bộ mới) */
  ensureToday(): void {
    const data = Storage.data;
    const t = today();
    if (data.daily.date === t && data.daily.ids.length === DAILY_COUNT) return;
    const pool = [...DAILY_POOL];
    let seed = hash(t);
    const ids: string[] = [];
    while (ids.length < DAILY_COUNT && pool.length > 0) {
      seed = (seed * 1103515245 + 12345) >>> 0;
      ids.push(pool.splice(seed % pool.length, 1)[0].id);
    }
    data.daily = { date: t, ids, progress: {}, claimed: [] };
    Storage.save();
  },

  /** Ghi nhận kết quả 1 ván vào nhiệm vụ ngày + thống kê thành tựu */
  recordRun(run: RunStats): void {
    this.ensureToday();
    const data = Storage.data;
    for (const id of data.daily.ids) {
      const def = DAILY_POOL.find((d) => d.id === id);
      if (!def) continue;
      const v = run[def.stat] ?? 0;
      const cur = data.daily.progress[id] ?? 0;
      data.daily.progress[id] = def.agg === 'max' ? Math.max(cur, v) : cur + v;
    }
    for (const [k, v] of Object.entries(run) as Array<[RunStatKey, number]>) {
      const cur = data.stats[k] ?? 0;
      data.stats[k] = k === 'loop' ? Math.max(cur, v) : cur + v;
    }
    Storage.save();
  },

  daily(): MissionView[] {
    this.ensureToday();
    const data = Storage.data;
    return data.daily.ids
      .map((id) => DAILY_POOL.find((d) => d.id === id))
      .filter((d): d is MissionDef => !!d)
      .map((def) => {
        const progress = Math.min(def.target, data.daily.progress[def.id] ?? 0);
        return { id: def.id, text: label(def), progress, target: def.target, reward: def.reward, done: progress >= def.target, claimed: data.daily.claimed.includes(def.id) };
      });
  },

  achievements(): MissionView[] {
    const data = Storage.data;
    return ACHIEVEMENTS.map((def) => {
      const progress = Math.min(def.target, data.stats[def.stat] ?? 0);
      return { id: def.id, text: label(def), progress, target: def.target, reward: def.reward, done: progress >= def.target, claimed: data.achievementsClaimed.includes(def.id) };
    });
  },

  /** Nhận thưởng; trả về số tiền nhận (0 nếu chưa đạt / đã nhận) */
  claim(id: string): number {
    const data = Storage.data;
    const view = [...this.daily(), ...this.achievements()].find((m) => m.id === id);
    if (!view || !view.done || view.claimed) return 0;
    if (id.startsWith('d_')) data.daily.claimed.push(id);
    else data.achievementsClaimed.push(id);
    Storage.save();
    Storage.addWallet(view.reward);
    return view.reward;
  },

  /** Số phần thưởng đang chờ nhận (chấm đỏ trên nút Nhiệm vụ) */
  claimableCount(): number {
    return [...this.daily(), ...this.achievements()].filter((m) => m.done && !m.claimed).length;
  },
};
