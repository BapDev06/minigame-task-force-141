import * as THREE from 'three';
import { AnimationLibrary } from '../characters/AnimationLibrary';
import { glowSprite } from './GlowSprite';

/**
 * Trụ sở Công an phường (phố xuất phát, cảnh menu + mở đầu): nhà 2 tầng sơn vàng,
 * mái ngói đỏ, ban công lan can, huy hiệu Công an trên đầu hồi, biển tên lớn, băng rôn,
 * cửa kính sáng đèn, cửa sổ song sắt, chòi gác, cột cờ, xe máy công an đỗ trước cửa.
 * Toạ độ local: mặt tiền quay về -X (phía đường) tại x = -3.5, cửa chính ở z = 0. Cờ tên 'flag' (MenuScene vẫy).
 */
const HALF_W = 4.6; // nửa chiều dài mặt tiền (theo Z)
const FRONT = -3.5;

function lam(color: number, emissive = 0x000000): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color, emissive });
}

function box(g: THREE.Group, sx: number, sy: number, sz: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d');
  if (c) draw(c);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Bảng phẳng dán mặt tiền (quay về -X) */
function facade(g: THREE.Group, w: number, h: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.rotation.y = -Math.PI / 2;
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

function star(c: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r : r * 0.4;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  c.closePath();
  c.fill();
}

/** Huy hiệu tròn cách điệu: nền đỏ, sao vàng, vành bông lúa vàng, viền vàng */
function drawEmblem(c: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  c.fillStyle = '#d4a017';
  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#c81e1e';
  c.beginPath();
  c.arc(cx, cy, r * 0.82, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#ffd400';
  star(c, cx, cy - r * 0.06, r * 0.5);
  // Bông lúa 2 bên
  c.strokeStyle = '#ffd400';
  c.lineWidth = r * 0.07;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 2 + s * (0.5 + i * 0.32);
      c.beginPath();
      c.ellipse(cx + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68, r * 0.09, r * 0.045, a, 0, Math.PI * 2);
      c.stroke();
    }
  }
}

function buildBody(g: THREE.Group): void {
  const yellow = lam(0xf3c623, 0x2a2000);
  const trim = lam(0xf8fafc, 0x1e2533);
  const roofMat = lam(0xa63a24, 0x240a05);
  // 2 tầng + gờ trắng giữa tầng + chân tường xám
  box(g, 7, 3.4, HALF_W * 2, yellow, 0, 1.7, 0);
  box(g, 6.6, 3.0, HALF_W * 2 - 0.4, yellow, 0.2, 4.9, 0);
  box(g, 7.3, 0.22, HALF_W * 2 + 0.3, trim, -0.05, 3.45, 0);
  box(g, 7.1, 0.5, HALF_W * 2 + 0.1, lam(0x64748b), 0, 0.25, 0);
  // Mái ngói 2 mái dốc + tường đầu hồi
  for (const s of [-1, 1]) {
    const r = box(g, 4.2, 0.18, HALF_W * 2 + 0.6, roofMat, 0.2 + s * 1.75, 7.25, 0);
    r.rotation.z = s * 0.55;
  }
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-3.3, 0);
  gableShape.lineTo(3.3, 0);
  gableShape.lineTo(0, 1.95);
  gableShape.closePath();
  for (const z of [-HALF_W + 0.25, HALF_W - 0.25]) {
    const gable = new THREE.Mesh(new THREE.ShapeGeometry(gableShape), yellow);
    gable.position.set(0.2, 6.4, z);
    g.add(gable);
  }
  // Mái đua tầng 1 (sảnh) + cột trắng
  box(g, 1.6, 0.16, 3.6, trim, FRONT - 0.8, 3.0, 0);
  for (const z of [-1.6, 1.6]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.6, 10), trim);
    col.position.set(FRONT - 1.45, 1.55, z);
    g.add(col);
  }
  // Bậc thềm
  box(g, 1.6, 0.18, 3.4, lam(0x94a3b8), FRONT - 0.8, 0.09, 0);
  box(g, 0.9, 0.36, 3.0, lam(0xa3b1c2), FRONT - 0.45, 0.18, 0);
  // Ban công tầng 2 + lan can
  box(g, 1.1, 0.14, HALF_W * 2 - 0.6, trim, FRONT - 0.15, 3.62, 0);
  const rail = lam(0xe5e7eb);
  box(g, 0.06, 0.06, HALF_W * 2 - 0.6, rail, FRONT - 0.66, 4.55, 0);
  for (let z = -HALF_W + 0.4; z <= HALF_W - 0.4; z += 0.35) box(g, 0.04, 0.85, 0.04, rail, FRONT - 0.66, 4.12, z);
}

