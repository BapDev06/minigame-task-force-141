import { CLUB } from '../config';
import { openClubInBrowser, openClubLink } from '../services/ClubLink';

export interface ReviveOfferOptions {
  /** 'club-invite': lần đầu mời ghé CLB; 'perk': đã có quà CLB → hồi sinh miễn phí */
  kind: 'club-invite' | 'perk';
  /** Link trang CLB cần mở */
  url: string;
  /** Vừa mở trang CLB (ghi nhận quà ngay, phòng khi người chơi không quay lại bấm tiếp) */
  onClubOpened?: () => void;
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
  private readonly browserBtn: HTMLButtonElement;
  /** Đã mở trang CLB, đang ở bước xác nhận nhận quà */
  private confirming = false;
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
    // Điện thoại không có app Facebook: nút dự phòng mở bằng trình duyệt
    this.browserBtn = document.createElement('button');
    this.browserBtn.type = 'button';
    this.browserBtn.className = 'gameover-btn secondary-btn hidden';
    this.browserBtn.textContent = 'Chưa mở được app? Mở bằng trình duyệt';
    card.append(this.titleEl, this.textEl, this.okBtn, this.browserBtn, this.noBtn);
    this.overlay.appendChild(card);
    container.appendChild(this.overlay);

    this.okBtn.addEventListener('click', () => {
      const o = this.opts;
      if (!o) return;
      if (o.kind === 'club-invite' && !this.confirming) {
        // Mở ngay trong sự kiện bấm (tránh bị chặn popup); chưa chơi liền mà chuyển sang hộp xác nhận nhận quà
        const how = openClubLink(o.url);
        o.onClubOpened?.();
        this.showConfirm(how === 'app');
        return;
      }
      this.hide();
      o.onRevive();
    });
    this.browserBtn.addEventListener('click', () => {
      if (this.opts) openClubInBrowser(this.opts.url);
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
    this.confirming = false;
    this.browserBtn.classList.add('hidden');
    this.noBtn.classList.remove('hidden');
    if (opts.kind === 'club-invite') {
      this.titleEl.textContent = `GHÉ ${CLUB.NAME.toUpperCase()}`;
      this.textEl.textContent =
        `Mở trang ${CLB_LABEL()} để nhận quà: HỒI SINH MIỄN PHÍ ngay bây giờ ` + 'và thêm 1 lần hồi sinh ở mọi ván sau!';
      this.okBtn.textContent = 'MỞ TRANG CLB';
      this.noBtn.textContent = 'Thôi, kết thúc ván';
    } else {
      this.titleEl.textContent = 'HỒI SINH MIỄN PHÍ';
      this.textEl.textContent = `Quà của ${CLB_LABEL()}: mỗi ván được hồi sinh 1 lần. Chạy tiếp chứ?`;
      this.okBtn.textContent = 'HỒI SINH';
      this.noBtn.textContent = 'Kết thúc ván';
    }
    this.overlay.classList.remove('hidden');
  }

  /** Bước 2: xác nhận đã nhận lượt hồi sinh miễn phí, bấm để chạy tiếp */
  private showConfirm(viaApp: boolean): void {
    this.confirming = true;
    this.titleEl.textContent = 'ĐÃ NHẬN QUÀ!';
    this.textEl.textContent =
      `Cảm ơn đã ghé ${CLB_LABEL()}! Bạn nhận được 1 lượt HỒI SINH MIỄN PHÍ ngay bây giờ ` + 'và thêm 1 lần hồi sinh ở mọi ván sau.';
    this.okBtn.textContent = 'HỒI SINH & CHẠY TIẾP';
    this.browserBtn.classList.toggle('hidden', !viaApp);
    this.noBtn.classList.add('hidden');
  }

  hide(): void {
    this.opts = null;
    this.confirming = false;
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
