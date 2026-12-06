import * as THREE from 'three';
import {
  CAMERA,
  CLUB,
  COLLISION,
  COLORS,
  PAUSE,
  FX,
  SFX_TIMING,
  PHASE_1,
  PHASE_2,
  PLAYER,
  RENDER,
  SAIGON,
  SEGMENT,
  TUTORIAL,
  EMERGENCY,
  type BuffType,
  type SaigonZone,
  DAY,
  OBSTACLES,
} from '../config';
import { TutorialSystem } from '../systems/TutorialSystem';
import { TutorialOverlay } from '../ui/TutorialOverlay';
import { AnimationLibrary } from '../characters/AnimationLibrary';
import { EventBus } from './EventBus';
import { GameLoop } from './GameLoop';
import { Rng } from './Rng';
import { StateMachine } from './StateMachine';
import { Player } from '../entities/Player';
import { ProjectileManager, isJumpableThrow } from '../entities/Projectile';
import { Thief } from '../entities/Thief';
import { InputManager } from '../input/InputManager';
import { Storage, type SaveSettings } from '../save/Storage';
import { AudioSystem } from '../systems/AudioSystem';
import { BuffSystem } from '../systems/BuffSystem';
import { CollisionSystem } from '../systems/CollisionSystem';
import { CutsceneSystem, type CutsceneContext } from '../systems/CutsceneSystem';
import { FxSystem } from '../systems/FxSystem';
import { WeatherSystem } from '../systems/WeatherSystem';
import { BadgeSystem } from '../systems/BadgeSystem';
import { EmergencySystem } from '../systems/EmergencySystem';
import { MenuScene } from '../systems/MenuScene';
import { GraphicsSystem, castShadows } from '../systems/GraphicsSystem';
import { updateOutlines } from '../systems/HighlightOutline';
import { HazardWarning } from '../systems/HazardWarning';
import { AutoPilot } from '../systems/AutoPilot';
import { ThiefSabotage } from '../systems/ThiefSabotage';
import { PerfGovernor } from '../systems/PerfGovernor';
import { StreetEvents } from '../systems/StreetEvents';
import { CasualMode } from '../modes/CasualMode';
import { EndlessMode, isSaigonZone } from '../modes/EndlessMode';
import type { ModeStrategy } from '../modes/ModeStrategy';
import { PhaseSystem, type CasualPhase } from '../systems/PhaseSystem';
import { ScoreSystem } from '../systems/ScoreSystem';
import type { GameMode } from '../systems/UpgradeSystem';
import { Hud } from '../ui/Hud';
import { Screens } from '../ui/Screens';
import { UiSound } from '../ui/kit';
import { buildDevMenu, type DevSection } from '../ui/DevMenu';
import { MissionSystem } from '../systems/MissionSystem';
import { ReviveOffer, clubUrl } from '../ui/ReviveOffer';
import { PhotoCamera } from '../systems/PhotoCamera';
import { BUFF_GUIDE_PAGES, EXP_GUIDE_PAGES, buffGuidePanel } from '../ui/BuffGuide';

/** Thứ tự buff cho chơi thử trong màn hướng dẫn */
const TUTORIAL_BUFFS: readonly BuffType[] = ['cscd', 'vacuum', 'double', 'csgt'];
import { DayNightSystem } from '../systems/DayNightSystem';
import { Road, type RoadBiome } from '../world/Road';
import { SaigonLandmarks } from '../world/SaigonLandmarks';
import { SegmentManager } from '../world/SegmentManager';
import { RoadsideCrowd } from '../world/RoadsideCrowd';

