import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROAD } from '../config';

export interface LandmarkBuildTools {
  g: <T extends THREE.BufferGeometry>(geo: T) => T;
  m: <T extends THREE.Material>(mat: T) => T;
  canvasTex: (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: boolean) => THREE.CanvasTexture;
  /** Đăng ký hàm cập nhật đèn đêm cho công trình (gọi mỗi khung hình khi chế độ đêm/ngày đổi hoặc đang chạy) */
  onNightUpdate: (fn: (timeSec: number, night: boolean) => void) => void;
}

/** Gộp danh sách BufferGeometry tạm rồi giải phóng bản lẻ, trả về 1 geometry duy nhất để giảm draw call */
function bakeGeos(tools: LandmarkBuildTools, parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return tools.g(merged ?? new THREE.BoxGeometry(0.1, 0.1, 0.1));
}

// ============================================================================
// 1. NHÀ THỜ ĐỨC BÀ SÀI GÒN (Công xã Paris)
// ============================================================================
export function buildDucBaCathedral(t: LandmarkBuildTools): THREE.Group {
  const root = new THREE.Group();

  // Cổng biển giới thiệu đầu khu Công xã Paris
  root.add(makeBoulevardSign(t, 'NHÀ THỜ ĐỨC BÀ', 'CÔNG XÃ PARIS  ·  VƯƠNG CUNG THÁNH ĐƯỜNG 1880', '#9a3412', '#fef3c7', 34));

  // Đặt Nhà thờ bên lề phải, xoay nghiêng ~22° hướng về phía người chơi đang chạy tới để nhìn trọn mặt tiền 2 tháp chuông
  const site = new THREE.Group();
  const baseX = ROAD.WIDTH / 2 + ROAD.CURB_WIDTH + ROAD.SIDEWALK_WIDTH + 11.5;
  site.position.set(baseX, 0, -4);
  site.rotation.y = -Math.PI / 2 + 0.38;
  root.add(site);

  // Texture gạch đỏ Marseille đặc trưng
  const brickTex = t.canvasTex(
    256,
    256,
    (c) => {
      c.fillStyle = '#b84a32';
      c.fillRect(0, 0, 256, 256);
      const shades = ['#c85a3e', '#a93f28', '#d0674b', '#9e3923'];
      const rowH = 16;
      const bw = 32;
      for (let r = 0; r < 16; r++) {
        const off = (r % 2) * (bw / 2);
        for (let x = -bw; x < 256 + bw; x += bw) {
          c.fillStyle = shades[(r * 7 + Math.floor((x + 64) / bw)) & 3];
          c.fillRect(x + off + 1, r * rowH + 1, bw - 2, rowH - 2);
        }
      }
    },
    true,
  );
  brickTex.repeat.set(3, 3);

  // Texture mặt tiền chính: 3 cổng vòm nhọn Gothic + cửa sổ Hoa Hồng (Rose Window) + hàng vòm đá trắng
  const facadeTex = t.canvasTex(512, 512, (c) => {
    c.fillStyle = '#bd4e35';
    c.fillRect(0, 0, 512, 512);
    // Vân gạch mảnh
    c.fillStyle = 'rgba(90,25,12,0.22)';
    for (let y = 0; y < 512; y += 12) c.fillRect(0, y, 512, 2);

    // Gờ đá vôi trắng phân tầng
    c.fillStyle = '#f1ece1';
    c.fillRect(0, 188, 512, 14);
    c.fillRect(0, 326, 512, 12);

    // Hàng vòm nhỏ Gothic tầng trên
    for (let i = 0; i < 9; i++) {
      const cx = 46 + i * 52;
      c.fillStyle = '#e7e0d2';
      c.beginPath();
      c.moveTo(cx - 16, 188);
      c.lineTo(cx - 16, 132);
      c.quadraticCurveTo(cx, 108, cx + 16, 132);
      c.lineTo(cx + 16, 188);
      c.fill();
      c.fillStyle = '#3b1d16';
      c.fillRect(cx - 8, 138, 16, 48);
    }

    // Cửa sổ Hoa Hồng (Rose Window) chính giữa
    const rx = 256;
    const ry = 258;
    c.beginPath();
    c.arc(rx, ry, 54, 0, Math.PI * 2);
    c.fillStyle = '#f5f0e6';
    c.fill();
    c.beginPath();
    c.arc(rx, ry, 44, 0, Math.PI * 2);
    c.fillStyle = '#1e1b4b';
    c.fill();
    const glassCols = ['#ef4444', '#38bdf8', '#facc15', '#f472b6'];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      c.beginPath();
      c.arc(rx + Math.cos(a) * 26, ry + Math.sin(a) * 26, 9, 0, Math.PI * 2);
      c.fillStyle = glassCols[k % glassCols.length];
      c.fill();
    }
    c.beginPath();
    c.arc(rx, ry, 13, 0, Math.PI * 2);
    c.fillStyle = '#fde047';
    c.fill();

    // 3 Cổng vòm nhọn Gothic ở tầng trệt
    const portals: ReadonlyArray<[number, number, number]> = [
      [116, 52, 118],
      [256, 76, 152],
      [396, 52, 118],
    ];
    for (const [px, pw, ph] of portals) {
      c.fillStyle = '#f1ece1';
      c.beginPath();
      c.moveTo(px - pw, 512);
      c.lineTo(px - pw, 512 - ph * 0.65);
      c.quadraticCurveTo(px, 512 - ph * 1.18, px + pw, 512 - ph * 0.65);
      c.lineTo(px + pw, 512);
      c.fill();

      c.fillStyle = '#432318';
      const iw = pw * 0.68;
      const ih = ph * 0.82;
      c.beginPath();
      c.moveTo(px - iw, 512);
      c.lineTo(px - iw, 512 - ih * 0.65);
      c.quadraticCurveTo(px, 512 - ih * 1.12, px + iw, 512 - ih * 0.65);
      c.lineTo(px + iw, 512);
      c.fill();
    }
  });

  // Texture ô cửa lá sách tháp chuông
  const towerTex = t.canvasTex(256, 512, (c) => {
    c.fillStyle = '#bd4e35';
    c.fillRect(0, 0, 256, 512);
    c.fillStyle = '#f1ece1';
    c.fillRect(0, 0, 18, 512);
    c.fillRect(238, 0, 18, 512);
    for (const y of [150, 310, 430]) c.fillRect(0, y, 256, 12);
    // Cửa vòm đôi tầng chuông
    for (const cx of [86, 170]) {
      c.fillStyle = '#f1ece1';
      c.fillRect(cx - 26, 48, 52, 96);
      c.fillStyle = '#292524';
      c.fillRect(cx - 18, 58, 36, 84);
      c.fillStyle = '#57534e';
      for (let ly = 64; ly < 138; ly += 8) c.fillRect(cx - 16, ly, 32, 3);
      // Cửa sổ hẹp tầng giữa
      c.fillStyle = '#292524';
      c.fillRect(cx - 12, 195, 24, 90);
    }
  });

  const brickMat = t.m(new THREE.MeshLambertMaterial({ map: brickTex, emissive: 0x3b120b, emissiveIntensity: 0.16 }));
  const facadeMat = t.m(new THREE.MeshLambertMaterial({ map: facadeTex, emissive: 0xffffff, emissiveMap: facadeTex, emissiveIntensity: 0.22 }));
  const towerMat = t.m(new THREE.MeshLambertMaterial({ map: towerTex, emissive: 0xffffff, emissiveMap: towerTex, emissiveIntensity: 0.18 }));
  const stoneMat = t.m(new THREE.MeshLambertMaterial({ color: 0xf1ece1, emissive: 0x292524, emissiveIntensity: 0.15 }));
  const spireMat = t.m(new THREE.MeshLambertMaterial({ color: 0x334155, emissive: 0x0f172a, emissiveIntensity: 0.2 }));
  const roofMat = t.m(new THREE.MeshLambertMaterial({ color: 0x991b1b }));

  // Thân nhà nguyện chính (Nave) kéo dài về phía sau + mái ngói dốc
  const nave = new THREE.Mesh(t.g(new THREE.BoxGeometry(13.6, 13.2, 26)), brickMat);
  nave.position.set(0, 6.6, -7);
  site.add(nave);

  const naveRoof = new THREE.Mesh(t.g(new THREE.ConeGeometry(10.2, 5.2, 4)), roofMat);
  naveRoof.rotation.y = Math.PI / 4;
  naveRoof.scale.set(0.96, 1, 1.9);
  naveRoof.position.set(0, 15.8, -7);
  site.add(naveRoof);

  // Khối mặt tiền trung tâm (có Rose Window & 3 cổng)
  const centerFront = new THREE.Mesh(
    t.g(new THREE.BoxGeometry(8.8, 14.8, 2.4)),
    [brickMat, brickMat, stoneMat, stoneMat, facadeMat, brickMat],
  );
  centerFront.position.set(0, 7.4, 6.2);
  site.add(centerFront);

  // Trán tường tam giác + đồng hồ nhỏ giữa 2 tháp
  const gable = new THREE.Mesh(t.g(new THREE.ConeGeometry(5.8, 3.4, 4)), brickMat);
  gable.rotation.y = Math.PI / 4;
  gable.scale.set(1.08, 1, 0.35);
  gable.position.set(0, 16.5, 6.2);
  site.add(gable);

  // Hai tháp chuông đôi đối xứng + chóp nhọn bát giác cao vút + Thánh giá trên đỉnh
  const stoneParts: THREE.BufferGeometry[] = [];
  const spireParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const tx = side * 6.3;
    const tower = new THREE.Mesh(
      t.g(new THREE.BoxGeometry(4.4, 19.5, 4.4)),
      [towerMat, towerMat, stoneMat, stoneMat, towerMat, towerMat],
    );
    tower.position.set(tx, 9.75, 6.0);
    site.add(tower);

    // Gờ đá trắng cổ tháp
    const cornice = new THREE.BoxGeometry(4.9, 0.65, 4.9);
    cornice.translate(tx, 19.6, 6.0);
    stoneParts.push(cornice);

    // Chóp kẽm bát giác cao 11,5m đặc trưng (lắp năm 1895)
    const spire = new THREE.ConeGeometry(2.35, 11.8, 8);
    spire.translate(tx, 25.8, 6.0);
    spireParts.push(spire);

    // 4 tháp nhọn nhỏ ở 4 góc chân chóp
    for (const cx of [-1.75, 1.75]) {
      for (const cz of [-1.75, 1.75]) {
        const pin = new THREE.ConeGeometry(0.36, 2.1, 4);
        pin.translate(tx + cx, 20.9, 6.0 + cz);
        stoneParts.push(pin);
      }
    }

    // Thánh giá trắng trên đỉnh mỗi chóp (cao ~32.8m)
    const vBar = new THREE.BoxGeometry(0.18, 1.7, 0.18);
    vBar.translate(tx, 32.3, 6.0);
    const hBar = new THREE.BoxGeometry(0.95, 0.18, 0.18);
    hBar.translate(tx, 32.55, 6.0);
    stoneParts.push(vBar, hBar);
  }

  // Các trụ tường (buttresses) dọc hông nhà thờ
  for (let i = 0; i < 5; i++) {
    for (const side of [-1, 1]) {
      const b = new THREE.BoxGeometry(0.75, 11.5, 0.9);
      b.translate(side * 7.1, 5.75, 1 - i * 4.5);
      stoneParts.push(b);
    }
  }

  // Tượng Đức Mẹ Hòa Bình trên bệ đá cẩm thạch trắng ở quảng trường phía trước mặt tiền
  const plazaBed = new THREE.Mesh(t.g(new THREE.CylinderGeometry(3.2, 3.5, 0.32, 16)), brickMat);
  plazaBed.position.set(0, 0.16, 13.8);
  const flowers = new THREE.Mesh(t.g(new THREE.CylinderGeometry(2.7, 2.7, 0.38, 16)), roofMat);
  flowers.position.set(0, 0.22, 13.8);
  site.add(plazaBed, flowers);

  const ped = new THREE.BoxGeometry(1.1, 3.8, 1.1);
  ped.translate(0, 2.1, 13.8);
  const mary = new THREE.CylinderGeometry(0.28, 0.42, 2.1, 8);
  mary.translate(0, 5.05, 13.8);
  const head = new THREE.SphereGeometry(0.24, 8, 6);
  head.translate(0, 6.3, 13.8);
  stoneParts.push(ped, mary, head);

  site.add(new THREE.Mesh(bakeGeos(t, stoneParts), stoneMat));
  site.add(new THREE.Mesh(bakeGeos(t, spireParts), spireMat));

  return root;
}

