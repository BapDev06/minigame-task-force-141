import type { BuffType } from '../config';
import { Storage, type SaveSettings } from '../save/Storage';
import { formatVnd, type RunSummary } from '../systems/ScoreSystem';
import { UpgradeSystem, type GameMode } from '../systems/UpgradeSystem';

export interface ScreensCallbacks {
  onStartCasual: () => void;
  onStartEndless: () => void;
  onRetry: () => void;
  onBackToMenu: () => void;
  onSettingsChanged: (settings: Readonly<SaveSettings>) => void;
}

export interface ResultDisplayOptions {
  mode: GameMode;
  loopReached: number;
  isNewRecord: boolean;
}

interface BuffMeta {
  id: BuffType;
  name: string;
  desc: string;
  color: string;
}

const BUFF_META: readonly BuffMeta[] = [
  {
    id: 'csgt',
    name: 'CSGT Dọn Đường',
    desc: '2 xe CSGT hộ tống, đẩy vật cản dạt lề, tăng tốc ×1,5 (+1s/cấp trong Endless)',
    color: '#f5d90a',
  },
  {
    id: 'cscd',
    name: 'Khiên CSCĐ Hộ Tống',
    desc: 'Xe CSCĐ chạy đầu cầm khiên chắn đỡ 1 va chạm (+1s/cấp trong Endless)',
    color: '#4f6b3a',
  },
  {
    id: 'vacuum',
    name: 'Máy Hút Bụi',
    desc: 'Hút toàn bộ tiền trong bán kính 15m (+1s/cấp trong Endless)',
    color: '#29e3f0',
  },
];

/**
 * Quản lý toàn bộ màn hình ngoài gameplay:
 * - Loading (% tải model 3D)
 * - Menu chính (Casual / Endless / Nâng cấp / Cài đặt + ví + kỷ lục)
 * - Nâng cấp 3 buff (0–10 cấp)
 * - Cài đặt (Âm thanh, Rung, Chất lượng đồ họa)
 * - Hướng dẫn lần đầu
 * - Bảng kết quả + Thẻ chia sẻ PNG
 */
export class Screens {
  private readonly callbacks: ScreensCallbacks;

  // Loading
  private readonly loadingOverlay: HTMLDivElement;
  private readonly loadingBarFill: HTMLDivElement;
  private readonly loadingTextEl: HTMLDivElement;

  // Menu
  private readonly menuOverlay: HTMLDivElement;
  private readonly menuWalletEl: HTMLDivElement;
  private readonly menuRecordsEl: HTMLDivElement;

  // Upgrade
  private readonly upgradeOverlay: HTMLDivElement;
  private readonly upgradeWalletEl: HTMLDivElement;
  private readonly upgradeListEl: HTMLDivElement;

  // Settings
  private readonly settingsOverlay: HTMLDivElement;
  private readonly soundBtn: HTMLButtonElement;
  private readonly vibrateBtn: HTMLButtonElement;
  private readonly qualityBtn: HTMLButtonElement;
  private readonly shadowBtn: HTMLButtonElement;
  private readonly bloomBtn: HTMLButtonElement;
  private readonly dofBtn: HTMLButtonElement;

  // Tutorial
  private readonly tutorialOverlay: HTMLDivElement;
  private onTutorialDone: (() => void) | null = null;

  // Result
  private readonly resultOverlay: HTMLDivElement;
  private readonly resultTitleEl: HTMLHeadingElement;
  private readonly resultBadgeEl: HTMLDivElement;
  private readonly resultStarsEl: HTMLDivElement;
  private readonly resultStatsEl: HTMLParagraphElement;
  private readonly shareFeedbackEl: HTMLDivElement;
  private lastSummary: RunSummary | null = null;
  private lastResultOpts: ResultDisplayOptions | null = null;

