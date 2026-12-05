import { DATA_RESET, LEADERBOARD } from '../config';
import { resetOldDataOnce } from '../save/DataReset';
import { Storage } from '../save/Storage';
import type { GameMode } from '../systems/UpgradeSystem';

/** 1 dòng bảng xếp hạng trên mockapi (mỗi cán bộ giữ tối đa 1 bản ghi cho Thường và 1 bản ghi cho Endless) */
export interface LeaderboardEntry {
  id: string;
  playerId: string;
  name: string;
  score: number;
  /** 'casual' | 'endless' — cờ phân biệt chế độ */
  mode: string;
  updatedAt?: number;
}

export interface SplitLeaderboard {
  casual: LeaderboardEntry[];
  endless: LeaderboardEntry[];
}

export class LeaderboardError extends Error {}

function endpointUrl(): string {
  return LEADERBOARD.BASE_URL.replace(':endpoint', LEADERBOARD.ENDPOINT);
}

/** Chuẩn hóa mode từ dữ liệu cũ/mới (giữ nguyên mọi bản ghi cũ, thiếu mode coi như 'casual') */
export function normalizeLeaderboardMode(mode?: string): GameMode {
  return mode === 'endless' ? 'endless' : 'casual';
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), LEADERBOARD.TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, headers: { 'Content-Type': 'application/json' } });
    // mockapi trả 404 cả khi lọc không có kết quả lẫn khi chưa tạo resource:
    // GET → coi như danh sách rỗng; ghi (POST/PUT) → báo chưa sẵn sàng
    if (res.status === 404) {
      if (!init?.method || init.method === 'GET') return [] as unknown as T;
      throw new LeaderboardError(`Bảng xếp hạng chưa sẵn sàng (thiếu resource "${LEADERBOARD.ENDPOINT}" trên mockapi)`);
    }
    if (!res.ok) throw new LeaderboardError(`Máy chủ xếp hạng lỗi ${res.status}`);
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof LeaderboardError) throw e;
    throw new LeaderboardError('Không kết nối được máy chủ xếp hạng');
  } finally {
    window.clearTimeout(timer);
  }
}

/** Sau mốc reset: không hiện thành tích ghi trước mốc (phòng bản ghi cũ còn sót trên máy chủ) */
function sinceReset(list: LeaderboardEntry[]): LeaderboardEntry[] {
  if (Date.now() < DATA_RESET.CUTOFF_MS) return [...list];
  return list.filter((e) => (e.updatedAt ?? 0) >= DATA_RESET.CUTOFF_MS);
}

function splitAndSort(list: LeaderboardEntry[], limitPerMode: number): SplitLeaderboard {
  const casual: LeaderboardEntry[] = [];
  const endless: LeaderboardEntry[] = [];
  for (const e of sinceReset(list)) {
    if (normalizeLeaderboardMode(e.mode) === 'endless') endless.push(e);
    else casual.push(e);
  }
  casual.sort((a, b) => b.score - a.score);
  endless.sort((a, b) => b.score - a.score);
  return {
    casual: casual.slice(0, limitPerMode),
    endless: endless.slice(0, limitPerMode),
  };
}

function findLowest(entries: readonly LeaderboardEntry[]): LeaderboardEntry | null {
  let lowest: LeaderboardEntry | null = null;
  for (const e of entries) {
    if (!lowest || e.score < lowest.score) lowest = e;
  }
  return lowest;
}

/**
 * Bảng xếp hạng qua mockapi (`LEADERBOARD.BASE_URL` có `:endpoint`),
 * dùng chung 1 resource (giữ nguyên toàn bộ dữ liệu cũ) nhưng tách riêng 2 bảng Thường & Endless
 * với hạn mức chia 50/50 (`MAX_PER_MODE = 50` mỗi chế độ trong tổng `MAX_RECORDS = 100`).
 */