function buildFront(g: THREE.Group): void {
  const x = FRONT - 0.02;
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff1c2, toneMapped: false });
  const warm = new THREE.MeshBasicMaterial({ color: 0xffe2a0, toneMapped: false });
  const frame = lam(0x334155);
  // Cửa kính 2 cánh sáng đèn + khung
  facade(g, 2.0, 2.3, glow, x, 1.65, 0);
  box(g, 0.08, 2.45, 0.08, frame, x - 0.03, 1.65, 0);
  box(g, 0.08, 0.1, 2.1, frame, x - 0.03, 2.85, 0);
  // Cửa sổ tầng 1 có song sắt
  for (const z of [-3.1, 3.1]) {
    facade(g, 1.3, 1.2, warm, x, 1.9, z);
    for (let i = -2; i <= 2; i++) box(g, 0.04, 1.2, 0.04, frame, x - 0.05, 1.9, z + i * 0.26);
  }
  // Cửa sổ tầng 2 + cửa chớp xanh
  const shutter = lam(0x15803d, 0x03200c);
  for (const z of [-2.8, 0, 2.8]) {
    facade(g, 1.1, 1.3, z === 0 ? glow : warm, FRONT + 0.18, 4.5, z);
    for (const s of [-1, 1]) {
      const sh = box(g, 0.05, 1.3, 0.5, shutter, FRONT + 0.15, 4.5, z + s * 0.82);
      sh.rotation.y = s * 0.5;
    }
  }
  // Đèn cửa + quầng sáng
  g.add(glowSprite(0xfff1c2, 2.8, FRONT - 1.2, 1.4, 0, 0.55));
  for (const z of [-1.9, 1.9]) {
    box(g, 0.2, 0.3, 0.2, new THREE.MeshBasicMaterial({ color: 0xfff7d6, toneMapped: false }), FRONT - 0.15, 2.7, z);
  }
  const lamp = new THREE.PointLight(0xffe7b0, 10, 12, 1.6);
  lamp.position.set(FRONT - 1.6, 2.6, 0);
  g.add(lamp);
}

function buildSigns(g: THREE.Group): void {
  // Biển tên lớn: huy hiệu + CÔNG AN PHƯỜNG + dòng phụ
  const signTex = canvasTex(1024, 220, (c) => {
    const grad = c.createLinearGradient(0, 0, 0, 220);
    grad.addColorStop(0, '#c81e1e');
    grad.addColorStop(1, '#8f1111');
    c.fillStyle = grad;
    c.fillRect(0, 0, 1024, 220);
    c.strokeStyle = '#ffd400';
    c.lineWidth = 8;
    c.strokeRect(8, 8, 1008, 204);
    drawEmblem(c, 110, 110, 80);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#ffd400';
    c.font = 'bold 104px "Anton SC", Impact, sans-serif';
    c.fillText('CÔNG AN PHƯỜNG', 580, 92);
    c.fillStyle = '#ffffff';
    c.font = '600 34px "Playpen Sans", sans-serif';
    c.fillText('TRỤ SỞ LÀM VIỆC · TRỰC BAN 24/7', 580, 178);
  });
  // Biển trên tầng 2, phía trên dãy cửa sổ
  facade(g, 6.0, 1.25, new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false }), FRONT + 0.17, 5.78, 0);

  // Băng rôn đỏ chữ vàng trên ban công
  const banner = canvasTex(1024, 96, (c) => {
    c.fillStyle = '#d61f1f';
    c.fillRect(0, 0, 1024, 96);
    c.fillStyle = '#ffe14d';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 56px "Anton SC", Impact, sans-serif';
    c.fillText('CÔNG AN NHÂN DÂN · VÌ NƯỚC QUÊN THÂN, VÌ DÂN PHỤC VỤ', 512, 52);
  });
  facade(g, 7.8, 0.55, new THREE.MeshBasicMaterial({ map: banner, toneMapped: false }), FRONT - 0.7, 4.15, 0);

  // Đầu hồi tam giác phía trước (mặt tiền) + huy hiệu tròn
  const ped = new THREE.Shape();
  ped.moveTo(-2.2, 0);
  ped.lineTo(2.2, 0);
  ped.lineTo(0, 1.5);
  ped.closePath();
  const pediment = new THREE.Mesh(new THREE.ShapeGeometry(ped), lam(0xf3c623, 0x2a2000));
  pediment.rotation.y = -Math.PI / 2;
  pediment.position.set(FRONT + 0.16, 6.4, 0);
  g.add(pediment);
  box(g, 0.2, 0.14, 4.6, lam(0xf8fafc, 0x1e2533), FRONT + 0.1, 6.42, 0);
  const emblem = canvasTex(256, 256, (c) => drawEmblem(c, 128, 128, 120));
  facade(g, 1.05, 1.05, new THREE.MeshBasicMaterial({ map: emblem, transparent: true, toneMapped: false }), FRONT + 0.12, 6.95, 0);

  // Bảng tin cạnh cửa
  const board = canvasTex(256, 192, (c) => {
    c.fillStyle = '#1e3a8a';
    c.fillRect(0, 0, 256, 192);
    c.fillStyle = '#f8fafc';
    for (let i = 0; i < 4; i++) c.fillRect(18 + (i % 2) * 118, 46 + Math.floor(i / 2) * 70, 102, 58);
    c.fillStyle = '#ffd400';
    c.font = 'bold 26px "Anton SC", Impact, sans-serif';
    c.textAlign = 'center';
    c.fillText('BẢNG TIN', 128, 32);
  });
  facade(g, 1.1, 0.82, new THREE.MeshBasicMaterial({ map: board, toneMapped: false }), FRONT - 0.03, 1.7, -1.75);
}

