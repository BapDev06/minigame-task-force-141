import type { BuffType } from '../config';
import type { GameMode } from '../systems/BuffSystem';
import { formatVnd, type RunSummary } from '../systems/ScoreSystem';
import { UpgradeSystem } from '../systems/UpgradeSystem';

export interface ScreensCallbacks {
  onStartCasual: () => void;
  onStartEndless: () => void;
  onOpenUpgrades: () => void;
  onBuyUpgrade: (buff: BuffType) => void;
  onRetry: () => void;
  onBackToMenu: () => void;
}

export interface MenuStats {
  wallet: number;
  bestScoreCasual: number;
  bestDistance: number;
}

export interface ResultExtra {
  mode: GameMode;
  walletBalance: number;
  round: number;
  bestValue: number;
  isNewRecord: boolean;
}

/**
 * Các màn hình tạm thời (Phase 7):
 * - Menu chính (Casual, Endless, Nâng cấp, ví tiền & kỷ lục)
 * - Màn hình Nâng cấp (3 thẻ buff, 10 vạch cấp, thời lượng hiện tại → sau nâng, giá, nút Mua)
 * - Bảng kết quả (hỗ trợ cả Casual và Endless)
 */
export class Screens {
  private readonly callbacks: ScreensCallbacks;

  private readonly menuOverlay: HTMLDivElement;
  private readonly menuWalletEl: HTMLDivElement;
  private readonly menuRecordsEl: HTMLDivElement;

  private readonly upgradeOverlay: HTMLDivElement;
  private readonly upgradeWalletEl: HTMLDivElement;
  private readonly upgradeListEl: HTMLDivElement;

  private readonly resultOverlay: HTMLDivElement;
  private readonly resultTitleEl: HTMLHeadingElement;
  private readonly resultStarsEl: HTMLDivElement;
  private readonly resultStatsEl: HTMLParagraphElement;

  constructor(container: HTMLElement, callbacks: ScreensCallbacks) {
    this.callbacks = callbacks;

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
    subtitle.textContent = 'Truy đuổi tên cướp qua phố đêm Việt Nam';

    this.menuWalletEl = document.createElement('div');
    this.menuWalletEl.className = 'menu-wallet';
    this.menuWalletEl.textContent = 'Ví: 0đ';

    this.menuRecordsEl = document.createElement('div');
    this.menuRecordsEl.className = 'menu-records';

    const casualBtn = document.createElement('button');
    casualBtn.type = 'button';
    casualBtn.className = 'gameover-btn';
    casualBtn.textContent = 'CHƠI CASUAL (190s)';
    casualBtn.addEventListener('click', callbacks.onStartCasual);

    const endlessBtn = document.createElement('button');
    endlessBtn.type = 'button';
    endlessBtn.className = 'gameover-btn endless-btn';
    endlessBtn.textContent = 'CHƠI ENDLESS';
    endlessBtn.addEventListener('click', callbacks.onStartEndless);

    const upgradeBtn = document.createElement('button');
    upgradeBtn.type = 'button';
    upgradeBtn.className = 'gameover-btn secondary-btn';
    upgradeBtn.textContent = 'NÂNG CẤP BUFF';
    upgradeBtn.addEventListener('click', callbacks.onOpenUpgrades);

    menuCard.append(
      badge,
      title,
      subtitle,
      this.menuWalletEl,
      this.menuRecordsEl,
      casualBtn,
      endlessBtn,
      upgradeBtn,
    );
    this.menuOverlay.appendChild(menuCard);

    // 2. Màn hình Nâng cấp buff
    this.upgradeOverlay = document.createElement('div');
    this.upgradeOverlay.className = 'screen-overlay hidden';

    const upgPanel = document.createElement('div');
    upgPanel.className = 'upgrade-panel';

    const upgTitle = document.createElement('h1');
    upgTitle.className = 'upgrade-title';
    upgTitle.textContent = 'NÂNG CẤP BUFF';

    const upgNote = document.createElement('div');
    upgNote.className = 'upgrade-note';
    upgNote.textContent = 'Chỉ áp dụng trong Endless';

    this.upgradeWalletEl = document.createElement('div');
    this.upgradeWalletEl.className = 'menu-wallet upgrade-wallet';

    this.upgradeListEl = document.createElement('div');
    this.upgradeListEl.className = 'upgrade-list';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'gameover-btn secondary-btn';
    backBtn.textContent = 'Quay lại Menu';
    backBtn.addEventListener('click', callbacks.onBackToMenu);

    upgPanel.append(upgTitle, upgNote, this.upgradeWalletEl, this.upgradeListEl, backBtn);
    this.upgradeOverlay.appendChild(upgPanel);

    // 3. Bảng kết quả (Thắng / Thua)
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

    const resUpgradeBtn = document.createElement('button');
    resUpgradeBtn.type = 'button';
    resUpgradeBtn.className = 'gameover-btn endless-btn';
    resUpgradeBtn.textContent = 'Nâng cấp Buff';
    resUpgradeBtn.addEventListener('click', callbacks.onOpenUpgrades);

    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'gameover-btn secondary-btn';
    menuBtn.textContent = 'Về Menu';
    menuBtn.addEventListener('click', callbacks.onBackToMenu);

    resCard.append(
      this.resultTitleEl,
      this.resultStarsEl,
      this.resultStatsEl,
      retryBtn,
      resUpgradeBtn,
      menuBtn,
    );
    this.resultOverlay.appendChild(resCard);

    container.append(this.menuOverlay, this.upgradeOverlay, this.resultOverlay);
  }

