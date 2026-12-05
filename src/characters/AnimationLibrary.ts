import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { MODELS } from '../config';

/**
 * Model nhân vật dùng bản đã giảm lưới (~13k thay vì ~50k tam giác, sinh bằng `npm run models:lite`)
 * trong public/models/lite/. Đặt MODELS.LITE = false để dùng lại bản gốc.
 */
function modelPath(key: ModelKey): string {
  const file = MODEL_FILES[key];
  return MODELS.LITE && file.startsWith('fox_') ? `lite/${file}` : file;
}

/** Các model xuất hiện cận cảnh thường xuyên (giữ độ nét cao hơn trên điện thoại) */
const HERO_MODELS = new Set<ModelKey>(['fox_congan', 'fox_cuop', 'fox_csgt', 'fox_cscd', 'cash_stacks', 'mpc_booth']);

/** Các khe texture chuẩn trên vật liệu GLTF */
const TEX_SLOTS = ['map', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'normalMap', 'aoMap', 'alphaMap'] as const;

function isMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (window.matchMedia?.('(pointer: coarse)').matches ?? false) || Math.min(window.innerWidth, window.innerHeight) <= 768;
}

/** Chọn lũy thừa của 2 lớn nhất không vượt quá min(n, max) để tương thích mọi GPU di động */
function potFloorClamped(n: number, max: number): number {
  const clamped = Math.max(1, Math.min(n, max));
  let p = 1;
  while (p * 2 <= clamped) p *= 2;
  return p;
}

