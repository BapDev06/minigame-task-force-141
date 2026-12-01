import { PHASE_1 } from '../config';
import { formatVnd } from '../systems/ScoreSystem';

export interface HudSnapshot {
  phaseLabel: string;
  remainingSec: number;
  gap: number;
  money: number;
  score: number;
}

/**
 * HUD tạm thời (HTML overlay trên canvas) đặt sát mép trên để ngón tay vuốt không che.
 * Gồm: thanh khoảng cách (ta ←→ cướp), đồng hồ + phase, tiền nhặt được, điểm,
 * bong bóng thoại cướp nghỉ mệt và bảng kết thúc Phase 1 tạm thời.
 */
export class Hud {
  private readonly root: HTMLDivElement;
  private readonly phaseClockEl: HTMLDivElement;
  private readonly moneyEl: HTMLDivElement;
  private readonly scoreEl: HTMLDivElement;
  private readonly gapBarEl: HTMLDivElement;
  private readonly gapFillEl: HTMLDivElement;
  private readonly gapPlayerIconEl: HTMLSpanElement;
  private readonly gapValueEl: HTMLSpanElement;
  private readonly thiefBubbleEl: HTMLDivElement;

  private readonly phaseEndOverlayEl: HTMLDivElement;
  private readonly phaseEndStatsEl: HTMLParagraphElement;

  private lastMoney = 0;
  private bubbleTimer = 0;

  constructor(container: HTMLElement, onRestart: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'hud-root';

    // 1. Hàng trên: Trái (Phase + đồng hồ) | Giữa (Thanh khoảng cách) | Phải (Tiền + Điểm)
    const topBar = document.createElement('div');
    topBar.className = 'hud-topbar';

    this.phaseClockEl = document.createElement('div');
    this.phaseClockEl.className = 'hud-box hud-clock';
    this.phaseClockEl.textContent = 'PHASE 1 · 02:00';

    const gapWrap = document.createElement('div');
    gapWrap.className = 'hud-box hud-gap';
    this.gapBarEl = gapWrap;

    const track = document.createElement('div');
    track.className = 'hud-gap-track';

    this.gapFillEl = document.createElement('div');
    this.gapFillEl.className = 'hud-gap-fill';

    this.gapPlayerIconEl = document.createElement('span');
    this.gapPlayerIconEl.className = 'hud-gap-icon hud-gap-player';
    this.gapPlayerIconEl.textContent = '141';

    const thiefIcon = document.createElement('span');
    thiefIcon.className = 'hud-gap-icon hud-gap-thief';
    thiefIcon.textContent = 'CƯỚP';

    track.append(this.gapFillEl, this.gapPlayerIconEl, thiefIcon);

    this.gapValueEl = document.createElement('span');
    this.gapValueEl.className = 'hud-gap-value';
    this.gapValueEl.textContent = '150 m';

    gapWrap.append(track, this.gapValueEl);

    const rightBox = document.createElement('div');
    rightBox.className = 'hud-box hud-stats';

    this.moneyEl = document.createElement('div');
    this.moneyEl.className = 'hud-money';
    this.moneyEl.textContent = '0đ';

    this.scoreEl = document.createElement('div');
    this.scoreEl.className = 'hud-score';
    this.scoreEl.textContent = '0 điểm';

    rightBox.append(this.moneyEl, this.scoreEl);
    topBar.append(this.phaseClockEl, gapWrap, rightBox);

    // 2. Bong bóng thoại cướp nghỉ mệt (giây 45 và 90)
    this.thiefBubbleEl = document.createElement('div');
    this.thiefBubbleEl.className = 'thief-bubble';

    // 3. Màn kết thúc Phase 1 tạm thời (Phase 6 sẽ nối sang Phase 2)
    this.phaseEndOverlayEl = document.createElement('div');
    this.phaseEndOverlayEl.className = 'gameover-overlay hidden';

    const card = document.createElement('div');
    card.className = 'gameover-card';

    const title = document.createElement('h1');
    title.className = 'gameover-title phase-end-title';
    title.textContent = 'HẾT PHASE 1';

    this.phaseEndStatsEl = document.createElement('p');
    this.phaseEndStatsEl.className = 'gameover-stats';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gameover-btn';
    btn.textContent = 'Chơi lại';
    btn.addEventListener('click', onRestart);

    card.append(title, this.phaseEndStatsEl, btn);
    this.phaseEndOverlayEl.appendChild(card);

    this.root.append(topBar, this.thiefBubbleEl, this.phaseEndOverlayEl);
    container.appendChild(this.root);
  }

  update(snapshot: HudSnapshot, dt: number): void {
    // Đồng hồ MM:SS
    const totalSec = Math.ceil(snapshot.remainingSec);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    this.phaseClockEl.textContent =
      `${snapshot.phaseLabel} · ${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;

    // Thanh khoảng cách: gap càng nhỏ (30m) thì icon 141 càng sát icon CƯỚP bên phải
    const closeness =
      1 -
      Math.max(
        0,
        Math.min(1, (snapshot.gap - PHASE_1.GAP_MIN) / (PHASE_1.GAP_MAX - PHASE_1.GAP_MIN)),
      );
    // Dùng calc để icon 141 chạy từ mép trái tới sát mép trái của nhãn CƯỚP mà không đè lên nhau
    this.gapPlayerIconEl.style.left = `calc(${(closeness * 100).toFixed(1)}% - ${(closeness * 96).toFixed(1)}px)`;
    this.gapFillEl.style.width = `calc(${(closeness * 100).toFixed(1)}% - ${(closeness * 62).toFixed(1)}px + 18px)`;
    this.gapValueEl.textContent = `${Math.round(snapshot.gap)} m`;
    this.gapBarEl.classList.toggle('danger', snapshot.gap > 110);

    // Tiền & điểm
    if (snapshot.money !== this.lastMoney) {
      this.lastMoney = snapshot.money;
      this.moneyEl.textContent = formatVnd(snapshot.money);
      this.moneyEl.classList.remove('pop');
      // Ép reflow nhẹ để lặp lại animation nhảy số
      void this.moneyEl.offsetWidth;
      this.moneyEl.classList.add('pop');
    }
    this.scoreEl.textContent = `${snapshot.score.toLocaleString('vi-VN')} điểm`;

    // Tự ẩn bong bóng thoại khi hết thời gian
    if (this.bubbleTimer > 0) {
      this.bubbleTimer = Math.max(0, this.bubbleTimer - dt);
      if (this.bubbleTimer === 0) {
        this.thiefBubbleEl.classList.remove('visible');
      }
    }
  }

  showThiefBubble(text: string, durationSec: number): void {
    this.thiefBubbleEl.textContent = text;
    this.thiefBubbleEl.classList.add('visible');
    this.bubbleTimer = durationSec;
  }

  showPhaseEnd(finalGap: number, score: number, money: number, gapBonus: number): void {
    this.phaseEndStatsEl.textContent =
      `Khoảng cách cuối: ${Math.round(finalGap)} m (+${gapBonus.toLocaleString('vi-VN')} điểm)\n` +
      `Tổng điểm: ${score.toLocaleString('vi-VN')} · Tiền nhặt: ${formatVnd(money)}`;
    this.phaseEndOverlayEl.classList.remove('hidden');
  }

  reset(): void {
    this.lastMoney = -1;
    this.bubbleTimer = 0;
    this.thiefBubbleEl.classList.remove('visible');
    this.phaseEndOverlayEl.classList.add('hidden');
  }

  dispose(): void {
    this.root.remove();
  }
}
