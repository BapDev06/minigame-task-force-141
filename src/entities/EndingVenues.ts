import * as THREE from 'three';
import { bakeStatic } from '../world/StaticBaker';
import type { CharacterInstance } from '../characters/CharacterFactory';
import { placeStudents, type StudentSpot } from './CampusProps';
import { glowSprite } from './GlowSprite';

/**
 * Bối cảnh cảnh kết:
 * - Công viên Phù Đổng (kết thường): hội chợ sinh viên nhiều gian hàng, gian MPC đặt ở gốc toạ độ.
 * - Cột điện + vòng sao chóng mặt (kết ngập nước: cướp trượt nước đâm cột).
 * Toạ độ local của công viên giống khuôn viên trường: gốc = quầy MPC, +X đi xa khỏi lòng đường.
 */
export interface Park {
  group: THREE.Group;
  students: CharacterInstance[];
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

function box(sx: number, sy: number, sz: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(x, y, z);
  return m;
}

/** Bảng chữ quay mặt về -X (phía đường) */
function signPlane(w: number, h: number, tex: THREE.Texture, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
  m.rotation.y = -Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}

/** Cổng biển tên công viên: 2 trụ + bảng chữ lớn */
function buildGateSign(g: THREE.Group): void {
  const tex = canvasTex(1024, 256, (c) => {
    const grad = c.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#14532d');
    grad.addColorStop(1, '#0b3b20');
    c.fillStyle = grad;
    c.fillRect(0, 0, 1024, 256);
    c.strokeStyle = '#facc15';
    c.lineWidth = 10;
    c.strokeRect(10, 10, 1004, 236);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#fde68a';
    c.font = 'bold 108px "Anton SC", Impact, serif';
    c.fillText('CÔNG VIÊN PHÙ ĐỔNG', 512, 112);
    c.fillStyle = '#ffffff';
    c.font = '600 38px "Playpen Sans", sans-serif';
    c.fillText('Hội chợ sinh viên · Ngày hội CLB', 512, 200);
  });
  const post = new THREE.MeshLambertMaterial({ color: 0x78350f, emissive: 0x1c0a02 });
  for (const z of [-3.4, 3.4]) g.add(box(0.35, 5.2, 0.35, post, 7.5, 2.6, z + 4));
  g.add(signPlane(7.2, 1.8, tex, 7.3, 4.6, 4));
  const back = box(0.15, 1.9, 7.3, post, 7.45, 4.6, 4);
  g.add(back);
}

/** Lều gian hàng hội chợ: quầy + 4 cột + mái sọc + bảng tên, mặt quay ra đường */
function buildStall(g: THREE.Group, x: number, z: number, name: string, color: string): void {
  const stall = new THREE.Group();
  const stripe = canvasTex(128, 64, (c) => {
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 === 0 ? color : '#ffffff';
      c.fillRect(i * 16, 0, 16, 64);
    }
  });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.8, 4), new THREE.MeshLambertMaterial({ map: stripe, emissive: 0x1a1a1a }));
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 2.65;
  stall.add(roof);
  const pole = new THREE.MeshLambertMaterial({ color: 0xe5e7eb });
  for (const dx of [-1.1, 1.1]) for (const dz of [-1.1, 1.1]) stall.add(box(0.07, 2.3, 0.07, pole, dx, 1.15, dz));
  stall.add(box(0.7, 0.9, 2.1, new THREE.MeshLambertMaterial({ color: 0xf8fafc, emissive: 0x1e2533 }), -0.8, 0.45, 0));
  const label = canvasTex(512, 128, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, 512, 128);
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 72px "Anton SC", Impact, serif';
    c.fillText(name, 256, 68);
  });
  stall.add(signPlane(2.0, 0.5, label, -1.16, 2.05, 0));
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff1b8, toneMapped: false }));
  lamp.position.set(-0.6, 2.15, 0);
  stall.add(lamp);
  stall.position.set(x, 0, z);
  g.add(stall);
}

/** Bãi cỏ + lối đi lát gạch + cây xanh + cột đèn + dây đèn trang trí */
function buildGrounds(g: THREE.Group): void {
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(22, 44), new THREE.MeshLambertMaterial({ color: 0x2f6b34, emissive: 0x0a1f0c }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(12.4, 0.02, 2);
  g.add(grass);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 44), new THREE.MeshLambertMaterial({ color: 0xb9a99b, emissive: 0x16110d }));
  path.rotation.x = -Math.PI / 2;
  path.position.set(0.4, 0.03, 2);
  g.add(path);

  const leaf = new THREE.MeshLambertMaterial({ color: 0x2f8a3f, emissive: 0x08200c });
  const trunk = new THREE.MeshLambertMaterial({ color: 0x6b4423 });
  const trees: Array<[number, number, number]> = [
    [11, -9, 1.6],
    [14, -2, 2],
    [12.5, 8, 1.8],
    [16, 14, 2.2],
    [10, 18, 1.5],
    [17.5, 4, 2.1],
    [9.5, -15, 1.7],
  ];
  for (const [x, z, r] of trees) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 2.6, 6), trunk);
    t.position.set(x, 1.3, z);
    g.add(t);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), leaf);
    crown.position.set(x, 2.6 + r * 0.8, z);
    crown.scale.y = 0.85;
    g.add(crown);
  }

  // Cột đèn công viên (bóng phát sáng + quầng sáng giả, không dùng đèn thật cho nhẹ máy)
  const lampMat = new THREE.MeshLambertMaterial({ color: 0x1f2937 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff1cc, toneMapped: false });
  for (const z of [-8, 2, 12]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.6, 6), lampMat);
    post.position.set(2.6, 1.8, z + 2.5);
    g.add(post);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bulbMat);
    bulb.position.set(2.6, 3.7, z + 2.5);
    g.add(bulb);
  }
  for (const z of [-8, 2, 12]) g.add(glowSprite(0xffe2a8, 2.2, 2.6, 3.7, z + 2.5, 0.6));

  // Dây đèn trang trí vắt qua các gian hàng
  const colors = [0xf87171, 0xfacc15, 0x4ade80, 0x60a5fa];
  const dotGeo = new THREE.SphereGeometry(0.06, 6, 4);
  const dotMats = colors.map((c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const dot = new THREE.Mesh(dotGeo, dotMats[i % dotMats.length]);
    dot.position.set(1.6, 3.1 - Math.sin(((u * 4) % 1) * Math.PI) * 0.45, -12 + u * 30);
    g.add(dot);
  }
}

