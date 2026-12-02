import * as THREE from 'three';
import { OUTLINE } from '../config';

/**
 * Viền phát sáng quanh vật thể bằng kỹ thuật "inverted hull":
 * mỗi mesh có thêm 1 bản sao dùng chung geometry, vẽ mặt sau và phình theo pháp tuyến.
 * Không cần hậu kỳ nên chạy được cả ở mức đồ họa Thấp.
 * - Đỏ: đồ nguy hiểm (thùng phuy, bom, phóng lợn, két bia)
 * - Xanh lá: vật phẩm buff
 */
const materials = new Map<string, THREE.MeshBasicMaterial>();
const pulseUniform = { value: 1 };

function outlineMaterial(color: number, thickness: number): THREE.MeshBasicMaterial {
  const key = `${color}:${thickness}`;
  let mat = materials.get(key);
  if (mat) return mat;
  mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
    transparent: true,
    opacity: OUTLINE.OPACITY,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uThickness = { value: thickness };
    shader.uniforms.uPulse = pulseUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uThickness;\nuniform float uPulse;')
      // Phình đỉnh theo pháp tuyến (độ dày nhịp theo uPulse)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * uThickness * uPulse;');
  };
  mat.customProgramCacheKey = () => `outline-${thickness}`;
  materials.set(key, mat);
  return mat;
}

/**
 * Thêm viền cho toàn bộ mesh trong `root` (bỏ qua sprite, skinned mesh, vật tự phát sáng / trong suốt).
 * Gọi 1 lần sau khi dựng hình; viền dùng chung geometry nên không cần dispose riêng.
 */
export function addOutline(root: THREE.Object3D, color: number, thickness: number = OUTLINE.THICKNESS): void {
  const targets: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || m.userData.isOutline) return;
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    if (!mat || mat.transparent || (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial) return;
    if (!m.geometry.attributes.normal) return;
    targets.push(m);
  });
  const mat = outlineMaterial(color, thickness);
  for (const m of targets) {
    const hull = new THREE.Mesh(m.geometry, mat);
    hull.userData.isOutline = true;
    hull.userData.shared = true; // dùng chung geometry, không dispose
    hull.renderOrder = -1;
    m.add(hull);
  }
}

/** Nhịp phát sáng chung của mọi viền (gọi mỗi khung hình) */
export function updateOutlines(time: number): void {
  pulseUniform.value = 1 + Math.sin(time * OUTLINE.PULSE_SPEED) * 0.35;
}
