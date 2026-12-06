import * as THREE from 'three';
import { ROAD, type SaigonZone } from '../config';
import {
  buildBitexcoEntry,
  buildBitexcoTower,
  buildBuuDienPostOffice,
  buildDucBaCathedral,
  buildLandmark81Entry,
  buildLandmark81Tower,
  buildNguyenHueBoulevard,
  type LandmarkBuildTools,
} from './SaigonBatch2Builders';

type LandmarkKind =
  | 'basonEntry'
  | 'basonPylon'
  | 'thuthiemEntry'
  | 'thuthiemExit'
  | 'benthanh'
  | 'ducba'
  | 'buudien'
  | 'landmark81Entry'
  | 'landmark81'
  | 'bitexcoEntry'
  | 'bitexco'
  | 'nguyenhue';

interface PlacedLandmark {
  root: THREE.Group;
  z: number;
  kind: LandmarkKind;
}

/**
 * Công trình 3D biểu tượng TP.HCM dựng bằng code Three.js + CanvasTexture (low-poly, nhẹ GPU):
 * - Cầu Ba Son: cổng biển đầu cầu + trụ tháp dây văng nghiêng biểu tượng với 16 cặp dây cáp.
 * - Hầm Thủ Thiêm: cửa vào & cửa ra hầm sông Sài Gòn có biển báo + mũi tên làn xanh.
 * - Chợ Bến Thành: mặt tiền Cửa Nam với tháp đồng hồ, mái ngói đỏ, chữ CHỢ BẾN THÀNH + cổng chào.
 * Tái sử dụng theo hồ chứa (pool), tự ẩn khi trôi ra sau camera.
 */
export class SaigonLandmarks {
  readonly group = new THREE.Group();
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  private readonly texs: THREE.Texture[] = [];

  private readonly active: PlacedLandmark[] = [];
  private readonly pools: Record<LandmarkKind, THREE.Group[]> = {
    basonEntry: [],
    basonPylon: [],
    thuthiemEntry: [],
    thuthiemExit: [],
    benthanh: [],
    ducba: [],
    buudien: [],
    landmark81Entry: [],
    landmark81: [],
    bitexcoEntry: [],
    bitexco: [],
    nguyenhue: [],
  };
  /** Giữ tham chiếu tháp Landmark 81 / Bitexco đặt ở cuối khu vực để căn khớp chính xác khi hết khu vực */
  private pendingEndTower: PlacedLandmark | null = null;

  constructor(scene: THREE.Scene) {
    this.group.name = 'SaigonLandmarks';
    scene.add(this.group);
  }

  private g<T extends THREE.BufferGeometry>(geo: T): T {
    this.geos.push(geo);
    return geo;
  }

  private m<T extends THREE.Material>(mat: T): T {
    this.mats.push(mat);
    return mat;
  }

