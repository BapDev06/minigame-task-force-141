import { PHASE_1, PHASE_3 } from '../config';
import type { BuffHudState } from '../systems/BuffSystem';
import type { CasualPhase } from '../systems/PhaseSystem';
import { formatVnd } from '../systems/ScoreSystem';
import type { GameMode } from '../systems/UpgradeSystem';

export interface HudSnapshot {
  mode: GameMode;
  loop: number;
  distance: number;
  phase: CasualPhase;
  phaseLabel: string;
  remainingSec: number;
  gap: number;
  money: number;
  score: number;
  buffs: BuffHudState;
  mashCount: number;
  mashRatio: number;
}

/**
 * HUD đặt sát mép trên để ngón tay vuốt không che.
 * Không hiện toast giữa màn khi nhặt buff / né đòn / vỡ khiên để giữ tầm nhìn sạch.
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

  // Góc dưới trái: thẻ buff + đồng hồ đếm lùi
  private readonly buffCsgtEl: HTMLDivElement;
  private readonly buffCscdEl: HTMLDivElement;
  private readonly buffVacuumEl: HTMLDivElement;

  // Thanh húc Phase 3 giữa màn hình
  private readonly mashPanelEl: HTMLDivElement;
  private readonly mashTimerEl: HTMLDivElement;
  private readonly mashFillEl: HTMLDivElement;
  private readonly mashCountEl: HTMLDivElement;

  private lastMoney = -1;
  private lastClockText = '';
  private lastScoreText = '';
  private lastGapText = '';
  private lastClosenessPct = -1;
  private lastCsgtText = '';
  private lastCscdText = '';
  private lastVacText = '';
  private bubbleTimer = 0;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'hud-root hidden';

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

    // Góc dưới trái: 3 thẻ buff
    const buffsWrap = document.createElement('div');
    buffsWrap.className = 'hud-buffs';

    this.buffCsgtEl = document.createElement('div');
    this.buffCsgtEl.className = 'hud-buff-pill buff-csgt hidden';

    this.buffCscdEl = document.createElement('div');
    this.buffCscdEl.className = 'hud-buff-pill buff-cscd hidden';

    this.buffVacuumEl = document.createElement('div');
    this.buffVacuumEl.className = 'hud-buff-pill buff-vacuum hidden';

    buffsWrap.append(this.buffCsgtEl, this.buffCscdEl, this.buffVacuumEl);

    // Thanh húc Phase 3
    this.mashPanelEl = document.createElement('div');
    this.mashPanelEl.className = 'phase3-mash hidden';

    const mashLabel = document.createElement('div');
    mashLabel.className = 'phase3-mash-label';
    mashLabel.textContent = 'BẤM LIÊN TỤC ĐỂ HÚC CƯỚP!';

    this.mashTimerEl = document.createElement('div');
    this.mashTimerEl.className = 'phase3-mash-timer';
    this.mashTimerEl.textContent = '10.0s';

    const mashTrack = document.createElement('div');
    mashTrack.className = 'phase3-mash-track';
    this.mashFillEl = document.createElement('div');
    this.mashFillEl.className = 'phase3-mash-fill';
    mashTrack.appendChild(this.mashFillEl);

    this.mashCountEl = document.createElement('div');
    this.mashCountEl.className = 'phase3-mash-count';
    this.mashCountEl.textContent = `0 / ${PHASE_3.TARGET_TAPS}`;

    this.mashPanelEl.append(mashLabel, this.mashTimerEl, mashTrack, this.mashCountEl);

    // Bong bóng thoại cướp nghỉ mệt (nhỏ, nằm sát top bar)
    this.thiefBubbleEl = document.createElement('div');
    this.thiefBubbleEl.className = 'thief-bubble';

    this.root.append(topBar, buffsWrap, this.mashPanelEl, this.thiefBubbleEl);
    container.appendChild(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
  }

  pulseMashBar(): void {
    this.mashPanelEl.classList.remove('bump');
    void this.mashPanelEl.offsetWidth;
    this.mashPanelEl.classList.add('bump');
  }

  showThiefBubble(text: string, durationSec: number): void {
    this.thiefBubbleEl.textContent = text;
    this.thiefBubbleEl.classList.add('visible');
    this.bubbleTimer = durationSec;
  }

  update(snapshot: HudSnapshot, dt: number): void {
    const totalSec = Math.ceil(snapshot.remainingSec);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    const clockText =
      snapshot.mode === 'endless'
        ? `VÒNG ${snapshot.loop} · ${snapshot.phaseLabel} · ${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
        : `${snapshot.phaseLabel} · ${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;

    if (clockText !== this.lastClockText) {
      this.lastClockText = clockText;
      this.phaseClockEl.textContent = clockText;
    }

    // Thanh khoảng cách (ẩn ở Endless nếu muốn gọn, hoặc vẫn hiện khoảng cách cướp)
    const closeness =
      snapshot.phase === 1
        ? 1 -
          Math.max(
            0,
            Math.min(1, (snapshot.gap - PHASE_1.GAP_MIN) / (PHASE_1.GAP_MAX - PHASE_1.GAP_MIN)),
          )
        : snapshot.phase === 2
          ? 0.85
          : 0.92 + snapshot.mashRatio * 0.08;

    const closenessPct = Math.round(closeness * 100);
    if (closenessPct !== this.lastClosenessPct) {
      this.lastClosenessPct = closenessPct;
      const c = closenessPct / 100;
      this.gapPlayerIconEl.style.left = `calc(${closenessPct}% - ${(c * 96).toFixed(0)}px)`;
      this.gapFillEl.style.transform = `scaleX(${Math.max(0.08, c).toFixed(3)})`;
    }

    const gapText =
      snapshot.mode === 'endless'
        ? `${Math.floor(snapshot.distance).toLocaleString('vi-VN')} m`
        : `${Math.max(0, Math.round(snapshot.gap))} m`;
    if (gapText !== this.lastGapText) {
      this.lastGapText = gapText;
      this.gapValueEl.textContent = gapText;
      this.gapBarEl.classList.toggle(
        'danger',
        snapshot.mode === 'casual' && snapshot.phase === 1 && snapshot.gap > 110,
      );
    }

    if (snapshot.money !== this.lastMoney) {
      this.lastMoney = snapshot.money;
      this.moneyEl.textContent = formatVnd(snapshot.money);
      this.moneyEl.classList.remove('pop');
      void this.moneyEl.offsetWidth;
      this.moneyEl.classList.add('pop');
    }

    const scoreText = `${snapshot.score.toLocaleString('vi-VN')} điểm`;
    if (scoreText !== this.lastScoreText) {
      this.lastScoreText = scoreText;
      this.scoreEl.textContent = scoreText;
    }

    // Thanh húc Phase 3
    const isPhase3 = snapshot.mode === 'casual' && snapshot.phase === 3;
    this.mashPanelEl.classList.toggle('hidden', !isPhase3);
    if (isPhase3) {
      this.mashTimerEl.textContent = `${snapshot.remainingSec.toFixed(1)}s`;
      this.mashFillEl.style.width = `${(snapshot.mashRatio * 100).toFixed(1)}%`;
      this.mashCountEl.textContent = `${Math.floor(snapshot.mashCount)} / ${PHASE_3.TARGET_TAPS}`;
    }

    // 3 thẻ buff góc dưới trái
    const { buffs } = snapshot;
    const csgtText =
      buffs.csgtRemaining > 0
        ? `CSGT DỌN ĐƯỜNG · ${buffs.csgtRemaining.toFixed(1)}s`
        : buffs.csgtGraceRemaining > 0
          ? `AN TOÀN · ${buffs.csgtGraceRemaining.toFixed(1)}s`
          : '';
    if (csgtText !== this.lastCsgtText) {
      this.lastCsgtText = csgtText;
      this.buffCsgtEl.textContent = csgtText;
      this.buffCsgtEl.classList.toggle('hidden', csgtText === '');
    }

    const cscdText = buffs.hasShield
      ? `KHIÊN CSCĐ · ${buffs.shieldRemaining.toFixed(1)}s`
      : buffs.shieldPostInvincible > 0
        ? `BẤT TỬ · ${buffs.shieldPostInvincible.toFixed(1)}s`
        : '';
    if (cscdText !== this.lastCscdText) {
      this.lastCscdText = cscdText;
      this.buffCscdEl.textContent = cscdText;
      this.buffCscdEl.classList.toggle('hidden', cscdText === '');
    }

    const vacText =
      buffs.vacuumRemaining > 0 ? `MÁY HÚT BỤI · ${buffs.vacuumRemaining.toFixed(1)}s` : '';
    if (vacText !== this.lastVacText) {
      this.lastVacText = vacText;
      this.buffVacuumEl.textContent = vacText;
      this.buffVacuumEl.classList.toggle('hidden', vacText === '');
    }

    if (this.bubbleTimer > 0) {
      this.bubbleTimer = Math.max(0, this.bubbleTimer - dt);
      if (this.bubbleTimer === 0) {
        this.thiefBubbleEl.classList.remove('visible');
      }
    }
  }

  reset(): void {
    this.lastMoney = -1;
    this.lastClockText = '';
    this.lastScoreText = '';
    this.lastGapText = '';
    this.lastClosenessPct = -1;
    this.lastCsgtText = '';
    this.lastCscdText = '';
    this.lastVacText = '';
    this.bubbleTimer = 0;
    this.thiefBubbleEl.classList.remove('visible');
    this.mashPanelEl.classList.add('hidden');
    this.buffCsgtEl.classList.add('hidden');
    this.buffCscdEl.classList.add('hidden');
    this.buffVacuumEl.classList.add('hidden');
  }

  dispose(): void {
    this.root.remove();
  }
}