  showMenu(stats: MenuStats): void {
    this.menuWalletEl.textContent = `Ví hiện có: ${formatVnd(stats.wallet)}`;
    this.menuRecordsEl.textContent =
      `Kỷ lục Casual: ${stats.bestScoreCasual.toLocaleString('vi-VN')} điểm · ` +
      `Endless: ${stats.bestDistance.toLocaleString('vi-VN')} m`;
    this.upgradeOverlay.classList.add('hidden');
    this.resultOverlay.classList.add('hidden');
    this.menuOverlay.classList.remove('hidden');
  }

  showUpgrades(walletBalance: number): void {
    this.menuOverlay.classList.add('hidden');
    this.resultOverlay.classList.add('hidden');
    this.upgradeOverlay.classList.remove('hidden');
    this.renderUpgradeCards(walletBalance);
  }

  renderUpgradeCards(walletBalance: number): void {
    this.upgradeWalletEl.textContent = `Ví hiện có: ${formatVnd(walletBalance)}`;
    this.upgradeListEl.innerHTML = '';

    const cards = UpgradeSystem.getCards();
    for (const card of cards) {
      const el = document.createElement('div');
      el.className = `upgrade-card card-${card.buff}`;

      const topRow = document.createElement('div');
      topRow.className = 'upgrade-card-top';

      const nameEl = document.createElement('div');
      nameEl.className = 'upgrade-card-name';
      nameEl.textContent = card.title;

      const lvlEl = document.createElement('div');
      lvlEl.className = 'upgrade-card-lvl';
      lvlEl.textContent = `Cấp ${card.level}/${card.maxLevel}`;

      topRow.append(nameEl, lvlEl);

      // 10 vạch cấp
      const barsEl = document.createElement('div');
      barsEl.className = 'upgrade-bars';
      for (let i = 1; i <= card.maxLevel; i++) {
        const seg = document.createElement('span');
        seg.className = i <= card.level ? 'upgrade-bar filled' : 'upgrade-bar';
        barsEl.appendChild(seg);
      }

      const bottomRow = document.createElement('div');
      bottomRow.className = 'upgrade-card-bottom';

      const durEl = document.createElement('div');
      durEl.className = 'upgrade-card-dur';
      durEl.textContent =
        card.nextDurationSec !== null
          ? `Thời lượng: ${card.currentDurationSec}s → ${card.nextDurationSec}s`
          : `Thời lượng: ${card.currentDurationSec}s (TỐI ĐA)`;

      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = 'upgrade-buy-btn';
      if (card.nextPrice === null) {
        buyBtn.textContent = 'ĐÃ MAX';
        buyBtn.disabled = true;
      } else {
        buyBtn.textContent = `Mua · ${formatVnd(card.nextPrice)}`;
        buyBtn.disabled = !card.canAfford;
        buyBtn.addEventListener('click', () => this.callbacks.onBuyUpgrade(card.buff));
      }

      bottomRow.append(durEl, buyBtn);
      el.append(topRow, barsEl, bottomRow);
      this.upgradeListEl.appendChild(el);
    }
  }

  showResult(summary: RunSummary, extra: ResultExtra): void {
    this.menuOverlay.classList.add('hidden');
    this.upgradeOverlay.classList.add('hidden');

    if (extra.mode === 'endless') {
      this.resultTitleEl.textContent = 'KẾT THÚC ENDLESS';
      this.resultTitleEl.className = 'gameover-title phase-end-title';
      this.resultStarsEl.textContent = extra.isNewRecord ? 'KỶ LỤC MỚI!' : `VÒNG ${extra.round}`;
      this.resultStarsEl.classList.remove('hidden');

      const lines = [
        `Quãng đường: ${summary.distance.toLocaleString('vi-VN')} m (Kỷ lục: ${extra.bestValue.toLocaleString('vi-VN')} m)`,
        `Đạt tới: Vòng ${extra.round} · Điểm: ${summary.finalScore.toLocaleString('vi-VN')}`,
        `Tiền nhặt lượt này: +${formatVnd(summary.moneyEarned)}`,
        `Tổng ví (đã lưu): ${formatVnd(extra.walletBalance)}`,
      ];
      this.resultStatsEl.textContent = lines.join('\n');
    } else {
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
        `Tổng điểm: ${summary.finalScore.toLocaleString('vi-VN')}${summary.noShieldBonusApplied ? ' (×1,2 không dùng khiên)' : ''}${extra.isNewRecord ? ' · KỶ LỤC MỚI!' : ''}`,
        `Kỷ lục Casual: ${extra.bestValue.toLocaleString('vi-VN')} điểm`,
        `Tiền nhặt lượt này: +${formatVnd(summary.moneyEarned)} · Tổng ví: ${formatVnd(extra.walletBalance)}`,
        `Quãng đường: ${summary.distance} m · Near-miss: ${summary.nearMissCount} · Né đòn: ${summary.dodgeCount}`,
      ];
      this.resultStatsEl.textContent = lines.join('\n');
    }

    this.resultOverlay.classList.remove('hidden');
  }

  hideAll(): void {
    this.menuOverlay.classList.add('hidden');
    this.upgradeOverlay.classList.add('hidden');
    this.resultOverlay.classList.add('hidden');
  }

  dispose(): void {
    this.menuOverlay.remove();
    this.upgradeOverlay.remove();
    this.resultOverlay.remove();
  }
}
