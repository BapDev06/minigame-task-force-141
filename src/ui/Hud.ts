import { PHASE_1, PHASE_3 } from '../config';
import type { BuffHudState } from '../systems/BuffSystem';
import type { CasualPhase } from '../systems/PhaseSystem';
import { BUFF_COLORS, iconSvg, type IconName } from './icons';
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
/** Chạy lại animation CSS của phần tử mà không ép tính lại layout */
function replayAnimation(el: HTMLElement): void {
  const anims = el.getAnimations?.() ?? [];
  if (anims.length === 0) {
    // Animation đã kết thúc & bị gỡ (hoặc trình duyệt cũ): gán lại tên animation ở frame sau
    el.style.animation = 'none';
    requestAnimationFrame(() => {
      el.style.animation = '';
    });
    return;
  }
  for (const a of anims) {
    a.cancel();
    a.play();
  }
}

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
  private readonly landmarkBannerEl: HTMLDivElement;
  private readonly landmarkNameEl: HTMLDivElement;
  private readonly landmarkSubEl: HTMLDivElement;
  private readonly hitPopPool: HTMLDivElement[] = [];
  private hitPopIdx = 0;
  private bumpTimer = 0;

  // Góc dưới trái: thẻ buff + đồng hồ đếm lùi
  private readonly buffCsgtEl: BuffBadge;
  private readonly buffCscdEl: BuffBadge;
  private readonly buffVacuumEl: BuffBadge;
  private readonly buffDoubleEl: BuffBadge;
  private readonly buffExpEl: BuffBadge;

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
  private bubbleTimer = 0;
  private landmarkTimer = 0;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'hud-root hidden';

    const topBar = document.createElement('div');
    topBar.className = 'hud-topbar';

    this.phaseClockEl = document.createElement('div');
    this.phaseClockEl.className = 'hud-box hud-clock';
    this.phaseClockEl.textContent = '01:30';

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

    this.buffCsgtEl = new BuffBadge('csgt');
    this.buffCscdEl = new BuffBadge('cscd');
    this.buffVacuumEl = new BuffBadge('vacuum');
    this.buffDoubleEl = new BuffBadge('double');
    this.buffExpEl = new BuffBadge('exp');

    buffsWrap.append(this.buffCsgtEl.el, this.buffCscdEl.el, this.buffVacuumEl.el, this.buffDoubleEl.el, this.buffExpEl.el);

    // Thanh húc Phase 3
    this.mashPanelEl = document.createElement('div');
    this.mashPanelEl.className = 'phase3-mash hidden';

    const mashLabel = document.createElement('div');
    mashLabel.className = 'phase3-mash-label';
    mashLabel.innerHTML = '<span class="p3-hand">👆</span><span>CHẠM LIÊN TỤC — ĐÁNH CƯỚP!</span>';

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

    const mashHead = document.createElement('div');
    mashHead.className = 'phase3-mash-head';
    mashHead.append(mashLabel, this.mashTimerEl);
    const mashFoot = document.createElement('div');
    mashFoot.className = 'phase3-mash-foot';
    mashFoot.append(mashTrack, this.mashCountEl);
    this.mashPanelEl.append(mashHead, mashFoot);

    // Bong bóng thoại cướp nghỉ mệt (nhỏ, nằm sát top bar)
    this.thiefBubbleEl = document.createElement('div');
    this.thiefBubbleEl.className = 'thief-bubble';

    // Banner nhỏ báo tên địa danh TP.HCM khi vừa chạy vào khu vực mới (Endless)
    this.landmarkBannerEl = document.createElement('div');
    this.landmarkBannerEl.className = 'hud-landmark';
    this.landmarkNameEl = document.createElement('div');
    this.landmarkNameEl.className = 'hud-landmark-name';
    this.landmarkSubEl = document.createElement('div');
    this.landmarkSubEl.className = 'hud-landmark-sub';
    this.landmarkBannerEl.append(this.landmarkNameEl, this.landmarkSubEl);

    this.root.append(topBar, buffsWrap, this.mashPanelEl, this.thiefBubbleEl, this.landmarkBannerEl);
    container.appendChild(this.root);
  }

  /** Gốc DOM của HUD (thành phần phụ gắn vào để ẩn/hiện cùng HUD) */
  get element(): HTMLElement {
    return this.root;
  }

  /** Màn hướng dẫn: ẩn thanh trên (điểm, tiền, vòng, khoảng cách) */
  setTutorial(on: boolean): void {
    this.root.classList.toggle('hud-tutorial', on);
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
  }

  /** Chữ "BỐP!" bật lên tại toạ độ màn hình (px) */
  /** Chữ BỐP! — dùng lại 1 vòng 6 phần tử (không tạo DOM mới mỗi lần chạm) */
  hitPop(x: number, y: number, text: string): void {
    let el = this.hitPopPool[this.hitPopIdx];
    if (!el) {
      el = document.createElement('div');
      el.className = 'hit-pop';
      this.root.appendChild(el);
      this.hitPopPool[this.hitPopIdx] = el;
    }
    this.hitPopIdx = (this.hitPopIdx + 1) % 6;
    el.textContent = text;
    el.style.left = `${x.toFixed(0)}px`;
    el.style.top = `${y.toFixed(0)}px`;
    el.style.setProperty('--rot', `${(Math.random() * 24 - 12).toFixed(0)}deg`);
    replayAnimation(el);
  }

  pulseMashBar(): void {
    this.mashPanelEl.classList.add('bump');
    window.clearTimeout(this.bumpTimer);
    this.bumpTimer = window.setTimeout(() => this.mashPanelEl.classList.remove('bump'), 90);
  }

  /** Bong bóng thoại cạnh đầu tên cướp (toạ độ màn hình) */
  showThiefBubbleAt(x: number, y: number, text: string, durationSec: number): void {
    this.thiefBubbleEl.classList.add('anchored');
    this.thiefBubbleEl.style.left = `${Math.round(Math.min(window.innerWidth - 90, Math.max(90, x)))}px`;
    this.thiefBubbleEl.style.top = `${Math.round(Math.max(70, y))}px`;
    this.thiefBubbleEl.textContent = text;
    this.thiefBubbleEl.classList.add('visible');
    this.bubbleTimer = durationSec;
  }

  showThiefBubble(text: string, durationSec: number): void {
    this.thiefBubbleEl.classList.remove('anchored');
    this.thiefBubbleEl.style.left = '';
    this.thiefBubbleEl.style.top = '';
    this.thiefBubbleEl.textContent = text;
    this.thiefBubbleEl.classList.add('visible');
    this.bubbleTimer = durationSec;
  }

  /** Hiện banner địa danh TP.HCM khi tiến vào khu vực mới trong Endless */
  showLandmark(name: string, sub: string, durationSec = 3.2): void {
    this.landmarkNameEl.textContent = `📍 ${name}`;
    this.landmarkSubEl.textContent = sub;
    this.landmarkBannerEl.classList.add('visible');
    this.landmarkTimer = durationSec;
  }

  update(snapshot: HudSnapshot, dt: number): void {
    const totalSec = Math.ceil(snapshot.remainingSec);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    const clockText =
      snapshot.mode === 'endless'
        ? `VÒNG ${snapshot.loop} · ${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
        : `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;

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
      if (this.moneyEl.classList.contains('pop')) replayAnimation(this.moneyEl);
      else this.moneyEl.classList.add('pop');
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
      this.mashTimerEl.textContent = `${snapshot.remainingSec.toFixed(1)}`;
      this.mashTimerEl.classList.toggle('low', snapshot.remainingSec < 3);
      this.mashFillEl.style.width = `${(snapshot.mashRatio * 100).toFixed(1)}%`;
      this.mashCountEl.textContent = `${Math.floor(snapshot.mashCount)} / ${PHASE_3.TARGET_TAPS}`;
    }

    // 3 huy hiệu buff góc dưới trái: icon SVG + viền tròn thu dần theo thời gian còn lại
    const { buffs } = snapshot;
    if (buffs.csgtRemaining > 0) this.buffCsgtEl.set('csgt', buffs.csgtRemaining / Math.max(0.01, buffs.csgtTotal));
    else if (buffs.csgtGraceRemaining > 0) this.buffCsgtEl.set('invincible', buffs.csgtGraceRemaining);
    else this.buffCsgtEl.hide();

    if (buffs.hasShield) this.buffCscdEl.set('cscd', buffs.shieldRemaining / Math.max(0.01, buffs.shieldTotal));
    else if (buffs.shieldPostInvincible > 0) this.buffCscdEl.set('invincible', buffs.shieldPostInvincible / 1.5);
    else this.buffCscdEl.hide();

    if (buffs.vacuumRemaining > 0) {
      this.buffVacuumEl.set('vacuum', buffs.vacuumRemaining / Math.max(0.01, buffs.vacuumTotal));
    } else this.buffVacuumEl.hide();

    if (buffs.doubleRemaining > 0) this.buffDoubleEl.set('double', buffs.doubleRemaining / Math.max(0.01, buffs.doubleTotal));
    else this.buffDoubleEl.hide();

    if (buffs.expRemaining > 0) this.buffExpEl.set('exp', buffs.expRemaining / Math.max(0.01, buffs.expTotal));
    else this.buffExpEl.hide();

    if (this.bubbleTimer > 0) {
      this.bubbleTimer = Math.max(0, this.bubbleTimer - dt);
      if (this.bubbleTimer === 0) {
        this.thiefBubbleEl.classList.remove('visible');
      }
    }
    if (this.landmarkTimer > 0) {
      this.landmarkTimer = Math.max(0, this.landmarkTimer - dt);
      if (this.landmarkTimer === 0) {
        this.landmarkBannerEl.classList.remove('visible');
      }
    }
  }

  reset(): void {
    this.lastMoney = -1;
    this.lastClockText = '';
    this.lastScoreText = '';
    this.lastGapText = '';
    this.lastClosenessPct = -1;
    this.bubbleTimer = 0;
    this.landmarkTimer = 0;
    this.thiefBubbleEl.classList.remove('visible');
    this.landmarkBannerEl.classList.remove('visible');
    this.mashPanelEl.classList.add('hidden');
    this.buffCsgtEl.hide();
    this.buffCscdEl.hide();
    this.buffVacuumEl.hide();
    this.buffDoubleEl.hide();
  }

  dispose(): void {
    this.root.remove();
  }
}

