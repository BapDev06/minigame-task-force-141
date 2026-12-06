import * as THREE from 'three';
import { COLORS, RENDER, ROAD, type Biome, type SaigonZone } from '../config';
import { SignLibrary } from './SignLibrary';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type RoadBiome = Biome | 'dyke' | 'park' | SaigonZone;

/** Chữ graffiti phun sơn ngẫu nhiên trên tường nhà */
const GRAFFITI_WORDS: ReadonlyArray<[string, string]> = [
  ['THANH NGÂN', '#f472b6'],
  ['MPClub', '#f5d90a'],
  ['OU tôi yêu', '#f5d90a'],
  ['Hãy cho tôi bug', '#ff4d9d'],
  ['SÀI GÒN', '#29e3f0'],
  ['MEOW', '#a3e635'],
  ['XE ÔM', '#fb923c'],
  ['SƠN TÙNG MT-P', '#60a5fa'],
  ['PHỞ TÁI NẠM', '#facc15'],
  ['HÚT BỂ PHỐT', '#34d399'],
  ['ĐÁI BẬY CẮT C...', '#f87171'],
];

const SLOTS_PER_SIDE = 2;
const SLOT_LEN = ROAD.TILE_LENGTH / SLOTS_PER_SIDE;

interface TileInfo {
  z: number;
}

/**
 * Con đường 3 làn tái sử dụng tile, toàn bộ trang trí dùng InstancedMesh (~25 draw call):
 * - city: nhà phố ống cao có cửa sổ sáng đèn, biển hiệu neon, cột đèn xanh lạnh
 * - residential: nhà thấp, mái hiên quán cóc, dây điện chằng chịt, đèn vàng ấm
 * - dyke (Phase 3): ruộng cỏ, lan can đê, bụi cỏ + đá 2 bên, trăng
 * - park (cảnh kết thường): vỉa hè + bãi cỏ, bụi cây, không nhà (nhường chỗ Công viên Phù Đổng)
 * Graffiti chữ ngẫu nhiên trên tường; vùng ngã tư được để trống nhà cửa.
 */
export class Road {
  readonly group = new THREE.Group();

  private readonly tiles: TileInfo[] = [];
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  private readonly texs: THREE.Texture[] = [];
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private frontTileZ = 0;

  // Mặt đường
  private readonly asphalt: THREE.InstancedMesh;
  private readonly asphaltMat: THREE.MeshPhongMaterial;
  private readonly edgeLine: THREE.InstancedMesh;
  private readonly dash: THREE.InstancedMesh;
  private readonly sidewalk: THREE.InstancedMesh;
  private readonly curb: THREE.InstancedMesh;
  private readonly dashPerTile: number;

  // Trang trí
  private readonly bldgCity: THREE.InstancedMesh;
  private readonly bldgRes: THREE.InstancedMesh;
  private readonly neon: THREE.InstancedMesh;
  private readonly awning: THREE.InstancedMesh;
  private readonly graffiti: THREE.InstancedMesh[] = [];
  /** Biển hiệu nhà quét từ src/assets/signs/building */
  private readonly shopSigns: THREE.InstancedMesh[] = [];
  // Đồ vật vỉa hè
  private readonly stool: THREE.InstancedMesh;
  private readonly table: THREE.InstancedMesh;
  private readonly bin: THREE.InstancedMesh;
  private readonly trunk: THREE.InstancedMesh;
  private readonly crown: THREE.InstancedMesh;
  private readonly parkedBody: THREE.InstancedMesh;
  private readonly parkedWheel: THREE.InstancedMesh;
  private readonly pole: THREE.InstancedMesh;
  private readonly arm: THREE.InstancedMesh;
  private readonly bulbCool: THREE.InstancedMesh;
  private readonly bulbWarm: THREE.InstancedMesh;
  private readonly poolCool: THREE.InstancedMesh;
  private readonly poolWarm: THREE.InstancedMesh;
  private readonly wire: THREE.InstancedMesh;
  private readonly grass: THREE.InstancedMesh;
  private readonly rail: THREE.InstancedMesh;
  private readonly bush: THREE.InstancedMesh;
  private readonly rock: THREE.InstancedMesh;
  // Địa danh TP.HCM: Cầu Ba Son (sông Sài Gòn + lan can cầu + dải LED cầu vồng) & Hầm Thủ Thiêm (tường + trần + đèn + quạt)
  private readonly river: THREE.InstancedMesh;
  private readonly riverMat: THREE.MeshPhongMaterial;
  private readonly bridgeRail: THREE.InstancedMesh;
  private readonly bridgeRailMat: THREE.MeshLambertMaterial;
  private readonly bridgeRailLed: THREE.InstancedMesh;
  private readonly bridgeRailLedMat: THREE.MeshBasicMaterial;
  private readonly tunnelWall: THREE.InstancedMesh;
  private readonly tunnelWallMat: THREE.MeshLambertMaterial;
  private readonly tunnelCeiling: THREE.InstancedMesh;
  private readonly tunnelCeilingMat: THREE.MeshLambertMaterial;
  private readonly tunnelLight: THREE.InstancedMesh;
  private readonly tunnelLightMat: THREE.MeshBasicMaterial;
  private readonly tunnelGuideLed: THREE.InstancedMesh;
  private readonly tunnelGuideLedMat: THREE.MeshBasicMaterial;
  private readonly tunnelFan: THREE.InstancedMesh;
  private readonly promenade: THREE.InstancedMesh;
  private readonly moon: THREE.Mesh;
  private nightMode = false;

  /** Mốc đổi biome theo Z (Z giảm dần về phía trước) */
  private biomeMarkers: Array<{ z: number; biome: RoadBiome }> = [];
  /** Vùng ngã tư cần để trống nhà / cột đèn */
  /** [zGần, zXa, bên]: bên 0 = cả 2 lề, -1 = lề trái, 1 = lề phải */
  private clearZones: Array<[number, number, number]> = [];

