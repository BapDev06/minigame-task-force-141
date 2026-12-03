import * as THREE from 'three';
import { bakeStatic } from '../world/StaticBaker';
import { CharacterFactory, type CharacterInstance, type FoxRole } from '../characters/CharacterFactory';
import { attachToHand, makeBackpack, WORN_BACKPACK_NODE } from './StoryProps';
import { drawOuLogo } from './OuLogo';
import { glowSprite } from './GlowSprite';

/**
 * Khuôn viên Trường ĐH Mở TP.HCM dựng bằng code: dùng ở phố xuất phát (menu / cảnh mở đầu, sát lề đường)
 * và ở cảnh kết ngập nước (cơ sở Nhà Bè, quầy MPC trong sân trường).
 * Toạ độ local: +X đi xa khỏi lòng đường, mặt tiền trường quay về -X (phía đường), mặt tiền ở x = FX.
 */
export interface Campus {
  group: THREE.Group;
  /** Sinh viên đứng xem (cập nhật hoạt ảnh khi hiện) */
  students: CharacterInstance[];
}

/** Mặt tiền nằm ở x này (local) */
export const CAMPUS_FACADE_X = 12;
const FX = CAMPUS_FACADE_X;

export interface StudentSpot {
  x: number;
  z: number;
  role: FoxRole;
  clip: string;
  bag: number;
  snack?: boolean;
}

export interface CampusOptions {
  /** Chữ trên dải biển tên vàng */
  title?: string;
  /** Sân lát gạch bắt đầu từ x này (local); sát đường thì để gần FX */
  yardFrom?: number;
  /** Hàng cờ trước sân (cần sân rộng) */
  flags?: boolean;
  /** Sinh viên đứng trong sân (mặc định: nhóm đứng xem gần quầy MPC) */
  spots?: readonly StudentSpot[];
  /** Điểm (local) mà sinh viên quay mặt nhìn */
  lookAt?: THREE.Vector3;
}

function box(sx: number, sy: number, sz: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(x, y, z);
  return m;
}

/** Tấm phẳng dán lên mặt tiền (quay về -X), rộng theo trục Z */
function facadePlane(w: number, h: number, tex: THREE.Texture, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
  m.rotation.y = -Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Bánh tráng cuốn (cuộn trong, nhân màu) */
export function makeBanhTrangCuon(): THREE.Group {
  const g = new THREE.Group();
  const wrap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.22, 10),
    new THREE.MeshPhongMaterial({ color: 0xfff7e0, transparent: true, opacity: 0.88, shininess: 60 }),
  );
  wrap.rotation.z = Math.PI / 2;
  g.add(wrap);
  const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), new THREE.MeshLambertMaterial({ color: 0xea7a2b }));
  fill.rotation.z = Math.PI / 2;
  g.add(fill);
  const herb = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.08, 8), new THREE.MeshLambertMaterial({ color: 0x4caf50 }));
  herb.rotation.z = Math.PI / 2;
  herb.position.x = 0.05;
  g.add(herb);
  return g;
}

/** Sinh viên: nhân vật dân + balo sau lưng */
export function makeStudent(role: FoxRole, bagColor: number): CharacterInstance {
  const s = CharacterFactory.create(role, false);
  // Model sinh viên OU đã đeo sẵn balo
  if (s.foxGroup.getObjectByName(WORN_BACKPACK_NODE)) return s;
  const bag = makeBackpack(bagColor);
  bag.position.set(0, 0.95, 0.22); // cáo quay mặt về -Z → lưng ở +Z
  bag.scale.setScalar(0.9);
  s.root.add(bag);
  return s;
}

