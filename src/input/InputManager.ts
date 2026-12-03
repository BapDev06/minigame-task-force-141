import { INPUT } from '../config';

export type InputAction = 'LEFT' | 'RIGHT' | 'JUMP' | 'SLIDE' | 'TAP';

interface BufferedInput {
  action: InputAction;
  ttl: number;
}

const KEY_MAP: Record<string, InputAction> = {
  ArrowLeft: 'LEFT',
  KeyA: 'LEFT',
  ArrowRight: 'RIGHT',
  KeyD: 'RIGHT',
  ArrowUp: 'JUMP',
  KeyW: 'JUMP',
  Space: 'JUMP',
  ArrowDown: 'SLIDE',
  KeyS: 'SLIDE',
};

/**
 * Dự phòng theo ký tự: bộ gõ tiếng Việt (Unikey/EVKey, Telex) chặn phím rồi gửi lại ký tự
 * → mất `e.code`, và 'w' bị đổi thành 'ư'. Khi đó đọc theo `e.key`.
 */
const CHAR_MAP: Record<string, InputAction> = {
  a: 'LEFT',
  d: 'RIGHT',
  đ: 'RIGHT',
  w: 'JUMP',
  ư: 'JUMP',
  ' ': 'JUMP',
  s: 'SLIDE',
};

/** Telex ghép dấu theo phím vừa bấm: sắc ← 's', trăng/móc ← 'w', mũ trên a ← 'a' (aa → â) */
function charAction(key: string): InputAction | undefined {
  const k = key.toLowerCase();
  if (CHAR_MAP[k]) return CHAR_MAP[k];
  if (k.length !== 1) return undefined;
  const n = k.normalize('NFD');
  if (n.includes('\u0301')) return 'SLIDE';
  if (n.includes('\u0306') || n.includes('\u031b')) return 'JUMP';
  if (n.startsWith('a') && n.includes('\u0302')) return 'LEFT';
  return undefined;
}

const PREVENT_SCROLL_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
]);

/**
 * Chuẩn hóa toàn bộ đầu vào (vuốt mobile, bàn phím, chuột) thành 5 lệnh:
 * LEFT | RIGHT | JUMP | SLIDE | TAP, kèm bộ đệm input 0,15s.
 */
export class InputManager {
  private readonly target: HTMLElement;
  private readonly buffer: BufferedInput[] = [];
  private _lastAction: InputAction | null = null;
  private enabled = true;

  // Trạng thái cử chỉ cảm ứng (mobile)
  private activeTouchId: number | null = null;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchStartTime = 0;
  private touchTriggered = false;

  // Trạng thái kéo/click chuột (desktop)
  private mouseDown = false;
  private mouseStartX = 0;
  private mouseStartY = 0;
  private mouseStartTime = 0;
  private mouseTriggered = false;

  constructor(target: HTMLElement) {
    this.target = target;
    this.bindEvents();
  }

