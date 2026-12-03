import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OBSTACLES, OVERPASS, ROAD, TRUCK, type ObstacleSpec, type ObstacleType } from '../config';
import { CharacterFactory, type CharacterInstance, type FoxRole } from '../characters/CharacterFactory';
import { buildBus, buildCar, buildEmergency } from './VehicleMeshes';
import { glowSprite } from './GlowSprite';

/** Kích thước dùng để dựng hình: lấy từ OBSTACLES (hitbox đã cân bằng), yOffset = yBottom */
function defOf(type: ObstacleType): ObstacleSpec & { yOffset: number } {
  const spec = OBSTACLES[type] as ObstacleSpec;
  return { ...spec, yOffset: spec.yBottom };
}

/**
 * Dựng hình 3D cho từng loại vật cản (tách khỏi ObstaclePool cho dễ đọc).
 * Tài nguyên dùng chung (texture, geometry nhỏ) được cache tĩnh, chỉ tạo 1 lần.
 */

export interface ObstacleAnimRefs {
  sway: THREE.Object3D[]; // quần áo phơi, cành cây lắc theo gió
  blink: THREE.Mesh[]; // đèn nháy
  wheels: THREE.Object3D[]; // bánh xe quay khi xe chạy (xe máy người dân)
  hazard: THREE.Mesh[]; // đèn khẩn cấp: chỉ bật khi xe đỗ
  characters: CharacterInstance[]; // nhân vật có hoạt ảnh (người đi bộ sang đường)
  train: THREE.Object3D[]; // tàu metro chạy trên cầu vượt
  spin: THREE.Object3D[]; // phần lăn tròn (thùng phi lăn)
}

const cache: {
  potholeTex?: THREE.CanvasTexture;
  rampTex?: THREE.CanvasTexture;
  signTex?: THREE.CanvasTexture[];
  truckSideTex?: THREE.CanvasTexture;
  cornerFacade?: THREE.CanvasTexture;
  decalJump?: THREE.CanvasTexture;
  decalDuck?: THREE.CanvasTexture;
  chunkGeo?: THREE.BufferGeometry;
  wheelGeo?: THREE.CylinderGeometry;
} = {};

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) draw(g);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Đa giác méo ngẫu nhiên có seed (để mép ổ gà trông như nhựa đường vỡ) */
function noisyPolygon(cx: number, cy: number, r: number, jag: number, points: number, seed: number): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  let s = seed;
  const rnd = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const rr = r * (1 - jag + rnd() * jag * 2) * (1 + 0.12 * Math.sin(a * 3 + seed));
    pts.push([cx + Math.cos(a) * rr * 1.18, cy + Math.sin(a) * rr * 0.92]);
  }
  return pts;
}

function fillPoly(g: CanvasRenderingContext2D, pts: Array<[number, number]>): void {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  g.fill();
}

function getPotholeTexture(): THREE.CanvasTexture {
  if (cache.potholeTex) return cache.potholeTex;
  cache.potholeTex = canvasTexture(512, 512, (g) => {
    const C = 256;
    // 1. Vùng nhựa đường bong tróc quanh ổ gà (sáng hơn mặt đường, sần sùi)
    // Xám sáng hẳn so với mặt đường tối để dễ thấy từ xa
    g.fillStyle = '#8a8e97';
    fillPoly(g, noisyPolygon(C, C, 215, 0.16, 48, 7));
    for (let i = 0; i < 900; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 205;
      const v = 110 + Math.floor(Math.random() * 60);
      g.fillStyle = `rgba(${v},${v + 2},${v + 8},0.55)`;
      g.fillRect(C + Math.cos(a) * r * 1.15, C + Math.sin(a) * r * 0.9, 3, 3);
    }
    // 2. Vết nứt toả ra
    g.strokeStyle = 'rgba(40,40,46,0.85)';
    g.lineCap = 'round';
    for (let k = 0; k < 14; k++) {
      let x = C + (Math.random() - 0.5) * 120;
      let y = C + (Math.random() - 0.5) * 90;
      const a = Math.atan2(y - C, x - C) + (Math.random() - 0.5) * 0.6;
      g.lineWidth = 2 + Math.random() * 3;
      g.beginPath();
      g.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        x += Math.cos(a + (Math.random() - 0.5) * 1.1) * 22;
        y += Math.sin(a + (Math.random() - 0.5) * 1.1) * 18;
        g.lineTo(x, y);
        g.lineWidth *= 0.8;
      }
      g.stroke();
    }
    // 3. Lòng ổ gà: tối sâu dần vào giữa
    const hole = noisyPolygon(C, C + 6, 150, 0.22, 40, 31);
    const grad = g.createRadialGradient(C, C + 20, 10, C, C, 170);
    grad.addColorStop(0, '#3a3d44');
    grad.addColorStop(0.6, '#4e525a');
    grad.addColorStop(1, '#666a73');
    g.fillStyle = grad;
    fillPoly(g, hole);
    // 4. Thành ổ gà phía xa được đèn đường chiếu (đỉnh canvas = phía trước mặt người chơi)
    g.save();
    g.beginPath();
    g.moveTo(hole[0][0], hole[0][1]);
    for (let i = 1; i < hole.length; i++) g.lineTo(hole[i][0], hole[i][1]);
    g.closePath();
    g.clip();
    const wall = g.createLinearGradient(0, C - 160, 0, C - 60);
    wall.addColorStop(0, 'rgba(120,112,100,0.75)');
    wall.addColorStop(1, 'rgba(60,56,52,0)');
    g.fillStyle = wall;
    g.fillRect(0, 0, 512, C - 40);
    // Đá dăm lộ ra dưới đáy
    for (let i = 0; i < 160; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 130;
      const v = 30 + Math.floor(Math.random() * 50);
      g.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
      g.beginPath();
      g.arc(C + Math.cos(a) * r * 1.15, C + Math.sin(a) * r * 0.9, 2 + Math.random() * 4, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    // 5. Mép vỡ sắc cạnh (viền sáng mỏng)
    g.strokeStyle = 'rgba(240,232,210,0.95)';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(hole[0][0], hole[0][1]);
    for (let i = 1; i < hole.length; i++) g.lineTo(hole[i][0], hole[i][1]);
    g.closePath();
    g.stroke();
  });
  return cache.potholeTex;
}

function getRampTexture(): THREE.CanvasTexture {
  if (cache.rampTex) return cache.rampTex;
  cache.rampTex = canvasTexture(256, 512, (g) => {
    g.fillStyle = '#4b5563';
    g.fillRect(0, 0, 256, 512);
    // Gân chống trượt
    g.fillStyle = '#6b7280';
    for (let y = 0; y < 512; y += 18) g.fillRect(0, y, 256, 5);
    // Mũi tên chevron vàng hướng lên dốc
    g.strokeStyle = '#f5d90a';
    g.lineWidth = 22;
    g.lineJoin = 'miter';
    for (let k = 0; k < 4; k++) {
      const y = 90 + k * 110;
      g.beginPath();
      g.moveTo(40, y + 50);
      g.lineTo(128, y);
      g.lineTo(216, y + 50);
      g.stroke();
    }
    // Sọc cảnh báo 2 mép
    for (let y = 0; y < 512; y += 40) {
      g.fillStyle = '#f5d90a';
      g.fillRect(0, y, 18, 20);
      g.fillRect(238, y + 20, 18, 20);
      g.fillStyle = '#111';
      g.fillRect(0, y + 20, 18, 20);
      g.fillRect(238, y, 18, 20);
    }
  });
  cache.rampTex.wrapS = THREE.ClampToEdgeWrapping;
  return cache.rampTex;
}

function getTruckSideTexture(): THREE.CanvasTexture {
  if (cache.truckSideTex) return cache.truckSideTex;
  cache.truckSideTex = canvasTexture(512, 128, (g) => {
    g.fillStyle = '#e2e8f0';
    g.fillRect(0, 0, 512, 128);
    // Gân thùng container
    g.fillStyle = '#cbd5e1';
    for (let x = 0; x < 512; x += 24) g.fillRect(x, 0, 8, 128);
    g.fillStyle = '#e23b2e';
    g.fillRect(0, 86, 512, 16);
    g.fillStyle = '#1e3a8a';
    g.font = 'bold 54px "Anton SC", Impact, sans-serif';
    g.textBaseline = 'middle';
    g.fillText('VẬN TẢI 141', 40, 46);
  });
  return cache.truckSideTex;
}

function getSignTextures(): THREE.CanvasTexture[] {
  if (cache.signTex) return cache.signTex;
  const signs: Array<[string, string, string]> = [
    ['BIA HƠI', '#ff4d9d', '#fff1f8'],
    ['PHỞ 24H', '#29e3f0', '#effeff'],
    ['KARAOKE', '#f5d90a', '#fffbe0'],
    ['CẦM ĐỒ', '#ff6b35', '#fff3ea'],
  ];
  cache.signTex = signs.map(([text, glow, core]) =>
    canvasTexture(512, 256, (g) => {
      g.fillStyle = '#0b0f1c';
      g.fillRect(0, 0, 512, 256);
      g.strokeStyle = glow;
      g.lineWidth = 10;
      g.strokeRect(12, 12, 488, 232);
      // Bóng LED li ti viền biển
      g.fillStyle = core;
      for (let x = 30; x < 490; x += 26) {
        g.beginPath();
        g.arc(x, 30, 4, 0, Math.PI * 2);
        g.arc(x, 226, 4, 0, Math.PI * 2);
        g.fill();
      }
      g.font = 'bold 110px "Anton SC", Impact, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.shadowColor = glow;
      g.shadowBlur = 28;
      g.fillStyle = glow;
      g.fillText(text, 256, 132);
      g.shadowBlur = 0;
      g.fillStyle = core;
      g.fillText(text, 256, 132);
    }),
  );
  return cache.signTex;
}

function getChunkGeo(): THREE.BufferGeometry {
  if (!cache.chunkGeo) {
    const geo = new THREE.DodecahedronGeometry(0.13, 0);
    geo.scale(1.2, 0.45, 1);
    cache.chunkGeo = geo;
  }
  return cache.chunkGeo;
}

function getWheelGeo(): THREE.CylinderGeometry {
  if (!cache.wheelGeo) {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 14);
    geo.rotateZ(Math.PI / 2);
    cache.wheelGeo = geo;
  }
  return cache.wheelGeo;
}

