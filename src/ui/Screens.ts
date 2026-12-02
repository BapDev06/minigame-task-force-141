import './ui.css';
import { Storage, type SaveSettings } from '../save/Storage';
import { LeaderboardApi } from '../services/LeaderboardApi';
import type { RunSummary } from '../systems/ScoreSystem';
import type { GameMode } from '../systems/UpgradeSystem';
import { el, vnd } from './kit';
import { MainMenu } from './MainMenu';
import { Modal } from './Modal';
import {
  creditsPanel,
  ensureName,
  leaderboardPanel,
  missionsPanel,
  namePanel,
  playModePanel,
  settingsPanel,
  tutorialPanel,
  upgradePanel,
} from './panels';
import { PauseMenu } from './PauseMenu';
import { ResultScreen, type ResultOptions } from './ResultScreen';

export interface ScreensCallbacks {
  onStart: (mode: GameMode) => void;
  onRetry: () => void;
  onBackToMenu: () => void;
  onSettingsChanged: (settings: Readonly<SaveSettings>) => void;
  onPause: () => void;
  onResume: () => void;
  onQuitFromPause: () => void;
}

/**
 * Điều phối toàn bộ màn hình ngoài gameplay:
 * Loading · Menu chính · Hộp thoại (chọn chế độ, cài đặt, nâng cấp, nhiệm vụ, xếp hạng, credit, đặt tên, hướng dẫn)
 * · Màn kết quả · Tạm dừng.
 */
export class Screens {
  private readonly cb: ScreensCallbacks;
  private readonly loadingOverlay: HTMLDivElement;
  private readonly loadingFill: HTMLDivElement;
  private readonly loadingText: HTMLDivElement;
  readonly modal: Modal;
  private readonly menu: MainMenu;
  private readonly result: ResultScreen;
  readonly pause: PauseMenu;
  private lastSummary: RunSummary | null = null;
  private lastOpts: ResultOptions | null = null;

  constructor(container: HTMLElement, cb: ScreensCallbacks) {
    this.cb = cb;

    this.loadingOverlay = el('div', 'loading-screen');
    this.loadingOverlay.innerHTML =
      '<div class="mm-logo"><div class="mm-kicker">TỔ CÔNG TÁC ĐẶC BIỆT</div><h1>CHIẾN DỊCH <span>141</span></h1></div>';
    const track = el('div', 'loading-track');
    this.loadingFill = el('div', 'loading-fill');
    track.appendChild(this.loadingFill);
    this.loadingText = el('div', 'loading-text', 'Đang tải... 0%');
    this.loadingOverlay.append(track, this.loadingText);
    container.appendChild(this.loadingOverlay);

    this.menu = new MainMenu(container, {
      onPlay: () => this.openPlayModes(),
      onLeaderboard: () => this.openLeaderboard(),
      onMissions: () => this.modal.open('NHIỆM VỤ', missionsPanel(() => this.menu.refresh()), { wide: true, onClose: () => this.menu.refresh() }),
      onUpgrades: () => this.modal.open('NÂNG CẤP BUFF', upgradePanel(() => this.menu.refresh()), { wide: true }),
      onCredits: () => this.modal.open('CREDIT', creditsPanel()),
      onSettings: () => this.openSettings(),
      onRename: () => this.openRename(),
    });
    this.result = new ResultScreen(container, {
      onRetry: cb.onRetry,
      onMenu: cb.onBackToMenu,
      onLeaderboard: () => this.openLeaderboard(),
      onShare: () => void this.share(),
    });
    this.pause = new PauseMenu(container, {
      onPause: cb.onPause,
      onResume: cb.onResume,
      onSettings: () => this.openSettings(),
      onQuit: cb.onQuitFromPause,
    });
    this.modal = new Modal(container);
  }

  setLoadingProgress(ratio: number): void {
    const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
    this.loadingFill.style.width = `${pct}%`;
    this.loadingText.textContent = `Đang tải mô hình 3D... ${pct}%`;
  }

  hideLoading(): void {
    this.loadingOverlay.classList.add('fade');
    window.setTimeout(() => this.loadingOverlay.remove(), 500);
  }

  showMenu(): void {
    this.hideAll();
    this.menu.show();
  }

