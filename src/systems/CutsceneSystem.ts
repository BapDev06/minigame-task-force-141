import * as THREE from 'three';
import { CAMERA, CUTSCENE, ROAD } from '../config';
import { AnimationLibrary } from '../characters/AnimationLibrary';
import { CharacterFactory, type CharacterInstance } from '../characters/CharacterFactory';
import type { Player } from '../entities/Player';
import type { Thief } from '../entities/Thief';
import type { FxSystem } from './FxSystem';
import { Storage } from '../save/Storage';

export type CutsceneId = 'CS0' | 'CSGT_INTRO' | 'CS2' | 'CS3' | 'CS4' | 'CS5a' | 'CS5b';

type Ease = 'linear' | 'out' | 'inOut';
type V3 = readonly [number, number, number];

export interface CutsceneContext {
  scene: THREE.Scene;
  player: Player;
  thief: Thief;
  /** Gọi SFX (nếu âm thanh đang bật) */
  sfx?: (name: 'whoosh' | 'crash' | 'rev' | 'impact' | 'siren' | 'laugh') => void;
  /** Rung camera nhẹ */
  shake?: (duration: number) => void;
  /** Hiệu ứng hạt (tia lửa, khói, mảnh vỡ) */
  fx?: FxSystem;
  /** Lồng tiếng thoại theo mã (vd "cs0_1"), có file thì phát, không thì im */
  voice?: (id: string) => void;
  /** Dừng thoại đang phát (khi bỏ qua / kết thúc cutscene) */
  stopVoice?: () => void;
}

interface Shot {
  duration: number;
  title?: string;
  speaker?: string;
  subtitle: string;
  anchor: 'player' | 'thief' | 'world';
  lookAnchor?: 'player' | 'thief' | 'world';
  fromPos: V3;
  toPos: V3;
  fromLook: V3;
  toLook: V3;
  fromFov?: number;
  toFov?: number;
  orbit?: { radius: number; height: number; a0: number; a1: number };
  ease?: Ease;
  /** Slow-motion: tốc độ thời gian đầu → cuối shot (1 = bình thường) */
  slowmo?: readonly [number, number];
  onEnter?: () => void;
  onUpdate?: (t: number, dt: number) => void;
}

/**
 * Góc quay Y để nhân vật cáo (gốc nhìn về -Z) hướng mặt theo chiều di chuyển (dx, dz).
 * Tránh lỗi NPC "đi lùi".
 */
function headingFor(dx: number, dz: number): number {
  return Math.atan2(-dx, -dz);
}

const EASE: Record<Ease, (t: number) => number> = {
  linear: (t) => t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
};

/**
 * Hệ thống Cutscene in-engine:
 * - CS0: Bà đi bộ ngang đường bị cướp giật túi rồi phóng đi -> CSHS từ lề chạy ra leo lên xe đuổi theo.
 * - CSGT_INTRO: Lần đầu nhặt CSGT — cutscene di chuyển camera (không hiện đếm giờ), 2 xe CSGT phóng lên hộ tống.
 * - CS2 / CS3 / CS4 / CS5a (ngã xe văng người) / CS5b.
 * - Mọi cutscene đều dừng đồng hồ gameplay và có thể bỏ qua từ lần chơi thứ 2.
 */
export class CutsceneSystem {
  private readonly overlay: HTMLDivElement;
  private readonly titleEl: HTMLDivElement;
  private readonly speakerEl: HTMLDivElement;
  private readonly textEl: HTMLParagraphElement;
  private readonly skipHintEl: HTMLButtonElement;
  /** Tổng thời gian thực đã chiếu (để khoá nút bỏ qua lúc đầu) */
  private elapsedTotal = 0;
  /** Chữ phụ đề đang gõ dần */
  private typeTarget = '';
  private typeShown = 0;

  private activeId: CutsceneId | null = null;
  private shots: Shot[] = [];
  private shotIndex = 0;
  private shotTime = 0;
  private canSkip = false;
  private onComplete: (() => void) | null = null;
  private finalize: (() => void) | null = null;
  private ctx: CutsceneContext | null = null;