const tireMat = new THREE.MeshLambertMaterial({ color: 0x0b0d12 });
const glassMat = new THREE.MeshPhongMaterial({ color: 0x0c1a2e, shininess: 90, specular: 0x6b88aa });
const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a1f, toneMapped: false });
const headMat = new THREE.MeshBasicMaterial({ color: 0xfff4c2, toneMapped: false });
const darkMat = new THREE.MeshLambertMaterial({ color: 0x111827 });

function addWheels(g: THREE.Group, xs: number[], zs: number[], r: number, w: number): void {
  for (const x of xs) {
    for (const z of zs) {
      const wheel = new THREE.Mesh(getWheelGeo(), tireMat);
      wheel.scale.set(w, r, r);
      wheel.position.set(x, r, z);
      g.add(wheel);
    }
  }
}

function box(w: number, h: number, l: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
  m.position.set(x, y, z);
  return m;
}

/** Blob shadow rẻ tiền dưới gầm để vật cản "dính" xuống mặt đường */
function addShadow(g: THREE.Group, w: number, l: number): void {
  const s = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.1, l * 1.05),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  s.rotation.x = -Math.PI / 2;
  s.position.y = 0.012;
  g.add(s);
}

export function buildObstacleMesh(type: ObstacleType, laneSpan: number): { group: THREE.Group; anim: ObstacleAnimRefs } {
  const def = defOf(type);
  const g = new THREE.Group();
  const anim: ObstacleAnimRefs = { sway: [], blink: [], wheels: [], hazard: [], characters: [], train: [], spin: [] };
  const late: THREE.Object3D[] = [];
  const totalW = laneSpan > 1 ? (laneSpan - 1) * ROAD.LANE_WIDTH + def.width : def.width;
  const mainMat = new THREE.MeshLambertMaterial({ color: def.color });
  const accentMat = new THREE.MeshLambertMaterial({ color: def.accentColor });
  const L = def.length;

  switch (type) {
    case 'motorbike': {
      // Người dân (fox_dan1) chạy xe số (bike_xeso) — tư thế cố định để không tốn CPU mỗi khung hình
      const rider = CharacterFactory.create('civilian', true);
      if (rider.controller) {
        rider.controller.play('ride_idle');
        rider.controller.mixer.update(Math.random() * 0.6);
        rider.controller.dispose();
      }
      anim.wheels.push(...rider.wheels);
      rider.root.scale.setScalar(1.12);
      rider.root.userData.shared = true;
      late.push(rider.root);
      late.push(glowSprite(0xff2a1f, 0.9, 0, 0.75, 1.15, 0.7), glowSprite(0xfff1c2, 1.1, 0, 0.95, -1.2, 0.6));
      // Thùng hàng sau xe (ship hàng)
      if (Math.random() < 0.5) g.add(box(0.46, 0.4, 0.42, new THREE.MeshLambertMaterial({ color: 0xea580c }), 0, 1.05, 0.62));
      break;
    }
    case 'rollingBarrel': {
      // 1 thùng phi nằm ngang (trục X) — phần `spin` xoay quanh trục X khi lăn
      addShadow(g, def.width, L);
      const r = def.height / 2;
      const spin = new THREE.Group();
      spin.position.y = r;
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(r, r, def.width * 0.92, 16), mainMat);
      drum.rotation.z = Math.PI / 2;
      spin.add(drum);
      for (const x of [-0.42, 0, 0.42]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.01, 0.022, 4, 16), accentMat);
        ring.rotation.y = Math.PI / 2;
        ring.position.x = x * def.width;
        spin.add(ring);
      }
      // vạch sơn để thấy rõ đang lăn
      const mark = new THREE.Mesh(new THREE.BoxGeometry(def.width * 0.9, 0.08, 0.05), new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
      mark.position.set(0, 0, r);
      spin.add(mark);
      g.add(spin);
      anim.spin.push(spin);
      break;
    }
    case 'sandbags': {
      // Bao cát xếp 2 tầng (bao tròn dẹt, so le)
      addShadow(g, def.width, L);
      const mats = [mainMat, accentMat, new THREE.MeshLambertMaterial({ color: 0xa88b5c })];
      const bagGeo = new THREE.SphereGeometry(0.5, 10, 6);
      const rows: Array<{ n: number; y: number }> = [
        { n: 3, y: 0.16 },
        { n: 2, y: 0.44 },
      ];
      let k = 0;
      for (const row of rows) {
        const w = def.width / 3;
        for (let i = 0; i < row.n; i++) {
          const bag = new THREE.Mesh(bagGeo, mats[k++ % mats.length]);
          bag.scale.set(w * 1.05, 0.3, 0.68);
          bag.position.set((i - (row.n - 1) / 2) * w, row.y, (k % 2) * 0.05);
          bag.rotation.y = (k % 3) * 0.06 - 0.06;
          g.add(bag);
        }
      }
      break;
    }
    case 'wreck': {
      // Xe con dựng dọc như xe thường; Obstacle tự xoay ngang khi mất lái
      buildCar(g, anim, 1.62, def.height, 4.2, false);
      break;
    }
    case 'ambulance':
    case 'fireTruck': {
      buildEmergency(g, anim, anim.blink, totalW, def.height, L, type === 'fireTruck');
      break;
    }
    case 'taxi':
    case 'sedan': {
      buildCar(g, anim, totalW, def.height, L, type === 'taxi');
      break;
    }
    case 'bus':
    case 'coach': {
      buildBus(g, anim, totalW, def.height, L, type === 'coach');
      break;
    }
    case 'pedestrian': {
      // Người dân đi bộ sang đường (nhân vật cáo có hoạt ảnh đi bộ)
      const roles: FoxRole[] = ['civilian', 'shopkeeper', 'vendor', 'mpc'];
      const ped = CharacterFactory.create(roles[Math.floor(Math.random() * roles.length)], false);
      ped.root.userData.shared = true;
      ped.controller?.play('walk', { loop: true });
      anim.characters.push(ped);
      late.push(ped.root);
      addShadow(g, 0.7, 0.7);
      break;
    }
    case 'overpassPillar': {
      buildOverpassPillar(g, def.width, def.height, anim);
      break;
    }
    case 'overpass': {
      buildOverpassDeck(g, anim);
      break;
    }
    case 'cargoTricycle': {
      // Xe ba gác: đầu xe máy kéo thùng hàng chất cao
      addShadow(g, totalW, L);
      addWheels(g, [0], [-L * 0.4], 0.3, 0.14);
      addWheels(g, [-totalW * 0.42, totalW * 0.42], [L * 0.22], 0.3, 0.16);
      g.add(box(0.45, 0.5, 1.0, mainMat, 0, 0.62, -L * 0.33));
      g.add(box(totalW, 0.12, L * 0.6, new THREE.MeshLambertMaterial({ color: 0x78350f }), 0, 0.68, L * 0.18));
      const loadMats = [0xa16207, 0x1d4ed8, 0x15803d].map((c) => new THREE.MeshLambertMaterial({ color: c }));
      g.add(box(totalW * 0.9, 0.55, L * 0.26, loadMats[0], 0, 1.02, L * 0.05));
      g.add(box(totalW * 0.85, 0.5, L * 0.26, loadMats[1], 0, 1.02, L * 0.32));
      g.add(box(totalW * 0.6, 0.4, L * 0.3, loadMats[2], 0.1, 1.48, L * 0.18));
      // Dây ràng hàng màu cam
      g.add(box(totalW * 0.92, 0.04, 0.05, accentMat, 0, 1.32, L * 0.18));
      g.add(box(0.2, 0.1, 0.05, tailMat, totalW * 0.4, 0.68, L * 0.48));
      addFrontLights(g, 0.5, L, 0.95, anim);
      break;
    }
    case 'pothole': {
      buildPothole(g, totalW, L, anim);
      break;
    }
    case 'lowBarrier': {
      // Rào nhựa đỏ trắng đổ nước kiểu công trình đô thị
      const n = Math.max(2, Math.round(totalW / 0.95));
      const unitW = totalW / n;
      const white = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
      for (let i = 0; i < n; i++) {
        const x = -totalW / 2 + unitW * (i + 0.5);
        const mat = i % 2 === 0 ? mainMat : white;
        const base = box(unitW * 0.96, def.height * 0.55, L, mat, x, def.height * 0.275, 0);
        const top = box(unitW * 0.8, def.height * 0.45, L * 0.55, mat, x, def.height * 0.775, 0);
        g.add(base, top);
      }
      // Dải phản quang + đèn nháy vàng
      g.add(box(totalW * 0.98, 0.08, 0.02, new THREE.MeshBasicMaterial({ color: 0xfff176, toneMapped: false }), 0, def.height * 0.45, L / 2 + 0.01));
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb300, toneMapped: false }));
      lamp.position.set(-totalW / 2 + 0.25, def.height + 0.08, 0);
      g.add(lamp);
      anim.blink.push(lamp);
      const halo = glowSprite(0xffb300, 1.2, -totalW / 2 + 0.25, def.height + 0.08, 0.05);
      g.add(halo);
      anim.blink.push(halo as unknown as THREE.Mesh);
      addShadow(g, totalW, L);
      break;
    }
    case 'streetVendor': {
      // Gánh hàng rong đặt giữa đường: đòn gánh tre + 2 thúng trái cây + nón lá
      addShadow(g, totalW, L);
      const basketMat = new THREE.MeshLambertMaterial({ color: 0xb08850 });
      const fruitCols = [0xf59e0b, 0x84cc16, 0xef4444, 0xfde047];
      for (const side of [-1, 1]) {
        const bx = side * totalW * 0.3;
        const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.42, 14, 1, true), basketMat);
        basket.position.set(bx, 0.24, 0);
        g.add(basket);
        g.add(new THREE.Mesh(new THREE.CircleGeometry(0.3, 12), basketMat).rotateX(-Math.PI / 2).translateZ(0.03).translateX(bx));
        for (let k = 0; k < 9; k++) {
          const f = new THREE.Mesh(
            new THREE.SphereGeometry(0.1 + Math.random() * 0.04, 8, 6),
            new THREE.MeshLambertMaterial({ color: fruitCols[(k + (side > 0 ? 1 : 0)) % fruitCols.length] }),
          );
          const a = (k / 9) * Math.PI * 2;
          f.position.set(bx + Math.cos(a) * 0.22 * Math.random(), 0.48 + Math.random() * 0.1, Math.sin(a) * 0.22 * Math.random());
          g.add(f);
        }
        // Quang gánh (dây treo)
        for (const dz of [-0.2, 0.2]) {
          const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 4), darkMat);
          rope.position.set(bx, 0.68, dz);
          g.add(rope);
        }
      }
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, totalW * 0.9, 6), new THREE.MeshLambertMaterial({ color: 0xd6b36a }));
      pole.rotation.z = Math.PI / 2;
      pole.position.y = 0.9;
      g.add(pole);
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.22, 16), new THREE.MeshLambertMaterial({ color: 0xf1e3b6 }));
      hat.position.set(totalW * 0.3, 0.68, 0.05);
      hat.rotation.z = 0.4;
      g.add(hat);
      // Cô bán hàng rong (fox_banhangrong.glb) đứng né sát mép gánh
      const vendor = CharacterFactory.create('vendor', false);
      if (vendor.controller) {
        vendor.controller.play('stand_idle');
        vendor.controller.mixer.update(Math.random() * 0.5);
        vendor.controller.dispose();
      }
      vendor.root.scale.setScalar(0.82);
      vendor.root.position.set(0, 0, -0.58);
      vendor.root.rotation.y = Math.PI;
      vendor.root.userData.shared = true;
      late.push(vendor.root);
      break;
    }
    case 'hangingSign':
    case 'boomGate':
    case 'clothesline': {
      buildOverhead(type, g, totalW, laneSpan, mainMat, accentMat, anim);
      break;
    }
    case 'rampTruck': {
      buildTruck(g, totalW, true);
      break;
    }
    case 'containerTruck': {
      buildTruck(g, totalW, false);
      break;
    }
    case 'barrels': {
      buildBarrels(g, totalW, def.height, L);
      break;
    }
    case 'fallenBillboard': {
      buildFallenBillboard(g, totalW, def.yOffset, def.height, anim);
      break;
    }
    case 'scaffoldDebris': {
      buildScaffold(g, totalW, def.height, L);
      break;
    }
    case 'fallenPole':
    case 'brokenPole': {
      buildPole(g, totalW, def.yOffset, def.height, anim, laneSpan);
      break;
    }
    case 'crossroad': {
      buildCrossroad(g, anim);
      break;
    }
  }

  mergeStatic(g, anim);
  // Phần không gộp được (skinned mesh của nhân vật) thêm sau khi gộp
  for (const o of late) g.add(o);
  return { group: g, anim };
}

