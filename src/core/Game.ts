import * as THREE from 'three';
import { CAMERA, COLLISION, PHASE_1, PLAYER, RENDER, type BuffType } from '../config';
import { EventBus } from './EventBus';
import { GameLoop } from './GameLoop';
import { Rng } from './Rng';
import { StateMachine } from './StateMachine';
import { Player } from '../entities/Player';
import { ProjectileManager } from '../entities/Projectile';
import { Thief } from '../entities/Thief';
import { InputManager } from '../input/InputManager';
import { CasualMode } from '../modes/CasualMode';
import { EndlessMode } from '../modes/EndlessMode';
import { Storage } from '../save/Storage';
import { BuffSystem, getBuffDuration, type GameMode } from '../systems/BuffSystem';
import { CollisionSystem } from '../systems/CollisionSystem';
import { CutsceneSystem } from '../systems/CutsceneSystem';
import { PhaseSystem, type CasualPhase } from '../systems/PhaseSystem';
import { formatVnd, ScoreSystem } from '../systems/ScoreSystem';
import { UpgradeSystem } from '../systems/UpgradeSystem';
import { Dialogue } from '../ui/Dialogue';
import { Hud } from '../ui/Hud';
import { Screens } from '../ui/Screens';
import { Road } from '../world/Road';
import { SegmentManager } from '../world/SegmentManager';

