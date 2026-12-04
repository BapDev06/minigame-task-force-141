import { VOUCHER } from '../data/ending';
import type { RunSummary } from '../systems/ScoreSystem';
import type { GameMode } from '../systems/UpgradeSystem';
import { countUp, el, num, UiSound, vnd, wait } from './kit';
import { uiIcon } from './uiIcons';

export interface ResultOptions {
  mode: GameMode;
  loopReached: number;
  isNewRecord: boolean;
  walletBefore: number;
  walletAfter: number;
  /** Ván do bot tự chơi: không tính điểm */
  autoPlay?: boolean;
}

export interface ResultActions {
  onRetry: () => void;
  onMenu: () => void;
  onLeaderboard: () => void;
  onShare: () => void;
}

/**
 * Màn kết quả bố cục rõ ràng:
 * tiêu đề + sao → ĐIỂM số to chạy dần (kèm tiếng nảy số) → 3 ô thống kê →
 * hoạt cảnh "NỘP KHO BẠC NHÀ NƯỚC" (con dấu đỏ đóng xuống, ví chạy số) → nút Chơi lại / Menu / Xếp hạng.
 * Phần trên màn hình để trống cho cảnh 3D (công an còng tay cướp hoặc thở dài).
 */
export class ResultScreen {
  readonly root: HTMLDivElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly starsEl: HTMLDivElement;
  private readonly recordEl: HTMLDivElement;
  private readonly scoreEl: HTMLDivElement;
  private readonly statsEl: HTMLDivElement;
  private readonly rewardEl: HTMLDivElement;
  private readonly treasuryEl: HTMLDivElement;
  private readonly walletEl: HTMLSpanElement;
  private readonly stampEl: HTMLDivElement;
  private readonly rankEl: HTMLDivElement;
  private readonly actionsEl: HTMLDivElement;
  private token = 0;

  constructor(container: HTMLElement, a: ResultActions) {
    this.root = el('div', 'rs hidden');
    const card = el('div', 'rs-card');
    this.titleEl = el('h1', 'rs-title');
    this.starsEl = el('div', 'rs-stars');
    this.recordEl = el('div', 'rs-record hidden', 'KỶ LỤC MỚI!');
    const scoreWrap = el('div', 'rs-score-wrap', '<div class="rs-label">ĐIỂM</div>');
    this.scoreEl = el('div', 'rs-score', '0');
    scoreWrap.appendChild(this.scoreEl);
    this.statsEl = el('div', 'rs-stats');

    // Thẻ nhận thưởng 4.000đ (chỉ hiện khi hoàn thành trọn vẹn chế độ Thường)
    this.rewardEl = el('div', 'rs-reward hidden');
    this.rewardEl.innerHTML =
      `<div class="rs-rw-head">★ ${VOUCHER.REWARD_TITLE} ★</div>` +
      `<div class="rs-rw-val">NHẬN NGAY ${VOUCHER.AMOUNT.toUpperCase()}</div>` +
      `<div class="rs-rw-note">${VOUCHER.REWARD_NOTE}</div>`;

    this.treasuryEl = el('div', 'rs-treasury');
    this.treasuryEl.innerHTML = '<div class="rs-tr-head">KHO BẠC NHÀ NƯỚC</div>';
    const wrow = el('div', 'rs-tr-row', uiIcon('coins', 20));
    this.walletEl = el('span', 'rs-tr-wallet', '0đ');
    wrow.appendChild(this.walletEl);
    this.stampEl = el('div', 'rs-stamp', 'ĐÃ NỘP<br>KHO BẠC');
    this.treasuryEl.append(wrow, this.stampEl);

    this.rankEl = el('div', 'rs-rank');
    this.actionsEl = el('div', 'rs-actions');
    const retry = el('button', 'ui-btn ui-btn-primary rs-retry', `${uiIcon('retry')}<span>CHƠI LẠI</span>`);
    retry.type = 'button';
    retry.addEventListener('click', () => {
      UiSound.click();
      a.onRetry();
    });
    const small = el('div', 'rs-small');
    const mk = (icon: 'home' | 'trophy' | 'share', label: string, fn: () => void): HTMLButtonElement => {
      const b = el('button', 'ui-btn ui-btn-ghost', `${uiIcon(icon, 18)}<span>${label}</span>`);
      b.type = 'button';
      b.addEventListener('click', () => {
        UiSound.click();
        fn();
      });
      return b;
    };
    small.append(mk('home', 'Menu', a.onMenu), mk('trophy', 'Xếp hạng', a.onLeaderboard), mk('share', 'Chia sẻ', a.onShare));
    this.actionsEl.append(retry, small);

    card.append(this.titleEl, this.starsEl, this.recordEl, scoreWrap, this.statsEl, this.rewardEl, this.treasuryEl, this.rankEl, this.actionsEl);
    this.root.appendChild(card);
    container.appendChild(this.root);
  }