/** Khoá gom material giống hệt nhau (màu, texture, độ trong suốt…) */
function materialKey(m: THREE.Material): string {
  const anyM = m as THREE.MeshBasicMaterial & { specular?: THREE.Color; shininess?: number };
  return [
    m.type,
    anyM.color?.getHexString() ?? '',
    anyM.map?.uuid ?? '',
    m.transparent,
    m.opacity,
    m.blending,
    m.side,
    m.depthWrite,
    anyM.shininess ?? '',
    m.toneMapped,
  ].join('|');
}

/**
 * Gộp các mesh tĩnh cùng material thành 1 mesh để giảm draw call (mobile).
 * Bỏ qua phần có hoạt ảnh (lắc, nháy) và mesh nhiều material.
 */
function mergeStatic(g: THREE.Group, anim: ObstacleAnimRefs): void {
  const animated = new Set<THREE.Object3D>();
  for (const o of [...anim.sway, ...anim.blink, ...anim.hazard, ...anim.wheels]) o.traverse((c) => animated.add(c));
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  const buckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; meshes: THREE.Mesh[] }>();
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || animated.has(m) || Array.isArray(m.material) || m.renderOrder !== 0) return;
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const name of Object.keys(geo.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') geo.deleteAttribute(name);
    }
    if (!geo.attributes.uv) return;
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    const key = materialKey(m.material);
    let b = buckets.get(key);
    if (!b) {
      b = { mat: m.material, geos: [], meshes: [] };
      buckets.set(key, b);
    }
    b.geos.push(geo);
    b.meshes.push(m);
  });
  for (const b of buckets.values()) {
    if (b.meshes.length < 2) {
      for (const geo of b.geos) geo.dispose();
      continue;
    }
    const merged = mergeGeometries(b.geos, false);
    for (const geo of b.geos) geo.dispose();
    if (!merged) continue;
    for (const m of b.meshes) m.removeFromParent();
    g.add(new THREE.Mesh(merged, b.mat));
  }
}

