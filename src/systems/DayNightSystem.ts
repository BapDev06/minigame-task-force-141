import * as THREE from 'three';
import { DAY, RENDER } from '../config';
import { Storage } from '../save/Storage';
import type { WeatherSystem } from './WeatherSystem';

/** Thoại / phụ đề đổi theo ngày – đêm (đọc từ Cài đặt) */
export function dayNightText(night: string, day: string): string {
  return Storage.getSettings().dayMode ? day : night;
}

/** Cặp câu đêm → ngày cho phụ đề cutscene */
const DAY_LINES: ReadonlyArray<readonly [string, string]> = [
  ['Tan lớp đêm ở Trường ĐH Mở', 'Tan lớp chiều ở Trường ĐH Mở'],
  ['giữa phố đêm', 'giữa phố đông người'],
  ['23 giờ. Phố đêm vẫn tấp nập xe cộ...', '4 giờ chiều. Phố xá nắng chang chang, xe cộ tấp nập...'],
  ['phố đêm', 'phố phường'],
  ['đêm nay', 'hôm nay'],
  ['Đêm nay', 'Hôm nay'],
];

/** Phụ đề: chơi ban ngày thì đổi các cụm chỉ ban đêm sang ban ngày */
export function adaptLineForTime(text: string): string {
  if (!Storage.getSettings().dayMode) return text;
  let out = text;
  for (const [night, day] of DAY_LINES) out = out.split(night).join(day);
  return out;
}

export interface DayNightLights {
  hemi: THREE.HemisphereLight;
  ambient: THREE.AmbientLight;
  /** Đèn trăng (đêm) / mặt trời (ngày), cũng là đèn đổ bóng */
  sun: THREE.DirectionalLight;
  headlight: THREE.SpotLight;
}

/**
 * Chơi ban ngày / ban đêm:
 * - Đổi màu trời, sương, đèn bán cầu, đèn trăng ↔ mặt trời, độ phơi sáng (nhân độ sáng trong Cài đặt).
 * - Ban ngày giảm phát sáng (emissive) của mọi vật liệu: cửa sổ, đèn đường, biển hiệu bớt rực.
 *   Vật thể sinh thêm sau đó được quét lại định kỳ (rẻ: chỉ đổi số, không biên dịch shader).
 */
export class DayNightSystem {
  private readonly scene: THREE.Scene;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly lights: DayNightLights;
  private readonly weather: WeatherSystem;
  private day = false;
  private sweepTimer = 0;
  /** Cần quét trả lại phát sáng gốc sau khi chuyển ngày → đêm */
  private restorePending = false;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, lights: DayNightLights, weather: WeatherSystem) {
    this.scene = scene;
    this.renderer = renderer;
    this.lights = lights;
    this.weather = weather;
  }

  get isDay(): boolean {
    return this.day;
  }

  apply(day: boolean, brightness: number): void {
    const changed = day !== this.day;
    this.day = day;
    const { hemi, ambient, sun, headlight } = this.lights;
    hemi.color.set(day ? DAY.HEMI_SKY : RENDER.HEMI_SKY);
    hemi.groundColor.set(day ? DAY.HEMI_GROUND : RENDER.HEMI_GROUND);
    ambient.intensity = day ? DAY.AMBIENT_INTENSITY : RENDER.AMBIENT_INTENSITY;
    sun.color.set(day ? DAY.SUN_COLOR : RENDER.MOON_COLOR);
    sun.intensity = day ? DAY.SUN_INTENSITY : RENDER.MOON_INTENSITY;
    headlight.intensity = day ? DAY.HEADLIGHT_INTENSITY : RENDER.HEADLIGHT_INTENSITY;
    this.renderer.toneMappingExposure = (day ? DAY.EXPOSURE : RENDER.EXPOSURE) * brightness;
    // Trời, sương, cường độ đèn bán cầu do WeatherSystem đặt theo bảng màu ngày/đêm
    this.weather.setDay(day);
    if (changed) {
      this.restorePending = !day;
      this.sweep();
    }
  }

  /** Độ sáng (Cài đặt) */
  setBrightness(b: number): void {
    this.renderer.toneMappingExposure = (this.day ? DAY.EXPOSURE : RENDER.EXPOSURE) * b;
  }

  update(dt: number): void {
    if (!this.day && !this.restorePending) return;
    this.sweepTimer -= dt;
    if (this.sweepTimer > 0) return;
    this.sweepTimer = DAY.SWEEP_SEC;
    this.sweep();
    this.restorePending = false;
  }

  /** Đặt emissiveIntensity = gốc × hệ số (gốc lưu trong userData lần đầu gặp) */
  private sweep(): void {
    const k = this.day ? DAY.EMISSIVE_SCALE : 1;
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m) return;
      for (const mat of Array.isArray(m) ? m : [m]) {
        const e = mat as THREE.MeshStandardMaterial;
        if (typeof e.emissiveIntensity !== 'number') continue;
        const ud = e.userData as { baseEmissive?: number };
        if (ud.baseEmissive === undefined) ud.baseEmissive = e.emissiveIntensity;
        e.emissiveIntensity = ud.baseEmissive * k;
      }
    });
  }
}