// ============================================================================
// 2. BƯU ĐIỆN TRUNG TÂM SÀI GÒN
// ============================================================================
export function buildBuuDienPostOffice(t: LandmarkBuildTools): THREE.Group {
  const root = new THREE.Group();

  root.add(makeBoulevardSign(t, 'BƯU ĐIỆN THÀNH PHỐ', 'KIẾN TRÚC PHÁP CỔ 1891  ·  CÔNG XÃ PARIS', '#854d0e', '#fef08a', 34));

  const site = new THREE.Group();
  const baseX = ROAD.WIDTH / 2 + ROAD.CURB_WIDTH + ROAD.SIDEWALK_WIDTH + 9.8;
  site.position.set(baseX, 0, -4);
  site.rotation.y = -Math.PI / 2 + 0.32;
  root.add(site);

  // Texture 2 tầng cánh nhà vàng hoàng yến + pilaster trắng + cửa chớp gỗ xanh lá mạ đặc trưng
  const wingTex = t.canvasTex(
    512,
    256,
    (c) => {
      c.fillStyle = '#eab308';
      c.fillRect(0, 0, 512, 256);
      // Gờ chỉ trắng trên, giữa, chân tường
      c.fillStyle = '#fefce8';
      c.fillRect(0, 0, 512, 18);
      c.fillRect(0, 122, 512, 12);
      c.fillStyle = '#d6d3d1';
      c.fillRect(0, 236, 512, 20);

      // 4 nhịp cửa sổ trên mỗi tấm 512
      for (let i = 0; i < 4; i++) {
        const x = i * 128;
        // Cột pilaster trắng nổi
        c.fillStyle = '#fffbeb';
        c.fillRect(x + 4, 18, 14, 218);
        c.fillRect(x + 110, 18, 14, 218);

        // Tầng 2: cửa sổ + 2 cánh cửa chớp xanh lá đậm (#15803d)
        c.fillStyle = '#15803d';
        c.fillRect(x + 24, 34, 20, 74);
        c.fillRect(x + 84, 34, 20, 74);
        c.fillStyle = '#1e293b';
        c.fillRect(x + 46, 34, 36, 74);
        c.fillStyle = '#fef9c3';
        c.fillRect(x + 42, 26, 44, 8);

        // Tầng 1: cửa vòm lớn + cửa chớp xanh
        c.fillStyle = '#15803d';
        c.fillRect(x + 24, 152, 18, 76);
        c.fillRect(x + 86, 152, 18, 76);
        c.fillStyle = '#fffbeb';
        c.beginPath();
        c.arc(x + 64, 166, 22, Math.PI, 0);
        c.fill();
        c.fillStyle = '#292524';
        c.beginPath();
        c.arc(x + 64, 168, 18, Math.PI, 0);
        c.fill();
        c.fillRect(x + 46, 168, 36, 62);
      }
    },
    true,
  );
  wingTex.repeat.set(2, 1);

  // Texture khối sảnh đồng hồ chính giữa
  const centerTex = t.canvasTex(512, 512, (c) => {
    c.fillStyle = '#eab308';
    c.fillRect(0, 0, 512, 512);
    c.fillStyle = '#fffbeb';
    c.fillRect(0, 0, 512, 26);
    c.fillRect(16, 0, 28, 512);
    c.fillRect(468, 0, 28, 512);

    // Bảng chữ BƯU ĐIỆN & năm xây dựng 1886 - 1891
    c.fillStyle = '#fffbeb';
    c.fillRect(56, 178, 400, 52);
    c.strokeStyle = '#a16207';
    c.lineWidth = 4;
    c.strokeRect(60, 182, 392, 44);
    c.fillStyle = '#78350f';
    c.textAlign = 'center';
    c.font = 'bold 34px "Anton SC", Impact, sans-serif';
    c.fillText('BƯU ĐIỆN  ·  1886 – 1891', 256, 217);

    // Đồng hồ tròn lớn cổ điển ở trán tường trên
    const cx = 256;
    const cy = 102;
    c.beginPath();
    c.arc(cx, cy, 58, 0, Math.PI * 2);
    c.fillStyle = '#fffbeb';
    c.fill();
    c.lineWidth = 9;
    c.strokeStyle = '#854d0e';
    c.stroke();
    c.strokeStyle = '#0f172a';
    for (let h = 0; h < 12; h++) {
      const a = (h / 12) * Math.PI * 2;
      c.lineWidth = h % 3 === 0 ? 5 : 3;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40);
      c.lineTo(cx + Math.cos(a) * 50, cy + Math.sin(a) * 50);
      c.stroke();
    }
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(cx, cy);
    c.lineTo(cx - 22, cy - 20);
    c.moveTo(cx, cy);
    c.lineTo(cx + 30, cy - 14);
    c.stroke();

    // Cổng vòm chính lớn ở tầng trệt
    c.fillStyle = '#fffbeb';
    c.beginPath();
    c.arc(256, 360, 118, Math.PI, 0);
    c.lineTo(374, 512);
    c.lineTo(138, 512);
    c.closePath();
    c.fill();

    c.fillStyle = '#1c1917';
    c.beginPath();
    c.arc(256, 366, 96, Math.PI, 0);
    c.lineTo(352, 512);
    c.lineTo(160, 512);
    c.closePath();
    c.fill();

    // Khung sắt vòm kính vàng ấm bên trong cổng
    c.strokeStyle = '#facc15';
    c.lineWidth = 5;
    c.beginPath();
    c.arc(256, 366, 92, Math.PI, 0);
    c.stroke();
  });

  const yellowMat = t.m(new THREE.MeshLambertMaterial({ color: 0xeab308, emissive: 0x422006, emissiveIntensity: 0.16 }));
  const wingMat = t.m(new THREE.MeshLambertMaterial({ map: wingTex, emissive: 0xffffff, emissiveMap: wingTex, emissiveIntensity: 0.22 }));
  const centerMat = t.m(new THREE.MeshLambertMaterial({ map: centerTex, emissive: 0xffffff, emissiveMap: centerTex, emissiveIntensity: 0.25 }));
  const whiteMat = t.m(new THREE.MeshLambertMaterial({ color: 0xfefce8, emissive: 0x292524, emissiveIntensity: 0.16 }));
  const greenIron = t.m(new THREE.MeshLambertMaterial({ color: 0x166534, emissive: 0x052e16, emissiveIntensity: 0.2 }));

  // Hai cánh nhà đối xứng dài 36m
  const mainWing = new THREE.Mesh(
    t.g(new THREE.BoxGeometry(36, 9.6, 10.5)),
    [yellowMat, yellowMat, whiteMat, whiteMat, wingMat, yellowMat],
  );
  mainWing.position.set(0, 4.8, 0);
  site.add(mainWing);

  // Mái vòm thép xanh kiểu nhà ga Eiffel nhô lên phía sau lan can mái
  const vault = new THREE.Mesh(t.g(new THREE.CylinderGeometry(5.2, 5.2, 32, 16, 1, false, 0, Math.PI)), greenIron);
  vault.rotation.z = Math.PI / 2;
  vault.scale.set(1, 1, 0.72);
  vault.position.set(0, 9.5, -0.6);
  site.add(vault);

  // Khối sảnh đồng hồ chính giữa nhô ra trước
  const pavilion = new THREE.Mesh(
    t.g(new THREE.BoxGeometry(10.8, 12.8, 3.2)),
    [yellowMat, yellowMat, whiteMat, whiteMat, centerMat, yellowMat],
  );
  pavilion.position.set(0, 6.4, 5.4);
  site.add(pavilion);

  // Vòm trán tường Baroque trắng trên đỉnh đồng hồ + lan can mái + mái hiên sắt xanh đón khách
  const whiteParts: THREE.BufferGeometry[] = [];
  const archCrown = new THREE.CylinderGeometry(4.2, 4.2, 3.3, 16, 1, false, 0, Math.PI);
  archCrown.rotateZ(Math.PI / 2);
  archCrown.rotateY(Math.PI / 2);
  archCrown.scale(1.15, 0.52, 1);
  archCrown.translate(0, 12.8, 5.4);
  whiteParts.push(archCrown);

  const parapetL = new THREE.BoxGeometry(12.2, 0.9, 0.45);
  parapetL.translate(-11.8, 10.05, 5.05);
  const parapetR = new THREE.BoxGeometry(12.2, 0.9, 0.45);
  parapetR.translate(11.8, 10.05, 5.05);
  const steps = new THREE.BoxGeometry(10.2, 0.45, 2.4);
  steps.translate(0, 0.22, 7.6);
  whiteParts.push(parapetL, parapetR, steps);
  site.add(new THREE.Mesh(bakeGeos(t, whiteParts), whiteMat));

  // Mái đón bằng sắt xanh lá mạ trước cửa chính
  const canopy = new THREE.Mesh(t.g(new THREE.BoxGeometry(7.8, 0.26, 2.4)), greenIron);
  canopy.position.set(0, 4.3, 7.8);
  site.add(canopy);

  return root;
}