  constructor(container: HTMLElement, callbacks: ScreensCallbacks) {
    this.callbacks = callbacks;

    // 1. Loading
    this.loadingOverlay = document.createElement('div');
    this.loadingOverlay.className = 'screen-overlay loading-overlay';
    const loadCard = document.createElement('div');
    loadCard.className = 'gameover-card menu-card';
    const loadBadge = document.createElement('div');
    loadBadge.className = 'menu-badge';
    loadBadge.textContent = 'TỔ CÔNG TÁC ĐẶC BIỆT';
    const loadTitle = document.createElement('h1');
    loadTitle.className = 'menu-title';
    loadTitle.textContent = 'CHIẾN DỊCH 141';
    const loadTrack = document.createElement('div');
    loadTrack.className = 'loading-track';
    this.loadingBarFill = document.createElement('div');
    this.loadingBarFill.className = 'loading-fill';
    loadTrack.appendChild(this.loadingBarFill);
    this.loadingTextEl = document.createElement('div');
    this.loadingTextEl.className = 'loading-text';
    this.loadingTextEl.textContent = 'Đang tải tài nguyên... 0%';
    loadCard.append(loadBadge, loadTitle, loadTrack, this.loadingTextEl);
    this.loadingOverlay.appendChild(loadCard);

    // 2. Menu chính
    this.menuOverlay = document.createElement('div');
    this.menuOverlay.className = 'screen-overlay hidden';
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
    subtitle.textContent = 'Rượt đuổi xuyên phố đêm Việt Nam';

    this.menuWalletEl = document.createElement('div');
    this.menuWalletEl.className = 'menu-wallet';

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

    const menuRow = document.createElement('div');
    menuRow.className = 'menu-btn-row';

    const upgradeBtn = document.createElement('button');
    upgradeBtn.type = 'button';
    upgradeBtn.className = 'gameover-btn secondary-btn';
    upgradeBtn.textContent = 'NÂNG CẤP';
    upgradeBtn.addEventListener('click', () => this.showUpgrades());

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'gameover-btn secondary-btn';
    settingsBtn.textContent = 'CÀI ĐẶT';
    settingsBtn.addEventListener('click', () => this.showSettings());

    menuRow.append(upgradeBtn, settingsBtn);
    menuCard.append(
      badge,
      title,
      subtitle,
      this.menuWalletEl,
      this.menuRecordsEl,
      casualBtn,
      endlessBtn,
      menuRow,
    );
    this.menuOverlay.appendChild(menuCard);

    // 3. Màn hình Nâng cấp
    this.upgradeOverlay = document.createElement('div');
    this.upgradeOverlay.className = 'screen-overlay hidden';
    const upgCard = document.createElement('div');
    upgCard.className = 'gameover-card upgrade-card';

    const upgTitle = document.createElement('h2');
    upgTitle.className = 'screen-heading';
    upgTitle.textContent = 'NÂNG CẤP BUFF (ENDLESS)';

    this.upgradeWalletEl = document.createElement('div');
    this.upgradeWalletEl.className = 'menu-wallet';

    this.upgradeListEl = document.createElement('div');
    this.upgradeListEl.className = 'upgrade-list';

    const upgradeNote = document.createElement('p');
    upgradeNote.className = 'upgrade-note';
    upgradeNote.textContent = 'Chỉ áp dụng trong Endless — Casual luôn dùng mức gốc.';

    const upgBackBtn = document.createElement('button');
    upgBackBtn.type = 'button';
    upgBackBtn.className = 'gameover-btn secondary-btn';
    upgBackBtn.textContent = 'Quay lại Menu';
    upgBackBtn.addEventListener('click', () => this.showMenu());

    upgCard.append(upgTitle, this.upgradeWalletEl, upgradeNote, this.upgradeListEl, upgBackBtn);
    this.upgradeOverlay.appendChild(upgCard);

    // 4. Màn hình Cài đặt
    this.settingsOverlay = document.createElement('div');
    this.settingsOverlay.className = 'screen-overlay hidden';
    const setCard = document.createElement('div');
    setCard.className = 'gameover-card menu-card';

    const setTitle = document.createElement('h2');
    setTitle.className = 'screen-heading';
    setTitle.textContent = 'CÀI ĐẶT';

    this.soundBtn = document.createElement('button');
    this.soundBtn.type = 'button';
    this.soundBtn.className = 'gameover-btn secondary-btn';
    this.soundBtn.addEventListener('click', () => {
      const cur = Storage.getSettings();
      Storage.updateSettings({ muted: !cur.muted });
      this.syncSettingsUI();
      this.callbacks.onSettingsChanged(Storage.getSettings());
    });

    this.vibrateBtn = document.createElement('button');
    this.vibrateBtn.type = 'button';
    this.vibrateBtn.className = 'gameover-btn secondary-btn';
    this.vibrateBtn.addEventListener('click', () => {
      const cur = Storage.getSettings();
      Storage.updateSettings({ vibrate: !cur.vibrate });
      this.syncSettingsUI();
      this.callbacks.onSettingsChanged(Storage.getSettings());
    });

    this.qualityBtn = document.createElement('button');
    this.qualityBtn.type = 'button';
    this.qualityBtn.className = 'gameover-btn secondary-btn';
    this.qualityBtn.addEventListener('click', () => {
      const order = ['low', 'medium', 'high'] as const;
      const cur = Storage.getSettings().quality;
      this.changeSettings({ quality: order[(order.indexOf(cur) + 1) % order.length] });
    });
    const makeToggle = (key: 'shadows' | 'bloom' | 'dof'): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gameover-btn secondary-btn settings-toggle';
      btn.addEventListener('click', () => this.changeSettings({ [key]: !Storage.getSettings()[key] }));
      return btn;
    };
    this.shadowBtn = makeToggle('shadows');
    this.bloomBtn = makeToggle('bloom');
    this.dofBtn = makeToggle('dof');