  // Đạo cụ cutscene in-engine (tạo lazy sau khi model đã load)
  private propsInit = false;
  private pedestrian: CharacterInstance | null = null;
  private bystander: CharacterInstance | null = null;
  private purseMesh: THREE.Mesh | null = null;
  private backupPolice: CharacterInstance | null = null;
  private mpcBooth: THREE.Group | null = null;
  private mpcSeller: CharacterInstance | null = null;
  private crashRider: CharacterInstance | null = null;
  private origin = new THREE.Vector3();

  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpLook = new THREE.Vector3();

  /** Bỏ qua chỉ bằng nút riêng / phím Esc, Enter — khoá vài trăm ms đầu để tránh lỡ tay khi đang vuốt / bấm húc */
  private readonly onSkipClick = (e: Event): void => {
    e.stopPropagation();
    this.trySkip();
  };

  private readonly onSkipKey = (e: KeyboardEvent): void => {
    if (e.repeat || (e.code !== 'Escape' && e.code !== 'Enter')) return;
    if (this.trySkip()) e.preventDefault();
  };

  private trySkip(): boolean {
    if (!this.activeId || !this.canSkip || this.elapsedTotal < CUTSCENE.SKIP_ARM_SEC) return false;
    this.finishCurrent();
    return true;
  }

  constructor(container: HTMLElement) {
    // Khung điện ảnh: letterbox mỏng + thẻ tiêu đề giữa màn + phụ đề gọn 1/3 dưới
    this.overlay = document.createElement('div');
    this.overlay.className = 'cine-overlay hidden';

    const topBar = document.createElement('div');
    topBar.className = 'cine-bar top';
    const bottomBar = document.createElement('div');
    bottomBar.className = 'cine-bar bottom';

    this.titleEl = document.createElement('div');
    this.titleEl.className = 'cine-title';

    const sub = document.createElement('div');
    sub.className = 'cine-sub';
    this.speakerEl = document.createElement('div');
    this.speakerEl.className = 'cine-speaker';
    this.textEl = document.createElement('p');
    this.textEl.className = 'cine-line';
    sub.append(this.speakerEl, this.textEl);

    this.skipHintEl = document.createElement('button');
    this.skipHintEl.type = 'button';
    this.skipHintEl.className = 'cine-skip';
    this.skipHintEl.textContent = 'Bỏ qua ›';
    this.skipHintEl.addEventListener('pointerdown', this.onSkipClick);

    this.overlay.append(topBar, bottomBar, this.titleEl, sub, this.skipHintEl);
    container.appendChild(this.overlay);
    window.addEventListener('keydown', this.onSkipKey);
  }

  get isPlaying(): boolean {
    return this.activeId !== null;
  }

  get currentId(): CutsceneId | null {
    return this.activeId;
  }

  /** Hệ số thời gian hiện tại (slow-motion), Game nhân vào dt của thế giới trong cutscene */
  get timeScale(): number {
    const shot = this.shots[this.shotIndex];
    if (!this.activeId || !shot?.slowmo) return 1;
    const t = Math.min(1, this.shotTime / Math.max(0.01, shot.duration));
    return THREE.MathUtils.lerp(shot.slowmo[0], shot.slowmo[1], t * t);
  }

