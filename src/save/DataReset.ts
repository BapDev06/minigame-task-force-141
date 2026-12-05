import { DATA_RESET } from '../config';
import { Storage } from './Storage';

/**
 * Xoá dữ liệu cũ trên máy đúng 1 lần cho mỗi đợt reset (`DATA_RESET`).
 * Gọi lúc mở game và trước khi gửi điểm (tab mở sẵn từ trước mốc không đẩy lại điểm cũ).
 * Thứ tự: XOÁ trước rồi mới đánh cờ; không tải lại trang nên không thể lặp vô hạn.
 */
export function resetOldDataOnce(): void {
  if (Date.now() < DATA_RESET.CUTOFF_MS) return;
  try {
    if (window.localStorage.getItem(DATA_RESET.FLAG_KEY) === DATA_RESET.ID) return;
    window.localStorage.clear();
    window.localStorage.setItem(DATA_RESET.FLAG_KEY, DATA_RESET.ID);
  } catch {
    return; // trình duyệt chặn storage: không có gì để xoá
  }
  Storage.reload();
}