  hideAll(): void {
    this.menu.hide();
    this.result.hide();
    this.pause.close();
    this.pause.setButtonVisible(false);
    if (this.modal.isOpen) this.modal.close();
  }

  private openPlayModes(): void {
    ensureName(this.modal, () => {
      this.modal.open(
        'CHỌN CHẾ ĐỘ',
        playModePanel((mode) => {
          this.modal.close();
          this.cb.onStart(mode);
        }),
        { wide: true },
      );
    });
  }

  openSettings(): void {
    this.modal.open('CÀI ĐẶT', settingsPanel(this.cb.onSettingsChanged));
  }

  private openRename(): void {
    this.modal.open(
      'ĐỔI TÊN CÁN BỘ',
      namePanel(() => {
        this.modal.close();
        this.menu.refresh();
      }),
    );
  }

  openLeaderboard(): void {
    ensureName(this.modal, () => {
      this.modal.open('BẢNG XẾP HẠNG', leaderboardPanel(() => this.openRename()), { wide: true });
    });
  }

  showTutorialIfNeeded(onDone: () => void): void {
    if (Storage.hasSeenTutorial()) {
      onDone();
      return;
    }
    this.modal.open(
      'HƯỚNG DẪN',
      tutorialPanel(() => {
        Storage.markTutorialSeen();
        this.modal.close();
        onDone();
      }),
      { dismissible: false },
    );
  }

  /** Màn kết quả + đẩy điểm lên bảng xếp hạng (ngầm, không chặn) */
  showResult(summary: RunSummary, opts: ResultOptions): void {
    this.hideAll();
    this.lastSummary = summary;
    this.lastOpts = opts;
    void this.result.show(summary, opts);
    if (Storage.getProfile().name && !opts.autoPlay) {
      LeaderboardApi.submitBest()
        .then((rank) => {
          if (rank !== null) this.result.setRank(`Hạng #${rank} toàn quốc`);
        })
        .catch(() => this.result.setRank(''));
    }
  }

  private async share(): Promise<void> {
    const s = this.lastSummary;
    const o = this.lastOpts;
    if (!s || !o) return;
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 420;
    const g = canvas.getContext('2d');
    if (!g) return;
    const grad = g.createLinearGradient(0, 0, 800, 420);
    grad.addColorStop(0, '#7f1d1d');
    grad.addColorStop(1, '#111827');
    g.fillStyle = grad;
    g.fillRect(0, 0, 800, 420);
    g.strokeStyle = '#ffcd00';
    g.lineWidth = 6;
    g.strokeRect(16, 16, 768, 388);
    g.fillStyle = '#ffcd00';
    g.font = 'bold 46px "Anton SC", Impact, sans-serif';
    g.fillText('CHIẾN DỊCH 141', 46, 86);
    g.fillStyle = '#fff';
    g.font = 'bold 26px sans-serif';
    const mode = o.mode === 'endless' ? `ENDLESS · VÒNG ${o.loopReached}` : s.won ? `THƯỜNG · BẮT GỌN ${'★'.repeat(s.stars)}` : 'THƯỜNG';
    g.fillText(`${Storage.getProfile().name || 'Cán bộ 141'} — ${mode}`, 46, 130);
    g.font = 'bold 96px "Anton SC", Impact, sans-serif';
    g.fillText(s.finalScore.toLocaleString('vi-VN'), 46, 250);
    g.font = 'bold 28px sans-serif';
    g.fillStyle = '#fde68a';
    g.fillText(`${s.distance.toLocaleString('vi-VN')} m · Thu hồi ${vnd(s.moneyEarned)}`, 46, 320);
    const text = `Chiến Dịch 141 (${mode}) — ${s.finalScore.toLocaleString('vi-VN')} điểm!`;
    try {
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (!blob) return;
      const file = new File([blob], 'chien-dich-141.png', { type: 'image/png' });
      if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: 'Chiến Dịch 141', text, files: [file] });
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'chien-dich-141.png';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      await navigator.clipboard?.writeText(text).catch(() => undefined);
    }
  }

  dispose(): void {
    this.loadingOverlay.remove();
    this.menu.dispose();
    this.result.dispose();
    this.pause.dispose();
    this.modal.dispose();
  }
}