/** Đèn pha trước (mặt -Z) + đèn khẩn cấp vàng 2 góc sau (chỉ nháy khi xe đỗ) */
function addFrontLights(g: THREE.Group, w: number, L: number, y: number, anim: ObstacleAnimRefs): void {
  for (const sx of [-w * 0.34, w * 0.34]) {
    g.add(box(0.3, 0.16, 0.05, headMat, sx, y, -L / 2 - 0.02));
    const hz = box(0.12, 0.12, 0.06, new THREE.MeshBasicMaterial({ color: 0xffb020, toneMapped: false }), sx * 1.25, y + 0.12, L / 2 + 0.04);
    hz.visible = false;
    g.add(hz);
    anim.hazard.push(hz);
  }
}

/** Ngã tư: đường ngang phủ lên vỉa hè 2 bên, vạch qua đường, vạch dừng, đèn vàng nháy ở 4 góc */
function buildCrossroad(g: THREE.Group, anim: ObstacleAnimRefs): void {
  const roadW = ROAD.WIDTH;
  const len = OBSTACLES.crossroad.length;
  const asphalt = new THREE.MeshLambertMaterial({ color: 0x343a4d });
  const white = new THREE.MeshLambertMaterial({ color: 0xd8d2c4 });
  for (const side of [-1, 1]) {
    // Đường ngang (cao bằng mặt vỉa hè để che vỉa hè ở đoạn ngã tư)
    const cross = new THREE.Mesh(new THREE.PlaneGeometry(26, len), asphalt);
    cross.rotation.x = -Math.PI / 2;
    cross.position.set(side * (roadW / 2 + 13), ROAD.SIDEWALK_HEIGHT + 0.015, 0);
    g.add(cross);
    // Vạch kẻ giữa đường ngang
    for (let i = 0; i < 5; i++) {
      const d = box(1.6, 0.01, 0.14, white, side * (roadW / 2 + 2.5 + i * 4.5), ROAD.SIDEWALK_HEIGHT + 0.03, 0);
      g.add(d);
    }
    // Vạch qua đường ngựa vằn trên đường chính (trước & sau ngã tư)
    for (let i = 0; i < 7; i++) {
      const stripe = box(0.5, 0.012, 2.2, white, -roadW / 2 + 0.55 + i * 0.92, 0.02, side * (len / 2 + 1.6));
      g.add(stripe);
    }
    // Cột đèn tín hiệu vàng nháy ở góc
    for (const zs of [-1, 1]) {
      const px = side * (roadW / 2 + 0.6);
      const pz = zs * (len / 2 + 0.4);
      g.add(box(0.12, 3.2, 0.12, darkMat, px, 1.6, pz));
      g.add(box(0.36, 0.8, 0.3, darkMat, px, 3.0, pz));
      const lamp = box(0.22, 0.22, 0.05, new THREE.MeshBasicMaterial({ color: 0xffb300, toneMapped: false }), px, 3.0, pz - zs * 0.17);
      g.add(lamp);
      anim.blink.push(lamp);
    }
  }
  // Vạch dừng trắng trên đường chính
  g.add(box(roadW, 0.012, 0.35, white, 0, 0.02, len / 2 + 3.1));
  buildCrossroadCorners(g, roadW, len);
}

/** Mặt tiền nhà phố có cửa sổ sáng đèn (dùng chung cho nhà góc ngã tư) */
function getCornerFacade(): THREE.CanvasTexture {
  if (cache.cornerFacade) return cache.cornerFacade;
  cache.cornerFacade = canvasTexture(256, 384, (c) => {
    c.fillStyle = '#4a5378';
    c.fillRect(0, 0, 256, 384);
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 3; col++) {
        c.fillStyle = Math.random() < 0.6 ? '#ffe08a' : '#1f2540';
        c.fillRect(22 + col * 78, 22 + row * 62, 56, 40);
      }
    }
    c.fillStyle = '#9aa3b8';
    c.fillRect(10, 330, 236, 54);
    c.fillStyle = '#fff1b8';
    c.fillRect(10, 322, 236, 8);
  });
  return cache.cornerFacade;
}

/**
 * Nhà phố 4 góc ngã tư + dọc 2 bên đường ngang, biển hiệu, cột đèn: để ngã tư không bị trống.
 * Nhà nằm lùi khỏi lòng đường ngang (rộng = len) nên không che xe lao ra.
 */
function buildCrossroadCorners(g: THREE.Group, roadW: number, len: number): void {
  const facade = new THREE.MeshLambertMaterial({ map: getCornerFacade(), emissive: 0xffffff, emissiveMap: getCornerFacade(), emissiveIntensity: 0.2 });
  const roof = new THREE.MeshLambertMaterial({ color: 0x3b4466 });
  const swMat = new THREE.MeshLambertMaterial({ color: 0x6a7392 });
  const signs = getSignTextures();
  let k = 0;
  for (const side of [-1, 1]) {
    for (const zs of [-1, 1]) {
      // Vỉa hè dọc đường ngang
      g.add(box(24, 0.18, 2.4, swMat, side * (roadW / 2 + 13), 0.09, zs * (len / 2 + 1.2)));
      // 3 căn nhà xếp dọc đường ngang, mặt tiền quay ra đường ngang
      for (let i = 0; i < 3; i++) {
        const w = 6.5;
        const h = 7 + ((i * 7 + k * 3) % 5) * 1.6;
        const depth = 7;
        const x = side * (roadW / 2 + 3.2 + w / 2 + i * (w + 0.6));
        const z = zs * (len / 2 + 2.4 + depth / 2);
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), [facade, facade, roof, roof, facade, facade]);
        b.position.set(x, h / 2, z);
        g.add(b);
        // Biển hiệu trên mặt tiền hướng ra đường ngang
        if ((i + k) % 2 === 0) {
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.4), new THREE.MeshBasicMaterial({ map: signs[(i + k) % signs.length], toneMapped: false }));
          sign.position.set(x, 3.4, z - zs * (depth / 2 + 0.05));
          if (zs < 0) sign.rotation.y = 0;
          else sign.rotation.y = Math.PI;
          g.add(sign);
        }
      }
      k++;
      // Cột đèn góc đường ngang
      const px = side * (roadW / 2 + 9);
      const pz = zs * (len / 2 + 1.0);
      g.add(box(0.12, 5.6, 0.12, darkMat, px, 2.8, pz));
      g.add(box(0.5, 0.12, 0.3, new THREE.MeshBasicMaterial({ color: 0xffe3a0, toneMapped: false }), px, 5.6, pz - zs * 0.3));
    }
  }
}

