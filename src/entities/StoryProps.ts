import * as THREE from 'three';
import { VOUCHER, VOUCHER_BADGE } from '../data/ending';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AnimationLibrary } from '../characters/AnimationLibrary';
import { glowSprite } from './GlowSprite';

/**
 * Đạo cụ cốt truyện dựng bằng code (không cần GLB): chó Shiba "cậu Vàng", balo, điếu cày vàng,
 * ví, điện thoại, bàn trà đá, laptop, đồn công an, voucher MPC, túi bánh tráng.
 * Mọi hình đều nhỏ gọn, ít đa giác.
 */

const lam = (color: number): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color });
const phong = (color: number, shininess = 80): THREE.MeshPhongMaterial =>
  new THREE.MeshPhongMaterial({ color, shininess, specular: 0x888866 });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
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
  return t;
}

/** Trạng thái hoạt ảnh của chó GLB (lưu trong userData của nhóm ngoài) */
interface DogRig {
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  current: string;
  lastT: number;
}

/**
 * Chó Shiba "cậu Vàng": dùng model public/models/mrgold.glb (đã rig, clip Idle/Walk/Run/Sit/Bark/HeadPat/Jump).
 * Thiếu file thì dựng hình khối bằng code. Nhóm ngoài giữ scale 1 (cutscene đặt lại scale khi gắn lên xe cướp).
 */
export function makeDog(): THREE.Group {
  const gltf = AnimationLibrary.getInstance().getModel('mrgold');
  if (!gltf) return makeProceduralDog();
  const g = new THREE.Group();
  g.name = 'dog';
  const model = SkeletonUtils.clone(gltf.scene);
  // Model nhìn về +Z, chó trong cutscene đi về -Z
  model.rotation.y = Math.PI;
  model.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.frustumCulled = false;
    }
  });
  g.add(model);
  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map<string, THREE.AnimationAction>();
  for (const clip of gltf.animations) actions.set(clip.name, mixer.clipAction(clip));
  const rig: DogRig = { mixer, actions, current: '', lastT: -1 };
  g.userData.dogRig = rig;
  setDogClip(g, 'Idle', 0);
  return g;
}

/** Đổi clip của chó GLB (Idle / Walk / Run / Sit / Bark / HeadPat / Jump) */
export function setDogClip(dog: THREE.Object3D, name: string, fade = 0.2): void {
  const rig = dog.userData.dogRig as DogRig | undefined;
  if (!rig || rig.current === name) return;
  const next = rig.actions.get(name);
  if (!next) return;
  const prev = rig.actions.get(rig.current);
  next.reset().play();
  if (prev && fade > 0) prev.crossFadeTo(next, fade, false);
  else prev?.stop();
  rig.current = name;
  if (fade === 0) rig.mixer.update(0);
}

function makeProceduralDog(): THREE.Group {
  const g = new THREE.Group();
  const fur = lam(0xd98c3a);
  const cream = lam(0xf5e6c8);
  const dark = lam(0x2b1d12);
  const body = mesh(new THREE.CapsuleGeometry(0.15, 0.36, 4, 8), fur, 0, 0.34, 0);
  body.rotation.x = Math.PI / 2;
  const belly = mesh(new THREE.CapsuleGeometry(0.11, 0.3, 4, 8), cream, 0, 0.29, 0);
  belly.rotation.x = Math.PI / 2;
  const head = mesh(new THREE.SphereGeometry(0.14, 12, 10), fur, 0, 0.52, -0.3);
  const snout = mesh(new THREE.SphereGeometry(0.075, 10, 8), cream, 0, 0.48, -0.42);
  const nose = mesh(new THREE.SphereGeometry(0.022, 6, 6), dark, 0, 0.5, -0.49);
  g.add(body, belly, head, snout, nose);
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.055, 0.12, 4), fur, s * 0.075, 0.66, -0.3);
    ear.rotation.z = -s * 0.25;
    const eye = mesh(new THREE.SphereGeometry(0.018, 6, 6), dark, s * 0.06, 0.55, -0.42);
    g.add(ear, eye);
  }
  const tail = mesh(new THREE.TorusGeometry(0.08, 0.035, 6, 10, Math.PI * 1.5), fur, 0, 0.52, 0.28);
  tail.rotation.y = Math.PI / 2;
  tail.name = 'tail';
  g.add(tail);
  const legGeo = new THREE.CylinderGeometry(0.03, 0.035, 0.24, 6);
  legGeo.translate(0, -0.12, 0);
  let i = 0;
  for (const z of [-0.17, 0.17]) {
    for (const x of [-0.08, 0.08]) {
      const leg = mesh(legGeo, fur, x, 0.25, z);
      leg.name = `leg${i++}`;
      g.add(leg);
    }
  }
  // Vòng cổ đỏ + dây dắt
  const collar = mesh(new THREE.TorusGeometry(0.1, 0.018, 6, 12), lam(0xdc2626), 0, 0.45, -0.22);
  collar.rotation.x = Math.PI / 2.4;
  g.add(collar);
  return g;
}