    const setCloseBtn = document.createElement('button');
    setCloseBtn.type = 'button';
    setCloseBtn.className = 'gameover-btn';
    setCloseBtn.textContent = 'Đóng';
    setCloseBtn.addEventListener('click', () => this.showMenu());

    setCard.append(setTitle, this.soundBtn, this.vibrateBtn, this.qualityBtn, this.shadowBtn, this.bloomBtn, this.dofBtn, setCloseBtn);
    this.settingsOverlay.appendChild(setCard);

    // 5. Hướng dẫn lần đầu
    this.tutorialOverlay = document.createElement('div');
    this.tutorialOverlay.className = 'screen-overlay hidden';
    const tutCard = document.createElement('div');
    tutCard.className = 'gameover-card menu-card';
    const tutTitle = document.createElement('h2');
    tutTitle.className = 'screen-heading';
    tutTitle.textContent = 'HƯỚNG DẪN ĐIỀU KHIỂN';
    const tutList = document.createElement('div');
    tutList.className = 'tutorial-list';
    tutList.innerHTML =
      '<div><b>← / → hoặc Vuốt ngang:</b> Đổi làn tránh xe</div>' +
      '<div><b>↑ / Space hoặc Vuốt lên:</b> Nhảy qua ổ gà, thùng phuy, leo nóc xe tải</div>' +
      '<div><b>↓ hoặc Vuốt xuống:</b> Chui gầm biển treo, barie, dây phơi (hoặc rơi nhanh)</div>' +
      '<div><b>Buff trên đường:</b> CSGT Dọn đường · Khiên CSCĐ · Máy hút bụi</div>';
    const tutOkBtn = document.createElement('button');
    tutOkBtn.type = 'button';
    tutOkBtn.className = 'gameover-btn';
    tutOkBtn.textContent = 'ĐÃ HIỂU — XUẤT PHÁT!';
    tutOkBtn.addEventListener('click', () => {
      Storage.markTutorialSeen();
      this.tutorialOverlay.classList.add('hidden');
      const cb = this.onTutorialDone;
      this.onTutorialDone = null;
      cb?.();
    });
    tutCard.append(tutTitle, tutList, tutOkBtn);
    this.tutorialOverlay.appendChild(tutCard);

    // 6. Bảng kết quả
    this.resultOverlay = document.createElement('div');
    this.resultOverlay.className = 'screen-overlay hidden';
    const resCard = document.createElement('div');
    resCard.className = 'gameover-card';

