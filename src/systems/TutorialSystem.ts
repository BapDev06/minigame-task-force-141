import { AUTOPILOT, TUTORIAL } from '../config';
import type { Obstacle } from '../entities/Obstacle';
import type { Player } from '../entities/Player';
import type { InputAction } from '../input/InputManager';
import type { TutorialOverlay } from '../ui/TutorialOverlay';
import type { SegmentPicker } from '../world/SegmentManager';
import { validateSegmentData, type SegmentData } from '../world/SegmentSchema';

/** Đoạn đường riêng cho màn hướng dẫn (không lẫn vào danh sách segment chơi thật) */
const tutorialModules = import.meta.glob<SegmentData>('../data/tutorial/*.json', { eager: true, import: 'default' });

/** Thao tác người chơi cần làm khi game chạy chậm lại */
export type TutorialNeed = 'LANE' | 'JUMP' | 'SLIDE';

interface Lesson {
  segmentId: string;
  title: string;
  text: string;
}

const LESSONS: readonly Lesson[] = [
  { segmentId: 'tutorial-1-lane', title: 'ĐỔI LÀN', text: 'Vuốt TRÁI / PHẢI (phím ← →) để tránh xe cộ' },
  { segmentId: 'tutorial-2-jump', title: 'NHẢY', text: 'Vuốt LÊN (phím ↑ / Space) để nhảy qua rào thấp, thùng phuy' },
  { segmentId: 'tutorial-3-slide', title: 'CHUI', text: 'Vuốt XUỐNG (phím ↓) để cúi rạp chui qua biển treo, barie' },
  { segmentId: 'tutorial-4-money', title: 'TIỀN & BUFF', text: 'Lượn qua các làn nhặt tiền. Ăn biểu tượng buff — khiên CSCĐ đỡ được 1 lần va chạm' },
  { segmentId: 'tutorial-5-truck', title: 'XE TẢI', text: 'Vào làn giữa chạy lên DỐC. Tới vạch vàng–đen cuối thùng thì NHẢY sang thùng kế' },
];

const NEED_HINT: Record<TutorialNeed, { arrow: string; text: string }> = {
  LANE: { arrow: '⇆', text: 'VUỐT NGANG ĐỂ ĐỔI LÀN' },
  JUMP: { arrow: '⇧', text: 'VUỐT LÊN ĐỂ NHẢY' },
  SLIDE: { arrow: '⇩', text: 'VUỐT XUỐNG ĐỂ CHUI' },
};

export interface TutorialFrame {
  player: Player;
  obstacles: readonly Obstacle[];
  speed: number;
  groundAt: (x: number, z: number) => number;
  segmentIdAt: (z: number) => string | null;
}

/**
 * Màn hướng dẫn lần đầu chơi (không tính điểm, không thua):
 * chạy lần lượt 5 đoạn đường bài học; khi vật cản tới gần mà chưa né thì game chạy chậm lại
 * và hiện gợi ý thao tác, làm đúng thì chạy tiếp (kiểu "học bằng tay").
 */
export class TutorialSystem {
  private readonly overlay: TutorialOverlay;
  private readonly segments: SegmentData[];
  private _active = false;
  private _done = false;
  private lessonIndex = -1;
  private pickIndex = 0;
  private need: TutorialNeed | null = null;
  /** Vật đang chờ người chơi né (null = khoảng trống giữa 2 nóc thùng) */
  private gateTarget: Obstacle | null = null;
  private readonly gated = new WeakSet<Obstacle>();
  private roofCooldown = 0;
  private scale = 1;

  constructor(overlay: TutorialOverlay) {
    this.overlay = overlay;
    this.segments = LESSONS.map((l) => {
      const data = Object.values(tutorialModules).find((s) => s.id === l.segmentId);
      if (!data) throw new Error(`Thiếu đoạn hướng dẫn ${l.segmentId}`);
      const errors = validateSegmentData(data);
      if (errors.length > 0) throw new Error(`Đoạn hướng dẫn lỗi (${data.id}):\n- ${errors.join('\n- ')}`);
      return data;
    });
  }

  get active(): boolean {
    return this._active;
  }
  /** Bài đang học (0-based, -1 = chưa vào bài nào) */
  get currentLesson(): number {
    return this.lessonIndex;
  }
  /** Đã chạy hết bài học cuối */
  get done(): boolean {
    return this._done;
  }
  /** Hệ số thời gian (chậm lại khi đang chờ người chơi thao tác) */
  get timeScale(): number {
    return this._active ? this.scale : 1;
  }

  start(): void {
    this._active = true;
    this._done = false;
    this.lessonIndex = -1;
    this.pickIndex = 0;
    this.release();
    this.scale = 1;
    this.overlay.show();
  }