/** Chó vẫy chân / vẫy đuôi; speed = 0 thì đứng. t là thời gian cutscene (giây) */
export function animateDog(dog: THREE.Object3D, t: number, speed: number): void {
  const rig = dog.userData.dogRig as DogRig | undefined;
  if (rig) {
    setDogClip(dog, speed > 1.5 ? 'Run' : speed > 0 ? 'Walk' : 'Idle');
    const dt = rig.lastT < 0 ? 0 : THREE.MathUtils.clamp(t - rig.lastT, 0, 0.1);
    rig.lastT = t;
    rig.mixer.update(dt);
    return;
  }
  for (let i = 0; i < 4; i++) {
    const leg = dog.getObjectByName(`leg${i}`);
    if (leg) leg.rotation.x = speed > 0 ? Math.sin(t * 14 + (i % 2 === 0 ? 0 : Math.PI) + (i > 1 ? Math.PI : 0)) * 0.6 : 0;
  }
  const tail = dog.getObjectByName('tail');
  if (tail) tail.rotation.z = Math.sin(t * 10) * 0.35;
}

const peeAxis = new THREE.Vector3();
const peeQ = new THREE.Quaternion();
const peeQ2 = new THREE.Quaternion();

/**
 * Chó đứng 3 chân "đánh dấu lãnh thổ": đứng yên, nhấc chân sau TRÁI dạng ngang ra (amount 0..1).
 * Trả vị trí bàn chân nhấc (thế giới) để phun tia nước. Gọi mỗi khung hình thay cho animateDog.
 */
export function poseDogPee(dog: THREE.Object3D, t: number, amount: number, out: THREE.Vector3): THREE.Vector3 {
  animateDog(dog, t, 0);
  const rig = dog.userData.dogRig as DogRig | undefined;
  if (!rig) {
    // Chó dựng bằng khối: chân sau trái là leg2 (chó nhìn -Z, bên trái là -X)
    const leg = dog.getObjectByName('leg2');
    if (leg) {
      leg.rotation.z = -1.1 * amount;
      leg.getWorldPosition(out);
    } else dog.getWorldPosition(out);
    return out;
  }
  const thigh = dog.getObjectByName('thigh.L');
  const model = dog.children[0];
  if (!thigh?.parent || !model) return dog.getWorldPosition(out);
  // Mixer ghi đè xương mỗi khung (clip Idle) → xoay thêm quanh trục dọc thân chó (trục +Z của model)
  model.getWorldQuaternion(peeQ);
  peeAxis.set(0, 0, 1).applyQuaternion(peeQ);
  thigh.parent.getWorldQuaternion(peeQ2).invert();
  peeAxis.applyQuaternion(peeQ2).normalize();
  peeQ.setFromAxisAngle(peeAxis, 1.25 * amount);
  thigh.quaternion.premultiply(peeQ);
  thigh.updateMatrixWorld(true);
  const paw = dog.getObjectByName('hpaw.L') ?? thigh;
  return paw.getWorldPosition(out);
}

/** Tên phụ kiện balo OU đeo sẵn sau lưng model fox_sinhvien (ẩn khi bị giật, hiện lại khi được trả) */
export const WORN_BACKPACK_NODE = 'ACC_BaloOU';

/**
 * Balo sinh viên rời (món đồ bị giật): model public/models/item_balo_ou.glb, chuẩn hoá cao ~0,4 m, tâm ở gốc.
 * Thiếu file thì dựng khối hộp màu `color`.
 */