// ============================================================================
// 3. LANDMARK 81 — TÒA THÁP BÓ TRE VƯƠN CAO (Vinhomes Central Park)
// ============================================================================
export function buildLandmark81Entry(t: LandmarkBuildTools): THREE.Group {
  return makeBoulevardSign(t, 'LANDMARK 81', 'HƯỚNG THẲNG TỚI TÒA THÁP BÓ TRE 461,2M', '#0c4a6e', '#7dd3fc', 0);
}

export function buildLandmark81Tower(t: LandmarkBuildTools): THREE.Group {
  const root = new THREE.Group();

  // Đặt sát mép vỉa hè phải (x = 13m: lệch <1,7° từ 450m → trực diện giữa chân trời, rộng rãi không chạm làn xe!)
  const site = new THREE.Group();
  site.position.set(13.0, 0, 0);
  site.rotation.y = 0.22;
  root.add(site);

  // Texture kính xanh bạc phản chiếu mây trời + đường chia tầng mảnh
  const glassTex = t.canvasTex(
    256,
    512,
    (c) => {
      const grad = c.createLinearGradient(0, 0, 256, 512);
      grad.addColorStop(0, '#bae6fd');
      grad.addColorStop(0.35, '#38bdf8');
      grad.addColorStop(0.75, '#0284c7');
      grad.addColorStop(1, '#0369a1');
      c.fillStyle = grad;
      c.fillRect(0, 0, 256, 512);

      // Các đường phân tầng ngang & đố kính dọc
      c.fillStyle = 'rgba(255,255,255,0.28)';
      for (let y = 0; y < 512; y += 14) c.fillRect(0, y, 256, 2);
      c.fillStyle = 'rgba(12,74,110,0.35)';
      for (let x = 0; x < 256; x += 32) c.fillRect(x, 0, 2, 512);

      // Vệt nắng chéo phản chiếu trên mặt kính
      c.fillStyle = 'rgba(255,255,255,0.18)';
      c.beginPath();
      c.moveTo(0, 90);
      c.lineTo(256, 20);
      c.lineTo(256, 75);
      c.lineTo(0, 145);
      c.closePath();
      c.fill();
    },
    true,
  );

  // Texture phát sáng cửa sổ ban đêm: dải tầng sáng vàng ấm + trắng lạnh xen kẽ giống Landmark 81 lên đèn đêm
  const glassNightTex = t.canvasTex(
    256,
    512,
    (c) => {
      c.fillStyle = '#07223a';
      c.fillRect(0, 0, 256, 512);
      const winColors = ['#e0f2fe', '#fef08a', '#7dd3fc', '#ffffff', '#fde68a'];
      for (let y = 4; y < 512; y += 14) {
        const bandLit = ((y * 7) % 5) !== 0;
        for (let x = 4; x < 252; x += 32) {
          const hash = ((x * 13 + y * 31) >>> 0) % 10;
          if (bandLit && hash < 7) {
            c.fillStyle = winColors[hash % winColors.length];
            c.fillRect(x + 2, y + 2, 24, 9);
          } else {
            c.fillStyle = '#0c4a6e';
            c.fillRect(x + 2, y + 2, 24, 9);
          }
        }
      }
    },
    true,
  );

  // fog: false để tòa tháp hiện rõ nét ngay từ khoảng cách 450–770m ở đường chân trời
  const glassMat = t.m(
    new THREE.MeshPhongMaterial({
      map: glassTex,
      emissive: 0xffffff,
      emissiveMap: glassNightTex,
      emissiveIntensity: 0.1,
      specular: 0xe0f2fe,
      shininess: 95,
      fog: false,
    }),
  );
  glassMat.userData.skipDaySweep = true;
  const ledMat = t.m(new THREE.MeshBasicMaterial({ color: 0xcbd5e1, toneMapped: false, fog: false }));
  const beaconMat = t.m(new THREE.MeshBasicMaterial({ color: 0x991b1b, toneMapped: false, fog: false }));
  const podiumMat = t.m(new THREE.MeshLambertMaterial({ color: 0xf1f5f9, emissive: 0xfbbf24, emissiveIntensity: 0.06, fog: false }));
  podiumMat.userData.skipDaySweep = true;
  const podiumGlowMat = t.m(new THREE.MeshBasicMaterial({ color: 0xfef08a, toneMapped: false, fog: false }));

  // Khối đế TTTM Vincom Center Landmark 81 gọn sát mép vỉa hè (cách lòng đường >2,5m)
  const podium = new THREE.Mesh(t.g(new THREE.BoxGeometry(11.8, 5.4, 12.6)), podiumMat);
  podium.position.set(0, 2.7, 0);
  site.add(podium);

  // Dải kính sảnh TTTM Vincom phát sáng rực vàng ấm vào ban đêm
  const podiumGlow = new THREE.Mesh(t.g(new THREE.BoxGeometry(11.96, 1.85, 12.76)), podiumGlowMat);
  podiumGlow.position.set(0, 2.5, 0);
  podiumGlow.visible = false;
  site.add(podiumGlow);

  // Ma trận 5×5 bó ống tre (25 ống vuông giật cấp cao dần vào tâm đúng hình khối Landmark 81 thật, vươn tới ~82m!)
  const GRID: ReadonlyArray<ReadonlyArray<number>> = [
    [18, 26, 32, 24, 17],
    [25, 40, 50, 38, 23],
    [31, 51, 68, 48, 30],
    [23, 37, 46, 35, 22],
    [16, 22, 29, 21, 15],
  ];
  const tubeW = 2.3;
  const step = 2.38;
  const tubeParts: THREE.BufferGeometry[] = [];
  const ledParts: THREE.BufferGeometry[] = [];

  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const h = GRID[r][c];
      const x = (c - 2) * step;
      const z = (r - 2) * step;

      const box = new THREE.BoxGeometry(tubeW, h, tubeW);
      box.translate(x, 5.2 + h / 2, z);
      tubeParts.push(box);

      // Mũ đèn LED sáng rực trên đỉnh từng đốt tre
      const cap = new THREE.BoxGeometry(tubeW + 0.1, 0.42, tubeW + 0.1);
      cap.translate(x, 5.2 + h + 0.2, z);
      ledParts.push(cap);

      // Dải đèn LED chạy dọc cạnh ống hướng về phía người chơi (+Z / -X)
      if (c <= 2 || r >= 2) {
        const fin = new THREE.BoxGeometry(0.14, h * 0.94, 0.14);
        fin.translate(x - tubeW / 2 - 0.05, 5.2 + h * 0.5, z + tubeW / 2 + 0.05);
        ledParts.push(fin);
      }
    }
  }

  // Kim thu sét / ăng-ten chóp đỉnh (Spire) cao tới ~84m + đèn báo không đỏ trên đỉnh
  const spire = new THREE.CylinderGeometry(0.12, 0.44, 10.5, 6);
  spire.translate(0, 73.2 + 5.25, 0);
  ledParts.push(spire);

  site.add(new THREE.Mesh(bakeGeos(t, tubeParts), glassMat));
  site.add(new THREE.Mesh(bakeGeos(t, ledParts), ledMat));

  const beacon = new THREE.Mesh(t.g(new THREE.SphereGeometry(0.55, 8, 6)), beaconMat);
  beacon.position.set(0, 84.1, 0);
  site.add(beacon);

  // Cổng đánh dấu đi ngang qua chân tháp (kết thúc khu vực Landmark 81)
  const arch = makeFinishArch(t, 'LANDMARK 81', '#0284c7', '#e0f2fe');
  root.add(arch.group);

  // Bật đèn đêm lung linh đặc trưng Landmark 81 (chuyển sắc nhẹ xanh ngọc ↔ trắng bạc ↔ vàng champagne + chớp đèn hàng không)
  const l81Palette = [new THREE.Color(0x7dd3fc), new THREE.Color(0xf0f9ff), new THREE.Color(0xfde68a), new THREE.Color(0x38bdf8)];
  const tmpCol = new THREE.Color();
  t.onNightUpdate((timeSec, night) => {
    podiumGlow.visible = night;
    arch.setNight(night);
    if (night) {
      glassMat.emissiveIntensity = 0.88;
      podiumMat.emissiveIntensity = 0.62;
      const phase = (timeSec * 0.28) % l81Palette.length;
      const i0 = Math.floor(phase);
      const i1 = (i0 + 1) % l81Palette.length;
      tmpCol.copy(l81Palette[i0]).lerp(l81Palette[i1], phase - i0);
      ledMat.color.copy(tmpCol);
      beaconMat.color.setHex(Math.sin(timeSec * 5.2) > 0 ? 0xff1e1e : 0x550808);
    } else {
      glassMat.emissiveIntensity = 0.08;
      podiumMat.emissiveIntensity = 0.05;
      ledMat.color.setHex(0xcbd5e1);
      beaconMat.color.setHex(0x991b1b);
    }
  });

  return root;
}

