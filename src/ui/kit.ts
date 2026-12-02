import { uiIcon, type UiIcon } from './uiIcons';

/**
 * Âm thanh giao diện: Game gắn hàm thật (AudioSystem) lúc khởi động; UI chỉ gọi qua đây.
 */
export const UiSound = {
  click: (): void => {},
  tick: (): void => {},
  stamp: (): void => {},
  coin: (): void => {},
};

/** Tạo phần tử nhanh */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

/**
 * Nút kiểu game: nảy khi bấm, có tiếng "pop". variant: primary (vàng), danger (đỏ), ghost, icon.
 */
export function button(label: string, onClick: () => void, variant = 'primary', icon?: UiIcon): HTMLButtonElement {
  const b = el('button', `ui-btn ui-btn-${variant}`);
  b.type = 'button';
  b.innerHTML = `${icon ? uiIcon(icon) : ''}<span>${label}</span>`;
  b.addEventListener('click', () => {
    UiSound.click();
    onClick();
  });
  return b;
}

/** Nút tròn chỉ có icon (thanh trên cùng) */
export function iconButton(icon: UiIcon, title: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', 'ui-icon-btn', uiIcon(icon, 22));
  b.type = 'button';
  b.title = title;
  b.setAttribute('aria-label', title);
  b.addEventListener('click', () => {
    UiSound.click();
    onClick();
  });
  return b;
}

export const vnd = (n: number): string => `${Math.round(n).toLocaleString('vi-VN')}đ`;
export const num = (n: number): string => Math.round(n).toLocaleString('vi-VN');

/**
 * Số chạy từ `from` tới `to` (ease-out) kèm tiếng "tích" nảy số; trả về Promise khi chạy xong.
 */
export function countUp(target: HTMLElement, from: number, to: number, durMs: number, format: (n: number) => string = num): Promise<void> {
  return new Promise((resolve) => {
    if (durMs <= 0 || from === to) {
      target.textContent = format(to);
      resolve();
      return;
    }
    const start = performance.now();
    let lastTick = 0;
    const step = (now: number): void => {
      const t = Math.min(1, (now - start) / durMs);
      const e = 1 - Math.pow(1 - t, 3);
      target.textContent = format(from + (to - from) * e);
      if (now - lastTick > 55 && t < 1) {
        lastTick = now;
        UiSound.tick();
      }
      if (t < 1) requestAnimationFrame(step);
      else {
        target.classList.remove('bump');
        void target.offsetWidth;
        target.classList.add('bump');
        resolve();
      }
    };
    requestAnimationFrame(step);
  });
}

export const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
