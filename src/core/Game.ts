import * as THREE from 'three';
import { CAMERA, COLLISION, PHASE_1, PLAYER, RENDER, type BuffType } from '../config';
import { EventBus } from './EventBus';
import { GameLoop } from './GameLoop';
import { Rng } from './Rng';
import { StateMachine } from './StateMachine';
import { Player } from '../entities/Player';
import { Thief } from '../entities/Thief';
import { InputManager } from '../input/InputManager';
import { BuffSystem } from '../systems/BuffSystem';
import { CollisionSystem } from '../systems/CollisionSystem';
import { PhaseSystem } from '../systems/PhaseSystem';
import { formatVnd, ScoreSystem } from '../systems/ScoreSystem';
import { Dialogue } from '../ui/Dialogue';
import { Hud } from '../ui/Hud';
import { Road } from '../world/Road';
import { SegmentManager } from '../world/SegmentManager';

/**
 * Lớp điều phối chính của Chiến Dịch 141.
 * Phase 5: tích hợp BuffSystem (CSGT Dọn đường, Khiên CSCĐ Hộ tống, Máy hút bụi),
 * bộ đếm pity sinh buff vào `buffSlots`, và sự kiện thoại EV-CSGT lần đầu (localStorage).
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
  private readonly thief: Thief;
  private readonly input: InputManager;
  private readonly phase: PhaseSystem;
  private readonly score: ScoreSystem;
  private readonly buffs: BuffSystem;
  private readonly segments: SegmentManager;
  private readonly collision: CollisionSystem;
  private readonly hud: Hud;
  private readonly dialogue: Dialogue;

  // Đèn pha gắn theo xe
  private readonly headlight: THREE.SpotLight;
  private readonly headlightTarget = new THREE.Object3D();

  // Camera bám làn mềm, nghiêng nhẹ & rung khi va chạm
  private cameraX = 0;
  private cameraRoll = 0;
  private shakeTimer = 0;

  private speed: number = PHASE_1.START_SPEED;
  private blinkClock = 0;

  // UI tạm thời GameOver + toast Near-miss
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
    if (this.isDebug && !e.repeat) {
      if (e.code === 'KeyG') {
        this.godMode = !this.godMode;
        this.updateDebugOverlay();
        return;
      }
      if (this.state.is('Playing')) {
        if (e.code === 'KeyT') {
          this.phase.debugSkipTime(15);
          this.updateDebugOverlay();
          return;
        }
        if (e.code === 'KeyC') {
          this.handleBuffCollect('csgt');
          return;
        }
        if (e.code === 'KeyX') {
          this.handleBuffCollect('cscd');
          return;
        }
        if (e.code === 'KeyV') {
          this.handleBuffCollect('vacuum');
          return;
        }
      }
    }

    if (
      (this.state.is('GameOver') || this.state.is('Win')) &&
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

    // 4. Ánh sáng đêm + 1 đèn pha trước xe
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

    // 5. Đường 3 làn, Người chơi & Tên cướp
    this.road = new Road();
    this.scene.add(this.road.group);

    this.player = new Player(this.isDebug);
    this.scene.add(this.player.group);
    if (this.player.debugHelper) {
      this.scene.add(this.player.debugHelper);
    }

    this.thief = new Thief();
    this.scene.add(this.thief.group);

    // 6. Hệ thống Phase 1, Score, Buffs, Segment, Input & Collision
    this.phase = new PhaseSystem(this.events);
    this.score = new ScoreSystem();
    this.buffs = new BuffSystem(this.scene, this.events);
    this.segments = new SegmentManager(
      this.scene,
      this.rng,
      this.isDebug,
      this.phase.createSegmentPicker(() => this.player.z),
      {
        pickBuffForSlot: (slotEtaSec) => this.buffs.pickBuffForSlot(slotEtaSec),
        getTiming: () => ({
          elapsed: this.phase.elapsed,
          playerZ: this.player.z,
          speed: this.phase.currentSpeed,
        }),
      },
    );
    this.input = new InputManager(this.renderer.domElement);
    this.collision = new CollisionSystem(this.events);

    // 7. HUD tạm + Dialogue EV-CSGT + GameOver + Toast Near-miss
    this.hud = new Hud(this.container, () => this.restart());
    this.dialogue = new Dialogue(this.container);

    const { overlay, stats } = this.createGameOverOverlay();
    this.gameOverEl = overlay;
    this.gameOverStatsEl = stats;
    this.container.appendChild(this.gameOverEl);

    this.nearMissToastEl = document.createElement('div');
    this.nearMissToastEl.className = 'nearmiss-toast';
    this.nearMissToastEl.textContent = 'NEAR MISS! +25';
    this.container.appendChild(this.nearMissToastEl);

    // 8. Overlay debug khi ?debug=1
    if (this.isDebug) {
      this.debugEl = this.createDebugOverlay();
      this.container.appendChild(this.debugEl);
    }

    // 9. Lắng nghe sự kiện gameplay
    this.unsubscribers.push(
      this.events.on('player:crash', () => this.handleCrash()),
      this.events.on('score:nearMiss', () => this.handleNearMiss()),
      this.events.on('money:collect', ({ amount }) => this.score.addMoney(amount)),
      this.events.on('buff:collect', ({ type }) => this.handleBuffCollect(type)),
      this.events.on('buff:shieldBreak', () => {
        this.shakeTimer = COLLISION.CAMERA_SHAKE_DURATION * 0.6;
        this.hud.showBuffToast('KHIÊN CSCĐ ĐỠ ĐÒN!', 1.3);
      }),
      this.events.on('buff:duplicateShield', ({ bonus }) => {
        this.score.addMoney(bonus);
        this.hud.showBuffToast(`+${formatVnd(bonus)} (Đã có khiên!)`, 1.3);
      }),
      this.events.on('thief:restStart', () => {
        this.thief.setResting(true);
        this.hud.showThiefBubble('Cướp: "Hộc... hộc... mệt quá!"', PHASE_1.REST_MAX_DURATION);
      }),
      this.events.on('thief:restEnd', ({ burstLane }) => {
        this.thief.setResting(false);
        this.hud.showThiefBubble('Cướp: "Á! 141 tới sát rồi!"', 1.8);
        this.segments.spawnMoneyBurst(burstLane, this.thief.worldZ);
      }),
      this.events.on('phase:end', ({ finalGap }) => this.handlePhaseEnd(finalGap)),
    );

    // 10. Vòng lặp game cố định 60Hz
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

  private handleBuffCollect(type: BuffType): void {
    if (type === 'csgt') {
      // Lần đầu nhặt CSGT trên máy → chạy sự kiện thoại 10s EV-CSGT (dừng game + đồng hồ)
      if (!this.dialogue.hasSeenCsgtIntro()) {
        this.state.transition('Cutscene');
        this.phase.pauseClock();
        this.input.setEnabled(false);
        this.dialogue.playCsgtIntro(() => {
          this.phase.resumeClock();
          this.input.setEnabled(true);
          this.state.transition('Playing');
          this.buffs.activateBuff('csgt');
        });
        return;
      }

      // Các lần nhặt CSGT sau: toast 1s, không dừng game
      this.hud.showBuffToast('CSGT: "Dọn đường cho anh!"', 1.0);
      this.buffs.activateBuff('csgt');
      return;
    }

    if (type === 'cscd') {
      const hadShield = this.buffs.hasShield;
      this.buffs.activateBuff('cscd');
      if (!hadShield) {
        this.hud.showBuffToast('CSCĐ HỘ TỐNG · KHIÊN SẴN SÀNG!', 1.2);
      }
      return;
    }

    this.buffs.activateBuff('vacuum');
    this.hud.showBuffToast('MÁY HÚT BỤI · 30s!', 1.2);
  }

  private handleCrash(): void {
    if (!this.state.is('Playing')) return;
    this.state.transition('GameOver');
    this.speed = 0;
    this.shakeTimer = COLLISION.CAMERA_SHAKE_DURATION;
    this.input.setEnabled(false);

    this.gameOverStatsEl.textContent =
      `Quãng đường: ${Math.floor(this.score.distance)} m · Điểm: ${this.score.totalScore.toLocaleString('vi-VN')}\n` +
      `Tiền nhặt: ${formatVnd(this.score.money)} · Near-miss: ${this.score.nearMissCount}`;
    this.gameOverEl.classList.remove('hidden');
    this.updateDebugOverlay();
  }

  private handlePhaseEnd(finalGap: number): void {
    if (!this.state.is('Playing')) return;
    this.state.transition('Win');
    this.speed = 0;
    this.input.setEnabled(false);

    const gapBonus = this.score.applyPhase1GapBonus(finalGap);
    this.hud.showPhaseEnd(finalGap, this.score.totalScore, this.score.money, gapBonus);
    this.updateDebugOverlay();
  }

  private handleNearMiss(): void {
    this.score.addNearMiss();
    this.nearMissToastTimer = 0.65;
    this.nearMissToastEl.classList.add('visible');
  }

  start(): void {
    this.state.transition('Playing');
    this.loop.start();
  }

  restart(): void {
    this.dialogue.cancel();
    this.gameOverEl.classList.add('hidden');
    this.nearMissToastEl.classList.remove('visible');
    this.nearMissToastTimer = 0;
    this.shakeTimer = 0;
    this.cameraX = 0;
    this.cameraRoll = 0;
    this.blinkClock = 0;

    this.phase.reset();
    this.score.reset();
    this.buffs.reset();
    this.speed = this.phase.currentSpeed;

    this.player.reset();
    this.player.setBlinking(false, 0);
    this.thief.reset();
    this.road.reset();
    this.segments.reset();
    this.hud.reset();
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
    // Sự kiện thoại EV-CSGT chạy trong state Cutscene (game & đồng hồ phase dừng hoàn toàn)
    if (this.state.is('Cutscene')) {
      this.dialogue.update(dt);
      return;
    }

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

    this.blinkClock += dt;

    // 1. Cập nhật đồng hồ Phase 1, tốc độ theo bậc & khoảng cách gap (kèm rút nhanh của CSGT)
    this.phase.update(dt, this.thief.lane, this.buffs.extraGapCloseRate);
    if (!this.state.is('Playing')) return;

    this.speed = this.phase.currentSpeed * this.buffs.speedMultiplier;

    // 2. Cập nhật người chơi + tiêu thụ lệnh buffer 0,15s
    this.player.update(dt, this.speed);
    this.input.consume((action) => this.player.handleAction(action));
    this.input.update(dt);

    // 3. Cập nhật 3 buff + hiệu ứng nhấp nháy bất tử sau vỡ khiên
    this.buffs.update(dt, this.player.x, this.player.y, this.player.z);
    this.player.setBlinking(this.buffs.isPlayerBlinking, this.blinkClock);

    // 4. Quãng đường, đường vô tận, segment (vật cản + tiền + buff) & tên cướp
    this.score.addDistance(this.speed * dt);
    this.road.update(this.player.z);
    this.segments.update(dt, {
      csgtActive: this.buffs.isCsgtActive,
      vacuumActive: this.buffs.isVacuumActive,
      playerX: this.player.x,
      playerY: this.player.y,
      playerZ: this.player.z,
    });
    this.thief.update(dt, this.player.z, this.phase.gap, this.segments.activeObstacles, this.rng);

    // 5. Va chạm vật cản, Near-miss, nhặt tiền & nhặt buff
    const crashed = this.collision.update(
      this.player,
      this.segments.activeObstacles,
      this.speed,
      {
        invincible: this.godMode || this.buffs.isInvincible,
        tryAbsorbCrash: (obsType) => this.buffs.tryAbsorbCrash(obsType),
      },
    );
    if (!crashed) {
      this.collision.checkPickups(this.player, this.segments.activePickups);
      this.collision.checkBuffPickups(this.player, this.segments.activeBuffPickups);
    }

    // 6. Cập nhật HUD
    this.hud.update(
      {
        phaseLabel: 'PHASE 1',
        remainingSec: this.phase.remaining,
        gap: this.phase.gap,
        money: this.score.money,
        score: this.score.totalScore,
        buffs: this.buffs.hudState,
      },
      dt,
    );

    // 7. Camera bám làn mềm & nghiêng nhẹ khi đổi làn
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
    const b = this.buffs.hudState;
    this.debugEl.textContent =
      `FPS: ${this.loop.fps} | State: ${this.state.current}${this.godMode ? ' [GOD]' : ''}\n` +
      `Time: ${this.phase.elapsed.toFixed(1)}s/120s | Speed: ${this.speed.toFixed(1)} m/s | Gap: ${this.phase.gap.toFixed(1)}m\n` +
      `Buff: CSGT=${b.csgtRemaining.toFixed(1)}s(+${b.csgtGraceRemaining.toFixed(1)}s) | Shield=${b.hasShield ? 'ON' : 'OFF'} | Vac=${b.vacuumRemaining.toFixed(1)}s\n` +
      `Mem: ${geometries}g/${textures}t | [G]God [T]+15s [C]CSGT [X]Shield [V]Vac`;
  }

  dispose(): void {
    this.loop.stop();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onGlobalKeyDown);
    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers.length = 0;

    this.input.dispose();
    this.player.dispose();
    this.thief.dispose();
    this.buffs.dispose();
    this.segments.dispose();
    this.road.dispose();
    this.hud.dispose();
    this.dialogue.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.gameOverEl.remove();
    this.nearMissToastEl.remove();
    this.debugEl?.remove();
    this.events.clear();
  }
}