    this.resultTitleEl = document.createElement('h1');
    this.resultTitleEl.className = 'gameover-title';

    this.resultBadgeEl = document.createElement('div');
    this.resultBadgeEl.className = 'record-badge hidden';
    this.resultBadgeEl.textContent = 'KỶ LỤC MỚI!';

    this.resultStarsEl = document.createElement('div');
    this.resultStarsEl.className = 'result-stars';

    this.resultStatsEl = document.createElement('p');
    this.resultStatsEl.className = 'gameover-stats';

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'gameover-btn';
    retryBtn.textContent = 'Chơi lại';
    retryBtn.addEventListener('click', callbacks.onRetry);

    const resRow = document.createElement('div');
    resRow.className = 'menu-btn-row';

    const shareBtn = document.createElement('button');
    shareBtn.type = 'button';
    shareBtn.className = 'gameover-btn endless-btn';
    shareBtn.textContent = 'Chia sẻ';
    shareBtn.addEventListener('click', () => void this.shareResultCard());

    const resUpgradeBtn = document.createElement('button');
    resUpgradeBtn.type = 'button';
    resUpgradeBtn.className = 'gameover-btn secondary-btn';
    resUpgradeBtn.textContent = 'Nâng cấp';
    resUpgradeBtn.addEventListener('click', () => this.showUpgrades());

    resRow.append(shareBtn, resUpgradeBtn);

    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'gameover-btn secondary-btn';
    menuBtn.textContent = 'Về Menu';
    menuBtn.addEventListener('click', callbacks.onBackToMenu);

    this.shareFeedbackEl = document.createElement('div');
    this.shareFeedbackEl.className = 'share-feedback';

    resCard.append(
      this.resultTitleEl,
      this.resultBadgeEl,
      this.resultStarsEl,
      this.resultStatsEl,
      retryBtn,
      resRow,
      menuBtn,
      this.shareFeedbackEl,
    );
    this.resultOverlay.appendChild(resCard);

