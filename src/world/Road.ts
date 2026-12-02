import * as THREE from 'three';
import { COLORS, ROAD } from '../config';

/**
 * Con đường 3 làn tái sử dụng tile tối ưu bằng InstancedMesh.
 * Toàn bộ 10 tile (330 mesh cũ) được gộp xuống chỉ còn 6 draw calls duy nhất,
 * dùng MeshLambertMaterial nhẹ cho GPU mobile (60fps ổn định).
 */
export class Road {
  readonly group = new THREE.Group();

  private readonly tileZs: number[] = [];
  private readonly sharedGeometries: THREE.BufferGeometry[] = [];
  private readonly sharedMaterials: THREE.Material[] = [];

  private readonly asphaltMesh: THREE.InstancedMesh;
  private readonly edgeLineMesh: THREE.InstancedMesh;
  private readonly dashMesh: THREE.InstancedMesh;
  private readonly sidewalkMesh: THREE.InstancedMesh;
  private readonly curbLightMesh: THREE.InstancedMesh;
  private readonly curbDarkMesh: THREE.InstancedMesh;

  private readonly dashCountPerLane: number;
  private readonly curbBlocksPerSide: number;
  private readonly dummy = new THREE.Object3D();

  /** Tọa độ Z (âm nhất) của tile đang nằm xa nhất phía trước */
  private frontTileZ = 0;

  constructor() {
    this.group.name = 'Road';

    const roadWidth = ROAD.WIDTH;
    const tileLength = ROAD.TILE_LENGTH;
    const sidewalkWidth = ROAD.SIDEWALK_WIDTH;
    const sidewalkHeight = ROAD.SIDEWALK_HEIGHT;
    const curbWidth = ROAD.CURB_WIDTH;
    const tileCount = ROAD.TILE_COUNT;

    const dashStep = ROAD.DASH_LENGTH + ROAD.DASH_GAP;
    this.dashCountPerLane = Math.floor(tileLength / dashStep);
    const curbBlockLength = 2;
    this.curbBlocksPerSide = Math.floor(tileLength / curbBlockLength);

    // Geometry dùng chung
    const asphaltGeo = new THREE.PlaneGeometry(roadWidth, tileLength);
    asphaltGeo.rotateX(-Math.PI / 2);

    const edgeLineGeo = new THREE.PlaneGeometry(0.1, tileLength);
    edgeLineGeo.rotateX(-Math.PI / 2);

    const dashGeo = new THREE.PlaneGeometry(ROAD.DASH_WIDTH, ROAD.DASH_LENGTH);
    dashGeo.rotateX(-Math.PI / 2);

    const sidewalkGeo = new THREE.BoxGeometry(sidewalkWidth, sidewalkHeight, tileLength);
    const curbGeo = new THREE.BoxGeometry(curbWidth, sidewalkHeight + 0.02, curbBlockLength);

    this.sharedGeometries.push(asphaltGeo, edgeLineGeo, dashGeo, sidewalkGeo, curbGeo);

    // MeshLambertMaterial nhẹ hơn MeshStandardMaterial gấp 2–3 lần trên GPU mobile, vẫn nhận đủ đèn pha
    const asphaltMat = new THREE.MeshLambertMaterial({ color: COLORS.ASPHALT });
    const edgeLineMat = new THREE.MeshLambertMaterial({ color: COLORS.EDGE_LINE });
    const dashMat = new THREE.MeshLambertMaterial({ color: COLORS.LANE_MARKING });
    const sidewalkMat = new THREE.MeshLambertMaterial({ color: COLORS.SIDEWALK });
    const curbDarkMat = new THREE.MeshLambertMaterial({ color: COLORS.CURB_DARK });
    const curbLightMat = new THREE.MeshLambertMaterial({ color: COLORS.CURB_LIGHT });

    this.sharedMaterials.push(
      asphaltMat,
      edgeLineMat,
      dashMat,
      sidewalkMat,
      curbDarkMat,
      curbLightMat,
    );

    const lightCurbsPerSide = Math.ceil(this.curbBlocksPerSide / 2);
    const darkCurbsPerSide = Math.floor(this.curbBlocksPerSide / 2);

    this.asphaltMesh = new THREE.InstancedMesh(asphaltGeo, asphaltMat, tileCount);
    this.edgeLineMesh = new THREE.InstancedMesh(edgeLineGeo, edgeLineMat, tileCount * 2);
    this.dashMesh = new THREE.InstancedMesh(
      dashGeo,
      dashMat,
      tileCount * 2 * this.dashCountPerLane,
    );
    this.sidewalkMesh = new THREE.InstancedMesh(sidewalkGeo, sidewalkMat, tileCount * 2);
    this.curbLightMesh = new THREE.InstancedMesh(
      curbGeo,
      curbLightMat,
      tileCount * 2 * lightCurbsPerSide,
    );
    this.curbDarkMesh = new THREE.InstancedMesh(
      curbGeo,
      curbDarkMat,
      tileCount * 2 * darkCurbsPerSide,
    );

    // Tắt frustumCulled vì các instance di chuyển theo trục -Z xa gốc tọa độ
    for (const im of [
      this.asphaltMesh,
      this.edgeLineMesh,
      this.dashMesh,
      this.sidewalkMesh,
      this.curbLightMesh,
      this.curbDarkMesh,
    ]) {
      im.frustumCulled = false;
      this.group.add(im);
    }

    this.reset();
  }

