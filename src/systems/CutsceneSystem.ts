import * as THREE from 'three';
import { startEmote, stopEmote, tickIdleEmotes, updateEmote } from '../characters/Emotes';
import { CAMERA, CUTSCENE, PHASE_2, ROAD, EMOTE } from '../config';
import { AnimationLibrary } from '../characters/AnimationLibrary';
import { CharacterFactory, type CharacterInstance, type FoxRole } from '../characters/CharacterFactory';
import { PHASE3_SIDE_X } from '../entities/Thief';
import { adaptLineForTime } from './DayNightSystem';
import { ENDING_LINES } from '../data/ending';
import { animateDog, attachToHand, makeBackpack, poseDogPee, WORN_BACKPACK_NODE, makeBanhTrang, makeDog, makePhone, makePurse, makeVoucher, setDogClip } from '../entities/StoryProps';
import { makeBanhTrangCuon, makeCampus, makeStudent, type Campus } from '../entities/CampusProps';
import { makeDizzyStars, makePark, makePowerPole, spinDizzyStars, type Park } from '../entities/EndingVenues';
import type { MenuScene } from './MenuScene';
import type { Player } from '../entities/Player';
import type { Thief } from '../entities/Thief';
import type { FxSystem } from './FxSystem';
import type { WeatherKind } from './WeatherSystem';
import { Storage } from '../save/Storage';

export type CutsceneId = 'CS0' | 'CSGT_INTRO' | 'CS2' | 'CS3' | 'CS4' | 'CS5a' | 'CS5b';

type Ease = 'linear' | 'out' | 'inOut';
type V3 = readonly [number, number, number];

export interface CutsceneContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Phố xuất phát (đồn công an, cảnh đời thường) — dùng cho cảnh mở đầu */
  menu?: MenuScene;
  player: Player;
  thief: Thief;
  /** Gọi SFX (nếu âm thanh đang bật) */
  sfx?: (name: 'whoosh' | 'crash' | 'rev' | 'impact' | 'siren' | 'laugh' | 'baton' | 'screech' | 'bark') => void;
  /** Rung camera nhẹ */
  shake?: (duration: number) => void;
  /** Hiệu ứng hạt (tia lửa, khói, mảnh vỡ) */
  fx?: FxSystem;
  /** Lồng tiếng thoại theo mã (vd "cs0_1"), có file thì phát, không thì im */
  voice?: (id: string) => void;
  /** Dừng thoại đang phát (khi bỏ qua / kết thúc cutscene) */
  stopVoice?: () => void;
  /** Vừa tông vào vật cao (thùng xe tải, xe buýt...): người văng ngang thay vì bay xuyên về trước */
  crashTall?: boolean;
  /** Đổi cảnh hai bên đường từ `fromZ` trở về phía trước (cảnh kết thường: công viên, không nhà) */
  setRoadBiome?: (biome: 'park', fromZ: number) => void;
  /** Thời tiết hiện tại để phụ đề intro khớp trời nắng / mưa / giông / sương mù */
  weather?: WeatherKind;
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
  /** Bắt đầu từ đúng góc máy hiện tại (nối tiếp menu liền mạch) */
  fromCamera?: boolean;
  /** Mã lồng tiếng riêng (mặc định tự sinh <cutscene>_<số shot>) */
  voice?: string;
}

/** 5 tình huống bị cướp ngẫu nhiên ở cảnh mở đầu */
type Robbery = 'purse' | 'backpack' | 'pipe' | 'dog' | 'phone';
const ROBBERIES: Record<Robbery, { role: FoxRole; speaker: string; intro: string; cry: string; thanks: string }> = {
  purse: {
    role: 'shopkeeper',
    speaker: 'Cô Lan',
    intro: 'Vừa rút tiền xong, cô Lan ôm chặt chiếc ví đỏ đi bộ về nhà...',
    cry: 'Cướp!! Nó giật mất ví tiền của tôi rồi!',
    thanks: 'Ví của tôi đây rồi! Cảm ơn các anh công an nhiều lắm!',
  },
  backpack: {
    role: 'student',
    speaker: 'Sinh viên ĐH Mở',
    intro: 'Tan lớp đêm ở Trường ĐH Mở, cậu sinh viên đeo balo laptop vừa ra cổng vừa nghĩ đồ án...',
    cry: 'Á! Balo của em! Cả đồ án trong đó!',
    thanks: 'Balo đây rồi... đồ án còn nguyên! Em cảm ơn các anh!',
  },
  pipe: {
    role: 'civilian',
    speaker: 'Ông Bảy',
    intro: 'Ông Bảy rít một hơi điếu cày dát vàng, khoe khắp cả phố...',
    cry: 'Trời ơi! Cái điếu cày vàng của tui!!',
    thanks: 'Điếu cày vàng của tui! Về với ông rồi con ơi!',
  },
  dog: {
    role: 'civilian',
    speaker: 'Anh Tú',
    intro: 'Anh Tú dắt "cậu Vàng" đi dạo một vòng sau bữa tối...',
    cry: 'Cậu Vàng ơi!! Nó bắt mất chó của tôi rồi!',
    thanks: 'Cậu Vàng ơi! Tè vô nó luôn hả? Giỏi lắm con!',
  },
  phone: {
    role: 'vendor',
    speaker: 'Chị Hoa',
    intro: 'Chị Hoa vừa đi vừa lướt chiếc điện thoại mới mua...',
    cry: 'Điện thoại của tôi! Cướp! Cướp!',
    thanks: 'Điện thoại còn nguyên! Cảm ơn các chú công an nha!',
  },
};