  constructor() {
    this.group.name = 'Road';
    const T = ROAD.TILE_COUNT;
    const L = ROAD.TILE_LENGTH;

    // ===== Mặt đường =====
    const asphaltGeo = this.g(new THREE.PlaneGeometry(ROAD.WIDTH, L));
    asphaltGeo.rotateX(-Math.PI / 2);
    // Mặt đường Phong để khi mưa có thể bóng loáng phản chiếu đèn
    this.asphaltMat = this.m(new THREE.MeshPhongMaterial({ map: this.makeAsphaltTexture(), specular: 0x111111, shininess: 12 }));
    this.asphalt = this.im(asphaltGeo, this.asphaltMat, T);

    const edgeGeo = this.g(new THREE.PlaneGeometry(0.12, L));
    edgeGeo.rotateX(-Math.PI / 2);
    this.edgeLine = this.im(edgeGeo, this.m(new THREE.MeshLambertMaterial({ color: COLORS.EDGE_LINE })), T * 2);

    const dashGeo = this.g(new THREE.PlaneGeometry(ROAD.DASH_WIDTH, ROAD.DASH_LENGTH));
    dashGeo.rotateX(-Math.PI / 2);
    this.dashPerTile = Math.floor(L / (ROAD.DASH_LENGTH + ROAD.DASH_GAP));
    this.dash = this.im(dashGeo, this.m(new THREE.MeshLambertMaterial({ color: COLORS.LANE_MARKING })), T * 2 * this.dashPerTile);

    const swGeo = this.g(new THREE.BoxGeometry(ROAD.SIDEWALK_WIDTH, ROAD.SIDEWALK_HEIGHT, L));
    this.sidewalk = this.im(swGeo, this.m(new THREE.MeshLambertMaterial({ map: this.makeTileTexture() })), T * 2);
    this.asphalt.receiveShadow = true;
    this.sidewalk.receiveShadow = true;

    const curbGeo = this.g(new THREE.BoxGeometry(ROAD.CURB_WIDTH, ROAD.SIDEWALK_HEIGHT + 0.03, L));
    this.curb = this.im(curbGeo, this.m(new THREE.MeshLambertMaterial({ map: this.makeCurbTexture() })), T * 2);

    // ===== Nhà cửa =====
    const unitBox = this.g(new THREE.BoxGeometry(1, 1, 1));
    unitBox.translate(0, 0.5, 0);
    const roofMat = this.m(new THREE.MeshLambertMaterial({ color: 0x3b4466 }));
    const cityFacade = this.m(new THREE.MeshLambertMaterial({ map: this.makeCityFacade(), emissive: 0xffffff, emissiveMap: this.texs[this.texs.length - 1], emissiveIntensity: 0.22 }));
    const resFacade = this.m(new THREE.MeshLambertMaterial({ map: this.makeHouseFacade(), emissive: 0xffffff, emissiveMap: this.texs[this.texs.length - 1], emissiveIntensity: 0.16 }));
    this.bldgCity = this.im(unitBox, [cityFacade, cityFacade, roofMat, roofMat, cityFacade, cityFacade], T * 2 * SLOTS_PER_SIDE, true);
    this.bldgRes = this.im(unitBox, [resFacade, resFacade, roofMat, roofMat, resFacade, resFacade], T * 2 * SLOTS_PER_SIDE, true);

    const neonGeo = this.g(new THREE.BoxGeometry(0.16, 1.3, 3.0));
    this.neon = this.im(neonGeo, this.m(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })), T * 2 * SLOTS_PER_SIDE, true);
    const awningGeo = this.g(new THREE.BoxGeometry(2.0, 0.1, 3.4));
    this.awning = this.im(awningGeo, this.m(new THREE.MeshLambertMaterial({ color: 0xffffff })), T * 2 * SLOTS_PER_SIDE, true);

    // Graffiti: mỗi chữ 1 InstancedMesh, mỗi ô nhà chỉ hiện tối đa 1 chữ
    const grafGeo = this.g(new THREE.PlaneGeometry(3.2, 1.6));
    for (const [word, col] of GRAFFITI_WORDS) {
      const mat = this.m(
        new THREE.MeshBasicMaterial({ map: this.makeGraffiti(word, col), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      );
      this.graffiti.push(this.im(grafGeo, mat, T * 2 * SLOTS_PER_SIDE));
    }

    // Poster / tranh tường quét từ src/assets/signs/wall: trộn chung với graffiti
    const posterGeo = this.g(new THREE.PlaneGeometry(2.6, 1.3));
    for (const tex of SignLibrary.wallTextures()) {
      this.texs.push(tex);
      const mat = this.m(new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -2 }));
      this.graffiti.push(this.im(posterGeo, mat, T * 2 * SLOTS_PER_SIDE));
    }
    // Biển hiệu nhà (tự phát sáng nhẹ để đọc được ban đêm)
    const shopGeo = this.g(new THREE.PlaneGeometry(4.2, 1.4));
    for (const tex of SignLibrary.buildingTextures()) {
      this.texs.push(tex);
      const mat = this.m(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 }));
      this.shopSigns.push(this.im(shopGeo, mat, T * 2 * SLOTS_PER_SIDE));
    }

    // ===== Đồ vật vỉa hè: ghế nhựa + bàn quán cóc, thùng rác, cây, xe máy đỗ =====
    const stoolGeo = this.g(new THREE.CylinderGeometry(0.17, 0.2, 0.42, 8));
    stoolGeo.translate(0, 0.21, 0);
    this.stool = this.im(stoolGeo, this.m(new THREE.MeshLambertMaterial({ color: 0xffffff })), T * 2 * 4, true);
    const tableGeo = this.g(new THREE.BoxGeometry(0.7, 0.5, 0.7));
    tableGeo.translate(0, 0.25, 0);
    this.table = this.im(tableGeo, this.m(new THREE.MeshLambertMaterial({ color: 0xe5e7eb })), T * 2, false);
    const binGeo = this.g(new THREE.CylinderGeometry(0.3, 0.26, 0.9, 10));
    binGeo.translate(0, 0.45, 0);
    this.bin = this.im(binGeo, this.m(new THREE.MeshLambertMaterial({ color: 0x15803d })), T * 2, false);
    // Thân cây + 2 cành chạc
    const stem = new THREE.CylinderGeometry(0.12, 0.17, 3.2, 6);
    stem.translate(0, 1.6, 0);
    const br1 = new THREE.CylinderGeometry(0.05, 0.08, 1.3, 5);
    br1.rotateZ(0.7);
    br1.translate(0.35, 3.0, 0);
    const br2 = new THREE.CylinderGeometry(0.05, 0.08, 1.2, 5);
    br2.rotateZ(-0.6);
    br2.translate(-0.3, 2.8, 0.1);
    const trunkGeo = this.g(mergeGeometries([stem, br1, br2]) ?? stem);
    br1.dispose();
    br2.dispose();
    this.trunk = this.im(trunkGeo, this.m(new THREE.MeshLambertMaterial({ color: 0x6b4f2a })), T * 2, false);
    // Tán cây gồm nhiều chùm lá lệch nhau + cành (gộp 1 geometry, vẫn 1 draw call)
    const blobs: THREE.BufferGeometry[] = [];
    for (const [bx, by, bz, br] of [
      [0, 3.9, 0, 1.25],
      [0.8, 3.4, 0.2, 0.9],
      [-0.75, 3.5, -0.3, 0.95],
      [0.2, 4.6, -0.2, 0.85],
      [-0.2, 3.3, 0.7, 0.8],
    ] as const) {
      const b = new THREE.IcosahedronGeometry(br, 1);
      b.translate(bx, by, bz);
      blobs.push(b);
    }
    const crownGeo = this.g(mergeGeometries(blobs) ?? new THREE.IcosahedronGeometry(1.4, 1));
    for (const b of blobs) b.dispose();
    this.crown = this.im(crownGeo, this.m(new THREE.MeshLambertMaterial({ color: 0x2f7d4a, flatShading: true })), T * 2, true);
    const pbGeo = this.g(new THREE.BoxGeometry(0.4, 0.55, 1.6));
    pbGeo.translate(0, 0.6, 0);
    this.parkedBody = this.im(pbGeo, this.m(new THREE.MeshLambertMaterial({ color: 0xffffff })), T * 2 * 3, true);
    const pwGeo = this.g(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 10));
    pwGeo.rotateZ(Math.PI / 2);
    pwGeo.translate(0, 0.28, 0);
    this.parkedWheel = this.im(pwGeo, this.m(new THREE.MeshLambertMaterial({ color: 0x111318 })), T * 2 * 3 * 2, false);

    // ===== Cột đèn đường + quầng sáng hắt xuống mặt đường =====
    const poleGeo = this.g(new THREE.CylinderGeometry(0.08, 0.11, 6.2, 6));
    poleGeo.translate(0, 3.1, 0);
    const poleMat = this.m(new THREE.MeshLambertMaterial({ color: 0x6b7280 }));
    this.pole = this.im(poleGeo, poleMat, T * 2);
    const armGeo = this.g(new THREE.BoxGeometry(1.7, 0.1, 0.1));
    this.arm = this.im(armGeo, poleMat, T * 2);
    const bulbGeo = this.g(new THREE.BoxGeometry(0.6, 0.14, 0.3));
    this.bulbCool = this.im(bulbGeo, this.m(new THREE.MeshBasicMaterial({ color: 0xd9fbff, toneMapped: false })), T * 2);
    this.bulbWarm = this.im(bulbGeo, this.m(new THREE.MeshBasicMaterial({ color: 0xffe3a0, toneMapped: false })), T * 2);
    const poolTex = this.makeRadialTexture();
    const poolGeo = this.g(new THREE.PlaneGeometry(9, 13));
    poolGeo.rotateX(-Math.PI / 2);
    const additive = (color: number, opacity: number): THREE.MeshBasicMaterial =>
      this.m(new THREE.MeshBasicMaterial({ color, map: poolTex, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.poolCool = this.im(poolGeo, additive(0xa7f3ff, 0.5), T * 2);
    this.poolWarm = this.im(poolGeo, additive(0xffc46b, 0.55), T * 2);
    // Quầng sáng hắt xuống mặt đường: tắt (nhìn như vệt đèn trên đường + tốn lượt vẽ trong suốt)
    for (const p of [this.poolCool, this.poolWarm]) {
      p.renderOrder = 1;
      p.visible = RENDER.ROAD_LIGHT_POOLS;
    }

    // Dây điện giăng ngang (khu dân cư)
    const wireGeo = this.g(new THREE.CylinderGeometry(0.025, 0.025, ROAD.WIDTH + 6, 4));
    wireGeo.rotateZ(Math.PI / 2);
    this.wire = this.im(wireGeo, this.m(new THREE.MeshBasicMaterial({ color: 0x1e293b })), T * 3);

    // Đường đê: ruộng + lan can
    const grassGeo = this.g(new THREE.PlaneGeometry(26, L));
    grassGeo.rotateX(-Math.PI / 2);
    this.grass = this.im(grassGeo, this.m(new THREE.MeshLambertMaterial({ color: 0x3d7a4f })), T * 2);
    const railGeo = this.g(new THREE.BoxGeometry(0.12, 0.12, L));
    this.rail = this.im(railGeo, this.m(new THREE.MeshLambertMaterial({ color: 0xe5e7eb })), T * 2);
    // Bụi cỏ + đá ven đường đê / công viên (mỗi tile, mỗi bên ROAD.DYKE_PROPS_PER_SIDE cái)
    const P = T * 2 * ROAD.DYKE_PROPS_PER_SIDE;
    const bushGeo = this.g(new THREE.IcosahedronGeometry(0.7, 0));
    bushGeo.translate(0, 0.45, 0);
    this.bush = this.im(bushGeo, this.m(new THREE.MeshLambertMaterial({ color: 0x3f8f45, emissive: 0x0b240e, flatShading: true })), P);
    const rockGeo = this.g(new THREE.DodecahedronGeometry(0.45, 0));
    rockGeo.translate(0, 0.2, 0);
    this.rock = this.im(rockGeo, this.m(new THREE.MeshLambertMaterial({ color: 0x8b8f97, emissive: 0x1a1c20, flatShading: true })), P);

    // ===== Cầu Ba Son: mặt nước sông Sài Gòn + lan can cầu thép trắng–xanh + dải LED cầu vồng ban đêm =====
    const riverGeo = this.g(new THREE.PlaneGeometry(42, L));
    riverGeo.rotateX(-Math.PI / 2);
    this.riverMat = this.m(new THREE.MeshPhongMaterial({ color: 0x0e4f6e, emissive: 0x062033, emissiveIntensity: 0.25, specular: 0x7dd3fc, shininess: 85 }));
    this.riverMat.userData.skipDaySweep = true;
    this.river = this.im(riverGeo, this.riverMat, T * 2);
    const bWall = new THREE.BoxGeometry(0.32, 0.95, L);
    bWall.translate(0, 0.48, 0);
    const bTop = new THREE.BoxGeometry(0.14, 0.14, L);
    bTop.translate(0, 1.38, 0);
    const bRailGeo = this.g(mergeGeometries([bWall, bTop]) ?? bWall);
    bWall.dispose();
    bTop.dispose();
    this.bridgeRailMat = this.m(new THREE.MeshLambertMaterial({ color: 0xe2e8f0, emissive: 0x1e3a5f, emissiveIntensity: 0.05 }));
    this.bridgeRailMat.userData.skipDaySweep = true;
    this.bridgeRail = this.im(bRailGeo, this.bridgeRailMat, T * 2);
    const bLedGeo = this.g(new THREE.BoxGeometry(0.16, 0.12, L));
    this.bridgeRailLedMat = this.m(new THREE.MeshBasicMaterial({ color: 0x38bdf8, toneMapped: false }));
    this.bridgeRailLed = this.im(bLedGeo, this.bridgeRailLedMat, T * 2);
    this.bridgeRailLed.visible = false;

    // ===== Hầm Thủ Thiêm: tường ốp gạch trắng sọc cam, trần kín 7,4m, dải đèn trần + đèn dẫn hướng, quạt thông gió =====
    const tWallGeo = this.g(new THREE.BoxGeometry(0.55, 7.4, L));
    tWallGeo.translate(0, 3.7, 0);
    const tWallTex = this.canvasTex(128, 256, (c) => {
      c.fillStyle = '#e2e8f0';
      c.fillRect(0, 0, 128, 256);
      // Chân tường bê tông xám
      c.fillStyle = '#64748b';
      c.fillRect(0, 198, 128, 58);
      // Sọc phản quang cam dọc hầm
      c.fillStyle = '#f97316';
      c.fillRect(0, 184, 128, 14);
      // Đường ron gạch ngang
      c.fillStyle = '#cbd5e1';
      for (let y = 16; y < 180; y += 22) c.fillRect(0, y, 128, 2);
    });
    this.tunnelWallMat = this.m(new THREE.MeshLambertMaterial({ map: tWallTex, emissive: 0xfff0d4, emissiveMap: tWallTex, emissiveIntensity: 0.24 }));
    this.tunnelWallMat.userData.skipDaySweep = true;
    this.tunnelWall = this.im(tWallGeo, this.tunnelWallMat, T * 2);
    const tCeilGeo = this.g(new THREE.BoxGeometry(ROAD.WIDTH + 3.4, 0.45, L));
    this.tunnelCeilingMat = this.m(new THREE.MeshLambertMaterial({ color: 0x1e293b, emissive: 0x1e293b, emissiveIntensity: 0.12 }));
    this.tunnelCeilingMat.userData.skipDaySweep = true;
    this.tunnelCeiling = this.im(tCeilGeo, this.tunnelCeilingMat, T);
    const tLightGeo = this.g(new THREE.BoxGeometry(0.36, 0.16, L * 0.72));
    this.tunnelLightMat = this.m(new THREE.MeshBasicMaterial({ color: 0xfff3d1, toneMapped: false }));
    this.tunnelLight = this.im(tLightGeo, this.tunnelLightMat, T * 2);
    const tGuideGeo = this.g(new THREE.BoxGeometry(0.08, 0.14, L * 0.85));
    this.tunnelGuideLedMat = this.m(new THREE.MeshBasicMaterial({ color: 0xff8c1a, toneMapped: false }));
    this.tunnelGuideLed = this.im(tGuideGeo, this.tunnelGuideLedMat, T * 2);
    this.tunnelGuideLed.visible = false;
    const tFanGeo = this.g(new THREE.CylinderGeometry(0.42, 0.42, 1.5, 10));
    tFanGeo.rotateX(Math.PI / 2);
    this.tunnelFan = this.im(tFanGeo, this.m(new THREE.MeshLambertMaterial({ color: 0x334155 })), T * 2);

    // ===== Phố đi bộ Nguyễn Huệ: quảng trường lát đá hoa cương sọc xám–trắng rộng hai bên =====
    const promGeo = this.g(new THREE.PlaneGeometry(20, L));
    promGeo.rotateX(-Math.PI / 2);
    const promTex = this.canvasTex(
      128,
      128,
      (c) => {
        c.fillStyle = '#e2e8f0';
        c.fillRect(0, 0, 128, 128);
        c.fillStyle = '#cbd5e1';
        for (let y = 0; y < 128; y += 32) c.fillRect(0, y, 128, 12);
        c.strokeStyle = '#94a3b8';
        c.lineWidth = 2;
        for (let x = 0; x < 128; x += 32) {
          c.beginPath();
          c.moveTo(x, 0);
          c.lineTo(x, 128);
          c.stroke();
        }
      },
      true,
    );
    promTex.repeat.set(4, 4);
    this.promenade = this.im(promGeo, this.m(new THREE.MeshLambertMaterial({ map: promTex, emissive: 0x1e293b, emissiveIntensity: 0.14 })), T * 2);

    // Mặt trăng
    const moonGeo = this.g(new THREE.CircleGeometry(7, 24));
    this.moon = new THREE.Mesh(moonGeo, this.m(new THREE.MeshBasicMaterial({ color: 0xfff7d6, fog: false, toneMapped: false })));
    this.moon.position.set(26, 40, -170);
    this.group.add(this.moon);

    this.reset();
  }

  // ===== Tiện ích tạo tài nguyên (tự ghi lại để dispose) =====
  private g<T extends THREE.BufferGeometry>(geo: T): T {
    this.geos.push(geo);
    return geo;
  }
  private m<T extends THREE.Material>(mat: T): T {
    this.mats.push(mat);
    return mat;
  }
  private im(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], count: number, colored = false): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false; // instance trải dài theo -Z, bbox gốc không đúng
    if (colored) {
      for (let i = 0; i < count; i++) mesh.setColorAt(i, this.color.set(0xffffff));
    }
    this.meshes.push(mesh);
    this.group.add(mesh);
    return mesh;
  }
  private canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    if (g) draw(g);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    if (repeat) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
    }
    this.texs.push(t);
    return t;
  }

  private makeAsphaltTexture(): THREE.CanvasTexture {
    const base = '#' + new THREE.Color(COLORS.ASPHALT).getHexString();
    return this.canvasTex(256, 512, (g) => {
      g.fillStyle = base;
      g.fillRect(0, 0, 256, 512);
      for (let i = 0; i < 2600; i++) {
        const v = 60 + Math.floor(Math.random() * 40);
        g.fillStyle = `rgba(${v},${v + 4},${v + 16},0.35)`;
        g.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
      }
      // Vệt bánh xe sẫm màu giữa mỗi làn
      g.fillStyle = 'rgba(20,22,30,0.18)';
      for (const x of [42, 128, 214]) g.fillRect(x - 14, 0, 28, 512);
    });
  }

  private makeTileTexture(): THREE.CanvasTexture {
    const base = '#' + new THREE.Color(COLORS.SIDEWALK).getHexString();
    const t = this.canvasTex(
      128,
      128,
      (g) => {
        g.fillStyle = base;
        g.fillRect(0, 0, 128, 128);
        g.strokeStyle = 'rgba(20,24,40,0.45)';
        g.lineWidth = 3;
        for (let i = 0; i <= 128; i += 32) {
          g.beginPath();
          g.moveTo(i, 0);
          g.lineTo(i, 128);
          g.moveTo(0, i);
          g.lineTo(128, i);
          g.stroke();
        }
      },
      true,
    );
    t.repeat.set(1, 6);
    return t;
  }

  private makeCurbTexture(): THREE.CanvasTexture {
    const t = this.canvasTex(
      16,
      64,
      (g) => {
        g.fillStyle = '#e5e7eb';
        g.fillRect(0, 0, 16, 64);
        g.fillStyle = '#dc2626';
        g.fillRect(0, 0, 16, 32);
      },
      true,
    );
    t.repeat.set(1, 10);
    return t;
  }

  /** Mặt tiền nhà phố: cửa cuốn tầng trệt + lưới cửa sổ sáng đèn ngẫu nhiên */
  private makeCityFacade(): THREE.CanvasTexture {
    return this.canvasTex(256, 512, (g) => {
      g.fillStyle = '#4a5378';
      g.fillRect(0, 0, 256, 512);
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 3; col++) {
          const lit = Math.random() < 0.55;
          g.fillStyle = lit ? (Math.random() < 0.5 ? '#ffe08a' : '#fff4d1') : '#1f2540';
          g.fillRect(22 + col * 78, 24 + row * 62, 56, 40);
          g.fillStyle = '#2c3352';
          g.fillRect(18 + col * 78, 66 + row * 62, 64, 6); // ban công
        }
      }
      // Tầng trệt: cửa cuốn + đèn cửa hàng
      g.fillStyle = '#9aa3b8';
      g.fillRect(10, 450, 236, 62);
      g.fillStyle = '#7b8399';
      for (let y = 452; y < 512; y += 7) g.fillRect(10, y, 236, 2);
      g.fillStyle = '#fff1b8';
      g.fillRect(10, 440, 236, 8);
    });
  }

  /** Nhà thấp khu dân cư: cửa sắt xếp, cửa sổ gỗ, ban công */
  private makeHouseFacade(): THREE.CanvasTexture {
    return this.canvasTex(256, 256, (g) => {
      g.fillStyle = '#d6c7a1';
      g.fillRect(0, 0, 256, 256);
      g.fillStyle = '#b9a77e';
      g.fillRect(0, 118, 256, 10);
      // Cửa sổ tầng trên
      for (const x of [34, 150]) {
        g.fillStyle = Math.random() < 0.6 ? '#ffd27a' : '#3b3f55';
        g.fillRect(x, 30, 72, 60);
        g.strokeStyle = '#6b4f2a';
        g.lineWidth = 6;
        g.strokeRect(x, 30, 72, 60);
      }
      // Cửa sắt xếp tầng trệt
      g.fillStyle = '#5b6b7f';
      g.fillRect(30, 140, 196, 116);
      g.fillStyle = '#788aa1';
      for (let x = 30; x < 226; x += 12) g.fillRect(x, 140, 4, 116);
      g.fillStyle = '#ffe9a8';
      g.fillRect(100, 150, 56, 40);
    });
  }

  private makeGraffiti(word: string, color: string): THREE.CanvasTexture {
    return this.canvasTex(512, 256, (g) => {
      g.clearRect(0, 0, 512, 256);
      g.translate(256, 128);
      g.rotate((Math.random() - 0.5) * 0.18);
      g.font = 'bold 118px "Anton SC", Impact, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      // Viền đen dày + chữ màu + sơn chảy
      g.lineWidth = 22;
      g.strokeStyle = '#111318';
      g.strokeText(word, 0, 0);
      g.fillStyle = color;
      g.fillText(word, 0, 0);
      g.lineWidth = 4;
      g.strokeStyle = '#ffffff';
      g.strokeText(word, -3, -3);
      g.fillStyle = color;
      for (let i = 0; i < 9; i++) {
        const x = -200 + Math.random() * 400;
        g.fillRect(x, 40, 5, 20 + Math.random() * 50);
      }
    });
  }

  private makeRadialTexture(): THREE.CanvasTexture {
    return this.canvasTex(128, 128, (g) => {
      const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.4, 'rgba(255,255,255,0.5)');
      grad.addColorStop(0.75, 'rgba(255,255,255,0.12)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
    });
  }

  // ===== Biome & ngã tư =====
  biomeAt(z: number): RoadBiome {
    let b: RoadBiome = 'city';
    for (const mk of this.biomeMarkers) {
      if (z <= mk.z) b = mk.biome;
      else break;
    }
    return b;
  }

  /** Từ tọa độ `fromZ` trở về phía trước dùng biome mới */
  addBiomeMarker(biome: RoadBiome, fromZ: number, override = false): void {
    // override: bỏ mọi mốc phía trước (vd. cảnh kết công viên phải đè lên mốc đường đê đã đặt sẵn)
    if (override) this.biomeMarkers = this.biomeMarkers.filter((m) => m.z > fromZ);
    this.biomeMarkers.push({ z: fromZ, biome });
    this.biomeMarkers.sort((a, b) => b.z - a.z);
    this.rewriteAll();
  }

  addClearZone(zNear: number, zFar: number, side: -1 | 0 | 1 = 0): void {
    this.clearZones.push([zNear, zFar, side]);
    this.rewriteAll();
  }

  /** Bật / tắt hệ thống đèn đêm cho Cầu Ba Son & Hầm Thủ Thiêm */
  setNightMode(night: boolean): void {
    this.nightMode = night;
    this.bridgeRailLed.visible = night;
    this.tunnelGuideLed.visible = night;
    if (night) {
      // Hầm Thủ Thiêm ban đêm: dải đèn trần trắng ấm + hắt sáng mạnh lên 2 vách hầm + dải đèn cam dẫn hướng
      this.tunnelLightMat.color.setHex(0xfff5d6);
      this.tunnelWallMat.emissive.setHex(0xffe8c2);
      this.tunnelWallMat.emissiveIntensity = 0.64;
      this.tunnelCeilingMat.emissive.setHex(0x475569);
      this.tunnelCeilingMat.emissiveIntensity = 0.34;
    } else {
      // Ban ngày: cầu trắng thanh lịch không bật LED, hầm sáng vừa phải tự nhiên
      this.bridgeRailMat.emissive.setHex(0x1e3a5f);
      this.bridgeRailMat.emissiveIntensity = 0.04;
      this.riverMat.emissive.setHex(0x062033);
      this.riverMat.emissiveIntensity = 0.16;
      this.tunnelLightMat.color.setHex(0xe2e8f0);
      this.tunnelWallMat.emissive.setHex(0xffffff);
      this.tunnelWallMat.emissiveIntensity = 0.18;
      this.tunnelCeilingMat.emissive.setHex(0x0f172a);
      this.tunnelCeilingMat.emissiveIntensity = 0.08;
    }
  }

  /** Đồng bộ màu LED cầu vồng Cầu Ba Son lên lan can cầu & ánh hắt mặt sông ở chế độ Ban đêm */
  setBaSonGlowColor(color: THREE.Color): void {
    if (!this.nightMode) return;
    this.bridgeRailLedMat.color.copy(color);
    this.bridgeRailMat.emissive.copy(color);
    this.bridgeRailMat.emissiveIntensity = 0.42;
    this.riverMat.emissive.copy(color).multiplyScalar(0.32);
    this.riverMat.emissiveIntensity = 0.45;
  }

  /** Đường ướt khi mưa: tối màu hơn và bóng loáng phản chiếu đèn */
  setWet(wet: boolean): void {
    this.asphaltMat.color.set(wet ? 0xb8c0d0 : 0xffffff);
    this.asphaltMat.specular.set(wet ? 0x5a6a88 : 0x111111);
    this.asphaltMat.shininess = wet ? 90 : 12;
  }

  /** Vị trí z có nằm trong vùng ngã tư / cầu vượt (để trống) không */
  isClearAt(z: number): boolean {
    return this.inClearZone(z, 1);
  }

  private inClearZone(z: number, half: number, side = 0): boolean {
    for (const [zn, zf, zs] of this.clearZones) {
      if (zs !== 0 && side !== 0 && zs !== side) continue;
      if (z - half <= zn + 2 && z + half >= zf - 2) return true;
    }
    return false;
  }

  // ===== Ghi ma trận instance cho 1 tile =====
  private hash(n: number): number {
    const x = Math.sin(n * 127.1) * 43758.5453;
    return x - Math.floor(x);
  }

  private put(mesh: THREE.InstancedMesh, idx: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0): void {
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, ry, 0);
    this.dummy.scale.set(sx, sy, sz);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(idx, this.dummy.matrix);
  }

  private hide(mesh: THREE.InstancedMesh, idx: number): void {
    this.put(mesh, idx, 0, -50, 0, 0.0001, 0.0001, 0.0001);
  }

  private writeTile(i: number, tileZ: number): void {
    const L = ROAD.TILE_LENGTH;
    const halfRoad = ROAD.WIDTH / 2;
    const swW = ROAD.SIDEWALK_WIDTH;
    const centerZ = tileZ - L / 2;
    const biome = this.biomeAt(centerZ);
    const seed = Math.round(tileZ);

    // Mặt đường
    this.put(this.asphalt, i, 0, 0, centerZ);
    let k = i * 2;
    for (const side of [-1, 1]) {
      this.put(this.edgeLine, k, side * (halfRoad - 0.14), 0.006, centerZ);
      this.put(this.curb, k, side * (halfRoad + ROAD.CURB_WIDTH / 2), (ROAD.SIDEWALK_HEIGHT + 0.03) / 2, centerZ);
      this.hide(this.sidewalk, k);
      this.hide(this.grass, k);
      this.hide(this.rail, k);
      this.hide(this.river, k);
      this.hide(this.bridgeRail, k);
      this.hide(this.bridgeRailLed, k);
      this.hide(this.tunnelWall, k);
      this.hide(this.tunnelLight, k);
      this.hide(this.tunnelGuideLed, k);
      this.hide(this.tunnelFan, k);
      this.hide(this.promenade, k);

      if (biome === 'dyke') {
        this.put(this.grass, k, side * (halfRoad + 13.2), -0.02, centerZ);
        this.put(this.rail, k, side * (halfRoad + 0.6), 0.75, centerZ);
      } else if (biome === 'park' || biome === 'ducba') {
        // Công viên Phù Đổng / Công viên 30-4 quanh Nhà thờ Đức Bà: vỉa hè + thảm cỏ xanh rợp bóng cây
        this.put(this.sidewalk, k, side * (halfRoad + ROAD.CURB_WIDTH + swW / 2), ROAD.SIDEWALK_HEIGHT / 2, centerZ);
        this.put(this.grass, k, side * (halfRoad + ROAD.CURB_WIDTH + swW + 13), ROAD.SIDEWALK_HEIGHT - 0.01, centerZ);
      } else if (biome === 'landmark81' || biome === 'bitexco') {
        // Đại lộ Vinhomes / Bến Bạch Đằng: lề phải thoáng hướng sông Sài Gòn để nhìn trực diện Landmark 81 & Bitexco từ xa
        this.put(this.sidewalk, k, side * (halfRoad + ROAD.CURB_WIDTH + swW / 2), ROAD.SIDEWALK_HEIGHT / 2, centerZ);
        if (side > 0) {
          if (biome === 'landmark81') {
            this.put(this.grass, k, side * (halfRoad + ROAD.CURB_WIDTH + swW + 10), ROAD.SIDEWALK_HEIGHT - 0.01, centerZ);
            this.put(this.river, k, side * (halfRoad + ROAD.CURB_WIDTH + swW + 34), -1.6, centerZ);
          } else {
            this.put(this.promenade, k, side * (halfRoad + ROAD.CURB_WIDTH + swW + 8), ROAD.SIDEWALK_HEIGHT - 0.005, centerZ);
            this.put(this.river, k, side * (halfRoad + ROAD.CURB_WIDTH + swW + 32), -1.6, centerZ);
          }
        }
      } else if (biome === 'nguyenhue') {
        // Phố đi bộ Nguyễn Huệ: quảng trường lát đá hoa cương sọc rộng thoáng hai bên
        this.put(this.sidewalk, k, side * (halfRoad + ROAD.CURB_WIDTH + swW / 2), ROAD.SIDEWALK_HEIGHT / 2, centerZ);
        this.put(this.promenade, k, side * (halfRoad + ROAD.CURB_WIDTH + swW + 9.8), ROAD.SIDEWALK_HEIGHT - 0.005, centerZ);
      } else if (biome === 'bason') {
        // Cầu Ba Son: mặt cầu gọn + lan can thép + dải LED cầu vồng ban đêm + sông Sài Gòn rộng hai bên
        this.put(this.bridgeRail, k, side * (halfRoad + 1.1), 0, centerZ);
        this.put(this.bridgeRailLed, k, side * (halfRoad + 1.02), 1.02, centerZ);
        this.put(this.river, k, side * (halfRoad + 22.5), -2.2, centerZ);
      } else if (biome === 'thuthiem') {
        // Hầm Thủ Thiêm: tường hầm sát lề + dải đèn trần + dải đèn LED cam dẫn hướng + quạt thông gió
        this.put(this.tunnelWall, k, side * (halfRoad + 1.35), 0, centerZ);
        this.put(this.tunnelLight, k, side * (halfRoad + 0.55), 7.05, centerZ);
        this.put(this.tunnelGuideLed, k, side * (halfRoad + 1.04), 1.85, centerZ);
        this.put(this.tunnelFan, k, side * 1.45, 6.65, centerZ);
      } else {
        this.put(this.sidewalk, k, side * (halfRoad + ROAD.CURB_WIDTH + swW / 2), ROAD.SIDEWALK_HEIGHT / 2, centerZ);
      }
      k++;
    }
    if (biome === 'thuthiem') this.put(this.tunnelCeiling, i, 0, 7.45, centerZ);
    else this.hide(this.tunnelCeiling, i);
    this.writeVerge(i, tileZ, biome, seed);
    const step = ROAD.DASH_LENGTH + ROAD.DASH_GAP;
    let d = i * 2 * this.dashPerTile;
    for (const x of [-ROAD.LANE_WIDTH / 2, ROAD.LANE_WIDTH / 2]) {
      for (let n = 0; n < this.dashPerTile; n++) this.put(this.dash, d++, x, 0.008, tileZ - step * (n + 0.5));
    }

    // Cột đèn: mỗi bên 1 cột, lệch pha 2 bên (Hầm Thủ Thiêm dùng đèn trần riêng nên ẩn cột đèn ngoài trời)
    let p = i * 2;
    for (const side of [-1, 1]) {
      const z = tileZ - (side < 0 ? L * 0.25 : L * 0.75);
      const hidden = biome === 'thuthiem' || this.inClearZone(z, 1, side);
      const warm = biome !== 'city' && biome !== 'bason' && biome !== 'landmark81' && biome !== 'bitexco';
      const bulbX = side * (halfRoad - 0.55);
      if (hidden) {
        for (const mesh of [this.pole, this.arm, this.bulbCool, this.bulbWarm, this.poolCool, this.poolWarm]) this.hide(mesh, p);
      } else {
        const poleX = biome === 'bason' ? side * (halfRoad + 1.1) : side * (halfRoad + 0.45);
        this.put(this.pole, p, poleX, 0, z);
        this.put(this.arm, p, side * (halfRoad - 0.05), 6.05, z);
        this.put(warm ? this.bulbWarm : this.bulbCool, p, bulbX, 5.95, z);
        this.hide(warm ? this.bulbCool : this.bulbWarm, p);
        this.put(warm ? this.poolWarm : this.poolCool, p, bulbX * 0.8, 0.02, z);
        this.hide(warm ? this.poolCool : this.poolWarm, p);
      }
      p++;
    }

    // Dây điện ngang (khu dân cư)
    for (let w = 0; w < 3; w++) {
      const idx = i * 3 + w;
      if (biome === 'residential' && w < 2) this.put(this.wire, idx, 0, 5.4 + w * 0.35 + this.hash(seed + w) * 0.3, tileZ - L * (0.3 + w * 0.4));
      else this.hide(this.wire, idx);
    }

    // Đồ vật vỉa hè (mỗi bên 1 cụm / tile): quán cóc ghế nhựa, xe máy đỗ, thùng rác, cây
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? -1 : 1;
      const pi = i * 2 + s;
      const rr = this.hash(seed * 2.3 + s * 11.1);
      const pz = tileZ - L * (0.35 + rr * 0.3);
      const px = side * (halfRoad + ROAD.CURB_WIDTH + 1.0);
      const off = biome === 'dyke' || biome === 'park' || biome === 'bason' || biome === 'thuthiem' || this.inClearZone(pz, 3, side);
      const cleanWalk = biome === 'ducba' || biome === 'buudien' || biome === 'landmark81' || biome === 'bitexco' || biome === 'nguyenhue';
      for (let k = 0; k < 4; k++) this.hide(this.stool, pi * 4 + k);
      this.hide(this.table, pi);
      this.hide(this.bin, pi);
      this.hide(this.trunk, pi);
      this.hide(this.crown, pi);
      for (let k = 0; k < 3; k++) {
        this.hide(this.parkedBody, pi * 3 + k);
        this.hide(this.parkedWheel, (pi * 3 + k) * 2);
        this.hide(this.parkedWheel, (pi * 3 + k) * 2 + 1);
      }
      if (off) continue;
      const baseY = ROAD.SIDEWALK_HEIGHT;
      if (!cleanWalk) {
        if (biome === 'residential' && rr < 0.6) {
          // Quán cóc: bàn thấp + 4 ghế nhựa đỏ/xanh
          this.put(this.table, pi, px + side * 0.4, baseY, pz);
          for (let k = 0; k < 4; k++) {
            const a2 = (k / 4) * Math.PI * 2 + rr;
            this.put(this.stool, pi * 4 + k, px + side * 0.4 + Math.cos(a2) * 0.7, baseY, pz + Math.sin(a2) * 0.7);
            this.stool.setColorAt(pi * 4 + k, this.color.set(k % 2 === 0 ? 0xdc2626 : 0x2563eb));
          }
        } else {
          // Hàng xe máy đỗ trên vỉa hè
          for (let k = 0; k < 3; k++) {
            const bz = pz + k * 1.0;
            this.put(this.parkedBody, pi * 3 + k, px + side * 0.6, baseY, bz, 1, 1, 1, side * 0.5);
            this.parkedBody.setColorAt(pi * 3 + k, this.color.setHSL(this.hash(seed + k * 3.7 + s), 0.6, 0.45));
            const dx = Math.sin(side * 0.5) * 0.6;
            const dz = Math.cos(side * 0.5) * 0.6;
            this.put(this.parkedBody, pi * 3 + k, px + side * 0.6, baseY, bz, 1, 1, 1, side * 0.5);
            this.put(this.parkedWheel, (pi * 3 + k) * 2, px + side * 0.6 + dx, baseY, bz + dz, 1, 1, 1, side * 0.5);
            this.put(this.parkedWheel, (pi * 3 + k) * 2 + 1, px + side * 0.6 - dx, baseY, bz - dz, 1, 1, 1, side * 0.5);
          }
        }
        if (rr > 0.35) this.put(this.bin, pi, px - side * 0.35, baseY, pz - 3.5);
      }
      // Cây xanh vỉa hè (lệch pha với cột đèn)
      const tz = tileZ - L * (side < 0 ? 0.75 : 0.25);
      if (!this.inClearZone(tz, 2, side)) {
        this.put(this.trunk, pi, side * (halfRoad + ROAD.CURB_WIDTH + 0.6), baseY, tz);
        this.put(this.crown, pi, side * (halfRoad + ROAD.CURB_WIDTH + 0.6), baseY, tz, 1, 0.85 + rr * 0.4, 1);
        this.crown.setColorAt(pi, this.color.setHSL(0.3 + rr * 0.08, 0.5, 0.3 + rr * 0.08));
      }
    }

    // Nhà cửa + biển hiệu + mái hiên + graffiti
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? -1 : 1;
      for (let b = 0; b < SLOTS_PER_SIDE; b++) {
        const idx = (i * 2 + s) * SLOTS_PER_SIDE + b;
        const z = tileZ - SLOT_LEN * (b + 0.5);
        const r = this.hash(seed * 3.1 + s * 7.7 + b * 13.3);
        const r2 = this.hash(seed * 1.7 + s * 3.3 + b * 5.9);
        const noHouse =
          biome === 'dyke' ||
          biome === 'park' ||
          biome === 'bason' ||
          biome === 'thuthiem' ||
          biome === 'ducba' ||
          biome === 'nguyenhue' ||
          ((biome === 'landmark81' || biome === 'bitexco') && side > 0);
        const hidden = noHouse || this.inClearZone(z, SLOT_LEN / 2, side);
        const faceX = side * (halfRoad + ROAD.CURB_WIDTH + swW + 0.02);
        const ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;

        // Ẩn mặc định
        this.hide(this.bldgCity, idx);
        this.hide(this.bldgRes, idx);
        this.hide(this.neon, idx);
        this.hide(this.awning, idx);
        for (const gm of this.graffiti) this.hide(gm, idx);
        for (const sm of this.shopSigns) this.hide(sm, idx);
        if (hidden) continue;

        const depth = 6;
        const bx = side * (halfRoad + ROAD.CURB_WIDTH + swW + depth / 2);
        if (biome === 'city' || biome === 'bitexco' || biome === 'landmark81') {
          const h = biome === 'bitexco' || biome === 'landmark81' ? 13 + r * 11 : 9 + r * 9;
          this.put(this.bldgCity, idx, bx, 0, z, depth, h, SLOT_LEN - 0.6);
          if (biome === 'bitexco' || biome === 'landmark81') {
            this.bldgCity.setColorAt(idx, this.color.setHSL(0.56 + r2 * 0.05, 0.34, 0.8 + r * 0.14));
          } else {
            this.bldgCity.setColorAt(idx, this.color.setHSL(0.6 + r2 * 0.15, 0.25, 0.75 + r * 0.2));
          }
          // Hộp đèn neon chỉ ở phố thường không treo biển hiệu ảnh
          if (biome === 'city' && r2 < 0.3) {
            this.put(this.neon, idx, faceX - side * 0.12, 3.4 + r * 2, z);
            this.neon.setColorAt(idx, this.color.setHSL([0.92, 0.5, 0.15, 0.78][Math.floor(r * 4)], 1, 0.6));
          }
        } else if (biome === 'buudien') {
          // Đại lộ kiến trúc Pháp cổ: dãy nhà vàng kem thanh lịch, không treo biển lộn xộn
          const h = 6.5 + r * 2.2;
          this.put(this.bldgRes, idx, bx, 0, z, depth, h, SLOT_LEN - 0.6);
          this.bldgRes.setColorAt(idx, this.color.setHSL(0.12, 0.58, 0.8));
          continue;
        } else if (biome === 'benthanh') {
          // Phố chợ Bến Thành: nhà mái hiên sầm uất, tông kem–vàng rực rỡ nhiều sạp hàng
          const h = 5.5 + r * 3.5;
          this.put(this.bldgRes, idx, bx, 0, z, depth, h, SLOT_LEN - 0.6);
          this.bldgRes.setColorAt(idx, this.color.setHSL(0.09 + r2 * 0.06, 0.5, 0.82));
          this.put(this.awning, idx, side * (halfRoad + ROAD.CURB_WIDTH + swW - 0.9), 2.55, z);
          this.awning.setColorAt(idx, this.color.setHSL([0.0, 0.08, 0.13, 0.56][Math.floor(r2 * 4)], 0.82, 0.48));
        } else {
          const h = 4 + r * 2.5;
          this.put(this.bldgRes, idx, bx, 0, z, depth, h, SLOT_LEN - 0.8);
          this.bldgRes.setColorAt(idx, this.color.setHSL(r2, 0.35, 0.78));
          if (r < 0.5) {
            this.put(this.awning, idx, side * (halfRoad + ROAD.CURB_WIDTH + swW - 0.9), 2.5, z);
            this.awning.setColorAt(idx, this.color.setHSL([0, 0.58, 0.1][Math.floor(r2 * 3)], 0.75, 0.5));
          }
        }
        // Biển hiệu tiệm & graffiti chỉ gắn ở phố thường / phố chợ (không gắn lên cao ốc tài chính)
        if (biome === 'bitexco' || biome === 'landmark81') continue;
        if (this.shopSigns.length > 0 && (biome === 'residential' ? r > 0.2 : r2 >= 0.3)) {
          const si = Math.floor(this.hash(seed * 5.3 + idx * 1.7) * this.shopSigns.length);
          const sy = biome === 'city' ? 4.6 + r * 2.2 : 3.4;
          this.put(this.shopSigns[si], idx, faceX + side * -0.06, sy, z, 1, 1, 1, ry);
        }
        // Graffiti ngẫu nhiên ở tường tầng trệt / lửng
        if (r2 > 0.45) {
          const gi = Math.floor(this.hash(seed * 9.1 + idx) * this.graffiti.length);
          this.put(this.graffiti[gi], idx, faceX, biome === 'city' ? 2.2 : 1.7, z + (r - 0.5) * 2, 1, 1, 1, ry);
        }
      }
    }
  }

  /** Bụi cỏ + đá rải ngẫu nhiên 2 bên đường đê; công viên chỉ trồng bên trái (bên phải là khu hội chợ) */
  private writeVerge(i: number, tileZ: number, biome: RoadBiome, seed: number): void {
    const n = ROAD.DYKE_PROPS_PER_SIDE;
    const halfRoad = ROAD.WIDTH / 2;
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? -1 : 1;
      const on = biome === 'dyke' || (biome === 'park' && side < 0);
      const x0 = biome === 'park' ? halfRoad + ROAD.CURB_WIDTH + ROAD.SIDEWALK_WIDTH + 1.2 : halfRoad + 1.5;
      const y = biome === 'park' ? ROAD.SIDEWALK_HEIGHT : 0;
      for (let j = 0; j < n; j++) {
        const idx = (i * 2 + s) * n + j;
        const r = this.hash(seed * 4.7 + s * 17.3 + j * 3.1);
        const r2 = this.hash(seed * 2.9 + s * 5.1 + j * 7.7);
        const isRock = r2 < 0.35;
        this.hide(this.bush, idx);
        this.hide(this.rock, idx);
        if (!on) continue;
        const z = tileZ - ROAD.TILE_LENGTH * ((j + r) / n);
        const x = side * (x0 + r2 * 5);
        const sc = 0.6 + r * 0.9;
        this.put(isRock ? this.rock : this.bush, idx, x, y, z, sc, sc * (isRock ? 0.7 : 0.85), sc, r * 6.28);
      }
    }
  }

  private markDirty(): void {
    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  private rewriteAll(): void {
    for (let i = 0; i < this.tiles.length; i++) this.writeTile(i, this.tiles[i].z);
    this.markDirty();
  }

  update(playerZ: number): void {
    // Bỏ mốc / vùng ngã tư đã ra sau camera
    while (this.clearZones.length > 0 && this.clearZones[0][1] > playerZ + 60) this.clearZones.shift();
    while (this.biomeMarkers.length > 1 && this.biomeMarkers[1].z > playerZ + 60) this.biomeMarkers.shift();
    this.moon.position.z = playerZ - 170;

    let dirty = false;
    for (let i = 0; i < this.tiles.length; i++) {
      if (this.tiles[i].z - ROAD.TILE_LENGTH > playerZ + ROAD.RECYCLE_BEHIND_PLAYER) {
        this.frontTileZ -= ROAD.TILE_LENGTH;
        this.tiles[i].z = this.frontTileZ;
        this.writeTile(i, this.frontTileZ);
        dirty = true;
      }
    }
    if (dirty) this.markDirty();
  }

  reset(): void {
    this.biomeMarkers = [{ z: Infinity, biome: 'city' }];
    this.clearZones = [];
    this.tiles.length = 0;
    for (let i = 0; i < ROAD.TILE_COUNT; i++) {
      const z = ROAD.TILE_LENGTH * 2 - i * ROAD.TILE_LENGTH;
      this.tiles.push({ z });
      this.frontTileZ = z;
    }
    this.rewriteAll();
    this.moon.position.z = -170;
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    for (const t of this.texs) t.dispose();
    for (const mesh of this.meshes) mesh.dispose();
  }
}
