import * as THREE from 'three';
import { DAY, EASTER_EGG, RENDER, ROAD, WEATHER } from '../config';
import type { Rng } from '../core/Rng';

/** flood = mưa ngập (easter egg huy hiệu OU): mưa to, nước dâng ngập mặt đường khi startFlood() */
export type WeatherKind = 'clear' | 'rain' | 'storm' | 'fog' | 'flood';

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
 * Mưa ngập: thêm 1 mặt nước phẳng phủ lòng đường (bám theo camera), dâng dần khi startFlood().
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
  private readonly water: THREE.Mesh;
  private floodLevel = 0;
  private floodTarget = 0;

  private kind: WeatherKind = 'clear';
  private day = false;
  /** Đang chạy trong hầm kín (Hầm Thủ Thiêm): tạm che mưa rơi */
  private sheltered = false;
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

    // Mặt nước ngập: chỉ phủ lòng đường + bó vỉa (vỉa hè cao hơn mực nước nên vẫn khô)
    this.water = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD.WIDTH + ROAD.CURB_WIDTH * 2, 220),
      new THREE.MeshPhongMaterial({ color: 0x4e6a86, specular: 0x9fb8d8, shininess: 110, transparent: true, opacity: 0.62, depthWrite: false }),
    );
    this.water.rotation.x = -Math.PI / 2;
    this.water.visible = false;
    scene.add(this.water);
  }

  /** Mực nước hiện tại (m), 0 = không ngập */
  get waterLevel(): number {
    return this.floodLevel;
  }

  /** Bắt đầu cho nước dâng (chỉ khi đang mưa ngập) */
  startFlood(): void {
    if (this.kind === 'flood') this.floodTarget = EASTER_EGG.FLOOD_LEVEL;
  }

  get current(): WeatherKind {
    return this.kind;
  }

  /** Chọn thời tiết ngẫu nhiên theo trọng số trong config */
  randomize(rng: Rng, lowQuality: boolean, allowFlood = false): WeatherKind {
    if (allowFlood && rng.next() < EASTER_EGG.FLOOD_CHANCE) {
      this.set('flood', lowQuality);
      return 'flood';
    }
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

  /** Che mưa khi xe đang đi trong hầm kín */
  setSheltered(sheltered: boolean): void {
    if (this.sheltered === sheltered) return;
    this.sheltered = sheltered;
    this.rain.visible = !sheltered && this.activeDrops > 0;
    const density = this.kind === 'storm' || this.kind === 'flood' ? 1 : this.kind === 'rain' ? 0.6 : 0;
    this.hooks.setRain?.(sheltered ? density * 0.2 : density);
  }

  /** Bảng màu ban ngày (DayNightSystem gọi); dựng lại trời/sương theo thời tiết hiện tại */
  setDay(day: boolean): void {
    this.day = day;
    this.applySky(this.kind);
  }

  set(kind: WeatherKind, lowQuality = false): void {
    this.kind = kind;
    this.floodLevel = 0;
    this.floodTarget = 0;
    this.water.visible = false;
    const wet = kind === 'rain' || kind === 'storm' || kind === 'flood';
    const density = kind === 'storm' || kind === 'flood' ? 1 : kind === 'rain' ? 0.6 : 0;
    this.activeDrops = Math.round(WEATHER.MAX_DROPS * density * (lowQuality ? 0.4 : 1));
    this.rain.count = this.activeDrops;
    this.rain.visible = !this.sheltered && this.activeDrops > 0;
    this.hooks.setWet?.(wet);
    this.hooks.setRain?.(this.sheltered ? density * 0.2 : density);

    this.applySky(kind);
    this.lightningTimer = WEATHER.LIGHTNING_MIN;
  }

  private applySky(kind: WeatherKind): void {
    const wet = kind === 'rain' || kind === 'storm' || kind === 'flood';
    const day = this.day;
    // Sương mù / trời mưa: tầm nhìn ngắn hơn, trời xám hơn
    if (kind === 'fog') {
      this.fog.near = WEATHER.FOG_NEAR;
      this.fog.far = WEATHER.FOG_FAR;
      this.fog.color.set(WEATHER.FOG_COLOR);
      this.sky.set(WEATHER.FOG_COLOR);
    } else if (wet) {
      this.fog.near = RENDER.FOG_NEAR * 0.75;
      this.fog.far = RENDER.FOG_FAR * 0.8;
      this.fog.color.set(day ? DAY.RAIN_SKY : WEATHER.RAIN_SKY);
      this.sky.set(day ? DAY.RAIN_SKY : WEATHER.RAIN_SKY);
    } else {
      this.fog.near = day ? DAY.FOG_NEAR : RENDER.FOG_NEAR;
      this.fog.far = day ? DAY.FOG_FAR : RENDER.FOG_FAR;
      this.fog.color.set(day ? DAY.FOG_COLOR : RENDER.FOG_COLOR);
      this.sky.set(day ? DAY.SKY_COLOR : RENDER.SKY_COLOR);
    }
    const hemi = day ? DAY.HEMI_INTENSITY : RENDER.HEMI_INTENSITY;
    this.baseHemi = wet ? hemi * 0.85 : hemi;
    this.hemi.intensity = this.baseHemi;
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

    // Nước dâng dần, mặt nước bám theo camera
    if (this.floodTarget > this.floodLevel) {
      this.floodLevel = Math.min(this.floodTarget, this.floodLevel + (EASTER_EGG.FLOOD_LEVEL / EASTER_EGG.FLOOD_RISE_SEC) * dt);
    }
    this.water.visible = this.floodLevel > 0.005;
    if (this.water.visible) this.water.position.set(0, this.floodLevel, camera.position.z - 80);

    // Giông: sét đánh ngẫu nhiên — trời loá 2 nhịp rồi sấm
    if (this.kind === 'storm' || this.kind === 'flood') {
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
      this.sky.set(on ? 0x8892b8 : this.kind === 'storm' || this.kind === 'flood' ? (this.day ? DAY.RAIN_SKY : WEATHER.RAIN_SKY) : this.day ? DAY.SKY_COLOR : RENDER.SKY_COLOR);
    }
  }

  dispose(): void {
    this.hooks.setRain?.(0);
    this.rain.geometry.dispose();
    (this.rain.material as THREE.Material).dispose();
    this.scene.remove(this.rain);
    this.water.geometry.dispose();
    (this.water.material as THREE.Material).dispose();
    this.scene.remove(this.water);
  }
}
