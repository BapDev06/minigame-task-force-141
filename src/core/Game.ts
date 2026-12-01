import * as THREE from 'three';
import { CAMERA, COLORS, PLAYER, RENDER, SPEED } from '../config';
import { EventBus } from './EventBus';
import { GameLoop } from './GameLoop';
import { Rng } from './Rng';
import { StateMachine } from './StateMachine';
import { Road } from '../world/Road';

/**
 * Lớp điều phối chính của Chiến Dịch 141.
 * Phase 1: dựng scene đêm, đường 3 làn chạy vô tận, khối hộp người chơi 14 m/s và debug HUD.
 */
export class Game {
  readonly events = new EventBus();
  readonly state: StateMachine;
  readonly rng = new Rng();

  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly loop: GameLoop;
  private readonly road: Road;

  // Người chơi tạm (khối hộp) + đèn pha gắn theo xe
  private readonly playerGroup = new THREE.Group();
  private readonly headlight: THREE.SpotLight;
  private readonly headlightTarget = new THREE.Object3D();
  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];

  // Trạng thái chuyển động theo trục -Z
  private playerZ = 0;
  private prevPlayerZ = 0;
  private speed: number = SPEED.BASE_SPEED;
  private distance = 0;

  // Debug overlay khi URL có ?debug=1
  private readonly isDebug: boolean;
  private debugEl: HTMLDivElement | null = null;
  private debugTimer = 0;

  private readonly onResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, RENDER.MAX_PIXEL_RATIO));
    this.renderer.setSize(width, height, false);
  };

  constructor(container: HTMLElement) {
    this.container = container;
    this.state = new StateMachine('Boot', this.events);
    this.isDebug = new URLSearchParams(window.location.search).get('debug') === '1';

    // 1. Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, RENDER.MAX_PIXEL_RATIO));
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
      false,
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.container.appendChild(this.renderer.domElement);

    // 2. Scene đêm + sương mù xanh than
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(RENDER.SKY_COLOR);
    this.scene.fog = new THREE.Fog(RENDER.SKY_COLOR, RENDER.FOG_NEAR, RENDER.FOG_FAR);

    // 3. Camera sau lưng, hơi cao, nhìn xuống ~15°
    const aspect =
      (container.clientWidth || window.innerWidth) /
      (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(CAMERA.FOV, aspect, CAMERA.NEAR, CAMERA.FAR);

    // 4. Ánh sáng đêm (ambient nhẹ + ánh trăng + 1 đèn pha trước xe)
    const hemiLight = new THREE.HemisphereLight(0x3a4c7a, 0x0b1020, 0.75);
    this.scene.add(hemiLight);

    const moonLight = new THREE.DirectionalLight(0x6b84c7, 0.45);
    moonLight.position.set(12, 24, 10);
    this.scene.add(moonLight);

    this.headlight = new THREE.SpotLight(
      RENDER.HEADLIGHT_COLOR,
      RENDER.HEADLIGHT_INTENSITY,
      RENDER.HEADLIGHT_DISTANCE,
      RENDER.HEADLIGHT_ANGLE,
      RENDER.HEADLIGHT_PENUMBRA,
      1.2,
    );
    this.scene.add(this.headlight);
    this.scene.add(this.headlightTarget);
    this.headlight.target = this.headlightTarget;

    // 5. Đường 3 làn tái sử dụng tile
    this.road = new Road();
    this.scene.add(this.road.group);

    // 6. Khối hộp đại diện người chơi (Phase 1)
    this.buildPlaceholderPlayer();
    this.scene.add(this.playerGroup);

    // 7. Overlay debug khi ?debug=1
    if (this.isDebug) {
      this.debugEl = this.createDebugOverlay();
      this.container.appendChild(this.debugEl);
    }

    // 8. Vòng lặp game cố định 60Hz
    this.loop = new GameLoop({
      update: (dt) => this.update(dt),
      render: (alpha) => this.render(alpha),
    });

    window.addEventListener('resize', this.onResize);
    this.syncCameraAndHeadlight(this.playerZ);
  }

  private buildPlaceholderPlayer(): void {
    const bodyGeo = new THREE.BoxGeometry(PLAYER.WIDTH, PLAYER.HEIGHT, PLAYER.LENGTH);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: COLORS.PLAYER_BODY,
      roughness: 0.55,
      metalness: 0.15,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = PLAYER.HEIGHT / 2;
    this.playerGroup.add(body);

    // Dải vàng phản quang nhỏ ở lưng để dễ phân biệt hướng chạy
    const stripeGeo = new THREE.BoxGeometry(PLAYER.WIDTH + 0.04, 0.22, 0.18);
    const stripeMat = new THREE.MeshStandardMaterial({
      color: COLORS.PLAYER_ACCENT,
      emissive: COLORS.PLAYER_ACCENT,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const stripe = new THREE.Mesh(stripeGeo, stripeMat);
    stripe.position.set(0, PLAYER.HEIGHT * 0.68, PLAYER.LENGTH / 2 - 0.05);
    this.playerGroup.add(stripe);

    // Chóa đèn pha nhỏ phía mũi xe (-Z)
    const lampGeo = new THREE.BoxGeometry(0.32, 0.18, 0.08);
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: RENDER.HEADLIGHT_COLOR,
      emissiveIntensity: 2.0,
    });
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(0, 0.95, -PLAYER.LENGTH / 2 - 0.02);
    this.playerGroup.add(lamp);

    this.disposableGeometries.push(bodyGeo, stripeGeo, lampGeo);
    this.disposableMaterials.push(bodyMat, stripeMat, lampMat);
  }

  private createDebugOverlay(): HTMLDivElement {
    const el = document.createElement('div');
    el.className = 'debug-overlay';
    el.textContent = 'DEBUG';
    return el;
  }

  start(): void {
    this.state.transition('Playing');
    this.loop.start();
  }

  pause(): void {
    if (this.state.transition('Paused')) {
      this.loop.pause();
      this.events.emit('loop:pause', { paused: true });
    }
  }

  resume(): void {
    if (this.state.transition('Playing')) {
      this.loop.resume();
      this.events.emit('loop:pause', { paused: false });
    }
  }

  private update(dt: number): void {
    if (!this.state.is('Playing')) return;

    this.prevPlayerZ = this.playerZ;
    const stepDistance = this.speed * dt;
    this.playerZ -= stepDistance;
    this.distance += stepDistance;

    // Tái chế các tile đường đã đi qua sau lưng
    this.road.update(this.playerZ);

    if (this.isDebug) {
      this.debugTimer += dt;
      if (this.debugTimer >= 0.1) {
        this.debugTimer = 0;
        this.updateDebugOverlay();
      }
    }
  }

  private render(alpha: number): void {
    // Nội suy vị trí render giữa bước trước và bước hiện tại cho mượt ở màn hình >60Hz
    const renderZ = THREE.MathUtils.lerp(this.prevPlayerZ, this.playerZ, alpha);
    this.playerGroup.position.set(0, 0, renderZ);
    this.syncCameraAndHeadlight(renderZ);
    this.renderer.render(this.scene, this.camera);
  }

  private syncCameraAndHeadlight(z: number): void {
    this.camera.position.set(CAMERA.OFFSET_X, CAMERA.OFFSET_Y, z + CAMERA.OFFSET_Z);
    this.camera.lookAt(0, CAMERA.LOOK_AT_Y, z + CAMERA.LOOK_AHEAD_Z);

    this.headlight.position.set(0, 1.05, z - PLAYER.LENGTH / 2);
    this.headlightTarget.position.set(0, 0.1, z - 18);
  }

  private updateDebugOverlay(): void {
    if (!this.debugEl) return;
    const { geometries, textures } = this.renderer.info.memory;
    this.debugEl.textContent =
      `FPS: ${this.loop.fps}\n` +
      `Speed: ${this.speed.toFixed(1)} m/s\n` +
      `Distance: ${Math.floor(this.distance)} m\n` +
      `State: ${this.state.current}\n` +
      `Mem: ${geometries} geo / ${textures} tex`;
  }

  dispose(): void {
    this.loop.stop();
    window.removeEventListener('resize', this.onResize);
    this.road.dispose();

    for (const geo of this.disposableGeometries) {
      geo.dispose();
    }
    for (const mat of this.disposableMaterials) {
      mat.dispose();
    }
    this.disposableGeometries.length = 0;
    this.disposableMaterials.length = 0;

    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.debugEl?.remove();
    this.events.clear();
  }
}