/** Hash nhanh nội dung canvas (2 mã 32-bit) để gộp texture trùng giữa các model cáo */
function hashCanvas(ctx: CanvasRenderingContext2D, w: number, h: number): string {
  const data = ctx.getImageData(0, 0, w, h).data;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  // Lấy mẫu bước 16 byte (~4 pixel) cho ảnh lớn để vừa nhanh (<0.5ms) vừa tránh đụng độ
  const step = data.length > 65536 ? 16 : 4;
  for (let i = 0; i < data.length; i += step) {
    const v = (data[i] | (data[i + 1] << 8) | (data[i + 2] << 16) | (data[i + 3] << 24)) >>> 0;
    h1 = Math.imul(h1 ^ v, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (v + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16)}_${h2.toString(16)}`;
}

type TexSource = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

function sourceDimensions(img: TexSource): { w: number; h: number } {
  if (typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement) {
    return { w: img.naturalWidth || img.width, h: img.naturalHeight || img.height };
  }
  return { w: img.width, h: img.height };
}

/** Toàn bộ model 3D của game (public/models/*.glb) */
export const MODEL_FILES = {
  fox_congan: 'fox_congan.glb',
  fox_cuop: 'fox_cuop.glb',
  fox_csgt: 'fox_csgt.glb',
  fox_cscd: 'fox_cscd.glb',
  fox_dan1: 'fox_dan1.glb',
  fox_dan2: 'fox_dan2.glb',
  fox_mpc: 'fox_mpc.glb',
  fox_banhangrong: 'fox_banhangrong.glb',
  fox_sinhvien: 'fox_sinhvien.glb',
  bike_cshs: 'bike_cshs.glb',
  bike_congan: 'bike_congan.glb',
  bike_csgt: 'bike_csgt.glb',
  bike_cscd: 'bike_cscd.glb',
  bike_xeso: 'bike_xeso.glb',
  cash_stacks: 'cash_stacks.glb',
  mpc_booth: 'mpc_booth.glb',
  mrgold: 'mrgold.glb',
  item_balo_ou: 'item_balo_ou.glb',
} as const;

export type ModelKey = keyof typeof MODEL_FILES;

/**
 * Tải mọi model GLB đúng 1 lần (nén meshopt + texture WebP) và chia sẻ cho toàn game.
 * Mỗi model cáo có bộ AnimationClip riêng (cùng bộ xương 37 xương, 20 clip).
 * Toàn bộ texture GLB được giải mã qua HTMLImageElement → vẽ lại sang Canvas lũy thừa 2
 * và khử trùng lặp để giảm mạnh VRAM (~263 MB → ~25–50 MB) và tránh lỗi texture đen trên điện thoại.
 */
export class AnimationLibrary {
  private static instance: AnimationLibrary | null = null;
  private models = new Map<ModelKey, GLTF>();
  private clips = new Map<ModelKey, Map<string, THREE.AnimationClip>>();
  private loadingPromise: Promise<void> | null = null;
  private warnedMissing = new Set<string>();
  /** Bộ nhớ đệm gộp texture trùng nhau giữa các GLB */
  private sharedTextures = new Map<string, THREE.Texture>();
  /** Toàn bộ texture đang giữ (để ép nạp lại sau sự kiện webglcontextrestored) */
  private managedTextures = new Set<THREE.Texture>();

  static getInstance(): AnimationLibrary {
    if (!this.instance) {
      this.instance = new AnimationLibrary();
    }
    return this.instance;
  }

  /**
   * Chuẩn hóa texture của 1 GLB:
   * - Đưa về Canvas lũy thừa 2 (POT) giới hạn kích thước maxSize → tránh lỗi NPOT/ImageBitmap/revoked blob URL trên mobile.
   * - Gộp các texture trùng hệt nhau giữa các model cáo → giảm mạnh VRAM.
   */
  private optimizeModelTextures(gltf: GLTF, maxSize: number): void {
    const processed = new Map<THREE.Texture, THREE.Texture>();

    const normalize = (tex: THREE.Texture): THREE.Texture => {
      const done = processed.get(tex);
      if (done) return done;

      const img = tex.image as TexSource | undefined;
      if (!img) {
        this.managedTextures.add(tex);
        processed.set(tex, tex);
        return tex;
      }

      const { w, h } = sourceDimensions(img);
      if (w <= 0 || h <= 0) {
        this.managedTextures.add(tex);
        processed.set(tex, tex);
        return tex;
      }

      const tw = potFloorClamped(w, maxSize);
      const th = potFloorClamped(h, maxSize);
      const canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        this.managedTextures.add(tex);
        processed.set(tex, tex);
        return tex;
      }

      // Texture bảng màu (NearestFilter) tắt làm mịn để không bị lem màu giữa các ô
      ctx.imageSmoothingEnabled = tex.magFilter !== THREE.NearestFilter;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, tw, th);
      ctx.drawImage(img, 0, 0, tw, th);

      // Giải phóng ImageBitmap nếu có
      if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) {
        img.close();
      }

      let dedupKey: string | null = null;
      try {
        const sig = hashCanvas(ctx, tw, th);
        dedupKey = `${tw}x${th}|${tex.colorSpace}|${tex.wrapS}|${tex.wrapT}|${tex.magFilter}|${tex.minFilter}|${tex.flipY ? 1 : 0}|${sig}`;
      } catch {
        /* không đọc được pixel → bỏ qua gộp trùng */
      }

      if (dedupKey) {
        const existing = this.sharedTextures.get(dedupKey);
        if (existing) {
          tex.dispose();
          processed.set(tex, existing);
          return existing;
        }
      }

      tex.image = canvas;
      tex.needsUpdate = true;
      if (dedupKey) this.sharedTextures.set(dedupKey, tex);
      this.managedTextures.add(tex);
      processed.set(tex, tex);
      return tex;
    };

    gltf.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const record = m as unknown as Record<string, unknown>;
        for (const slot of TEX_SLOTS) {
          const val = record[slot];
          if (val instanceof THREE.Texture) {
            const next = normalize(val);
            if (next !== val) {
              record[slot] = next;
              m.needsUpdate = true;
            }
          }
        }
      }
    });
  }

  /** Đánh dấu nạp lại toàn bộ texture GLB lên GPU (gọi khi WebGL context được khôi phục) */
  markTexturesNeedsUpdate(): void {
    for (const tex of this.managedTextures) {
      tex.needsUpdate = true;
    }
  }

  async load(onProgress?: (ratio: number) => void): Promise<void> {
    if (this.loadingPromise) return this.loadingPromise;

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    // Ép dùng TextureLoader (HTMLImageElement) thay vì ImageBitmapLoader:
    // khắc phục triệt để lỗi texture WebP trong GLB bị đen trên Safari iOS / Android WebView / GPU di động.
    loader.register((parser) => {
      const texLoader = new THREE.TextureLoader(parser.options.manager);
      texLoader.setCrossOrigin(parser.options.crossOrigin);
      texLoader.setRequestHeader(parser.options.requestHeader);
      (parser as unknown as { textureLoader: THREE.TextureLoader }).textureLoader = texLoader;
      return { name: 'CD141_SafeTextureLoader' };
    });

    const mobile = isMobileDevice();
    const keys = Object.keys(MODEL_FILES) as ModelKey[];
    const progress = new Map<ModelKey, number>();
    const report = (): void => {
      let sum = 0;
      for (const k of keys) sum += progress.get(k) ?? 0;
      onProgress?.(Math.min(0.99, sum / keys.length));
    };

    const loadOne = (key: ModelKey): Promise<void> =>
      new Promise<void>((resolve) => {
        loader.load(
          `${import.meta.env.BASE_URL}models/${modelPath(key)}`,
          (gltf) => {
            // Giới hạn kích thước texture: mobile 512 cho nhân vật chính/tiền & 256 cho phụ; PC tối đa 512
            const maxTex = mobile ? (HERO_MODELS.has(key) ? 512 : 256) : 512;
            this.optimizeModelTextures(gltf, maxTex);
            this.models.set(key, gltf);
            const map = new Map<string, THREE.AnimationClip>();
            for (const clip of gltf.animations) map.set(clip.name, clip);
            this.clips.set(key, map);
            progress.set(key, 1);
            report();
            resolve();
          },
          (xhr) => {
            if (xhr.total > 0) {
              progress.set(key, xhr.loaded / xhr.total);
              report();
            }
          },
          (err) => {
            // Thiếu 1 model không làm hỏng game: phía dùng sẽ rơi về hình khối dự phòng
            console.warn(`[AnimationLibrary] Không tải được ${MODEL_FILES[key]}:`, err);
            progress.set(key, 1);
            resolve();
          },
        );
      });

    // Tải tuần tự theo nhóm nhỏ (3 trên mobile, 6 trên PC) để không vọt đỉnh RAM/VRAM khi giải mã 18 GLB cùng lúc
    const concurrency = mobile ? 3 : 6;
    let cursor = 0;
    const worker = async (): Promise<void> => {
      while (cursor < keys.length) {
        const key = keys[cursor++];
        await loadOne(key);
      }
    };

    this.loadingPromise = Promise.all(Array.from({ length: Math.min(concurrency, keys.length) }, () => worker())).then(() =>
      onProgress?.(1),
    );

    return this.loadingPromise;
  }

  getModel(key: ModelKey): GLTF | null {
    return this.models.get(key) ?? null;
  }

  getClipNames(key: ModelKey = 'fox_congan'): string[] {
    return Array.from(this.clips.get(key)?.keys() ?? []);
  }

  getClip(key: ModelKey, name: string, fallbackName?: string): THREE.AnimationClip | null {
    const map = this.clips.get(key);
    if (!map) return null;
    const exact = map.get(name) ?? (fallbackName ? map.get(fallbackName) : undefined);
    if (exact) return exact;

    const warnKey = `${key}:${name}`;
    if (!this.warnedMissing.has(warnKey) && map.size > 0) {
      this.warnedMissing.add(warnKey);
      console.warn(`[AnimationLibrary] ${key} thiếu clip "${name}", dùng Idle.`);
    }
    return map.get('Idle') ?? map.values().next().value ?? null;
  }
}
