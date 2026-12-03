import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { glowSprite } from './GlowSprite';

/**
 * Dựng hình xe cộ chi tiết bằng code (không cần GLB):
 * - Thân ô tô đùn từ mặt cắt bên hông (có vòm bánh, nắp capo, kính lái nghiêng, cốp) + vát mép.
 * - Kính hông theo đúng mặt cắt, bánh xe có lốp + la-zăng, đèn pha / đèn hậu phát sáng, gương, biển số.
 * Quy ước: đầu xe ở -Z (cùng chiều chạy với người chơi), đuôi xe (đèn hậu) ở +Z.
 */

export interface VehicleAnim {
  wheels: THREE.Object3D[];
  hazard: THREE.Mesh[];
}

const PAINTS_SEDAN = [0xe5e7eb, 0x1f2937, 0xb91c1c, 0x1d4ed8, 0x9ca3af, 0x0f766e, 0xf8fafc, 0x7c2d12];
const PAINTS_BUS = [0x16a34a, 0x2563eb, 0xdc2626];
const PAINTS_COACH = [0xf8fafc, 0xfacc15, 0x0ea5e9];

const glass = new THREE.MeshPhongMaterial({ color: 0x0b1626, shininess: 120, specular: 0x8fb3d9, side: THREE.DoubleSide });
const glassLit = new THREE.MeshBasicMaterial({ color: 0xffe9a8, toneMapped: false });
const tire = new THREE.MeshLambertMaterial({ color: 0x0d0f14 });
const rim = new THREE.MeshPhongMaterial({ color: 0xc7ccd6, shininess: 80, specular: 0xffffff });
const trim = new THREE.MeshLambertMaterial({ color: 0x111827 });
const chrome = new THREE.MeshPhongMaterial({ color: 0xd1d5db, shininess: 100, specular: 0xffffff });
const head = new THREE.MeshBasicMaterial({ color: 0xfff6d6, toneMapped: false });
const tail = new THREE.MeshBasicMaterial({ color: 0xff2a1f, toneMapped: false });
const amber = new THREE.MeshBasicMaterial({ color: 0xffb020, toneMapped: false });
const plate = new THREE.MeshLambertMaterial({ color: 0xf8fafc });

const wheelCache: { tire?: THREE.BufferGeometry; rim?: THREE.BufferGeometry; hub?: THREE.BufferGeometry } = {};

function paintMat(color: number): THREE.MeshPhongMaterial {
  return new THREE.MeshPhongMaterial({ color, shininess: 60, specular: 0x555a66 });
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function box(w: number, h: number, l: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
  m.position.set(x, y, z);
  return m;
}

/**
 * Bánh xe: lốp (trụ) + la-zăng + ốc trục. Trả về Group để quay quanh trục X.
 */
function wheel(r: number, w: number): THREE.Group {
  if (!wheelCache.tire) {
    wheelCache.tire = new THREE.CylinderGeometry(1, 1, 1, 18).rotateZ(Math.PI / 2);
    wheelCache.rim = new THREE.CylinderGeometry(0.62, 0.62, 1.04, 10).rotateZ(Math.PI / 2);
    wheelCache.hub = new THREE.CylinderGeometry(0.18, 0.18, 1.1, 6).rotateZ(Math.PI / 2);
  }
  const g = new THREE.Group();
  const t = new THREE.Mesh(wheelCache.tire, tire);
  t.scale.set(w, r, r);
  const rr = new THREE.Mesh(wheelCache.rim, rim);
  rr.scale.set(w, r, r);
  const hb = new THREE.Mesh(wheelCache.hub, trim);
  hb.scale.set(w, r, r);
  // Nan la-zăng để thấy bánh quay
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, r * 1.15, r * 0.14), trim);
  const spoke2 = spoke.clone();
  spoke2.rotation.x = Math.PI / 2;
  g.add(t, rr, hb, spoke, spoke2);
  return g;
}

function addWheels(g: THREE.Group, anim: VehicleAnim, halfTrack: number, zs: number[], r: number, w: number): void {
  for (const z of zs) {
    for (const side of [-1, 1]) {
      const wh = wheel(r, w);
      wh.position.set(side * halfTrack, r, z);
      g.add(wh);
      anim.wheels.push(wh);
    }
  }
}

