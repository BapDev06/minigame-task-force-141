import * as THREE from 'three';
import { CAMERA, COLLISION, PLAYER, RENDER, SPEED } from '../config';
import { EventBus } from './EventBus';
import { GameLoop } from './GameLoop';
import { Rng } from './Rng';
import { StateMachine } from './StateMachine';
import { Player } from '../entities/Player';
import { InputManager } from '../input/InputManager';
import { CollisionSystem } from '../systems/CollisionSystem';
import { Road } from '../world/Road';
import { SegmentManager } from '../world/SegmentManager';

/**
 * Lớp điều phối chính của Chiến Dịch 141.
 * Phase 3: tích hợp SegmentManager (JSON + pooling), CollisionSystem (AABB + near-miss),
 * rung camera khi va chạm và màn hình GameOver tối giản có nút Chơi lại.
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
  private readonly segments: SegmentManager;
  private readonly collision: CollisionSystem;

  // Đèn pha gắn theo xe
  private readonly headlight: THREE.SpotLight;
  private readonly headlightTarget = new THREE.Object3D();

  // Trạng thái camera bám làn mềm, nghiêng nhẹ & rung khi va chạm
  private cameraX = 0;
  private cameraRoll = 0;
  private shakeTimer = 0;

  // Trạng thái lượt chơi
  private speed: number = SPEED.BASE_SPEED;
  private distance = 0;
  private nearMissCount = 0;

  // UI tạm thời của Phase 3 (GameOver + toast Near-miss)
  private readonly gameOverEl: HTMLDivElement;
  private readonly gameOverStatsEl: HTMLParagraphElement;
  private readonly nearMissToastEl: HTMLDivElement;
  private nearMissToastTimer = 0;

  // Debug (?debug=1)
  private readonly isDebug: boolean;
  private godMode = false;
  private debugEl: HTMLDivElement | null = null;
  private debugTimer = 0;

  private readonly unsubscribers: Array<() => void> = [];

  private readonly onResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, RENDER.MAX_PIXEL_RATIO));
    this.renderer.setSize(width, height, false);
  };

  private readonly onGlobalKeyDown = (e: KeyboardEvent): void => {
    if (this.isDebug && e.code === 'KeyG' && !e.repeat) {
      this.godMode = !this.godMode;
      this.updateDebugOverlay();
      return;
    }

    if (
      this.state.is('GameOver') &&
      !e.repeat &&
      (e.code === 'KeyR' || e.code === 'Enter' || e.code === 'Space')
    ) {
      e.preventDefault();
      this.restart();
    }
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

    // 5. Đường 3 làn & hệ thống segment JSON
    this.road = new Road();
    this.scene.add(this.road.group);
    this.segments = new SegmentManager(this.scene, this.rng, this.isDebug);

    // 6. Người chơi + khung hitbox debug
    this.player = new Player(this.isDebug);
    this.scene.add(this.player.group);
    if (this.player.debugHelper) {
      this.scene.add(this.player.debugHelper);
    }

    // 7. Điều khiển & va chạm
    this.input = new InputManager(this.renderer.domElement);
    this.collision = new CollisionSystem(this.events);

    // 8. UI tạm của Phase 3 (màn THUA + toast Near-miss)
    const { overlay, stats } = this.createGameOverOverlay();
    this.gameOverEl = overlay;
    this.gameOverStatsEl = stats;
    this.container.appendChild(this.gameOverEl);

    this.nearMissToastEl = document.createElement('div');
    this.nearMissToastEl.className = 'nearmiss-toast';
    this.nearMissToastEl.textContent = 'NEAR MISS! +25';
    this.container.appendChild(this.nearMissToastEl);

    // 9. Overlay debug khi ?debug=1
    if (this.isDebug) {
      this.debugEl = this.createDebugOverlay();
      this.container.appendChild(this.debugEl);
    }

    // 10. Lắng nghe sự kiện va chạm & Near-miss
    this.unsubscribers.push(
      this.events.on('player:crash', () => this.handleCrash()),
      this.events.on('score:nearMiss', () => this.handleNearMiss()),
    );

    // 11. Vòng lặp game cố định 60Hz
    this.loop = new GameLoop({
      update: (dt) => this.update(dt),
      render: (alpha) => this.render(alpha),
    });

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onGlobalKeyDown);
    this.syncCameraAndHeadlight(this.player.renderX, this.player.renderY, this.player.renderZ);
  }

  private createGameOverOverlay(): {
    overlay: HTMLDivElement;
    stats: HTMLParagraphElement;
  } {
    const overlay = document.createElement('div');
    overlay.className = 'gameover-overlay hidden';

    const card = document.createElement('div');
    card.className = 'gameover-card';

    const title = document.createElement('h1');
    title.className = 'gameover-title';
    title.textContent = 'THUA';

    const stats = document.createElement('p');
    stats.className = 'gameover-stats';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gameover-btn';
    btn.textContent = 'Chơi lại';
    btn.addEventListener('click', () => this.restart());

    card.append(title, stats, btn);
    overlay.appendChild(card);
    return { overlay, stats };
  }

  private createDebugOverlay(): HTMLDivElement {
    const el = document.createElement('div');
    el.className = 'debug-overlay';
    el.textContent = 'DEBUG';
    return el;
  }

  private handleCrash(): void {
    if (!this.state.is('Playing')) return;
    this.state.transition('GameOver');
    this.speed = 0;
    this.shakeTimer = COLLISION.CAMERA_SHAKE_DURATION;
    this.input.setEnabled(false);

    this.gameOverStatsEl.textContent =
      `Quãng đường: ${Math.floor(this.distance)} m · Near-miss: ${this.nearMissCount}`;
    this.gameOverEl.classList.remove('hidden');
    this.updateDebugOverlay();
  }

  private handleNearMiss(): void {
    this.nearMissCount += 1;
    this.nearMissToastTimer = 0.65;
    this.nearMissToastEl.classList.add('visible');
  }

  start(): void {
    this.state.transition('Playing');
    this.loop.start();
  }

  restart(): void {
    this.gameOverEl.classList.add('hidden');
    this.nearMissToastEl.classList.remove('visible');
    this.nearMissToastTimer = 0;
    this.shakeTimer = 0;
    this.distance = 0;
    this.nearMissCount = 0;
    this.speed = SPEED.BASE_SPEED;
    this.cameraX = 0;
    this.cameraRoll = 0;

    this.player.reset();
    this.road.reset();
    this.segments.reset();
    this.input.clearBuffer();
    this.input.setEnabled(true);

    this.state.transition('Playing');
    this.syncCameraAndHeadlight(this.player.renderX, this.player.renderY, this.player.renderZ);
    this.updateDebugOverlay();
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
    // Rung camera khi vừa va chạm (vẫn chạy trong state GameOver)
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    if (this.nearMissToastTimer > 0) {
      this.nearMissToastTimer = Math.max(0, this.nearMissToastTimer - dt);
      if (this.nearMissToastTimer === 0) {
        this.nearMissToastEl.classList.remove('visible');
      }
    }

    if (!this.state.is('Playing')) return;

    // 1. Cập nhật chuyển động & trạng thái người chơi trước
    this.player.update(dt, this.speed);

    // 2. Tiêu thụ lệnh từ buffer 0,15s, rồi giảm TTL các lệnh còn lại
    this.input.consume((action) => this.player.handleAction(action));
    this.input.update(dt);

    // 3. Quãng đường, đường vô tận & segment vật cản
    this.distance += this.speed * dt;
    this.road.update(this.player.z);
    this.segments.update(this.player.z);

    // 4. Kiểm tra va chạm AABB & Near-miss
    this.collision.update(this.player, this.segments.activeObstacles, this.speed, {
      invincible: this.godMode,
    });

    // 5. Camera bám làn mềm (lerp) và nghiêng nhẹ khi đổi làn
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
    // Khi đã dừng ở GameOver thì giữ nguyên vị trí cuối (alpha = 1)
    const renderAlpha = this.state.is('Playing') ? alpha : 1;
    this.player.syncVisual(renderAlpha);
    this.syncCameraAndHeadlight(this.player.renderX, this.player.renderY, this.player.renderZ);
    this.renderer.render(this.scene, this.camera);
  }

  private syncCameraAndHeadlight(px: number, py: number, pz: number): void {
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      const ratio = this.shakeTimer / COLLISION.CAMERA_SHAKE_DURATION;
      const strength = COLLISION.CAMERA_SHAKE_INTENSITY * ratio;
      shakeX = (Math.random() * 2 - 1) * strength;
      shakeY = (Math.random() * 2 - 1) * strength;
    }

    this.camera.position.set(
      CAMERA.OFFSET_X + this.cameraX + shakeX,
      CAMERA.OFFSET_Y + shakeY,
      pz + CAMERA.OFFSET_Z,
    );
    this.camera.lookAt(
      this.cameraX * 0.7 + shakeX * 0.5,
      CAMERA.LOOK_AT_Y + shakeY * 0.5,
      pz + CAMERA.LOOK_AHEAD_Z,
    );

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
      `FPS: ${this.loop.fps} | State: ${this.state.current}${this.godMode ? ' [GOD]' : ''}\n` +
      `Speed: ${this.speed.toFixed(1)} m/s | Dist: ${Math.floor(this.distance)} m | NM: ${this.nearMissCount}\n` +
      `Lane: ${laneNames[this.player.lane]} | Player: ${this.player.state} | BoxH: ${this.player.hitboxHeight.toFixed(2)}m\n` +
      `Biome: ${this.segments.activeBiome} | ActiveObs: ${this.segments.activeObstacles.length}\n` +
      `Mem: ${geometries} geo / ${textures} tex | [G] GodMode`;
  }

  dispose(): void {
    this.loop.stop();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onGlobalKeyDown);
    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers.length = 0;

    this.input.dispose();
    this.player.dispose();
    this.segments.dispose();
    this.road.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.gameOverEl.remove();
    this.nearMissToastEl.remove();
    this.debugEl?.remove();
    this.events.clear();
  }
}
