import * as THREE from 'three';
import { Storage } from '../save/Storage';

export type CutsceneId = 'CS0' | 'CS2' | 'CS3' | 'CS4' | 'CS5a' | 'CS5b';

interface CutsceneLine {
  text: string;
  durationSec: number;
}

interface CutsceneSpec {
  id: CutsceneId;
  title: string;
  lines: readonly CutsceneLine[];
  /** Offset camera tương đối so với xe người chơi (từ đầu -> cuối cutscene) */
  camFrom: readonly [number, number, number];
  camTo: readonly [number, number, number];
  lookAtY: number;
}

const CUTSCENES: Record<CutsceneId, CutsceneSpec> = {
  CS0: {
    id: 'CS0',
    title: 'CHIẾN DỊCH 141',
    lines: [
      { text: '22h đêm — Tên cướp giật bao tiền tiệm tạp hóa rồi rồ ga bỏ chạy!', durationSec: 2.2 },
      { text: 'CSHS bật dậy, lột áo khoác lộ phù hiệu 141 — Nhảy lên xe truy đuổi!', durationSec: 2.2 },
      { text: '3 ... 2 ... 1 — XUẤT PHÁT!', durationSec: 1.6 },
    ],
    camFrom: [4.5, 2.2, 4.5],
    camTo: [0, 4.4, 7.4],
    lookAtY: 1.0,
  },
  CS2: {
    id: 'CS2',
    title: 'PHASE 2 — ÁP SÁT',
    lines: [
      { text: 'Tên cướp mở cốp xe, lôi ra bom, súng và túi đinh cười khẩy!', durationSec: 2.0 },
      { text: 'Bám sát 60 giây — né toàn bộ đồ cướp ném!', durationSec: 1.6 },
    ],
    camFrom: [-3.2, 2.8, 3.2],
    camTo: [0, 3.6, 5.9],
    lookAtY: 1.0,
  },
  CS3: {
    id: 'CS3',
    title: 'PHASE 3 — HẠ GỤC',
    lines: [
      { text: 'Tên cướp mò cốp trống rỗng, bóp cò súng kêu tạch — HẾT ĐẠN RỒI!', durationSec: 1.8 },
      { text: 'Hai xe lao lên đường đê vắng — BẤM LIÊN TỤC ĐỂ HÚC NGÃ CƯỚP!', durationSec: 1.6 },
    ],
    camFrom: [3.6, 2.4, 2.5],
    camTo: [0, 3.1, 5.2],
    lookAtY: 0.9,
  },
  CS4: {
    id: 'CS4',
    title: 'BẮT GỌN!',
    lines: [
      { text: 'CSHS húc văng xe cướp xuống bãi cỏ ven đê!', durationSec: 1.6 },
      { text: 'Đoàn CSCĐ ập tới khống chế, còng tay tên cướp Kền Kền!', durationSec: 1.6 },
      { text: 'CSHS trao trả lại bao tiền cho chủ tiệm tạp hóa. Chiến dịch thành công!', durationSec: 1.8 },
    ],
    camFrom: [0, 3.2, 5.5],
    camTo: [5.5, 4.2, -2.0],
    lookAtY: 1.0,
  },
  CS5a: {
    id: 'CS5a',
    title: 'NGÃ XE!',
    lines: [
      { text: 'Xe khuỷu mạnh sau cú va chạm — tiếng pô xe tên cướp xa dần trong đêm...', durationSec: 2.0 },
    ],
    camFrom: [0, 3.8, 6.8],
    camTo: [-2.8, 5.2, 9.2],
    lookAtY: 0.6,
  },
  CS5b: {
    id: 'CS5b',
    title: 'CƯỚP TẨU THOÁT!',
    lines: [
      { text: 'Tên cướp giật lại tay lái, tăng tốc biến mất vào bóng tối cuối đê...', durationSec: 2.4 },
    ],
    camFrom: [0, 3.1, 5.2],
    camTo: [0, 5.5, 11.0],
    lookAtY: 0.8,
  },
};

interface QueuedCutscene {
  spec: CutsceneSpec;
  onComplete: () => void;
}

/**
 * Hệ thống Cutscene dạng dữ liệu (camera path + text overlay + thời lượng).
 * Mọi cutscene dừng đồng hồ 190s và có thể bỏ qua bằng 1 chạm từ lần chơi thứ 2.
 */
export class CutsceneSystem {
  private readonly overlay: HTMLDivElement;
  private readonly titleEl: HTMLDivElement;
  private readonly textEl: HTMLParagraphElement;
  private readonly skipHintEl: HTMLDivElement;

