import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import rolesRaw from '../data/roles.json';
import { CHARACTER } from '../config';
import { AnimationLibrary, type ModelKey } from './AnimationLibrary';
import { AnimationController } from './AnimationController';

export type FoxRole =
  | 'cshs'
  | 'thief'
  | 'csgt'
  | 'cscd'
  | 'backup'
  | 'shopkeeper'
  | 'civilian'
  | 'vendor'
  | 'student'
  | 'mpc';

interface RoleConfig {
  label: string;
  model: ModelKey;
  bike: ModelKey | null;
  props: string[];
}

export const ROLES_CONFIG = rolesRaw as Record<FoxRole, RoleConfig>;

/** Model gốc cao ~1 m; phóng to để khớp kích thước hitbox gameplay (người + xe cao ~1,3 m) */
export const RIG_SCALE = CHARACTER.BASE_SCALE * CHARACTER.SIZE;
const WHEEL_RADIUS = 0.165; // bán kính bánh xe trong model gốc
const SEAT_LIFT = 0.27; // nâng cáo lên mặt yên (đo bằng raycast: yên cao 0,40 m)
const SEAT_BACK = 0.1;

export interface CharacterInstance {
  root: THREE.Group;
  /** Con cáo (có thể tách khỏi xe khi ngã / xuống xe) */
  foxGroup: THREE.Object3D;
  bikeGroup: THREE.Group | null;
  wheels: THREE.Object3D[];
  jacketProp: THREE.Object3D | null;
  controller: AnimationController | null;
  role: FoxRole;
}

/**
 * Tạo nhân vật cáo từ model GLB riêng của từng vai (đã có sẵn trang phục / phụ kiện),
 * ngồi trên xe máy GLB tương ứng. Clip "Ride" đã đặt cáo đúng yên xe khi cả hai cùng gốc toạ độ.
 * Model nhìn về +Z → xoay 180° để chạy về -Z như gameplay.
 */
export class CharacterFactory {
  private static sirenMats: { blue: THREE.Material[]; red: THREE.Material[] } = { blue: [], red: [] };
  private static tunedMaterials = new WeakSet<THREE.Material>();

  /**
   * Skinned mesh: vùng bao lấy theo tư thế gốc (bind pose) rồi nới x2 để tư thế lái xe / ngã không bị cắt,
   * thay vì tắt hẳn culling (tắt thì nhân vật ngoài màn hình vẫn bị vẽ + tính xương → tốn GPU trên điện thoại).
   */
  private static padSkinnedBounds(m: THREE.Mesh): void {
    if (!(m as THREE.SkinnedMesh).isSkinnedMesh) return;
    const sm = m as THREE.SkinnedMesh;
    if (!sm.geometry.boundingSphere) sm.geometry.computeBoundingSphere();
    const bs = sm.geometry.boundingSphere;
    if (!bs) {
      sm.frustumCulled = false;
      return;
    }
    sm.boundingSphere = bs.clone();
    sm.boundingSphere.radius *= 2;
  }

