import { LOOP } from '../config';

export interface GameLoopCallbacks {
  /** Cập nhật logic theo bước cố định (60Hz) */
  update: (fixedDt: number) => void;
  /** Render mỗi khung hình màn hình; alpha trong [0, 1) dùng để nội suy nếu cần */
  render: (alpha: number) => void;
}

/**
 * Vòng lặp game chuẩn: fixed-step 60Hz cho update, requestAnimationFrame cho render.
 * Tự động kẹp delta và reset mốc thời gian khi tab bị ẩn để tránh nhảy vị trí.
 */
export class GameLoop {
  private readonly callbacks: GameLoopCallbacks;
  private rafId: number | null = null;
  private running = false;
  private paused = false;
  private lastTimestamp = 0;
  private _lastFrameDelta = 1 / 60;
  private accumulator = 0;

  // Đo FPS mượt theo chu kỳ 0.5 giây
  private fpsFrames = 0;
  private fpsElapsed = 0;
  private _fps = 60;

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      // Xóa phần dư khi ẩn tab để lúc quay lại không chạy dồn nhiều bước
      this.accumulator = 0;
      this.lastTimestamp = 0;
    } else {
      this.lastTimestamp = performance.now();
    }
  };

  constructor(callbacks: GameLoopCallbacks) {
    this.callbacks = callbacks;
  }

  get isRunning(): boolean {
    return this.running;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  get fps(): number {
    return this._fps;
  }

  /** Thời gian thực của khung hình vừa rồi (giây, đã kẹp) — cho hiệu ứng chạy theo khung hình như mưa */
  get lastFrameDelta(): number {
    return this._lastFrameDelta;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.paused = false;
    this.accumulator = 0;
    this.lastTimestamp = performance.now();
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  pause(): void {
    if (this.paused) return;
    this.paused = true;
    this.accumulator = 0;
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.lastTimestamp = performance.now();
    this.accumulator = 0;
  }

  private readonly tick = (timestamp: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.tick);

    if (this.lastTimestamp === 0) {
      this.lastTimestamp = timestamp;
      return;
    }

    const rawDelta = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    this._lastFrameDelta = Math.min(0.1, Math.max(0, rawDelta));

    // Cập nhật chỉ số FPS
    if (rawDelta > 0 && rawDelta < 1) {
      this.fpsFrames += 1;
      this.fpsElapsed += rawDelta;
      if (this.fpsElapsed >= 0.5) {
        this._fps = Math.round(this.fpsFrames / this.fpsElapsed);
        this.fpsFrames = 0;
        this.fpsElapsed = 0;
      }
    }

    // Nếu tab đang ẩn hoặc game đang tạm dừng thì không cập nhật logic
    if (document.hidden || this.paused) {
      this.callbacks.render(0);
      return;
    }

    // Kẹp delta tối đa để chuyển tab / lag spike không làm nhân vật nhảy vọt
    const clampedDelta = Math.min(Math.max(rawDelta, 0), LOOP.MAX_FRAME_DELTA);
    this.accumulator += clampedDelta;

    let substeps = 0;
    while (this.accumulator >= LOOP.FIXED_STEP && substeps < LOOP.MAX_SUBSTEPS) {
      this.callbacks.update(LOOP.FIXED_STEP);
      this.accumulator -= LOOP.FIXED_STEP;
      substeps += 1;
    }

    // Nếu vẫn còn dư sau MAX_SUBSTEPS, bỏ phần dư tránh spiral of death
    if (substeps === LOOP.MAX_SUBSTEPS && this.accumulator > LOOP.FIXED_STEP) {
      this.accumulator = 0;
    }

    const alpha = this.accumulator / LOOP.FIXED_STEP;
    this.callbacks.render(alpha);
  };
}
