import './ui.css';
import { Storage, type SaveSettings } from '../save/Storage';
import { LeaderboardApi } from '../services/LeaderboardApi';
import type { RunSummary } from '../systems/ScoreSystem';
import type { GameMode } from '../systems/UpgradeSystem';
import { button, el } from './kit';
import { drawShareCard } from './ShareCard';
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
  /** Chơi màn hướng dẫn (không tính điểm) */
  onTutorial: () => void;
  onRetry: () => void;
  onBackToMenu: () => void;
  onSettingsChanged: (settings: Readonly<SaveSettings>) => void;
  onPause: () => void;
  onResume: () => void;
  onQuitFromPause: () => void;
  /** Debug: nút MENU DEV trong màn tạm dừng */
  onDevFromPause?: () => void;
  /** Render 1 khung hình cảnh 3D rồi trả canvas WebGL (cho ảnh chia sẻ) */
  captureScene?: () => HTMLCanvasElement | null;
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
      onDev: cb.onDevFromPause,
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
        withTutorialButton(
          playModePanel((mode) => {
            this.modal.close();
            this.cb.onStart(mode);
          }, this.cb.onSettingsChanged),
          () => {
            this.modal.close();
            this.cb.onTutorial();
          },
        ),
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

  openLeaderboard(initialTab?: 'casual' | 'endless'): void {
    const tab = initialTab ?? this.lastOpts?.mode ?? 'casual';
    ensureName(this.modal, () => {
      this.modal.open('BẢNG XẾP HẠNG', leaderboardPanel(() => this.openRename(), tab), { extraWide: true });
    });
  }

  showTutorialIfNeeded(onDone: () => void): void {
    if (Storage.hasSeenTutorial()) {
      onDone();
      return;
    }
    // Lần đầu: mời chơi màn hướng dẫn (học bằng tay, không tính điểm) hoặc xem nhanh cách điều khiển rồi vào luôn
    const wrap = el('div', 'tut-choice');
    wrap.append(
      el('p', 'tut-choice-text', 'Lần đầu ra quân? Chạy thử 1 phút để làm quen đổi làn, nhảy, chui và lướt nóc xe tải — không tính điểm, không thua.'),
      button('HỌC CHƠI (1 PHÚT)', () => {
        this.modal.close();
        this.cb.onTutorial();
      }),
      button('BỎ QUA, VÀO LUÔN', () => {
        this.modal.open(
          'HƯỚNG DẪN',
          tutorialPanel(() => {
            Storage.markTutorialSeen();
            this.modal.close();
            onDone();
          }),
          { dismissible: false },
        );
      }, 'ghost'),
    );
    this.modal.open('LẦN ĐẦU RA QUÂN', wrap, { dismissible: false });
  }

  /** Hoàn thành màn hướng dẫn */
  showTutorialDone(onPlay: () => void, onMenu: () => void): void {
    const wrap = el('div', 'tut-choice');
    wrap.append(
      el('p', 'tut-choice-text', 'Huấn luyện xong! Nhớ: VẤP LÀ THUA — chỉ khiên CSCĐ và CSGT Dọn đường mới cứu được bạn. Tên cướp đang chờ!'),
      button('VÀO CHIẾN DỊCH', () => {
        this.modal.close();
        onPlay();
      }),
      button('VỀ MENU', () => {
        this.modal.close();
        onMenu();
      }, 'ghost'),
    );
    this.modal.open('HOÀN THÀNH HUẤN LUYỆN', wrap, { dismissible: false });
  }

  /** Màn kết quả + đẩy điểm lên bảng xếp hạng (ngầm, không chặn) */
  showResult(summary: RunSummary, opts: ResultOptions): void {
    this.hideAll();
    this.lastSummary = summary;
    this.lastOpts = opts;
    void this.result.show(summary, opts);
    if (Storage.getProfile().name && !opts.autoPlay) {
      const modeLabel = opts.mode === 'endless' ? 'Endless' : 'Thường';
      LeaderboardApi.submitBest(opts.mode)
        .then((rank) => {
          if (rank !== null) this.result.setRank(`Hạng #${rank} (${modeLabel})`);
        })
        .catch(() => this.result.setRank(''));
    }
  }

  private async share(): Promise<void> {
    const s = this.lastSummary;
    const o = this.lastOpts;
    if (!s || !o) return;
    const mode = o.mode === 'endless' ? `ENDLESS · VÒNG ${o.loopReached}` : s.won ? 'THƯỜNG · BẮT GỌN' : 'THƯỜNG';
    // Chụp cảnh 3D cuối ván ngay sau khi render (cùng 1 lượt JS nên ảnh WebGL còn nguyên)
    const canvas = drawShareCard({
      summary: s,
      playerName: Storage.getProfile().name || 'Cán bộ 141',
      modeLabel: mode,
      scene: this.cb.captureScene?.() ?? null,
    });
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

/** Thêm nút "Hướng dẫn chơi" dưới bảng chọn chế độ */
function withTutorialButton(panel: HTMLElement, onTutorial: () => void): HTMLElement {
  const wrap = el('div', 'play-modes-wrap');
  const b = button('HƯỚNG DẪN CHƠI', onTutorial, 'ghost');
  b.classList.add('tut-replay');
  wrap.append(panel, b);
  return wrap;
}