  stop(): void {
    this._active = false;
    this.need = null;
    this.gateTarget = null;
    this.overlay.hide();
  }

  /** Chọn segment: lần lượt các bài, hết bài thì chạy đoạn trống (bài nhặt tiền) cho tới lúc kết thúc */
  readonly picker: SegmentPicker = () => {
    const data = this.segments[Math.min(this.pickIndex, this.segments.length - 1)];
    const filler = this.segments.find((s) => s.id === 'tutorial-4-money') ?? data;
    const pick = this.pickIndex < this.segments.length ? data : filler;
    this.pickIndex += 1;
    return { kind: 'segment', data: pick };
  };

  /** Người chơi vừa thao tác thành công */
  onAction(action: InputAction): void {
    if (!this._active || !this.need) return;
    const ok =
      (this.need === 'LANE' && (action === 'LEFT' || action === 'RIGHT')) ||
      (this.need === 'JUMP' && action === 'JUMP') ||
      (this.need === 'SLIDE' && action === 'SLIDE');
    if (ok) {
      this.release();
      this.overlay.praise();
    }
  }

  /** Gọi mỗi khung hình (dt thật, chưa nhân hệ số chậm) */
  update(dt: number, f: TutorialFrame): void {
    if (!this._active || this._done) return;
    this.roofCooldown = Math.max(0, this.roofCooldown - dt);
    this.updateLesson(f);
    if (this.need) this.checkRelease(f);
    else this.findGate(f);
    const target = this.need ? TUTORIAL.SLOW_SCALE : 1;
    this.scale += (target - this.scale) * (1 - Math.exp(-TUTORIAL.SLOW_EASE * dt));
  }

  private updateLesson(f: TutorialFrame): void {
    const id = f.segmentIdAt(f.player.z);
    const idx = LESSONS.findIndex((l) => l.segmentId === id);
    if (idx > this.lessonIndex) {
      this.lessonIndex = idx;
      const l = LESSONS[idx];
      this.overlay.setLesson(`BÀI ${idx + 1}/${LESSONS.length} · ${l.title}`, l.text);
    } else if (this.lessonIndex === LESSONS.length - 1 && id !== null && id !== LESSONS[this.lessonIndex].segmentId) {
      // Qua hết bài cuối (sang đoạn đệm phía sau, dù có làm theo hay không) → hoàn thành
      this._done = true;
      this.release();
      this.scale = 1;
    }
  }

  private findGate(f: TutorialFrame): void {
    const p = f.player;
    for (const o of f.obstacles) {
      if (!o.active || o.pushedAside || o.isTruck || this.gated.has(o) || !o.lanes.includes(p.lane)) continue;
      const ahead = p.z - o.hitbox.max.z;
      if (ahead < 0) continue;
      const avoid = o.spec.avoid;
      let need: TutorialNeed | null = null;
      if (avoid === 'lane' && ahead < f.speed * AUTOPILOT.LANE_REACT_SEC + 3) need = 'LANE';
      else if (avoid === 'jump' && p.grounded && ahead < f.speed * AUTOPILOT.JUMP_LEAD_SEC + 1.2) need = 'JUMP';
      else if (avoid === 'slide' && p.state !== 'Slide' && ahead < f.speed * AUTOPILOT.SLIDE_LEAD_SEC + 1.0) need = 'SLIDE';
      if (need) {
        this.gated.add(o);
        this.gate(need, o);
        return;
      }
    }
    // Đang lướt nóc thùng, phía trước hụt mặt đỡ mà thùng kế còn xa → nhắc nhảy
    if (this.roofCooldown <= 0 && p.grounded && p.y > 1.5) {
      const near = f.groundAt(p.x, p.z - f.speed * 0.15 - 0.6);
      const far = Math.max(f.groundAt(p.x, p.z - f.speed * 0.55 - 3), f.groundAt(p.x, p.z - f.speed * 0.8 - 4));
      if (near < p.y - 0.8 && far > 1.5) {
        this.roofCooldown = 1.5;
        this.gate('JUMP', null);
      }
    }
  }

  private gate(need: TutorialNeed, target: Obstacle | null): void {
    this.need = need;
    this.gateTarget = target;
    const h = NEED_HINT[need];
    this.overlay.showPrompt(h.arrow, h.text);
  }

  /** Đã qua vật (hoặc rơi khỏi nóc) mà chưa thao tác thì thôi chờ */
  private checkRelease(f: TutorialFrame): void {
    const o = this.gateTarget;
    if (o) {
      if (!o.active || f.player.z - o.hitbox.min.z < -0.5 || !o.lanes.includes(f.player.lane)) this.release();
    } else if (!f.player.grounded) {
      this.release();
    }
  }

  private release(): void {
    this.need = null;
    this.gateTarget = null;
    this.overlay.hidePrompt();
  }
}