export function makeBackpack(color = 0x2563eb): THREE.Group {
  const g = new THREE.Group();
  const gltf = AnimationLibrary.getInstance().getModel('item_balo_ou');
  if (gltf) {
    const model = gltf.scene.clone(true);
    const bb = new THREE.Box3().setFromObject(model);
    const size = bb.getSize(new THREE.Vector3());
    const k = 0.4 / Math.max(0.001, size.y);
    model.scale.multiplyScalar(k);
    const c = bb.getCenter(new THREE.Vector3()).multiplyScalar(k);
    model.position.sub(c);
    model.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    g.add(model);
    return g;
  }
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.38, 0.16), lam(color), 0, 0, 0));
  g.add(mesh(new THREE.BoxGeometry(0.24, 0.16, 0.06), lam(0x1e3a8a), 0, -0.08, 0.1));
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.04, 0.34, 0.03), lam(0x111827), s * 0.09, 0.02, -0.09));
  return g;
}

/** Điếu cày mạ vàng (ống dài + nõ điếu) phát sáng nhẹ */
export function makeGoldenPipe(): THREE.Group {
  const g = new THREE.Group();
  const gold = phong(0xf5c542, 120);
  gold.emissive = new THREE.Color(0x6b4e00);
  g.add(mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.62, 10), gold, 0, 0, 0));
  const bowl = mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.12, 8), gold, 0.05, -0.12, 0);
  bowl.rotation.z = -0.7;
  g.add(bowl);
  g.add(glowSprite(0xffd35c, 0.5, 0, 0, 0, 0.5));
  return g;
}

export function makePurse(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.2, 0.1), phong(0xdc2626, 60), 0, 0, 0));
  const strap = mesh(new THREE.TorusGeometry(0.11, 0.012, 4, 12, Math.PI), lam(0x111827), 0, 0.1, 0);
  g.add(strap);
  return g;
}

/** Điện thoại có màn hình sáng */
export function makePhone(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.08, 0.16, 0.012), lam(0x111827), 0, 0, 0));
  g.add(mesh(new THREE.PlaneGeometry(0.07, 0.145), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, toneMapped: false }), 0, 0, 0.007));
  g.add(glowSprite(0x9fd8ff, 0.4, 0, 0, 0.02, 0.4));
  return g;
}

/** Bàn trà đá vỉa hè: bàn nhựa thấp, ghế đỏ xanh, cốc trà đá, ấm */
export function makeTeaStall(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.6, 0.04, 0.6), lam(0x2563eb), 0, 0.42, 0));
  for (const [x, z] of [
    [-0.26, -0.26],
    [0.26, -0.26],
    [-0.26, 0.26],
    [0.26, 0.26],
  ]) {
    g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 5), lam(0x1e3a8a), x, 0.21, z));
  }
  const glass = new THREE.MeshPhongMaterial({ color: 0xd9a441, transparent: true, opacity: 0.75, shininess: 120 });
  for (let i = 0; i < 3; i++) g.add(mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.1, 8), glass, -0.15 + i * 0.15, 0.49, (i % 2) * 0.1));
  g.add(mesh(new THREE.SphereGeometry(0.08, 10, 8), phong(0x9ca3af), 0.18, 0.5, -0.15));
  for (const [x, z, c] of [
    [-0.55, 0, 0xdc2626],
    [0.55, 0.1, 0x2563eb],
    [0, 0.55, 0xdc2626],
  ] as const) {
    g.add(mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.3, 8), lam(c), x, 0.15, z));
  }
  return g;
}

/** Laptop mở có màn hình code phát sáng (sinh viên giải code) */
export function makeLaptop(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.34, 0.02, 0.24), lam(0x9ca3af), 0, 0, 0));
  const tex = canvasTex(128, 96, (c) => {
    c.fillStyle = '#0b1020';
    c.fillRect(0, 0, 128, 96);
    const cols = ['#a3e635', '#38bdf8', '#f472b6', '#fde047'];
    for (let y = 8; y < 92; y += 9) {
      c.fillStyle = cols[(y / 9) % cols.length | 0];
      c.fillRect(6 + ((y * 7) % 20), y, 30 + ((y * 13) % 70), 4);
    }
  });
  const screen = mesh(new THREE.PlaneGeometry(0.32, 0.22), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 0.11, -0.12);
  screen.rotation.x = -0.25;
  screen.rotation.y = Math.PI;
  g.add(mesh(new THREE.BoxGeometry(0.34, 0.24, 0.015), lam(0x6b7280), 0, 0.11, -0.125), screen);
  g.add(glowSprite(0x7dd3fc, 0.7, 0, 0.12, -0.08, 0.35));
  return g;
}