function buildBuilding(g: THREE.Group, titleText: string, flags: boolean): void {
  const white = new THREE.MeshLambertMaterial({ color: 0xf1f5f9, emissive: 0x1e2533 });
  const grey = new THREE.MeshLambertMaterial({ color: 0xd8dee8, emissive: 0x1a202c });
  const blue = new THREE.MeshLambertMaterial({ color: 0x2f6fe0, emissive: 0x0b2a66 });
  const roofRed = new THREE.MeshLambertMaterial({ color: 0xb4493a, emissive: 0x2a0d08 });

  // Khối chính + tầng trên + 2 tháp xanh 2 bên
  g.add(box(9, 9, 26, white, FX + 4.5, 4.5, 0));
  g.add(box(8, 6, 15, grey, FX + 5, 12, 0));
  g.add(box(8.6, 1, 15.6, roofRed, FX + 5, 15.4, 0));
  for (const z of [-9, 9]) g.add(box(7.4, 17, 4, blue, FX + 4, 8.5, z));
  // Cửa sổ tầng trên (sáng ấm)
  const win = new THREE.MeshBasicMaterial({ color: 0xfde68a, toneMapped: false });
  const winDark = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  for (let row = 0; row < 2; row++) {
    for (let i = -2; i <= 2; i++) {
      const m = box(0.1, 1.4, 1.6, (i + row) % 3 === 0 ? winDark : win, FX + 0.95, 10.6 + row * 2.4, i * 2.6);
      g.add(m);
    }
  }

  // Dải biển tên vàng
  g.add(box(1.4, 1.8, 22, white, FX - 0.6, 8.3, 0));
  const title = canvasTex(2048, 160, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 2048, 160);
    c.font = `bold ${titleText.length > 34 ? 84 : 104}px "Anton SC", Impact, serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 6;
    c.strokeStyle = '#7a5a12';
    c.strokeText(titleText, 1024, 84);
    const grad = c.createLinearGradient(0, 30, 0, 140);
    grad.addColorStop(0, '#ffe58a');
    grad.addColorStop(0.5, '#d4a72c');
    grad.addColorStop(1, '#a87b14');
    c.fillStyle = grad;
    c.fillText(titleText, 1024, 84);
  });
  g.add(facadePlane(21.6, 1.7, title, FX - 1.31, 8.3, 0));

  // Vách kính xanh ngọc + lam che nắng xanh dương
  const glass = canvasTex(512, 160, (c) => {
    const gr = c.createLinearGradient(0, 0, 0, 160);
    gr.addColorStop(0, '#5ec8c8');
    gr.addColorStop(1, '#1f7f8f');
    c.fillStyle = gr;
    c.fillRect(0, 0, 512, 160);
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = 3;
    for (let x = 0; x <= 512; x += 32) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, 160);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(0, 80);
    c.lineTo(512, 80);
    c.stroke();
    // phản chiếu cây xanh
    c.fillStyle = 'rgba(40,120,60,0.35)';
    for (let i = 0; i < 6; i++) c.fillRect(30 + i * 80, 90 + (i % 2) * 12, 50, 70);
  });
  g.add(facadePlane(13, 3.6, glass, FX - 0.02, 5.2, -3.5));
  for (let i = 0; i < 4; i++) g.add(box(0.5, 0.14, 9, blue, FX - 0.3, 3.6 + i * 0.28, -3.5));

  // Mảng tường trắng có logo + tên tiếng Anh
  const panel = canvasTex(1024, 640, (c) => {
    c.fillStyle = '#f8fafc';
    c.fillRect(0, 0, 1024, 640);
    c.font = '600 52px "Playpen Sans", sans-serif';
    c.textAlign = 'center';
    c.fillStyle = '#1250a0';
    c.fillText('HO CHI MINH CITY OPEN UNIVERSITY', 512, 110);
    drawOuLogo(c, 512, 370, 520, () => {
      panel.needsUpdate = true;
    });
  });
  g.add(facadePlane(7, 4.4, panel, FX - 0.02, 5.4, 6.2));

  // Mái sảnh đón + cột + bậc thềm
  g.add(box(4, 0.4, 17, white, FX - 2, 3.1, -1.5));
  g.add(box(4.02, 0.12, 17.02, blue, FX - 2, 2.86, -1.5));
  const pillarMat = new THREE.MeshLambertMaterial({ color: 0xe5e7eb, emissive: 0x1a202c });
  for (const z of [-9, -4, 1, 6]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.9, 10), pillarMat);
    p.position.set(FX - 3.6, 1.45, z);
    g.add(p);
  }
  g.add(box(2.4, 0.3, 9, grey, FX - 1.2, 0.15, -2));
  g.add(box(1.4, 0.6, 9, grey, FX - 0.7, 0.3, -2));
  // Đèn sảnh
  // Quầng sáng giả thay đèn thật (PointLight tốn GPU + biên dịch lại shader khi ẩn/hiện)
  g.add(glowSprite(0xfff1cc, 4, FX - 2, 2.4, -2, 0.45));

  if (!flags) return;
  // Cờ đỏ sao vàng trước sân
  const flagTex = canvasTex(96, 64, (c) => {
    c.fillStyle = '#da251d';
    c.fillRect(0, 0, 96, 64);
    c.fillStyle = '#ffde00';
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 22 : 9;
      c.lineTo(48 + Math.cos(a) * r, 33 + Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
  });
  const flagMat = new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide, toneMapped: false });
  const poleMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
  for (let i = 0; i < 4; i++) {
    const z = -12.5 + i * 1.3;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 6, 6), poleMat);
    pole.position.set(FX - 5, 3, z);
    g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.72), flagMat);
    flag.position.set(FX - 5, 5.5, z + 0.58);
    flag.rotation.y = -Math.PI / 2 + 0.15;
    g.add(flag);
  }
}

function buildYard(g: THREE.Group, yardFrom: number): void {
  // Sân lát gạch từ sau quầy MPC tới mặt tiền
  const tiles = canvasTex(256, 256, (c) => {
    c.fillStyle = '#b9a99b';
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#9c8a7c';
    c.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i, 256);
      c.moveTo(0, i);
      c.lineTo(256, i);
      c.stroke();
    }
  });
  tiles.wrapS = THREE.RepeatWrapping;
  tiles.wrapT = THREE.RepeatWrapping;
  const yardW = FX - yardFrom;
  tiles.repeat.set(Math.max(1, yardW / 2.3), 14);
  const yard = new THREE.Mesh(new THREE.PlaneGeometry(yardW, 30), new THREE.MeshLambertMaterial({ map: tiles, emissive: 0x16110d }));
  yard.rotation.x = -Math.PI / 2;
  yard.position.set((FX + yardFrom) / 2, 0.025, 0);
  g.add(yard);

  // Bồn cây + cây xanh
  const planter = new THREE.MeshLambertMaterial({ color: 0x64748b });
  const leaf = new THREE.MeshLambertMaterial({ color: 0x2f8a3f, emissive: 0x08200c });
  const trunk = new THREE.MeshLambertMaterial({ color: 0x6b4423 });
  for (const [x, z] of [
    [FX - 6.5, -6],
    [FX - 6.5, 9],
    [3, -11],
    [3, 11],
  ] as const) {
    if (x < yardFrom + 1) continue;
    g.add(box(1.4, 0.5, 1.4, planter, x, 0.25, z));
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 2.2, 6), trunk);
    t.position.set(x, 1.5, z);
    g.add(t);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1.2, 10, 8), leaf);
    crown.position.set(x, 3.1, z);
    crown.scale.y = 0.85;
    g.add(crown);
  }
}

/** Nhóm sinh viên đứng xem gần quầy MPC (tụm 2–3 người) */
export const WATCHER_SPOTS: readonly StudentSpot[] = [
  { x: 2.4, z: -2.6, role: 'student', clip: 'call', bag: 0x1d4ed8 },
  { x: 3.1, z: -1.9, role: 'shopkeeper', clip: 'cheer', bag: 0xdc2626 },
  { x: 5.2, z: 1.6, role: 'student', clip: 'wave', bag: 0x16a34a },
  { x: 5.9, z: 2.5, role: 'vendor', clip: 'stand_idle', bag: 0xf59e0b, snack: true },
  { x: 4.9, z: 3.1, role: 'student', clip: 'call', bag: 0x7c3aed },
  { x: 8.2, z: -4.8, role: 'civilian', clip: 'cheer', bag: 0x0ea5e9 },
  { x: 8.8, z: -4.0, role: 'student', clip: 'stand_idle', bag: 0xe11d48, snack: true },
];

/** Đặt sinh viên theo danh sách vị trí, quay mặt về `lookAt` (local) */
export function placeStudents(group: THREE.Group, spots: readonly StudentSpot[], lookAt: THREE.Vector3): CharacterInstance[] {
  const students: CharacterInstance[] = [];
  for (const s of spots) {
    const st = makeStudent(s.role, s.bag);
    st.root.position.set(s.x, 0, s.z);
    st.root.rotation.y = Math.atan2(-(lookAt.x - s.x), -(lookAt.z - s.z));
    st.controller?.play(s.clip, { loop: true });
    st.controller?.mixer.update(Math.random() * 1.5);
    group.add(st.root);
    if (s.snack) {
      st.root.updateMatrixWorld(true);
      attachToHand(st.foxGroup, makeBanhTrangCuon());
    }
    students.push(st);
  }
  return students;
}

/** Dựng khuôn viên trường + sinh viên (ẩn sẵn, nơi dùng tự bật) */
export function makeCampus(opts: CampusOptions = {}): Campus {
  const group = new THREE.Group();
  buildBuilding(group, opts.title ?? 'TRƯỜNG ĐẠI HỌC MỞ TP. HỒ CHÍ MINH', opts.flags ?? true);
  buildYard(group, opts.yardFrom ?? 0.6);
  bakeStatic(group);
  const students = placeStudents(group, opts.spots ?? WATCHER_SPOTS, opts.lookAt ?? new THREE.Vector3(-2.0, 0, 3.4));
  group.visible = false;
  return { group, students };
}
