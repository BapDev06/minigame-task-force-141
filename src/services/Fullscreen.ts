/**
 * Toàn màn hình + khoá màn dọc (Android Chrome hỗ trợ; iPhone Safari không có API cho trang web → ẩn nút).
 */
type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };

export const Fullscreen = {
  get supported(): boolean {
    const d = document.documentElement as FsEl;
    return typeof d.requestFullscreen === 'function' || typeof d.webkitRequestFullscreen === 'function';
  },

  get active(): boolean {
    const d = document as FsDoc;
    return !!(d.fullscreenElement ?? d.webkitFullscreenElement);
  },

  async toggle(): Promise<void> {
    const d = document as FsDoc;
    try {
      if (this.active) {
        await (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.());
        return;
      }
      const root = document.documentElement as FsEl;
      await (root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen?.());
      // Game chơi màn dọc: thử khoá hướng (lỗi thì bỏ qua — nhiều trình duyệt không cho)
      const so = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      await so.lock?.('portrait').catch(() => undefined);
    } catch {
      /* trình duyệt từ chối: giữ nguyên */
    }
  },

  /** Báo khi vào / thoát toàn màn hình (cập nhật chữ trên nút) */
  onChange(cb: () => void): void {
    document.addEventListener('fullscreenchange', cb);
    document.addEventListener('webkitfullscreenchange', cb);
  },
};
