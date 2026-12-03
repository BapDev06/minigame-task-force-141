import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * "Xuất tĩnh" các khối dựng bằng code: gộp nhiều mesh nhỏ cùng vật liệu thành 1 mesh
 * (1 lần lúc dựng) → giảm mạnh số lệnh vẽ (draw call), nguyên nhân chính gây giật trên điện thoại.
 * Hình dạng, màu, texture giữ nguyên; chỉ không di chuyển riêng từng mảnh được nữa.
 *
 * Bỏ qua (giữ nguyên để còn điều khiển được): mesh có tên (nơi khác tìm theo tên), mesh có con,
 * SkinnedMesh / InstancedMesh, mesh nhiều vật liệu, vật trong danh sách `keep` (đèn nháy, bánh xe...),
 * và nhánh đánh dấu userData.noBake / userData.shared.
 */
export function bakeStatic(root: THREE.Object3D, keep: Iterable<THREE.Object3D> = []): number {
  const keepSet = new Set(keep);
  let removed = 0;
  const groups: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh && !keepSet.has(o) && !o.userData.noBake && !o.userData.shared) groups.push(o);
  });
  for (const parent of groups) removed += bakeChildren(parent, keepSet);
  return removed;
}

function bakeable(o: THREE.Object3D, keep: Set<THREE.Object3D>): o is THREE.Mesh {
  const m = o as THREE.Mesh;
  if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || (m as THREE.InstancedMesh).isInstancedMesh) return false;
  if (o.name || o.children.length > 0 || keep.has(o) || o.userData.noBake || o.userData.shared) return false;
  if (Array.isArray(m.material) || !o.visible) return false;
  return true;
}

/** Khoá gộp: cùng vật liệu, cùng bộ thuộc tính, cùng kiểu index, cùng cờ bóng */
function keyOf(m: THREE.Mesh): string {
  const geo = m.geometry;
  const attrs = Object.keys(geo.attributes).sort().join(',');
  return `${(m.material as THREE.Material).uuid}|${attrs}|${geo.index ? 1 : 0}|${m.castShadow ? 1 : 0}${m.receiveShadow ? 1 : 0}|${m.renderOrder}|${geo.morphAttributes.position ? 1 : 0}`;
}

function bakeChildren(parent: THREE.Object3D, keep: Set<THREE.Object3D>): number {
  const buckets = new Map<string, THREE.Mesh[]>();
  for (const c of parent.children) {
    if (!bakeable(c, keep)) continue;
    const k = keyOf(c);
    const list = buckets.get(k);
    if (list) list.push(c);
    else buckets.set(k, [c]);
  }
  let removed = 0;
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const geos: THREE.BufferGeometry[] = [];
    for (const m of list) {
      m.updateMatrix();
      const g = m.geometry.clone();
      g.applyMatrix4(m.matrix);
      // Bỏ nhóm vật liệu (mesh 1 vật liệu) để gộp gọn
      g.clearGroups();
      geos.push(g);
    }
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const first = list[0];
    const out = new THREE.Mesh(merged, first.material);
    out.castShadow = first.castShadow;
    out.receiveShadow = first.receiveShadow;
    out.renderOrder = first.renderOrder;
    out.frustumCulled = first.frustumCulled;
    for (const m of list) parent.remove(m);
    parent.add(out);
    removed += list.length - 1;
  }
  return removed;
}