function buildPothole(g: THREE.Group, totalW: number, L: number, anim: ObstacleAnimRefs): void {
  // Mảng nhựa vỡ + lòng ổ gà vẽ trên texture, đặt sát mặt đường
  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(totalW * 1.45, L * 1.35),
    new THREE.MeshLambertMaterial({ map: getPotholeTexture(), transparent: true, alphaTest: 0.02, depthWrite: false }),
  );
  decal.rotation.x = -Math.PI / 2;
  decal.position.y = 0.018;
  decal.renderOrder = 2;
  if (Math.random() < 0.5) decal.scale.x = -1;
  g.add(decal);

  // Vũng nước đọng phản chiếu ánh đèn
  const puddle = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 18),
    new THREE.MeshPhongMaterial({ color: 0x0a1422, shininess: 140, specular: 0x9fb4cc, transparent: true, opacity: 0.85 }),
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.scale.set(1.25, 0.8, 1);
  puddle.position.set(0.08, 0.022, 0.12);
  g.add(puddle);
  const glint = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.06),
    new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  glint.rotation.x = -Math.PI / 2;
  glint.position.set(0.05, 0.026, 0.05);
  g.add(glint);

  // Mảnh nhựa đường bị bật lên quanh mép
  const chunkMat = new THREE.MeshLambertMaterial({ color: 0x30333b });
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Mesh(getChunkGeo(), chunkMat);
    const a = Math.random() * Math.PI * 2;
    const r = 0.62 + Math.random() * 0.35;
    c.position.set(Math.cos(a) * r * totalW * 0.5, 0.03, Math.sin(a) * r * L * 0.42);
    c.rotation.set(Math.random() * 0.5, Math.random() * 6, Math.random() * 0.5);
    c.scale.setScalar(0.6 + Math.random() * 0.8);
    g.add(c);
  }

  // Kiểu Việt Nam: cắm cành cây + buộc túi ni-lông đỏ để báo hiệu ổ gà
  const branch = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 1.25, 5), new THREE.MeshLambertMaterial({ color: 0x5b3a1e }));
  stick.position.y = 0.62;
  branch.add(stick);
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x2f7d32 });
  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), leafMat);
    leaf.position.set((Math.random() - 0.5) * 0.3, 0.95 + i * 0.1, (Math.random() - 0.5) * 0.2);
    leaf.scale.set(1, 0.7, 1);
    branch.add(leaf);
  }
  const bag = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.26, 6), new THREE.MeshLambertMaterial({ color: 0xdc2626 }));
  bag.position.set(0.06, 0.78, 0);
  bag.rotation.z = Math.PI;
  branch.add(bag);
  branch.position.set((Math.random() < 0.5 ? -1 : 1) * totalW * 0.42, 0, -L * 0.15);
  branch.rotation.z = (Math.random() - 0.5) * 0.4;
  g.add(branch);
  anim.sway.push(branch);
}

function buildOverhead(
  type: ObstacleType,
  g: THREE.Group,
  totalW: number,
  laneSpan: number,
  mainMat: THREE.Material,
  accentMat: THREE.Material,
  anim: ObstacleAnimRefs,
): void {
  const def = defOf(type);
  const pillarH = def.yOffset + def.height + 0.15;
  const pillarMat = new THREE.MeshLambertMaterial({ color: 0x374151 });
  for (const side of [-1, 1]) {
    const pillar = box(0.14, pillarH, 0.14, pillarMat, side * (totalW * 0.5 + 0.1), pillarH * 0.5, 0);
    g.add(pillar);
    g.add(box(0.4, 0.06, 0.4, pillarMat, side * (totalW * 0.5 + 0.1), 0.03, 0));
  }

  if (type === 'clothesline') {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, totalW + 0.25, 5), accentMat);
    rope.rotation.z = Math.PI / 2;
    rope.position.y = def.yOffset + def.height - 0.06;
    g.add(rope);
    const clothColors = [0xff4d9d, 0xf5d90a, 0x29e3f0, 0xf4ebd9, 0xa3e635, 0xf97316];
    const count = Math.max(4, laneSpan * 3);
    for (let i = 0; i < count; i++) {
      const cx = -totalW * 0.44 + (i / (count - 1)) * totalW * 0.88;
      const pivot = new THREE.Group();
      pivot.position.set(cx, def.yOffset + def.height - 0.06, 0);
      const isShirt = i % 2 === 0;
      const cloth = box(
        isShirt ? 0.55 : 0.32,
        def.height * (isShirt ? 0.7 : 0.88),
        0.04,
        new THREE.MeshLambertMaterial({ color: clothColors[i % clothColors.length], side: THREE.DoubleSide }),
        0,
        -def.height * (isShirt ? 0.35 : 0.44),
        0,
      );
      pivot.add(cloth);
      if (isShirt) {
        // Tay áo
        pivot.add(box(0.75, 0.16, 0.04, (cloth.material as THREE.Material), 0, -0.1, 0));
      }
      // Kẹp phơi
      pivot.add(box(0.04, 0.08, 0.06, darkMat, 0, 0, 0));
      g.add(pivot);
      anim.sway.push(pivot);
    }
    return;
  }

  if (type === 'boomGate') {
    // Barie sọc đỏ trắng + hộp motor + đèn nháy đỏ
    const stripes = 8;
    const segW = totalW / stripes;
    const white = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    for (let i = 0; i < stripes; i++) {
      g.add(box(segW, def.height * 0.55, def.length, i % 2 === 0 ? mainMat : white, -totalW / 2 + segW * (i + 0.5), def.yOffset + def.height * 0.5, 0));
    }
    g.add(box(0.5, def.yOffset + 0.3, 0.5, accentMat, -totalW / 2 - 0.1, (def.yOffset + 0.3) / 2, 0));
    for (const sx of [-0.3, 0.3]) {
      const lamp = box(0.18, 0.18, 0.18, new THREE.MeshBasicMaterial({ color: 0xff2a1f, toneMapped: false }), sx * totalW, def.yOffset + def.height * 0.95, 0);
      g.add(lamp);
      anim.blink.push(lamp);
    }
    return;
  }

  // Biển quảng cáo LED treo thấp có chữ phát sáng
  const texs = getSignTextures();
  const tex = texs[Math.floor(Math.random() * texs.length)];
  g.add(box(totalW, def.height, def.length, new THREE.MeshLambertMaterial({ color: 0x1f2937 }), 0, def.yOffset + def.height * 0.5, 0));
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(totalW * 0.96, def.height * 0.92),
    new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
  );
  face.position.set(0, def.yOffset + def.height * 0.5, def.length / 2 + 0.01);
  g.add(face);
  const edge = box(totalW + 0.06, 0.08, def.length + 0.06, new THREE.MeshBasicMaterial({ color: def.accentColor, toneMapped: false }), 0, def.yOffset + 0.04, 0);
  g.add(edge);
  anim.blink.push(edge);
}

