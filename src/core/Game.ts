import * as THREE from 'three';
import { CAMERA, PLAYER, RENDER, SPEED } from '../config';
import { EventBus } from './EventBus';
import { GameLoop } from './GameLoop';
import { Rng } from './Rng';
import { StateMachine } from './StateMachine';
import { Player } from '../entities/Player';
import { InputManager } from '../input/InputManager';
import { Road } from '../world/Road';

/**
 * Lớp điều phối chính của Chiến Dịch 141.
 * Phase 2: tích hợp InputManager (vuốt/phím + buffer 0,15s), Player 4 trạng thái,
 * hitbox debug AABB và camera bám làn mềm + nghiêng nhẹ khi đổi làn.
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
  private readonly player: Player;
  private readonly input: InputManager;

  // Đèn pha gắn theo xe
  private readonly headlight: THREE.SpotLight;
  private readonly headlightTarget = new THREE.Object3D();

  // Trạng thái camera bám làn mềm & nghiêng nhẹ
  private cameraX = 0;
  private cameraRoll = 0;

  // Trạng thái chạy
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

    // 6. Người chơi + khung hitbox debug
    this.player = new Player(this.isDebug);
    this.scene.add(this.player.group);
    if (this.player.debugHelper) {
      this.scene.add(this.player.debugHelper);
    }

    // 7. Hệ thống nhận điều khiển (vuốt mobile + bàn phím + chuột)
    this.input = new InputManager(this.renderer.domElement);

    // 8. Overlay debug khi ?debug=1
    if (this.isDebug) {
      this.debugEl = this.createDebugOverlay();
      this.container.appendChild(this.debugEl);
    }

    // 9. Vòng lặp game cố định 60Hz
    this.loop = new GameLoop({
      update: (dt) => this.update(dt),
      render: (alpha) => this.render(alpha),
    });

    window.addEventListener('resize', this.onResize);
    this.syncCameraAndHeadlight(this.player.renderX, this.player.renderY, this.player.renderZ);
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
      this.input.setEnabled(false);
      this.events.emit('loop:pause', { paused: true });
    }
  }

  resume(): void {
    if (this.state.transition('Playing')) {
      this.loop.resume();
      this.input.setEnabled(true);
      this.events.emit('loop:pause', { paused: false });
    }
  }

  private update(dt: number): void {
    if (!this.state.is('Playing')) return;

    // 1. Cập nhật chuyển động & trạng thái người chơi trước để nếu vừa xong đổi làn sẽ nhận ngay lệnh buffer
    this.player.update(dt, this.speed);

    // 2. Tiêu thụ các lệnh đang nằm trong buffer 0,15s, sau đó giảm TTL các lệnh còn chờ
    this.input.consume((action) => this.player.handleAction(action));
    this.input.update(dt);

    // 3. Quãng đường & tái chế tile đường
    this.distance += this.speed * dt;
    this.road.update(this.player.z);

    // 4. Camera bám theo làn mềm (lerp) và nghiêng nhẹ khi đổi làn
    const targetCamX = this.player.x * CAMERA.FOLLOW_X_FACTOR;
    const followAlpha = 1 - Math.exp(-CAMERA.FOLLOW_LERP * dt);
    this.cameraX = THREE.MathUtils.lerp(this.cameraX, targetCamX, followAlpha);

    const targetRoll = -this.player.leanDirection * CAMERA.ROLL_MAX;
    const rollAlpha = 1 - Math.exp(-CAMERA.ROLL_LERP * dt);
    this.cameraRoll = THREE.MathUtils.lerp(this.cameraRoll, targetRoll, rollAlpha);

    if (this.isDebug) {
      this.debugTimer += dt;
      if (this.debugTimer >= 0.1) {
        this.debugTimer = 0;
        this.updateDebugOverlay();
      }
    }
  }

  private render(alpha: number): void {
    this.player.syncVisual(alpha);
    this.syncCameraAndHeadlight(this.player.renderX, this.player.renderY, this.player.renderZ);
    this.renderer.render(this.scene, this.camera);
  }

  private syncCameraAndHeadlight(px: number, py: number, pz: number): void {
    this.camera.position.set(
      CAMERA.OFFSET_X + this.cameraX,
      CAMERA.OFFSET_Y,
      pz + CAMERA.OFFSET_Z,
    );
    this.camera.lookAt(this.cameraX * 0.7, CAMERA.LOOK_AT_Y, pz + CAMERA.LOOK_AHEAD_Z);
    // Áp dụng độ nghiêng roll nhẹ quanh trục nhìn sau khi lookAt
    if (Math.abs(this.cameraRoll) > 0.0001) {
      this.camera.rotateZ(this.cameraRoll);
    }

    this.headlight.position.set(px, py + 1.05, pz - PLAYER.LENGTH / 2);
    this.headlightTarget.position.set(px, 0.1, pz - 18);
  }

  private updateDebugOverlay(): void {
    if (!this.debugEl) return;
    const { geometries, textures } = this.renderer.info.memory;
    const laneNames = ['Trái (0)', 'Giữa (1)', 'Phải (2)'];
    this.debugEl.textContent =
      `FPS: ${this.loop.fps}\n` +
      `Speed: ${this.speed.toFixed(1)} m/s | Dist: ${Math.floor(this.distance)} m\n` +
      `Lane: ${laneNames[this.player.lane]} | State: ${this.player.state}\n` +
      `Pos: x=${this.player.x.toFixed(2)} y=${this.player.y.toFixed(2)} | BoxH: ${this.player.hitboxHeight.toFixed(2)}m\n` +
      `Input: ${this.input.lastAction ?? '-'} | Mem: ${geometries} geo / ${textures} tex`;
  }

  dispose(): void {
    this.loop.stop();
    window.removeEventListener('resize', this.onResize);
    this.input.dispose();
    this.player.dispose();
    this.road.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.debugEl?.remove();
    this.events.clear();
  }
}