/**
 * Lớp điều phối chính của Chiến Dịch 141.
 * Phase 7: Tách CasualMode & EndlessMode dùng chung PhaseSystem,
 * tích hợp cửa hàng nâng cấp buff (chỉ áp dụng Endless) và Storage có version/migrate.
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
  private readonly casualMode: CasualMode;
  private readonly endlessMode: EndlessMode;
  private readonly score: ScoreSystem;
  private readonly buffs: BuffSystem;
  private readonly projectiles: ProjectileManager;
  private readonly segments: SegmentManager;
  private readonly collision: CollisionSystem;
  private readonly cutscenes: CutsceneSystem;
  private readonly hud: Hud;
  private readonly dialogue: Dialogue;
  private readonly screens: Screens;

  private activeMode: GameMode = 'casual';

  // Đèn pha gắn theo xe
  private readonly headlight: THREE.SpotLight;
  private readonly headlightTarget = new THREE.Object3D();

  // Camera bám làn mềm, kéo gần theo phase & rung khi va chạm
  private cameraX = 0;
  private cameraRoll = 0;
  private camOffsetY: number = CAMERA.OFFSET_Y;
  private camOffsetZ: number = CAMERA.OFFSET_Z;
  private camLookAheadZ: number = CAMERA.LOOK_AHEAD_Z;
  private shakeTimer = 0;

  private speed: number = PHASE_1.START_SPEED;
  private blinkClock = 0;

  // Toast Near-miss
  private readonly nearMissToastEl: HTMLDivElement;
  private nearMissToastTimer = 0;

  // Debug (?debug=1)
  private readonly isDebug: boolean;
  private godMode = false;
  private debugEl: HTMLDivElement | null = null;
  private debugTimer = 0;

  private readonly unsubscribers: Array<() => void> = [];

  private getTargetPixelRatio(): number {
    const dpr = window.devicePixelRatio || 1;
    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const cap = isCoarsePointer ? 1.5 : RENDER.MAX_PIXEL_RATIO;
    return Math.min(dpr, cap);
  }

  private readonly onResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    this.renderer.setSize(width, height, false);
  };

  /** Bấm liên tục trong Phase 3 Casual (tap màn hình / click chuột) */
  private readonly onPhase3PointerDown = (e: PointerEvent): void => {
    if (
      !this.state.is('Playing') ||
      this.activeMode !== 'casual' ||
      this.phase.currentPhase !== 3
    ) {
      return;
    }
    e.preventDefault();
    this.triggerPhase3Tap();
  };

  private readonly onGlobalKeyDown = (e: KeyboardEvent): void => {
    if (
      this.state.is('Playing') &&
      this.activeMode === 'casual' &&
      this.phase.currentPhase === 3 &&
      !e.repeat &&
      e.code === 'Space'
    ) {
      e.preventDefault();
      this.triggerPhase3Tap();
      return;
    }

    if (this.isDebug && !e.repeat) {
      if (e.code === 'KeyG') {
        this.godMode = !this.godMode;
        this.updateDebugOverlay();
        return;
      }
      if (e.code === 'KeyM') {
        // Cộng nhanh 5.000.000đ vào ví khi debug để test cửa hàng nâng cấp
        const wallet = Storage.addWallet(5_000_000);
        if (this.state.is('Menu')) {
          this.screens.showMenu({
            wallet,
            bestScoreCasual: Storage.getBestScoreCasual(),
            bestDistance: Storage.getBestDistance(),
          });
        }
        this.hud.showBuffToast(`[DEBUG] +5.000.000đ · Ví: ${formatVnd(wallet)}`, 1.2);
        return;
      }
      if (e.code === 'KeyN' && this.state.is('Playing') && this.activeMode === 'endless') {
        // Nhảy thẳng lên Vòng 13 (40 m/s) để test trần tốc độ Endless
        this.phase.debugSetEndlessRound(13);
        this.hud.showBuffToast('[DEBUG] ENDLESS VÒNG 13 (40 m/s)', 1.2);
        this.updateDebugOverlay();
        return;
      }
      if (e.code === 'Digit1') {
        this.debugJumpToPhase(1);
        return;
      }
      if (e.code === 'Digit2') {
        this.debugJumpToPhase(2);
        return;
      }
      if (e.code === 'Digit3') {
        this.debugJumpToPhase(3);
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
      (e.code === 'KeyR' || e.code === 'Enter')
    ) {
      e.preventDefault();
      this.startRun(this.activeMode);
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
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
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

    // 3. Camera sau lưng
    const aspect =
      (container.clientWidth || window.innerWidth) /
      (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(CAMERA.FOV, aspect, CAMERA.NEAR, CAMERA.FAR);

    // 4. Ánh sáng đêm + đèn pha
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

    // 6. Các hệ thống gameplay & 2 chế độ chơi dùng chung PhaseSystem
    this.phase = new PhaseSystem(this.events);
    this.casualMode = new CasualMode(this.phase);
    this.endlessMode = new EndlessMode(this.phase);
    this.score = new ScoreSystem();
    this.buffs = new BuffSystem(this.scene, this.events);
    this.projectiles = new ProjectileManager(this.scene, this.events);
    this.segments = new SegmentManager(
      this.scene,
      this.rng,
      this.isDebug,
      this.casualMode.createSegmentPicker(() => this.player.z),
      {
        pickBuffForSlot: (slotEtaSec) => {
          if (this.activeMode === 'casual' && this.phase.currentPhase === 3) return null;
          return this.buffs.pickBuffForSlot(slotEtaSec);
        },
        getTiming: () => ({
          elapsed: this.phase.totalGameplayElapsed,
          playerZ: this.player.z,
          speed: this.phase.currentSpeed,
        }),
      },
    );
    this.input = new InputManager(this.renderer.domElement);
    this.input.setEnabled(false);
    this.collision = new CollisionSystem(this.events);

    // 7. UI: Menu/Upgrades/Result, HUD, Dialogue EV-CSGT, CutsceneSystem
    this.hud = new Hud(this.container);
    this.dialogue = new Dialogue(this.container);
    this.cutscenes = new CutsceneSystem(this.container);
    this.screens = new Screens(this.container, {
      onStartCasual: () => this.startRun('casual'),
      onStartEndless: () => this.startRun('endless'),
      onOpenUpgrades: () => this.openUpgrades(),
      onBuyUpgrade: (buff) => this.handleBuyUpgrade(buff),
      onRetry: () => this.startRun(this.activeMode),
      onBackToMenu: () => this.showMenu(),
    });

    this.nearMissToastEl = document.createElement('div');
    this.nearMissToastEl.className = 'nearmiss-toast';
    this.nearMissToastEl.textContent = 'NEAR MISS! +25';
    this.container.appendChild(this.nearMissToastEl);

    // 8. Debug overlay
    if (this.isDebug) {
      this.debugEl = this.createDebugOverlay();
      this.container.appendChild(this.debugEl);
    }

    // 9. Sự kiện gameplay
    this.unsubscribers.push(
      this.events.on('player:crash', () => this.handleCrash()),
      this.events.on('score:nearMiss', () => this.handleNearMiss()),
      this.events.on('score:dodgeProjectile', () => {
        this.score.addDodgeProjectile();
        this.hud.showBuffToast('NÉ ĐÒN! +50', 0.75);
      }),
      this.events.on('money:collect', ({ amount }) => this.score.addMoney(amount)),
      this.events.on('buff:collect', ({ type }) => this.handleBuffCollect(type)),
      this.events.on('buff:shieldBreak', () => {
        this.score.markShieldUsed();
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
      this.events.on('phase:end', ({ phase, finalGap }) => this.handlePhaseTransition(phase, finalGap)),
      this.events.on('phase3:win', ({ remainingSec }) => this.handleWin(remainingSec)),
      this.events.on('phase3:escape', () => this.handleEscape()),
      this.events.on('endless:stageChange', ({ round, stage }) => {
        if (stage === 'closeup') {
          this.projectiles.reset();
          this.hud.showBuffToast(`VÒNG ${round} · ÁP SÁT!`, 1.4);
        } else {
          this.projectiles.clearAll();
          this.buffs.resetCsgtQuotaForNewRound();
          this.hud.showBuffToast(
            `VÒNG ${round} · ${this.phase.currentSpeed.toFixed(0)} m/s!`,
            1.4,
          );
        }
      }),
    );

    // 10. Vòng lặp game 60Hz
    this.loop = new GameLoop({
      update: (dt) => this.update(dt),
      render: (alpha) => this.render(alpha),
    });

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onGlobalKeyDown);
    this.renderer.domElement.addEventListener('pointerdown', this.onPhase3PointerDown);
    this.syncCameraAndHeadlight(this.player.renderX, this.player.renderY, this.player.renderZ);
  }

  private createDebugOverlay(): HTMLDivElement {
    const el = document.createElement('div');
    el.className = 'debug-overlay';
    el.textContent = 'DEBUG';
    return el;
  }

  start(): void {
    this.showMenu();
    this.loop.start();
  }

  private showMenu(): void {
    this.dialogue.cancel();
    this.cutscenes.cancelAll();
    this.input.setEnabled(false);
    this.hud.setVisible(false);
    this.screens.showMenu({
      wallet: Storage.getWallet(),
      bestScoreCasual: Storage.getBestScoreCasual(),
      bestDistance: Storage.getBestDistance(),
    });
    this.state.transition('Menu');
    this.updateDebugOverlay();
  }

  private openUpgrades(): void {
    this.hud.setVisible(false);
    this.screens.showUpgrades(Storage.getWallet());
    this.state.transition('Menu');
  }

  private handleBuyUpgrade(buff: BuffType): void {
    if (UpgradeSystem.purchase(buff)) {
      this.screens.renderUpgradeCards(Storage.getWallet());
    }
  }

  /** Bắt đầu một lượt chơi Casual hoặc Endless */
  private startRun(mode: GameMode): void {
    this.activeMode = mode;
    this.buffs.setMode(mode);
    this.resetWorldState(mode);
    this.screens.hideAll();

    if (mode === 'endless') {
      // Endless vào chạy ngay không cần CS0
      Storage.incrementPlayCount();
      this.hud.setVisible(true);
      this.phase.resumeClock();
      this.input.setEnabled(true);
      this.state.transition('Playing');
      this.hud.showBuffToast('ENDLESS · VÒNG 1!', 1.2);
      this.updateDebugOverlay();
      return;
    }

    // Casual: chạy CS0 rồi vào Phase 1
    this.hud.setVisible(false);
    this.state.transition('Cutscene');
    this.phase.pauseClock();
    this.input.setEnabled(false);

    this.cutscenes.play('CS0', () => {
      Storage.incrementPlayCount();
      this.hud.setVisible(true);
      this.phase.resumeClock();
      this.input.setEnabled(true);
      this.state.transition('Playing');
      this.updateDebugOverlay();
    });
  }

  private resetWorldState(mode: GameMode): void {
    this.dialogue.cancel();
    this.cutscenes.cancelAll();
    this.nearMissToastEl.classList.remove('visible');
    this.nearMissToastTimer = 0;
    this.shakeTimer = 0;
    this.cameraX = 0;
    this.cameraRoll = 0;
    this.camOffsetY = CAMERA.OFFSET_Y;
    this.camOffsetZ = CAMERA.OFFSET_Z;
    this.camLookAheadZ = CAMERA.LOOK_AHEAD_Z;
    this.blinkClock = 0;

    if (mode === 'casual') {
      this.casualMode.reset();
      this.segments.setPicker(this.casualMode.createSegmentPicker(() => this.player.z));
    } else {
      this.endlessMode.reset();
      this.segments.setPicker(this.endlessMode.createSegmentPicker());
    }

    this.score.reset();
    this.buffs.reset();
    this.projectiles.reset();
    this.speed = this.phase.currentSpeed;

    this.player.reset();
    this.player.setBlinking(false, 0);
    this.thief.reset();
    this.road.reset();
    this.segments.reset();
    this.hud.reset();
    this.input.clearBuffer();
  }

  /** Nhảy thẳng vào Phase 1 / 2 / 3 bằng phím 1/2/3 khi ?debug=1 (chế độ Casual) */
  private debugJumpToPhase(targetPhase: CasualPhase): void {
    this.activeMode = 'casual';
    this.buffs.setMode('casual');
    this.phase.setMode('casual');
    this.segments.setPicker(this.casualMode.createSegmentPicker(() => this.player.z));

    this.screens.hideAll();
    this.dialogue.cancel();
    this.cutscenes.cancelAll();
    this.projectiles.reset();
    this.buffs.reset();
    this.phase.startPhase(targetPhase);
    this.phase.resumeClock();
    this.hud.setVisible(true);

    if (targetPhase === 3) {
      this.player.centerForPhase3();
      this.input.setEnabled(false);
    } else {
      this.input.setEnabled(true);
    }

    this.segments.clearAndRefillAhead(this.player.z);
    this.state.transition('Playing');
    this.hud.showBuffToast(`[DEBUG] PHASE ${targetPhase}`, 1.0);
    this.updateDebugOverlay();
  }

  private triggerPhase3Tap(): void {
    this.phase.registerPhase3Tap();
    this.hud.pulseMashBar();
    this.shakeTimer = 0.08;
  }

  private handlePhaseTransition(endedPhase: 1 | 2, finalGap: number): void {
    if (!this.state.is('Playing') || this.activeMode !== 'casual') return;
    this.state.transition('Cutscene');
    this.phase.pauseClock();
    this.input.setEnabled(false);
    this.projectiles.clearAll();

    if (endedPhase === 1) {
      const gapBonus = this.score.applyPhase1GapBonus(finalGap);
      this.hud.showBuffToast(`THƯỞNG KHOẢNG CÁCH +${gapBonus.toLocaleString('vi-VN')}`, 1.8);
      this.cutscenes.play('CS2', () => {
        this.phase.startPhase(2);
        this.segments.clearAndRefillAhead(this.player.z);
        this.phase.resumeClock();
        this.input.setEnabled(true);
        this.state.transition('Playing');
      });
      return;
    }

    this.cutscenes.play('CS3', () => {
      this.buffs.reset();
      this.player.setBlinking(false, 0);
      this.player.centerForPhase3();
      this.phase.startPhase(3);
      this.segments.clearAndRefillAhead(this.player.z);
      this.phase.resumeClock();
      this.input.setEnabled(false);
      this.state.transition('Playing');
    });
  }

  private getCurrentBuffUpgradeLevel(type: BuffType): number {
    return this.activeMode === 'endless'
      ? this.endlessMode.getBuffUpgradeLevel(type)
      : this.casualMode.getBuffUpgradeLevel(type);
  }

  private handleBuffCollect(type: BuffType): void {
    const upgradeLevel = this.getCurrentBuffUpgradeLevel(type);
    const duration = getBuffDuration(type, this.activeMode, upgradeLevel);

    if (type === 'csgt') {
      if (!this.dialogue.hasSeenCsgtIntro()) {
        this.state.transition('Cutscene');
        this.phase.pauseClock();
        this.input.setEnabled(false);
        this.dialogue.playCsgtIntro(() => {
          this.phase.resumeClock();
          this.input.setEnabled(!(this.activeMode === 'casual' && this.phase.currentPhase === 3));
          this.state.transition('Playing');
          this.buffs.activateBuff('csgt', upgradeLevel);
          this.projectiles.clearAll();
        });
        return;
      }

      this.hud.showBuffToast(`CSGT: "Dọn đường cho anh!" (${duration}s)`, 1.0);
      this.buffs.activateBuff('csgt', upgradeLevel);
      this.projectiles.clearAll();
      return;
    }

    if (type === 'cscd') {
      const hadShield = this.buffs.hasShield;
      this.buffs.activateBuff('cscd', upgradeLevel);
      if (!hadShield) {
        const suffix = Number.isFinite(duration) ? ` (${duration}s)` : '';
        this.hud.showBuffToast(`CSCĐ HỘ TỐNG · KHIÊN SẴN SÀNG${suffix}!`, 1.2);
      }
      return;
    }

    this.buffs.activateBuff('vacuum', upgradeLevel);
    this.hud.showBuffToast(`MÁY HÚT BỤI · ${duration}s!`, 1.2);
  }

  private handleCrash(): void {
    if (!this.state.is('Playing')) return;
    this.state.transition('Cutscene');
    this.phase.pauseClock();
    this.speed = 0;
    this.shakeTimer = COLLISION.CAMERA_SHAKE_DURATION;
    this.input.setEnabled(false);
    this.hud.setVisible(false);

    this.cutscenes.play('CS5a', () => {
      this.finishRun('crash', 0);
    });
  }

  private handleWin(remainingSec: number): void {
    if (!this.state.is('Playing')) return;
    this.state.transition('Cutscene');
    this.phase.pauseClock();
    this.speed = 0;
    this.input.setEnabled(false);
    this.hud.setVisible(false);

    this.cutscenes.play('CS4', () => {
      this.finishRun('win', remainingSec);
    });
  }

  private handleEscape(): void {
    if (!this.state.is('Playing')) return;
    this.state.transition('Cutscene');
    this.phase.pauseClock();
    this.speed = 0;
    this.input.setEnabled(false);
    this.hud.setVisible(false);

    this.cutscenes.play('CS5b', () => {
      this.finishRun('escape', 0);
    });
  }

  private finishRun(reason: 'win' | 'crash' | 'escape', phase3RemainingSec: number): void {
    const summary = this.score.finalizeRun(reason, phase3RemainingSec);
    const newWallet = Storage.addWallet(summary.moneyEarned);

    const record =
      this.activeMode === 'endless'
        ? Storage.updateBestDistance(summary.distance)
        : Storage.updateBestScoreCasual(summary.finalScore);

    this.state.transition(reason === 'win' ? 'Win' : 'GameOver');
    this.screens.showResult(summary, {
      mode: this.activeMode,
      walletBalance: newWallet,
      round: this.phase.round,
      bestValue: record.best,
      isNewRecord: record.isNewRecord,
    });
    this.updateDebugOverlay();
  }

  private handleNearMiss(): void {
    this.score.addNearMiss();
    this.nearMissToastTimer = 0.65;
    this.nearMissToastEl.classList.add('visible');
  }

  private update(dt: number): void {
    if (this.state.is('Cutscene')) {
      if (this.dialogue.isActive) {
        this.dialogue.update(dt);
      } else if (this.cutscenes.isPlaying) {
        this.cutscenes.update(dt, this.camera, this.player.x, this.player.z);
      }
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

    // 1. Cập nhật đồng hồ Phase / vòng Endless & khoảng cách gap
    this.phase.update(dt, this.thief.lane, this.buffs.extraGapCloseRate);
    if (!this.state.is('Playing')) return;

    this.speed = this.phase.currentSpeed * this.buffs.speedMultiplier;
    const isPhase3 = this.activeMode === 'casual' && this.phase.currentPhase === 3;

    // 2. Cập nhật người chơi
    this.player.update(dt, this.speed);
    if (!isPhase3) {
      this.input.consume((action) => this.player.handleAction(action));
      this.input.update(dt);
    }

    // 3. Cập nhật 3 buff & nhấp nháy bất tử sau vỡ khiên
    this.buffs.update(dt, this.player.x, this.player.y, this.player.z);
    this.player.setBlinking(this.buffs.isPlayerBlinking, this.blinkClock);

    // 4. Quãng đường, đường vô tận, segment & tên cướp
    this.score.addDistance(this.speed * dt);
    this.road.update(this.player.z);
    this.segments.update(dt, {
      csgtActive: this.buffs.isCsgtActive,
      vacuumActive: this.buffs.isVacuumActive,
      playerX: this.player.x,
      playerY: this.player.y,
      playerZ: this.player.z,
    });
    this.thief.update(
      dt,
      this.player.z,
      this.phase.gap,
      this.segments.activeObstacles,
      this.rng,
      this.phase.currentPhase,
      this.phase.mashRatio,
    );

    // 5. Va chạm vật cản, đồ cướp ném (Phase 2), Near-miss, nhặt tiền & buff
    const isInvincible = this.godMode || this.buffs.isInvincible;
    let crashed = false;

    if (!isPhase3) {
      crashed = this.collision.update(
        this.player,
        this.segments.activeObstacles,
        this.speed,
        {
          invincible: isInvincible,
          tryAbsorbCrash: (source) => this.buffs.tryAbsorbCrash(source),
        },
      );
    }

    if (!crashed && this.phase.currentPhase === 2) {
      if (this.buffs.isCsgtActive) {
        this.projectiles.clearAll();
      }
      crashed = this.projectiles.update(
        dt,
        this.phase.projectileThrowInterval,
        this.phase.remaining,
        !this.buffs.isCsgtActive,
        this.player,
        this.rng,
        {
          invincible: isInvincible,
          tryAbsorbCrash: (source) => this.buffs.tryAbsorbCrash(source),
        },
      );
    }

    if (!crashed && !isPhase3) {
      this.collision.checkPickups(this.player, this.segments.activePickups);
      this.collision.checkBuffPickups(this.player, this.segments.activeBuffPickups);
    }

    // 6. Cập nhật HUD
    this.hud.update(
      {
        mode: this.activeMode,
        phase: this.phase.currentPhase,
        phaseLabel: this.phase.phaseLabel,
        round: this.phase.round,
        distance: this.score.distance,
        remainingSec: this.phase.remaining,
        gap: this.phase.gap,
        money: this.score.money,
        score: this.score.totalScore,
        buffs: this.buffs.hudState,
        mashCount: this.phase.mashCount,
        mashRatio: this.phase.mashRatio,
      },
      dt,
    );

    // 7. Camera bám làn mềm + kéo gần theo Phase 2 / 3
    const targetCamX = this.player.x * CAMERA.FOLLOW_X_FACTOR;
    const followAlpha = 1 - Math.exp(-CAMERA.FOLLOW_LERP * dt);
    this.cameraX = THREE.MathUtils.lerp(this.cameraX, targetCamX, followAlpha);

    const targetRoll = -this.player.leanDirection * CAMERA.ROLL_MAX;
    const rollAlpha = 1 - Math.exp(-CAMERA.ROLL_LERP * dt);
    this.cameraRoll = THREE.MathUtils.lerp(this.cameraRoll, targetRoll, rollAlpha);

    const targetOffY = isPhase3
      ? CAMERA.PHASE3_OFFSET_Y
      : this.phase.currentPhase === 2
        ? CAMERA.PHASE2_OFFSET_Y
        : CAMERA.OFFSET_Y;
    const targetOffZ = isPhase3
      ? CAMERA.PHASE3_OFFSET_Z
      : this.phase.currentPhase === 2
        ? CAMERA.PHASE2_OFFSET_Z
        : CAMERA.OFFSET_Z;
    const targetLookZ = isPhase3
      ? CAMERA.PHASE3_LOOK_AHEAD_Z
      : this.phase.currentPhase === 2
        ? CAMERA.PHASE2_LOOK_AHEAD_Z
        : CAMERA.LOOK_AHEAD_Z;

    const zoomAlpha = 1 - Math.exp(-4 * dt);
    this.camOffsetY = THREE.MathUtils.lerp(this.camOffsetY, targetOffY, zoomAlpha);
    this.camOffsetZ = THREE.MathUtils.lerp(this.camOffsetZ, targetOffZ, zoomAlpha);
    this.camLookAheadZ = THREE.MathUtils.lerp(this.camLookAheadZ, targetLookZ, zoomAlpha);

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
    if (!this.cutscenes.isPlaying) {
      this.syncCameraAndHeadlight(this.player.renderX, this.player.renderY, this.player.renderZ);
    }
    this.renderer.render(this.scene, this.camera);
  }

  private syncCameraAndHeadlight(px: number, py: number, pz: number): void {
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      const ratio = Math.min(1, this.shakeTimer / COLLISION.CAMERA_SHAKE_DURATION);
      const strength = COLLISION.CAMERA_SHAKE_INTENSITY * ratio;
      shakeX = (Math.random() * 2 - 1) * strength;
      shakeY = (Math.random() * 2 - 1) * strength;
    }

    this.camera.position.set(
      CAMERA.OFFSET_X + this.cameraX + shakeX,
      this.camOffsetY + shakeY,
      pz + this.camOffsetZ,
    );
    this.camera.lookAt(
      this.cameraX * 0.7 + shakeX * 0.5,
      CAMERA.LOOK_AT_Y + shakeY * 0.5,
      pz + this.camLookAheadZ,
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
    const { calls, triangles } = this.renderer.info.render;
    const modeTag =
      this.activeMode === 'endless'
        ? `ENDLESS R${this.phase.round} P${this.phase.currentPhase}`
        : `CASUAL P${this.phase.currentPhase}`;
    this.debugEl.textContent =
      `FPS: ${this.loop.fps} | Calls: ${calls} | Tris: ${triangles} | ${modeTag}${this.godMode ? ' [GOD]' : ''}\n` +
      `Time: ${this.phase.elapsed.toFixed(1)}/${this.phase.duration}s | Speed: ${this.speed.toFixed(1)} m/s | Gap: ${this.phase.gap.toFixed(1)}m\n` +
      `Mem: ${geometries}g/${textures}t | [1/2/3]Phase [G]God [T]+15s [C/X/V]Buff [M]+5M [N]R13`;
  }

  dispose(): void {
    this.loop.stop();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onGlobalKeyDown);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPhase3PointerDown);
    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers.length = 0;

    this.input.dispose();
    this.player.dispose();
    this.thief.dispose();
    this.buffs.dispose();
    this.projectiles.dispose();
    this.segments.dispose();
    this.road.dispose();
    this.hud.dispose();
    this.dialogue.dispose();
    this.cutscenes.dispose();
    this.screens.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.nearMissToastEl.remove();
    this.debugEl?.remove();
    this.events.clear();
  }
}
