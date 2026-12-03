/**
 * Mở trang CLB đúng kiểu thiết bị:
 * - PC: tab mới.
 * - Điện thoại: link Facebook thì mở thẳng app Facebook (scheme fb://), link khác thì tab mới.
 * Phải gọi ngay trong sự kiện bấm để trình duyệt không chặn.
 */

/** Điện thoại / máy tính bảng (kể cả iPadOS báo là Mac) */
export function isMobileDevice(): boolean {
  const ua = navigator.userAgent;
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
  return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
}

function isFacebookUrl(url: string): boolean {
  try {
    return /(^|\.)facebook\.com$|(^|\.)fb\.com$/i.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** Deep link mở trang trong app Facebook (chạy cả iOS lẫn Android) */
function facebookAppUrl(url: string): string {
  return `fb://facewebmodal/f?href=${encodeURIComponent(url)}`;
}

/** Mở trên trình duyệt (tab mới) */
export function openClubInBrowser(url: string): void {
  window.open(url, '_blank', 'noopener');
}

/** Trả 'app' nếu đã thử mở bằng app (có thể cần nút dự phòng mở trình duyệt), 'browser' nếu mở tab mới */
export function openClubLink(url: string): 'app' | 'browser' {
  if (isMobileDevice() && isFacebookUrl(url)) {
    window.location.href = facebookAppUrl(url);
    return 'app';
  }
  openClubInBrowser(url);
  return 'browser';
}