/**
 * Lớp điều phối chính của Chiến Dịch 141:
 * - Casual 190s (P1 -> P2 -> P3) & Endless vô tận + nâng cấp 3 buff.
 * - Nhân vật cáo 3D + cutscene in-engine (CS0, CSGT_INTRO, CS2-CS5b).
 * - Âm thanh Web Audio + nhạc nền chỉ bắt đầu khi vào chạy.
 * - Xe tải dốc/nóc thùng, ngã tư, cột điện đổ, súng phóng lựu, xử lý mất WebGL context.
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
  private readonly landmarks: SaigonLandmarks;
  private readonly player: Player;
  private readonly thief: Thief;
  private readonly input: InputManager;
  private readonly phase: PhaseSystem;
  // Chế độ chơi dạng strategy: tự chọn segment & cấp nâng cấp
  private readonly casualMode: CasualMode;
  private readonly endlessMode: EndlessMode;
  private modeStrategy: ModeStrategy;
  private readonly score: ScoreSystem;
  private readonly buffs: BuffSystem;
  private readonly projectiles: ProjectileManager;
  private readonly segments: SegmentManager;
  private readonly collision: CollisionSystem;
  private readonly cutscenes: CutsceneSystem;
  private readonly audio: AudioSystem;
  private readonly fx: FxSystem;
  private weather!: WeatherSystem;
  /** Easter egg huy hiệu OU (chế độ Thường) */
  private badges!: BadgeSystem;
  /** Xe cấp cứu / cứu hoả lao ngược chiều */
  private readonly emergency = new EmergencySystem();
  private readonly graphics: GraphicsSystem;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly ambientLight: THREE.AmbientLight;
  private readonly dayNight: DayNightSystem;
  private readonly crowd: RoadsideCrowd;
  private readonly menuScene: MenuScene;
  private readonly hazards: HazardWarning;
  private readonly sabotage = new ThiefSabotage();
  private readonly street = new StreetEvents();
  private slideSparkTimer = 0;
  private csgtSirenTimer = 0;
  private readonly hud: Hud;
  /** Màn hướng dẫn lần đầu (chạy trên nền Endless, đồng hồ đứng, không tính điểm) */
  private readonly tutorial: TutorialSystem;
  private readonly reviveOffer: ReviveOffer;
  private readonly photoCam: PhotoCamera;
  /** Đã dùng lượt hồi sinh của ván này chưa */
  private reviveUsed = false;
  /** Chỉ số của ván (nhiệm vụ / thành tựu) */
  private tutorialBuffIdx = 0;
  /** Lần ngã gần nhất là tông vật cao */
  private crashTall = false;
  private tutorialGuideShown = false;
  private runCounters = { truckSurfs: 0, buffs: 0, csgt: 0, revives: 0, cscd: 0, vacuum: 0, exp: 0 };
  /** Hệ số thời gian sau khi chơi tiếp (0,1 → 1) */
  private resumeScale = 1;
  /** Ván hiện tại do bot tự chơi (không tính điểm) */
  private autoRun = false;
  private readonly autopilot = new AutoPilot();
  private readonly autoBadge: HTMLDivElement;
  private readonly screens: Screens;

  // Đèn pha gắn theo xe
  private readonly headlight: THREE.SpotLight;
  private readonly headlightTarget = new THREE.Object3D();

  // Camera bám làn mềm, kéo gần theo phase & rung khi va chạm
  private cameraX = 0;
  private cameraRoll = 0;
  private camOffsetY: number = CAMERA.OFFSET_Y;
  /** Độ cao "tầng" đang chạy (nóc xe tải / mặt đường), giữ nguyên khi đang bay giữa 2 nóc */
  private camRoofLevel = 0;
  private camOffsetZ: number = CAMERA.OFFSET_Z;
  private camLookAheadZ: number = CAMERA.LOOK_AHEAD_Z;
  private shakeTimer = 0;

  private mode: GameMode = 'casual';
  private speed: number = PHASE_1.START_SPEED;
  private lastRoadBiome: RoadBiome = 'city';
  private lastBaSonPylonZ = 1e9;
  private blinkClock = 0;
  private contextLostBanner: HTMLDivElement | null = null;

  // Debug (?debug=1)
  private readonly isDebug: boolean;
  private godMode = false;
  /** Menu DEV: tốc độ cutscene (tua nhanh) */
  private devCutsceneSpeed = 1;
  private debugEl: HTMLDivElement | null = null;
  private debugTimer = 0;

  private readonly unsubscribers: Array<() => void> = [];
  /** Tự hạ đồ hoạ khi FPS thấp */
  private readonly perf = new PerfGovernor();

  private getTargetPixelRatio(): number {
    const dpr = window.devicePixelRatio || 1;
    const settings = Storage.getSettings();
    // Tỉ lệ render (Cài đặt) nhân vào mật độ điểm ảnh
    // 100% = nét theo màn hình (trần theo mức đồ hoạ); máy tự hạ nấc 2+ thì về 1x (hiện trong Cài đặt)
    const scale = settings.renderScale;
    const cap = this.perf.level >= 2 ? 1 : settings.quality === 'low' ? RENDER.LOW_PIXEL_RATIO : RENDER.MAX_PIXEL_RATIO;
    return Math.max(0.5, Math.min(dpr, cap) * scale);
  }

  private readonly onResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    this.renderer.setSize(width, height, false);
    this.graphics.setSize(width, height);
  };

  private readonly onContextLost = (e: Event): void => {
    e.preventDefault();
    this.loop.stop();
    this.audio.pauseMusic();
    if (!this.contextLostBanner) {
      const el = document.createElement('div');
      el.className = 'screen-overlay';
      el.innerHTML =
        '<div class="gameover-card"><h2 class="screen-heading">MẤT KẾT NỐI ĐỒ HỌA</h2>' +
        '<p class="gameover-stats">Đang khôi phục WebGL... Vui lòng tải lại nếu màn hình không tự hồi.</p></div>';
      this.container.appendChild(el);
      this.contextLostBanner = el;
    }
  };

  private readonly onContextRestored = (): void => {
    this.contextLostBanner?.remove();
    this.contextLostBanner = null;
    AnimationLibrary.getInstance().markTexturesNeedsUpdate();
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m) return;
      for (const mat of Array.isArray(m) ? m : [m]) {
        const rec = mat as unknown as Record<string, unknown>;
        for (const k of ['map', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'normalMap', 'aoMap', 'alphaMap']) {
          if (rec[k] instanceof THREE.Texture) (rec[k] as THREE.Texture).needsUpdate = true;
        }
        mat.needsUpdate = true;
      }
    });
    this.onResize();
    this.loop.start();
    if (this.state.is('Playing')) {
      this.audio.resumeMusic();
    }
  };

  /** Phase 3: chạm/click giờ đi qua InputManager ('TAP') để vuốt đổi làn không bị tính là đập */
  private readonly onPhase3PointerDown = (): void => {
    this.audio.unlock();
  };

  private readonly onAnyPointerDown = (): void => this.audio.unlock();

  private readonly onGlobalKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();
    if (
      this.state.is('Playing') &&
      this.mode === 'casual' &&
      this.phase.currentPhase === 3 &&
      !e.repeat &&
      e.code === 'Space'
    ) {
      e.preventDefault();
      this.triggerPhase3Tap();
      return;
    }

    if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) {
      if (this.state.is('Playing')) {
        e.preventDefault();
        this.pauseGame();
        return;
      }
      if (this.state.is('Paused') && !this.screens.modal.isOpen) {
        e.preventDefault();
        this.resumeGame();
        return;
      }
    }

    if (this.isDebug && !e.repeat) {
      if (e.code === 'KeyG') {
        this.godMode = !this.godMode;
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
      if (e.code === 'KeyM') {
        // +5.000.000đ vào ví để test cửa hàng nâng cấp
        Storage.addWallet(5_000_000);
        this.updateDebugOverlay();
        return;
      }
      if (e.code === 'KeyF' && this.state.is('Playing')) {
        // Bật mưa ngập ngay (kiểm tra easter egg / cảnh kết ĐH Mở cơ sở Nhà Bè)
        this.weather.set('flood', Storage.getSettings().quality === 'low');
        this.weather.startFlood();
        return;
      }
      if (e.code === 'KeyN' && this.state.is('Playing') && this.mode === 'endless') {
        // Nhảy thẳng lên vòng 13 (40 m/s) để kiểm tra trần tốc độ
        this.phase.debugSetLoop(13);
        this.endlessMode.syncPlan();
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
        if (e.code === 'KeyB') {
          this.handleBuffCollect('double');
          return;
        }
        if (e.code === 'KeyE') {
          this.handleBuffCollect('exp');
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
      this.startRun(this.mode);
    }
  };

  constructor(container: HTMLElement) {
    this.container = container;
    this.state = new StateMachine('Boot', this.events);
    this.isDebug = new URLSearchParams(window.location.search).get('debug') === '1';

    // 1. Renderer
    this.renderer = new THREE.WebGLRenderer({
      // Khử răng cưa chỉ đặt được lúc tạo renderer → đổi trong Cài đặt có hiệu lực khi tải lại trang
      antialias: Storage.getSettings().antialias,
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
    this.renderer.toneMappingExposure = RENDER.EXPOSURE;
    this.container.appendChild(this.renderer.domElement);

    // 2. Scene đêm sáng rõ (ưu tiên nhìn rõ vật cản)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(RENDER.SKY_COLOR);
    this.scene.fog = new THREE.Fog(RENDER.FOG_COLOR, RENDER.FOG_NEAR, RENDER.FOG_FAR);

    // 3. Camera
    const aspect =
      (container.clientWidth || window.innerWidth) /
      (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(CAMERA.FOV, aspect, CAMERA.NEAR, CAMERA.FAR);

    // 4. Ánh sáng đêm sáng rõ + đèn pha
    const hemiLight = new THREE.HemisphereLight(
      RENDER.HEMI_SKY,
      RENDER.HEMI_GROUND,
      RENDER.HEMI_INTENSITY,
    );
    this.scene.add(hemiLight);
    this.hemiLight = hemiLight;

    const ambientLight = new THREE.AmbientLight(0xdce6ff, RENDER.AMBIENT_INTENSITY);
    this.scene.add(ambientLight);
    this.ambientLight = ambientLight;

    const moonLight = new THREE.DirectionalLight(RENDER.MOON_COLOR, RENDER.MOON_INTENSITY);
    moonLight.position.set(12, 24, 10);
    this.scene.add(moonLight);
    // Bóng đổ / bloom / DOF theo Cài đặt
    this.graphics = new GraphicsSystem(this.renderer, this.scene, this.camera, moonLight, Storage.getSettings());

    this.headlight = new THREE.SpotLight(
      RENDER.HEADLIGHT_COLOR,
      RENDER.HEADLIGHT_INTENSITY,
      RENDER.HEADLIGHT_DISTANCE,
      RENDER.HEADLIGHT_ANGLE,
      RENDER.HEADLIGHT_PENUMBRA,
      1.1,
    );
    this.scene.add(this.headlight);
    this.scene.add(this.headlightTarget);
    this.headlight.target = this.headlightTarget;

    // 5. Âm thanh
    this.audio = new AudioSystem();
    this.audio.setMuted(Storage.getSettings().muted);
    this.audio.setVolumes(Storage.getSettings().sfxVolume, Storage.getSettings().musicVolume);
    this.audio.preloadMusic();

    // 6. Hiệu ứng hạt, đường 3 làn, Người chơi & Tên cướp
    this.fx = new FxSystem(this.scene);
    this.hazards = new HazardWarning(this.scene);
    this.road = new Road();
    this.scene.add(this.road.group);
    this.landmarks = new SaigonLandmarks(this.scene);
    this.crowd = new RoadsideCrowd(this.scene);
    this.menuScene = new MenuScene(this.scene);
    this.weather = new WeatherSystem(this.scene, this.hemiLight, {
      setRain: (a) => this.audio.setRain(a),
      thunder: () => this.audio.playThunder(),
      setWet: (wet) => this.road.setWet(wet),
    });
    // Ngày / đêm + độ sáng theo Cài đặt
    this.dayNight = new DayNightSystem(
      this.scene,
      this.renderer,
      { hemi: this.hemiLight, ambient: this.ambientLight, sun: moonLight, headlight: this.headlight },
      this.weather,
    );
    const initSettings = Storage.getSettings();
    this.dayNight.apply(initSettings.dayMode, initSettings.brightness);
    this.road.setNightMode(!initSettings.dayMode);
    this.landmarks.setNightMode(!initSettings.dayMode);
    if (!initSettings.dayMode) this.road.setBaSonGlowColor(this.landmarks.baSonGlowColor);

    this.player = new Player(this.isDebug);
    this.player.onLand = (impact) => {
      this.audio.playLand(impact);
      if (impact > 6) this.fx.dust(this.player.x, this.player.y + 0.1, this.player.z + 0.6, Math.min(12, Math.round(impact)));
      if (impact > 10) this.fx.sparks(this.player.x, this.player.y + 0.1, this.player.z + 0.5, 8);
    };
    this.scene.add(this.player.group);
    if (this.player.debugHelper) {
      this.scene.add(this.player.debugHelper);
    }

    this.thief = new Thief();
    this.scene.add(this.thief.group);

    // 7. Các hệ thống gameplay
    this.phase = new PhaseSystem(this.events);
    this.casualMode = new CasualMode(this.phase, () => this.player.z);
    this.endlessMode = new EndlessMode(this.phase);
    this.modeStrategy = this.casualMode;
    this.score = new ScoreSystem();
    this.buffs = new BuffSystem(this.scene, this.events);
    this.projectiles = new ProjectileManager(this.scene, this.events);
    this.segments = new SegmentManager(
      this.scene,
      this.rng,
      this.isDebug,
      (ctx) => (this.tutorial.active ? this.tutorial.picker(ctx) : this.modeStrategy.segmentPicker(ctx)),
      {
        pickBuffForSlot: (slotEtaSec) => {
          // Hướng dẫn: lần lượt cho chơi thử từng buff (không có x2 EXP vì chỉ ở Endless)
          if (this.tutorial.active) return TUTORIAL_BUFFS[this.tutorialBuffIdx++ % TUTORIAL_BUFFS.length];
          if (this.mode === 'casual' && this.phase.currentPhase === 3) return null;
          return this.buffs.pickBuffForSlot(slotEtaSec);
        },
        getTiming: () => ({
          elapsed: this.phase.totalGameplayElapsed,
          playerZ: this.player.z,
          speed: this.phase.currentSpeed,
        }),
      },
      {
        onCrossroad: (zNear, zFar) => this.road.addClearZone(zNear, zFar),
        onCrossTrigger: (lanes) => {
          this.audio.playHornBrake();
          this.hazards.show(lanes, 'lane');
        },
        onBiome: (biome, fromZ) => this.road.addBiomeMarker(biome, fromZ),
        onLandmarkChange: (prev, next, fromZ) => {
          if (prev === 'thuthiem' && next !== 'thuthiem') {
            this.landmarks.spawnTunnelExit(fromZ);
          }
          if ((prev === 'landmark81' || prev === 'bitexco') && next !== prev) {
            this.landmarks.snapEndTower(prev, fromZ, this.player.z, (zn, zf, side) => this.road.addClearZone(zn, zf, side));
          }
          if (isSaigonZone(next)) {
            const stretch = Math.min(SEGMENT.STRETCH_MAX, Math.max(1, this.phase.currentSpeed / SEGMENT.STRETCH_REF_SPEED));
            const estimatedLen = SAIGON.ZONE_SEGMENTS * SEGMENT.LENGTH * stretch;
            this.landmarks.spawnZoneEntry(next, fromZ, (zn, zf, side) => this.road.addClearZone(zn, zf, side), estimatedLen);
            if (next === 'bason') this.lastBaSonPylonZ = fromZ - 85;
          }
        },
        onLandmarkContinue: (biome, startZ, length) => {
          if (biome === 'bason') {
            const pylonZ = startZ - length * 0.5;
            if (this.lastBaSonPylonZ - pylonZ >= 180) {
              this.lastBaSonPylonZ = pylonZ;
              this.landmarks.spawnBaSonRepeatPylon(pylonZ);
            }
          }
        },
        onDangerAhead: (lanes) => this.hazards.show(lanes, 'jump'),
        onImpact: (x, z, type) => {
          if (type === 'wreck') {
            // Bom cướp ném nổ trúng xe ngược chiều
            this.fx.explosion(x, 0.5, z);
            this.audio.playExplosion();
            if (Math.abs(this.player.z - z) < 90) this.shakeTimer = Math.max(this.shakeTimer, 0.18);
            return;
          }
          // Cột điện / biển đổ chạm đất: tia điện + bụi + rung nhẹ
          this.fx.electric(x + 2.5, 1.2, z, 22);
          this.fx.dust(x, 0.3, z, 12);
          this.fx.debris(x, 0.4, z, 8, 0x9ca3af, 0.9);
          if (Math.abs(this.player.z - z) < 70) this.shakeTimer = Math.max(this.shakeTimer, 0.2);
        },
      },
    );
    this.player.groundFn = (x, z) => this.segments.groundHeightAt(x, z);
    this.thief.groundFn = (x, z) => this.segments.groundHeightAt(x, z);

    this.input = new InputManager(this.renderer.domElement);
    this.input.setEnabled(false);
    this.collision = new CollisionSystem(this.events);

    // 8. UI: Screens, HUD, CutsceneSystem (không còn toast giữa màn)
    this.hud = new Hud(this.container);
    this.badges = new BadgeSystem(this.scene, this.hud.element);
    this.tutorial = new TutorialSystem(new TutorialOverlay(this.container, () => this.skipTutorial()));
    this.reviveOffer = new ReviveOffer(this.container);
    this.photoCam = new PhotoCamera(this.renderer, this.scene);
    this.autoBadge = document.createElement('div');
    this.autoBadge.className = 'auto-badge hidden';
    this.autoBadge.textContent = 'TỰ CHƠI';
    this.container.appendChild(this.autoBadge);
    this.cutscenes = new CutsceneSystem(this.container);
    UiSound.click = () => {
      this.audio.unlock();
      this.audio.playUiClick();
    };
    UiSound.tick = () => this.audio.playTick();
    UiSound.stamp = () => this.audio.playStamp();
    UiSound.coin = () => this.audio.playMoney();
    this.screens = new Screens(this.container, {
      onStart: (mode) => this.startWithGuide(mode),
      onTutorial: () => this.startTutorial(),
      onRetry: () => this.startRun(this.mode),
      onBackToMenu: () => this.showMenu(),
      onSettingsChanged: (settings) => this.applySettings(settings),
      onPause: () => this.pauseGame(),
      onResume: () => this.resumeGame(),
      onQuitFromPause: () => {
        this.screens.pause.close();
        this.loop.resume();
        this.showMenu();
      },
      onDevFromPause: this.isDebug ? () => this.openDevMenu() : undefined,
      captureScene: () => {
        // Thắng: cảnh kết đã dàn dựng sẵn → chụp đúng khung đó; còn lại dùng máy ảnh riêng nhìn vào CSHS
        if (this.state.is('Win')) {
          this.graphics.render();
          return this.renderer.domElement;
        }
        return this.photoCam.shoot(this.player.x, this.player.z);
      },
    });

    if (this.isDebug) {
      this.debugEl = this.createDebugOverlay();
      this.container.appendChild(this.debugEl);
      this.camera.layers.enable(COLORS.DEBUG_LAYER);
    }

    // 9. Sự kiện gameplay (KHÔNG hiện toast giữa màn khi nhặt buff / né đòn / vỡ khiên)
    this.unsubscribers.push(
      this.events.on('player:crash', ({ source }) => {
        // Vật cao (xe tải, xe buýt, ô tô...) → cảnh ngã cho người văng ngang
        const spec = (OBSTACLES as Record<string, { height?: number; yBottom?: number }>)[source];
        this.crashTall = !!spec && (spec.height ?? 0) + (spec.yBottom ?? 0) >= 1.3;
        this.handleCrash();
      }),
      this.events.on('score:nearMiss', () => this.score.addNearMiss()),
      this.events.on('score:dodgeProjectile', () => this.score.addDodgeProjectile()),
      this.events.on('score:truckSurf', () => {
        this.score.addTruckSurf();
        this.runCounters.truckSurfs += 1;
      }),
      this.events.on('money:collect', ({ amount, z }) => {
        const mult = this.buffs.moneyMultiplier;
        this.score.addMoney(amount * mult);
        this.audio.playMoney();
        this.fx.sparkle(this.player.x, this.player.y + 1.0, z);
        if (mult > 1) this.fx.sparkle(this.player.x, this.player.y + 1.4, z);
      }),
      this.events.on('player:graze', ({ x, y, z }) => {
        // Cạ nhẹ: tóe lửa, rung nhẹ, choáng (không thua)
        this.audio.playImpact();
        this.fx.sparks(x, y, z, 12, 0);
        this.shakeTimer = Math.max(this.shakeTimer, COLLISION.CAMERA_SHAKE_DURATION * 0.45);
        if (Storage.getSettings().vibrate) navigator.vibrate?.(COLLISION.VIBRATE_GRAZE_MS);
      }),
      this.events.on('buff:collect', ({ type }) => this.handleBuffCollect(type)),
      this.events.on('buff:shieldBreak', () => {
        this.score.markShieldUsed();
        this.shakeTimer = COLLISION.CAMERA_SHAKE_DURATION * 0.6;
        this.audio.playShieldBreak();
        this.fx.shards(this.player.x, 1.1, this.player.z - 1.3);
      }),
      this.events.on('buff:duplicateShield', ({ bonus }) => {
        this.score.addMoney(bonus);
        this.audio.playMoney();
      }),
      this.events.on('thief:restStart', () => {
        this.thief.setResting(true);
        this.audio.playVoice('thief_rest');
        this.hud.showThiefBubble('Cướp: "Hộc... hộc... mệt quá!"', PHASE_1.REST_MAX_DURATION);
      }),
      this.events.on('thief:restEnd', ({ burstLane }) => {
        this.thief.setResting(false);
        this.audio.playVoice('thief_rest_end');
        this.hud.showThiefBubble('Cướp: "Á! 141 tới sát rồi!"', 1.8);
        this.segments.spawnMoneyBurst(burstLane, this.thief.worldZ);
      }),
      this.events.on('phase:end', ({ phase, finalGap }) =>
        this.handlePhaseTransition(phase, finalGap),
      ),
      this.events.on('phase3:win', ({ remainingSec }) => this.handleWin(remainingSec)),
      this.events.on('phase3:escape', () => this.handleEscape()),
    );

    // 10. Vòng lặp game 60Hz
    this.loop = new GameLoop({
      update: (dt) => this.update(dt),
      render: (alpha) => this.render(alpha),
    });

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onGlobalKeyDown);
    // Chạm bất kỳ đâu (kể cả menu HTML) cũng mở khoá âm thanh → nhạc menu phát ngay lần chạm đầu
    window.addEventListener('pointerdown', this.onAnyPointerDown, { capture: true, passive: true });
    window.addEventListener('popstate', this.onPopState);
    this.renderer.domElement.addEventListener('pointerdown', this.onPhase3PointerDown);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
    this.syncCameraAndHeadlight(this.player.renderX, this.player.renderY, this.player.renderZ);
  }

  /** Tạm dừng giữa ván (nút ❚❚, Esc / P, nút Back điện thoại) */
  private pauseGame(): void {
    if (!this.state.is('Playing')) return;
    this.state.transition('Paused');
    this.phase.pauseClock();
    this.input.setEnabled(false);
    this.audio.pauseMusic();
    this.audio.updateEngine(0, false, 0.016, false);
    this.screens.pause.setButtonVisible(false);
    this.screens.pause.open();
  }

  /** Chơi tiếp: thời gian chạy chậm 0,1 rồi tăng dần về 1 để kịp định thần */
  private resumeGame(): void {
    if (!this.state.is('Paused')) return;
    this.screens.pause.close();
    if (this.screens.modal.isOpen) this.screens.modal.close();
    this.resumeScale = PAUSE.RESUME_FROM;
    this.input.clearBuffer();
    this.input.setEnabled(true);
    this.phase.resumeClock();
    this.audio.resumeMusic();
    this.state.transition('Playing');
  }

  private readonly onPopState = (): void => {
    // Nút Back của điện thoại / trình duyệt khi đang chơi → tạm dừng thay vì thoát trang
    if (this.state.is('Playing')) {
      this.pauseGame();
      history.pushState({ cd141: 'play' }, '');
    } else if (this.state.is('Paused')) {
      this.resumeGame();
      history.pushState({ cd141: 'play' }, '');
    }
  };

  private applySettings(settings: Readonly<SaveSettings>): void {
    this.audio.setMuted(settings.muted);
    this.audio.setVolumes(settings.sfxVolume, settings.musicVolume);
    this.perf.consumeReset();
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    this.graphics.apply(this.perf.adjust(settings));
    this.dayNight.apply(settings.dayMode, settings.brightness);
    this.road.setNightMode(!settings.dayMode);
    this.landmarks.setNightMode(!settings.dayMode);
    if (!settings.dayMode) this.road.setBaSonGlowColor(this.landmarks.baSonGlowColor);
    this.applyQualityProfile(settings);
    this.onResize();
  }

  /** Mức đồ họa Thấp: bớt hạt, bớt người đi đường, tắt đèn động phụ cho đỡ giật */
  private applyQualityProfile(settings: Readonly<SaveSettings>): void {
    const low = settings.quality === 'low' || this.perf.level >= 3;
    this.fx.densityScale = low ? 0.4 : this.perf.level >= 1 ? 0.7 : 1;
    this.crowd.setActiveCount(low ? 4 : 10);
    // Ban ngày: tắt đèn động + toả sáng (không cần ánh sáng đêm) cho nhẹ máy; riêng trong Hầm Thủ Thiêm luôn bật đèn pha
    const dayLite = settings.dayMode && DAY.LIGHTS_OFF;
    this.thief.setDynamicLight(!low && !dayLite);
    this.syncTunnelHeadlight(this.lastRoadBiome === 'thuthiem');
  }

  /** Trong Hầm Thủ Thiêm: tự động bật đèn pha xe máy kể cả khi chơi Ban ngày */
  private syncTunnelHeadlight(inTunnel: boolean): void {
    const s = Storage.getSettings();
    if (inTunnel) {
      this.headlight.visible = true;
      this.headlight.intensity = RENDER.HEADLIGHT_INTENSITY;
      return;
    }
    const dayLite = s.dayMode && DAY.LIGHTS_OFF;
    this.headlight.visible = !dayLite;
    this.headlight.intensity = s.dayMode ? DAY.HEADLIGHT_INTENSITY : RENDER.HEADLIGHT_INTENSITY;
  }

  private cutsceneCtx(): CutsceneContext {
    return {
      scene: this.scene,
      camera: this.camera,
      menu: this.menuScene,
      player: this.player,
      thief: this.thief,
      weather: this.weather.current,
      sfx: (name) => {
        if (name === 'whoosh') this.audio.playWhoosh();
        else if (name === 'crash') this.audio.playCrash();
        else if (name === 'rev') this.audio.playRev();
        else if (name === 'impact') this.audio.playImpact();
        else if (name === 'siren') this.audio.playSiren();
        else if (name === 'laugh') this.audio.playLaugh();
        else if (name === 'baton') this.audio.playBatonHit();
        else if (name === 'screech') this.audio.playScreech();
        else if (name === 'bark') this.audio.playBark();
      },
      shake: (dur) => {
        this.shakeTimer = Math.max(this.shakeTimer, dur);
      },
      crashTall: this.crashTall,
      setRoadBiome: (biome, fromZ) => this.road.addBiomeMarker(biome, fromZ, true),
      fx: this.fx,
      voice: (id) => this.audio.playVoice(id),
      stopVoice: () => this.audio.stopVoice(),
    };
  }

  private createDebugOverlay(): HTMLDivElement {
    const el = document.createElement('div');
    el.className = 'debug-overlay';
    el.textContent = 'DEBUG';
    return el;
  }

  start(): void {
    this.loop.start();
    void AnimationLibrary.getInstance()
      .load((ratio) => this.screens.setLoadingProgress(ratio))
      .then(() => {
        // Tạo sẵn vật cản + biên dịch shader trong lúc còn màn tải (hết tụt FPS khi gặp vật cản lần đầu)
        const endPrewarm = this.segments.prewarm();
        this.renderer.compile(this.scene, this.camera);
        this.graphics.render();
        endPrewarm();
        this.player.attachCharacter();
        this.thief.attachCharacter();
        this.buffs.attachModels();
        this.crowd.init();
        this.menuScene.init();
        this.menuScene.applyRoad(this.road);
        this.applyQualityProfile(Storage.getSettings());
        castShadows(this.player.group);
        castShadows(this.thief.group);
        castShadows(this.buffs.group);
        this.cutscenes.initProps(this.scene);
        this.segments.reset();
        this.screens.hideLoading();
        this.showMenu();
      });
  }

  private showMenu(): void {
    this.tutorial.stop();
    this.hud.setTutorial(false);
    this.reviveOffer.hide();
    this.cutscenes.cancelAll();
    if (this.state.current !== 'Boot' && this.state.current !== 'Menu') this.resetWorldState(this.mode);
    this.parkPlayerForMenu();
    this.camera.fov = 50;
    this.camera.updateProjectionMatrix();
    this.menuScene.start(this.camera);
    this.audio.updateEngine(0, false, 0.016, false);
    this.input.setEnabled(false);
    this.hud.setVisible(false);
    // Nhạc nền menu (không có file music/menu.* thì im lặng)
    this.audio.playTrack('menu', true, 1.0);
    this.screens.showMenu();
    this.state.transition('Menu');
    this.updateDebugOverlay();
  }

  /** Ở menu: xe CSHS đỗ sát lề trước đồn công an, người chưa lên xe */
  private parkPlayerForMenu(): void {
    this.player.visualOverride = true;
    this.player.group.position.copy(this.menuScene.bikeSpot);
    this.player.group.rotation.set(0, 0, 0);
    if (this.player.character) this.player.character.foxGroup.visible = false;
    this.menuScene.setActorsVisible(true);
  }

  /** Màn hướng dẫn: đường bài học riêng, tốc độ cố định, bất tử, không lưu điểm/tiền */
  /** Lần đầu vào Endless: giới thiệu buff x2 EXP (chỉ có ở Endless) rồi mới chạy */
  private startWithGuide(mode: GameMode): void {
    if (mode !== 'endless' || Storage.hasSeenExpGuide()) {
      this.startRun(mode);
      return;
    }
    this.screens.modal.open(
      'BUFF MỚI Ở ENDLESS',
      buffGuidePanel(EXP_GUIDE_PAGES, () => {
        Storage.markExpGuideSeen();
        this.screens.modal.close();
        this.startRun(mode);
      }, 'XUẤT PHÁT!'),
      { dismissible: false },
    );
  }

  /** Vào bài 4 của màn hướng dẫn: dừng hình, giới thiệu các buff (2 trang) rồi cho chơi thử */
  private showTutorialBuffGuide(): void {
    this.tutorialGuideShown = true;
    this.loop.pause();
    this.screens.modal.open(
      'CÁC BUFF HỖ TRỢ',
      buffGuidePanel(BUFF_GUIDE_PAGES, () => {
        this.screens.modal.close();
        this.loop.resume();
      }, 'CHƠI THỬ!'),
      { dismissible: false },
    );
  }

  private startTutorial(): void {
    this.tutorialBuffIdx = 0;
    this.tutorialGuideShown = false;
    this.audio.unlock();
    if (history.state?.cd141 !== 'play') history.pushState({ cd141: 'play' }, '');
    this.mode = 'endless';
    this.menuScene.stop();
    this.tutorial.start(); // bật trước khi reset để SegmentManager lấy đoạn bài học
    this.resetWorldState('endless');
    this.autoRun = false;
    this.screens.hideAll();
    this.hud.setVisible(true);
    this.hud.setTutorial(true);
    this.phase.pauseClock();
    this.input.setEnabled(true);
    this.audio.startMusic();
    this.state.transition('Playing');
  }

  /** Nút BỎ QUA trong lúc học: kết thúc luôn như học xong */
  private skipTutorial(): void {
    if (this.tutorial.active && this.state.is('Playing')) this.finishTutorial();
  }

  private finishTutorial(): void {
    this.hud.setTutorial(false);
    Storage.markTutorialSeen();
    this.tutorial.stop();
    this.hud.setTutorial(false);
    this.state.transition('Cutscene');
    this.input.setEnabled(false);
    this.hud.setVisible(false);
    this.screens.showTutorialDone(
      () => this.startRun('casual'),
      () => this.showMenu(),
    );
  }

  private startRun(mode: GameMode): void {
    this.tutorial.stop();
    this.hud.setTutorial(false);
    this.audio.unlock();
    if (history.state?.cd141 !== 'play') history.pushState({ cd141: 'play' }, '');
    this.mode = mode;
    const fromMenu = this.state.is('Menu');
    this.screens.showTutorialIfNeeded(() => {
      this.menuScene.stop();
      this.resetWorldState(mode, fromMenu);
      if (fromMenu && mode === 'casual') this.parkPlayerForMenu();
      this.screens.hideAll();
      this.hud.setVisible(false);

      if (mode === 'endless') {
        // Endless vào chạy ngay và bắt đầu nhạc nền
        this.hud.setVisible(true);
        this.phase.resumeClock();
        this.input.setEnabled(true);
        this.audio.startMusic();
        this.state.transition('Playing');
        this.updateDebugOverlay();
        return;
      }

      // Casual: chạy cutscene CS0 trước, nhạc nền CHỈ bắt đầu sau khi CS0 kết thúc
      this.state.transition('Cutscene');
      this.phase.pauseClock();
      this.input.setEnabled(false);

      this.audio.playTrack('intro', true, 0.8);
      this.cutscenes.play('CS0', this.cutsceneCtx(), () => {
        Storage.incrementPlayCount();
        this.camera.fov = CAMERA.FOV;
        this.camera.updateProjectionMatrix();
        this.hud.setVisible(true);
        this.phase.resumeClock();
        this.input.setEnabled(true);
        this.audio.startMusic();
        this.state.transition('Playing');
        this.updateDebugOverlay();
      });
    });
  }

  private resetWorldState(mode: GameMode, keepWeather = false): void {
    this.cutscenes.cancelAll();
    this.audio.stopMusic(0.2);
    this.shakeTimer = 0;
    this.cameraX = 0;
    this.cameraRoll = 0;
    this.camOffsetY = CAMERA.OFFSET_Y;
    this.camRoofLevel = 0;
    this.camOffsetZ = CAMERA.OFFSET_Z;
    this.camLookAheadZ = CAMERA.LOOK_AHEAD_Z;
    this.camera.fov = CAMERA.FOV;
    this.camera.updateProjectionMatrix();
    this.blinkClock = 0;
    this.reviveUsed = false;
    this.runCounters = { truckSurfs: 0, buffs: 0, csgt: 0, revives: 0, cscd: 0, vacuum: 0, exp: 0 };
    this.resumeScale = 1;
    this.autoRun = Storage.getSettings().autoPlay;
    this.autopilot.reset();
    this.reviveOffer.hide();
    this.sabotage.reset();
    this.street.reset();
    this.emergency.reset();
    this.hazards.clear();
    this.fx.clear();

    this.modeStrategy = mode === 'casual' ? this.casualMode : this.endlessMode;
    this.modeStrategy.reset();
    this.score.reset();
    this.buffs.setMode(mode);
    this.buffs.reset();
    this.projectiles.reset();
    this.speed = this.phase.currentSpeed;

    this.player.reset();
    this.player.setBlinking(false, 0);
    this.thief.reset();
    this.road.reset();
    this.landmarks.reset();
    this.lastRoadBiome = 'city';
    this.lastBaSonPylonZ = 1e9;
    this.weather.setSheltered(false);
    this.syncTunnelHeadlight(false);
    this.menuScene.applyRoad(this.road);
    this.crowd.reset();
    // Đã mở easter egg huy hiệu OU: ván Thường có thể gặp mưa ngập (kết ĐH Mở cơ sở Nhà Bè)
    const allowFlood = mode === 'casual' && !this.tutorial.active && Storage.hasFloodEnding();
    if (!keepWeather) this.weather.randomize(this.rng, Storage.getSettings().quality === 'low', allowFlood);
    this.badges.reset(mode === 'casual' && !this.tutorial.active);
    this.player.visualOverride = false;
    this.player.setBatonOut(false);
    this.cutscenes.clearStolen();
    this.segments.setSuppressObstacles(false);
    this.segments.reset();
    this.hud.reset();
    this.input.clearBuffer();
    // Chơi lại: đặt camera ngay về đầu đường (không tua từ chỗ ngã) và biên dịch sẵn shader của map vừa dựng
    this.player.syncVisual(1);
    this.syncCameraAndHeadlight(this.player.renderX, this.player.renderY, this.player.renderZ);
    void this.renderer.compileAsync(this.scene, this.camera).catch(() => undefined);
  }

  private debugJumpToPhase(targetPhase: CasualPhase): void {
    this.screens.hideAll();
    this.reviveOffer.hide();
    this.reviveUsed = false;
    this.cutscenes.cancelAll();
    this.projectiles.reset();
    this.buffs.reset();
    this.player.setBatonOut(false);
    this.mode = 'casual';
    this.modeStrategy = this.casualMode;
    this.phase.setMode('casual');
    // Phase 2/3: vào cuối phase trước rồi chạy cutscene chuyển phase như khi chơi thật
    const from = (targetPhase === 1 ? 1 : targetPhase - 1) as CasualPhase;
    this.phase.startPhase(from);
    this.phase.resumeClock();
    this.hud.setVisible(true);
    this.audio.startMusic(from === 2 ? 'phase2' : 'phase1');
    this.input.setEnabled(true);
    this.segments.setSuppressObstacles(false);
    this.segments.clearAndRefillAhead(this.player.z);
    this.state.transition('Playing');
    if (targetPhase !== 1) this.handlePhaseTransition(from as 1 | 2, this.phase.gap);
    this.updateDebugOverlay();
  }

  private readonly hitWords = ['BỐP!', 'CHÁT!', 'BỐP!', 'BỤP!', 'BINH!'];
  /** Câu kêu la của tên cướp khi bị đánh (Phase 3) */
  private readonly thiefOuch = [
    'Ui da! Đau quá anh ơi!',
    'Tha em đi mà!!',
    'Em lạy anh, em chừa rồi!',
    'Á á á! Nhẹ tay thôi!',
    'Em trả tiền lại liền mà!!',
    'Mẹ ơi cứu con!!',
    'Đừng đánh mặt, mai em đi phỏng vấn!',
    'Em mới đi cướp lần đầu thôi!',
    'Oái! Cái mông của em!',
    'Huhu... em biết lỗi rồi!',
  ];
  private ouchCooldown = 0;
  private lastOuch = -1;

  /** Phase 3: mỗi lần chạm, CSHS vung gậy baton đánh trúng tên cướp chạy bên cạnh */
  private triggerPhase3Tap(): void {
    // Phải cùng làn với cướp mới với gậy tới; lệch làn = vung hụt, không tính
    if (!this.thief.hittableFrom(this.player.lane)) {
      this.player.swingBaton();
      const m = new THREE.Vector3(this.player.x, 1.8, this.player.z - 1.5).project(this.camera);
      if (m.z < 1) this.hud.hitPop(((m.x + 1) / 2) * window.innerWidth, ((1 - m.y) / 2) * window.innerHeight, 'HỤT!');
      return;
    }
    this.phase.registerPhase3Tap();
    this.hud.pulseMashBar();
    this.player.swingBaton();
    this.thief.takeHit();
    this.audio.playBatonHit();
    this.shakeTimer = Math.max(this.shakeTimer, 0.08);
    const tx = this.thief.worldX - 0.25;
    const tz = this.thief.worldZ;
    this.fx.sparks(tx, 1.3, tz, 6, 0, 0xfff3a0);
    // Chữ BỐP! trên đầu tên cướp
    const v = new THREE.Vector3(tx, 1.9, tz).project(this.camera);
    if (v.z < 1) {
      const word = this.hitWords[Math.floor(Math.random() * this.hitWords.length)];
      const sx = ((v.x + 1) / 2) * window.innerWidth;
      const sy = ((1 - v.y) / 2) * window.innerHeight;
      this.hud.hitPop(sx, sy, word);
      // Cứ vài nhát lại kêu la 1 câu (không lặp câu vừa nói)
      if (this.ouchCooldown <= 0) {
        let i = Math.floor(Math.random() * this.thiefOuch.length);
        if (i === this.lastOuch) i = (i + 1) % this.thiefOuch.length;
        this.lastOuch = i;
        this.hud.showThiefBubbleAt(sx, sy - 40, this.thiefOuch[i], 1.3);
        this.ouchCooldown = 1.1;
      }
    }
  }

  /** Cutscene chuyển phase: dọn sạch xe, vật cản, tiền, buff, sự kiện đường phố; đoạn sinh tiếp để trống */
  private clearRoadForCutscene(): void {
    this.segments.setClearRoad(true);
    this.segments.clearAndRefillAhead(this.player.z, 10);
    this.street.reset();
    this.sabotage.reset();
    this.projectiles.clearAll();
  }

  private handlePhaseTransition(endedPhase: 1 | 2, finalGap: number): void {
    if (!this.state.is('Playing')) return;

    // Endless: chuyển nhịp Truy đuổi <-> Áp sát liên tục không cutscene ngắt quãng
    if (this.mode === 'endless') {
      // Gọi khi người chơi tới giữa đoạn đường trống chuyển pha: segment phía sau đã sinh sẵn theo pha mới
      this.projectiles.clearAll();
      this.phase.advanceEndless();
      this.audio.startMusic(this.phase.currentPhase === 2 ? 'phase2' : 'phase1');
      this.buffs.resetPityForPhase();
      return;
    }

    this.state.transition('Cutscene');
    this.phase.pauseClock();
    this.input.setEnabled(false);
    this.projectiles.clearAll();

    if (endedPhase === 1) {
      this.score.applyPhase1GapBonus(finalGap);
      // Dọn đường trống để 2 xe tiếp tục chạy song song mượt sang Phase 2
      this.hud.setVisible(false);
      this.hazards.clear();
      this.segments.setSuppressObstacles(true);
      this.clearRoadForCutscene();
      // Nhạc Phase 2 vào ngay từ đầu cutscene
      this.audio.startMusic('phase2');
      this.cutscenes.play('CS2', this.cutsceneCtx(), () => {
        this.segments.setClearRoad(false);
        this.camera.fov = CAMERA.FOV;
        this.camera.updateProjectionMatrix();
        this.camOffsetY = CAMERA.PHASE2_OFFSET_Y;
        this.camOffsetZ = CAMERA.PHASE2_OFFSET_Z;
        this.camLookAheadZ = CAMERA.PHASE2_LOOK_AHEAD_Z;
        this.cameraX = this.player.x * CAMERA.FOLLOW_X_FACTOR;
        this.cameraRoll = 0;
        // Phase 2: chỉ còn đồ cướp ném ra (không sinh vật cản segment)
        this.segments.setSuppressObstacles(true);
        this.phase.startPhase(2);
        this.buffs.resetPityForPhase();
        this.segments.clearAndRefillAhead(this.player.z, 48);
        this.hud.setVisible(true);
        this.phase.resumeClock();
        this.input.setEnabled(true);
        this.state.transition('Playing');
      });
      return;
    }

    // Hết Phase 2 → CS3 (2 xe vẫn chạy, áp sát song song, rút gậy) → Phase 3 (đường đê, chạm để đánh)
    this.hud.setVisible(false);
    this.hazards.clear();
    this.segments.setSuppressObstacles(true);
    this.clearRoadForCutscene();
    this.audio.startMusic('phase3');
    this.cutscenes.play('CS3', this.cutsceneCtx(), () => {
      this.segments.setClearRoad(false);
      this.camera.fov = CAMERA.FOV;
      this.camera.updateProjectionMatrix();
      this.camOffsetY = CAMERA.PHASE3_OFFSET_Y;
      this.camOffsetZ = CAMERA.PHASE3_OFFSET_Z;
      this.camLookAheadZ = CAMERA.PHASE3_LOOK_AHEAD_Z;
      this.cameraX = 0;
      this.cameraRoll = 0;
      this.segments.setSuppressObstacles(false);
      this.hud.setVisible(true);
      this.player.setBatonOut(true);
      this.buffs.reset();
      this.player.setBlinking(false, 0);
      this.player.centerForPhase3();
      this.thief.startPhase3();
      this.phase.startPhase(3);
      // Mưa ngập: nước dâng ngập đường đoạn rượt cuối
      this.weather.startFlood();
      this.segments.clearAndRefillAhead(this.player.z);
      this.phase.resumeClock();
      // Phase 3 vẫn đổi làn được (vuốt trái/phải), chạm = vung gậy
      this.input.setEnabled(true);
      this.state.transition('Playing');
    });
  }

  private handleBuffCollect(type: BuffType): void {
    this.runCounters.buffs += 1;
    if (type === 'csgt') this.runCounters.csgt += 1;
    else if (type === 'cscd') this.runCounters.cscd += 1;
    else if (type === 'vacuum') this.runCounters.vacuum += 1;
    else if (type === 'exp') this.runCounters.exp += 1;
    if (type === 'csgt') {
      this.audio.playBuffCsgt();
      this.projectiles.clearAll();

      // Lần đầu nhặt CSGT: cutscene di chuyển camera (ngừng gen vật cản, KHÔNG hiện đếm giờ)
      if (!this.tutorial.active && !Storage.hasSeenCsgtIntro()) {
        Storage.markCsgtIntroSeen();
        this.state.transition('Cutscene');
        this.phase.pauseClock();
        this.input.setEnabled(false);
        this.hud.setVisible(false);
        this.segments.setSuppressObstacles(true);
        this.segments.pushAsideAhead(this.player.z, 65);
        this.buffs.activateBuff('csgt');

        this.cutscenes.play('CSGT_INTRO', this.cutsceneCtx(), () => {
          this.camera.fov = CAMERA.FOV;
          this.camera.updateProjectionMatrix();
          this.segments.setSuppressObstacles(this.mode === 'casual' && this.phase.currentPhase === 2);
          this.hud.setVisible(true);
          this.phase.resumeClock();
          this.input.setEnabled(true);
          this.state.transition('Playing');
          // Nạp lại trọn thời gian CSGT sau khi hết cutscene
          this.buffs.activateBuff('csgt');
          this.projectiles.clearAll();
        });
        return;
      }

      this.buffs.activateBuff('csgt');
      this.csgtSirenTimer = 0;
      this.audio.playRev();
      setTimeout(() => this.audio.playHornBrake(), 450);
      return;
    }

    this.audio.playBuffGeneric();
    this.buffs.activateBuff(type);
  }

  private handleCrash(): void {
    if (!this.state.is('Playing')) return;
    this.state.transition('Cutscene');
    this.phase.pauseClock();
    this.speed = 0;
    this.shakeTimer = COLLISION.CAMERA_SHAKE_DURATION;
    this.fx.sparks(this.player.x, this.player.y + 0.5, this.player.z - 0.8, 30, -1);
    // Đồ ném (phóng lợn, bom...) đã trúng thì biến mất, không nằm thừa trong cảnh
    this.projectiles.clearAll();
    this.hazards.clear();
    this.input.setEnabled(false);
    this.hud.setVisible(false);
    this.audio.playCrashMusic();
    if (Storage.getSettings().vibrate) {
      navigator.vibrate?.(COLLISION.VIBRATE_CRASH_MS);
    }

    this.cutscenes.play('CS5a', this.cutsceneCtx(), () => {
      this.camera.fov = CAMERA.FOV;
      this.camera.updateProjectionMatrix();
      this.offerReviveOrFinish();
    });
  }

  /** Huy hiệu OU: nhặt → lấp lánh; đủ 5 → mưa ngập ngay + mở easter egg; nước ngập thì bánh xe tóe nước */
  private updateBadges(dt: number): void {
    if (this.weather.waterLevel > 0.03 && this.player.grounded && this.player.y < 0.3 && Math.random() < 0.6) {
      this.fx.smokePuff(this.player.x + (Math.random() - 0.5) * 0.5, 0.15, this.player.z + 0.7, 1, 0xd6ecff, 0.45, 1.1);
    }
    const r = this.badges.update(dt, {
      // Phase 3 (đứng yên bấm liên tục) không di chuyển được → không sinh / ẩn huy hiệu
      allowed: !(this.mode === 'casual' && this.phase.currentPhase === 3),
      elapsed: this.phase.totalGameplayElapsed,
      player: this.player,
      speed: this.speed,
      obstacles: this.segments.activeObstacles,
      groundAt: (x, z) => this.segments.groundHeightAt(x, z),
    });
    if (!r) return;
    const b = this.badges.position;
    this.audio.playMoney();
    this.fx.sparks(b.x, b.y, b.z, 18, 0, 0x9fc4ff);
    if (r !== 'complete') return;
    this.audio.playBuffGeneric();
    if (!this.autoRun) Storage.unlockFloodEnding();
    this.weather.set('flood', Storage.getSettings().quality === 'low');
    this.weather.startFlood();
    this.hud.showThiefBubble('Cướp: "Trời đổ mưa to... đường tới trường ngập hết rồi!"', 2.6);
  }

  private handleWin(remainingSec: number): void {
    if (!this.state.is('Playing')) return;
    this.state.transition('Cutscene');
    this.phase.pauseClock();
    this.speed = 0;
    this.input.setEnabled(false);
    this.hud.setVisible(false);
    // Có nhạc cảnh kết riêng thì phát suốt cutscene, nhạc thắng để dành cho màn kết quả
    const flood = this.badges.complete || this.weather.current === 'flood';
    this.cutscenes.setEndingVariant(flood ? 'flood' : 'park');
    if (flood) this.weather.startFlood();
    const hasEnding = this.audio.playEndingMusic();
    if (!hasEnding) this.audio.playWinMusic();

    this.cutscenes.play('CS4', this.cutsceneCtx(), () => {
      this.camera.fov = CAMERA.FOV;
      this.camera.updateProjectionMatrix();
      if (hasEnding) this.audio.playWinMusic();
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
    this.audio.playLose();

    this.cutscenes.play('CS5b', this.cutsceneCtx(), () => {
      this.camera.fov = CAMERA.FOV;
      this.camera.updateProjectionMatrix();
      this.finishRun('escape', 0);
    });
  }

  /**
   * Sau cảnh ngã xe: lần đầu mời ghé trang CLB (bấm mở = hồi sinh + quà các ván sau),
   * đã có quà CLB thì mời dùng lượt hồi sinh miễn phí của ván. Không thì kết thúc ván.
   */
  private offerReviveOrFinish(): void {
    const url = clubUrl() || (this.isDebug ? 'https://example.com' : '');
    const kind = !url || this.reviveUsed || this.autoRun ? null : Storage.hasClubPerk() ? 'perk' : 'club-invite'; // chưa ghé CLB: lần ngã nào cũng mời, tới khi bấm mở trang
    if (!kind) {
      this.audio.playLose();
      this.finishRun('crash', 0);
      return;
    }
    this.reviveOffer.show({
      kind,
      url,
      onClubOpened: () => Storage.grantClubPerk(),
      onRevive: () => {
        if (kind === 'club-invite') Storage.grantClubPerk();
        this.revive();
      },
      onDecline: () => {
        // Từ chối không khóa lời mời CLB: các ván thua sau vẫn hiện lại cho tới khi bấm mở trang CLB
        this.audio.playLose();
        this.finishRun('crash', 0);
      },
    });
  }

  /** Hồi sinh tại chỗ: dọn vật cản phía trước, bất tử ngắn, chạy tiếp */
  private revive(): void {
    this.reviveUsed = true;
    this.runCounters.revives += 1;
    this.player.restoreVisual();
    this.thief.scripted = false;
    this.projectiles.clearAll();
    this.hazards.clear();
    this.segments.pushAsideAhead(this.player.z + 8, CLUB.REVIVE_CLEAR_AHEAD);
    this.buffs.grantInvincible(CLUB.REVIVE_INVINCIBLE_SEC);
    this.camera.fov = CAMERA.FOV;
    this.camera.updateProjectionMatrix();
    this.hud.setVisible(true);
    this.input.clearBuffer();
    this.input.setEnabled(true);
    this.phase.resumeClock();
    this.audio.startMusic(this.phase.currentPhase === 3 ? 'phase3' : this.phase.currentPhase === 2 ? 'phase2' : 'phase1');
    this.audio.playSiren();
    this.state.transition('Playing');
  }

  private finishRun(reason: 'win' | 'crash' | 'escape', phase3RemainingSec: number): void {
    const summary = this.score.finalizeRun(reason, phase3RemainingSec);
    const walletBefore = Storage.getWallet();
    const auto = this.autoRun;
    // Tự chơi: không cộng ví, không kỷ lục, không nhiệm vụ, không xếp hạng
    const walletAfter = auto ? walletBefore : Storage.addWallet(summary.moneyEarned);
    const isNewRecord = auto
      ? false
      : this.mode === 'endless'
        ? Storage.submitEndlessDistance(summary.distance)
        : Storage.submitCasualScore(summary.finalScore);
    // Điểm cao nhất theo từng chế độ cho bảng xếp hạng tách riêng Casual / Endless
    // Debug (?debug=1): không ghi kỷ lục → không bao giờ đẩy điểm debug lên bảng xếp hạng
    if (!auto && !this.isDebug) {
      if (this.mode === 'endless') Storage.submitEndlessScore(summary.finalScore);
      Storage.submitOverall(summary.finalScore, this.mode);
    }
    if (!auto) MissionSystem.recordRun({
      runs: 1,
      distance: summary.distance,
      money: summary.moneyEarned,
      dodges: summary.dodgeCount,
      truckSurfs: this.runCounters.truckSurfs,
      buffs: this.runCounters.buffs,
      csgt: this.runCounters.csgt,
      wins: summary.won ? 1 : 0,
      threeStars: summary.stars === 3 ? 1 : 0,
      loop: this.mode === 'endless' ? this.phase.loop : 0,
      revives: this.runCounters.revives,
      nearMisses: summary.nearMissCount,
      score: summary.finalScore,
      cscd: this.runCounters.cscd,
      vacuum: this.runCounters.vacuum,
      expBuffs: this.runCounters.exp,
      badges: this.badges.count,
      dayRuns: this.dayNight.isDay ? 1 : 0,
      endlessDist: this.mode === 'endless' ? summary.distance : 0,
    });

    this.state.transition(reason === 'win' ? 'Win' : 'GameOver');
    this.hud.setVisible(false);
    if (reason !== 'win') {
      this.projectiles.clearAll();
      this.segments.hideObstaclesNear(this.player.z, 6);
    }
    this.cutscenes.startTableau(reason === 'win' ? 'win' : 'lose', this.cutsceneCtx());
    this.screens.showResult(summary, {
      mode: this.mode,
      loopReached: this.phase.loop,
      isNewRecord,
      walletBefore,
      walletAfter,
      autoPlay: auto,
    });
    this.updateDebugOverlay();
  }

  /** Tên cướp phá công trình khi truy đuổi (Phase 1 / Endless Truy đuổi) */
  private updateSabotage(dt: number): void {
    if (this.tutorial.active) return; // màn hướng dẫn: cướp không phá đường
    // Trong Hầm Thủ Thiêm / trên Cầu Ba Son / Phố đi bộ Nguyễn Huệ không có cột điện gỗ ven lề để kéo đổ
    if (this.lastRoadBiome === 'thuthiem' || this.lastRoadBiome === 'bason' || this.lastRoadBiome === 'nguyenhue') return;
    // Phase 1 & 2 (Casual 3 = hạ gục thì thôi). Phase 2: chỉ phá khi không có đồ ném đang bay để không chồng lên nhau
    const p2 = this.phase.currentPhase === 2;
    const canAct =
      this.phase.currentPhase !== 3 &&
      !this.phase.isThiefResting &&
      !this.buffs.isCsgtActive &&
      (!p2 || this.projectiles.activeCount === 0);
    const ev = this.sabotage.update(dt, canAct, this.player.z, this.speed, this.rng, this.segments);
    if (!ev) return;
    if (ev.phase === 'warn') {
      // Phase 2: bom nổ trúng cột điện → cột đổ; tạm hoãn đợt ném kế tiếp để không chặn kín đường
      if (p2) {
        this.projectiles.holdOff(PHASE_2.SABOTAGE_HOLD_SEC);
        this.street.holdOff(PHASE_2.SABOTAGE_HOLD_SEC);
      }
      // Cướp tông vào công trình: xe loạng choạng
      this.thief.stagger();
      // Cướp vung tay phá: chấm than nháy 3 lần đúng chỗ sắp đổ + biển cách né trên làn
      this.thief.playThrow();
      this.audio.playThrow();
      this.hazards.markAt(ev.lanes, ev.z, ev.hazard);
      this.hazards.show(ev.lanes, ev.hazard);
      return;
    }
    this.audio.playPoleCrash();
    // Mảnh vỡ công trình văng ra ở mép đường nơi cướp tông
    this.fx.debris(ev.impactX, 2.2, ev.z, 16, 0x9ca3af, 1.1);
    this.fx.dust(ev.impactX, 1.0, ev.z, 10);
    this.fx.sparks(ev.impactX, 2.5, ev.z, 12);
  }

  /** Pha ném đồ: xe ngược chiều bị bom mất lái chặn 2 làn / người dân sang đường */
  /** Xe ưu tiên hú còi lao ngược chiều: còi + biển cảnh báo trên làn, đồ cướp ném tạm dừng 1 nhịp */
  private updateEmergency(dt: number): void {
    const canAct =
      this.state.is('Playing') && !this.tutorial.active && !this.buffs.isCsgtActive && !(this.mode === 'casual' && this.phase.currentPhase === 3);
    const ev = this.emergency.update(dt, canAct, this.player.lane, this.player.z, this.speed, this.rng, this.segments);
    if (!ev) return;
    this.projectiles.holdOff(EMERGENCY.WARN_SEC + 0.5);
    this.audio.playSiren();
    this.hazards.show([ev.lane], 'lane');
  }

  private updateStreetEvents(dt: number): void {
    // Trong Hầm Thủ Thiêm / Cầu Ba Son không sinh sự kiện người đi bộ sang đường
    if (this.lastRoadBiome === 'thuthiem' || this.lastRoadBiome === 'bason') return;
    const canAct =
      this.state.is('Playing') &&
      this.phase.isThrowPhase &&
      !this.buffs.isCsgtActive &&
      this.projectiles.activeCount === 0;
    const ev = this.street.update(dt, canAct, this.player.lane, this.player.z, this.speed, this.rng, this.segments);
    if (!ev) return;
    this.projectiles.holdOff(PHASE_2.WRECK_HOLD_SEC);
    // Người sang đường: biển cảnh báo hiện khi họ bước ra (hook onCrossTrigger)
    if (ev.kind === 'crosser') return;
    this.thief.playThrow();
    this.audio.playThrow();
    this.hazards.markAt(ev.lanes, ev.z, 'lane');
    this.hazards.show(ev.lanes, 'lane');
  }

  private update(dt: number): void {
    this.screens.pause.setButtonVisible(this.state.is('Playing'));
    this.autoBadge.classList.toggle('hidden', !(this.autoRun && this.state.is('Playing')));
    if (this.state.is('Paused')) return;
    // Sau khi chơi tiếp: thời gian tăng dần từ 0,1 về 1
    if (this.resumeScale < 1 && this.state.is('Playing')) {
      this.resumeScale = Math.min(1, this.resumeScale + dt / PAUSE.RESUME_RAMP_SEC);
      dt *= this.resumeScale * this.resumeScale * (3 - 2 * this.resumeScale) * 0.9 + 0.1;
    }
    if (this.tutorial.active && this.state.is('Playing')) {
      this.tutorial.update(dt, {
        player: this.player,
        obstacles: this.segments.activeObstacles,
        speed: this.speed,
        groundAt: (x, z) => this.segments.groundHeightAt(x, z),
        segmentIdAt: (z) => this.segments.segmentIdAt(z),
      });
      if (this.tutorial.done) {
        this.finishTutorial();
        return;
      }
      if (!this.tutorialGuideShown && this.tutorial.currentLesson === 3) {
        this.showTutorialBuffGuide();
        return;
      }
      dt *= this.tutorial.timeScale;
    }
    if (this.state.is('Cutscene')) {
      dt *= this.devCutsceneSpeed;
      // Trong CSGT_INTRO & CS2, tiếp tục chạy mượt trên đường trống thay vì đứng hình
      if (this.cutscenes.liveWorld) {
        const isCs2 = this.cutscenes.currentId === 'CS2' || this.cutscenes.currentId === 'CS3';
        const cruise = isCs2 ? Math.max(24, this.speed) : Math.max(12, this.speed * 0.75);
        this.player.update(dt, cruise);
        this.road.update(this.player.z);
        this.crowd.update(dt, this.player.z, this.road, this.rng);
        this.buffs.update(dt, this.player.x, this.player.y, this.player.z, cruise);
        this.segments.update(dt, {
          csgtActive: !isCs2 || this.buffs.isCsgtActive,
          vacuumActive: this.buffs.isVacuumActive,
          doubleActive: this.buffs.isDoubleActive,
          playerX: this.player.x,
          playerY: this.player.y,
          playerZ: this.player.z,
          speed: cruise,
        });
        // Trong cutscene CSGT lần đầu: tiền đang được Máy hút bụi kéo về vẫn được nhặt bình thường
        if (!isCs2 && this.buffs.isVacuumActive) {
          this.collision.checkPickups(this.player, this.segments.activePickups);
        }
        if (isCs2) this.audio.updateEngine(cruise, true, dt, true);
      }
      this.fx.update(dt * this.cutscenes.timeScale);
      if (this.cutscenes.isPlaying) {
        this.cutscenes.update(dt, this.camera);
      }
      return;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    if (this.state.is('Menu')) {
      this.menuScene.update(dt, this.camera, this.fx);
      this.fx.update(dt);
    }
    if (this.state.is('GameOver') || this.state.is('Win')) {
      this.cutscenes.updateTableau(dt, this.camera);
      this.fx.update(dt);
    }
    if (!this.state.is('Playing')) {
      this.audio.updateEngine(0, false, dt, false);
      return;
    }
    // Qua khỏi phố xuất phát thì ẩn cảnh đời thường cho nhẹ máy
    if (this.player.z < -40) this.menuScene.setActorsVisible(false);

    this.blinkClock += dt;
    this.fx.update(dt);
    updateOutlines(this.blinkClock);

    // 1. Cập nhật đồng hồ Phase & khoảng cách gap
    this.phase.update(dt, this.thief.lane, this.buffs.extraGapCloseRate);
    if (!this.state.is('Playing')) return;
    this.updateBadges(dt);
    if (this.mode === 'endless' && !this.tutorial.active && this.segments.consumeBreatherAt(this.player.z)) {
      this.handlePhaseTransition(this.phase.currentPhase === 2 ? 2 : 1, this.phase.gap);
    }

    // Kiểm tra địa danh TP.HCM hiện tại (Hầm Thủ Thiêm bật đèn + che mưa, Cầu Ba Son tăng tốc nhẹ, hiện banner HUD)
    const roadBiome = this.road.biomeAt(this.player.z);
    if (roadBiome !== this.lastRoadBiome) {
      this.lastRoadBiome = roadBiome;
      const inTunnel = roadBiome === 'thuthiem';
      this.weather.setSheltered(inTunnel);
      this.syncTunnelHeadlight(inTunnel);
      if (this.mode === 'endless' && isSaigonZone(roadBiome)) {
        const info = SAIGON.INFO[roadBiome];
        this.hud.showLandmark(info.name, info.sub);
      }
    }

    const baseSpeed = this.tutorial.active ? TUTORIAL.SPEED : this.phase.currentSpeed;
    const zoneSpeedMult =
      this.mode === 'endless'
        ? roadBiome === 'bason'
          ? SAIGON.BASON_SPEED_MULT
          : roadBiome === 'landmark81'
            ? SAIGON.LANDMARK81_SPEED_MULT
            : 1
        : 1;
    this.speed = baseSpeed * zoneSpeedMult * this.buffs.speedMultiplier * this.player.stunSpeedFactor;
    this.ouchCooldown -= dt;
    this.audio.updateEngine(this.speed, true, dt, this.phase.currentPhase >= 2);

    // 2. Cập nhật người chơi
    this.player.update(dt, this.speed);
    if (this.mode === 'casual' && this.phase.currentPhase === 3) {
      // Phase 3: chỉ đổi làn (đuổi theo làn cướp) + chạm để đập; nhảy/chui bỏ qua (Space đập ở onGlobalKeyDown)
      this.input.consume((action) => {
        if (action === 'TAP') {
          if (!this.autoRun) this.triggerPhase3Tap();
          return true;
        }
        if (action !== 'LEFT' && action !== 'RIGHT') return true;
        const ok = this.player.handleAction(action);
        if (ok) this.audio.playSwipe();
        return ok;
      });
      this.input.update(dt);
      if (this.autoRun) {
        // Bot: bám làn cướp rồi đập
        const d = this.thief.lane - this.player.lane;
        if (d !== 0 && this.autopilot.mash(dt)) this.player.handleAction(d < 0 ? 'LEFT' : 'RIGHT');
        else if (d === 0 && this.autopilot.mash(dt)) this.triggerPhase3Tap();
      }
    } else {
      this.input.consume((action) => {
        const ok = this.player.handleAction(action);
        if (ok) {
          this.tutorial.onAction(action);
          if (action === 'LEFT' || action === 'RIGHT') this.audio.playSwipe();
          else if (action === 'JUMP') this.audio.playJump();
          else if (action === 'SLIDE') this.audio.playSlide();
        }
        return ok;
      });
      this.input.update(dt);
      // Mẹo Tự chơi: bot lái thay người chơi
      if (this.autoRun) {
        const act = this.autopilot.decide(
          dt,
          this.player,
          this.segments.activeObstacles,
          this.projectiles.threats(),
          this.segments.activePickups,
          this.speed,
          (x, z) => this.segments.groundHeightAt(x, z),
        );
        if (act) this.player.handleAction(act);
      }
    }

    // Còi hụ CSGT lặp lại suốt lúc Dọn đường
    if (this.buffs.isCsgtActive) {
      this.csgtSirenTimer -= dt;
      if (this.csgtSirenTimer <= 0) {
        this.csgtSirenTimer = SFX_TIMING.CSGT_SIREN_INTERVAL;
        this.audio.playSiren();
      }
    }

    // Chui = drift cà gác chân xuống đường: tóe lửa
    if (this.player.state === 'Slide' && this.player.grounded) {
      this.slideSparkTimer -= dt;
      if (this.slideSparkTimer <= 0) {
        this.slideSparkTimer = FX.SLIDE_SPARK_INTERVAL;
        this.fx.sparks(this.player.x + 0.35, this.player.y + 0.08, this.player.z + 0.4, 3, 1);
      }
    }

    // 3. Cập nhật 3 buff & nhấp nháy bất tử sau vỡ khiên
    this.buffs.update(dt, this.player.x, this.player.y, this.player.z, this.speed, this.player.slideAmount, this.player.leanDirection);
    this.player.setVisualBack(this.buffs.playerVisualBack);
    this.player.setBlinking(this.buffs.isPlayerBlinking, this.blinkClock);

    // 4. Quãng đường, đường vô tận, segment, cột điện đổ & tên cướp
    this.score.setScoreMultiplier(this.buffs.scoreMultiplier);
    this.score.addDistance(this.speed * dt);
    this.road.update(this.player.z);
    this.landmarks.update(this.player.z, dt, !this.dayNight.isDay);
    if (!this.dayNight.isDay) this.road.setBaSonGlowColor(this.landmarks.baSonGlowColor);
    this.crowd.update(dt, this.player.z, this.road, this.rng);
    this.segments.update(dt, {
      csgtActive: this.buffs.isCsgtActive,
      vacuumActive: this.buffs.isVacuumActive,
      doubleActive: this.buffs.isDoubleActive,
      playerX: this.player.x,
      playerY: this.player.y,
      playerZ: this.player.z,
      speed: this.speed,
    });
    this.updateSabotage(dt);
    this.updateStreetEvents(dt);
    this.updateEmergency(dt);
    this.hazards.update(dt, this.player.z, this.player.y);
    this.thief.update(
      dt,
      this.player.z,
      this.phase.gap,
      this.segments.activeObstacles,
      this.rng,
      this.phase.currentPhase,
      this.phase.mashRatio,
      this.speed,
    );

    // 5. Va chạm vật cản, đồ cướp ném, Near-miss, nhặt tiền & buff
    const isInvincible = this.godMode || this.buffs.isInvincible || this.tutorial.active;
    let crashed = false;
    const isPhase3 = this.mode === 'casual' && this.phase.currentPhase === 3;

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

    if (!crashed && this.phase.isThrowPhase) {
      if (this.buffs.isCsgtActive) {
        this.projectiles.clearAll();
      }
      crashed = this.projectiles.update(dt, {
        canThrow: !this.buffs.isCsgtActive,
        interval: this.phase.throwInterval,
        doubleWindow: this.phase.doubleThrowWindow,
        speed: this.speed,
        thiefX: this.thief.worldX,
        thiefZ: this.thief.worldZ,
        player: this.player,
        rng: this.rng,
        options: {
          invincible: isInvincible,
          tryAbsorbCrash: (source) => this.buffs.tryAbsorbCrash(source),
        },
        onThrow: (type, lanes) => {
          this.thief.playThrow();
          // Túi đinh / két bia: nhảy qua được → biển NHẢY; bom / phóng lợn: biển NÉ
          this.hazards.show(lanes, isJumpableThrow(type) ? 'jump' : 'lane');
          if (type === 'rocket') this.audio.playRocket();
          else this.audio.playThrow();
        },
        groundAt: (x, z) => this.segments.groundHeightAt(x, z),
        busyLanes: (zNear, zFar) => this.segments.busyLanes(zNear, zFar),
        onFire: (type, x, z) => {
          if (type !== 'gun') return;
          // Chớp lửa đầu nòng ở xe cướp
          this.audio.playGunshot();
          this.fx.sparks(x, 1.3, z + 0.8, 12, 1, 0xffe08a);
        },
        dropObstacle: (type, lane, z) =>
          type === 'barrel'
            ? this.segments.spawnThrownObstacle('rollingBarrel', lane, z, PHASE_2.BARREL_ROLL_SPEED)
            : this.segments.spawnThrownObstacle('sandbags', lane, z),
        truckNear: (lane, z) => this.segments.truckNear(lane, z, 16),
        onExplode: (x, z) => {
          this.fx.explosion(x, 0.2, z);
          this.audio.playExplosion();
          this.shakeTimer = Math.max(this.shakeTimer, 0.16);
        },
      });
    }

    if (!crashed && !isPhase3) {
      this.collision.checkPickups(this.player, this.segments.activePickups);
      this.collision.checkBuffPickups(this.player, this.segments.activeBuffPickups);
    }

    // 6. Cập nhật HUD
    this.hud.update(
      {
        mode: this.mode,
        loop: this.phase.loop,
        distance: this.score.distance,
        phase: this.phase.currentPhase,
        phaseLabel: this.phase.phaseLabel,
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

    // 7. Camera bám làn mềm + nâng nhẹ khi lướt trên nóc xe tải
    const targetCamX = this.player.x * CAMERA.FOLLOW_X_FACTOR;
    const followAlpha = 1 - Math.exp(-CAMERA.FOLLOW_LERP * dt);
    this.cameraX = THREE.MathUtils.lerp(this.cameraX, targetCamX, followAlpha);

    const targetRoll = -this.player.leanDirection * CAMERA.ROLL_MAX;
    const rollAlpha = 1 - Math.exp(-CAMERA.ROLL_LERP * dt);
    this.cameraRoll = THREE.MathUtils.lerp(this.cameraRoll, targetRoll, rollAlpha);

    // Tầng đang chạy: đứng trên nóc → độ cao nóc; xuống đất → 0; đang bay → giữ nguyên (nhảy nối thùng không giật)
    const roofTarget = this.player.grounded ? this.player.groundHeight : this.camRoofLevel;
    const descending = !this.player.grounded && this.player.y < this.camRoofLevel - 1.2;
    const roofGoal = descending ? 0 : roofTarget;
    this.camRoofLevel += (roofGoal - this.camRoofLevel) * (1 - Math.exp(-CAMERA.ROOF_LERP * dt));
    const roofK = THREE.MathUtils.clamp(this.camRoofLevel / 2.35, 0, 1);
    const surfLift = this.camRoofLevel + roofK * CAMERA.ROOF_EXTRA_Y;
    const targetOffY =
      (isPhase3
        ? CAMERA.PHASE3_OFFSET_Y
        : this.phase.isThrowPhase
          ? CAMERA.PHASE2_OFFSET_Y
          : CAMERA.OFFSET_Y) + surfLift;
    const targetOffZ = (isPhase3
      ? CAMERA.PHASE3_OFFSET_Z
      : this.phase.isThrowPhase
        ? CAMERA.PHASE2_OFFSET_Z
        : CAMERA.OFFSET_Z) + roofK * CAMERA.ROOF_PULLBACK_Z;
    const targetLookZ = (isPhase3
      ? CAMERA.PHASE3_LOOK_AHEAD_Z
      : this.phase.isThrowPhase
        ? CAMERA.PHASE2_LOOK_AHEAD_Z
        : CAMERA.LOOK_AHEAD_Z) + roofK * CAMERA.ROOF_LOOK_AHEAD_EXTRA;

    const zoomAlpha = 1 - Math.exp(-5 * dt);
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
    // Máy yếu: tự hạ đồ hoạ từng nấc khi FPS tụt lúc đang chơi (giữ nguyên lối chơi)
    if (this.perf.sample(performance.now(), this.state.is('Playing'))) {
      this.applySettings(Storage.getSettings());
      if (this.isDebug) console.info('[perf] hạ đồ hoạ xuống nấc', this.perf.level);
    }
    this.dayNight.update(this.loop.lastFrameDelta);
    this.weather.update(this.loop.lastFrameDelta, this.camera);
    const isRollingCutscene =
      this.state.is('Cutscene') &&
      this.cutscenes.liveWorld;
    const renderAlpha = this.state.is('Playing') || isRollingCutscene ? alpha : 1;
    this.player.syncVisual(renderAlpha);
    if (!this.cutscenes.controlsCamera && !this.menuScene.isActive) {
      this.syncCameraAndHeadlight(this.player.renderX, this.player.renderY, this.player.renderZ);
    } else if (isRollingCutscene) {
      this.headlight.position.set(this.player.renderX, this.player.renderY + 1.05, this.player.renderZ - PLAYER.LENGTH / 2);
      this.headlightTarget.position.set(this.player.renderX, 0.1, this.player.renderZ - 18);
    }
    this.graphics.follow(this.player.renderX, this.player.renderZ, this.camera.position.distanceTo(this.player.group.position));
    this.graphics.render();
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
      // Nhìn theo tầng nóc xe (không nhún theo từng cú nhảy)
      CAMERA.LOOK_AT_Y + this.camRoofLevel * 0.85 + (py - this.camRoofLevel) * 0.25 + shakeY * 0.5,
      pz + this.camLookAheadZ,
    );

    // Ngẩng máy quay lên vài độ cho thấy xa hơn
    this.camera.rotateX(THREE.MathUtils.degToRad(CAMERA.PITCH_UP_DEG));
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
    const tags = [this.godMode ? 'GOD' : '', this.devCutsceneSpeed > 1 ? `CS x${this.devCutsceneSpeed}` : ''].filter(Boolean).join(' ');
    // Gọn 3 dòng; phím tắt + công cụ nằm trong MENU DEV (màn Tạm dừng)
    this.debugEl.textContent =
      `${this.loop.fps} fps · ${calls} dc · ${(triangles / 1000).toFixed(0)}k tri · ${geometries}g/${textures}t\n` +
      `${this.mode === 'casual' ? 'THƯỜNG' : 'ENDLESS'} V${this.phase.loop} P${this.phase.currentPhase} · ${this.phase.elapsed.toFixed(1)}/${this.phase.duration}s · ${this.speed.toFixed(0)} m/s\n` +
      `gap ${this.phase.gap.toFixed(1)}m · y ${this.player.y.toFixed(2)} · đạn ${this.projectiles.activeCount}${tags ? ' · ' + tags : ''}`;
  }

  /** Menu DEV (chỉ ?debug=1), mở từ màn Tạm dừng: hiển thị, nhảy phase, buff, cutscene, ví */
  private openDevMenu(): void {
    const casual = this.mode === 'casual';
    const endless = this.mode === 'endless';
    type Item = DevSection['items'][number];
    const buff = (label: string, type: BuffType): Item => ({ label, run: () => this.handleBuffCollect(type), resume: true });
    const flood = (): void => {
      this.weather.set('flood', Storage.getSettings().quality === 'low');
      this.weather.startFlood();
    };
    const toEndlessLoop13 = (): void => {
      this.phase.debugSetLoop(13);
      this.endlessMode.syncPlan();
    };
    const toSaigonZone = (zone: SaigonZone): void => {
      this.landmarks.reset();
      this.road.addBiomeMarker(zone, this.player.z - 26, true);
      this.endlessMode.debugForceZone(zone);
      this.segments.clearAndRefillAhead(this.player.z, 26, true);
    };
    const stage: Item[] = casual
      ? [
          { label: 'Phase 1', run: () => this.debugJumpToPhase(1), resume: true },
          { label: 'Phase 2', run: () => this.debugJumpToPhase(2), resume: true },
          { label: 'Phase 3', run: () => this.debugJumpToPhase(3), resume: true },
          { label: 'Thắng ngay (cảnh kết)', run: () => this.handleWin(10), resume: true },
          { label: 'Mưa ngập (kết Nhà Bè)', run: flood, resume: true },
        ]
      : [
          { label: 'Lên vòng 13', run: toEndlessLoop13, resume: true },
          { label: 'Cầu Ba Son', run: () => toSaigonZone('bason'), resume: true },
          { label: 'Hầm Thủ Thiêm', run: () => toSaigonZone('thuthiem'), resume: true },
          { label: 'Chợ Bến Thành', run: () => toSaigonZone('benthanh'), resume: true },
          { label: 'Nhà thờ Đức Bà', run: () => toSaigonZone('ducba'), resume: true },
          { label: 'Bưu điện TP', run: () => toSaigonZone('buudien'), resume: true },
          { label: 'Landmark 81', run: () => toSaigonZone('landmark81'), resume: true },
          { label: 'Tháp Bitexco', run: () => toSaigonZone('bitexco'), resume: true },
          { label: 'Phố đi bộ Nguyễn Huệ', run: () => toSaigonZone('nguyenhue'), resume: true },
        ];
    const sections: DevSection[] = [
      {
        title: 'Hiển thị',
        items: [
          { label: 'Bảng thông số', on: () => !!this.debugEl && !this.debugEl.classList.contains('hidden'), run: () => this.debugEl?.classList.toggle('hidden') },
          { label: 'Khung hitbox', on: () => this.camera.layers.isEnabled(COLORS.DEBUG_LAYER), run: () => this.camera.layers.toggle(COLORS.DEBUG_LAYER) },
          { label: 'Bất tử (G)', on: () => this.godMode, run: () => (this.godMode = !this.godMode) },
        ],
      },
      {
        title: 'Màn chơi',
        items: [...stage, { label: '+15 giây', run: () => this.phase.debugSkipTime(15), resume: true }, { label: 'Ngã ngay', run: () => this.handleCrash(), resume: true }],
      },
      {
        title: 'Buff',
        items: [buff('CSGT', 'csgt'), buff('CSCĐ khiên', 'cscd'), buff('Nam châm', 'vacuum'), buff('x2 tiền', 'double'), ...(endless ? [buff('x2 EXP', 'exp')] : [])],
      },
      {
        title: 'Cutscene',
        items: [
          { label: 'Tua x4', on: () => this.devCutsceneSpeed > 1, run: () => (this.devCutsceneSpeed = this.devCutsceneSpeed > 1 ? 1 : 4) },
          { label: 'Bỏ qua mọi cảnh', on: () => this.cutscenes.debugSkipAny, run: () => (this.cutscenes.debugSkipAny = !this.cutscenes.debugSkipAny) },
        ],
      },
      {
        title: 'Ví & Save',
        items: [
          { label: '+5.000.000đ', run: () => Storage.addWallet(5_000_000) },
          {
            label: 'Reset lời mời CLB',
            run: () => {
              Storage.resetClubPerk();
              this.reviveUsed = false;
            },
          },
        ],
      },
    ];
    this.screens.modal.open('MENU DEV', buildDevMenu(sections, () => this.resumeGame()), { onClose: () => this.updateDebugOverlay() });
  }

  dispose(): void {
    this.loop.stop();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onGlobalKeyDown);
    window.removeEventListener('pointerdown', this.onAnyPointerDown, { capture: true });
    window.removeEventListener('popstate', this.onPopState);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPhase3PointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers.length = 0;

    this.audio.dispose();
    this.fx.dispose();
    this.graphics.dispose();
    this.weather.dispose();
    this.crowd.dispose();
    this.hazards.dispose();
    this.input.dispose();
    this.player.dispose();
    this.thief.dispose();
    this.buffs.dispose();
    this.projectiles.dispose();
    this.segments.dispose();
    this.landmarks.dispose();
    this.road.dispose();
    this.hud.dispose();
    this.reviveOffer.dispose();
    this.cutscenes.dispose();
    this.screens.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.contextLostBanner?.remove();
    this.debugEl?.remove();
    this.events.clear();
  }
}
