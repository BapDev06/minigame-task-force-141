import { BUFF } from '../config';

interface DialogueLine {
  speaker: 'CSGT' | 'CSHS';
  text: string;
  durationSec: number;
}

const EV_CSGT_LINES: readonly DialogueLine[] = [
  {
    speaker: 'CSGT',
    text: 'Anh kia! Chạy gì mà nhanh dữ vậy?',
    durationSec: 3.2,
  },
  {
    speaker: 'CSHS',
    text: 'Cảnh sát hình sự, tổ 141! Đang truy đuổi tên cướp phía trước!',
    durationSec: 3.6,
  },
  {
    speaker: 'CSGT',
    text: 'Rõ! Anh em, dọn đường!',
    durationSec: 3.2,
  },
];

const TOTAL_DURATION_SEC = EV_CSGT_LINES.reduce((sum, l) => sum + l.durationSec, 0);

/**
 * Hộp thoại cho sự kiện EV-CSGT (10s, chỉ hiện 1 lần trên mỗi máy, lưu bằng localStorage).
 */
export class Dialogue {
  private readonly overlay: HTMLDivElement;
  private readonly speakerEl: HTMLDivElement;
  private readonly textEl: HTMLParagraphElement;
  private readonly progressFillEl: HTMLDivElement;
  private readonly timerEl: HTMLSpanElement;

  private active = false;
  private lineIndex = 0;
  private lineElapsed = 0;
  private totalElapsed = 0;
  private onCompleteCallback: (() => void) | null = null;

  constructor(container: HTMLElement) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'dialogue-overlay hidden';

    const card = document.createElement('div');
    card.className = 'dialogue-card';

    const header = document.createElement('div');
    header.className = 'dialogue-header';

    this.speakerEl = document.createElement('div');
    this.speakerEl.className = 'dialogue-speaker';

    this.timerEl = document.createElement('span');
    this.timerEl.className = 'dialogue-timer';

    header.append(this.speakerEl, this.timerEl);

    this.textEl = document.createElement('p');
    this.textEl.className = 'dialogue-text';

    const progressTrack = document.createElement('div');
    progressTrack.className = 'dialogue-progress';
    this.progressFillEl = document.createElement('div');
    this.progressFillEl.className = 'dialogue-progress-fill';
    progressTrack.appendChild(this.progressFillEl);

    card.append(header, this.textEl, progressTrack);
    this.overlay.appendChild(card);
    container.appendChild(this.overlay);
  }

  get isActive(): boolean {
    return this.active;
  }

  hasSeenCsgtIntro(): boolean {
    try {
      return window.localStorage.getItem(BUFF.STORAGE_KEY_CSGT_INTRO) === '1';
    } catch {
      return false;
    }
  }

  private markCsgtIntroSeen(): void {
    try {
      window.localStorage.setItem(BUFF.STORAGE_KEY_CSGT_INTRO, '1');
    } catch {
      // Bỏ qua nếu trình duyệt ở chế độ chặn storage
    }
  }

  /** Chạy sự kiện thoại EV-CSGT 3 câu trong 10s */
  playCsgtIntro(onComplete: () => void): void {
    this.active = true;
    this.lineIndex = 0;
    this.lineElapsed = 0;
    this.totalElapsed = 0;
    this.onCompleteCallback = onComplete;

    this.renderCurrentLine();
    this.overlay.classList.remove('hidden');
  }

  update(dt: number): void {
    if (!this.active) return;

    this.lineElapsed += dt;
    this.totalElapsed += dt;

    const current = EV_CSGT_LINES[this.lineIndex];
    if (this.lineElapsed >= current.durationSec) {
      this.lineElapsed -= current.durationSec;
      this.lineIndex += 1;

      if (this.lineIndex >= EV_CSGT_LINES.length) {
        this.finish();
        return;
      }
      this.renderCurrentLine();
    }

    const remain = Math.max(0, TOTAL_DURATION_SEC - this.totalElapsed);
    this.timerEl.textContent = `${Math.ceil(remain)}s`;
    const pct = Math.min(100, (this.totalElapsed / TOTAL_DURATION_SEC) * 100);
    this.progressFillEl.style.width = `${pct.toFixed(1)}%`;
  }

  private renderCurrentLine(): void {
    const line = EV_CSGT_LINES[this.lineIndex];
    this.speakerEl.textContent = line.speaker === 'CSGT' ? 'CSGT' : 'CSHS · TỔ 141';
    this.speakerEl.className = `dialogue-speaker speaker-${line.speaker.toLowerCase()}`;
    this.textEl.textContent = `“${line.text}”`;
  }

  private finish(): void {
    this.active = false;
    this.overlay.classList.add('hidden');
    this.markCsgtIntroSeen();

    const cb = this.onCompleteCallback;
    this.onCompleteCallback = null;
    cb?.();
  }

  cancel(): void {
    this.active = false;
    this.onCompleteCallback = null;
    this.overlay.classList.add('hidden');
  }

  dispose(): void {
    this.overlay.remove();
  }
}