/** Đông sinh viên dạo hội chợ, quay về chỗ tên cướp nằm (local ~(-2, 3.4)) */
const PARK_SPOTS: readonly StudentSpot[] = [
  { x: 2.2, z: -2.4, role: 'student', clip: 'call', bag: 0x1d4ed8 },
  { x: 2.9, z: -1.7, role: 'shopkeeper', clip: 'cheer', bag: 0xdc2626 },
  { x: 1.8, z: 6.8, role: 'student', clip: 'wave', bag: 0x16a34a },
  { x: 2.6, z: 7.6, role: 'vendor', clip: 'stand_idle', bag: 0xf59e0b, snack: true },
  { x: 1.5, z: 8.6, role: 'student', clip: 'call', bag: 0x7c3aed },
  { x: 5.4, z: 1.4, role: 'student', clip: 'cheer', bag: 0x0ea5e9 },
  { x: 6.0, z: 2.3, role: 'civilian', clip: 'stand_idle', bag: 0xe11d48, snack: true },
  { x: 2.4, z: 12.5, role: 'student', clip: 'wave', bag: 0x14b8a6 },
  { x: 3.1, z: 13.3, role: 'shopkeeper', clip: 'stand_idle', bag: 0xa855f7 },
  { x: 6.2, z: 9.8, role: 'student', clip: 'cheer', bag: 0xf97316 },
  { x: 7.6, z: -4.5, role: 'student', clip: 'call', bag: 0x22c55e },
  { x: 1.4, z: -6.2, role: 'civilian', clip: 'wave', bag: 0x3b82f6 },
];

export function makePark(): Park {
  const group = new THREE.Group();
  buildGrounds(group);
  buildGateSign(group);
  // Gian MPC (GLB) đặt ở gốc toạ độ bởi CutsceneSystem; các gian khác xếp dọc lối đi
  const stalls: Array<[number, number, string, string]> = [
    [3.2, 5.0, 'TRÀ SỮA', '#db2777'],
    [3.2, 10.4, 'SÁCH CŨ', '#2563eb'],
    [3.2, 15.8, 'HANDMADE', '#ea580c'],
    [3.2, -5.4, 'CLB GUITAR', '#7c3aed'],
    [3.2, -10.8, 'ẨM THỰC', '#16a34a'],
  ];
  for (const [x, z, name, color] of stalls) buildStall(group, x, z, name, color);
  bakeStatic(group);
  const students = placeStudents(group, PARK_SPOTS, new THREE.Vector3(-2.0, 0, 3.4));
  group.visible = false;
  return { group, students };
}

/** Cột điện bê tông + xà ngang + sứ cách điện (cướp trượt nước đâm vào) */
export function makePowerPole(): THREE.Group {
  const g = new THREE.Group();
  const concrete = new THREE.MeshLambertMaterial({ color: 0x9ca3af, emissive: 0x1f2937 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 8, 8), concrete);
  pole.position.y = 4;
  g.add(pole);
  g.add(box(0.12, 0.12, 1.8, concrete, 0, 7.2, 0));
  const porcelain = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
  for (const z of [-0.75, 0, 0.75]) {
    const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 6), porcelain);
    ins.position.set(0, 7.36, z);
    g.add(ins);
  }
  // Biển cảnh báo vàng
  g.add(box(0.03, 0.35, 0.3, new THREE.MeshBasicMaterial({ color: 0xfacc15, toneMapped: false }), -0.17, 2.2, 0));
  g.visible = false;
  return g;
}

/** Vòng sao vàng quay trên đầu (choáng). Gọi spinDizzyStars mỗi khung hình */
export function makeDizzyStars(): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 0.14 : 0.06;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false });
  const mat = new THREE.MeshBasicMaterial({ color: 0xfde047, toneMapped: false });
  for (let i = 0; i < 5; i++) {
    const star = new THREE.Mesh(geo, mat);
    star.userData.phase = (i / 5) * Math.PI * 2;
    g.add(star);
  }
  g.visible = false;
  return g;
}

export function spinDizzyStars(stars: THREE.Group, t: number): void {
  for (const s of stars.children) {
    const a = (s.userData.phase as number) + t * 4;
    s.position.set(Math.cos(a) * 0.42, Math.sin(a * 2) * 0.06, Math.sin(a) * 0.42);
    s.rotation.y = t * 6;
  }
}
