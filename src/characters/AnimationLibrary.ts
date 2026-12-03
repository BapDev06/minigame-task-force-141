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
 */
export class AnimationLibrary {
  private static instance: AnimationLibrary | null = null;
  private models = new Map<ModelKey, GLTF>();
  private clips = new Map<ModelKey, Map<string, THREE.AnimationClip>>();
  private loadingPromise: Promise<void> | null = null;
  private warnedMissing = new Set<string>();

  static getInstance(): AnimationLibrary {
    if (!this.instance) {
      this.instance = new AnimationLibrary();
    }
    return this.instance;
  }

  async load(onProgress?: (ratio: number) => void): Promise<void> {
    if (this.loadingPromise) return this.loadingPromise;

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const keys = Object.keys(MODEL_FILES) as ModelKey[];
    const progress = new Map<ModelKey, number>();
    const report = (): void => {
      let sum = 0;
      for (const k of keys) sum += progress.get(k) ?? 0;
      onProgress?.(Math.min(0.99, sum / keys.length));
    };

    this.loadingPromise = Promise.all(
      keys.map(
        (key) =>
          new Promise<void>((resolve) => {
            loader.load(
              `${import.meta.env.BASE_URL}models/${modelPath(key)}`,
              (gltf) => {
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
          }),
      ),
    ).then(() => onProgress?.(1));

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