function buildTruck(g: THREE.Group, totalW: number, withRamp: boolean): void {
  const K = TRUCK.CAB_LEN;
  const R = withRamp ? TRUCK.RAMP_LEN : 0;
  const C = withRamp ? TRUCK.CARGO_LEN : OBSTACLES.containerTruck.length - K;
  const H = TRUCK.DECK_H;
  const HC = TRUCK.CAB_H;
  const L = R + C + K;
  const backZ = L / 2; // đuôi xe (gần người chơi)
  const cargoBack = backZ - R;
  const cargoFront = cargoBack - C;
  const cabFront = cargoFront - K;

  addShadow(g, totalW, L);
  if (withRamp) buildRamp(g, totalW, R, H, backZ);

  // Khung gầm + 6 bánh
  g.add(box(totalW * 0.9, 0.35, C + K, darkMat, 0, 0.62, (cargoBack + cabFront) / 2));
  addWheels(g, [-totalW * 0.42, totalW * 0.42], [cargoBack - 0.9, cargoBack - 2.1, cabFront + 0.8], 0.5, 0.36);

  // Thùng container (hông có chữ); xe không dốc màu khác + cửa sau sọc đỏ
  const sideMat = new THREE.MeshLambertMaterial({ map: getTruckSideTexture(), color: withRamp ? 0xffffff : 0xa7f3e4 });
  const deckMat = new THREE.MeshLambertMaterial({ color: 0x9ca3af });
  const plainMat = new THREE.MeshLambertMaterial({ color: withRamp ? 0xcbd5e1 : 0x5eead4 });
  const cargo = new THREE.Mesh(new THREE.BoxGeometry(totalW, H - 0.8, C), [sideMat, sideMat, deckMat, darkMat, plainMat, plainMat]);
  cargo.position.set(0, 0.8 + (H - 0.8) / 2, (cargoBack + cargoFront) / 2);
  g.add(cargo);
  if (!withRamp) {
    g.add(box(0.05, H - 0.9, 0.04, darkMat, 0, 0.8 + (H - 0.8) / 2, cargoBack + 0.02));
    const stripe = new THREE.MeshBasicMaterial({ color: 0xe23b2e, toneMapped: false });
    for (const sx of [-0.3, 0.3]) g.add(box(0.12, H - 1.0, 0.04, stripe, sx * totalW, 0.8 + (H - 0.8) / 2, cargoBack + 0.03));
  }

  // Viền phát sáng mép nóc thùng: báo "chạy được trên này"
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x29e3f0, toneMapped: false });
  for (const sx of [-1, 1]) {
    g.add(box(0.07, 0.07, C, edgeMat, sx * (totalW / 2 - 0.02), H + 0.03, (cargoBack + cargoFront) / 2));
  }

  // Vạch vàng–đen ngang mép trước nóc thùng: "tới đây thì nhảy"
  const jumpMat = new THREE.MeshBasicMaterial({ map: getJumpEdgeTexture(), toneMapped: false });
  g.add(box(totalW * 0.92, 0.05, 0.7, jumpMat, 0, H + 0.03, cargoFront + 0.4));
  g.add(box(totalW * 0.92, 0.18, 0.05, jumpMat, 0, H - 0.1, cargoFront - 0.02));

  // Cabin
  const cabMat = new THREE.MeshLambertMaterial({ color: withRamp ? 0xe23b2e : 0x2563eb });
  g.add(box(totalW * 0.96, HC - 0.5, K, cabMat, 0, 0.5 + (HC - 0.5) / 2, (cargoFront + cabFront) / 2));
  g.add(box(totalW * 0.85, 0.6, 0.05, glassMat, 0, HC - 0.45, cabFront - 0.01));
  for (const sx of [-0.36, 0.36]) g.add(box(0.3, 0.18, 0.05, headMat, sx * totalW, 0.85, cabFront - 0.02));
  for (const sx of [-0.42, 0.42]) g.add(box(0.26, 0.18, 0.06, tailMat, sx * totalW, 0.7, cargoBack + 0.05));
  g.add(box(0.6, 0.22, 0.04, new THREE.MeshLambertMaterial({ color: 0xf8fafc }), 0, 0.42, backZ + 0.02));
}

let jumpEdgeTex: THREE.CanvasTexture | null = null;
/** Sọc chéo vàng–đen (dùng chung, tạo 1 lần) */
function getJumpEdgeTexture(): THREE.CanvasTexture {
  if (jumpEdgeTex) return jumpEdgeTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 16;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#111827';
    g.fillRect(0, 0, 64, 16);
    g.fillStyle = '#facc15';
    for (let x = -16; x < 64; x += 16) {
      g.beginPath();
      g.moveTo(x, 16);
      g.lineTo(x + 8, 0);
      g.lineTo(x + 16, 0);
      g.lineTo(x + 8, 16);
      g.fill();
    }
  }
  jumpEdgeTex = new THREE.CanvasTexture(c);
  jumpEdgeTex.colorSpace = THREE.SRGBColorSpace;
  jumpEdgeTex.wrapS = THREE.RepeatWrapping;
  jumpEdgeTex.repeat.set(2, 1);
  return jumpEdgeTex;
}

/** Dốc thép chevron vàng gắn đuôi xe tải */
function buildRamp(g: THREE.Group, totalW: number, R: number, H: number, backZ: number): void {
  const slopeLen = Math.hypot(R, H);
  const angle = Math.atan2(H, R);
  const side = new THREE.MeshLambertMaterial({ color: 0x374151 });
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(totalW * 0.92, 0.1, slopeLen), [
    side,
    side,
    new THREE.MeshLambertMaterial({ map: getRampTexture() }),
    new THREE.MeshLambertMaterial({ color: 0x1f2937 }),
    side,
    side,
  ]);
  ramp.rotation.x = angle;
  ramp.position.set(0, H / 2 - 0.03, backZ - R / 2);
  g.add(ramp);
  const strutMat = new THREE.MeshLambertMaterial({ color: 0x1f2937 });
  for (const sx of [-0.8, 0.8]) g.add(box(0.1, H * 0.55, 0.1, strutMat, sx * totalW * 0.5, H * 0.27, backZ - R * 0.55));
}