/** Bóng mờ dưới gầm cho xe "dính" mặt đường */
function shadow(g: THREE.Group, w: number, l: number): void {
  const s = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.15, l * 1.05),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }),
  );
  s.rotation.x = -Math.PI / 2;
  s.position.y = 0.012;
  g.add(s);
}

/**
 * Đùn mặt cắt hông (u = trục dọc, đầu xe ở +u; v = độ cao) thành khối rộng `width`, vát mép.
 * Sau khi xoay: u → -Z (đầu xe về -Z), bề rộng nằm trên trục X.
 */
function extrudeProfile(pts: Array<[number, number]>, width: number, bevel: number, mat: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  geo.rotateY(Math.PI / 2); // (u, v, w) → (w, v, -u)
  return new THREE.Mesh(geo, mat);
}

/** Tấm phẳng theo đa giác mặt cắt (u, v) đặt ở mặt hông x = const (ánh xạ (u, v) → (x, v, -u)) */
function sidePanel(pts: Array<[number, number]>, x: number, mat: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i);
    const v = pos.getY(i);
    pos.setXYZ(i, x, v, -u);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/** Tứ giác 4 đỉnh (kính lái / kính hậu nghiêng) */
function quad(a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, c: THREE.Vector3Tuple, d: THREE.Vector3Tuple, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/** Các điểm vòm bánh xe (đi từ phía đầu về phía đuôi) quanh tâm bánh c */
function arch(c: number, r: number, sill: number): Array<[number, number]> {
  return [
    [c + r + 0.08, sill],
    [c + r + 0.05, r + 0.15],
    [c + r * 0.5, 2 * r + 0.05],
    [c - r * 0.5, 2 * r + 0.05],
    [c - r - 0.05, r + 0.15],
    [c - r - 0.08, sill],
  ];
}

/**
 * Ô tô con 4 chỗ (sedan) / taxi. Kích thước theo hitbox: rộng w, cao h, dài L.
 */
export function buildCar(g: THREE.Group, anim: VehicleAnim, w: number, h: number, L: number, isTaxi: boolean): void {
  const hl = L / 2;
  const r = 0.33;
  const paint = paintMat(isTaxi ? 0xfacc15 : pick(PAINTS_SEDAN));
  // Mặt cắt hông: đuôi (-hl) → đầu (+hl); u dương = đầu xe
  const sill = 0.28;
  const belt = h * 0.6;
  const roof = h - 0.02;
  const profile: Array<[number, number]> = [
    [-hl, sill + 0.06],
    [-hl, belt - 0.02],
    [-hl + 0.18, belt + 0.04], // cốp
    [-hl * 0.55, belt + 0.06],
    [-hl * 0.3, roof], // kính hậu
    [hl * 0.18, roof],
    [hl * 0.45, belt + 0.06], // kính lái
    [hl - 0.15, belt - 0.04], // nắp capo
    [hl, belt - 0.16],
    [hl, sill + 0.06],
    ...arch(hl * 0.62, r, sill), // vòm bánh trước
    ...arch(-hl * 0.62, r, sill), // vòm bánh sau
  ];
  const body = extrudeProfile(profile, w, 0.06, paint);
  g.add(body);

  // Kính hông 2 bên + kính lái + kính hậu
  const win: Array<[number, number]> = [
    [-hl * 0.5, belt + 0.1],
    [-hl * 0.28, roof - 0.06],
    [hl * 0.15, roof - 0.06],
    [hl * 0.4, belt + 0.1],
  ];
  for (const side of [-1, 1]) {
    const p = sidePanel(win, side * (w / 2 + 0.004), glass);
    g.add(p);
    // Trụ B chia 2 cửa
    g.add(box(0.02, roof - belt - 0.12, 0.08, trim, side * (w / 2 + 0.006), (roof + belt) / 2, -0.0));
    // Tay nắm cửa + khe cửa
    g.add(box(0.02, 0.04, 0.16, chrome, side * (w / 2 + 0.008), belt - 0.08, -hl * 0.05));
    g.add(box(0.02, 0.04, 0.16, chrome, side * (w / 2 + 0.008), belt - 0.08, hl * 0.32));
    g.add(box(0.012, belt - sill - 0.1, 0.02, trim, side * (w / 2 + 0.005), (belt + sill) / 2, -hl * 0.12));
    // Gương chiếu hậu
    g.add(box(0.14, 0.1, 0.08, paint, side * (w / 2 + 0.08), belt + 0.14, -hl * 0.38));
  }
  // Kính lái (nghiêng về sau) và kính hậu, dựng đúng theo mặt cắt
  const gw = w / 2 - 0.05;
  g.add(quad([-gw, belt + 0.08, -hl * 0.44], [gw, belt + 0.08, -hl * 0.44], [gw, roof - 0.02, -hl * 0.19], [-gw, roof - 0.02, -hl * 0.19], glass));
  g.add(quad([gw, belt + 0.08, hl * 0.54], [-gw, belt + 0.08, hl * 0.54], [-gw, roof - 0.02, hl * 0.31], [gw, roof - 0.02, hl * 0.31], glass));

  // Đèn hậu (đuôi +Z), đèn pha (đầu -Z), cản, biển số
  for (const side of [-1, 1]) {
    g.add(box(0.36, 0.1, 0.04, tail, side * w * 0.34, belt - 0.12, hl + 0.01));
    g.add(box(0.34, 0.1, 0.04, head, side * w * 0.33, belt - 0.22, -hl - 0.01));
    const hz = box(0.1, 0.08, 0.05, amber, side * w * 0.44, belt - 0.02, hl + 0.02);
    hz.visible = false;
    g.add(hz);
    anim.hazard.push(hz);
  }
  // Quầng sáng đèn (nhìn rõ xe trong đêm / mưa)
  for (const side of [-1, 1]) {
    g.add(glowSprite(0xff2a1f, 0.75, side * w * 0.34, belt - 0.12, hl + 0.08, 0.65));
    g.add(glowSprite(0xfff1c2, 0.95, side * w * 0.33, belt - 0.22, -hl - 0.08, 0.55));
  }
  g.add(box(w * 0.96, 0.14, 0.12, trim, 0, sill + 0.1, hl + 0.02));
  g.add(box(w * 0.96, 0.14, 0.12, trim, 0, sill + 0.12, -hl - 0.02));
  g.add(box(w * 0.5, 0.06, 0.04, trim, 0, belt - 0.26, -hl - 0.03)); // lưới tản nhiệt
  g.add(box(0.42, 0.12, 0.02, plate, 0, sill + 0.24, hl + 0.06));

  if (isTaxi) {
    const sign = box(0.6, 0.16, 0.26, new THREE.MeshBasicMaterial({ color: 0xfff7c2, toneMapped: false }), 0, roof + 0.09, 0);
    g.add(sign);
    // Dải ca-rô hông taxi
    for (const side of [-1, 1]) g.add(box(0.012, 0.08, L * 0.62, trim, side * (w / 2 + 0.006), belt - 0.2, 0));
  }

  addWheels(g, anim, w / 2 - 0.12, [hl * 0.62, -hl * 0.62], r, 0.22);
  // Gầm xe tối để không hở ánh sáng
  g.add(box(w * 0.86, 0.12, L * 0.8, trim, 0, sill - 0.02, 0));
  shadow(g, w, L);
}

/**
 * Xe buýt thành phố / xe khách: khối bo tròn, dải cửa sổ sáng đèn, cửa lên xuống, bảng LED tuyến.
 */
export function buildBus(g: THREE.Group, anim: VehicleAnim, w: number, h: number, L: number, coach: boolean): void {
  const hl = L / 2;
  const r = 0.46;
  const color = coach ? pick(PAINTS_COACH) : pick(PAINTS_BUS);
  const paint = paintMat(color);
  const floor = 0.42;
  const bodyH = h - floor;
  const body = new THREE.Mesh(new RoundedBoxGeometry(w, bodyH, L, 3, 0.14), paint);
  body.position.y = floor + bodyH / 2;
  g.add(body);

  const winBottom = floor + bodyH * (coach ? 0.52 : 0.42);
  const winTop = floor + bodyH * 0.9;
  const winMat = coach ? glass : glassLit;
  for (const side of [-1, 1]) {
    // Dải kính liền (xe khách kính màu) hoặc từng ô sáng đèn (xe buýt)
    if (coach) {
      g.add(box(0.03, winTop - winBottom, L * 0.86, glass, side * (w / 2 + 0.005), (winTop + winBottom) / 2, 0));
    } else {
      const n = Math.max(3, Math.round(L / 1.5));
      for (let i = 0; i < n; i++) {
        const z = -hl + 0.9 + (i + 0.5) * ((L - 1.8) / n);
        g.add(box(0.03, winTop - winBottom, ((L - 1.8) / n) * 0.82, winMat, side * (w / 2 + 0.005), (winTop + winBottom) / 2, z));
      }
    }
    // Dải sơn trang trí + chữ trên hông
    g.add(box(0.02, 0.18, L * 0.92, coach ? new THREE.MeshLambertMaterial({ color: 0xdc2626 }) : chrome, side * (w / 2 + 0.008), winBottom - 0.22, 0));
    // Gương to dạng tai thỏ
    g.add(box(0.06, 0.32, 0.06, trim, side * (w / 2 + 0.12), winTop - 0.1, -hl - 0.1));
  }
  // Cửa lên xuống bên phải (phía vỉa hè)
  g.add(box(0.03, bodyH * 0.8, 1.0, glass, w / 2 + 0.01, floor + bodyH * 0.42, -hl + 1.3));
  if (!coach) g.add(box(0.03, bodyH * 0.8, 1.0, glass, w / 2 + 0.01, floor + bodyH * 0.42, hl * 0.25));

  // Kính lái lớn + bảng LED tuyến phía trước
  g.add(box(w * 0.9, bodyH * 0.42, 0.04, glass, 0, floor + bodyH * 0.62, -hl - 0.005));
  const led = box(w * 0.7, 0.22, 0.05, new THREE.MeshBasicMaterial({ color: 0xff9f1a, toneMapped: false }), 0, floor + bodyH * 0.92, -hl - 0.02);
  g.add(led);
  // Kính hậu + LED số tuyến phía sau (hướng người chơi)
  g.add(box(w * 0.8, bodyH * 0.3, 0.04, coach ? glass : glassLit, 0, floor + bodyH * 0.66, hl + 0.005));
  g.add(box(0.7, 0.2, 0.05, new THREE.MeshBasicMaterial({ color: 0xff9f1a, toneMapped: false }), 0, floor + bodyH * 0.9, hl + 0.02));

  for (const side of [-1, 1]) {
    g.add(box(0.22, 0.42, 0.05, tail, side * w * 0.4, floor + 0.45, hl + 0.02));
    g.add(box(0.3, 0.16, 0.05, head, side * w * 0.34, floor + 0.32, -hl - 0.02));
    const hz = box(0.12, 0.12, 0.06, amber, side * w * 0.43, floor + 0.85, hl + 0.03);
    hz.visible = false;
    g.add(hz);
    anim.hazard.push(hz);
  }
  for (const side of [-1, 1]) {
    g.add(glowSprite(0xff2a1f, 1.0, side * w * 0.4, floor + 0.45, hl + 0.1, 0.6));
    g.add(glowSprite(0xfff1c2, 1.1, side * w * 0.34, floor + 0.32, -hl - 0.1, 0.5));
  }
  g.add(box(w * 0.98, 0.22, 0.14, trim, 0, floor + 0.05, hl + 0.04));
  g.add(box(w * 0.98, 0.22, 0.14, trim, 0, floor + 0.05, -hl - 0.04));
  g.add(box(0.5, 0.14, 0.02, plate, 0, floor + 0.2, hl + 0.12));
  // Điều hoà trên nóc
  g.add(box(w * 0.55, 0.22, L * 0.25, new THREE.MeshLambertMaterial({ color: 0xd1d5db }), 0, h + 0.1, -hl * 0.2));

  const axles = coach ? [-hl + 1.5, hl - 2.0, hl - 3.1] : [-hl + 1.4, hl - 1.8];
  addWheels(g, anim, w / 2 - 0.2, axles, r, 0.3);
  g.add(box(w * 0.9, 0.3, L * 0.95, trim, 0, floor - 0.05, 0));
  shadow(g, w, L);
}

/** Chữ dán hông xe (canvas) */
function sideLabel(text: string, bg: string, fg: string): THREE.MeshBasicMaterial {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 96);
    g.fillStyle = fg;
    g.font = 'bold 64px "Anton SC", Impact, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 52);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
}

