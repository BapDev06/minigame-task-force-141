import type { SaveSettings } from '../save/Storage';

const KEY = 'cd141.perfLevel';
/** Ngưỡng FPS trung bình: thấp hơn thì hạ 1 nấc */
const MIN_FPS = 48;
/** Đo trung bình trong cửa sổ này (giây) */
const WINDOW_SEC = 2.5;
/** Sau khi hạ nấc, chờ ổn định rồi mới đo tiếp (giây) */
const SETTLE_SEC = 3;
const MAX_LEVEL = 3;

function readSaved(): number {
  try {
    return Number(localStorage.getItem(KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
}

/**
 * Tự hạ đồ hoạ khi máy không kham nổi (chỉ đo lúc đang chơi):
 * nấc 1 tắt bloom/DOF + bớt hạt · nấc 2 độ phân giải 1x · nấc 3 tắt bóng đổ, bớt người đi đường, bớt đèn động.
 * Lối chơi giữ nguyên. Nấc đã hạ được nhớ lại (lần sau bắt đầu thấp hơn 1 nấc để thử lại).
 */
export class PerfGovernor {
  level: number;
  private last = 0;
  private acc = 0;
  private frames = 0;
  private settle = SETTLE_SEC;

  constructor() {
    this.level = Math.max(0, Math.min(MAX_LEVEL, readSaved() - 1));
  }

  /** Cài đặt hiệu lực sau khi áp nấc hạ đồ hoạ */
  adjust(s: Readonly<SaveSettings>): SaveSettings {
    return {
      ...s,
      bloom: s.bloom && this.level < 1,
      dof: s.dof && this.level < 1,
      shadows: s.shadows && this.level < 3,
    };
  }

  /** Gọi mỗi khung hình; trả true khi vừa hạ nấc (cần áp lại cài đặt) */
  sample(now: number, playing: boolean): boolean {
    const dt = (now - this.last) / 1000;
    this.last = now;
    // Bỏ qua lúc không chơi, khung đầu và các lần tab bị ẩn
    if (!playing || dt <= 0 || dt > 0.25 || document.hidden) return false;
    if (this.settle > 0) {
      this.settle -= dt;
      return false;
    }
    this.acc += dt;
    this.frames += 1;
    if (this.acc < WINDOW_SEC) return false;
    const fps = this.frames / this.acc;
    this.acc = 0;
    this.frames = 0;
    if (fps >= MIN_FPS || this.level >= MAX_LEVEL) return false;
    this.level += 1;
    this.settle = SETTLE_SEC;
    try {
      localStorage.setItem(KEY, String(this.level));
    } catch {
      /* bỏ qua */
    }
    return true;
  }

  /** Nấc tự hạ hiện tại (đọc từ máy) để hiện trong Cài đặt */
  static savedLevel(): number {
    return readSaved();
  }

  /** Người chơi bấm "đặt lại" trong Cài đặt: về nấc 0, Game áp ở lần applySettings kế tiếp */
  private static resetPending = false;
  static requestReset(): void {
    PerfGovernor.resetPending = true;
    try {
      localStorage.setItem(KEY, '0');
    } catch {
      /* bỏ qua */
    }
  }
  consumeReset(): void {
    if (!PerfGovernor.resetPending) return;
    PerfGovernor.resetPending = false;
    this.level = 0;
    this.settle = SETTLE_SEC;
  }
}