  private canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = false): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) draw(ctx);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    if (repeat) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    }
    this.texs.push(tex);
    return tex;
  }

  private get tools(): LandmarkBuildTools {
    return {
      g: (geo) => this.g(geo),
      m: (mat) => this.m(mat),
      canvasTex: (w, h, draw, repeat) => this.canvasTex(w, h, draw, repeat),
    };
  }

  private acquire(kind: PlacedLandmark['kind']): THREE.Group {
    const pool = this.pools[kind];
    const reused = pool.pop();
    if (reused) {
      reused.visible = true;
      return reused;
    }
    const built = this.build(kind);
    this.group.add(built);
    return built;
  }

  private place(kind: LandmarkKind, z: number): PlacedLandmark {
    const root = this.acquire(kind);
    root.position.set(0, 0, z);
    const entry: PlacedLandmark = { root, z, kind };
    this.active.push(entry);
    return entry;
  }

  /**
   * Đặt công trình đầu địa danh:
   * - Riêng 2 tháp cao tầng (Landmark 81 & Bitexco): biển chào đặt ở đầu khu, còn bản thân tòa tháp đặt
   *   ở CUỐI khu vực (~430m phía trước), sát mép đường để nhìn trực diện từ phía xa và chạy ngang qua lúc kết thúc!
   */
  spawnZoneEntry(
    zone: SaigonZone,
    startZ: number,
    clearRoadside?: (zNear: number, zFar: number, side: -1 | 0 | 1) => void,
    estimatedZoneLen = 460,
  ): void {
    switch (zone) {
      case 'bason':
        this.place('basonEntry', startZ - 4);
        this.place('basonPylon', startZ - 85);
        return;
      case 'thuthiem':
        this.place('thuthiemEntry', startZ - 2);
        return;
      case 'benthanh':
        clearRoadside?.(startZ - 20, startZ - 95, 1);
        this.place('benthanh', startZ - 58);
        return;
      case 'ducba':
        clearRoadside?.(startZ - 20, startZ - 110, 1);
        this.place('ducba', startZ - 64);
        return;
      case 'buudien':
        clearRoadside?.(startZ - 20, startZ - 110, 1);
        this.place('buudien', startZ - 64);
        return;
      case 'landmark81': {
        this.place('landmark81Entry', startZ - 6);
        const towerZ = startZ - Math.max(240, estimatedZoneLen) + 22;
        clearRoadside?.(towerZ + 28, towerZ - 28, 1);
        this.pendingEndTower = this.place('landmark81', towerZ);
        return;
      }
      case 'bitexco': {
        this.place('bitexcoEntry', startZ - 6);
        const towerZ = startZ - Math.max(240, estimatedZoneLen) + 22;
        clearRoadside?.(towerZ + 28, towerZ - 28, 1);
        this.pendingEndTower = this.place('bitexco', towerZ);
        return;
      }
      case 'nguyenhue':
        clearRoadside?.(startZ - 15, startZ - 130, 0);
        this.place('nguyenhue', startZ - 62);
        return;
    }
  }

  /** Khi khu vực Landmark 81 / Bitexco thật sự kết thúc tại `endZ`: khớp tọa độ tháp đúng điểm cuối nếu xe chưa tới */
  snapEndTower(
    zone: 'landmark81' | 'bitexco',
    endZ: number,
    playerZ: number,
    clearRoadside?: (zNear: number, zFar: number, side: -1 | 0 | 1) => void,
  ): void {
    const t = this.pendingEndTower;
    if (!t || t.kind !== zone) return;
    this.pendingEndTower = null;
    const targetZ = endZ + 18;
    // Chỉ dịch khớp khi vị trí mới vẫn còn ở khá xa phía trước người chơi (không nhảy đột ngột trước mũi xe)
    if (playerZ - targetZ > 90 && playerZ - t.z > 90) {
      t.z = targetZ;
      t.root.position.z = targetZ;
      clearRoadside?.(targetZ + 28, targetZ - 28, 1);
    }
  }

  /** Đặt thêm trụ tháp dây văng lặp lại cho đoạn Cầu Ba Son dài */
  spawnBaSonRepeatPylon(z: number): void {
    this.place('basonPylon', z);
  }

  /** Cửa ra Hầm Thủ Thiêm khi kết thúc đoạn hầm */
  spawnTunnelExit(z: number): void {
    this.place('thuthiemExit', z);
  }

  update(playerZ: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const it = this.active[i];
      if (it.z > playerZ + 75) {
        it.root.visible = false;
        if (this.pendingEndTower === it) this.pendingEndTower = null;
        this.pools[it.kind].push(it.root);
        this.active.splice(i, 1);
      }
    }
  }

  reset(): void {
    for (const it of this.active) {
      it.root.visible = false;
      this.pools[it.kind].push(it.root);
    }
    this.active.length = 0;
    this.pendingEndTower = null;
  }

  dispose(): void {
    this.reset();
    for (const geo of this.geos) geo.dispose();
    for (const mat of this.mats) mat.dispose();
    for (const tex of this.texs) tex.dispose();
    this.group.removeFromParent();
  }

  // ==================== DỰNG HÌNH 3D TỪNG ĐỊA DANH ====================

  private build(kind: LandmarkKind): THREE.Group {
    switch (kind) {
      case 'basonEntry':
        return this.buildBaSonEntry();
      case 'basonPylon':
        return this.buildBaSonPylon();
      case 'thuthiemEntry':
        return this.buildThuThiemPortal(true);
      case 'thuthiemExit':
        return this.buildThuThiemPortal(false);
      case 'benthanh':
        return this.buildBenThanhMarket();
      case 'ducba':
        return buildDucBaCathedral(this.tools);
      case 'buudien':
        return buildBuuDienPostOffice(this.tools);
      case 'landmark81Entry':
        return buildLandmark81Entry(this.tools);
      case 'landmark81':
        return buildLandmark81Tower(this.tools);
      case 'bitexcoEntry':
        return buildBitexcoEntry(this.tools);
      case 'bitexco':
        return buildBitexcoTower(this.tools);
      case 'nguyenhue':
        return buildNguyenHueBoulevard(this.tools);
    }
  }

  /** Biển cổng đầu Cầu Ba Son */
  private buildBaSonEntry(): THREE.Group {
    const g = new THREE.Group();
    const span = ROAD.WIDTH + 2.6;
    const steel = this.m(new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
    const postGeo = this.g(new THREE.CylinderGeometry(0.18, 0.22, 7.6, 8));
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, steel);
      post.position.set(side * (span / 2), 3.8, 0);
      g.add(post);
    }
    const beam = new THREE.Mesh(this.g(new THREE.BoxGeometry(span + 0.6, 0.28, 0.28)), steel);
    beam.position.set(0, 7.45, 0);
    g.add(beam);

    const signTex = this.canvasTex(512, 128, (c) => {
      c.fillStyle = '#0369a1';
      c.fillRect(0, 0, 512, 128);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 8;
      c.strokeRect(8, 8, 496, 112);
      c.fillStyle = '#ffffff';
      c.textAlign = 'center';
      c.font = 'bold 44px "Anton SC", Impact, sans-serif';
      c.fillText('CẦU BA SON', 256, 62);
      c.fillStyle = '#fde047';
      c.font = 'bold 24px "Playpen Sans", sans-serif';
      c.fillText('SÔNG SÀI GÒN  ·  QUẬN 1  ⇄  THỦ THIÊM', 256, 102);
    });
    const board = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(span - 0.8, 1.85, 0.16)),
      [
        steel,
        steel,
        steel,
        steel,
        this.m(new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false })),
        this.m(new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false })),
      ],
    );
    board.position.set(0, 6.75, 0);
    g.add(board);
    return g;
  }

  /** Trụ tháp dây văng nghiêng biểu tượng Cầu Ba Son + 16 cặp dây cáp vươn dọc cầu */
  private buildBaSonPylon(): THREE.Group {
    const g = new THREE.Group();
    const white = this.m(new THREE.MeshLambertMaterial({ color: 0xf8fafc, emissive: 0x1e293b, emissiveIntensity: 0.2 }));
    const accent = this.m(new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false }));
    const gold = this.m(new THREE.MeshBasicMaterial({ color: 0xfacc15, toneMapped: false }));
    const cableMat = this.m(new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));

    // Cụm trụ tháp nghiêng về phía trước (-Z) đặc trưng cầu Ba Son
    const pylon = new THREE.Group();
    pylon.rotation.x = -0.24; // nghiêng ~14 độ
    const legH = 30;
    const legGeo = this.g(new THREE.BoxGeometry(0.95, legH, 1.35));
    const railX = ROAD.WIDTH / 2 + 1.35;

    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, white);
      // Hai chân hơi chụm vào nhau ở đỉnh giống chữ A mềm
      leg.position.set(side * (railX * 0.72), legH / 2 - 1, 0);
      leg.rotation.z = side * 0.1;
      pylon.add(leg);

      // Vạch LED xanh dương mảnh dọc thân tháp
      const strip = new THREE.Mesh(this.g(new THREE.BoxGeometry(0.14, legH * 0.72, 0.16)), accent);
      strip.position.set(side * (railX * 0.72), legH * 0.52, 0.68);
      strip.rotation.z = side * 0.1;
      pylon.add(strip);
    }

    // Dầm ngang liên kết 2 thân tháp (trên cao 11m & đỉnh 26m)
    const lowerCross = new THREE.Mesh(this.g(new THREE.BoxGeometry(railX * 1.65, 1.1, 1.25)), white);
    lowerCross.position.set(0, 11.5, 0);
    const upperCross = new THREE.Mesh(this.g(new THREE.BoxGeometry(railX * 1.1, 2.2, 1.45)), white);
    upperCross.position.set(0, 26.2, 0);
    const crownGlow = new THREE.Mesh(this.g(new THREE.BoxGeometry(railX * 1.15, 0.28, 1.55)), gold);
    crownGlow.position.set(0, 27.4, 0);
    pylon.add(lowerCross, upperCross, crownGlow);
    g.add(pylon);

    // 8 cặp dây văng phía trước + 8 cặp dây văng phía sau (tổng 32 sợi) nối đỉnh tháp xuống lan can cầu
    const cableUnitGeo = this.g(new THREE.CylinderGeometry(0.032, 0.032, 1, 4));
    const up = new THREE.Vector3(0, 1, 0);
    const dir = new THREE.Vector3();
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const anchorY = 14.5 + i * 1.65;
        // Bù độ nghiêng -0.24 rad của tháp để đầu cáp bám sát thân tháp
        const topZ = -Math.sin(0.24) * anchorY;
        const topX = side * (railX * 0.72 - Math.sin(0.1) * (anchorY - legH / 2));
        const topPt = new THREE.Vector3(topX, anchorY * Math.cos(0.24), topZ);

        for (const zDir of [-1, 1]) {
          const deckZ = zDir * (10 + i * 6.5);
          const botPt = new THREE.Vector3(side * railX, 1.2, deckZ);
          dir.subVectors(topPt, botPt);
          const len = dir.length();
          const cable = new THREE.Mesh(cableUnitGeo, cableMat);
          cable.position.copy(botPt).addScaledVector(dir, 0.5);
          cable.scale.set(1, len, 1);
          cable.quaternion.setFromUnitVectors(up, dir.normalize());
          g.add(cable);
        }
      }
    }

    return g;
  }

  /** Cửa vào / cửa ra Hầm Thủ Thiêm (Hầm Sông Sài Gòn) */
  private buildThuThiemPortal(isEntry: boolean): THREE.Group {
    const g = new THREE.Group();
    const innerW = ROAD.WIDTH + 2.4;
    const outerW = innerW + 5.6;
    const clearH = 7.4;
    const topH = 3.2;

    const concrete = this.m(new THREE.MeshLambertMaterial({ color: 0xcbd5e1 }));
    const trim = this.m(new THREE.MeshLambertMaterial({ color: 0x334155 }));
    const orange = this.m(new THREE.MeshBasicMaterial({ color: 0xf97316, toneMapped: false }));

    // Hai trụ cổng bê tông lớn 2 bên
    const pillarW = (outerW - innerW) / 2;
    const pillarGeo = this.g(new THREE.BoxGeometry(pillarW, clearH + topH, 3.2));
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, concrete);
      p.position.set(side * (innerW / 2 + pillarW / 2), (clearH + topH) / 2, 0);
      g.add(p);
      // Vạch phản quang cam dọc cửa hầm
      const stripe = new THREE.Mesh(this.g(new THREE.BoxGeometry(0.22, clearH * 0.85, 0.12)), orange);
      stripe.position.set(side * (innerW / 2 + 0.14), clearH * 0.45, 1.64);
      g.add(stripe);
    }

    // Dầm trán cổng bê tông phía trên lòng hầm
    const lintel = new THREE.Mesh(this.g(new THREE.BoxGeometry(outerW, topH, 3.2)), concrete);
    lintel.position.set(0, clearH + topH / 2, 0);
    g.add(lintel);

    const visor = new THREE.Mesh(this.g(new THREE.BoxGeometry(outerW + 0.5, 0.35, 3.6)), trim);
    visor.position.set(0, clearH + topH + 0.15, 0);
    g.add(visor);

    // Biển tên Hầm Sông Sài Gòn màu xanh lá chuẩn giao thông Việt Nam
    const signTex = this.canvasTex(512, 128, (c) => {
      c.fillStyle = isEntry ? '#15803d' : '#1d4ed8';
      c.fillRect(0, 0, 512, 128);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 7;
      c.strokeRect(7, 7, 498, 114);
      c.fillStyle = '#ffffff';
      c.textAlign = 'center';
      c.font = 'bold 34px "Anton SC", Impact, sans-serif';
      c.fillText(isEntry ? 'HẦM SÔNG SÀI GÒN (THỦ THIÊM)' : 'RA HẦM SÔNG SÀI GÒN', 256, 56, 480);
      c.fillStyle = '#fde047';
      c.font = 'bold 22px "Playpen Sans", sans-serif';
      c.fillText(isEntry ? 'BẬT ĐÈN CHIẾU GẦN  ·  TỐI ĐA 60 KM/H' : 'CHÚC THƯỢNG LỘ BÌNH AN · QUẬN 1', 256, 98, 480);
    });
    const sign = new THREE.Mesh(
      this.g(new THREE.PlaneGeometry(innerW + 0.8, 2.2)),
      this.m(new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false })),
    );
    sign.position.set(0, clearH + topH * 0.54, 1.64);
    g.add(sign);

    // 3 mũi tên xanh mở làn ở mép trên cửa vào hầm
    if (isEntry) {
      const arrowTex = this.canvasTex(64, 64, (c) => {
        c.fillStyle = '#0f172a';
        c.fillRect(0, 0, 64, 64);
        c.fillStyle = '#22c55e';
        c.beginPath();
        c.moveTo(32, 54);
        c.lineTo(12, 30);
        c.lineTo(24, 30);
        c.lineTo(24, 10);
        c.lineTo(40, 10);
        c.lineTo(40, 30);
        c.lineTo(52, 30);
        c.closePath();
        c.fill();
      });
      const arrowMat = this.m(new THREE.MeshBasicMaterial({ map: arrowTex, toneMapped: false }));
      const arrowGeo = this.g(new THREE.PlaneGeometry(0.75, 0.75));
      for (const lx of [-ROAD.LANE_WIDTH, 0, ROAD.LANE_WIDTH]) {
        const a = new THREE.Mesh(arrowGeo, arrowMat);
        a.position.set(lx, clearH - 0.55, 1.64);
        g.add(a);
      }
    }

    return g;
  }

  /** Mặt tiền Cửa Nam Chợ Bến Thành (tháp đồng hồ, mái ngói đỏ, chữ CHỢ BẾN THÀNH) + cổng chào phố chợ */
  private buildBenThanhMarket(): THREE.Group {
    const g = new THREE.Group();

    // 1. Cổng chào phố chợ phía trước
    const span = ROAD.WIDTH + 3.0;
    const redMat = this.m(new THREE.MeshLambertMaterial({ color: 0xb91c1c }));
    const goldMat = this.m(new THREE.MeshLambertMaterial({ color: 0xf59e0b, emissive: 0x78350f, emissiveIntensity: 0.25 }));
    const postGeo = this.g(new THREE.BoxGeometry(0.32, 7.2, 0.32));
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(postGeo, redMat);
      p.position.set(side * (span / 2), 3.6, 28);
      g.add(p);
    }
    const bannerTex = this.canvasTex(512, 128, (c) => {
      c.fillStyle = '#991b1b';
      c.fillRect(0, 0, 512, 128);
      c.strokeStyle = '#facc15';
      c.lineWidth = 8;
      c.strokeRect(8, 8, 496, 112);
      c.fillStyle = '#fde047';
      c.textAlign = 'center';
      c.font = 'bold 44px "Anton SC", Impact, sans-serif';
      c.fillText('CHỢ BẾN THÀNH', 256, 62);
      c.fillStyle = '#ffffff';
      c.font = 'bold 22px "Playpen Sans", sans-serif';
      c.fillText('QUẬN 1 · SĂN TIỀN PHỐ CHỢ SẦM UẤT', 256, 100);
    });
    const archBoard = new THREE.Mesh(
      this.g(new THREE.BoxGeometry(span + 0.4, 1.7, 0.2)),
      [
        goldMat,
        goldMat,
        goldMat,
        goldMat,
        this.m(new THREE.MeshBasicMaterial({ map: bannerTex, toneMapped: false })),
        this.m(new THREE.MeshBasicMaterial({ map: bannerTex, toneMapped: false })),
      ],
    );
    archBoard.position.set(0, 6.8, 28);
    g.add(archBoard);

    // 2. Công trình Chợ Bến Thành Cửa Nam đặt sát lề phải, xoay mặt hướng ra trục đường
    const market = new THREE.Group();
    const wallX = ROAD.WIDTH / 2 + ROAD.CURB_WIDTH + ROAD.SIDEWALK_WIDTH + 6.8;
    market.position.set(wallX, 0, 0);
    market.rotation.y = -Math.PI / 2;

    const cream = this.m(new THREE.MeshLambertMaterial({ color: 0xfef3c7, emissive: 0x3b2c10, emissiveIntensity: 0.16 }));
    const plaster = this.m(new THREE.MeshLambertMaterial({ color: 0xfde68a, emissive: 0x3b2c10, emissiveIntensity: 0.12 }));
    const roofTile = this.m(new THREE.MeshLambertMaterial({ color: 0xb91c1c, emissive: 0x2b0808, emissiveIntensity: 0.14 }));
    const darkArch = this.m(new THREE.MeshLambertMaterial({ color: 0x292524 }));

    // Nhà lồng chính dài 32m
    const hall = new THREE.Mesh(this.g(new THREE.BoxGeometry(32, 7.6, 11)), cream);
    hall.position.set(0, 3.8, -2);
    market.add(hall);

    // Mái ngói đỏ lớn phủ trên nhà lồng
    const hallRoof = new THREE.Mesh(this.g(new THREE.ConeGeometry(18, 4.2, 4)), roofTile);
    hallRoof.rotation.y = Math.PI / 4;
    hallRoof.scale.set(1.3, 1, 0.5);
    hallRoof.position.set(0, 9.6, -2);
    market.add(hallRoof);

    // Mặt tiền Cửa Nam nhô ra trước
    const facade = new THREE.Mesh(this.g(new THREE.BoxGeometry(11.5, 9.8, 3.6)), plaster);
    facade.position.set(0, 4.9, 4.4);
    market.add(facade);

    // 3 cửa vòm lối vào chợ
    for (const ax of [-3.2, 0, 3.2]) {
      const h = ax === 0 ? 4.4 : 3.5;
      const w = ax === 0 ? 2.6 : 1.9;
      const door = new THREE.Mesh(this.g(new THREE.BoxGeometry(w, h, 0.4)), darkArch);
      door.position.set(ax, h / 2, 6.1);
      market.add(door);
    }

    // Mái hiên sạp chợ nhiều màu 2 cánh trái/phải
    const awningCols = [0xdc2626, 0x2563eb, 0x16a34a, 0xd97706];
    for (let i = 0; i < 4; i++) {
      const awMat = this.m(new THREE.MeshLambertMaterial({ color: awningCols[i] }));
      const awL = new THREE.Mesh(this.g(new THREE.BoxGeometry(2.4, 0.2, 2.2)), awMat);
      awL.position.set(-7.5 - i * 2.5, 3.3, 4.5);
      awL.rotation.x = 0.25;
      const awR = new THREE.Mesh(this.g(new THREE.BoxGeometry(2.4, 0.2, 2.2)), awMat);
      awR.position.set(7.5 + i * 2.5, 3.3, 4.5);
      awR.rotation.x = 0.25;
      market.add(awL, awR);
    }

    // Tháp đồng hồ biểu tượng vươn cao chính giữa
    const tower = new THREE.Mesh(this.g(new THREE.BoxGeometry(4.4, 7.6, 4.2)), cream);
    tower.position.set(0, 12.8, 4.4);
    market.add(tower);

    // Mái ngói chóp tháp đồng hồ
    const spireRoof = new THREE.Mesh(this.g(new THREE.ConeGeometry(3.7, 3.6, 4)), roofTile);
    spireRoof.rotation.y = Math.PI / 4;
    spireRoof.position.set(0, 18.4, 4.4);
    market.add(spireRoof);

    // Bảng chữ CHỢ BẾN THÀNH đỏ trên nền kem
    const nameTex = this.canvasTex(512, 112, (c) => {
      c.fillStyle = '#fef3c7';
      c.fillRect(0, 0, 512, 112);
      c.strokeStyle = '#b91c1c';
      c.lineWidth = 6;
      c.strokeRect(6, 6, 500, 100);
      c.fillStyle = '#b91c1c';
      c.textAlign = 'center';
      c.font = 'bold 54px "Anton SC", Impact, sans-serif';
      c.fillText('CHỢ BẾN THÀNH', 256, 76);
    });
    const nameSign = new THREE.Mesh(
      this.g(new THREE.PlaneGeometry(8.8, 1.9)),
      this.m(new THREE.MeshBasicMaterial({ map: nameTex, toneMapped: false })),
    );
    nameSign.position.set(0, 8.2, 6.26);
    market.add(nameSign);

    // Mặt đồng hồ tròn cổ điển + năm 1914 trên tháp
    const clockTex = this.canvasTex(256, 256, (c) => {
      c.fillStyle = '#fef3c7';
      c.fillRect(0, 0, 256, 256);
      c.beginPath();
      c.arc(128, 128, 106, 0, Math.PI * 2);
      c.fillStyle = '#ffffff';
      c.fill();
      c.lineWidth = 12;
      c.strokeStyle = '#991b1b';
      c.stroke();
      // 12 vạch giờ
      c.strokeStyle = '#1e293b';
      for (let h = 0; h < 12; h++) {
        const a = (h / 12) * Math.PI * 2;
        c.lineWidth = h % 3 === 0 ? 7 : 4;
        c.beginPath();
        c.moveTo(128 + Math.cos(a) * 76, 128 + Math.sin(a) * 76);
        c.lineTo(128 + Math.cos(a) * 94, 128 + Math.sin(a) * 94);
        c.stroke();
      }
      // Kim đồng hồ chỉ 4 giờ 10 (hoặc 10 giờ 10 cân đối)
      c.strokeStyle = '#0f172a';
      c.lineWidth = 9;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(128, 128);
      c.lineTo(84, 96);
      c.stroke();
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(128, 128);
      c.lineTo(176, 94);
      c.stroke();
      c.beginPath();
      c.arc(128, 128, 10, 0, Math.PI * 2);
      c.fillStyle = '#b91c1c';
      c.fill();
    });
    const clockMat = this.m(new THREE.MeshBasicMaterial({ map: clockTex, toneMapped: false }));
    const clockFace = new THREE.Mesh(this.g(new THREE.PlaneGeometry(3.2, 3.2)), clockMat);
    clockFace.position.set(0, 13.6, 6.55);
    market.add(clockFace);
    // Mặt đồng hồ nhìn từ hướng xe đang lao tới (+Z trong không gian chợ = nhìn lệch)
    const clockSide = new THREE.Mesh(this.g(new THREE.PlaneGeometry(3.0, 3.0)), clockMat);
    clockSide.rotation.y = -Math.PI / 2;
    clockSide.position.set(-2.24, 13.6, 4.4);
    market.add(clockSide);

    g.add(market);
    return g;
  }
}