/** Đồn công an phường ven đường: tường vàng, biển đỏ, cờ đỏ sao vàng, đèn cổng */
export function makePoliceStation(): THREE.Group {
  const g = new THREE.Group();
  const wall = lam(0xf1c40f);
  g.add(mesh(new THREE.BoxGeometry(7, 4.2, 6), wall, 0, 2.1, 0));
  g.add(mesh(new THREE.BoxGeometry(7.4, 0.3, 6.4), lam(0x9a3412), 0, 4.35, 0));
  // Cửa ra vào sáng đèn hướng ra đường (-X)
  g.add(mesh(new THREE.BoxGeometry(0.06, 2.2, 1.8), new THREE.MeshBasicMaterial({ color: 0xfff1c2, toneMapped: false }), -3.52, 1.1, 0));
  for (const z of [-2, 2]) g.add(mesh(new THREE.BoxGeometry(0.06, 1.1, 1.2), new THREE.MeshBasicMaterial({ color: 0xffe9a8, toneMapped: false }), -3.52, 2.6, z));
  const signTex = canvasTex(512, 128, (c) => {
    c.fillStyle = '#b91c1c';
    c.fillRect(0, 0, 512, 128);
    c.fillStyle = '#fde047';
    c.font = 'bold 54px "Anton SC", Impact, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('CÔNG AN PHƯỜNG', 256, 66);
  });
  const sign = mesh(new THREE.PlaneGeometry(5, 1.2), new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false }), -3.55, 3.55, 0);
  sign.rotation.y = -Math.PI / 2;
  g.add(sign);
  // Cột cờ + cờ đỏ sao vàng
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 6, 6), lam(0xd1d5db), -3.2, 3, 3.6));
  const flagTex = canvasTex(150, 100, (c) => {
    c.fillStyle = '#da251d';
    c.fillRect(0, 0, 150, 100);
    c.fillStyle = '#ffcd00';
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 30 : 12;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      c.lineTo(75 + Math.cos(a) * r, 50 + Math.sin(a) * r);
    }
    c.fill();
  });
  const flag = mesh(new THREE.PlaneGeometry(1.2, 0.8), new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide }), -3.2, 5.5, 3.0);
  flag.rotation.y = Math.PI / 2;
  flag.name = 'flag';
  g.add(flag);
  g.add(glowSprite(0xfff1c2, 2.5, -3.6, 1.2, 0, 0.5));
  return g;
}

/** Voucher giảm giá gian hàng MPC */
export function makeVoucher(): THREE.Mesh {
  const tex = canvasTex(256, 128, (c) => {
    c.fillStyle = '#fff7ed';
    c.fillRect(0, 0, 256, 128);
    c.strokeStyle = '#ea580c';
    c.lineWidth = 6;
    c.setLineDash([10, 6]);
    c.strokeRect(6, 6, 244, 116);
    c.fillStyle = '#ea580c';
    c.font = 'bold 30px "Anton SC", Impact, sans-serif';
    c.textAlign = 'center';
    c.fillText(VOUCHER.BRAND, 128, 48, 232);
    c.font = 'bold 44px "Anton SC", Impact, sans-serif';
    c.fillStyle = '#dc2626';
    c.fillText(VOUCHER_BADGE, 128, 98, 232);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.21), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false }));
  return m;
}

/** Túi bánh tráng trộn */
export function makeBanhTrang(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.2, 0.24, 0.1), new THREE.MeshPhongMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.85 }), 0, 0, 0));
  g.add(mesh(new THREE.BoxGeometry(0.16, 0.12, 0.08), lam(0xc2410c), 0, -0.04, 0));
  return g;
}

/** Gắn đạo cụ vào tay phải nhân vật (tên xương bị GLTFLoader bỏ dấu chấm); thiếu xương thì gắn vào gốc */
export function attachToHand(root: THREE.Object3D, prop: THREE.Object3D, offset = new THREE.Vector3(0, 0, 0)): void {
  const bone = root.getObjectByName('handR') ?? root.getObjectByName('hand_R') ?? root.getObjectByName('handr');
  if (bone) {
    // Xương ở tỉ lệ model gốc → bù tỉ lệ để đạo cụ đúng kích thước thật
    const s = new THREE.Vector3();
    bone.getWorldScale(s);
    prop.scale.setScalar(1 / Math.max(0.0001, s.x));
    prop.position.copy(offset).multiplyScalar(1 / Math.max(0.0001, s.x));
    bone.add(prop);
  } else {
    prop.position.set(0.3, 1.0, -0.1).add(offset);
    root.add(prop);
  }
}