  static create(role: FoxRole, withBike = true): CharacterInstance {
    const cfg = ROLES_CONFIG[role];
    const lib = AnimationLibrary.getInstance();
    const root = new THREE.Group();

    // === Con cáo ===
    const foxGltf = lib.getModel(cfg.model);
    let foxGroup: THREE.Object3D;
    let controller: AnimationController | null = null;
    let jacketProp: THREE.Object3D | null = null;
    if (foxGltf) {
      foxGroup = SkeletonUtils.clone(foxGltf.scene);
      foxGroup.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          CharacterFactory.padSkinnedBounds(m);
          this.tuneMaterial(m.material);
        }
      });
      jacketProp = this.attachProps(cfg.props, foxGroup);
      controller = new AnimationController(foxGroup, cfg.model);
    } else {
      foxGroup = this.createFallbackFox();
    }
    foxGroup.rotation.y = Math.PI;

    // === Xe máy ===
    let bikeGroup: THREE.Group | null = null;
    const wheels: THREE.Object3D[] = [];
    if (withBike && cfg.bike) {
      bikeGroup = new THREE.Group();
      bikeGroup.scale.setScalar(RIG_SCALE);
      const bikeGltf = lib.getModel(cfg.bike);
      if (bikeGltf) {
        const bike = bikeGltf.scene.clone(true);
        bike.rotation.y = Math.PI;
        bike.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          this.tuneMaterial(m.material);
          if (o.name === 'SirenBlue') this.registerSiren(m, 'blue');
          if (o.name === 'SirenRed') this.registerSiren(m, 'red');
        });
        for (const w of ['WheelFront', 'WheelRear']) {
          const wheel = bike.getObjectByName(w);
          if (wheel) wheels.push(wheel);
        }
        bikeGroup.add(bike);
      }
      // Bóng tròn dưới gầm xe để xe "dính" mặt đường
      const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(0.6, 16),
        new THREE.MeshBasicMaterial({ color: 0x050814, transparent: true, opacity: 0.45, depthWrite: false }),
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.scale.set(0.7, 1.15, 1);
      shadow.position.y = 0.012;
      bikeGroup.add(shadow);

      // Clip Ride đặt hông cáo thấp hơn mặt yên ~0,28 m → nâng lên và lùi về sau yên (xe đã quay 180° nên +Z là đuôi xe)
      foxGroup.position.set(0, SEAT_LIFT, SEAT_BACK);
      bikeGroup.add(foxGroup);
      root.add(bikeGroup);
      controller?.play('ride_idle');
    } else {
      foxGroup.scale.setScalar(RIG_SCALE);
      root.add(foxGroup);
      controller?.play('stand_idle');
    }

    return { root, foxGroup, bikeGroup, wheels, jacketProp, controller, role };
  }

  /** Quay bánh xe theo quãng đường thực (m/s) */
  static spinWheels(inst: CharacterInstance, speed: number, dt: number): void {
    const angle = (speed * dt) / (WHEEL_RADIUS * RIG_SCALE);
    // Xe đã xoay 180° nên trục X cục bộ ngược chiều → cộng góc để bánh lăn về phía trước
    for (const w of inst.wheels) w.rotation.x += angle;
  }

  /** Đèn còi xanh-đỏ của xe công an nhấp nháy luân phiên (gọi 1 lần mỗi khung hình) */
  static tickSirens(time: number): void {
    const phase = Math.floor(time * 6) % 2 === 0;
    for (const m of this.sirenMats.blue) (m as THREE.MeshStandardMaterial).emissiveIntensity = phase ? 3 : 0.1;
    for (const m of this.sirenMats.red) (m as THREE.MeshStandardMaterial).emissiveIntensity = phase ? 0.1 : 3;
  }

  private static registerSiren(mesh: THREE.Mesh, color: 'blue' | 'red'): void {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      if (!std.isMeshStandardMaterial || this.sirenMats[color].includes(std)) continue;
      std.emissive = new THREE.Color(color === 'blue' ? 0x2b6bff : 0xff2a2a);
      std.toneMapped = false;
      this.sirenMats[color].push(std);
    }
  }

  /**
   * Cảnh đêm không có environment map: kim loại (crôm) sẽ đen kịt → giảm metalness
   * để phần xe vẫn nhận ánh sáng đèn đường. Material dùng chung giữa các bản sao nên chỉ chỉnh 1 lần.
   */
  private static tuneMaterial(material: THREE.Material | THREE.Material[]): void {
    const mats = Array.isArray(material) ? material : [material];
    for (const m of mats) {
      if (this.tunedMaterials.has(m)) continue;
      this.tunedMaterials.add(m);
      const std = m as THREE.MeshStandardMaterial;
      if (std.isMeshStandardMaterial) {
        std.metalness = Math.min(std.metalness, 0.3);
        std.roughness = Math.max(std.roughness, 0.45);
      }
    }
  }

  private static attachProps(props: string[], foxGroup: THREE.Object3D): THREE.Object3D | null {
    // GLTFLoader bỏ dấu "." trong tên xương (chest giữ nguyên)
    const chest = foxGroup.getObjectByName('chest') ?? foxGroup;
    let jacketRef: THREE.Object3D | null = null;
    for (const prop of props) {
      if (prop === 'jacket_jean') {
        // Áo khoác jean ngụy trang cho cảnh mở đầu (lột ra lộ quân phục)
        const jacket = new THREE.Mesh(
          new THREE.CylinderGeometry(0.17, 0.19, 0.3, 12),
          new THREE.MeshLambertMaterial({ color: 0x2b4c7e }),
        );
        jacket.position.set(0, 0.04, 0);
        chest.add(jacket);
        jacketRef = jacket;
      }
    }
    return jacketRef;
  }

  private static createFallbackFox(): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.3), new THREE.MeshLambertMaterial({ color: 0x4c6b43 }));
    body.position.y = 0.55;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), new THREE.MeshLambertMaterial({ color: 0xe67e22 }));
    head.position.y = 0.95;
    g.add(body, head);
    return g;
  }
}