const RING_R = 22;
const RING_C = 2 * Math.PI * RING_R;

/**
 * Huy hiệu buff: icon SVG ở giữa + viền tròn thu dần (thay cho đồng hồ đếm giây).
 * Chỉ chạm DOM khi tỉ lệ đổi đủ lớn.
 */
class BuffBadge {
  readonly el: HTMLDivElement;
  private readonly ring: SVGCircleElement;
  private readonly iconEl: HTMLDivElement;
  private icon: IconName | null = null;
  private lastRatio = -1;
  private visible = false;
  private paused = false;

  constructor(icon: IconName) {
    this.el = document.createElement('div');
    this.el.className = 'buff-badge hidden';
    this.el.innerHTML =
      `<svg class="buff-ring" viewBox="0 0 52 52"><circle class="buff-ring-track" cx="26" cy="26" r="${RING_R}"/>` +
      `<circle class="buff-ring-fill" cx="26" cy="26" r="${RING_R}" stroke-dasharray="${RING_C.toFixed(2)}" stroke-dashoffset="0"/></svg>` +
      '<div class="buff-badge-icon"></div>';
    this.ring = this.el.querySelector('.buff-ring-fill') as SVGCircleElement;
    this.iconEl = this.el.querySelector('.buff-badge-icon') as HTMLDivElement;
    this.setIcon(icon);
  }

  private setIcon(icon: IconName): void {
    if (this.icon === icon) return;
    this.icon = icon;
    const color = BUFF_COLORS[icon];
    this.iconEl.innerHTML = iconSvg(icon, color);
    this.el.style.setProperty('--buff-color', color);
  }

  /** ratio 0..1 = phần thời gian còn lại; paused = đang tạm dừng (mờ đi) */
  set(icon: IconName, ratio: number, paused = false): void {
    this.setIcon(icon);
    if (!this.visible) {
      this.visible = true;
      this.el.classList.remove('hidden');
    }
    if (paused !== this.paused) {
      this.paused = paused;
      this.el.classList.toggle('paused', paused);
    }
    const r = Math.max(0, Math.min(1, ratio));
    if (Math.abs(r - this.lastRatio) < 0.004) return;
    this.lastRatio = r;
    this.ring.style.strokeDashoffset = (RING_C * (1 - r)).toFixed(2);
    // Sắp hết: nhấp nháy
    this.el.classList.toggle('ending', r < 0.2);
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.lastRatio = -1;
    this.el.classList.add('hidden');
  }
}
