import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { DAY, GRAPHICS } from '../config';
import type { SaveSettings } from '../save/Storage';

/**
 * Chất lượng đồ họa cấu hình được trong Cài đặt:
 * - Bóng đổ động: 1 đèn trăng có shadow map, hộp bóng chạy theo người chơi.
 * - Bloom (đèn neon, đèn xe toả sáng) + Độ sâu trường ảnh (xa mờ, người chơi nét) qua EffectComposer.
 * - Mức "low" tắt hết hậu kỳ để giữ 60fps trên máy yếu.
 */
export class GraphicsSystem {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  readonly sun: THREE.DirectionalLight;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private bokehPass: BokehPass | null = null;
  private settings: Readonly<SaveSettings>;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, sun: THREE.DirectionalLight, settings: Readonly<SaveSettings>) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.sun = sun;
    this.settings = settings;

    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    sun.shadow.camera.left = -GRAPHICS.SHADOW_HALF_WIDTH;
    sun.shadow.camera.right = GRAPHICS.SHADOW_HALF_WIDTH;
    sun.shadow.camera.top = GRAPHICS.SHADOW_HALF_LENGTH;
    sun.shadow.camera.bottom = -GRAPHICS.SHADOW_HALF_LENGTH;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 80;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.02;
    scene.add(sun.target);
    this.apply(settings);
  }

  get shadowsOn(): boolean {
    return this.settings.shadows && this.settings.quality !== 'low';
  }

  /** Áp lại cấu hình (gọi khi người chơi đổi Cài đặt) */
  apply(settings: Readonly<SaveSettings>): void {
    const prevShadows = this.renderer.shadowMap.enabled;
    this.settings = settings;
    const shadows = this.shadowsOn;
    this.renderer.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
    const size = settings.quality === 'high' ? GRAPHICS.SHADOW_MAP_HIGH : GRAPHICS.SHADOW_MAP_MEDIUM;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    // Bật/tắt bóng đổ cần biên dịch lại shader (đắt: chỉ làm khi thật sự đổi)
    if (prevShadows !== shadows) this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m) return;
      for (const mat of Array.isArray(m) ? m : [m]) mat.needsUpdate = true;
    });

    // Ban ngày không bật Toả sáng (đèn neon / đèn xe không cần glow) → bớt 1 lượt hậu kỳ nặng
    const bloom = settings.bloom && !(settings.dayMode && DAY.LIGHTS_OFF);
    const wantPost = settings.quality !== 'low' && (bloom || settings.dof);
    if (wantPost) this.buildComposer();
    else this.disposeComposer();
    if (this.bloomPass) this.bloomPass.enabled = bloom;
    if (this.bokehPass) this.bokehPass.enabled = settings.dof;
  }

  private buildComposer(): void {
    if (this.composer) return;
    const size = this.renderer.getSize(new THREE.Vector2());
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), GRAPHICS.BLOOM_STRENGTH, GRAPHICS.BLOOM_RADIUS, GRAPHICS.BLOOM_THRESHOLD);
    composer.addPass(this.bloomPass);
    this.bokehPass = new BokehPass(this.scene, this.camera, {
      focus: GRAPHICS.DOF_FOCUS,
      aperture: GRAPHICS.DOF_APERTURE,
      maxblur: GRAPHICS.DOF_MAX_BLUR,
    });
    composer.addPass(this.bokehPass);
    composer.addPass(new OutputPass());
    composer.setPixelRatio(this.renderer.getPixelRatio());
    composer.setSize(size.x, size.y);
    this.composer = composer;
  }

  private disposeComposer(): void {
    if (!this.composer) return;
    this.composer.dispose();
    this.bloomPass?.dispose();
    this.bokehPass?.dispose();
    this.composer = null;
    this.bloomPass = null;
    this.bokehPass = null;
  }

  /** Hộp bóng đổ + tiêu điểm DOF đi theo người chơi */
  follow(x: number, z: number, focusDistance: number): void {
    this.sun.position.set(x + GRAPHICS.SUN_OFFSET[0], GRAPHICS.SUN_OFFSET[1], z + GRAPHICS.SUN_OFFSET[2]);
    this.sun.target.position.set(x, 0, z - GRAPHICS.SHADOW_HALF_LENGTH * 0.4);
    if (this.bokehPass) {
      const u = this.bokehPass.uniforms as unknown as Record<string, { value: number }>;
      u.focus.value = focusDistance;
    }
  }

  setSize(w: number, h: number): void {
    if (!this.composer) return;
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
  }

  render(): void {
    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.disposeComposer();
  }
}

/** Đánh dấu đổ bóng cho cả nhánh (nhân vật, xe, vật cản) */
export function castShadows(root: THREE.Object3D, receive = false): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    // Vật liệu tự phát sáng / trong suốt không đổ bóng
    if (mat && (mat.transparent || (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial)) return;
    m.castShadow = true;
    m.receiveShadow = receive;
  });
}