// ============================================================================
// 4. BITEXCO FINANCIAL TOWER — THÁP BÚP SEN & SÂN TRỰC THĂNG TẦNG 52
// ============================================================================
export function buildBitexcoEntry(t: LandmarkBuildTools): THREE.Group {
  return makeBoulevardSign(t, 'THÁP BITEXCO', 'HƯỚNG THẲNG TỚI BÚP SEN QUẬN 1 · HELIPAD TẦNG 52', '#0f172a', '#38bdf8', 0);
}

export function buildBitexcoTower(t: LandmarkBuildTools): THREE.Group {
  const root = new THREE.Group();

  // Đặt sát mép đường bên phải (x = 10.2m): nhìn từ xa gần như chính giữa tầm mắt, sân trực thăng vươn thẳng ra trên đầu làn đường!
  const site = new THREE.Group();
  site.position.set(10.2, 0, 0);
  root.add(site);

  // Texture kính vách dựng bạc–xanh kèm hệ khung chéo nhẹ
  const glassTex = t.canvasTex(
    256,
    512,
    (c) => {
      const grad = c.createLinearGradient(0, 0, 256, 512);
      grad.addColorStop(0, '#e0f2fe');
      grad.addColorStop(0.5, '#7dd3fc');
      grad.addColorStop(1, '#0369a1');
      c.fillStyle = grad;
      c.fillRect(0, 0, 256, 512);

      c.strokeStyle = 'rgba(15,23,42,0.32)';
      c.lineWidth = 2;
      for (let y = 0; y < 512; y += 16) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(256, y);
        c.stroke();
      }
      for (let x = 0; x < 256; x += 24) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x, 512);
        c.stroke();
      }
    },
    true,
  );

  // Texture phát sáng các tầng văn phòng Bitexco về đêm (ô sáng vàng ấm + xanh tài chính nổi bật trên bầu trời đêm)
  const lotusNightTex = t.canvasTex(
    256,
    512,
    (c) => {
      c.fillStyle = '#082038';
      c.fillRect(0, 0, 256, 512);
      const cols = ['#fef08a', '#bae6fd', '#ffffff', '#fde047', '#7dd3fc'];
      for (let y = 4; y < 512; y += 16) {
        const floorBright = (y % 48) !== 0;
        for (let x = 2; x < 252; x += 24) {
          const h = ((x * 17 + y * 29) >>> 0) % 9;
          if (floorBright && h < 6) {
            c.fillStyle = cols[h % cols.length];
            c.fillRect(x + 2, y + 2, 18, 10);
          } else {
            c.fillStyle = '#0c4a6e';
            c.fillRect(x + 2, y + 2, 18, 10);
          }
        }
      }
    },
    true,
  );

  // fog: false để thấy rõ bóng dáng Búp Sen & đĩa sân trực thăng ngay từ cuối chân trời (~450–770m)
  const lotusMat = t.m(
    new THREE.MeshPhongMaterial({
      map: glassTex,
      emissive: 0xffffff,
      emissiveMap: lotusNightTex,
      emissiveIntensity: 0.08,
      specular: 0xffffff,
      shininess: 105,
      fog: false,
    }),
  );
  lotusMat.userData.skipDaySweep = true;
  const steelMat = t.m(new THREE.MeshLambertMaterial({ color: 0xe2e8f0, emissive: 0xf59e0b, emissiveIntensity: 0.06, fog: false }));
  steelMat.userData.skipDaySweep = true;
  const glowMat = t.m(new THREE.MeshBasicMaterial({ color: 0xca8a04, toneMapped: false, fog: false }));
  const lotusAccentMat = t.m(new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false, fog: false }));
  const redLight = t.m(new THREE.MeshBasicMaterial({ color: 0x991b1b, toneMapped: false, fog: false }));

  // Khối đế cong 4 tầng gọn sát vỉa hè (không tràn vào lòng đường)
  const podium = new THREE.Mesh(t.g(new THREE.CylinderGeometry(5.6, 6.2, 5.2, 18)), steelMat);
  podium.scale.set(0.76, 1, 1.25);
  podium.position.set(0, 2.6, 0);
  site.add(podium);

  // Thân tháp Búp Sen gồm 14 đốt elip thuôn dần lên cao ~56m + đỉnh vát chéo đặc trưng
  const tiers = 14;
  const totalH = 54;
  const tierH = totalH / tiers;
  const bodyParts: THREE.BufferGeometry[] = [];
  const accentParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < tiers; i++) {
    const k0 = i / tiers;
    const k1 = (i + 1) / tiers;
    // Phình nhẹ ở 25% thân dưới rồi thon dần lên búp sen
    const r0 = 5.4 * (1 - 0.44 * Math.pow(k0, 1.25)) + Math.sin(k0 * Math.PI) * 0.48;
    const r1 = 5.4 * (1 - 0.44 * Math.pow(k1, 1.25)) + Math.sin(k1 * Math.PI) * 0.48;
    const seg = new THREE.CylinderGeometry(r1, r0, tierH + 0.06, 20);
    seg.scale(0.76, 1, 1.22);
    // Cắt vát nhẹ về một phía ở 3 đốt trên cùng tạo đỉnh búp sen vát nghiêng
    if (i >= tiers - 3) {
      seg.rotateZ(0.12 * (i - tiers + 4));
    }
    seg.translate(0, 4.8 + i * tierH + tierH / 2, 0);
    bodyParts.push(seg);

    // Các vòng gân LED ngang mỗi 3 tầng & đỉnh búp sen (chỉ bật sáng rực vào ban đêm!)
    if (i % 3 === 2 || i === tiers - 1) {
      const ring = new THREE.TorusGeometry(r1 + 0.08, i === tiers - 1 ? 0.24 : 0.12, 6, 22);
      ring.rotateX(Math.PI / 2);
      ring.scale(0.76, 1, 1.22);
      if (i >= tiers - 3) ring.rotateZ(0.12 * (i - tiers + 4));
      ring.translate(0, 4.8 + (i + 1) * tierH, 0);
      accentParts.push(ring);
    }
  }
  site.add(new THREE.Mesh(bakeGeos(t, bodyParts), lotusMat));
  const lotusNightAccents = new THREE.Mesh(bakeGeos(t, accentParts), lotusAccentMat);
  lotusNightAccents.visible = false;
  site.add(lotusNightAccents);

  // === SÂN ĐỖ TRỰC THĂNG TẦNG 52 (HELIPAD) NHÔ NGANG VỀ PHÍA LÒNG ĐƯỜNG (-X) ===
  const heliY = 40.5;
  const heliGroup = new THREE.Group();
  heliGroup.position.set(-6.2, heliY, 0);
  site.add(heliGroup);

  // Đĩa sân trực thăng + bụng vát khí động học bên dưới
  const padTex = t.canvasTex(256, 256, (c) => {
    c.fillStyle = '#334155';
    c.fillRect(0, 0, 256, 256);
    c.beginPath();
    c.arc(128, 128, 108, 0, Math.PI * 2);
    c.strokeStyle = '#facc15';
    c.lineWidth = 12;
    c.stroke();
    c.fillStyle = '#ffffff';
    c.font = 'bold 120px "Anton SC", Impact, sans-serif';
    c.textAlign = 'center';
    c.fillText('H', 128, 172);
  });
  const padTopMat = t.m(new THREE.MeshBasicMaterial({ map: padTex, color: 0xcbd5e1, toneMapped: false, fog: false }));
  const disc = new THREE.Mesh(t.g(new THREE.CylinderGeometry(4.6, 3.8, 0.8, 24)), [steelMat, padTopMat, steelMat]);
  disc.scale.set(1.25, 1, 0.95);
  heliGroup.add(disc);

  const belly = new THREE.Mesh(t.g(new THREE.CylinderGeometry(3.7, 1.3, 1.7, 20)), steelMat);
  belly.scale.set(1.2, 1, 0.9);
  belly.position.set(1.2, -1.2, 0);
  heliGroup.add(belly);

  // Hệ thanh giằng thép chéo đỡ dưới bụng sân trực thăng cắm vào thân tháp
  const strutGeo = t.g(new THREE.CylinderGeometry(0.15, 0.15, 7.0, 6));
  for (const sz of [-1.4, 0, 1.4]) {
    const strut = new THREE.Mesh(strutGeo, steelMat);
    strut.position.set(2.3, -2.6, sz * 0.7);
    strut.rotation.z = -0.78;
    heliGroup.add(strut);
  }

  // Viền đèn cảnh báo đỏ + vàng quanh rìa đĩa trực thăng + vòng hắt sáng dưới bụng đĩa (nhìn từ dưới đường lên cực kỳ nổi!)
  const rimRing = new THREE.Mesh(t.g(new THREE.TorusGeometry(4.55, 0.14, 6, 24)), glowMat);
  rimRing.rotation.x = Math.PI / 2;
  rimRing.scale.set(1.25, 0.95, 1);
  heliGroup.add(rimRing);

  const underGlow = new THREE.Mesh(t.g(new THREE.TorusGeometry(3.2, 0.16, 6, 20)), lotusAccentMat);
  underGlow.rotation.x = Math.PI / 2;
  underGlow.scale.set(1.2, 0.9, 1);
  underGlow.position.set(0.4, -0.52, 0);
  underGlow.visible = false;
  heliGroup.add(underGlow);

  const beaconGeo = t.g(new THREE.SphereGeometry(0.28, 6, 6));
  for (let a = 0; a < 6; a++) {
    const ang = (a / 6) * Math.PI * 2;
    const b = new THREE.Mesh(beaconGeo, redLight);
    b.position.set(Math.cos(ang) * 5.5, 0.28, Math.sin(ang) * 4.3);
    heliGroup.add(b);
  }

  // Cổng đánh dấu đi ngang qua chân Tháp Bitexco (kết thúc khu vực)
  const arch = makeFinishArch(t, 'THÁP BITEXCO', '#0369a1', '#fde047');
  root.add(arch.group);

  // Đèn đêm Tháp Bitexco: cửa sổ sáng rực + vòng gân Búp Sen chuyển sáng xanh–vàng + Helipad sáng vàng rực & đèn đỏ chớp
  const bitColA = new THREE.Color(0x38bdf8);
  const bitColB = new THREE.Color(0xfef08a);
  t.onNightUpdate((timeSec, night) => {
    lotusNightAccents.visible = night;
    underGlow.visible = night;
    arch.setNight(night);
    if (night) {
      lotusMat.emissiveIntensity = 0.9;
      steelMat.emissiveIntensity = 0.44;
      glowMat.color.setHex(0xfef08a);
      padTopMat.color.setHex(0xffffff);
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 1.1);
      lotusAccentMat.color.copy(bitColA).lerp(bitColB, pulse * 0.65);
      redLight.color.setHex(Math.sin(timeSec * 4.8) > 0 ? 0xff1e1e : 0x550808);
    } else {
      lotusMat.emissiveIntensity = 0.08;
      steelMat.emissiveIntensity = 0.05;
      glowMat.color.setHex(0xca8a04);
      padTopMat.color.setHex(0xcbd5e1);
      redLight.color.setHex(0x991b1b);
    }
  });

  return root;
}