  private readonly queue: QueuedCutscene[] = [];
  private current: QueuedCutscene | null = null;
  private elapsed = 0;
  private totalDuration = 0;
  private canSkip = false;

  private readonly onSkipTap = (): void => {
    if (!this.current || !this.canSkip) return;
    this.finishCurrent();
  };

  private readonly onSkipKey = (e: KeyboardEvent): void => {
    if (!this.current || !this.canSkip || e.repeat) return;
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
      e.preventDefault();
      this.finishCurrent();
    }
  };

  constructor(container: HTMLElement) {
    this.overlay = document.createElement('div');
    this.overlay.className = 'cutscene-overlay hidden';

    const topBar = document.createElement('div');
    topBar.className = 'cutscene-letterbox top';

    const bottomBar = document.createElement('div');
    bottomBar.className = 'cutscene-letterbox bottom';

    this.titleEl = document.createElement('div');
    this.titleEl.className = 'cutscene-title';

    this.textEl = document.createElement('p');
    this.textEl.className = 'cutscene-text';

    this.skipHintEl = document.createElement('div');
    this.skipHintEl.className = 'cutscene-skip-hint';
    this.skipHintEl.textContent = 'Chạm hoặc bấm Space để bỏ qua ›';

    bottomBar.append(this.titleEl, this.textEl, this.skipHintEl);
    this.overlay.append(topBar, bottomBar);
    container.appendChild(this.overlay);

    this.overlay.addEventListener('pointerdown', this.onSkipTap);
    window.addEventListener('keydown', this.onSkipKey);
  }

  get isPlaying(): boolean {
    return this.current !== null;
  }

  get currentId(): CutsceneId | null {
    return this.current?.spec.id ?? null;
  }

  play(id: CutsceneId, onComplete: () => void): void {
    const spec = CUTSCENES[id];
    this.queue.push({ spec, onComplete });
    if (!this.current) {
      this.startNext();
    }
  }

  private startNext(): void {
    const next = this.queue.shift() ?? null;
    this.current = next;
    if (!next) {
      this.overlay.classList.add('hidden');
      return;
    }

    this.elapsed = 0;
    this.totalDuration = next.spec.lines.reduce((sum, l) => sum + l.durationSec, 0);
    this.canSkip = Storage.canSkipCutscene();

    this.titleEl.textContent = next.spec.title;
    this.textEl.textContent = next.spec.lines[0]?.text ?? '';
    this.skipHintEl.classList.toggle('hidden', !this.canSkip);
    this.overlay.classList.remove('hidden');
  }

  update(dt: number, camera: THREE.PerspectiveCamera, anchorX: number, anchorZ: number): void {
    if (!this.current) return;

    this.elapsed += dt;
    const { spec } = this.current;

    // Cập nhật câu thoại tương ứng mốc thời gian
    let acc = 0;
    for (const line of spec.lines) {
      acc += line.durationSec;
      if (this.elapsed <= acc) {
        if (this.textEl.textContent !== line.text) {
          this.textEl.textContent = line.text;
        }
        break;
      }
    }

    // Nội suy camera mượt từ camFrom -> camTo
    const t = Math.min(1, this.elapsed / Math.max(0.1, this.totalDuration));
    const eased = 1 - Math.pow(1 - t, 2);
    const cx = anchorX + THREE.MathUtils.lerp(spec.camFrom[0], spec.camTo[0], eased);
    const cy = THREE.MathUtils.lerp(spec.camFrom[1], spec.camTo[1], eased);
    const cz = anchorZ + THREE.MathUtils.lerp(spec.camFrom[2], spec.camTo[2], eased);

    camera.position.set(cx, cy, cz);
    camera.lookAt(anchorX, spec.lookAtY, anchorZ - 4);

    if (this.elapsed >= this.totalDuration) {
      this.finishCurrent();
    }
  }

  private finishCurrent(): void {
    const finished = this.current;
    this.current = null;
    if (!finished) return;

    if (this.queue.length === 0) {
      this.overlay.classList.add('hidden');
    }
    finished.onComplete();
    if (!this.current && this.queue.length > 0) {
      this.startNext();
    }
  }

  cancelAll(): void {
    this.queue.length = 0;
    this.current = null;
    this.overlay.classList.add('hidden');
  }

  dispose(): void {
    this.overlay.removeEventListener('pointerdown', this.onSkipTap);
    window.removeEventListener('keydown', this.onSkipKey);
    this.overlay.remove();
  }
}