    container.append(
      this.loadingOverlay,
      this.menuOverlay,
      this.upgradeOverlay,
      this.settingsOverlay,
      this.tutorialOverlay,
      this.resultOverlay,
    );
  }

  setLoadingProgress(ratio: number): void {
    const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
    this.loadingBarFill.style.width = `${pct}%`;
    this.loadingTextEl.textContent = `Đang tải mô hình 3D... ${pct}%`;
  }

  hideLoading(): void {
    this.loadingOverlay.classList.add('hidden');
  }

  showMenu(): void {
    this.hideAll();
    const data = Storage.data;
    this.menuWalletEl.textContent = `Ví hiện có: ${formatVnd(data.wallet)}`;
    this.menuRecordsEl.textContent =
      `Kỷ lục Casual: ${data.bestScoreCasual.toLocaleString('vi-VN')} điểm  ·  ` +
      `Endless: ${data.bestDistance.toLocaleString('vi-VN')} m`;
    this.menuOverlay.classList.remove('hidden');
  }

  showTutorialIfNeeded(onDone: () => void): void {
    if (Storage.hasSeenTutorial()) {
      onDone();
      return;
    }
    this.hideAll();
    this.onTutorialDone = onDone;
    this.tutorialOverlay.classList.remove('hidden');
  }

  showUpgrades(): void {
    this.hideAll();
    this.renderUpgrades();
    this.upgradeOverlay.classList.remove('hidden');
  }

  private renderUpgrades(): void {
    this.upgradeWalletEl.textContent = `Ví hiện có: ${formatVnd(Storage.getWallet())}`;
    this.upgradeListEl.innerHTML = '';

    for (const card of UpgradeSystem.getCards()) {
      const meta = BUFF_META.find((m) => m.id === card.buff);
      if (!meta) continue;

      const item = document.createElement('div');
      item.className = 'upgrade-item';
      item.style.borderLeftColor = meta.color;

      const info = document.createElement('div');
      info.className = 'upgrade-info';
      const head = document.createElement('div');
      head.className = 'upgrade-name';
      head.textContent = `${meta.name} · Cấp ${card.level}/${card.maxLevel}`;

      // 10 vạch cấp
      const pips = document.createElement('div');
      pips.className = 'upgrade-pips';
      for (let i = 0; i < card.maxLevel; i++) {
        const pip = document.createElement('span');
        pip.className = i < card.level ? 'upgrade-pip on' : 'upgrade-pip';
        if (i < card.level) pip.style.background = meta.color;
        pips.appendChild(pip);
      }

      const sub = document.createElement('div');
      sub.className = 'upgrade-desc';
      const durText =
        card.nextDurationSec === null
          ? `${card.currentDurationSec}s (tối đa)`
          : `${card.currentDurationSec}s → ${card.nextDurationSec}s`;
      sub.textContent = `${meta.desc} · ${durText}`;
      info.append(head, pips, sub);

      const buyBtn = document.createElement('button');
      buyBtn.type = 'button';
      buyBtn.className = 'upgrade-buy-btn';
      if (card.nextCost === null) {
        buyBtn.textContent = 'TỐI ĐA';
        buyBtn.disabled = true;
      } else {
        buyBtn.textContent = formatVnd(card.nextCost);
        buyBtn.disabled = !card.canAfford;
        buyBtn.addEventListener('click', () => {
          if (UpgradeSystem.buy(card.buff)) this.renderUpgrades();
        });
      }

      item.append(info, buyBtn);
      this.upgradeListEl.appendChild(item);
    }
  }

  private changeSettings(patch: Partial<SaveSettings>): void {
    Storage.updateSettings(patch);
    this.syncSettingsUI();
    this.callbacks.onSettingsChanged(Storage.getSettings());
  }

  showSettings(): void {
    this.hideAll();
    this.syncSettingsUI();
    this.settingsOverlay.classList.remove('hidden');
  }

  private syncSettingsUI(): void {
    const s = Storage.getSettings();
    this.soundBtn.textContent = `Âm thanh: ${s.muted ? 'TẮT' : 'BẬT'}`;
    this.vibrateBtn.textContent = `Rung phản hồi: ${s.vibrate ? 'BẬT' : 'TẮT'}`;
    const qLabel = { low: 'THẤP (nhanh nhất)', medium: 'VỪA', high: 'CAO' } as const;
    this.qualityBtn.textContent = `Đồ họa: ${qLabel[s.quality]}`;
    const low = s.quality === 'low';
    const onOff = (v: boolean): string => (low ? 'TẮT (đồ họa thấp)' : v ? 'BẬT' : 'TẮT');
    this.shadowBtn.textContent = `Bóng đổ: ${onOff(s.shadows)}`;
    this.bloomBtn.textContent = `Toả sáng (bloom): ${onOff(s.bloom)}`;
    this.dofBtn.textContent = `Độ sâu trường ảnh: ${onOff(s.dof)}`;
    for (const b of [this.shadowBtn, this.bloomBtn, this.dofBtn]) b.disabled = low;
  }

  showResult(summary: RunSummary, walletBalance: number, opts: ResultDisplayOptions): void {
    this.hideAll();
    this.lastSummary = summary;
    this.lastResultOpts = opts;
    this.shareFeedbackEl.textContent = '';

    if (opts.mode === 'endless') {
      this.resultTitleEl.textContent = 'KẾT THÚC ENDLESS';
      this.resultTitleEl.className = 'gameover-title phase-end-title';
      this.resultStarsEl.classList.add('hidden');
    } else if (summary.won) {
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

    this.resultBadgeEl.classList.toggle('hidden', !opts.isNewRecord);

    const lines = [
      opts.mode === 'endless'
        ? `Quãng đường: ${summary.distance.toLocaleString('vi-VN')} m · Vòng ${opts.loopReached}`
        : `Tổng điểm: ${summary.finalScore.toLocaleString('vi-VN')}${summary.noShieldBonusApplied ? ' (×1,2 không dùng khiên)' : ''}`,
      opts.mode === 'endless'
        ? `Tổng điểm: ${summary.finalScore.toLocaleString('vi-VN')}`
        : `Quãng đường: ${summary.distance.toLocaleString('vi-VN')} m`,
      `Tiền nhặt lượt này: +${formatVnd(summary.moneyEarned)}`,
      `Tổng ví (đã lưu): ${formatVnd(walletBalance)}`,
      `Near-miss: ${summary.nearMissCount} · Né đòn: ${summary.dodgeCount}`,
    ];
    this.resultStatsEl.textContent = lines.join('\n');
    this.resultOverlay.classList.remove('hidden');
  }

  private async shareResultCard(): Promise<void> {
    const summary = this.lastSummary;
    const opts = this.lastResultOpts;
    if (!summary || !opts) return;

    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 420;
    const g = canvas.getContext('2d');
    if (!g) return;

    // Nền đêm phố Việt
    const grad = g.createLinearGradient(0, 0, 800, 420);
    grad.addColorStop(0, '#0f1833');
    grad.addColorStop(1, '#1c2a4f');
    g.fillStyle = grad;
    g.fillRect(0, 0, 800, 420);

    g.strokeStyle = '#f5d90a';
    g.lineWidth = 6;
    g.strokeRect(16, 16, 768, 388);

    g.fillStyle = '#f5d90a';
    g.font = 'bold 46px "Anton SC", Impact, sans-serif';
    g.fillText('CHIẾN DỊCH 141', 46, 86);

    g.fillStyle = '#29e3f0';
    g.font = 'bold 24px sans-serif';
    const modeLabel =
      opts.mode === 'endless'
        ? `ENDLESS · VÒNG ${opts.loopReached}`
        : summary.won
          ? `CASUAL · BẮT GỌN (${'★'.repeat(summary.stars)})`
          : 'CASUAL · TRUY ĐUỔI';
    g.fillText(modeLabel, 46, 126);

    g.fillStyle = '#f4ebd9';
    g.font = 'bold 34px sans-serif';
    g.fillText(`Điểm: ${summary.finalScore.toLocaleString('vi-VN')}`, 46, 200);
    g.fillText(`Quãng đường: ${summary.distance.toLocaleString('vi-VN')} m`, 46, 250);
    g.fillStyle = '#3fae6a';
    g.fillText(`Tiền thu hồi: +${formatVnd(summary.moneyEarned)}`, 46, 300);

    g.fillStyle = '#cbd5e1';
    g.font = '20px sans-serif';
    g.fillText(
      `Near-miss: ${summary.nearMissCount} · Né đòn: ${summary.dodgeCount}`,
      46,
      360,
    );

    const text = `Chiến Dịch 141 (${modeLabel}) — ${summary.finalScore.toLocaleString('vi-VN')} điểm, ${summary.distance}m, +${formatVnd(summary.moneyEarned)}!`;

    try {
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (blob && typeof navigator.share === 'function') {
        const file = new File([blob], 'chien-dich-141.png', { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ title: 'Chiến Dịch 141', text, files: [file] });
          this.shareFeedbackEl.textContent = 'Đã chia sẻ thẻ kết quả!';
          return;
        }
      }
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'chien-dich-141.png';
        a.click();
        URL.revokeObjectURL(url);
        this.shareFeedbackEl.textContent = 'Đã tải ảnh thẻ kết quả!';
      }
    } catch {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text).catch(() => {});
        this.shareFeedbackEl.textContent = 'Đã sao chép kết quả!';
      }
    }
  }

  hideAll(): void {
    this.menuOverlay.classList.add('hidden');
    this.upgradeOverlay.classList.add('hidden');
    this.settingsOverlay.classList.add('hidden');
    this.tutorialOverlay.classList.add('hidden');
    this.resultOverlay.classList.add('hidden');
  }

  dispose(): void {
    this.loadingOverlay.remove();
    this.menuOverlay.remove();
    this.upgradeOverlay.remove();
    this.settingsOverlay.remove();
    this.tutorialOverlay.remove();
    this.resultOverlay.remove();
  }
}
