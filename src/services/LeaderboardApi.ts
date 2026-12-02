import { LEADERBOARD } from '../config';
import { Storage } from '../save/Storage';

/** 1 dòng bảng xếp hạng trên mockapi (mỗi cán bộ 1 bản ghi = điểm cao nhất mọi chế độ) */
export interface LeaderboardEntry {
  id: string;
  playerId: string;
  name: string;
  score: number;
  /** 'casual' | 'endless' — cờ phân biệt chế độ đạt điểm cao nhất */
  mode: string;
  updatedAt?: number;
}

export class LeaderboardError extends Error {}

function endpointUrl(): string {
  return LEADERBOARD.BASE_URL.replace(':endpoint', LEADERBOARD.ENDPOINT);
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

/**
 * Bảng xếp hạng qua mockapi (`LEADERBOARD.BASE_URL` có `:endpoint`).
 * Mỗi cán bộ (playerId sinh theo timestamp, tên được trùng) giữ 1 bản ghi điểm cao nhất,
 * trộn cả Thường lẫn Endless, kèm cờ `mode`.
 */
export const LeaderboardApi = {
  async top(limit: number = LEADERBOARD.TOP_LIMIT): Promise<LeaderboardEntry[]> {
    const url = `${endpointUrl()}?sortBy=score&order=desc&page=1&limit=${limit}`;
    const list = await request<LeaderboardEntry[]>(url);
    return Array.isArray(list) ? list.sort((a, b) => b.score - a.score) : [];
  },

  /** Bản ghi của chính mình (mockapi lọc theo "chứa" nên kiểm tra lại cho khớp tuyệt đối) */
  async mine(): Promise<LeaderboardEntry | null> {
    const { playerId } = Storage.getProfile();
    const list = await request<LeaderboardEntry[]>(`${endpointUrl()}?playerId=${encodeURIComponent(playerId)}`);
    return (Array.isArray(list) ? list : []).find((e) => e.playerId === playerId) ?? null;
  },

  /**
   * Đẩy điểm cao nhất của mình lên (chỉ ghi đè khi điểm mới cao hơn; đổi tên thì cập nhật tên).
   * Trả về hạng hiện tại trong top (null nếu ngoài top / lỗi).
   */
  async submitBest(): Promise<number | null> {
    const profile = Storage.getProfile();
    const best = Storage.data.bestOverall;
    if (!profile.name || best.score <= 0) return null;
    const existing = await this.mine();
    const body = { playerId: profile.playerId, name: profile.name, score: best.score, mode: best.mode, updatedAt: Date.now() };
    if (!existing) {
      await request(endpointUrl(), { method: 'POST', body: JSON.stringify(body) });
    } else if (best.score > existing.score || existing.name !== profile.name) {
      const keep = best.score > existing.score ? body : { ...body, score: existing.score, mode: existing.mode };
      await request(`${endpointUrl()}/${existing.id}`, { method: 'PUT', body: JSON.stringify(keep) });
    }
    const top = await this.top(100);
    const idx = top.findIndex((e) => e.playerId === profile.playerId);
    return idx >= 0 ? idx + 1 : null;
  },
};