// ============================================================================
// 5. PHỐ ĐI BỘ NGUYỄN HUỆ (Đài phun nước Hoa Sen + Chung cư 42 + UBND TP.HCM)
// ============================================================================
export function buildNguyenHueBoulevard(t: LandmarkBuildTools): THREE.Group {
  const root = new THREE.Group();

  root.add(makeBoulevardSign(t, 'PHỐ ĐI BỘ NGUYỄN HUỆ', 'QUẢNG TRƯỜNG NHẠC NƯỚC  ·  CHUNG CƯ 42  ·  UBND TP', '#1e3a8a', '#fde047', 38));

  const rightBaseX = ROAD.WIDTH / 2 + ROAD.CURB_WIDTH + ROAD.SIDEWALK_WIDTH;
  const leftBaseX = -rightBaseX;

  // --- A. Đài phun nước nhạc nước Hoa Sen trên quảng trường bên phải (z = 10) ---
  const fountain = new THREE.Group();
  fountain.position.set(rightBaseX + 6.2, ROAD.SIDEWALK_HEIGHT, 10);
  const graniteMat = t.m(new THREE.MeshLambertMaterial({ color: 0xcbd5e1 }));
  const waterMat = t.m(new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false }));
  const jetMat = t.m(new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.78, toneMapped: false }));
  const lotusGold = t.m(new THREE.MeshLambertMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.4 }));

  const basin = new THREE.Mesh(t.g(new THREE.CylinderGeometry(4.6, 5.0, 0.55, 20)), graniteMat);
  basin.position.y = 0.28;
  const pool = new THREE.Mesh(t.g(new THREE.CylinderGeometry(4.1, 4.1, 0.12, 20)), waterMat);
  pool.position.y = 0.54;
  const bud = new THREE.Mesh(t.g(new THREE.ConeGeometry(1.05, 2.5, 8)), lotusGold);
  bud.position.y = 1.65;
  fountain.add(basin, pool, bud);

  const jetGeo = t.g(new THREE.CylinderGeometry(0.06, 0.14, 2.8, 6));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const jet = new THREE.Mesh(jetGeo, jetMat);
    jet.position.set(Math.cos(a) * 2.8, 1.9, Math.sin(a) * 2.8);
    jet.rotation.z = Math.cos(a) * 0.12;
    jet.rotation.x = -Math.sin(a) * 0.12;
    fountain.add(jet);
  }
  root.add(fountain);

  // --- B. Chung cư Cà phê 42 Nguyễn Huệ (9 tầng ô ban công rực rỡ bên lề trái, z = -10) ---
  const apt = new THREE.Group();
  apt.position.set(leftBaseX - 8.5, 0, -10);
  apt.rotation.y = Math.PI / 2 - 0.3;

  const aptTex = t.canvasTex(512, 512, (c) => {
    c.fillStyle = '#44403c';
    c.fillRect(0, 0, 512, 512);
    const cols = ['#fef08a', '#fed7aa', '#bbf7d0', '#bae6fd', '#fecdd3', '#fde68a', '#e9d5ff'];
    const signs = ['SAIGON ƠI', '% COFFEE', 'CAFE 42', 'TEA HOUSE', 'BÁNH NGỌT', 'BOOK CAFE', 'ROASTERY'];
    const rows = 8;
    const units = 5;
    const cw = 512 / units;
    const ch = 512 / rows;
    for (let r = 0; r < rows; r++) {
      for (let u = 0; u < units; u++) {
        const x = u * cw;
        const y = r * ch;
        const idx = (r * 5 + u * 3) % cols.length;
        // Ô lòng ban công sáng đèn ấm
        c.fillStyle = cols[idx];
        c.fillRect(x + 7, y + 7, cw - 14, ch - 14);
        // Cửa kính bên trong
        c.fillStyle = '#78350f';
        c.fillRect(x + 18, y + 18, cw - 36, ch - 24);
        c.fillStyle = '#fef3c7';
        c.fillRect(x + 22, y + 22, cw - 44, ch - 30);
        // Lan can sắt + chậu cây xanh rủ ở mép ban công
        c.fillStyle = '#1c1917';
        c.fillRect(x + 6, y + ch - 16, cw - 12, 10);
        c.fillStyle = '#16a34a';
        c.fillRect(x + 10, y + ch - 21, 24, 7);
        if ((r + u) % 2 === 0) {
          c.fillStyle = '#991b1b';
          c.fillRect(x + 12, y + 8, cw - 24, 13);
          c.fillStyle = '#fde047';
          c.font = 'bold 10px sans-serif';
          c.textAlign = 'center';
          c.fillText(signs[(r + u) % signs.length], x + cw / 2, y + 18);
        }
      }
    }
  });
  const aptWallMat = t.m(new THREE.MeshLambertMaterial({ color: 0xd6d3d1 }));
  const aptFrontMat = t.m(new THREE.MeshBasicMaterial({ map: aptTex, toneMapped: false }));
  const aptBody = new THREE.Mesh(
    t.g(new THREE.BoxGeometry(15.5, 22.5, 8.5)),
    [aptWallMat, aptWallMat, aptWallMat, aptWallMat, aptFrontMat, aptWallMat],
  );
  aptBody.position.set(0, 11.25, 0);
  apt.add(aptBody);

  // Biển chữ THE CAFE APARTMENT 42 trên sân thượng
  const topSignTex = t.canvasTex(256, 64, (c) => {
    c.fillStyle = '#0f172a';
    c.fillRect(0, 0, 256, 64);
    c.strokeStyle = '#facc15';
    c.lineWidth = 4;
    c.strokeRect(4, 4, 248, 56);
    c.fillStyle = '#fde047';
    c.font = 'bold 26px "Anton SC", Impact, sans-serif';
    c.textAlign = 'center';
    c.fillText('42 NGUYỄN HUỆ · CAFE', 128, 42);
  });
  const topSign = new THREE.Mesh(
    t.g(new THREE.PlaneGeometry(11.5, 2.2)),
    t.m(new THREE.MeshBasicMaterial({ map: topSignTex, toneMapped: false })),
  );
  topSign.position.set(0, 23.7, 4.26);
  apt.add(topSign);
  root.add(apt);

  // --- C. Trụ sở UBND TP.HCM cổ kính rực sáng phía bên phải cuối quảng trường (z = -34) ---
  const hall = new THREE.Group();
  hall.position.set(rightBaseX + 11.8, 0, -34);
  hall.rotation.y = -Math.PI / 2 + 0.42;

  const hallTex = t.canvasTex(512, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#fef3c7');
    g.addColorStop(1, '#fde68a');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 256);
    c.fillStyle = '#fffbeb';
    c.fillRect(0, 0, 512, 18);
    c.fillRect(0, 124, 512, 12);
    for (let i = 0; i < 8; i++) {
      const x = 16 + i * 62;
      c.fillStyle = '#fffbeb';
      c.fillRect(x - 6, 18, 10, 238);
      c.fillStyle = '#b45309';
      c.beginPath();
      c.arc(x + 25, 58, 16, Math.PI, 0);
      c.fill();
      c.fillRect(x + 9, 58, 32, 52);
      c.beginPath();
      c.arc(x + 25, 168, 18, Math.PI, 0);
      c.fill();
      c.fillRect(x + 7, 168, 36, 76);
      // Ánh đèn vàng hắt sáng từ các ô cửa vòm
      c.fillStyle = '#fef08a';
      c.fillRect(x + 12, 62, 26, 44);
      c.fillRect(x + 11, 172, 28, 66);
    }
  });

  const creamGlow = t.m(new THREE.MeshLambertMaterial({ color: 0xfef3c7, emissive: 0x78350f, emissiveIntensity: 0.28 }));
  const hallFront = t.m(new THREE.MeshLambertMaterial({ map: hallTex, emissive: 0xffffff, emissiveMap: hallTex, emissiveIntensity: 0.34 }));
  const mansardMat = t.m(new THREE.MeshLambertMaterial({ color: 0x334155 }));

  const palace = new THREE.Mesh(
    t.g(new THREE.BoxGeometry(28, 9.8, 9.5)),
    [creamGlow, creamGlow, mansardMat, creamGlow, hallFront, creamGlow],
  );
  palace.position.set(0, 4.9, 0);
  hall.add(palace);

  // Tháp chuông đồng hồ trung tâm + mái chóp Mansard + Cờ đỏ sao vàng trên đỉnh
  const centerTower = new THREE.Mesh(t.g(new THREE.BoxGeometry(6.2, 16.5, 5.5)), creamGlow);
  centerTower.position.set(0, 8.25, 2.4);
  const spire = new THREE.Mesh(t.g(new THREE.ConeGeometry(4.2, 5.4, 4)), mansardMat);
  spire.rotation.y = Math.PI / 4;
  spire.position.set(0, 19.2, 2.4);
  hall.add(centerTower, spire);

  // Cờ Tổ quốc đỏ sao vàng tung bay trên đỉnh tháp UBND TP
  const pole = new THREE.Mesh(t.g(new THREE.CylinderGeometry(0.07, 0.09, 4.2, 6)), graniteMat);
  pole.position.set(0, 23.6, 2.4);
  const flagTex = t.canvasTex(128, 84, (c) => {
    c.fillStyle = '#dc2626';
    c.fillRect(0, 0, 128, 84);
    c.fillStyle = '#facc15';
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 22 : 9;
      if (i === 0) c.moveTo(64 + Math.cos(a) * r, 42 + Math.sin(a) * r);
      else c.lineTo(64 + Math.cos(a) * r, 42 + Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
  });
  const flag = new THREE.Mesh(
    t.g(new THREE.PlaneGeometry(2.4, 1.6)),
    t.m(new THREE.MeshBasicMaterial({ map: flagTex, side: THREE.DoubleSide, toneMapped: false })),
  );
  flag.position.set(1.2, 24.8, 2.4);
  hall.add(pole, flag);
  root.add(hall);

  return root;
}

