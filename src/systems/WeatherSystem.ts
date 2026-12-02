import * as THREE from 'three';
import { RENDER, WEATHER } from '../config';
import type { Rng } from '../core/Rng';

export type WeatherKind = 'clear' | 'rain' | 'storm' | 'fog';

export interface WeatherHooks {
  /** Tiếng mưa lặp (0 = tắt) */
  setRain?: (amount: number) => void;
  /** Tiếng sấm */
  thunder?: () => void;
  /** Đường ướt (bóng loáng) */
  setWet?: (wet: boolean) => void;
}

/**
 * Thời tiết ngẫu nhiên mỗi ván: quang đãng / mưa / giông (mưa to + sét) / sương mù.
 * Mưa là các vệt nước InstancedMesh (1 draw call) bám theo camera; sét làm sáng loá trời trong tích tắc.
 */
export class WeatherSystem {
  private readonly scene: THREE.Scene;
  private readonly hemi: THREE.HemisphereLight;
  private readonly fog: THREE.Fog;
  private readonly sky: THREE.Color;
  private readonly hooks: WeatherHooks;

  private readonly rain: THREE.InstancedMesh;
  private readonly drops: Float32Array; // x, y, z tương đối camera
  private readonly dummy = new THREE.Object3D();
  private activeDrops = 0;

  private kind: WeatherKind = 'clear';
  private lightningTimer = 0;
  private flashT = 0;
  private baseHemi: number = RENDER.HEMI_INTENSITY;

  constructor(scene: THREE.Scene, hemi: THREE.HemisphereLight, hooks: WeatherHooks = {}) {
    this.scene = scene;
    this.hemi = hemi;
    this.fog = scene.fog as THREE.Fog;
    this.sky = scene.background as THREE.Color;
    this.hooks = hooks;

    const geo = new THREE.BoxGeometry(0.02, 0.9, 0.02);
    const mat = new THREE.MeshBasicMaterial({ color: 0xa9c6ff, transparent: true, opacity: 0.45, depthWrite: false, fog: true });
    this.rain = new THREE.InstancedMesh(geo, mat, WEATHER.MAX_DROPS);
    this.rain.frustumCulled = false;
    this.rain.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rain.visible = false;
    this.drops = new Float32Array(WEATHER.MAX_DROPS * 3);
    for (let i = 0; i < WEATHER.MAX_DROPS; i++) this.respawnDrop(i, true);
    scene.add(this.rain);
  }

  get current(): WeatherKind {
    return this.kind;
  }

  /** Chọn thời tiết ngẫu nhiên theo trọng số trong config */
  randomize(rng: Rng, lowQuality: boolean): WeatherKind {
    const w = WEATHER.WEIGHTS;
    const total = w.clear + w.rain + w.storm + w.fog;
    let r = rng.next() * total;
    let kind: WeatherKind = 'clear';
    for (const k of ['clear', 'rain', 'storm', 'fog'] as const) {
      r -= w[k];
      if (r <= 0) {
        kind = k;
        break;
      }
    }
    this.set(kind, lowQuality);
    return kind;
  }

  set(kind: WeatherKind, lowQuality = false): void {
    this.kind = kind;
    const wet = kind === 'rain' || kind === 'storm';
    const density = kind === 'storm' ? 1 : kind === 'rain' ? 0.6 : 0;
    this.activeDrops = Math.round(WEATHER.MAX_DROPS * density * (lowQuality ? 0.4 : 1));
    this.rain.count = this.activeDrops;
    this.rain.visible = this.activeDrops > 0;
    this.hooks.setWet?.(wet);
    this.hooks.setRain?.(density);

    // Sương mù / trời mưa: tầm nhìn ngắn hơn, trời xám hơn
    if (kind === 'fog') {
      this.fog.near = WEATHER.FOG_NEAR;
      this.fog.far = WEATHER.FOG_FAR;
      this.fog.color.set(WEATHER.FOG_COLOR);
      this.sky.set(WEATHER.FOG_COLOR);
    } else if (wet) {
      this.fog.near = RENDER.FOG_NEAR * 0.75;
      this.fog.far = RENDER.FOG_FAR * 0.8;
      this.fog.color.set(WEATHER.RAIN_SKY);
      this.sky.set(WEATHER.RAIN_SKY);
    } else {
      this.fog.near = RENDER.FOG_NEAR;
      this.fog.far = RENDER.FOG_FAR;
      this.fog.color.set(RENDER.FOG_COLOR);
      this.sky.set(RENDER.SKY_COLOR);
    }
    this.baseHemi = wet ? RENDER.HEMI_INTENSITY * 0.85 : RENDER.HEMI_INTENSITY;
    this.hemi.intensity = this.baseHemi;
    this.lightningTimer = WEATHER.LIGHTNING_MIN;
  }

  private respawnDrop(i: number, anyHeight: boolean): void {
    const o = i * 3;
    this.drops[o] = (Math.random() - 0.5) * WEATHER.AREA_X * 2;
    this.drops[o + 1] = anyHeight ? Math.random() * WEATHER.AREA_Y : WEATHER.AREA_Y;
    this.drops[o + 2] = WEATHER.AREA_Z_FRONT + Math.random() * (WEATHER.AREA_Z_BACK - WEATHER.AREA_Z_FRONT);
  }

  update(dt: number, camera: THREE.Camera): void {
    if (this.activeDrops > 0) {
      const cx = camera.position.x;
      const cz = camera.position.z;
      for (let i = 0; i < this.activeDrops; i++) {
        const o = i * 3;
        this.drops[o + 1] -= WEATHER.FALL_SPEED * dt;
        this.drops[o] += WEATHER.WIND * dt;
        if (this.drops[o + 1] < 0) this.respawnDrop(i, false);
        this.dummy.position.set(cx + this.drops[o], this.drops[o + 1], cz + this.drops[o + 2]);
        this.dummy.rotation.z = -WEATHER.WIND * 0.03;
        this.dummy.updateMatrix();
        this.rain.setMatrixAt(i, this.dummy.matrix);
      }
      this.rain.instanceMatrix.needsUpdate = true;
    }

    // Giông: sét đánh ngẫu nhiên — trời loá 2 nhịp rồi sấm
    if (this.kind === 'storm') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = WEATHER.LIGHTNING_MIN + Math.random() * (WEATHER.LIGHTNING_MAX - WEATHER.LIGHTNING_MIN);
        this.flashT = 0.35;
        setTimeout(() => this.hooks.thunder?.(), 400 + Math.random() * 700);
      }
    }
    if (this.flashT > 0) {
      this.flashT = Math.max(0, this.flashT - dt);
      const t = this.flashT;
      const on = t > 0.25 || (t > 0.05 && t < 0.15);
      this.hemi.intensity = on ? this.baseHemi * 4 : this.baseHemi;
      this.sky.set(on ? 0x8892b8 : this.kind === 'storm' ? WEATHER.RAIN_SKY : RENDER.SKY_COLOR);
    }
  }

  dispose(): void {
    this.hooks.setRain?.(0);
    this.rain.geometry.dispose();
    (this.rain.material as THREE.Material).dispose();
    this.scene.remove(this.rain);
  }
}
