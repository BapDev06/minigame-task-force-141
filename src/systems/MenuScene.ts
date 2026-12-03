import * as THREE from 'three';
import { tickIdleEmotes } from '../characters/Emotes';
import { MENU_SCENE, ROAD, EMOTE } from '../config';
import { AnimationLibrary } from '../characters/AnimationLibrary';
import { CharacterFactory, type CharacterInstance, type FoxRole } from '../characters/CharacterFactory';
import { attachToHand, makeGoldenPipe, makeLaptop, makeTeaStall } from '../entities/StoryProps';
import { addStationBikes, makePoliceStation } from '../entities/PoliceStation';
import { MenuTraffic } from '../world/MenuTraffic';
import { CAMPUS_FACADE_X, makeCampus } from '../entities/CampusProps';
import type { Road } from '../world/Road';
import type { FxSystem } from './FxSystem';

interface MenuShot {
  pos: THREE.Vector3;
  look: THREE.Vector3;
  /** Trôi máy quay chậm trong lúc giữ góc (m/s) */
  drift: THREE.Vector3;
}

/**
 * Phố đêm ở điểm xuất phát (z ≈ 0):
 * - Đồn công an phường ven đường (bên phải, phía sau vạch xuất phát) + xe CSHS đỗ sát lề.
 * - Cảnh đời thường: ông chú hút điếu cày vàng bên bàn trà đá, nhóm uống trà đá, sinh viên giải code ở gian MPC.
 * - Trường ĐH Mở TP.HCM sát lề trái phía trước (sinh viên tan học đứng ở cổng).
 * Ở menu, máy quay luân phiên các góc này (luôn thấy một phần con đường).
 */
export class MenuScene {
  readonly group = new THREE.Group();
  readonly station = new THREE.Group();
  /** Ông chú cầm điếu cày vàng (nạn nhân tình huống "điếu cày") */
  oldMan: CharacterInstance | null = null;
  pipe: THREE.Group | null = null;
  private readonly actors: CharacterInstance[] = [];
  /** Sinh viên trước cổng trường (thỉnh thoảng vuốt tóc) */
  private campusStudents: CharacterInstance[] = [];
  private readonly shots: MenuShot[];
  private shotIndex = 0;
  private shotTime = 0;
  private blendFrom = new THREE.Vector3();
  private blendLookFrom = new THREE.Vector3();
  private readonly curPos = new THREE.Vector3();
  private readonly curLook = new THREE.Vector3();
  private active = false;
  private inited = false;
  private smokeTimer = 0;
  private traffic: MenuTraffic | null = null;
  private campusGroup: THREE.Group | null = null;
  private time = 0;

  constructor(scene: THREE.Scene) {
    this.group.name = 'MenuScene';
    scene.add(this.group);
    const sx = ROAD.WIDTH / 2 + ROAD.CURB_WIDTH + ROAD.SIDEWALK_WIDTH + 3.5;
    this.station.position.set(sx, 0, MENU_SCENE.STATION_Z);
    this.station.add(makePoliceStation());
    this.group.add(this.station);

    const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
    this.shots = [
      { pos: P(4.3, 1.5, 1.2), look: P(-4.3, 1.1, -4.6), drift: P(0, 0.02, -0.18) },
      { pos: P(-3.4, 1.7, -2.8), look: P(4.6, 1.2, -8.6), drift: P(0.1, 0, -0.15) },
      { pos: P(3.9, 2.3, -6.4), look: P(-4.4, 0.8, -13.6), drift: P(0, 0.03, 0.15) },
      { pos: P(-2.6, 2.0, 7.4), look: P(8.5, 2.4, MENU_SCENE.STATION_Z), drift: P(0.12, 0, 0.12) },
    ];
  }

  /** Vị trí xe CSHS đỗ sát lề trước cửa đồn */
  get bikeSpot(): THREE.Vector3 {
    return new THREE.Vector3(MENU_SCENE.BIKE_X, 0, MENU_SCENE.STATION_Z - 1);
  }

  /** Cửa đồn (CSHS chạy ra từ đây) */
  get doorSpot(): THREE.Vector3 {
    return new THREE.Vector3(this.station.position.x - 3.7, 0, MENU_SCENE.STATION_Z);
  }