/** Dựng cổng bảng tên đại lộ đầu mỗi địa danh Batch 2 */
function makeBoulevardSign(
  t: LandmarkBuildTools,
  title: string,
  sub: string,
  bgHex: string,
  accentHex: string,
  zOffset: number,
): THREE.Group {
  const g = new THREE.Group();
  g.position.z = zOffset;
  const span = ROAD.WIDTH + 3.0;
  const frameMat = t.m(new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
  const postGeo = t.g(new THREE.CylinderGeometry(0.16, 0.2, 7.3, 8));
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(postGeo, frameMat);
    p.position.set(side * (span / 2), 3.65, 0);
    g.add(p);
  }
  const tex = t.canvasTex(512, 128, (c) => {
    c.fillStyle = bgHex;
    c.fillRect(0, 0, 512, 128);
    c.strokeStyle = accentHex;
    c.lineWidth = 7;
    c.strokeRect(7, 7, 498, 114);
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.font = 'bold 42px "Anton SC", Impact, sans-serif';
    c.fillText(title, 256, 60, 476);
    c.fillStyle = accentHex;
    c.font = 'bold 21px "Playpen Sans", sans-serif';
    c.fillText(sub, 256, 100, 476);
  });
  const signMat = t.m(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  const board = new THREE.Mesh(
    t.g(new THREE.BoxGeometry(span - 0.4, 1.75, 0.18)),
    [frameMat, frameMat, frameMat, frameMat, signMat, signMat],
  );
  board.position.set(0, 6.7, 0);
  g.add(board);
  return g;
}

/** Cổng ánh sáng gọn ngang đường ngay chân tháp để đánh dấu vừa chạy qua kết thúc khu vực */
function makeFinishArch(
  t: LandmarkBuildTools,
  label: string,
  bgHex: string,
  glowHex: string,
): { group: THREE.Group; setNight: (night: boolean) => void } {
  const g = new THREE.Group();
  const span = ROAD.WIDTH + 2.4;
  const glowMat = t.m(new THREE.MeshBasicMaterial({ color: glowHex, toneMapped: false }));
  const postMat = t.m(new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
  const postGeo = t.g(new THREE.BoxGeometry(0.26, 7.6, 0.26));
  const strips: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(postGeo, postMat);
    p.position.set(side * (span / 2), 3.8, 0);
    g.add(p);
    const strip = new THREE.Mesh(t.g(new THREE.BoxGeometry(0.14, 6.8, 0.34)), glowMat);
    strip.position.set(side * (span / 2), 3.6, 0);
    strip.visible = false;
    g.add(strip);
    strips.push(strip);
  }
  const tex = t.canvasTex(512, 96, (c) => {
    c.fillStyle = bgHex;
    c.fillRect(0, 0, 512, 96);
    c.strokeStyle = glowHex;
    c.lineWidth = 6;
    c.strokeRect(5, 5, 502, 86);
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.font = 'bold 34px "Anton SC", Impact, sans-serif';
    c.fillText(`★ QUA ${label} ★`, 256, 62, 480);
  });
  const signMat = t.m(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  const bar = new THREE.Mesh(
    t.g(new THREE.BoxGeometry(span + 0.2, 1.2, 0.2)),
    [postMat, postMat, glowMat, glowMat, signMat, signMat],
  );
  bar.position.set(0, 7.3, 0);
  g.add(bar);
  return {
    group: g,
    setNight: (night) => {
      for (const s of strips) s.visible = night;
    },
  };
}
