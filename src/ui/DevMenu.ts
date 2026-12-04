import { el, UiSound } from './kit';

/** Một nút trong menu DEV: bấm là chạy; `on` (nếu có) cho biết công tắc đang bật hay tắt */
export interface DevItem {
  label: string;
  run: () => void;
  on?: () => boolean;
  /** Bấm xong thì đóng menu và chơi tiếp (vd. nhảy phase, nhận buff) */
  resume?: boolean;
}

export interface DevSection {
  title: string;
  items: DevItem[];
}

/**
 * Menu DEV (chỉ khi URL có ?debug=1), mở từ màn Tạm dừng.
 * Chỉ dựng giao diện; mọi hành động do Game truyền vào.
 */
export function buildDevMenu(sections: DevSection[], resume: () => void): HTMLElement {
  const wrap = el('div', 'dev-menu');
  const render = (): void => {
    wrap.replaceChildren();
    for (const sec of sections) {
      if (sec.items.length === 0) continue;
      wrap.appendChild(el('div', 'dev-sec-title', sec.title));
      const grid = el('div', 'dev-grid');
      for (const it of sec.items) {
        const on = it.on?.();
        const b = el('button', `dev-btn${on === undefined ? '' : on ? ' on' : ' off'}`, it.label);
        b.type = 'button';
        b.addEventListener('click', () => {
          UiSound.click();
          // Đóng menu + chơi tiếp TRƯỚC rồi mới chạy (nhảy phase / thắng ngay cần trạng thái Playing)
          if (it.resume) resume();
          it.run();
          if (!it.resume) render();
        });
        grid.appendChild(b);
      }
      wrap.appendChild(grid);
    }
  };
  render();
  return wrap;
}
