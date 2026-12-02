import { STORAGE_KEYS } from '../config';

/**
 * Lưu trữ dữ liệu người chơi vào localStorage (tiền tố `cd141.`).
 * Bọc try/catch để không lỗi trên trình duyệt bật chế độ ẩn danh/chặn storage.
 */
export const Storage = {
  getWallet(): number {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.WALLET);
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
    } catch {
      return 0;
    }
  },

  addWallet(amount: number): number {
    const next = this.getWallet() + Math.max(0, Math.floor(amount));
    try {
      window.localStorage.setItem(STORAGE_KEYS.WALLET, String(next));
    } catch {
      // Bỏ qua nếu không thể ghi localStorage
    }
    return next;
  },

  getPlayCount(): number {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.PLAY_COUNT);
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
    } catch {
      return 0;
    }
  },

  incrementPlayCount(): number {
    const next = this.getPlayCount() + 1;
    try {
      window.localStorage.setItem(STORAGE_KEYS.PLAY_COUNT, String(next));
    } catch {
      // Bỏ qua nếu không thể ghi localStorage
    }
    return next;
  },

  /** Cutscene bỏ qua được bằng 1 chạm từ lần chơi thứ 2 trở đi */
  canSkipCutscene(): boolean {
    return this.getPlayCount() >= 1;
  },
};