/** Hàng thùng phuy đổ nằm ngang chắn làn (nhảy) */
function buildBarrels(g: THREE.Group, totalW: number, h: number, L: number): void {
  addShadow(g, totalW, L);
  const cols = [0x2563eb, 0xe23b2e, 0x2563eb, 0xf59e0b];
  const n = Math.max(2, Math.round(totalW / 0.85));
  const r = h * 0.5;
  const ringMat = new THREE.MeshLambertMaterial({ color: 0xf5d90a });
  for (let i = 0; i < n; i++) {
    const x = -totalW / 2 + (totalW / n) * (i + 0.5);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L * 0.95, 14), new THREE.MeshLambertMaterial({ color: cols[i % cols.length] }));
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(x, r, i % 2 === 0 ? 0.08 : -0.08);
    g.add(barrel);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.01, 0.025, 4, 14), ringMat);
    ring.position.set(x, r, L * 0.2);
    g.add(ring);
  }
  const oil = new THREE.Mesh(
    new THREE.CircleGeometry(0.7, 16),
    new THREE.MeshPhongMaterial({ color: 0x06070b, shininess: 120, specular: 0x5566aa, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  oil.rotation.x = -Math.PI / 2;
  oil.scale.set(totalW * 0.7, 1.2, 1);
  oil.position.set(0, 0.015, L * 0.9);
  g.add(oil);
}

/**
 * Cột điện bê tông đổ chắn ngang đường: nằm sát đất (fallenPole, nhảy) hoặc gãy gác ngang (brokenPole, chui).
 * Gốc cột ở lề trái; dây điện đứt tóe lửa ở đầu cột bên phải.
 */
function buildPole(g: THREE.Group, totalW: number, yBottom: number, h: number, anim: ObstacleAnimRefs, laneSpan: number): void {
  // Chặn đủ 3 làn: 2 đầu cột ("|") nằm ngoài lề. Chặn 1–2 làn: kéo 2 đầu sát mép làn bị chặn,
  // không để chân cột / khối đỡ đứng giữa làn trống (nhìn như vật cản mà lại không có va chạm)
  const full = laneSpan >= 3;
  const endX = full ? 1.1 : 0.15;
  const out = full ? 0.9 : 0.12;
  const poleMat = new THREE.MeshLambertMaterial({ color: 0xb4b8c2 });
  const y = yBottom + h / 2;
  const len = full ? totalW + 2.4 : totalW + 0.3;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.42, h * 0.5, len, 10), poleMat);
  pole.rotation.z = Math.PI / 2;
  pole.position.set(full ? 0.4 : 0, y, 0);
  g.add(pole);
  const armMat = new THREE.MeshLambertMaterial({ color: 0x4b5563 });
  g.add(box(0.12, 0.12, 1.4, armMat, totalW / 2 + endX, y, 0));
  const porcelain = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
  for (const dz of [-0.55, 0, 0.55]) g.add(box(0.12, 0.2, 0.12, porcelain, totalW / 2 + endX, y + 0.16, dz));
  const stumpH = yBottom + 1.2;
  const stump = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.5, h * 0.55, stumpH, 10), poleMat);
  stump.position.set(-totalW / 2 - out, stumpH / 2, 0);
  g.add(stump);
  const wireMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (const dz of [-0.4, 0.4]) {
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 3.2, 4), wireMat);
    wire.rotation.x = Math.PI / 2 + dz;
    wire.position.set(totalW / 2 + endX, y + 0.4, dz * 3);
    g.add(wire);
  }
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, toneMapped: false });
  for (let i = 0; i < 2; i++) {
    const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.14 + i * 0.05, 0), sparkMat);
    spark.position.set(totalW / 2 + endX - 0.1 + i * 0.2, y + 0.25, -0.3 + i * 0.6);
    g.add(spark);
    anim.blink.push(spark);
  }
  g.add(box(totalW * 0.9, 0.06, 0.02, new THREE.MeshBasicMaterial({ color: 0xfff176, toneMapped: false }), 0, y, h * 0.5));
  if (yBottom < 0.2) {
    addShadow(g, totalW, 0.9);
  } else {
    // Cột gãy gác lên khối bê tông vỡ ở lề bên kia → thấy rõ khe hở bên dưới để chui
    const rubble = new THREE.MeshLambertMaterial({ color: 0x8b8f99 });
    g.add(box(full ? 0.9 : 0.4, yBottom + 0.1, 1.0, rubble, totalW / 2 + (full ? 0.9 : 0.2), (yBottom + 0.1) / 2, 0));
    // Dải sọc đỏ trắng treo dưới cột + viền sáng xanh ở mép dưới = "chui qua đây"
    g.add(box(totalW * 0.9, 0.05, 0.03, new THREE.MeshBasicMaterial({ color: 0x29e3f0, toneMapped: false }), 0, yBottom + 0.02, h * 0.5));
  }
  addAvoidDecal(g, totalW, yBottom < 0.2 ? 'jump' : 'duck');
}

/** Vạch sơn trên mặt đường trước vật cản: mũi tên vàng = nhảy, xanh = chui */
function addAvoidDecal(g: THREE.Group, totalW: number, kind: 'jump' | 'duck'): void {
  const key = kind === 'jump' ? 'decalJump' : 'decalDuck';
  if (!cache[key]) {
    cache[key] = canvasTexture(256, 128, (c) => {
      c.clearRect(0, 0, 256, 128);
      const col = kind === 'jump' ? '#f5d90a' : '#29e3f0';
      c.strokeStyle = col;
      c.lineWidth = 16;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (const x of [64, 192]) {
        c.beginPath();
        if (kind === 'jump') {
          c.moveTo(x - 34, 92);
          c.lineTo(x, 36);
          c.lineTo(x + 34, 92);
        } else {
          c.moveTo(x - 34, 36);
          c.lineTo(x, 92);
          c.lineTo(x + 34, 36);
        }
        c.stroke();
      }
    });
  }
  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(totalW * 0.9, 1.0),
    new THREE.MeshBasicMaterial({ map: cache[key], transparent: true, depthWrite: false, toneMapped: false }),
  );
  decal.rotation.x = -Math.PI / 2;
  decal.position.set(0, 0.02, 1.6);
  decal.renderOrder = 2;
  g.add(decal);
}

/** Biển quảng cáo LED bị tông sập: khung thép gãy gác chéo ngang đường, mép dưới cao 1,05 m (chui) */
function buildFallenBillboard(g: THREE.Group, totalW: number, yBottom: number, h: number, anim: ObstacleAnimRefs): void {
  const steel = new THREE.MeshLambertMaterial({ color: 0x4b5563 });
  const tex = getSignTextures()[Math.floor(Math.random() * getSignTextures().length)];
  const panel = new THREE.Group();
  panel.add(box(totalW + 1.2, h, 0.18, new THREE.MeshLambertMaterial({ color: 0x1f2937 }), 0.3, 0, 0));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(totalW + 1.0, h * 0.9), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  face.position.set(0.3, 0, 0.1);
  panel.add(face);
  panel.position.y = yBottom + h / 2;
  panel.rotation.z = -0.06;
  g.add(panel);
  // Khung chân biển gãy ở lề trái + giá đỡ đổ nghiêng
  g.add(box(0.2, yBottom + h + 1.2, 0.2, steel, -totalW / 2 - 0.9, (yBottom + h + 1.2) / 2, 0));
  const strut = box(0.14, 2.6, 0.14, steel, totalW / 2 + 0.8, 1.0, 0);
  strut.rotation.z = 0.5;
  g.add(strut);
  // Bóng đèn LED chập chờn
  for (let i = 0; i < 3; i++) {
    const led = box(0.16, 0.16, 0.06, new THREE.MeshBasicMaterial({ color: 0xff4d9d, toneMapped: false }), -totalW / 2 + i * (totalW / 2), yBottom + h + 0.05, 0.12);
    g.add(led);
    anim.blink.push(led);
  }
  g.add(box(totalW * 0.9, 0.05, 0.03, new THREE.MeshBasicMaterial({ color: 0x29e3f0, toneMapped: false }), 0, yBottom + 0.02, 0.15));
  addAvoidDecal(g, totalW, 'duck');
}