  private writeTileMatrices(tileIndex: number, tileZ: number): void {
    const roadHalfW = ROAD.WIDTH / 2;
    const tileLength = ROAD.TILE_LENGTH;
    const curbWidth = ROAD.CURB_WIDTH;
    const sidewalkWidth = ROAD.SIDEWALK_WIDTH;
    const sidewalkHeight = ROAD.SIDEWALK_HEIGHT;

    // 1. Mặt đường nhựa
    this.dummy.position.set(0, 0, tileZ);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    this.asphaltMesh.setMatrixAt(tileIndex, this.dummy.matrix);

    // 2. Hai vạch viền vàng & hai vỉa hè
    let sideIdx = tileIndex * 2;
    for (const side of [-1, 1] as const) {
      this.dummy.position.set(side * (roadHalfW - 0.12), 0.006, tileZ);
      this.dummy.updateMatrix();
      this.edgeLineMesh.setMatrixAt(sideIdx, this.dummy.matrix);

      this.dummy.position.set(
        side * (roadHalfW + curbWidth + sidewalkWidth / 2),
        sidewalkHeight / 2,
        tileZ,
      );
      this.dummy.updateMatrix();
      this.sidewalkMesh.setMatrixAt(sideIdx, this.dummy.matrix);
      sideIdx += 1;
    }

    // 3. Hai hàng vạch kẻ làn nét đứt
    const dashStep = ROAD.DASH_LENGTH + ROAD.DASH_GAP;
    const laneDividerXs = [-ROAD.LANE_WIDTH / 2, ROAD.LANE_WIDTH / 2];
    let dashIdx = tileIndex * 2 * this.dashCountPerLane;
    for (const x of laneDividerXs) {
      for (let d = 0; d < this.dashCountPerLane; d++) {
        const localZ = -tileLength / 2 + dashStep * (d + 0.5);
        this.dummy.position.set(x, 0.008, tileZ + localZ);
        this.dummy.updateMatrix();
        this.dashMesh.setMatrixAt(dashIdx++, this.dummy.matrix);
      }
    }

    // 4. Bó vỉa hai màu xen kẽ
    const curbBlockLength = 2;
    const lightPerTile = 2 * Math.ceil(this.curbBlocksPerSide / 2);
    const darkPerTile = 2 * Math.floor(this.curbBlocksPerSide / 2);
    let lightIdx = tileIndex * lightPerTile;
    let darkIdx = tileIndex * darkPerTile;

    for (const side of [-1, 1] as const) {
      const curbX = side * (roadHalfW + curbWidth / 2);
      const curbY = (sidewalkHeight + 0.02) / 2;
      for (let c = 0; c < this.curbBlocksPerSide; c++) {
        const localZ = -tileLength / 2 + curbBlockLength * (c + 0.5);
        this.dummy.position.set(curbX, curbY, tileZ + localZ);
        this.dummy.updateMatrix();
        if (c % 2 === 0) {
          this.curbLightMesh.setMatrixAt(lightIdx++, this.dummy.matrix);
        } else {
          this.curbDarkMesh.setMatrixAt(darkIdx++, this.dummy.matrix);
        }
      }
    }
  }

  private markAllMatricesUpdated(): void {
    this.asphaltMesh.instanceMatrix.needsUpdate = true;
    this.edgeLineMesh.instanceMatrix.needsUpdate = true;
    this.dashMesh.instanceMatrix.needsUpdate = true;
    this.sidewalkMesh.instanceMatrix.needsUpdate = true;
    this.curbLightMesh.instanceMatrix.needsUpdate = true;
    this.curbDarkMesh.instanceMatrix.needsUpdate = true;
  }

  update(playerZ: number): void {
    const recycleThreshold = playerZ + ROAD.RECYCLE_BEHIND_PLAYER;
    let dirty = false;

    for (let i = 0; i < this.tileZs.length; i++) {
      if (this.tileZs[i] - ROAD.TILE_LENGTH / 2 > recycleThreshold) {
        this.frontTileZ -= ROAD.TILE_LENGTH;
        this.tileZs[i] = this.frontTileZ;
        this.writeTileMatrices(i, this.frontTileZ);
        dirty = true;
      }
    }

    if (dirty) {
      this.markAllMatricesUpdated();
    }
  }

  reset(): void {
    this.tileZs.length = ROAD.TILE_COUNT;
    for (let i = 0; i < ROAD.TILE_COUNT; i++) {
      const tileZ = ROAD.TILE_LENGTH - i * ROAD.TILE_LENGTH;
      this.tileZs[i] = tileZ;
      this.frontTileZ = tileZ;
      this.writeTileMatrices(i, tileZ);
    }
    this.markAllMatricesUpdated();
  }

  dispose(): void {
    for (const geo of this.sharedGeometries) geo.dispose();
    for (const mat of this.sharedMaterials) mat.dispose();
    this.sharedGeometries.length = 0;
    this.sharedMaterials.length = 0;
  }
}
