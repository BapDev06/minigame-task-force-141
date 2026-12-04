import { Fullscreen } from '../services/Fullscreen';
import { button, el, UiSound } from './kit';
import { uiIcon } from './uiIcons';

export interface PauseActions {
  onPause: () => void;
  onResume: () => void;
  onSettings: () => void;
  onQuit: () => void;
  /** Chỉ có ở chế độ debug: mở menu DEV */
  onDev?: () => void;
}

/**
 * Nút tạm dừng (góc trên trái khi đang chơi) + màn tạm dừng.
 * Tạm dừng được bằng nút, phím Esc / P hoặc nút Back của điện thoại (Game xử lý).
 */
export class PauseMenu {
  private readonly btn: HTMLButtonElement;
  private readonly overlay: HTMLDivElement;

  constructor(container: HTMLElement, a: PauseActions) {
    this.btn = el('button', 'pause-btn hidden', uiIcon('pause', 20));
    this.btn.type = 'button';
    this.btn.setAttribute('aria-label', 'Tạm dừng');
    this.btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      UiSound.click();
      a.onPause();
    });

    this.overlay = el('div', 'pause-overlay hidden');
    const card = el('div', 'pause-card');
    card.append(
      el('h2', 'pause-title', 'TẠM DỪNG'),
      button('TIẾP TỤC', a.onResume, 'primary', 'play'),
      button('Cài đặt', a.onSettings, 'ghost', 'settings'),
      ...(Fullscreen.supported ? [button('Toàn màn hình', () => void Fullscreen.toggle(), 'ghost', 'expand')] : []),
      button('Về menu', a.onQuit, 'ghost', 'home'),
    );
    if (a.onDev) card.appendChild(button('MENU DEV', a.onDev, 'danger', 'settings'));
    this.overlay.appendChild(card);
    container.append(this.btn, this.overlay);
  }

  /** Hiện / ẩn nút tạm dừng (chỉ khi đang chơi) */
  setButtonVisible(v: boolean): void {
    this.btn.classList.toggle('hidden', !v);
  }

  get isOpen(): boolean {
    return !this.overlay.classList.contains('hidden');
  }

  open(): void {
    this.overlay.classList.remove('hidden');
  }

  close(): void {
    this.overlay.classList.add('hidden');
  }

  dispose(): void {
    this.btn.remove();
    this.overlay.remove();
  }
}