  get lastAction(): InputAction | null {
    return this._lastAction;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.clearBuffer();
    }
  }

  /** Đẩy 1 lệnh vào hàng đợi buffer với thời gian sống 0,15s */
  enqueue(action: InputAction): void {
    if (!this.enabled) return;
    this._lastAction = action;
    // Giữ tối đa 4 lệnh trong buffer để tránh tích tụ vô hạn
    if (this.buffer.length >= 4) {
      this.buffer.shift();
    }
    this.buffer.push({ action, ttl: INPUT.BUFFER_TTL });
  }

  /**
   * Duyệt các lệnh trong buffer: lệnh nào được thực hiện (handler trả về true) sẽ bị xóa,
   * lệnh nào chưa thể thực hiện lúc này sẽ nằm lại chờ đến khi hết TTL 0,15s.
   */
  consume(handler: (action: InputAction) => boolean): void {
    for (let i = 0; i < this.buffer.length; ) {
      const consumed = handler(this.buffer[i].action);
      if (consumed) {
        this.buffer.splice(i, 1);
      } else {
        i += 1;
      }
    }
  }

  /** Giảm TTL của các lệnh đang chờ và loại bỏ lệnh đã quá hạn 0,15s */
  update(dt: number): void {
    for (let i = this.buffer.length - 1; i >= 0; i--) {
      this.buffer[i].ttl -= dt;
      if (this.buffer[i].ttl <= 0) {
        this.buffer.splice(i, 1);
      }
    }
  }

  clearBuffer(): void {
    this.buffer.length = 0;
  }

  private resolveSwipeDirection(dx: number, dy: number): InputAction {
    if (Math.abs(dx) >= Math.abs(dy)) {
      return dx > 0 ? 'RIGHT' : 'LEFT';
    }
    return dy > 0 ? 'SLIDE' : 'JUMP';
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (PREVENT_SCROLL_KEYS.has(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;

    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const action = KEY_MAP[e.code] ?? charAction(e.key);
    if (action) {
      this.enqueue(action);
    }
  };

  private readonly onTouchStart = (e: TouchEvent): void => {
    // Chặn cuộn trang, pull-to-refresh và pinch-zoom trên mobile
    if (e.cancelable) {
      e.preventDefault();
    }
    if (this.activeTouchId !== null || e.changedTouches.length === 0) return;

    const touch = e.changedTouches[0];
    this.activeTouchId = touch.identifier;
    this.touchStartX = touch.clientX;
    this.touchStartY = touch.clientY;
    this.touchStartTime = performance.now();
    this.touchTriggered = false;
  };

  private readonly onTouchMove = (e: TouchEvent): void => {
    if (e.cancelable) {
      e.preventDefault();
    }
    if (this.activeTouchId === null || this.touchTriggered) return;

    const touch = this.findTouch(e.changedTouches, this.activeTouchId);
    if (!touch) return;

    const dx = touch.clientX - this.touchStartX;
    const dy = touch.clientY - this.touchStartY;
    const distance = Math.hypot(dx, dy);

    if (distance >= INPUT.SWIPE_MIN_DISTANCE) {
      this.touchTriggered = true;
      this.enqueue(this.resolveSwipeDirection(dx, dy));
    }
  };

  private readonly onTouchEnd = (e: TouchEvent): void => {
    if (e.cancelable) {
      e.preventDefault();
    }
    if (this.activeTouchId === null) return;

    const touch = this.findTouch(e.changedTouches, this.activeTouchId);
    if (!touch) return;

    if (!this.touchTriggered) {
      const dx = touch.clientX - this.touchStartX;
      const dy = touch.clientY - this.touchStartY;
      const distance = Math.hypot(dx, dy);
      const elapsedMs = Math.max(1, performance.now() - this.touchStartTime);
      const velocity = distance / elapsedMs;

      if (
        distance >= INPUT.SWIPE_FLICK_MIN_DISTANCE &&
        velocity >= INPUT.SWIPE_VELOCITY_THRESHOLD
      ) {
        this.enqueue(this.resolveSwipeDirection(dx, dy));
      } else if (
        distance <= INPUT.TAP_MAX_DISTANCE &&
        elapsedMs <= INPUT.TAP_MAX_DURATION_MS
      ) {
        this.enqueue('TAP');
      }
    }

    this.activeTouchId = null;
    this.touchTriggered = false;
  };

  private readonly onTouchCancel = (e: TouchEvent): void => {
    if (this.activeTouchId === null) return;
    if (this.findTouch(e.changedTouches, this.activeTouchId)) {
      this.activeTouchId = null;
      this.touchTriggered = false;
    }
  };

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (e.button !== 0) return;
    this.mouseDown = true;
    this.mouseStartX = e.clientX;
    this.mouseStartY = e.clientY;
    this.mouseStartTime = performance.now();
    this.mouseTriggered = false;
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.mouseDown || this.mouseTriggered) return;

    const dx = e.clientX - this.mouseStartX;
    const dy = e.clientY - this.mouseStartY;
    const distance = Math.hypot(dx, dy);

    if (distance >= INPUT.SWIPE_MIN_DISTANCE) {
      this.mouseTriggered = true;
      this.enqueue(this.resolveSwipeDirection(dx, dy));
    }
  };

  private readonly onMouseUp = (e: MouseEvent): void => {
    if (!this.mouseDown) return;
    this.mouseDown = false;

    if (!this.mouseTriggered) {
      const dx = e.clientX - this.mouseStartX;
      const dy = e.clientY - this.mouseStartY;
      const distance = Math.hypot(dx, dy);
      const elapsedMs = Math.max(1, performance.now() - this.mouseStartTime);

      if (distance <= INPUT.TAP_MAX_DISTANCE && elapsedMs <= INPUT.TAP_MAX_DURATION_MS) {
        this.enqueue('TAP');
      }
    }
  };

  private findTouch(list: TouchList, id: number): Touch | null {
    for (let i = 0; i < list.length; i++) {
      if (list[i].identifier === id) {
        return list[i];
      }
    }
    return null;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    this.target.addEventListener('touchstart', this.onTouchStart, { passive: false });
    this.target.addEventListener('touchmove', this.onTouchMove, { passive: false });
    this.target.addEventListener('touchend', this.onTouchEnd, { passive: false });
    this.target.addEventListener('touchcancel', this.onTouchCancel, { passive: false });
    this.target.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('touchstart', this.onTouchStart);
    this.target.removeEventListener('touchmove', this.onTouchMove);
    this.target.removeEventListener('touchend', this.onTouchEnd);
    this.target.removeEventListener('touchcancel', this.onTouchCancel);
    this.target.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.clearBuffer();
  }
}