/** Giàn giáo công trình đổ: ống thép, ván gỗ, lưới xanh nằm ngang đường (nhảy) */
function buildScaffold(g: THREE.Group, totalW: number, h: number, L: number): void {
  addShadow(g, totalW, L);
  const pipe = new THREE.MeshLambertMaterial({ color: 0xb8bcc6 });
  const plank = new THREE.MeshLambertMaterial({ color: 0xa16207 });
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, totalW + 0.8, 6), pipe);
    p.rotation.z = Math.PI / 2;
    p.rotation.y = (Math.random() - 0.5) * 0.3;
    p.position.set(0, 0.08 + (i % 2) * h * 0.55, (i - 1.5) * 0.3);
    g.add(p);
  }
  for (let i = 0; i < 3; i++) {
    const pl = box(totalW * 0.45, 0.06, 0.32, plank, -totalW * 0.3 + i * totalW * 0.3, h * 0.55 + i * 0.04, (i - 1) * 0.25);
    pl.rotation.z = (Math.random() - 0.5) * 0.4;
    g.add(pl);
  }
  // Lưới an toàn xanh rủ xuống
  const net = new THREE.Mesh(new THREE.PlaneGeometry(totalW, h), new THREE.MeshLambertMaterial({ color: 0x16a34a, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
  net.position.set(0, h / 2, L * 0.45);
  net.rotation.x = -0.3;
  g.add(net);
  g.add(box(totalW * 0.9, 0.06, 0.02, new THREE.MeshBasicMaterial({ color: 0xfff176, toneMapped: false }), 0, h, L * 0.5));
  addAvoidDecal(g, totalW, 'jump');
}

/** Trụ cầu vượt bê tông: chân trụ có sọc phản quang vàng đen + gờ chắn va */
function buildOverpassPillar(g: THREE.Group, w: number, h: number, anim: ObstacleAnimRefs): void {
  const concrete = new THREE.MeshLambertMaterial({ color: 0xb8bcc6 });
  const col = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.48, h, 16), concrete);
  col.position.y = h / 2;
  g.add(col);
  // Đầu trụ loe đỡ dầm
  const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 1.3, 0.5, w * 1.1), concrete);
  cap.position.y = h - 0.25;
  g.add(cap);
  // Sọc phản quang chân trụ để dễ thấy trong đêm
  const stripeTex = canvasTexture(64, 64, (c) => {
    c.fillStyle = '#111';
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = '#f5d90a';
    for (let i = -64; i < 128; i += 22) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i + 11, 0);
      c.lineTo(i - 53, 64);
      c.lineTo(i - 64, 64);
      c.closePath();
      c.fill();
    }
  });
  stripeTex.wrapS = THREE.RepeatWrapping;
  stripeTex.repeat.set(4, 1);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.5, w * 0.5, 1.0, 16, 1, true), new THREE.MeshBasicMaterial({ map: stripeTex, toneMapped: false }));
  band.position.y = 0.6;
  g.add(band);
  // Gờ bê tông chắn va quanh chân trụ
  const curb = new THREE.Mesh(new THREE.BoxGeometry(w * 1.25, 0.35, w * 1.4), new THREE.MeshLambertMaterial({ color: 0xe5e7eb }));
  curb.position.y = 0.175;
  g.add(curb);
  const lamp = box(0.16, 0.16, 0.05, new THREE.MeshBasicMaterial({ color: 0xffb300, toneMapped: false }), 0, 1.6, w * 0.5);
  g.add(lamp);
  anim.blink.push(lamp);
  addShadow(g, w * 1.3, w * 1.5);
}

/** Mặt cầu vượt bắc ngang trên cao: dầm, lan can, đèn cầu, biển tên cầu */
/** Tàu metro 3 toa (dài theo trục X) chạy trên cầu vượt cao */
function buildMetroTrain(deckTopY: number): THREE.Group {
  const t = new THREE.Group();
  const body = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
  const stripe = new THREE.MeshLambertMaterial({ color: 0x1d4ed8 });
  const red = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
  const roof = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  const under = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const win = new THREE.MeshBasicMaterial({ color: 0xffe7a8, toneMapped: false });
  const head = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const tail = new THREE.MeshBasicMaterial({ color: 0xff3b3b, toneMapped: false });
  const CAR = 11.5;
  const GAP = 0.6;
  const H = 3.0;
  const W = 2.7;
  const y0 = deckTopY + 0.35;
  for (let i = 0; i < 3; i++) {
    const cx = (i - 1) * (CAR + GAP);
    t.add(box(CAR, H, W, body, cx, y0 + H / 2, 0));
    t.add(box(CAR, 0.5, W - 0.3, under, cx, y0 + 0.1, 0));
    t.add(box(CAR - 0.6, 0.25, W - 0.5, roof, cx, y0 + H + 0.12, 0));
    for (const s of [-1, 1]) {
      // sọc xanh + sọc đỏ mảnh, dải cửa sổ sáng ấm
      t.add(box(CAR - 0.2, 0.28, 0.04, stripe, cx, y0 + 0.75, s * (W / 2 + 0.01)));
      t.add(box(CAR - 0.2, 0.08, 0.04, red, cx, y0 + 0.55, s * (W / 2 + 0.01)));
      t.add(box(CAR - 1.2, 0.85, 0.04, win, cx, y0 + 1.9, s * (W / 2 + 0.02)));
      for (const dx of [-CAR / 4, CAR / 4]) t.add(box(1.0, 2.2, 0.05, stripe, cx + dx, y0 + 1.4, s * (W / 2 + 0.03)));
    }
  }
  // Đầu & đuôi tàu: kính lái + đèn
  for (const s of [-1, 1]) {
    const ex = s * (1.5 * CAR + GAP);
    t.add(box(0.06, 1.0, W - 0.5, new THREE.MeshLambertMaterial({ color: 0x0f172a }), ex + s * 0.01, y0 + 2.0, 0));
    for (const dz of [-0.85, 0.85]) t.add(box(0.06, 0.18, 0.35, s > 0 ? head : tail, ex + s * 0.02, y0 + 0.9, dz));
  }
  t.visible = false;
  return t;
}

function buildOverpassDeck(g: THREE.Group, anim: ObstacleAnimRefs): void {
  // Cầu cạn metro: kéo dài qua khoảng trống giữa 2 dãy nhà
  const span = ROAD.WIDTH + 60;
  const y = OVERPASS.DECK_Y;
  const concrete = new THREE.MeshLambertMaterial({ color: 0xa3a8b4 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x6b7280 });
  g.add(box(span, 0.9, 6, concrete, 0, y + 0.45, 0));
  // Dầm chữ I dưới mặt cầu
  for (const dz of [-2.2, 0, 2.2]) g.add(box(span, 0.5, 0.5, dark, 0, y - 0.25, dz));
  // Lan can 2 bên
  for (const dz of [-2.9, 2.9]) {
    g.add(box(span, 0.12, 0.12, new THREE.MeshLambertMaterial({ color: 0xe5e7eb }), 0, y + 1.6, dz));
    for (let x = -span / 2; x <= span / 2; x += 2.5) g.add(box(0.1, 0.7, 0.1, dark, x, y + 1.25, dz));
  }
  // Trụ phụ trên vỉa hè 2 bên (ngoài lòng đường)
  for (const side of [-1, 1]) {
    const px = side * (ROAD.WIDTH / 2 + 4.5);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.75, y, 12), concrete);
    col.position.set(px, y / 2, 0);
    g.add(col);
  }
  // Biển tên cầu phát sáng
  const sign = canvasTexture(512, 96, (c) => {
    c.fillStyle = '#065f46';
    c.fillRect(0, 0, 512, 96);
    c.strokeStyle = '#fff';
    c.lineWidth = 6;
    c.strokeRect(6, 6, 500, 84);
    c.fillStyle = '#fff';
    c.font = 'bold 50px "Anton SC", Impact, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('CẦU VƯỢT 141', 256, 50);
  });
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.8), new THREE.MeshBasicMaterial({ map: sign, toneMapped: false }));
  signMesh.position.set(0, y + 0.45, 3.02);
  g.add(signMesh);
  // Đường ray metro trên mặt cầu + tàu chạy ngang
  const rail = new THREE.MeshLambertMaterial({ color: 0x475569 });
  for (const dz of [-0.72, 0.72]) g.add(box(span, 0.12, 0.12, rail, 0, y + 0.96, dz));
  const train = buildMetroTrain(y + 0.9);
  g.add(train);
  anim.train.push(train);
  // Đèn cầu dọc lan can
  for (let x = -span / 2 + 3; x < span / 2; x += 6) {
    const l = box(0.25, 0.12, 0.25, new THREE.MeshBasicMaterial({ color: 0xffe3a0, toneMapped: false }), x, y + 2.2, 2.9);
    g.add(l);
    if (Math.abs(x) < 1) anim.blink.push(l);
  }
}