  setRank(text: string): void {
    this.rankEl.textContent = text;
  }

  async show(s: RunSummary, o: ResultOptions): Promise<void> {
    const token = ++this.token;
    const alive = (): boolean => token === this.token;
    this.root.classList.remove('hidden', 'win', 'lose');
    this.root.classList.add(s.won || o.mode === 'endless' ? 'win' : 'lose');
    this.titleEl.textContent =
      o.mode === 'endless' ? 'KẾT THÚC ENDLESS' : s.won ? 'BẮT GỌN!' : s.reason === 'escape' ? 'CƯỚP TẨU THOÁT' : 'NGÃ XE';
    this.treasuryEl.classList.toggle('hidden', o.autoPlay === true);
    this.starsEl.innerHTML = s.won
      ? Array.from({ length: 3 }, (_, i) => `<span class="${i < s.stars ? 'on' : ''}" style="animation-delay:${0.3 + i * 0.2}s">★</span>`).join('')
      : '';
    this.recordEl.classList.add('hidden');
    this.rewardEl.classList.add('hidden');
    this.rewardEl.classList.remove('pop');
    this.scoreEl.textContent = '0';
    this.rankEl.textContent = '';
    this.walletEl.textContent = vnd(o.walletBefore);
    this.stampEl.classList.remove('slam');
    this.actionsEl.classList.remove('show');

    const stat = (label: string, value: string): string => `<div class="rs-stat"><div>${value}</div><span>${label}</span></div>`;
    this.statsEl.innerHTML =
      (o.mode === 'endless' ? stat('Vòng', String(o.loopReached)) : stat('Né đòn', num(s.dodgeCount))) +
      stat('Quãng đường', `${num(s.distance)} m`) +
      stat('Thu hồi', vnd(s.moneyEarned));

    // Trình tự hoạt cảnh
    await wait(350);
    if (!alive()) return;
    await countUp(this.scoreEl, 0, s.finalScore, 1300);
    if (!alive()) return;
    if (o.isNewRecord) {
      this.recordEl.classList.remove('hidden');
      UiSound.stamp();
    }
    if (o.mode === 'casual' && s.won && !o.autoPlay) {
      this.rewardEl.classList.remove('hidden');
      this.rewardEl.classList.add('pop');
      UiSound.coin();
    }
    await wait(250);
    if (!alive()) return;
    if (o.autoPlay) {
      this.rankEl.textContent = 'TỰ CHƠI — KHÔNG TÍNH ĐIỂM';
      this.actionsEl.classList.add('show');
      return;
    }
    // Nộp kho bạc: đóng dấu rồi ví chạy số
    this.stampEl.classList.add('slam');
    UiSound.stamp();
    await wait(300);
    if (!alive()) return;
    await countUp(this.walletEl, o.walletBefore, o.walletAfter, 900, vnd);
    if (!alive()) return;
    UiSound.coin();
    this.actionsEl.classList.add('show');
  }

  hide(): void {
    this.token++;
    this.root.classList.add('hidden');
  }

  dispose(): void {
    this.root.remove();
  }
}
