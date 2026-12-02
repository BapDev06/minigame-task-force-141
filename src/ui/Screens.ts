import { formatVnd, type RunSummary } from '../systems/ScoreSystem';

export interface ScreensCallbacks {
  onStartCasual: () => void;
  onRetry: () => void;
  onBackToMenu: () => void;
}

/**
 * Các màn hình tạm thời (Phase 6):
 * - Menu chính (hiển thị ví tiền + nút Chơi Casual 190s)
 * - Bảng kết quả (thắng/thua, sao, điểm, tiền nhặt, tổng ví, Chơi lại / Về Menu)
 */
export class Screens {
  private readonly menuOverlay: HTMLDivElement;
  private readonly menuWalletEl: HTMLDivElement;

  private readonly resultOverlay: HTMLDivElement;
  private readonly resultTitleEl: HTMLHeadingElement;
  private readonly resultStarsEl: HTMLDivElement;
  private readonly resultStatsEl: HTMLParagraphElement;

  constructor(container: HTMLElement, callbacks: ScreensCallbacks) {
    // 1. Màn hình Menu chính
    this.menuOverlay = document.createElement('div');
    this.menuOverlay.className = 'screen-overlay';

    const menuCard = document.createElement('div');
    menuCard.className = 'gameover-card menu-card';

    const badge = document.createElement('div');
    badge.className = 'menu-badge';
    badge.textContent = 'TỔ CÔNG TÁC ĐẶC BIỆT';

    const title = document.createElement('h1');
    title.className = 'menu-title';
    title.textContent = 'CHIẾN DỊCH 141';

    const subtitle = document.createElement('p');
    subtitle.className = 'menu-subtitle';
    subtitle.textContent = 'Truy đuổi 190 giây qua phố đêm Việt Nam';

    this.menuWalletEl = document.createElement('div');
    this.menuWalletEl.className = 'menu-wallet';
    this.menuWalletEl.textContent = 'Ví: 0đ';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'gameover-btn';
    playBtn.textContent = 'CHƠI CASUAL (190s)';
    playBtn.addEventListener('click', callbacks.onStartCasual);

    menuCard.append(badge, title, subtitle, this.menuWalletEl, playBtn);
    this.menuOverlay.appendChild(menuCard);

    // 2. Bảng kết quả (Thắng / Thua)
    this.resultOverlay = document.createElement('div');
    this.resultOverlay.className = 'screen-overlay hidden';

    const resCard = document.createElement('div');
    resCard.className = 'gameover-card';

    this.resultTitleEl = document.createElement('h1');
    this.resultTitleEl.className = 'gameover-title';

    this.resultStarsEl = document.createElement('div');
    this.resultStarsEl.className = 'result-stars';

    this.resultStatsEl = document.createElement('p');
    this.resultStatsEl.className = 'gameover-stats';

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'gameover-btn';
    retryBtn.textContent = 'Chơi lại';
    retryBtn.addEventListener('click', callbacks.onRetry);

    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'gameover-btn secondary-btn';
    menuBtn.textContent = 'Về Menu';
    menuBtn.addEventListener('click', callbacks.onBackToMenu);

    resCard.append(this.resultTitleEl, this.resultStarsEl, this.resultStatsEl, retryBtn, menuBtn);
    this.resultOverlay.appendChild(resCard);

    container.append(this.menuOverlay, this.resultOverlay);
  }

  showMenu(walletBalance: number): void {
    this.menuWalletEl.textContent = `Ví hiện có: ${formatVnd(walletBalance)}`;
    this.resultOverlay.classList.add('hidden');
    this.menuOverlay.classList.remove('hidden');
  }

  showResult(summary: RunSummary, walletBalance: number): void {
    this.menuOverlay.classList.add('hidden');

    if (summary.won) {
      this.resultTitleEl.textContent = 'BẮT GỌN!';
      this.resultTitleEl.className = 'gameover-title phase-end-title';
      this.resultStarsEl.textContent = '★'.repeat(summary.stars) + '☆'.repeat(3 - summary.stars);
      this.resultStarsEl.classList.remove('hidden');
    } else {
      this.resultTitleEl.textContent =
        summary.reason === 'escape' ? 'CƯỚP TẨU THOÁT!' : 'THUA — NGÃ XE';
      this.resultTitleEl.className = 'gameover-title';
      this.resultStarsEl.classList.add('hidden');
    }

    const lines = [
      `Tổng điểm: ${summary.finalScore.toLocaleString('vi-VN')}${summary.noShieldBonusApplied ? ' (×1,2 không dùng khiên)' : ''}`,
      `Tiền nhặt lượt này: +${formatVnd(summary.moneyEarned)}`,
      `Tổng ví (đã lưu): ${formatVnd(walletBalance)}`,
      `Quãng đường: ${summary.distance} m · Near-miss: ${summary.nearMissCount} · Né đòn: ${summary.dodgeCount}`,
    ];
    this.resultStatsEl.textContent = lines.join('\n');
    this.resultOverlay.classList.remove('hidden');
  }

  hideAll(): void {
    this.menuOverlay.classList.add('hidden');
    this.resultOverlay.classList.add('hidden');
  }

  dispose(): void {
    this.menuOverlay.remove();
    this.resultOverlay.remove();
  }
}
