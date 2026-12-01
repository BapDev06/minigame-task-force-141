import * as THREE from 'three';
import { COLORS, ROAD } from '../config';

/**
 * Con đường 3 làn tái sử dụng tile (ring-buffer đơn giản theo trục -Z).
 * Tất cả tile dùng chung geometry và material để giữ renderer.info.memory ổn định.
 */
export class Road {
  readonly group = new THREE.Group();

  private readonly tiles: THREE.Group[] = [];
  private readonly sharedGeometries: THREE.BufferGeometry[] = [];
  private readonly sharedMaterials: THREE.Material[] = [];

  /** Tọa độ Z (âm nhất) của tile đang nằm xa nhất phía trước */
  private frontTileZ = 0;

  constructor() {
    this.group.name = 'Road';
    this.buildTiles();
  }

  private buildTiles(): void {
    const roadWidth = ROAD.WIDTH;
    const tileLength = ROAD.TILE_LENGTH;
    const sidewalkWidth = ROAD.SIDEWALK_WIDTH;
    const sidewalkHeight = ROAD.SIDEWALK_HEIGHT;
    const curbWidth = ROAD.CURB_WIDTH;

    // Geometry dùng chung cho toàn bộ các tile
    const asphaltGeo = new THREE.PlaneGeometry(roadWidth, tileLength);
    asphaltGeo.rotateX(-Math.PI / 2);

    const edgeLineGeo = new THREE.PlaneGeometry(0.1, tileLength);
    edgeLineGeo.rotateX(-Math.PI / 2);

    const dashGeo = new THREE.PlaneGeometry(ROAD.DASH_WIDTH, ROAD.DASH_LENGTH);
    dashGeo.rotateX(-Math.PI / 2);

    const sidewalkGeo = new THREE.BoxGeometry(sidewalkWidth, sidewalkHeight, tileLength);

    const curbBlockLength = 2;
    const curbBlockCount = Math.floor(tileLength / curbBlockLength);
    const curbGeo = new THREE.BoxGeometry(curbWidth, sidewalkHeight + 0.02, curbBlockLength);

    this.sharedGeometries.push(asphaltGeo, edgeLineGeo, dashGeo, sidewalkGeo, curbGeo);

    // Material phẳng (chưa dùng texture ở Phase 1)
    const asphaltMat = new THREE.MeshStandardMaterial({
      color: COLORS.ASPHALT,
      roughness: 0.92,
      metalness: 0.05,
    });
    const edgeLineMat = new THREE.MeshStandardMaterial({
      color: COLORS.EDGE_LINE,
      roughness: 0.6,
      metalness: 0.05,
    });
    const dashMat = new THREE.MeshStandardMaterial({
      color: COLORS.LANE_MARKING,
      roughness: 0.65,
      metalness: 0.05,
    });
    const sidewalkMat = new THREE.MeshStandardMaterial({
      color: COLORS.SIDEWALK,
      roughness: 0.95,
      metalness: 0.02,
    });
    const curbDarkMat = new THREE.MeshStandardMaterial({
      color: COLORS.CURB_DARK,
      roughness: 0.85,
    });
    const curbLightMat = new THREE.MeshStandardMaterial({
      color: COLORS.CURB_LIGHT,
      roughness: 0.85,
    });

    this.sharedMaterials.push(
      asphaltMat,
      edgeLineMat,
      dashMat,
      sidewalkMat,
      curbDarkMat,
      curbLightMat,
    );

    const dashStep = ROAD.DASH_LENGTH + ROAD.DASH_GAP;
    const dashCount = Math.floor(tileLength / dashStep);
    const laneDividerXs = [-ROAD.LANE_WIDTH / 2, ROAD.LANE_WIDTH / 2];
    const roadHalfW = roadWidth / 2;

    // Khởi tạo TILE_COUNT tile nối tiếp nhau từ sau lưng người chơi về phía trước (-Z)
    for (let i = 0; i < ROAD.TILE_COUNT; i++) {
      const tile = new THREE.Group();
      tile.name = `RoadTile_${i}`;

      // 1. Mặt đường nhựa
      const asphalt = new THREE.Mesh(asphaltGeo, asphaltMat);
      asphalt.position.y = 0;
      tile.add(asphalt);

      // 2. Hai vạch kẻ viền vàng sát lề đường
      for (const side of [-1, 1] as const) {
        const edge = new THREE.Mesh(edgeLineGeo, edgeLineMat);
        edge.position.set(side * (roadHalfW - 0.12), 0.006, 0);
        tile.add(edge);
      }

      // 3. Hai hàng vạch kẻ làn nét đứt chia 3 làn (trái - giữa - phải)
      for (const x of laneDividerXs) {
        for (let d = 0; d < dashCount; d++) {
          const dash = new THREE.Mesh(dashGeo, dashMat);
          const localZ = -tileLength / 2 + dashStep * (d + 0.5);
          dash.position.set(x, 0.008, localZ);
          tile.add(dash);
        }
      }

      // 4. Vỉa hè và bó vỉa hai bên
      for (const side of [-1, 1] as const) {
        const sidewalk = new THREE.Mesh(sidewalkGeo, sidewalkMat);
        sidewalk.position.set(
          side * (roadHalfW + curbWidth + sidewalkWidth / 2),
          sidewalkHeight / 2,
          0,
        );
        tile.add(sidewalk);

        // Bó vỉa hai màu xen kẽ tạo cảm giác tốc độ rõ rệt
        for (let c = 0; c < curbBlockCount; c++) {
          const mat = c % 2 === 0 ? curbLightMat : curbDarkMat;
          const curb = new THREE.Mesh(curbGeo, mat);
          const localZ = -tileLength / 2 + curbBlockLength * (c + 0.5);
          curb.position.set(
            side * (roadHalfW + curbWidth / 2),
            (sidewalkHeight + 0.02) / 2,
            localZ,
          );
          tile.add(curb);
        }
      }

      // Đặt tile đầu tiên ở phía sau (+TILE_LENGTH) để phủ kín phía sau camera
      const tileZ = tileLength - i * tileLength;
      tile.position.set(0, 0, tileZ);
      this.frontTileZ = tileZ;

      this.tiles.push(tile);
      this.group.add(tile);
    }
  }

  /**
   * Đưa các tile đã trôi ra sau lưng người chơi lên phía trước cùng.
   * Người chơi di chuyển theo trục -Z nên giá trị Z càng âm càng ở xa phía trước.
   */
  update(playerZ: number): void {
    const recycleThreshold = playerZ + ROAD.RECYCLE_BEHIND_PLAYER;

    for (const tile of this.tiles) {
      if (tile.position.z - ROAD.TILE_LENGTH / 2 > recycleThreshold) {
        this.frontTileZ -= ROAD.TILE_LENGTH;
        tile.position.z = this.frontTileZ;
      }
    }
  }

  /** Đặt lại toàn bộ vị trí tile về gốc (dùng khi restart ván chơi) */
  reset(): void {
    for (let i = 0; i < this.tiles.length; i++) {
      const tileZ = ROAD.TILE_LENGTH - i * ROAD.TILE_LENGTH;
      this.tiles[i].position.z = tileZ;
      this.frontTileZ = tileZ;
    }
  }

  dispose(): void {
    for (const geo of this.sharedGeometries) {
      geo.dispose();
    }
    for (const mat of this.sharedMaterials) {
      mat.dispose();
    }
    this.sharedGeometries.length = 0;
    this.sharedMaterials.length = 0;
  }
}