  private addActor(role: FoxRole, x: number, z: number, heading: number, clip: string): CharacterInstance {
    const a = CharacterFactory.create(role, false);
    a.root.position.set(x, ROAD.SIDEWALK_HEIGHT, z);
    a.root.rotation.y = heading;
    a.controller?.play(clip, { loop: true });
    a.controller?.mixer.update(Math.random() * 2);
    this.group.add(a.root);
    this.actors.push(a);
    return a;
  }

  /** Dựng nhân vật & đạo cụ sau khi tải xong model GLB */
  init(): void {
    if (this.inited) return;
    this.inited = true;
    addStationBikes(this.station.children[0]);
    const L = -(ROAD.WIDTH / 2 + ROAD.CURB_WIDTH + 1.3); // vỉa hè trái
    const R = ROAD.WIDTH / 2 + ROAD.CURB_WIDTH + 1.3; // vỉa hè phải
    const faceRight = -Math.PI / 2;
    const faceLeft = Math.PI / 2;

    // 1. Ông chú hút điếu cày vàng cạnh bàn trà đá
    const stall1 = makeTeaStall();
    stall1.position.set(L - 0.4, ROAD.SIDEWALK_HEIGHT, -5.2);
    this.group.add(stall1);
    this.oldMan = this.addActor('civilian', L, -4.3, faceRight, 'Idle');
    this.pipe = makeGoldenPipe();
    this.oldMan.root.updateMatrixWorld(true);
    attachToHand(this.oldMan.foxGroup, this.pipe, new THREE.Vector3(0, 0.05, 0));

    // 2. Hội uống trà đá
    const stall2 = makeTeaStall();
    stall2.position.set(L - 0.3, ROAD.SIDEWALK_HEIGHT, -13.6);
    this.group.add(stall2);
    this.addActor('shopkeeper', L - 0.9, -13.2, faceRight, 'Call');
    this.addActor('vendor', L + 0.3, -14.4, faceRight + 0.6, 'Idle');

    // 3. Gian hàng MPC: sinh viên giải code bên laptop
    const boothGltf = AnimationLibrary.getInstance().getModel('mpc_booth');
    const booth = new THREE.Group();
    if (boothGltf) booth.add(boothGltf.scene.clone(true));
    booth.position.set(R + 0.6, ROAD.SIDEWALK_HEIGHT, -9.2);
    booth.rotation.y = faceLeft;
    this.group.add(booth);
    this.addActor('mpc', R + 1.1, -9.2, faceLeft, 'Offer');
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.7), new THREE.MeshLambertMaterial({ color: 0xe5e7eb }));
    table.position.set(R - 0.1, ROAD.SIDEWALK_HEIGHT + 0.72, -7.4);
    this.group.add(table);
    for (const dz of [-0.35, 0.35]) {
      const lap = makeLaptop();
      lap.position.set(R - 0.1, ROAD.SIDEWALK_HEIGHT + 0.76, -7.4 + dz);
      lap.rotation.y = faceRight;
      this.group.add(lap);
    }
    this.addActor('civilian', R - 0.9, -7.0, faceLeft, 'Idle');
    this.addActor('shopkeeper', R - 0.9, -7.8, faceLeft, 'Cheer');

    // 4. Trường ĐH Mở sát lề trái: xoay 180° để mặt tiền quay ra đường; sân nhỏ chỉ còn bậc thềm
    const facadeX = -(ROAD.WIDTH / 2 + ROAD.CURB_WIDTH + ROAD.SIDEWALK_WIDTH + MENU_SCENE.CAMPUS_SETBACK);
    const gx = facadeX + CAMPUS_FACADE_X;
    const yardFrom = gx + ROAD.WIDTH / 2 + ROAD.CURB_WIDTH + ROAD.SIDEWALK_WIDTH;
    const campus = makeCampus({
      yardFrom,
      flags: false,
      lookAt: new THREE.Vector3(yardFrom - 2, 0, 0),
      spots: [
        { x: CAMPUS_FACADE_X - 1.9, z: -1.2, role: 'student', clip: 'call', bag: 0x1d4ed8 },
        { x: CAMPUS_FACADE_X - 2.3, z: -0.4, role: 'student', clip: 'wave', bag: 0xdc2626 },
        { x: CAMPUS_FACADE_X - 2.0, z: 3.6, role: 'student', clip: 'stand_idle', bag: 0x16a34a, snack: true },
      ],
    });
    campus.group.position.set(gx, ROAD.SIDEWALK_HEIGHT, MENU_SCENE.CAMPUS_Z);
    campus.group.rotation.y = Math.PI;
    campus.group.visible = true;
    this.group.add(campus.group);
    this.campusGroup = campus.group;
    this.actors.push(...campus.students);
    this.campusStudents = campus.students;

    // 5. Xe cộ qua lại 2 chiều
    this.traffic = new MenuTraffic(this.group);
    this.traffic.setSpawning(this.active);
  }

  /** Vùng nhà của đồn công an cần để trống trên Road (gọi lại sau mỗi lần Road.reset) */
  applyRoad(road: Road): void {
    road.addClearZone(MENU_SCENE.STATION_Z + 5, MENU_SCENE.STATION_Z - 5);
    road.addClearZone(MENU_SCENE.CAMPUS_Z + 15, MENU_SCENE.CAMPUS_Z - 15, -1);
  }

  setActorsVisible(v: boolean): void {
    for (const a of this.actors) a.root.visible = v;
    // Qua khỏi phố xuất phát: ẩn luôn đồn + trường cho đỡ tốn draw call
    this.station.visible = v;
    if (this.campusGroup) this.campusGroup.visible = v;
    if (!v) this.traffic?.hideAll();
  }

  /** Ngừng sinh và ẩn ngay mọi xe trang trí (cảnh mở đầu khi cướp phóng tới) */
  clearTraffic(): void {
    this.traffic?.setSpawning(false);
    this.traffic?.hideAll();
  }

  start(camera: THREE.PerspectiveCamera): void {
    this.active = true;
    this.setActorsVisible(true);
    this.traffic?.setSpawning(true);
    this.shotIndex = Math.floor(Math.random() * this.shots.length);
    this.shotTime = 0;
    this.blendFrom.copy(camera.position);
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    this.blendLookFrom.copy(camera.position).addScaledVector(dir, 10);
  }

  stop(): void {
    this.active = false;
    this.traffic?.setSpawning(false);
  }

  get isActive(): boolean {
    return this.active;
  }

  /** Góc máy hiện tại (để cutscene mở đầu nối tiếp liền mạch) */
  get cameraPose(): { pos: THREE.Vector3; look: THREE.Vector3 } {
    return { pos: this.curPos.clone(), look: this.curLook.clone() };
  }

  /** Hoạt ảnh nhân vật (cả khi đang chiếu cutscene mở đầu) */
  animate(dt: number, fx?: FxSystem): void {
    this.time += dt;
    for (const a of this.actors) if (a.root.visible) a.controller?.update(dt, 0, 0);
    tickIdleEmotes(this.campusStudents, dt, EMOTE.HAIR_FLIP_RATE);
    this.traffic?.update(dt);
    const flag = this.station.getObjectByName('flag');
    if (flag) flag.rotation.x = Math.sin(this.time * 3) * 0.12;
    // Khói điếu cày bay lên
    this.smokeTimer -= dt;
    if (fx && this.pipe && this.oldMan?.root.visible && this.smokeTimer <= 0) {
      this.smokeTimer = 1.6;
      const p = new THREE.Vector3();
      this.pipe.getWorldPosition(p);
      fx.smokePuff(p.x, p.y + 0.4, p.z, 2, 0xd1d5db, 0.25, 0.6);
    }
  }

  update(dt: number, camera: THREE.PerspectiveCamera, fx?: FxSystem): void {
    this.animate(dt, fx);
    if (!this.active) return;
    this.shotTime += dt;
    if (this.shotTime >= MENU_SCENE.SHOT_SEC) {
      this.blendFrom.copy(this.curPos);
      this.blendLookFrom.copy(this.curLook);
      this.shotIndex = (this.shotIndex + 1) % this.shots.length;
      this.shotTime = 0;
    }
    const s = this.shots[this.shotIndex];
    const target = s.pos.clone().addScaledVector(s.drift, this.shotTime);
    // Chuyển góc mượt trong BLEND_SEC đầu mỗi shot
    const b = Math.min(1, this.shotTime / MENU_SCENE.BLEND_SEC);
    const e = b * b * (3 - 2 * b);
    this.curPos.lerpVectors(this.blendFrom, target, e);
    this.curLook.lerpVectors(this.blendLookFrom, s.look, e);
    camera.position.copy(this.curPos);
    camera.lookAt(this.curLook);
  }
}