/** Cao độ mặt đất tại x: trên vỉa hè (ngoài bó vỉa) thì nâng lên, tránh nhân vật / đạo cụ lún xuống lề */
function groundY(x: number): number {
  return Math.abs(x) > ROAD.WIDTH / 2 + ROAD.CURB_WIDTH / 2 ? ROAD.SIDEWALK_HEIGHT : 0;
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
  /** Debug: cho bỏ qua mọi cutscene ngay lập tức */
  debugSkipAny = false;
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
  /** Khuôn viên ĐH Mở TP.HCM sau quầy MPC (cảnh kết) */
  /** Kết ngập nước: ĐH Mở cơ sở Nhà Bè (quầy MPC trong sân trường) */
  private campus: Campus | null = null;
  /** Kết thường: Công viên Phù Đổng */
  private park: Park | null = null;
  private pole: THREE.Group | null = null;
  private stars: THREE.Group | null = null;
  /** Bối cảnh cảnh kết của ván này */
  private endingVariant: 'park' | 'flood' = 'park';
  /** Người xem đang ôm đầu "ABSOLUTE CINEMA" ở cảnh kết */
  private cinemaFan: CharacterInstance | null = null;
  /** Sinh viên đang ăn bánh tráng cuốn bị tên cướp văng trúng */
  private snackStudent: CharacterInstance | null = null;
  private snackRoll: THREE.Group | null = null;
  private crashRider: CharacterInstance | null = null;
  // Đạo cụ cảnh mở đầu / kết thúc mới
  private civBike: CharacterInstance | null = null;
  private readonly victims = new Map<Robbery, CharacterInstance>();
  private dog: THREE.Group | null = null;
  private backpack: THREE.Group | null = null;
  private purse: THREE.Group | null = null;
  private phone: THREE.Group | null = null;
  private thiefActor: CharacterInstance | null = null;
  private voucher: THREE.Mesh | null = null;
  private banhTrang: THREE.Group | null = null;
  /** Món đồ cướp đang giữ (gắn trên xe cướp suốt ván) */
  private stolen: THREE.Object3D | null = null;
  /** Tình huống cướp của ván này (để cảnh kết trả lại đồ cho đúng chủ) */
  private stolenKind: Robbery | null = null;
  private readonly flashEl: HTMLDivElement;
  private readonly camCapPos = new THREE.Vector3();
  private readonly camCapLook = new THREE.Vector3();
  private time = 0;
  /** Cảnh 3D phía sau màn kết quả */
  private tableau: { kind: 'win' | 'lose'; t: number; center: THREE.Vector3; sigh: number } | null = null;
  private winOrigin = new THREE.Vector3();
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
    if (this.trySkip()) {
      // Phím đã dùng để bỏ qua → không cho lan sang Game (tránh vừa bỏ qua vừa tạm dừng)
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  };

  private trySkip(): boolean {
    if (!this.activeId) return false;
    if (!this.debugSkipAny && (!this.canSkip || this.elapsedTotal < CUTSCENE.SKIP_ARM_SEC)) return false;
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

    this.flashEl = document.createElement('div');
    this.flashEl.className = 'cine-flash';
    this.overlay.append(this.flashEl, topBar, bottomBar, this.titleEl, sub, this.skipHintEl);
    container.appendChild(this.overlay);
    window.addEventListener('keydown', this.onSkipKey);
  }

  /** Cutscene mà đường & xe vẫn chạy (Game cập nhật xe mình) */
  get liveWorld(): boolean {
    return this.activeId === 'CSGT_INTRO' || this.activeId === 'CS2' || this.activeId === 'CS3';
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
    // Đứng cạnh quầy (phía máy quay), không bị quầy che
    this.mpcSeller.root.position.set(-1.5, 0, 0.8);
    this.mpcSeller.root.rotation.y = Math.PI + 0.5;
    booth.add(this.mpcSeller.root);
    booth.visible = false;
    scene.add(booth);
    this.mpcBooth = booth;

    // Khuôn viên trường: sinh viên nhìn về chỗ tên cướp nằm (local so với quầy)
    this.campus = makeCampus({ title: 'ĐẠI HỌC MỞ TP.HCM · CƠ SỞ NHÀ BÈ', yardFrom: 0.3 - CUTSCENE.FLOOD_BOOTH_DX });
    scene.add(this.campus.group);
    this.park = makePark();
    scene.add(this.park.group);
    this.pole = makePowerPole();
    this.stars = makeDizzyStars();
    scene.add(this.pole, this.stars);
    this.snackStudent = makeStudent('civilian', 0xf97316);
    this.snackStudent.root.visible = false;
    scene.add(this.snackStudent.root);
    this.snackRoll = makeBanhTrangCuon();

    this.crashRider = CharacterFactory.create('cshs', false);
    this.crashRider.root.visible = false;
    if (this.crashRider.jacketProp) this.crashRider.jacketProp.visible = false;
    scene.add(this.crashRider.root);

    this.civBike = CharacterFactory.create('civilian', true);
    this.civBike.root.visible = false;
    scene.add(this.civBike.root);
    this.thiefActor = CharacterFactory.create('thief', false);
    this.thiefActor.root.visible = false;
    scene.add(this.thiefActor.root);
    this.dog = makeDog();
    this.backpack = makeBackpack();
    this.purse = makePurse();
    this.phone = makePhone();
    this.voucher = makeVoucher();
    this.banhTrang = makeBanhTrang();
    for (const p of [this.dog, this.backpack, this.purse, this.phone, this.voucher, this.banhTrang]) {
      p.visible = false;
      scene.add(p);
    }
  }

  /** Nạn nhân theo tình huống (tạo 1 lần, dùng lại) */
  private victimFor(kind: Robbery, scene: THREE.Scene): CharacterInstance {
    let v = this.victims.get(kind);
    if (!v) {
      v = CharacterFactory.create(ROBBERIES[kind].role, false);
      scene.add(v.root);
      this.victims.set(kind, v);
    }
    return v;
  }

  /** Chọn bối cảnh cảnh kết: 'park' (Công viên Phù Đổng) hoặc 'flood' (đường ngập, ĐH Mở cơ sở Nhà Bè) */
  /** Chọn 1 người xem đứng gần lòng đường nhất, gần chỗ bắt cướp (B) */
  private pickCinemaFan(flood: boolean, B: number): CharacterInstance | null {
    const list = flood ? this.campus?.students : this.park?.students;
    if (!list) return null;
    let best: CharacterInstance | null = null;
    let bestD = Infinity;
    const p = new THREE.Vector3();
    for (const s of list) {
      if (s === this.snackStudent || !s.root.visible) continue;
      s.root.getWorldPosition(p);
      const d = Math.abs(p.z - (B - 13)) + Math.max(0, p.x - this.origin.x - 3) * 1.5;
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  private releaseCinemaFan(): void {
    if (!this.cinemaFan) return;
    stopEmote(this.cinemaFan);
    this.cinemaFan.controller?.play('cheer', { loop: true });
    this.cinemaFan = null;
  }

  setEndingVariant(v: 'park' | 'flood'): void {
    this.endingVariant = v;
  }

  /** Độ lệch X của quầy MPC so với bản kết thường (kết ngập: quầy nằm sâu trong sân trường) */
  private get venueDx(): number {
    return this.endingVariant === 'flood' ? CUTSCENE.FLOOD_BOOTH_DX : 0;
  }

  /** Gỡ món đồ cướp giữ trên xe (gọi khi bắt đầu ván mới) */
  clearStolen(): void {
    if (this.stolen) {
      this.stolen.removeFromParent();
      this.stolen.visible = false;
      this.ctx?.scene.add(this.stolen);
      this.stolen = null;
    }
    this.stolenKind = null;
  }

  // ===== Vệt đèn hậu kéo dài (cảnh trượt ngang) =====
  private trailMesh: THREE.Mesh | null = null;
  private readonly trailPts: THREE.Vector3[] = [];
  private static readonly TRAIL_MAX = 70;

  private startTailTrail(scene: THREE.Scene): void {
    this.trailPts.length = 0;
    if (!this.trailMesh) {
      const n = CutsceneSystem.TRAIL_MAX;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 2 * 4), 4));
      const idx: number[] = [];
      for (let i = 0; i < n - 1; i++) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      geo.setIndex(idx);
      const mat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      this.trailMesh = new THREE.Mesh(geo, mat);
      this.trailMesh.frustumCulled = false;
      scene.add(this.trailMesh);
    }
    this.trailMesh.geometry.setDrawRange(0, 0);
    this.trailMesh.visible = true;
  }

  private pushTailTrail(x: number, y: number, z: number): void {
    const mesh = this.trailMesh;
    if (!mesh) return;
    this.trailPts.unshift(new THREE.Vector3(x, y, z));
    if (this.trailPts.length > CutsceneSystem.TRAIL_MAX) this.trailPts.length = CutsceneSystem.TRAIL_MAX;
    const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    const n = this.trailPts.length;
    for (let i = 0; i < n; i++) {
      const p = this.trailPts[i];
      const k = 1 - i / CutsceneSystem.TRAIL_MAX; // đầu vệt sáng nhất
      const h = 0.07 + 0.05 * k;
      pos.setXYZ(i * 2, p.x, p.y + h, p.z);
      pos.setXYZ(i * 2 + 1, p.x, p.y - h, p.z);
      for (const v of [i * 2, i * 2 + 1]) col.setXYZW(v, 1, 0.12 + 0.2 * k, 0.08, k * k);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    mesh.geometry.setDrawRange(0, Math.max(0, (n - 1) * 6));
  }

  private stopTailTrail(): void {
    this.trailPts.length = 0;
    if (this.trailMesh) this.trailMesh.visible = false;
  }

  /** Chớp trắng toàn màn hình */
  private flash(): void {
    this.flashEl.classList.remove('go');
    void this.flashEl.offsetWidth;
    this.flashEl.classList.add('go');
  }

  private hideProps(): void {
    this.releaseCinemaFan();
    if (this.pedestrian) this.pedestrian.root.visible = false;
    if (this.bystander) this.bystander.root.visible = false;
    if (this.purseMesh) this.purseMesh.visible = false;
    if (this.backupPolice) this.backupPolice.root.visible = false;
    if (this.mpcBooth) this.mpcBooth.visible = false;
    if (this.campus) this.campus.group.visible = false;
    if (this.park) this.park.group.visible = false;
    if (this.pole) this.pole.visible = false;
    if (this.stars) this.stars.visible = false;
    if (this.snackStudent) this.snackStudent.root.visible = false;
    if (this.snackRoll) {
      this.snackRoll.removeFromParent();
      this.snackRoll.visible = false;
    }
    if (this.crashRider) this.crashRider.root.visible = false;
    if (this.civBike) this.civBike.root.visible = false;
    if (this.thiefActor) this.thiefActor.root.visible = false;
    for (const v of this.victims.values()) v.root.visible = false;
    for (const p of [this.dog, this.voucher, this.banhTrang]) if (p && p !== this.stolen) p.visible = false;
    for (const p of [this.backpack, this.purse, this.phone]) if (p && p !== this.stolen) p.visible = false;
  }

  play(id: CutsceneId, ctx: CutsceneContext, onComplete: () => void): void {
    this.cancelAll();
    this.initProps(ctx.scene);

    this.activeId = id;
    this.ctx = ctx;
    this.onComplete = onComplete;
    this.canSkip = id === 'CSGT_INTRO' ? true : Storage.canSkipCutscene();
    this.origin.set(ctx.player.x, 0, ctx.player.z);
    this.stopTableau();
    // Chậm lại cho kịp đọc: mỗi shot tối thiểu đủ thời gian đọc phụ đề (shot slow-motion giữ nguyên)
    this.shots = this.buildShots(id, ctx).map((raw) => ({ ...raw, subtitle: adaptLineForTime(raw.subtitle, ctx.weather) })).map((sh) =>
      sh.slowmo
        ? sh
        : { ...sh, duration: Math.max(sh.duration * CUTSCENE.PACE, sh.subtitle.length / CUTSCENE.READ_CHARS_PER_SEC + CUTSCENE.READ_PAD_SEC) },
    );
    this.shotIndex = 0;
    this.shotTime = 0;
    this.elapsedTotal = 0;

    this.skipHintEl.classList.toggle('hidden', !this.canSkip && !this.debugSkipAny);
    this.skipHintEl.classList.remove('armed');
    this.overlay.classList.remove('hidden');
    // Kích hoạt animation letterbox trượt vào
    void this.overlay.offsetWidth;
    this.overlay.classList.add('show');
    this.enterShot(this.shots[0]);
  }

  private enterShot(shot: Shot | undefined): void {
    if (!shot) return;
    // Cảnh mới bắt đầu: xoá tiêu đề còn sót của cảnh trước (vd. "NGÃ XE!" khi chơi lại)
    if (shot === this.shots[0] && !shot.title) {
      this.titleEl.classList.remove('pop');
      this.titleEl.textContent = '';
    }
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
    if (this.activeId) this.ctx?.voice?.(shot.voice ?? `${this.activeId.toLowerCase()}_${this.shotIndex + 1}`);
    if (shot.fromCamera && this.ctx) {
      const cam = this.ctx.camera;
      this.camCapPos.copy(cam.position);
      const dir = new THREE.Vector3();
      cam.getWorldDirection(dir);
      this.camCapLook.copy(cam.position).addScaledVector(dir, 12);
    }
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
    this.updateCampus(dt);
    if (this.crashRider?.root.visible) this.crashRider.controller?.update(dt, 0, 0);
    if (this.thiefActor?.root.visible) this.thiefActor.controller?.update(dt, 0, 0);
    for (const v of this.victims.values()) if (v.root.visible) v.controller?.update(dt, 0, 0);
    this.time += dt;
    this.ctx.menu?.animate(dt, this.ctx.fx);
    // Nhân vật chính & cướp vẫn cử động trong cutscene (không bị đứng hình ở tư thế cũ)
    if (!this.liveWorld) this.ctx.player.animateOnly(dt, 0);

    const base = this.getAnchor(shot.anchor, this.tmpA);
    const lookBase = this.getAnchor(shot.lookAnchor ?? shot.anchor, this.tmpB);

    if (shot.orbit) {
      const a = THREE.MathUtils.lerp(shot.orbit.a0, shot.orbit.a1, e);
      // Quay về phía giữa đường (không vòng ra phía nhà)
      const side = base.x > 0.3 ? -1 : 1;
      this.tmpPos.set(
        base.x + side * Math.sin(a) * shot.orbit.radius,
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
    this.tmpPos.x = THREE.MathUtils.clamp(this.tmpPos.x, -maxX, maxX);
    this.tmpPos.y = Math.max(0.4, this.tmpPos.y);

    this.tmpLook.set(
      lookBase.x + THREE.MathUtils.lerp(shot.fromLook[0], shot.toLook[0], e),
      lookBase.y * 0.5 + THREE.MathUtils.lerp(shot.fromLook[1], shot.toLook[1], e),
      lookBase.z + THREE.MathUtils.lerp(shot.fromLook[2], shot.toLook[2], e),
    );
    // Nối tiếp từ góc máy menu: nội suy từ góc đã chụp tới điểm đích của shot
    if (shot.fromCamera) {
      const toPos = new THREE.Vector3(base.x + shot.toPos[0], base.y * 0.5 + shot.toPos[1], base.z + shot.toPos[2]);
      const toLook = new THREE.Vector3(lookBase.x + shot.toLook[0], lookBase.y * 0.5 + shot.toLook[1], lookBase.z + shot.toLook[2]);
      // Góc cũ ở quá xa (bấm chơi lại sau khi ngã) → nhảy thẳng tới góc đích, không tua máy qua vùng chưa dựng
      if (this.camCapPos.distanceTo(toPos) > CUTSCENE.FROM_CAMERA_MAX_DIST) {
        this.camCapPos.copy(toPos);
        this.camCapLook.copy(toLook);
      }
      this.tmpPos.lerpVectors(this.camCapPos, toPos, e);
      this.tmpLook.lerpVectors(this.camCapLook, toLook, e);
    }

    const fov0 = shot.fromFov ?? CAMERA.FOV;
    const fov1 = shot.toFov ?? fov0;
    this.applyFov(camera, THREE.MathUtils.lerp(fov0, fov1, e));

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
    this.stopTableau();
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

    switch (id) {
      case 'CS0': {
        return this.buildOpening(c);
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
        // Hai xe tiếp tục chạy mượt trên đường trống, áp sát song song nhìn nhau rồi cướp rồ ga sang Phase 2
        const side = player.x > 0.3 ? -1 : 1;
        const sideX = THREE.MathUtils.clamp(player.x + side * 1.9, -ROAD.LANE_WIDTH, ROAD.LANE_WIDTH);
        const startThiefX = thief.worldX;
        const startGap = Math.max(4, Math.min(28, player.z - thief.worldZ));
        const endGap = PHASE_2.THIEF_VISUAL_MIN;

        this.finalize = () => {
          if (player.character) player.character.foxGroup.rotation.y = Math.PI;
          thief.visualRoot.rotation.set(0, 0, 0);
          thief.placeAt(THREE.MathUtils.clamp(thief.worldX, -ROAD.LANE_WIDTH, ROAD.LANE_WIDTH), player.z - endGap);
        };

        return [
          {
            duration: 1.5,
            speaker: 'CSHS Tổ 141',
            subtitle: 'Bắt kịp rồi! Dừng xe lại ngay!',
            anchor: 'player',
            fromPos: [side * 3.3, 1.55, -5.0],
            toPos: [side * 2.7, 1.45, -2.4],
            fromLook: [side * 0.85, 1.05, -1.6],
            toLook: [side * 0.9, 1.05, -0.9],
            fromFov: 44,
            toFov: 38,
            ease: 'inOut',
            onEnter: () => {
              c.sfx?.('whoosh');
              c.sfx?.('rev');
              thief.character?.controller?.playOnce('ride_look_back', 'ride_idle');
            },
            onUpdate: (t, dt) => {
              const e = EASE.out(t);
              const tx = THREE.MathUtils.lerp(startThiefX, sideX, e);
              const gap = THREE.MathUtils.lerp(startGap, 1.9, e);
              thief.placeAt(tx, player.z - gap);
              thief.animateOnly(dt, 26);
              // Hai con cáo nghiêng đầu/thân nhìn nhau khi chạy song song
              thief.visualRoot.rotation.y = -side * 0.22 * e;
              if (player.character) {
                player.character.foxGroup.rotation.y = Math.PI + side * 0.34 * e;
              }
            },
          },
          {
            duration: 1.6,
            speaker: 'Tên cướp',
            subtitle: 'Liều mạng ghê! Thử né bom, phóng lợn với đinh của tao xem!',
            anchor: 'thief',
            fromPos: [-side * 2.2, 1.5, 3.6],
            toPos: [side * 2.1, 1.7, 4.3],
            fromLook: [0, 1.0, 0],
            toLook: [-side * 0.3, 1.0, 0.4],
            fromFov: 42,
            toFov: 48,
            ease: 'inOut',
            onEnter: () => {
              thief.playThrow();
              c.sfx?.('laugh');
              c.sfx?.('rev');
              c.fx?.smokePuff(thief.worldX, 0.25, thief.worldZ + 0.9, 10, 0xcbd5e1, 0.65, 1.2);
            },
            onUpdate: (t, dt) => {
              const e = EASE.inOut(t);
              const tx = THREE.MathUtils.lerp(sideX, 0, e * 0.6);
              const gap = THREE.MathUtils.lerp(1.9, 11.5, e);
              thief.placeAt(tx, player.z - gap);
              thief.animateOnly(dt, 30);
              thief.visualRoot.rotation.y = THREE.MathUtils.lerp(-side * 0.22, 0, e);
              if (player.character) {
                player.character.foxGroup.rotation.y = Math.PI + side * 0.34 * (1 - e * 0.5);
              }
              if (Math.random() < 0.35) {
                c.fx?.smokePuff(thief.worldX, 0.25, thief.worldZ + 0.9, 2, 0xcbd5e1, 0.5, 1.0);
              }
            },
          },
          {
            duration: 1.3,
            subtitle: 'Bám sát 60 giây — né toàn bộ đồ cướp ném!',
            anchor: 'player',
            fromPos: [side * 2.3, 2.6, 4.6],
            toPos: [0, CAMERA.PHASE2_OFFSET_Y, CAMERA.PHASE2_OFFSET_Z],
            fromLook: [0, 1.0, -9],
            toLook: [0, CAMERA.LOOK_AT_Y, CAMERA.PHASE2_LOOK_AHEAD_Z],
            fromFov: 50,
            toFov: CAMERA.FOV,
            ease: 'out',
            onUpdate: (t, dt) => {
              const e = EASE.out(t);
              const tx = THREE.MathUtils.lerp(sideX * 0.4, 0, e);
              const gap = THREE.MathUtils.lerp(11.5, endGap, e);
              thief.placeAt(tx, player.z - gap);
              thief.animateOnly(dt, 32);
              if (player.character) {
                player.character.foxGroup.rotation.y = Math.PI + side * 0.17 * (1 - e);
              }
            },
          },
        ];
      }

      case 'CS3': {
        // Cướp hết đồ ném → 2 xe áp sát chạy song song, CSHS rút gậy baton (thế giới vẫn chạy)
        const sx = PHASE3_SIDE_X;
        const startX = thief.worldX;
        const startGap = Math.max(4, Math.min(30, player.z - thief.worldZ));
        this.finalize = () => {
          if (player.character) player.character.foxGroup.rotation.y = Math.PI;
          thief.visualRoot.rotation.set(0, 0, 0);
          thief.placeAt(sx, player.z - 1.5);
        };
        const look = (e: number): void => {
          thief.visualRoot.rotation.y = -0.25 * e;
          if (player.character) player.character.foxGroup.rotation.y = Math.PI + 0.32 * e;
        };
        return [
          {
            duration: 1.7,
            speaker: 'Tên cướp',
            subtitle: 'Chết tiệt — hết sạch đồ ném rồi!',
            anchor: 'thief',
            fromPos: [-1.9, 1.5, -4.4],
            toPos: [-1.3, 1.6, -3.3],
            fromLook: [0, 1.0, 0],
            toLook: [0, 1.0, 1.6],
            fromFov: 44,
            toFov: 48,
            onEnter: () => {
              c.sfx?.('whoosh');
              player.centerForPhase3();
              thief.character?.controller?.playOnce('ride_look_back', 'ride_idle');
            },
            onUpdate: (t, dt) => {
              const e = EASE.inOut(t);
              thief.placeAt(THREE.MathUtils.lerp(startX, sx, e), player.z - THREE.MathUtils.lerp(startGap, 7, e));
              thief.animateOnly(dt, 24);
            },
          },
          {
            duration: 1.6,
            speaker: 'CSHS Tổ 141',
            subtitle: 'Áp sát! Hết đường chạy rồi!',
            anchor: 'player',
            fromPos: [-2.6, 1.1, 2.2],
            toPos: [-2.3, 1.3, -0.8],
            fromLook: [1.0, 1.0, -3],
            toLook: [1.2, 1.1, -1.2],
            fromFov: 46,
            toFov: 40,
            onEnter: () => c.sfx?.('rev'),
            onUpdate: (t, dt) => {
              const e = EASE.out(t);
              thief.placeAt(sx, player.z - THREE.MathUtils.lerp(7, 1.5, e));
              thief.animateOnly(dt, 24);
              look(e);
            },
          },
          {
            duration: 1.5,
            speaker: 'CSHS Tổ 141',
            subtitle: 'Nhận lấy!',
            anchor: 'player',
            fromPos: [-1.5, 1.7, -3.4],
            toPos: [-0.8, 1.8, -3.8],
            fromLook: [0.7, 1.1, 0],
            toLook: [0.9, 1.1, -0.6],
            fromFov: 44,
            toFov: 38,
            onEnter: () => player.setBatonOut(true),
            onUpdate: (t, dt) => {
              thief.placeAt(sx, player.z - 1.5);
              thief.animateOnly(dt, 24);
              look(1);
              if (t >= 0.45 && t - dt / 1.5 < 0.45) {
                player.swingBaton();
                thief.takeHit();
                c.sfx?.('baton');
                c.shake?.(0.12);
                c.fx?.sparks(thief.worldX - 0.3, 1.3, thief.worldZ, 10, 0, 0xfff3a0);
              }
            },
          },
          {
            duration: 1.2,
            subtitle: 'CHẠM LIÊN TỤC ĐỂ ĐÁNH CƯỚP!',
            anchor: 'player',
            fromPos: [-1.8, 2.3, 3.2],
            toPos: [0, CAMERA.PHASE3_OFFSET_Y, CAMERA.PHASE3_OFFSET_Z],
            fromLook: [0.6, 1.0, -6],
            toLook: [0, CAMERA.LOOK_AT_Y, CAMERA.PHASE3_LOOK_AHEAD_Z],
            fromFov: 50,
            toFov: CAMERA.FOV,
            ease: 'out',
            onUpdate: (t, dt) => {
              thief.placeAt(sx, player.z - 1.5);
              thief.animateOnly(dt, 24);
              look(1 - EASE.out(t));
            },
          },
        ];
      }

      case 'CS4': {
        return this.buildEnding(c);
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
              // Chỉ tia lửa + bụi (không văng mảnh khối vuông)
              c.fx?.sparks(startX, 0.6, startZ - 0.6, 24, -1);
              c.fx?.money(startX, 1.0, startZ, 22);
              c.fx?.dust(startX, 0.2, startZ, 8);
              // Ẩn cáo ngồi trên xe để chỉ thấy đúng 1 chiến sĩ văng khỏi xe
              if (player.character) player.character.foxGroup.visible = false;
              if (rider) {
                rider.root.visible = true;
                rider.root.position.set(startX, 0.9, startZ);
                rider.root.rotation.set(0, 0, 0);
                rider.controller?.play('FacePlant', { loop: false });
              }
            },
            onUpdate: (t) => {
              // Xe máy nghiêng ngã sang một bên, trượt tóe lửa trên mặt đường
              player.group.rotation.z = THREE.MathUtils.lerp(0, 1.35, t);
              if (t > 0.15 && Math.random() < 0.7) c.fx?.sparks(startX + 0.4, 0.15, startZ - t * 1.2, 4, -1);
              player.group.rotation.y = THREE.MathUtils.lerp(0, 0.45, t);
              // Chiến sĩ văng parabol về phía trước rồi trượt đất;
              // tông vật cao (thùng xe tải) thì bật ngang sang làn bên + dội lùi, không xuyên qua thùng
              if (rider && c.crashTall) {
                const side = startX > 0.5 ? -1 : 1;
                rider.root.position.set(
                  startX + side * t * 2.6,
                  Math.max(0.15, 0.9 + Math.sin(t * Math.PI) * 1.1 - t * 0.75),
                  startZ + t * 0.8,
                );
                rider.root.rotation.set(0, side * 1.2 * t, side * -1.1 * t);
              } else if (rider) {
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
            // Máy quay từ trên cao chúc xuống tên cướp (giữa lòng đường, không bị cây / nhà che)
            anchor: 'thief',
            lookAnchor: 'thief',
            fromPos: [0, 14, 7],
            toPos: [0, 10, 4.5],
            fromLook: [0, 0.6, -1.5],
            toLook: [0, 0.6, -2.5],
            fromFov: 50,
            toFov: 42,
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

  /**
   * CẢNH MỞ ĐẦU (nối tiếp góc máy menu):
   * giữ góc vài giây, 1 xe máy vụt ngang → nạn nhân (1 trong 5 tình huống) → cướp giật & phóng đi
   * → CSHS từ đồn chạy ra leo lên xe → lấy đà rẽ ra đường chính truy đuổi.
   */
  private buildOpening(c: CutsceneContext): Shot[] {
    const { player, thief, menu } = c;
    const kinds = Object.keys(ROBBERIES) as Robbery[];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const info = ROBBERIES[kind];
    this.clearStolen();

    const L = -(ROAD.WIDTH / 2 + ROAD.CURB_WIDTH + 1.4); // giữa vỉa hè trái
    const curbX = -(ROAD.WIDTH / 2 - 0.6); // cướp áp sát mép đường
    const bike = menu?.bikeSpot ?? new THREE.Vector3(2.3, 0, 15);
    const door = menu?.doorSpot ?? new THREE.Vector3(5.8, 0, 16);
    const runner = this.crashRider;

    // Nạn nhân + món đồ
    const isPipe = kind === 'pipe' && !!menu?.oldMan && !!menu.pipe;
    const victim = isPipe ? (menu?.oldMan ?? null) : this.victimFor(kind, c.scene);
    const item: THREE.Object3D | null =
      kind === 'purse' ? this.purse : kind === 'backpack' ? this.backpack : kind === 'phone' ? this.phone : kind === 'dog' ? this.dog : (menu?.pipe ?? null);
    const walkZ0 = isPipe ? -4.3 : -0.5;
    const walkZ1 = isPipe ? -4.3 : -4.6;
    const victimAt = (z: number): void => {
      // Đi sát mép vỉa hè (phía đường) để không đè lên ông chú điếu cày / bàn trà đá đứng trong vỉa hè
      if (victim && !isPipe) victim.root.position.set(L + 1.0, ROAD.SIDEWALK_HEIGHT, z);
      if (kind === 'dog' && this.dog) this.dog.position.set(L + 1.0, ROAD.SIDEWALK_HEIGHT, z - 0.9);
    };
    let grabbed = false;
    const grab = (quiet = false): void => {
      if (grabbed || !item) return;
      grabbed = true;
      this.stolenKind = kind;
      // Món đồ bay sang xe cướp (giữ vị trí thế giới rồi đặt vào sau yên)
      const worn = kind === 'backpack' ? victim?.foxGroup.getObjectByName(WORN_BACKPACK_NODE) : undefined;
      if (worn) worn.visible = false;
      thief.visualRoot.attach(item);
      item.position.set(0.28, kind === 'dog' ? 0.95 : 1.15, 0.45);
      item.rotation.set(0, 0, 0);
      item.scale.setScalar(1);
      item.visible = true;
      this.stolen = item;
      if (kind === 'dog') setDogClip(item, 'Sit', 0);
      if (quiet) return;
      if (kind === 'dog') c.sfx?.('bark'); // cậu Vàng bị bế đi: sủa ầm lên
      victim?.controller?.playOnce('Stumble', 'Call');
      c.sfx?.('whoosh');
      c.shake?.(0.15);
      c.fx?.dust(L + 0.6, 0.2, thief.worldZ, 6);
    };

    this.finalize = () => {
      this.stopTailTrail();
      player.visualOverride = false;
      player.group.visible = true;
      player.restoreVisual();
      thief.placeAt(0, this.origin.z - 58);
      if (victim && !isPipe) victim.root.visible = false;
      grab(true); // bỏ qua cảnh thì cướp vẫn mang theo món đồ
    };

    const thiefX = curbX;
    return [
      {
        // 0. Giữ góc máy menu, 1 xe máy vụt ngang khung hình
        duration: 2.2,
        fromCamera: true,
        voice: 'cs0_intro',
        subtitle: '23 giờ. Phố đêm vẫn tấp nập xe cộ...',
        anchor: 'world',
        fromPos: [0, 0, 0],
        toPos: [-1.4, 1.5, 3.2],
        fromLook: [0, 0, 0],
        toLook: [L, 1.1, -3],
        fromFov: 50,
        toFov: 48,
        ease: 'inOut',
        onEnter: () => {
          menu?.setActorsVisible(true);
          player.visualOverride = true;
          player.group.position.copy(bike);
          player.group.rotation.set(0, 0, 0);
          if (player.character) player.character.foxGroup.visible = false;
          thief.placeAt(thiefX, 30);
          if (victim) {
            victim.root.visible = true;
            if (!isPipe) {
              victim.root.rotation.y = headingFor(0, -1);
              victim.controller?.play(kind === 'phone' ? 'Call' : 'Walk', { loop: true });
            }
          }
          // Sinh viên OU đeo sẵn balo trên lưng (phụ kiện model): giật thì ẩn balo trên lưng, hiện balo rời
          const worn = kind === 'backpack' ? victim?.foxGroup.getObjectByName(WORN_BACKPACK_NODE) : undefined;
          if (worn) worn.visible = true;
          if (item && !isPipe) {
            item.visible = !worn;
            if (worn) {
              // balo rời chờ sẵn, chỉ hiện khi bị giật
            } else if (kind === 'backpack' && victim) {
              const chest = victim.foxGroup.getObjectByName('chest') ?? victim.foxGroup;
              const sc = new THREE.Vector3();
              victim.root.updateMatrixWorld(true);
              chest.getWorldScale(sc);
              item.scale.setScalar(1 / Math.max(0.0001, sc.x));
              item.position.set(0, 0, 0.18 / Math.max(0.0001, sc.x));
              chest.add(item);
            } else if (kind !== 'dog' && victim) {
              victim.root.updateMatrixWorld(true);
              attachToHand(victim.foxGroup, item);
            }
          }
          victimAt(walkZ0);
          if (this.civBike) {
            this.civBike.root.visible = true;
            this.civBike.controller?.play('ride_idle');
          }
          c.sfx?.('rev');
        },
        onUpdate: (t, dt) => {
          // Xe máy người dân vụt qua sát máy quay
          if (this.civBike) {
            const cam = c.camera.position;
            const x = THREE.MathUtils.clamp(cam.x * 0.6, -2.2, 2.2);
            this.civBike.root.position.set(x, 0, cam.z + 10 - t * 48);
            this.civBike.controller?.update(dt, 22, 0);
            CharacterFactory.spinWheels(this.civBike, 22, dt);
            if (t > 0.35 && t < 0.37) c.sfx?.('whoosh');
          }
          if (kind === 'dog' && this.dog) animateDog(this.dog, this.time, 1);
        },
      },
      {
        // 1. Giới thiệu nạn nhân
        duration: 2.6,
        title: 'CHIẾN DỊCH 141',
        speaker: info.speaker,
        voice: `cs0_${kind}_1`,
        subtitle: info.intro,
        anchor: 'world',
        fromPos: [-1.4, 1.5, 3.2],
        toPos: [-2.0, 1.25, 0.6],
        fromLook: [L, 1.1, -3],
        toLook: [L, 1.0, -4.5],
        fromFov: 48,
        toFov: 40,
        ease: 'inOut',
        onEnter: () => {
          // Cướp bắt đầu phóng tới: dẹp xe cộ trang trí của phố (tránh cảnh xe cướp đi xuyên qua xe khác)
          menu?.clearTraffic();
          if (this.civBike) this.civBike.root.visible = false;
          thief.placeAt(thiefX, 24);
        },
        onUpdate: (t) => {
          victimAt(THREE.MathUtils.lerp(walkZ0, (walkZ0 + walkZ1) / 2, t));
          if (kind === 'dog' && this.dog) animateDog(this.dog, this.time, 1);
        },
      },
      {
        // 2. Cướp áp sát giật đồ (slow-motion lúc giật)
        duration: 2.6,
        slowmo: [0.35, 1],
        speaker: info.speaker,
        voice: `cs0_${kind}_2`,
        subtitle: info.cry,
        anchor: 'world',
        fromPos: [-1.6, 0.7, -9.5],
        toPos: [-1.2, 0.9, -10.5],
        fromLook: [L + 0.6, 1.0, walkZ1 + 1],
        toLook: [curbX, 1.0, walkZ1 - 3],
        fromFov: 44,
        toFov: 50,
        ease: 'out',
        onEnter: () => {
          c.sfx?.('rev');
          thief.character?.controller?.play('ride_idle');
        },
        onUpdate: (t, dt) => {
          const tz = THREE.MathUtils.lerp(walkZ1 + 9, walkZ1 - 12, t);
          thief.placeAt(thiefX, tz);
          thief.animateOnly(dt, 18);
          if (!grabbed) victimAt(THREE.MathUtils.lerp((walkZ0 + walkZ1) / 2, walkZ1, Math.min(1, t * 2)));
          if (t > 0.43) grab();
          if (kind === 'dog' && this.dog && !grabbed) animateDog(this.dog, this.time, 1);
        },
      },
      {
        // 3. Cướp rồ ga bỏ chạy, quay lại cười
        duration: 2.0,
        speaker: 'Tên cướp',
        voice: 'cs0_thief',
        subtitle: 'Haha! Ngon rồi, chạy thôi!',
        anchor: 'thief',
        fromPos: [1.4, 1.0, -4.5],
        toPos: [2.0, 1.6, -7.5],
        fromLook: [0, 1.0, 0],
        toLook: [0, 1.1, 0],
        fromFov: 46,
        toFov: 54,
        ease: 'out',
        onEnter: () => {
          c.sfx?.('laugh');
          if (kind === 'dog') window.setTimeout(() => c.sfx?.('bark'), 450);
          thief.character?.controller?.playOnce('ride_look_back', 'ride_idle');
        },
        onUpdate: (t, dt) => {
          thief.placeAt(THREE.MathUtils.lerp(thiefX, 0, t), THREE.MathUtils.lerp(walkZ1 - 12, walkZ1 - 52, t * t));
          thief.animateOnly(dt, 26);
        },
      },
      {
        // 4. CSHS từ đồn công an chạy ra, leo lên xe
        duration: 2.6,
        title: 'TỔ 141 XUẤT KÍCH',
        speaker: 'CSHS Tổ 141',
        voice: 'cs0_police',
        subtitle: 'Có cướp! Tổ 141 xuất kích!',
        anchor: 'world',
        fromPos: [-1.2, 1.4, door.z - 6],
        toPos: [-0.6, 1.7, door.z - 4.4],
        fromLook: [door.x - 1, 1.1, door.z],
        toLook: [bike.x, 0.9, bike.z],
        fromFov: 46,
        toFov: 44,
        onEnter: () => {
          c.sfx?.('siren');
          if (victim && !isPipe) victim.root.visible = false;
          if (runner) {
            runner.root.visible = true;
            runner.root.position.set(door.x, 0, door.z);
            runner.root.rotation.y = headingFor(bike.x - door.x, bike.z - door.z);
            runner.controller?.play('run', { loop: true });
          }
        },
        onUpdate: (t) => {
          if (!runner) return;
          if (t < 0.7) {
            const k = t / 0.7;
            runner.root.position.set(
              THREE.MathUtils.lerp(door.x, bike.x + 0.4, k),
              Math.sin(k * Math.PI) * 0.12,
              THREE.MathUtils.lerp(door.z, bike.z, k),
            );
          } else if (runner.root.visible) {
            // Nhảy lên yên: ẩn người chạy, hiện cáo ngồi trên xe
            runner.root.visible = false;
            if (player.character) player.character.foxGroup.visible = true;
            c.sfx?.('rev');
          }
        },
      },
      {
        // 5. Lấy đà rẽ ra đường chính (tăng tốc dần, nghiêng xe khi rẽ)
        duration: 2.8,
        voice: 'cs0_chase',
        subtitle: 'Rồ ga lao ra đường lớn, bám theo tên cướp!',
        anchor: 'world',
        fromPos: [bike.x + 1.8, 1.3, bike.z + 5],
        toPos: [0, CAMERA.OFFSET_Y, CAMERA.OFFSET_Z],
        fromLook: [bike.x, 1.0, bike.z - 4],
        toLook: [0, CAMERA.LOOK_AT_Y, CAMERA.LOOK_AHEAD_Z],
        fromFov: 50,
        toFov: CAMERA.FOV,
        ease: 'inOut',
        onUpdate: (t, dt) => {
          // Có đà: quãng đường ~ t² (tăng tốc từ 0), rẽ chữ S từ lề vào làn giữa
          const e = t * t;
          const z = THREE.MathUtils.lerp(bike.z, 0, e);
          const k = THREE.MathUtils.smoothstep(t, 0.12, 0.85);
          const x = THREE.MathUtils.lerp(bike.x, 0, k);
          const dz = -2 * t * bike.z + 0.0001;
          const dx = -bike.x * (k * (1 - k) * 6) * (1 / 0.73);
          const yaw = Math.atan2(-dx, -dz) * 0.5;
          player.group.position.set(x, 0, z);
          player.group.rotation.set(0, THREE.MathUtils.clamp(yaw, -0.5, 0.5), THREE.MathUtils.clamp(-yaw * 0.7, -0.35, 0.35));
          player.animateOnly(dt, 4 + 22 * t);
          if (Math.random() < 0.3 && t < 0.5) c.fx?.dust(x, 0.1, z + 0.8, 1);
        },
      },
    ];
  }

  /**
   * Trả lại đồ: chủ món đồ chạy tới nhặt lại. Chó thì chạy tới tè vào tên cướp đang nằm rồi mới về với chủ.
   */
  private buildReturnShot(
    c: CutsceneContext,
    B: number,
    loot: THREE.Object3D | null,
    kind: Robbery | null,
    rest: { x: number; z: number },
    crookAt: { x: number; z: number },
  ): Shot[] {
    if (!loot || !kind) return [];
    const info = ROBBERIES[kind];
    const owner = this.victimFor(kind, c.scene);
    const lerp = THREE.MathUtils.lerp;
    const clamp01 = (v: number): number => THREE.MathUtils.clamp(v, 0, 1);
    const isDog = kind === 'dog';
    const FROM = { x: 4.7, z: B - 2.5 };
    const MEET = { x: rest.x + 0.5, z: rest.z + 1.0 };
    const PEE = { x: crookAt.x + 0.75, z: crookAt.z + 0.35 };
    let picked = false;
    let cheered = false;
    return [
      {
        duration: isDog ? 4.2 : 3.2,
        speaker: isDog ? undefined : info.speaker,
        subtitle: isDog ? ENDING_LINES.dogRevenge.text : info.thanks,
        anchor: 'world',
        fromPos: [-0.6, 1.5, -18.6],
        toPos: [0.2, 1.2, -20.4],
        fromLook: [3.3, 0.6, -23.6],
        toLook: [3.3, 0.5, -24.4],
        fromFov: 46,
        toFov: 40,
        ease: 'inOut',
        onEnter: () => {
          owner.root.visible = true;
          owner.root.position.set(FROM.x, 0, FROM.z);
          owner.root.rotation.set(0, headingFor(MEET.x - FROM.x, MEET.z - FROM.z), 0);
          owner.controller?.play('run', { loop: true });
          loot.visible = true;
          loot.position.set(rest.x, 0, rest.z);
        },
        onUpdate: (t, dt) => {
          // Chủ chạy tới chỗ hẹn (35% đầu shot); bám mặt vỉa hè khi đứng trên lề
          const k = clamp01(t / 0.35);
          owner.root.position.set(lerp(FROM.x, MEET.x, k), 0, lerp(FROM.z, MEET.z, k));
          owner.root.position.y = groundY(owner.root.position.x);
          if (loot.parent === c.scene) loot.position.y = groundY(loot.position.x);
          if (!isDog) {
            if (k >= 1 && !picked) {
              picked = true;
              owner.controller?.play('Cheer', { loop: true });
              const worn = owner.foxGroup.getObjectByName(WORN_BACKPACK_NODE);
              if (worn) {
                // Balo đeo lại lên lưng
                worn.visible = true;
                loot.visible = false;
              } else {
                owner.root.updateMatrixWorld(true);
                loot.rotation.set(0, 0, 0);
                loot.scale.setScalar(1);
                attachToHand(owner.foxGroup, loot);
              }
            }
            return;
          }
          // Chó: chạy tới tên cướp → nhấc chân tè → chạy về chủ, vẫy đuôi
          const a = clamp01(t / 0.18);
          const back = clamp01((t - 0.62) / 0.2);
          if (t < 0.18) {
            loot.position.set(lerp(rest.x, PEE.x, a), 0, lerp(rest.z, PEE.z, a));
            loot.rotation.set(0, headingFor(PEE.x - rest.x, PEE.z - rest.z), 0);
            animateDog(loot, this.time, 3);
          } else if (t < 0.62) {
            // Đứng 3 chân: nhấc chân sau trái dạng ngang về phía tên cướp, người hơi ngả sang bên kia
            const lift = clamp01((t - 0.18) / 0.06) * (1 - clamp01((t - 0.57) / 0.05));
            loot.position.set(PEE.x, 0, PEE.z);
            loot.rotation.set(0, headingFor(0, -1), -0.07 * lift);
            const paw = poseDogPee(loot, this.time, lift, this.tmpA);
            if (lift > 0.8 && Math.random() < 0.8) c.fx?.sparks(paw.x - 0.08, paw.y - 0.05, paw.z, 1, 0, 0xfde047);
            if (t - dt < 0.2 && t >= 0.2) c.sfx?.('bark');
          } else {
            loot.position.set(lerp(PEE.x, MEET.x - 0.6, back), 0, lerp(PEE.z, MEET.z - 0.4, back));
            loot.rotation.set(0, back < 1 ? headingFor(MEET.x - PEE.x, MEET.z - PEE.z) : headingFor(0.5, 0.6), 0);
            animateDog(loot, this.time, back < 1 ? 3 : 0);
            if (back >= 1 && !cheered) {
              cheered = true;
              c.sfx?.('bark');
            }
          }
          if (k >= 1 && !picked) {
            picked = true;
            owner.controller?.play('Cheer', { loop: true });
          }
        },
      },
      ...(isDog
        ? [
            {
              duration: 1.8,
              speaker: info.speaker,
              subtitle: info.thanks,
              anchor: 'world' as const,
              fromPos: [MEET.x - 2.2, 1.2, MEET.z + 2.4 - this.origin.z] as V3,
              toPos: [MEET.x - 1.6, 1.0, MEET.z + 1.8 - this.origin.z] as V3,
              fromLook: [MEET.x, 0.8, MEET.z - this.origin.z] as V3,
              toLook: [MEET.x - 0.3, 0.5, MEET.z - 0.4 - this.origin.z] as V3,
              fromFov: 40,
              toFov: 36,
              onUpdate: () => animateDog(loot, this.time, 0),
            },
          ]
        : []),
    ];
  }

  /**
   * CẢNH KẾT (bắt gọn ở chế độ Thường):
   * húc ngang → 2 xe drift tóe lửa (slow-mo) → lao vào, chớp trắng → cướp nằm gục, chi viện ập tới
   * → voucher MPC rơi ra (cận cảnh) → CSHS tới gian MPC mua bánh tráng.
   */
  private buildEnding(c: CutsceneContext): Shot[] {
    const { player, thief } = c;
    const oz = this.origin.z;
    // Cả đoạn kết diễn ra phía trước điểm thắng; B = gốc của cảnh bắt giữ (cũng là gốc cảnh nền kết quả)
    const B = oz - 12.8;
    this.winOrigin.set(this.origin.x, 0, B);
    const me = this.crashRider;
    const crook = this.thiefActor;
    const backup = this.backupPolice;
    const voucher = this.voucher;
    const booth = this.mpcBooth;
    const lerp = THREE.MathUtils.lerp;
    const clamp01 = (v: number): number => THREE.MathUtils.clamp(v, 0, 1);
    // Vị trí xe cướp lúc bắt đầu loạng choạng / ngã (khớp giữa shot 1 và 2)
    const T1 = { x: 2.55, z: oz - 13.6 };
    // Xe cướp nằm trong lòng đường (x = 3 là mép bó vỉa → xe đè lún lề)
    const BIKE_REST = { x: 2.2, z: B - 12.2 };
    const CROOK_REST = { x: 2.5, z: B - 13.8 };
    // Sinh viên đứng mép đường ăn bánh tráng cuốn, đúng chỗ tên cướp văng tới
    const SNACK = { x: 3.3, z: B - 14.4 };
    // Kết ngập nước: không có sinh viên ăn bánh, cướp trượt dài trên nước rồi đâm cột điện
    const flood = this.endingVariant === 'flood';
    const dx = this.venueDx;
    const pole = this.pole;
    const stars = this.stars;
    const POLE = { x: 3.3, z: CROOK_REST.z - 0.75 };
    let poleHitAt = -1;
    const student = flood ? null : this.snackStudent;
    const roll = flood ? null : this.snackRoll;
    // Bánh xe rẽ nước tung bọt trắng
    const splash = (x: number, z: number): void => {
      if (flood && Math.random() < 0.3) c.fx?.smokePuff(x, 0.1, z + 0.6, 1, 0xd6ecff, 0.3, 0.5);
    };
    const rollFrom = new THREE.Vector3();
    const SLIDE_END = { x: 0.4, z: B - 11.4 };
    const ME_STAND = { x: 1.3, z: B - 12.5 };
    let meCalled = false;
    // Món đồ bị cướp văng khỏi xe khi ngã, nằm cạnh lề → chủ tới nhận lại
    const loot = this.stolen;
    const lootKind = this.stolenKind;
    const LOOT_REST = { x: 2.7, z: B - 10.8 };
    const lootFrom = new THREE.Vector3();
    let lootFlying = false;
    // Góc máy shot "ABSOLUTE CINEMA": tính lúc vào shot theo vị trí người xem được chọn
    const fanFrom: [number, number, number] = [0, 1.5, -20];
    const fanTo: [number, number, number] = [0, 1.5, -20];
    const fanLook: [number, number, number] = [3, 1.3, -24];
    // Shot drift: điểm nhìn bám theo xe đang trượt (cập nhật mỗi khung) để xe luôn ở giữa khung hình
    const slideLook: [number, number, number] = [0, 0.6, -19.5];

    this.finalize = () => {
      player.visualOverride = false;
      player.group.visible = true;
      player.restoreVisual();
      thief.group.rotation.set(0, 0, 0);
      if (thief.character) thief.character.foxGroup.visible = true;
      this.clearStolen();
    };

    return [
      {
        // 1. Vẫn chạy song song như Phase 3 — nhát gậy cuối, máy quay chậm phía trước nhìn ngược lại
        duration: 1.5,
        slowmo: [0.3, 1],
        speaker: ENDING_LINES.finalHit.speaker,
        subtitle: ENDING_LINES.finalHit.text,
        anchor: 'world',
        ease: 'linear',
        fromPos: [-1.5, 0.95, -4.6],
        toPos: [-1.3, 1.05, -16.6],
        fromLook: [0.9, 1.0, -0.4],
        toLook: [1.5, 0.9, -12.6],
        fromFov: 46,
        toFov: 40,
        onEnter: () => {
          player.visualOverride = true;
          player.group.position.set(0, 0, oz);
          player.group.rotation.set(0, 0, 0);
          thief.placeAt(1.65, oz - 0.7);
          thief.group.rotation.set(0, 0, 0);
          this.showCampus(B);
          if (flood && pole) {
            pole.visible = true;
            pole.position.set(POLE.x, 0, POLE.z);
            pole.rotation.set(0, 0, 0);
          }
          if (student) {
            student.root.visible = true;
            student.root.position.set(SNACK.x, groundY(SNACK.x), SNACK.z);
            student.root.rotation.set(0, headingFor(-1, 0.4), 0);
            student.controller?.hardReset('stand_idle');
            if (roll) {
              roll.visible = true;
              roll.rotation.set(0, 0, 0);
              student.root.updateMatrixWorld(true);
              attachToHand(student.foxGroup, roll);
            }
          }
        },
        onUpdate: (t, dt) => {
          const pz = oz - 12 * t;
          player.group.position.set(0, 0, pz);
          if (t >= 0.28 && t - dt < 0.28) player.swingBaton();
          const h = clamp01((t - 0.4) / 0.6);
          const hs = h * h * (3 - 2 * h);
          const tx = lerp(1.65, T1.x, hs);
          const tz = pz - 0.7 - 1.3 * hs;
          thief.placeAt(tx, tz);
          thief.group.rotation.set(0, -0.25 * hs, -Math.sin(t * 34) * 0.28 * h - 0.12 * hs);
          splash(0, pz);
          splash(tx, tz);
          if (t >= 0.4 && t - dt < 0.4) {
            c.sfx?.('baton');
            c.sfx?.('impact');
            c.shake?.(0.25);
            c.fx?.sparks(tx - 0.3, 1.3, tz, 26, 0);
            this.flash();
          }
          player.animateOnly(dt, 18);
          thief.animateOnly(dt, 18);
        },
      },
      {
        // 2. Cướp mất lái: xe đổ nghiêng trượt tóe lửa, người văng về trước, bao tiền bung
        duration: 2.1,
        speaker: ENDING_LINES.thiefCrash.speaker,
        subtitle: ENDING_LINES.thiefCrash.text,
        anchor: 'world',
        ease: 'out',
        fromPos: [-2.6, 1.3, -11],
        toPos: [-2.4, 1.7, -21],
        fromLook: [1.8, 0.7, -14],
        toLook: [2.2, 0.4, -25],
        fromFov: 48,
        toFov: 44,
        onEnter: () => c.sfx?.('screech'),
        onUpdate: (t, dt) => {
          const e = 1 - Math.pow(1 - t, 2);
          player.group.position.set(0, 0, lerp(oz - 12, oz - 19.5, e));
          player.animateOnly(dt, 14 * (1 - e) + 4);
          const bx = lerp(T1.x, BIKE_REST.x, e);
          const bz = lerp(T1.z, BIKE_REST.z, e);
          thief.placeAt(bx, bz);
          const fall = clamp01((t - 0.3) / 0.12);
          thief.group.rotation.set(0, -0.4 * fall, t < 0.3 ? Math.sin(t * 40) * 0.3 : -1.35 * fall);
          if (t > 0.38 && t < 0.92 && Math.random() < 0.8) c.fx?.sparks(bx, 0.1, bz + 0.6, 4, 1);
          if (t >= 0.38 && t - dt < 0.38) {
            c.sfx?.('crash');
            c.shake?.(0.3);
            c.fx?.money(bx, 1.0, bz, 30);
            c.fx?.debris(bx, 0.5, bz, 10, 0x6b7280, 0.9);
            if (thief.character) thief.character.foxGroup.visible = false;
            if (loot) {
              c.scene.attach(loot);
              loot.getWorldPosition(lootFrom);
              lootFlying = true;
              if (lootKind === 'dog') setDogClip(loot, 'Jump', 0.1);
            }
            if (crook) {
              crook.root.visible = true;
              crook.root.rotation.set(0, headingFor(-0.5, -1), 0);
              crook.controller?.play('FacePlant', { loop: false });
            }
          }
          if (loot && lootFlying) {
            // Văng vòng cung ra lề đường
            const u = clamp01((t - 0.38) / 0.4);
            loot.position.set(lerp(lootFrom.x, LOOT_REST.x, u), lerp(lootFrom.y, 0, u) + Math.sin(u * Math.PI) * 1.1, lerp(lootFrom.z, LOOT_REST.z, u));
            if (lootKind === 'dog') loot.rotation.set(0, headingFor(-1, 0.3), 0);
            else loot.rotation.set(u * 7, u * 3, 0);
            if (u >= 1) {
              lootFlying = false;
              if (lootKind !== 'dog') loot.rotation.set(0, 0.5, 0);
              else setDogClip(loot, 'Idle');
            }
          }
          if (flood && crook?.root.visible && t >= 0.38) {
            // Trượt dài trên mặt nước (xoay vòng), tóe nước, rồi đâm sầm vào cột điện
            const u = clamp01((t - 0.38) / 0.55);
            const eu = 1 - Math.pow(1 - u, 2.2);
            const cx = lerp(bx, CROOK_REST.x, eu);
            const cz = lerp(T1.z - 2, CROOK_REST.z, eu);
            crook.root.position.set(cx, 0.06, cz);
            if (u < 1) {
              crook.root.rotation.y = headingFor(-0.5, -1) + (1 - eu) * 5;
              if (Math.random() < 0.35) c.fx?.smokePuff(cx, 0.1, cz + 0.4, 1, 0xd6ecff, 0.4, 0.7);
            } else if (poleHitAt < 0) {
              poleHitAt = t;
              crook.root.rotation.y = headingFor(POLE.x - cx, POLE.z - cz);
              c.sfx?.('impact');
              c.shake?.(0.35);
              c.fx?.sparks(POLE.x, 0.5, POLE.z, 14, 0, 0xfff3a0);
              if (stars) stars.visible = true;
            }
          }
          if (pole && poleHitAt >= 0) {
            // Cột điện rung bần bật sau cú đâm
            const k = (t - poleHitAt) * 2.4;
            pole.rotation.z = Math.sin(k * 18) * 0.05 * Math.max(0, 1 - k);
          }
          if (!flood && crook?.root.visible && t >= 0.38) {
            // Văng theo đường cong rồi nằm sấp
            const u = clamp01((t - 0.38) / 0.45);
            const eu = 1 - Math.pow(1 - u, 2);
            crook.root.position.set(
              lerp(bx, CROOK_REST.x, eu),
              lerp(0.9, 0.05, u) + Math.sin(u * Math.PI) * 0.7,
              lerp(T1.z - 5, CROOK_REST.z, eu),
            );
            if (u >= 1 && t - dt < 0.83) {
              c.fx?.dust(CROOK_REST.x, 0.2, CROOK_REST.z, 10);
              // Văng trúng sinh viên đang ăn → ngã ngửa, cuốn bánh tráng bay khỏi tay
              c.sfx?.('impact');
              student?.controller?.play('FacePlant', { loop: false });
              if (roll?.parent && c.scene) {
                roll.getWorldPosition(rollFrom);
                roll.removeFromParent();
                roll.scale.setScalar(1);
                roll.position.copy(rollFrom);
                c.scene.add(roll);
              }
            }
            if (student && u >= 1) {
              // bị hất lùi ra sau một chút
              const k = clamp01((t - 0.83) / 0.25);
              student.root.position.x = lerp(SNACK.x, SNACK.x + 0.5, k);
            }
          }
          thief.animateOnly(dt, 0);
        },
      },
      ...((flood
        ? [
      {
        // 2b'. Kết ngập: cận cảnh tên cướp ôm cột điện, sao vàng quay quanh đầu
        duration: 2.0,
        voice: 'cs4_pole',
        speaker: ENDING_LINES.poleHit.speaker,
        subtitle: ENDING_LINES.poleHit.text,
        anchor: 'world',
        fromPos: [0.2, 1.7, -22.6],
        toPos: [0.7, 1.5, -23.6],
        fromLook: [2.7, 0.6, -26.9],
        toLook: [2.6, 0.7, -27.0],
        fromFov: 46,
        toFov: 40,
        ease: 'inOut',
      },
          ]
        : [
      {
        // 2b. Hài: cuốn bánh tráng bay vòng rồi rơi trúng đầu tên cướp
        duration: 1.9,
        speaker: ENDING_LINES.snackStudent.speaker,
        subtitle: ENDING_LINES.snackStudent.text,
        anchor: 'world',
        fromPos: [0.7, 1.1, -23.4],
        toPos: [1.2, 0.85, -24.4],
        fromLook: [3.0, 0.5, -26.9],
        toLook: [2.7, 0.3, -26.6],
        fromFov: 44,
        toFov: 36,
        ease: 'inOut',
        onUpdate: (t) => {
          if (!roll || roll.parent === null || roll.parent === student?.foxGroup) return;
          const k = clamp01(t / 0.7);
          roll.position.set(
            lerp(rollFrom.x, CROOK_REST.x, k),
            lerp(rollFrom.y, 0.32, k) + Math.sin(k * Math.PI) * 1.4,
            lerp(rollFrom.z, CROOK_REST.z - 0.25, k),
          );
          roll.rotation.set(k * 9, k * 4, 0);
          if (k >= 1) roll.rotation.set(0, 0.6, 0);
        },
      },
          ]) as Shot[]),
      {
        // 3. Trượt ngang chặn đầu: máy quay sát mặt đường phía sau, vệt đèn hậu kéo dài
        duration: 2.4,
        slowmo: [0.3, 1],
        subtitle: ENDING_LINES.slideBlock.text,
        anchor: 'world',
        fromPos: [0.1, 0.45, -16.8],
        // Nhìn vào giữa cú drift (xe mình + cướp) và lùi máy ra một chút để màn dọc không cắt mất bên phải
        toPos: [-0.2, 0.75, -20.0],
        fromLook: slideLook,
        toLook: slideLook,
        fromFov: 52,
        toFov: 46,
        ease: 'out',
        onEnter: () => {
          c.sfx?.('screech');
          this.startTailTrail(c.scene);
          // Sinh viên bị tông tự chống tay ngồi dậy (FacePlant chạy ngược)
          if (student) {
            student.root.rotation.y = headingFor(CROOK_REST.x - student.root.position.x, CROOK_REST.z - student.root.position.z);
            student.controller?.playReverse('FacePlant', 'stand_idle', 0.7);
          }
        },
        onUpdate: (t, dt) => {
          const e = 1 - Math.pow(1 - t, 2.4);
          const yaw = 1.45 * Math.min(1, t * 1.8);
          const px = lerp(0, SLIDE_END.x, e);
          const pz = lerp(oz - 19.5, SLIDE_END.z, e);
          player.group.position.set(px, 0, pz);
          slideLook[0] = px - this.origin.x;
          slideLook[2] = pz - oz - 0.6;
          // nghiêng sâu khi trượt rồi dựng lại khi dừng
          player.group.rotation.set(0, yaw, -0.5 * Math.min(1, t * 2.2) * (t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1));
          this.pushTailTrail(px + Math.sin(yaw) * 0.95, 0.72, pz + Math.cos(yaw) * 0.95);
          splash(px, pz);
          if (t < 0.85 && Math.random() < 0.85) c.fx?.sparks(px - Math.sin(yaw) * 0.2, 0.08, pz + 0.3, 3, 1);
          // Khói lốp thưa, nhỏ, sát mặt đường: máy quay thấp ngay sau xe, khói dày sẽ che hết người
          if (Math.random() < 0.12) c.fx?.smokePuff(px + Math.sin(yaw) * 0.7, 0.08, pz + Math.cos(yaw) * 0.7, 1, 0xd1d5db, 0.28, 0.25);
          player.animateOnly(dt, 8 * (1 - t));
        },
      },
      {
        // 3b. Một bạn xem gần đó 2 tay ôm đầu: "ABSOLUTE CINEMA" — máy quay dí sát mặt
        duration: 2.3,
        voice: 'cs4_cinema',
        title: ENDING_LINES.absoluteCinema.title,
        speaker: ENDING_LINES.absoluteCinema.speaker,
        subtitle: ENDING_LINES.absoluteCinema.text,
        anchor: 'world',
        fromPos: fanFrom,
        toPos: fanTo,
        fromLook: fanLook,
        toLook: fanLook,
        fromFov: 38,
        toFov: 30,
        ease: 'out',
        onEnter: () => {
          this.stopTailTrail();
          const fan = this.pickCinemaFan(flood, B);
          if (!fan) return;
          const p = fan.root.getWorldPosition(new THREE.Vector3());
          const ox = this.origin.x;
          // Máy quay đứng mép đường phía trước, chếch về phía người xem
          const cx = Math.min(p.x - 1.8, ROAD.WIDTH / 2 + 1.0);
          fanFrom[0] = cx - 0.4 - ox;
          fanFrom[1] = p.y + 1.45;
          fanFrom[2] = p.z - 2.6 - oz;
          fanTo[0] = cx - ox;
          fanTo[1] = p.y + 1.55;
          fanTo[2] = p.z - 1.9 - oz;
          fanLook[0] = p.x - ox;
          fanLook[1] = p.y + 1.35;
          fanLook[2] = p.z - oz;
          // Quay mặt về máy quay, đứng thẳng rồi ôm đầu
          fan.root.rotation.y = headingFor(cx - p.x, -1.9);
          fan.controller?.play('stand_idle', { loop: true });
          startEmote(fan, 'handsOnHead');
          this.cinemaFan = fan;
        },
        onUpdate: (_t, dt) => player.animateOnly(dt, 0),
      },
      {
        // 4. Xuống xe khống chế; bộ đàm gọi chi viện, xe chi viện hú còi ập tới
        duration: 3.0,
        title: ENDING_LINES.arrest.title,
        speaker: ENDING_LINES.arrest.speaker,
        subtitle: ENDING_LINES.arrest.text,
        anchor: 'world',
        fromPos: [-2.4, 0.9, -21.8],
        toPos: [-3.4, 4.4, -19.3],
        fromLook: [1.4, 0.7, -25.2],
        toLook: [1.6, 0.3, -25.6],
        fromFov: 44,
        toFov: 50,
        onEnter: () => {
          this.stopTailTrail();
          this.releaseCinemaFan();
          // Xe mình dựng chân chống nằm ngang chắn đường, người bước xuống
          player.group.position.set(SLIDE_END.x, 0, SLIDE_END.z);
          player.group.rotation.set(0, 1.45, 0);
          if (player.character) player.character.foxGroup.visible = false;
          if (me) {
            me.root.visible = true;
            me.root.position.set(0.7, 0, B - 11.2);
            me.root.rotation.set(0, headingFor(ME_STAND.x - 0.7, ME_STAND.z - (B - 11.2)), 0);
            me.controller?.play('walk', { loop: true });
          }
          if (backup) {
            backup.root.visible = true;
            backup.root.position.set(-0.8, 0, B + 8);
            backup.root.rotation.set(0, 0, 0);
            backup.controller?.play('ride_idle');
          }
        },
        onUpdate: (t, dt) => {
          if (me) {
            const k = clamp01(t / 0.35);
            me.root.position.set(lerp(0.7, ME_STAND.x, k), 0, lerp(B - 11.2, ME_STAND.z, k));
            if (k >= 1 && !meCalled) {
              meCalled = true;
              me.root.rotation.y = headingFor(CROOK_REST.x - ME_STAND.x, CROOK_REST.z - ME_STAND.z);
              me.controller?.play('Call', { loop: true });
            }
          }
          if (backup) {
            if (t >= 0.35 && t - dt < 0.35) c.sfx?.('siren');
            const k = clamp01((t - 0.35) / 0.6);
            backup.root.position.z = lerp(B + 8, B - 10.2, 1 - (1 - k) * (1 - k));
            CharacterFactory.spinWheels(backup, (1 - k) * 20, dt);
          }
        },
      },
      ...this.buildReturnShot(c, B, loot, lootKind, LOOT_REST, CROOK_REST),
      {
        duration: 2.6,
        speaker: ENDING_LINES.voucher.speaker,
        subtitle: ENDING_LINES.voucher.text,
        anchor: 'world',
        // Máy quay hạ dần xuống nhìn từ trên đầu tờ voucher (trước đặt sát CSHS nên bị thân người che kín)
        fromPos: [2.25, 2.6, -24.6],
        toPos: [2.3, 1.35, -25.35],
        fromLook: [2.1, 0.8, -26.0],
        toLook: [2.25, 0.04, -25.65],
        fromFov: 46,
        toFov: 34,
        ease: 'inOut',
        onEnter: () => {
          if (voucher) {
            voucher.visible = true;
            voucher.position.set(2.0, 1.3, B - 13.3);
            // Xoay quanh trục đứng SAU khi lật nằm ngang (YXZ) → đáp xuống nằm phẳng, không cắm nghiêng xuống đất
            voucher.rotation.order = 'YXZ';
          }
          me?.controller?.play('Offer', { loop: false });
        },
        onUpdate: (t) => {
          if (!voucher) return;
          // Tờ voucher lả tả rơi xuống mặt đường
          const k = Math.min(1, t * 1.4);
          voucher.position.set(2.0 + Math.sin(k * 9) * 0.18 * (1 - k) + 0.25 * k, THREE.MathUtils.lerp(1.3, 0.04, k), B - 13.3 + 0.45 * k);
          voucher.rotation.set(k >= 1 ? -Math.PI / 2 : -Math.PI / 2 + Math.sin(k * 12) * 0.9 * (1 - k), k * 1.2, Math.sin(k * 7) * 0.5 * (1 - k));
        },
      },
      {
        duration: 3.6,
        title: ENDING_LINES.booth.title,
        speaker: ENDING_LINES.booth.speaker,
        subtitle: ENDING_LINES.booth.text,
        anchor: 'world',
        fromPos: [-2.6, 2.2, -22.2],
        // Kết ngập: máy quay tiến qua cổng vào sân trường
        toPos: [-1.0 + dx * 0.9, 1.7, -26.0],
        fromLook: [3.0 + dx, 1.1, -29.2],
        toLook: [3.4 + dx, 1.1, -29.8],
        fromFov: 50,
        toFov: 44,
        onEnter: () => {
          if (voucher) voucher.visible = false;
          if (booth) {
            booth.visible = true;
            booth.position.set(4.3 + dx, 0, B - 17);
            booth.rotation.y = -Math.PI / 2;
            this.mpcSeller?.controller?.play('offer', { loop: true });
          }
          me?.controller?.play('walk', { loop: true });
        },
        onUpdate: (t) => {
          if (!me) return;
          if (t < 0.55) {
            const k = t / 0.55;
            me.root.position.set(THREE.MathUtils.lerp(ME_STAND.x, 2.6 + dx, k), 0, THREE.MathUtils.lerp(ME_STAND.z, B - 16.6, k));
            me.root.rotation.y = headingFor(1.7 + dx, -4.2);
          } else if (this.banhTrang && !this.banhTrang.visible) {
            me.root.rotation.y = headingFor(1, 0);
            me.controller?.play('cheer', { loop: true });
            this.mpcSeller?.controller?.play('cheer', { loop: true });
            this.banhTrang.visible = true;
            me.root.updateMatrixWorld(true);
            attachToHand(me.foxGroup, this.banhTrang);
          }
        },
      },
    ];
  }

  // ===================== Cảnh 3D phía sau màn kết quả =====================

  get controlsCamera(): boolean {
    return this.activeId !== null || this.tableau !== null;
  }

  /**
   * win: CSHS cầm bánh tráng vui vẻ, cướp nằm còng tay, chi viện đứng gác.
   * lose: CSHS đứng thở dài giữa phố (khói thở nhẹ), nhìn theo hướng cướp chạy.
   */
  startTableau(kind: 'win' | 'lose', ctx: CutsceneContext): void {
    this.ctx = ctx;
    this.overlay.classList.add('hidden');
    const me = this.crashRider;
    if (kind === 'win') {
      const oz = this.winOrigin.z;
      const center = new THREE.Vector3(2.0, 0, oz - 15);
      if (me) {
        me.root.visible = true;
        me.root.position.set(2.6 + this.venueDx, 0, oz - 16.4);
        // Quay về phía máy quay (đứng phía trước, lệch lề trái)
        me.root.rotation.set(0, headingFor(-0.8, -1), 0);
        me.controller?.play('cheer', { loop: true });
      }
      if (this.thiefActor) {
        this.thiefActor.root.visible = true;
        this.thiefActor.root.position.set(1.2, 0.05, oz - 13.6);
      }
      if (this.backupPolice) {
        this.backupPolice.root.visible = true;
        this.backupPolice.root.position.set(-0.4, 0, oz - 12.8);
        this.backupPolice.controller?.play('direct_traffic', { loop: true });
      }
      this.showCampus(oz);
      if (this.endingVariant === 'flood') {
        if (this.stars) this.stars.visible = true;
        if (this.pole) this.pole.visible = true;
      }
      ctx.player.group.visible = false;
      ctx.thief.group.visible = false;
      if (this.snackStudent) {
        // Sinh viên đã đứng dậy, nhìn tên cướp bị còng
        this.snackStudent.root.visible = true;
        this.snackStudent.root.position.set(3.4, groundY(3.4), oz - 14.8);
        this.snackStudent.root.rotation.set(0, headingFor(-2.2, 1.2), 0);
        this.snackStudent.controller?.play('stand_idle', { loop: true });
      }
      this.tableau = { kind, t: 0, center, sigh: 0 };
    } else {
      const p = ctx.player;
      const center = new THREE.Vector3(p.x, 0, p.z);
      ctx.player.group.visible = false;
      if (me) {
        me.root.visible = true;
        me.root.position.set(p.x, 0, p.z);
        me.root.rotation.set(0.12, 0, 0);
        me.controller?.hardReset('Idle');
        if (this.banhTrang) this.banhTrang.visible = false;
      }
      this.tableau = { kind, t: 0, center, sigh: 0.8 };
    }
  }

  updateTableau(dt: number, camera: THREE.PerspectiveCamera): void {
    const tb = this.tableau;
    if (!tb || !this.ctx) return;
    tb.t += dt;
    for (const a of [this.crashRider, this.thiefActor, this.backupPolice]) if (a?.root.visible) a.controller?.update(dt, 0, 0);
    if (this.mpcBooth?.visible) this.mpcSeller?.controller?.update(dt, 0, 0);
    this.updateCampus(dt);
    // Thở dài: khói thở nhẹ phả ra + đầu cúi
    if (tb.kind === 'lose') {
      tb.sigh -= dt;
      if (this.crashRider) this.poseRegret(this.crashRider.foxGroup, tb.t, 2.6 - tb.sigh);
      if (tb.sigh <= 0 && this.crashRider) {
        tb.sigh = 2.6;
        const h = new THREE.Vector3();
        this.crashRider.root.getWorldPosition(h);
        this.ctx.fx?.smokePuff(h.x, 1.55, h.z - 0.3, 2, 0xe5e7eb, 0.18, 0.4);
        this.crashRider.root.rotation.x = 0.22;
      }
      if (this.crashRider) this.crashRider.root.rotation.x = THREE.MathUtils.lerp(this.crashRider.root.rotation.x, 0.1, dt * 1.5);
    }
    if (tb.kind === 'win') {
      // Thắng: máy quay đứng phía trước (-Z) lệch lề trái nhìn về quầy MPC — CSHS ở gần máy nhất,
      // cướp + chi viện ở xa phía sau nên không che; lắc lư nhẹ cho sống động
      const sway = Math.sin(tb.t * 0.35) * 0.7;
      const vdx = this.venueDx;
      camera.position.set(-2.2 + sway + vdx * 0.6, 3.0, tb.center.z - 6.2);
      camera.lookAt(2.4 + vdx * 0.8, -0.3, tb.center.z - 0.6);
      this.applyFov(camera, 50);
      return;
    }
    // Thua: máy quay xoay chậm; nhìn thấp hơn nhân vật để nhân vật nằm nửa trên màn hình (thẻ kết quả ở dưới)
    const a = 0.6 + tb.t * 0.12;
    const r = 5.8;
    const side = tb.center.x > 0.3 ? -1 : 1;
    const maxX = ROAD.WIDTH / 2 + 1.1;
    const cx = THREE.MathUtils.clamp(tb.center.x + side * Math.sin(a) * r, -maxX, maxX);
    camera.position.set(cx, 2.4, tb.center.z + Math.cos(a) * r);
    camera.lookAt(tb.center.x, -0.4, tb.center.z);
    this.applyFov(camera, 50);
  }

  /**
   * Đặt FOV dọc cho cảnh quay. Góc quay được dựng cho màn ngang; màn dọc điện thoại (hẹp) thì nới FOV
   * để giữ góc nhìn ngang tối thiểu như ở tỉ lệ CUTSCENE.FOV_REF_ASPECT → thấy đủ 2 bên, không bị "zoom".
   */
  private applyFov(camera: THREE.PerspectiveCamera, fov: number): void {
    const aspect = camera.aspect || 1;
    let v = fov;
    if (aspect < CUTSCENE.FOV_REF_ASPECT) {
      const half = THREE.MathUtils.degToRad(fov / 2);
      const hTan = Math.tan(half) * CUTSCENE.FOV_REF_ASPECT;
      v = Math.min(CUTSCENE.FOV_MAX, THREE.MathUtils.radToDeg(2 * Math.atan(hTan / aspect)));
    }
    if (Math.abs(camera.fov - v) > 0.05) {
      camera.fov = v;
      camera.updateProjectionMatrix();
    }
  }

  /**
   * Dáng tiếc nuối: lưng hơi khom, đầu cúi gằm; sau mỗi tiếng thở dài thì lắc đầu chậm.
   * Xoay xương sau khi mixer cập nhật (trục theo hệ toạ độ của chính con cáo).
   */
  private poseRegret(fox: THREE.Object3D, time: number, sinceSigh: number): void {
    const bow = Math.min(1, time / 0.8);
    const shake = sinceSigh < 1.3 ? Math.sin(sinceSigh * 9) * 0.32 * (1 - sinceSigh / 1.3) : 0;
    this.rotBone(fox, 'spine', this.axisX, 0.22 * bow);
    this.rotBone(fox, 'neck', this.axisX, 0.5 * bow);
    this.rotBone(fox, 'head', this.axisY, shake);
  }

  private readonly axisX = new THREE.Vector3(1, 0, 0);
  private readonly axisY = new THREE.Vector3(0, 1, 0);
  private readonly boneQ = new THREE.Quaternion();
  private readonly boneQ2 = new THREE.Quaternion();
  private readonly boneAxis = new THREE.Vector3();

  /**
   * Tư thế gốc của xương đang bị xoay thêm. Clip Idle có thể không có track cho xương này
   * → mixer không ghi đè, nếu cứ nhân thêm mỗi khung hình thì đầu sẽ xoay vòng liên tục.
   */
  private readonly bonePose = new Map<THREE.Object3D, { rest: THREE.Quaternion; applied: THREE.Quaternion }>();

  /** Trả các xương đã xoay về tư thế gốc */
  private resetBonePose(): void {
    for (const [bone, p] of this.bonePose) bone.quaternion.copy(p.rest);
    this.bonePose.clear();
  }

  private rotBone(fox: THREE.Object3D, name: string, axisFox: THREE.Vector3, angle: number): void {
    const bone = fox.getObjectByName(name);
    if (!bone?.parent) return;
    let pose = this.bonePose.get(bone);
    if (!pose) {
      pose = { rest: bone.quaternion.clone(), applied: new THREE.Quaternion(NaN, NaN, NaN, NaN) };
      this.bonePose.set(bone, pose);
    }
    // Mixer không ghi đè (vẫn là giá trị mình đặt khung trước) → quay về tư thế gốc rồi mới xoay
    if (bone.quaternion.equals(pose.applied)) bone.quaternion.copy(pose.rest);
    else pose.rest.copy(bone.quaternion);
    fox.getWorldQuaternion(this.boneQ);
    this.boneAxis.copy(axisFox).applyQuaternion(this.boneQ);
    bone.parent.getWorldQuaternion(this.boneQ2).invert();
    this.boneAxis.applyQuaternion(this.boneQ2).normalize();
    this.boneQ.setFromAxisAngle(this.boneAxis, angle);
    bone.quaternion.premultiply(this.boneQ);
    pose.applied.copy(bone.quaternion);
  }

  /** Hoạt ảnh sinh viên trong khuôn viên + sinh viên ăn bánh tráng */
  private updateCampus(dt: number): void {
    if (this.campus?.group.visible) {
      for (const s of this.campus.students) s.controller?.update(dt, 0, 0);
      tickIdleEmotes(this.campus.students.filter((s) => s !== this.cinemaFan), dt, EMOTE.HAIR_FLIP_RATE);
    }
    if (this.park?.group.visible) {
      for (const s of this.park.students) s.controller?.update(dt, 0, 0);
      tickIdleEmotes(this.park.students.filter((s) => s !== this.cinemaFan), dt, EMOTE.HAIR_FLIP_RATE);
    }
    if (this.cinemaFan) updateEmote(this.cinemaFan, dt);
    if (this.stars?.visible) {
      // Sao xoay quanh đầu tên cướp đang nằm
      // Đặt theo xương đầu thật (tư thế nằm sấp), nâng hẳn lên trên để sao không lẫn vào model
      const head = this.thiefActor?.foxGroup.getObjectByName('head');
      if (head) {
        head.getWorldPosition(this.tmpB);
        this.stars.position.set(this.tmpB.x, Math.max(this.tmpB.y + 0.45, 0.9), this.tmpB.z);
      }
      spinDizzyStars(this.stars, this.time);
    }
    if (this.snackStudent?.root.visible) this.snackStudent.controller?.update(dt, 0, 0);
  }

  /** Hiện bối cảnh kết (công viên hoặc sân trường Nhà Bè) + quầy MPC tại gốc cảnh kết B */
  private showCampus(B: number): void {
    const bx = 4.3 + this.venueDx;
    if (this.mpcBooth) {
      this.mpcBooth.visible = true;
      this.mpcBooth.position.set(bx, ROAD.SIDEWALK_HEIGHT, B - 17);
      this.mpcBooth.rotation.y = -Math.PI / 2;
      this.mpcSeller?.controller?.play('offer', { loop: true });
    }
    const flood = this.endingVariant === 'flood';
    if (this.campus) {
      this.campus.group.visible = flood;
      this.campus.group.position.set(bx, ROAD.SIDEWALK_HEIGHT, B - 17);
    }
    if (this.park) {
      this.park.group.visible = !flood;
      this.park.group.position.set(bx, ROAD.SIDEWALK_HEIGHT, B - 17);
    }
    // Kết thường: dọn nhà phố hai bên, thay bằng vỉa hè + cỏ để thấy rõ công viên (từ sau lưng 60 m)
    if (!flood) this.ctx?.setRoadBiome?.('park', B + 60);
  }

  stopTableau(): void {
    if (!this.tableau) return;
    this.tableau = null;
    this.resetBonePose();
    this.hideProps();
    if (this.crashRider) this.crashRider.root.rotation.set(0, 0, 0);
    if (this.ctx) {
      this.ctx.player.group.visible = true;
      this.ctx.thief.group.visible = true;
    }
  }

  dispose(): void {
    this.cancelAll();
    this.skipHintEl.removeEventListener('pointerdown', this.onSkipClick);
    window.removeEventListener('keydown', this.onSkipKey);
    this.overlay.remove();
  }
}