export const LeaderboardApi = {
  /** Tải toàn bộ bản ghi trên mockapi trong 1 lượt GET */
  async fetchAll(): Promise<LeaderboardEntry[]> {
    const url = `${endpointUrl()}?page=1&limit=${LEADERBOARD.MAX_RECORDS + 1}`;
    const list = await request<LeaderboardEntry[]>(url);
    return Array.isArray(list) ? list : [];
  },

  /** Lấy đồng thời cả 2 bảng xếp hạng Thường và Endless (tối đa 50 mỗi bảng) */
  async topSplit(limitPerMode: number = LEADERBOARD.TOP_LIMIT): Promise<SplitLeaderboard> {
    const all = await this.fetchAll();
    return splitAndSort(all, limitPerMode);
  },

  /** Lấy riêng top 1 chế độ */
  async top(mode?: GameMode, limit: number = LEADERBOARD.TOP_LIMIT): Promise<LeaderboardEntry[]> {
    const all = await this.fetchAll();
    if (!mode) return sinceReset(all).sort((a, b) => b.score - a.score).slice(0, limit);
    const split = splitAndSort(all, limit);
    return split[mode];
  },

  /**
   * Thêm bản ghi mới cho 1 chế độ với quota 50/50:
   * - Chế độ chưa đủ 50 bản ghi & tổng < 100 → POST mới.
   * - Chế độ chưa đủ 50 bản ghi nhưng tổng đã đầy 100 (dữ liệu cũ bị lệch) → ghi đè bản ghi thấp nhất của chế độ đang > 50.
   * - Chế độ đã đủ 50 bản ghi → ghi đè bản ghi thấp nhất trong cùng chế độ nếu điểm mới cao hơn.
   */
  async insertForMode(body: Omit<LeaderboardEntry, 'id'>, all: LeaderboardEntry[]): Promise<void> {
    const mode = normalizeLeaderboardMode(body.mode);
    const sameMode = all.filter((e) => normalizeLeaderboardMode(e.mode) === mode);

    if (sameMode.length < LEADERBOARD.MAX_PER_MODE) {
      if (all.length < LEADERBOARD.MAX_RECORDS) {
        await request(endpointUrl(), { method: 'POST', body: JSON.stringify(body) });
        return;
      }
      // Tổng đã đầy 100 vì dữ liệu cũ lệch về chế độ kia → lấy slot thấp nhất từ chế độ đang dư > 50
      const otherMode = all.filter((e) => normalizeLeaderboardMode(e.mode) !== mode);
      const victim = findLowest(otherMode.length > LEADERBOARD.MAX_PER_MODE ? otherMode : all);
      if (victim) {
        await request(`${endpointUrl()}/${victim.id}`, { method: 'PUT', body: JSON.stringify(body) });
      }
      return;
    }

    const lowest = findLowest(sameMode);
    if (lowest && body.score > lowest.score) {
      await request(`${endpointUrl()}/${lowest.id}`, { method: 'PUT', body: JSON.stringify(body) });
    }
  },

  /**
   * Đẩy điểm cao nhất của 1 chế độ cụ thể (hoặc cả 2 chế độ nếu không truyền `mode`).
   * Trả về hạng hiện tại trong bảng của chế độ đó (null nếu ngoài top / debug / lỗi).
   */
  async submitBest(mode?: GameMode): Promise<number | null> {
    if (new URLSearchParams(window.location.search).get('debug') === '1') return null;
    resetOldDataOnce();
    const profile = Storage.getProfile();
    if (!profile.name) return null;

    const modesToSync: GameMode[] = mode ? [mode] : ['casual', 'endless'];
    let all = await this.fetchAll();
    let changed = false;

    for (const m of modesToSync) {
      const localBest = m === 'endless' ? Storage.data.bestScoreEndless : Storage.data.bestScoreCasual;
      const existing = all.find(
        (e) => e.playerId === profile.playerId && normalizeLeaderboardMode(e.mode) === m,
      );

      if (!existing) {
        if (localBest <= 0) continue;
        const body = {
          playerId: profile.playerId,
          name: profile.name,
          score: localBest,
          mode: m,
          updatedAt: Date.now(),
        };
        await this.insertForMode(body, all);
        changed = true;
        // Tải lại danh sách trước khi xử lý chế độ thứ 2 để quota 50/50 chính xác
        if (modesToSync.length > 1) all = await this.fetchAll();
      } else if (localBest > existing.score || existing.name !== profile.name) {
        const keepScore = Math.max(localBest, existing.score);
        const body = {
          playerId: profile.playerId,
          name: profile.name,
          score: keepScore,
          mode: m,
          updatedAt: Date.now(),
        };
        await request(`${endpointUrl()}/${existing.id}`, { method: 'PUT', body: JSON.stringify(body) });
        changed = true;
      }
    }

    if (!mode) return null;
    if (changed) all = await this.fetchAll();
    const ranked = splitAndSort(all, LEADERBOARD.MAX_PER_MODE)[mode];
    const idx = ranked.findIndex((e) => e.playerId === profile.playerId);
    return idx >= 0 ? idx + 1 : null;
  },
};
