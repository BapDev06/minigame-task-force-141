import { el, iconButton } from './kit';

/**
 * Hộp thoại dùng chung: nền mờ, thẻ bật nảy vào (pop), đóng bằng nút X / bấm nền / Esc.
 * Mỗi lúc chỉ 1 hộp thoại; mở hộp mới sẽ thay nội dung hộp cũ.
 */
export class Modal {
  private readonly backdrop: HTMLDivElement;
  private readonly card: HTMLDivElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly bodyEl: HTMLDivElement;
  private onClose: (() => void) | null = null;
  private dismissible = true;
  /** Hẹn giờ ẩn sau hiệu ứng đóng — phải huỷ khi mở hộp mới ngay sau đó (vd chọn chế độ → hướng dẫn) */
  private hideTimer = 0;

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' && this.isOpen && this.dismissible) {
      e.stopPropagation();
      this.close();
    }
  };

  constructor(container: HTMLElement) {
    this.backdrop = el('div', 'ui-modal-backdrop hidden');
    this.card = el('div', 'ui-modal');
    const head = el('div', 'ui-modal-head');
    this.titleEl = el('h2', 'ui-modal-title');
    const closeBtn = iconButton('close', 'Đóng', () => this.close());
    closeBtn.classList.add('ui-modal-close');
    head.append(this.titleEl, closeBtn);
    this.bodyEl = el('div', 'ui-modal-body');
    this.card.append(head, this.bodyEl);
    this.backdrop.appendChild(this.card);
    this.backdrop.addEventListener('pointerdown', (e) => {
      if (e.target === this.backdrop && this.dismissible) this.close();
    });
    container.appendChild(this.backdrop);
    window.addEventListener('keydown', this.onKey);
  }

  get isOpen(): boolean {
    return !this.backdrop.classList.contains('hidden');
  }

  open(
    title: string,
    body: HTMLElement,
    opts: { onClose?: () => void; dismissible?: boolean; wide?: boolean; extraWide?: boolean } = {},
  ): void {
    window.clearTimeout(this.hideTimer);
    this.titleEl.textContent = title;
    this.bodyEl.replaceChildren(body);
    this.onClose = opts.onClose ?? null;
    this.dismissible = opts.dismissible !== false;
    this.card.classList.toggle('wide', opts.wide === true);
    this.card.classList.toggle('extra-wide', opts.extraWide === true);
    (this.card.querySelector('.ui-modal-close') as HTMLElement).style.display = this.dismissible ? '' : 'none';
    this.backdrop.classList.remove('hidden', 'closing');
    this.card.classList.remove('pop');
    void this.card.offsetWidth;
    this.card.classList.add('pop');
  }

  close(): void {
    if (!this.isOpen) return;
    this.backdrop.classList.add('closing');
    const cb = this.onClose;
    this.onClose = null;
    window.clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => this.backdrop.classList.add('hidden'), 160);
    cb?.();
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    this.backdrop.remove();
  }
}
