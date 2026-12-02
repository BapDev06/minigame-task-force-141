import { CLUB } from '../config';

export interface ReviveOfferOptions {
  /** 'club-invite': lần đầu mời ghé CLB; 'perk': đã có quà CLB → hồi sinh miễn phí */
  kind: 'club-invite' | 'perk';
  /** Link trang CLB cần mở */
  url: string;
  onRevive: () => void;
  onDecline: () => void;
}

/**
 * Hộp mời hồi sinh khi ngã xe:
 * - Lần đầu: mời mở trang CLB → bấm mở link thì được hồi sinh ngay và giữ quà "1 lần hồi sinh / ván" cho các lần sau.
 * - Đã có quà: hỏi dùng lượt hồi sinh miễn phí của ván này.
 */
export class ReviveOffer {
  private readonly overlay: HTMLDivElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly textEl: HTMLParagraphElement;
  private readonly okBtn: HTMLButtonElement;
  private readonly noBtn: HTMLButtonElement;
  private opts: ReviveOfferOptions | null = null;

  constructor(container: HTMLElement) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'screen-overlay revive-overlay hidden';
    const card = document.createElement('div');
    card.className = 'gameover-card revive-card';
    this.titleEl = document.createElement('h2');
    this.titleEl.className = 'screen-heading';
    this.textEl = document.createElement('p');
    this.textEl.className = 'gameover-stats';
    this.okBtn = document.createElement('button');
    this.okBtn.type = 'button';
    this.okBtn.className = 'gameover-btn';
    this.noBtn = document.createElement('button');
    this.noBtn.type = 'button';
    this.noBtn.className = 'gameover-btn secondary-btn';
    card.append(this.titleEl, this.textEl, this.okBtn, this.noBtn);
    this.overlay.appendChild(card);
    container.appendChild(this.overlay);

    this.okBtn.addEventListener('click', () => {
      const o = this.opts;
      if (!o) return;
      if (o.kind === 'club-invite') {
        // Mở link trong tab mới ngay trong sự kiện bấm (tránh bị chặn popup)
        window.open(o.url, '_blank', 'noopener');
      }
      this.hide();
      o.onRevive();
    });
    this.noBtn.addEventListener('click', () => {
      const o = this.opts;
      this.hide();
      o?.onDecline();
    });
  }

  get isOpen(): boolean {
    return this.opts !== null;
  }

  show(opts: ReviveOfferOptions): void {
    this.opts = opts;
    if (opts.kind === 'club-invite') {
      this.titleEl.textContent = `GHÉ ${CLUB.NAME.toUpperCase()}`;
      this.textEl.textContent =
        `Mở trang ${CLB_LABEL()} để nhận quà: HỒI SINH MIỄN PHÍ ngay bây giờ ` + 'và thêm 1 lần hồi sinh ở mọi ván sau!';
      this.okBtn.textContent = 'MỞ TRANG CLB & HỒI SINH';
      this.noBtn.textContent = 'Thôi, kết thúc ván';
    } else {
      this.titleEl.textContent = 'HỒI SINH MIỄN PHÍ';
      this.textEl.textContent = `Quà của ${CLB_LABEL()}: mỗi ván được hồi sinh 1 lần. Chạy tiếp chứ?`;
      this.okBtn.textContent = 'HỒI SINH';
      this.noBtn.textContent = 'Kết thúc ván';
    }
    this.overlay.classList.remove('hidden');
  }

  hide(): void {
    this.opts = null;
    this.overlay.classList.add('hidden');
  }

  dispose(): void {
    this.overlay.remove();
  }
}

/** Link CLB: biến môi trường build VITE_CLUB_URL ưu tiên hơn config.ts */
export function clubUrl(): string {
  const env = (import.meta.env.VITE_CLUB_URL as string | undefined) ?? '';
  return env.trim() || CLUB.URL;
}

function CLB_LABEL(): string {
  return CLUB.NAME;
}