/** Chòi gác + cột cờ + chậu cây + xe máy công an đỗ */
function buildYardProps(g: THREE.Group): void {
  // Chòi gác nhỏ góc trái
  const booth = new THREE.Group();
  box(booth, 1.1, 2.1, 1.1, lam(0xf3c623, 0x2a2000), 0, 1.05, 0);
  box(booth, 1.3, 0.12, 1.3, lam(0xa63a24), 0, 2.16, 0);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.6), new THREE.MeshBasicMaterial({ color: 0xfff1c2, toneMapped: false }));
  win.rotation.y = -Math.PI / 2;
  win.position.set(-0.56, 1.4, 0);
  booth.add(win);
  booth.position.set(FRONT - 1.6, 0, -HALF_W + 0.7);
  g.add(booth);

  // Cột cờ + cờ đỏ sao vàng (vẫy ở MenuScene)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 7.5, 8), lam(0xd1d5db));
  pole.position.set(FRONT - 1.6, 3.75, HALF_W - 0.6);
  g.add(pole);
  const flagTex = canvasTex(150, 100, (c) => {
    c.fillStyle = '#da251d';
    c.fillRect(0, 0, 150, 100);
    c.fillStyle = '#ffcd00';
    star(c, 75, 52, 30);
  });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.86), new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide }));
  flag.position.set(FRONT - 1.6, 7.0, HALF_W - 1.27);
  flag.rotation.y = Math.PI / 2;
  flag.name = 'flag';
  g.add(flag);

  // Chậu cây 2 bên thềm
  const pot = lam(0x7c2d12);
  const leaf = lam(0x2f8a3f, 0x08200c);
  for (const z of [-2.2, 2.2]) {
    box(g, 0.5, 0.5, 0.5, pot, FRONT - 1.7, 0.25, z);
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), leaf);
    bush.position.set(FRONT - 1.7, 0.85, z);
    g.add(bush);
  }

}

/** 2 xe máy công an đỗ chéo cạnh chòi gác (gọi sau khi tải xong model GLB) */
export function addStationBikes(station: THREE.Object3D): void {
  const bike = AnimationLibrary.getInstance().getModel('bike_congan');
  if (!bike) return;
  for (let i = 0; i < 2; i++) {
    const b = bike.scene.clone(true);
    b.scale.setScalar(1.3);
    b.position.set(FRONT - 1.3, 0, -2.3 - i * 0.9);
    b.rotation.y = -Math.PI / 2 + 0.5;
    station.add(b);
  }
}

export function makePoliceStation(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'PoliceStation';
  buildBody(g);
  buildFront(g);
  buildSigns(g);
  buildYardProps(g);
  return g;
}