/**
 * Xe ưu tiên (cấp cứu trắng sọc đỏ / cứu hoả đỏ) dạng hộp: cabin thấp ở đầu (-Z), thùng sau,
 * cụm đèn còi trên nóc. `blink` nhận đèn đỏ nhấp nháy, đèn xanh sáng liên tục.
 */
export function buildEmergency(g: THREE.Group, anim: VehicleAnim, blink: THREE.Mesh[], w: number, h: number, L: number, fire: boolean): void {
  const hl = L / 2;
  const r = fire ? 0.42 : 0.34;
  const body = paintMat(fire ? 0xc8161d : 0xf8fafc);
  const cabL = fire ? 2.1 : 1.6;
  const cabH = h * (fire ? 0.82 : 0.78);
  // Thùng sau + cabin trước
  g.add(box(w, h - 0.3, L - cabL, body, 0, 0.3 + (h - 0.3) / 2, (L - cabL) / 2 - hl + cabL));
  g.add(box(w, cabH - 0.3, cabL, body, 0, 0.3 + (cabH - 0.3) / 2, -hl + cabL / 2));
  // Kính lái + kính cửa cabin
  g.add(box(w * 0.9, cabH * 0.32, 0.04, glass, 0, cabH * 0.72, -hl - 0.01));
  for (const side of [-1, 1]) g.add(box(0.02, cabH * 0.3, cabL * 0.55, glass, side * (w / 2 + 0.005), cabH * 0.72, -hl + cabL * 0.45));
  // Sọc + chữ hông
  const label = sideLabel(fire ? 'CỨU HOẢ 114' : 'CẤP CỨU 115', fire ? '#f5f5f5' : '#d61f1f', fire ? '#c8161d' : '#ffffff');
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(L - cabL - 0.3, 0.42), label);
    p.rotation.y = side * (Math.PI / 2);
    p.position.set(side * (w / 2 + 0.01), h * 0.55, (L - cabL) / 2 - hl + cabL);
    g.add(p);
  }
  if (fire) {
    // Thang + cuộn vòi trên nóc
    const steel = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    for (const x of [-0.32, 0.32]) g.add(box(0.06, 0.06, L - cabL, steel, x, h + 0.12, (L - cabL) / 2 - hl + cabL));
    for (let z = -hl + cabL + 0.3; z < hl - 0.2; z += 0.45) g.add(box(0.64, 0.04, 0.05, steel, 0, h + 0.12, z));
  } else {
    // Chữ thập đỏ trên đuôi
    const red = new THREE.MeshBasicMaterial({ color: 0xd61f1f, toneMapped: false });
    g.add(box(0.5, 0.14, 0.02, red, 0, h * 0.6, hl + 0.01));
    g.add(box(0.14, 0.5, 0.02, red, 0, h * 0.6, hl + 0.01));
  }
  // Đèn pha + đèn hậu
  for (const side of [-1, 1]) {
    g.add(box(0.26, 0.14, 0.03, head, side * (w / 2 - 0.22), 0.6, -hl - 0.02));
    g.add(box(0.18, 0.22, 0.03, tail, side * (w / 2 - 0.16), 0.7, hl + 0.02));
  }
  // Cụm đèn còi trên nóc cabin: đỏ nháy + xanh sáng, có quầng sáng
  const red = new THREE.MeshBasicMaterial({ color: 0xff2a1f, toneMapped: false });
  const blue = new THREE.MeshBasicMaterial({ color: 0x3b82f6, toneMapped: false });
  const redLamp = box(w * 0.4, 0.14, 0.26, red, -w * 0.22, cabH + 0.08, -hl + cabL * 0.5);
  const blueLamp = box(w * 0.4, 0.14, 0.26, blue, w * 0.22, cabH + 0.08, -hl + cabL * 0.5);
  g.add(redLamp, blueLamp);
  blink.push(redLamp);
  const halo = glowSprite(0xff3b30, 2.6, -w * 0.22, cabH + 0.1, -hl + cabL * 0.5, 0.85);
  g.add(halo);
  blink.push(halo as unknown as THREE.Mesh);
  g.add(glowSprite(0x3b82f6, 1.8, w * 0.22, cabH + 0.1, -hl + cabL * 0.5, 0.6));
  addWheels(g, anim, w / 2 - 0.1, [-hl + cabL * 0.55, hl - 0.75], r, 0.26);
  shadow(g, w, L);
}
