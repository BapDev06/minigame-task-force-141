import * as THREE from 'three';

/**
 * "Đèn tĩnh" cho vật cản ban đêm: cho vật liệu tự phát sáng nhẹ theo chính màu / texture của nó,
 * nhìn rõ ở chỗ tối mà không tốn đèn động (không thêm PointLight, không tính bóng).
 * Chỉ áp cho vật liệu dựng bằng code (Lambert / Phong); bỏ qua model GLB (vật liệu dùng chung nhiều nơi).
 * Ban ngày DayNightSystem tự giảm emissiveIntensity theo hệ số.
 */
export function addSelfLight(root: THREE.Object3D, intensity: number): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (o as THREE.SkinnedMesh).isSkinnedMesh) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of list) {
      if (!(m instanceof THREE.MeshLambertMaterial) && !(m instanceof THREE.MeshPhongMaterial)) continue;
      if (m.userData.selfLit) continue;
      m.userData.selfLit = true;
      // Đã có phát sáng riêng (đèn, biển phản quang) thì giữ nguyên
      if (m.emissive.r + m.emissive.g + m.emissive.b > 0.01) continue;
      if (m.map) {
        m.emissive.set(0xffffff);
        m.emissiveMap = m.map;
        m.needsUpdate = true;
      } else {
        m.emissive.copy(m.color);
      }
      m.emissiveIntensity = intensity;
    }
  });
}