  /** Gọi sau khi AnimationLibrary tải xong model GLB */
  initProps(scene: THREE.Scene): void {
    if (this.propsInit) return;
    this.propsInit = true;

    this.pedestrian = CharacterFactory.create('civilian', false);
    this.pedestrian.root.visible = false;
    scene.add(this.pedestrian.root);

    this.bystander = CharacterFactory.create('shopkeeper', false);
    this.bystander.root.visible = false;
    scene.add(this.bystander.root);

    this.purseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.24, 0.14),
      new THREE.MeshLambertMaterial({ color: 0xe23b2e }),
    );
    this.purseMesh.visible = false;
    scene.add(this.purseMesh);

    this.backupPolice = CharacterFactory.create('backup', true);
    this.backupPolice.root.visible = false;
    scene.add(this.backupPolice.root);

    const boothGltf = AnimationLibrary.getInstance().getModel('mpc_booth');
    const booth = new THREE.Group();
    if (boothGltf) booth.add(boothGltf.scene.clone(true));
    this.mpcSeller = CharacterFactory.create('mpc', false);
    this.mpcSeller.root.position.set(0, 0, -0.45);
    this.mpcSeller.root.rotation.y = Math.PI;
    booth.add(this.mpcSeller.root);
    booth.visible = false;
    scene.add(booth);
    this.mpcBooth = booth;

    this.crashRider = CharacterFactory.create('cshs', false);
    this.crashRider.root.visible = false;
    scene.add(this.crashRider.root);
  }

  private hideProps(): void {
    if (this.pedestrian) this.pedestrian.root.visible = false;
    if (this.bystander) this.bystander.root.visible = false;
    if (this.purseMesh) this.purseMesh.visible = false;
    if (this.backupPolice) this.backupPolice.root.visible = false;
    if (this.mpcBooth) this.mpcBooth.visible = false;
    if (this.crashRider) this.crashRider.root.visible = false;
  }

  play(id: CutsceneId, ctx: CutsceneContext, onComplete: () => void): void {
    this.cancelAll();
    this.initProps(ctx.scene);

    this.activeId = id;
    this.ctx = ctx;
    this.onComplete = onComplete;
    this.canSkip = id === 'CSGT_INTRO' ? true : Storage.canSkipCutscene();
    this.origin.set(ctx.player.x, 0, ctx.player.z);
    // Chậm lại cho kịp đọc: mỗi shot tối thiểu đủ thời gian đọc phụ đề (shot slow-motion giữ nguyên)
    this.shots = this.buildShots(id, ctx).map((sh) =>
      sh.slowmo
        ? sh
        : { ...sh, duration: Math.max(sh.duration * CUTSCENE.PACE, sh.subtitle.length / CUTSCENE.READ_CHARS_PER_SEC + CUTSCENE.READ_PAD_SEC) },
    );
    this.shotIndex = 0;
    this.shotTime = 0;
    this.elapsedTotal = 0;

    this.skipHintEl.classList.toggle('hidden', !this.canSkip);
    this.skipHintEl.classList.remove('armed');
    this.overlay.classList.remove('hidden');
    // Kích hoạt animation letterbox trượt vào
    void this.overlay.offsetWidth;
    this.overlay.classList.add('show');
    this.enterShot(this.shots[0]);
  }

  private enterShot(shot: Shot | undefined): void {
    if (!shot) return;
    if (shot.title) {
      this.titleEl.textContent = shot.title;
      this.titleEl.classList.remove('pop');
      void this.titleEl.offsetWidth;
      this.titleEl.classList.add('pop');
    }
    this.speakerEl.textContent = shot.speaker ?? '';
    this.speakerEl.classList.toggle('hidden', !shot.speaker);
    this.typeTarget = shot.subtitle;
    this.typeShown = 0;
    this.textEl.textContent = '';
    // Mã thoại tự sinh theo cutscene + thứ tự shot: cs0_1, cs0_2, csgt_intro_1...
    if (this.activeId) this.ctx?.voice?.(`${this.activeId.toLowerCase()}_${this.shotIndex + 1}`);
    shot.onEnter?.();
  }

  private getAnchor(anchor: 'player' | 'thief' | 'world', out: THREE.Vector3): THREE.Vector3 {
    const ctx = this.ctx;
    if (!ctx) return out.set(0, 0, 0);
    if (anchor === 'player') return out.set(ctx.player.x, ctx.player.y, ctx.player.z);
    if (anchor === 'thief') return out.set(ctx.thief.worldX, 0, ctx.thief.worldZ);
    return out.copy(this.origin);
  }

  update(dt: number, camera: THREE.PerspectiveCamera): void {
    if (!this.activeId || !this.ctx || this.shots.length === 0) return;

    this.elapsedTotal += dt;
    if (this.canSkip && this.elapsedTotal >= CUTSCENE.SKIP_ARM_SEC) this.skipHintEl.classList.add('armed');
    // Phụ đề gõ dần (thời gian thật, không bị slow-motion làm chậm)
    if (this.typeShown < this.typeTarget.length) {
      this.typeShown = Math.min(this.typeTarget.length, this.typeShown + dt * CUTSCENE.TYPE_CHARS_PER_SEC);
      this.textEl.textContent = this.typeTarget.slice(0, Math.ceil(this.typeShown));
    }
    // Slow-motion: thời gian của shot trôi chậm theo timeScale
    dt *= this.timeScale;
    this.shotTime += dt;
    let shot = this.shots[this.shotIndex];
    while (shot && this.shotTime >= shot.duration) {
      this.shotTime -= shot.duration;
      this.shotIndex += 1;
      shot = this.shots[this.shotIndex];
      if (shot) {
        this.enterShot(shot);
      } else {
        this.finishCurrent();
        return;
      }
    }

    const t = Math.min(1, this.shotTime / Math.max(0.01, shot.duration));
    const e = EASE[shot.ease ?? 'inOut'](t);
    shot.onUpdate?.(t, dt);

    // Cập nhật animation đạo cụ đang hiển thị
    if (this.pedestrian?.root.visible) this.pedestrian.controller?.update(dt, 0, 0);
    if (this.bystander?.root.visible) this.bystander.controller?.update(dt, 0, 0);
    if (this.backupPolice?.root.visible) this.backupPolice.controller?.update(dt, 0, 0);
    if (this.mpcBooth?.visible) this.mpcSeller?.controller?.update(dt, 0, 0);
    if (this.crashRider?.root.visible) this.crashRider.controller?.update(dt, 0, 0);
    // Nhân vật chính & cướp vẫn cử động trong cutscene (không bị đứng hình ở tư thế cũ)
    this.ctx.player.animateOnly(dt, 0);

    const base = this.getAnchor(shot.anchor, this.tmpA);
    const lookBase = this.getAnchor(shot.lookAnchor ?? shot.anchor, this.tmpB);

    if (shot.orbit) {
      const a = THREE.MathUtils.lerp(shot.orbit.a0, shot.orbit.a1, e);
      this.tmpPos.set(
        base.x + Math.sin(a) * shot.orbit.radius,
        base.y * 0.5 + shot.orbit.height,
        base.z + Math.cos(a) * shot.orbit.radius,
      );
    } else {
      this.tmpPos.set(
        base.x + THREE.MathUtils.lerp(shot.fromPos[0], shot.toPos[0], e),
        base.y * 0.5 + THREE.MathUtils.lerp(shot.fromPos[1], shot.toPos[1], e),
        base.z + THREE.MathUtils.lerp(shot.fromPos[2], shot.toPos[2], e),
      );
    }

    // Tránh máy quay lọt vào tường nhà hai bên đường
    const maxX = ROAD.WIDTH / 2 + 1.1;
    if (this.tmpPos.y < 3.4) {
      this.tmpPos.x = THREE.MathUtils.clamp(this.tmpPos.x, -maxX, maxX);
    }
    this.tmpPos.y = Math.max(0.4, this.tmpPos.y);

    this.tmpLook.set(
      lookBase.x + THREE.MathUtils.lerp(shot.fromLook[0], shot.toLook[0], e),
      lookBase.y * 0.5 + THREE.MathUtils.lerp(shot.fromLook[1], shot.toLook[1], e),
      lookBase.z + THREE.MathUtils.lerp(shot.fromLook[2], shot.toLook[2], e),
    );

    const fov0 = shot.fromFov ?? CAMERA.FOV;
    const fov1 = shot.toFov ?? fov0;
    const fov = THREE.MathUtils.lerp(fov0, fov1, e);
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    camera.position.copy(this.tmpPos);
    camera.lookAt(this.tmpLook);
  }

  private finishCurrent(): void {
    this.ctx?.stopVoice?.();
    const cb = this.onComplete;
    this.finalize?.();
    this.finalize = null;
    this.hideProps();
    this.activeId = null;
    this.shots = [];
    this.ctx = null;
    this.onComplete = null;
    this.overlay.classList.add('hidden');
    this.overlay.classList.remove('show');
    cb?.();
  }

  cancelAll(): void {
    this.ctx?.stopVoice?.();
    this.finalize?.();
    this.finalize = null;
    this.hideProps();
    this.activeId = null;
    this.shots = [];
    this.ctx = null;
    this.onComplete = null;
    this.overlay.classList.add('hidden');
    this.overlay.classList.remove('show');
  }

  private buildShots(id: CutsceneId, c: CutsceneContext): Shot[] {
    const { player, thief } = c;
    const oz = this.origin.z;

    switch (id) {
      case 'CS0': {
        // Bà đi bộ ngang đường bị cướp giật túi phóng đi -> Công an từ lề chạy ra leo lên xe đuổi theo
        const ped = this.pedestrian;
        const purse = this.purseMesh;
        const runner = this.crashRider;
        const playerBikeZ = oz;
        this.finalize = () => {
          player.group.visible = true;
          player.restoreVisual();
          thief.placeAt(0, oz - 58);
        };

        return [
          {
            duration: 2.3,
            title: 'CHIẾN DỊCH 141',
            speaker: 'Người đi đường',
            subtitle: '23h đêm — Một phụ nữ đi bộ qua phố, bất ngờ bị tên cướp áp sát giật túi!',
            anchor: 'world',
            fromPos: [-3.8, 2.6, -4.5],
            toPos: [-2.4, 1.9, -8.5],
            fromLook: [-0.8, 1.0, -11],
            toLook: [0.0, 1.0, -12],
            fromFov: 50,
            toFov: 44,
            onEnter: () => {
              player.group.visible = true;
              player.group.position.set(0, 0, playerBikeZ);
              if (ped) {
                ped.root.visible = true;
                ped.root.position.set(-2.9, 0, oz - 11.5);
                ped.root.rotation.y = headingFor(1, 0); // đi từ lề trái sang phải
                ped.controller?.play('walk', { loop: true });
              }
              if (this.bystander) {
                this.bystander.root.visible = true;
                this.bystander.root.position.set(-3.8, 0.18, oz - 13.0);
                this.bystander.root.rotation.y = headingFor(1, 0.3); // nhìn ra phía đường
                this.bystander.controller?.play('call', { loop: true });
              }
              if (purse) {
                purse.visible = true;
                purse.position.set(-2.4, 1.0, oz - 11.5);
              }
              thief.placeAt(-0.4, oz - 4);
              c.sfx?.('rev');
            },
            onUpdate: (t, dt) => {
              // Bà đi bộ sang đường từ trái vào
              if (ped) {
                const px = THREE.MathUtils.lerp(-2.9, -1.1, Math.min(1, t * 1.1));
                ped.root.position.x = px;
                if (t > 0.58) {
                  ped.controller?.play('call', { loop: true });
                }
              }
              // Tên cướp phóng ngang giật túi ở t ≈ 0.55
              const tz = THREE.MathUtils.lerp(oz - 4, oz - 24, t);
              thief.placeAt(-0.4, tz);
              thief.animateOnly(dt, 14);
              if (purse) {
                if (t < 0.55 && ped) {
                  purse.position.set(ped.root.position.x + 0.35, 1.0, ped.root.position.z);
                } else {
                  purse.position.set(-0.2, 1.25, tz + 0.3);
                }
              }
            },
          },
          {
            duration: 1.6,
            speaker: 'Tên cướp',
            subtitle: 'Cướp!! Bà con ơi cứu tôi!! — Tên cướp rồ ga mất hút vào phố đêm!',
            anchor: 'thief',
            fromPos: [2.2, 1.2, 3.6],
            toPos: [2.8, 1.8, 6.2],
            fromLook: [0, 1.0, 0],
            toLook: [0, 1.0, -3],
            fromFov: 48,
            toFov: 56,
            ease: 'out',
            onEnter: () => {
              c.sfx?.('laugh');
              c.sfx?.('rev');
            },
            onUpdate: (t, dt) => {
              const tz = THREE.MathUtils.lerp(oz - 24, oz - 56, t);
              thief.placeAt(0, tz);
              thief.animateOnly(dt, 24);
              if (purse) purse.position.set(0.15, 1.25, tz + 0.3);
            },
          },
          {
            duration: 2.0,
            title: 'TỔ 141 XUẤT KÍCH!',
            speaker: 'CSHS Tổ 141',
            subtitle: 'Công an từ bên lề chạy vội ra leo lên xe, rồ ga truy đuổi!',
            anchor: 'world',
            fromPos: [3.2, 1.8, 3.8],
            toPos: [0, CAMERA.OFFSET_Y, CAMERA.OFFSET_Z],
            fromLook: [1.5, 1.0, 0],
            toLook: [0, CAMERA.LOOK_AT_Y, CAMERA.LOOK_AHEAD_Z],
            fromFov: 46,
            toFov: CAMERA.FOV,
            ease: 'inOut',
            onEnter: () => {
              if (ped) ped.root.visible = false;
              if (this.bystander) this.bystander.root.visible = false;
              if (purse) purse.visible = false;
              c.sfx?.('siren');
              // Ẩn cáo trên xe trong lúc chiến sĩ chạy từ lề phải ra leo lên xe (tránh nhân bản 2 người)
              if (player.character) player.character.foxGroup.visible = false;
              if (runner) {
                runner.root.visible = true;
                runner.root.position.set(3.4, 0, playerBikeZ + 0.6);
                runner.root.rotation.y = headingFor(-1, -0.2); // chạy từ lề phải vào xe
                runner.controller?.play('run', { loop: true });
              }
            },
            onUpdate: (t) => {
              if (runner) {
                if (t < 0.55) {
                  const k = t / 0.55;
                  runner.root.position.set(
                    THREE.MathUtils.lerp(3.4, 0.45, k),
                    Math.sin(k * Math.PI) * 0.25,
                    THREE.MathUtils.lerp(playerBikeZ + 0.6, playerBikeZ, k),
                  );
                } else {
                  runner.root.visible = false;
                  if (player.character) player.character.foxGroup.visible = true;
                }
              }
              if (t > 0.58 && t < 0.62) {
                c.sfx?.('rev');
              }
            },
          },
        ];
      }

      case 'CSGT_INTRO': {
        // Lần đầu nhặt CSGT: move camera mượt, ngừng gen vật cản, KHÔNG hiện thời gian
        return [
          {
            duration: 1.7,
            title: 'CHI VIỆN CSGT 141',
            speaker: 'CSGT Tổ 141',
            subtitle: 'Để anh em CSGT mở đường cho! Cứ tăng ga bám sát nó!',
            anchor: 'player',
            fromPos: [0, CAMERA.OFFSET_Y, CAMERA.OFFSET_Z],
            toPos: [3.6, 2.3, 3.2],
            fromLook: [0, 1.0, -6],
            toLook: [0, 1.1, -3.5],
            fromFov: CAMERA.FOV,
            toFov: 48,
            ease: 'out',
            onEnter: () => {
              c.sfx?.('siren');
              c.sfx?.('whoosh');
            },
          },
          {
            duration: 1.4,
            speaker: 'CSHS Tổ 141',
            subtitle: 'Nhận rõ! Toàn đội tăng tốc!',
            anchor: 'player',
            fromPos: [3.6, 2.3, 3.2],
            toPos: [0, CAMERA.OFFSET_Y, CAMERA.OFFSET_Z],
            fromLook: [0, 1.1, -3.5],
            toLook: [0, CAMERA.LOOK_AT_Y, CAMERA.LOOK_AHEAD_Z],
            fromFov: 48,
            toFov: CAMERA.FOV,
            ease: 'inOut',
            onEnter: () => {
              c.sfx?.('rev');
            },
          },
        ];
      }

      case 'CS2': {
        return [
          {
            duration: 1.9,
            title: 'GIAI ĐOẠN 2 — ÁP SÁT',
            speaker: 'Tên cướp',
            subtitle: 'Liều mạng ghê! Thử né bom, phóng lợn với đinh của tao xem!',
            anchor: 'thief',
            fromPos: [-2.6, 1.6, 4.2],
            toPos: [2.2, 1.8, 3.4],
            fromLook: [0, 1.0, 0],
            toLook: [0, 1.0, 0],
            fromFov: 44,
            toFov: 48,
            onEnter: () => {
              thief.playThrow();
              c.sfx?.('laugh');
            },
          },
          {
            duration: 1.3,
            subtitle: 'Bám sát 60 giây — né toàn bộ đồ cướp ném!',
            anchor: 'player',
            fromPos: [2.4, 2.8, 4.6],
            toPos: [0, CAMERA.PHASE2_OFFSET_Y, CAMERA.PHASE2_OFFSET_Z],
            fromLook: [0, 1.0, -8],
            toLook: [0, CAMERA.LOOK_AT_Y, CAMERA.PHASE2_LOOK_AHEAD_Z],
            fromFov: 50,
            toFov: CAMERA.FOV,
            ease: 'out',
          },
        ];
      }

      case 'CS3': {
        return [
          {
            duration: 1.7,
            title: 'GIAI ĐOẠN 3 — HẠ GỤC',
            speaker: 'Tên cướp',
            subtitle: 'Chết tiệt — cốp trống rỗng, hết sạch đạn rồi!',
            anchor: 'thief',
            fromPos: [2.6, 1.7, 3.4],
            toPos: [-2.0, 1.8, 3.8],
            fromLook: [0, 1.0, 0],
            toLook: [0, 1.0, 0],
            fromFov: 44,
            toFov: 48,
            onEnter: () => {
              c.sfx?.('whoosh');
            },
          },
          {
            duration: 1.4,
            subtitle: 'Hai xe lao lên đường đê vắng — BẤM LIÊN TỤC ĐỂ HÚC NGÃ CƯỚP!',
            anchor: 'player',
            fromPos: [-2.4, 2.5, 4.2],
            toPos: [0, CAMERA.PHASE3_OFFSET_Y, CAMERA.PHASE3_OFFSET_Z],
            fromLook: [0, 0.9, -8],
            toLook: [0, CAMERA.LOOK_AT_Y, CAMERA.PHASE3_LOOK_AHEAD_Z],
            fromFov: 50,
            toFov: CAMERA.FOV,
            ease: 'out',
          },
        ];
      }

      case 'CS4': {
        const backup = this.backupPolice;
        this.finalize = () => {
          thief.group.rotation.set(0, 0, 0);
        };
        return [
          {
            duration: 1.7,
            title: 'BẮT GỌN!',
            subtitle: 'CSHS húc văng xe tên cướp xuống ven đường đê!',
            anchor: 'thief',
            fromPos: [3.2, 2.0, 4.5],
            toPos: [-2.8, 2.4, 3.8],
            fromLook: [0, 0.8, 0],
            toLook: [0, 0.6, 0],
            fromFov: 48,
            toFov: 44,
            onEnter: () => {
              c.sfx?.('impact');
              c.shake?.(0.35);
              c.fx?.sparks(thief.worldX, 0.3, thief.worldZ + 1, 20, 1);
              c.fx?.money(thief.worldX, 1.2, thief.worldZ, 30);
              c.fx?.dust(thief.worldX, 0.2, thief.worldZ, 10);
            },
            onUpdate: (t) => {
              thief.group.rotation.z = THREE.MathUtils.lerp(0, 1.25, Math.min(1, t * 1.4));
            },
          },
          {
            duration: 2.2,
            speaker: 'Tổ Công Tác 141',
            subtitle: 'Đoàn chi viện ập tới khống chế tên cướp! Nhiệm vụ hoàn thành!',
            anchor: 'thief',
            orbit: { radius: 5.4, height: 2.6, a0: -0.6, a1: 0.7 },
            fromPos: [0, 0, 0],
            toPos: [0, 0, 0],
            fromLook: [0, 0.9, 0],
            toLook: [0, 0.9, 0],
            fromFov: 46,
            toFov: 44,
            onEnter: () => {
              if (backup) {
                backup.root.visible = true;
                backup.root.position.set(
                  THREE.MathUtils.clamp(thief.worldX - 2.0, -2.8, 2.8),
                  0,
                  thief.worldZ - 2.6,
                );
                backup.root.rotation.y = Math.PI * 0.78;
                backup.controller?.play('direct_traffic', { loop: true });
              }
              if (this.mpcBooth) {
                this.mpcBooth.visible = true;
                this.mpcBooth.position.set(3.2, 0, thief.worldZ - 3.6);
                this.mpcBooth.rotation.y = -Math.PI / 2;
                this.mpcSeller?.controller?.play('cheer', { loop: true });
              }
              c.sfx?.('siren');
            },
          },
        ];
      }

      case 'CS5a': {
        // Ngã xe văng người — camera đặt cao hơn nóc xe tải/buýt để không bị che
        const rider = this.crashRider;
        const startX = player.x;
        const startZ = player.z;
        this.finalize = () => {
          player.restoreVisual();
        };
        return [
          {
            duration: 1.2,
            slowmo: [0.22, 1],
            title: 'NGÃ XE!',
            subtitle: 'Cú va chạm hất văng người khỏi xe giữa phố đêm!',
            anchor: 'player',
            fromPos: [2.2, 3.6, 5.2],
            toPos: [2.8, 4.4, 6.4],
            fromLook: [0, 0.7, -2.0],
            toLook: [0, 0.4, -3.5],
            fromFov: 48,
            toFov: 44,
            ease: 'out',
            onEnter: () => {
              c.sfx?.('crash');
              c.shake?.(0.45);
              c.fx?.debris(startX, 0.6, startZ - 0.6, 18, 0x374151, 1.2);
              c.fx?.money(startX, 1.0, startZ, 22);
              c.fx?.dust(startX, 0.2, startZ, 8);
              // Ẩn cáo ngồi trên xe để chỉ thấy đúng 1 chiến sĩ văng khỏi xe
              if (player.character) player.character.foxGroup.visible = false;
              if (rider) {
                rider.root.visible = true;
                rider.root.position.set(startX, 0.9, startZ);
                rider.root.rotation.set(0, 0, 0);
                rider.controller?.play('fall', { loop: false });
              }
            },
            onUpdate: (t) => {
              // Xe máy nghiêng ngã sang một bên, trượt tóe lửa trên mặt đường
              player.group.rotation.z = THREE.MathUtils.lerp(0, 1.35, t);
              if (t > 0.15 && Math.random() < 0.7) c.fx?.sparks(startX + 0.4, 0.15, startZ - t * 1.2, 4, -1);
              player.group.rotation.y = THREE.MathUtils.lerp(0, 0.45, t);
              // Chiến sĩ văng parabol về phía trước rồi trượt đất
              if (rider) {
                rider.root.position.set(
                  startX + t * 0.7,
                  Math.max(0.15, 0.9 + Math.sin(t * Math.PI) * 1.4 - t * 0.75),
                  startZ - t * 4.5,
                );
                rider.root.rotation.x = -t * 1.3;
              }
            },
          },
          {
            duration: 1.7,
            speaker: 'Tên cướp',
            subtitle: 'Haha! Chậm quá mấy chú ơi!',
            anchor: 'player',
            lookAnchor: 'thief',
            orbit: { radius: 5.5, height: 5.2, a0: 0.4, a1: 1.1 },
            fromPos: [0, 0, 0],
            toPos: [0, 0, 0],
            fromLook: [0, 1.0, 0],
            toLook: [0, 1.0, 0],
            fromFov: 46,
            toFov: 36,
            onEnter: () => {
              c.sfx?.('laugh');
            },
            onUpdate: (t, dt) => {
              thief.placeAt(thief.worldX, thief.worldZ - dt * 26);
              thief.animateOnly(dt, 26);
              void t;
            },
          },
        ];
      }

      case 'CS5b': {
        return [
          {
            duration: 2.2,
            title: 'CƯỚP TẨU THOÁT!',
            speaker: 'Tên cướp',
            subtitle: 'Haha chậm quá mấy chú ơi! Hẹn gặp lại nhé!',
            anchor: 'player',
            lookAnchor: 'thief',
            fromPos: [0.9, 1.6, 3.2],
            toPos: [0.6, 1.8, 2.2],
            fromLook: [0, 1.0, 0],
            toLook: [0, 1.0, 0],
            fromFov: 46,
            toFov: 32,
            onEnter: () => {
              c.sfx?.('laugh');
              c.sfx?.('rev');
            },
            onUpdate: (_t, dt) => {
              thief.placeAt(thief.worldX, thief.worldZ - dt * 32);
              thief.animateOnly(dt, 32);
            },
          },
        ];
      }
    }
  }

  dispose(): void {
    this.cancelAll();
    this.skipHintEl.removeEventListener('pointerdown', this.onSkipClick);
    window.removeEventListener('keydown', this.onSkipKey);
    this.overlay.remove();
  }
}
