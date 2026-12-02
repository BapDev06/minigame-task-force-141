import * as THREE from 'three';

/**
 * Quầng sáng giả (sprite cộng sáng) cho đèn xe, đèn rào, đèn nháy: rẻ hơn đèn động rất nhiều.
 * Dùng chung 1 texture tròn mờ dần; material cache theo màu.
 */
let glowTex: THREE.CanvasTexture | null = null;
const mats = new Map<number, THREE.SpriteMaterial>();

function texture(): THREE.CanvasTexture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

export function glowMaterial(color: number, opacity = 0.75): THREE.SpriteMaterial {
  const key = color * 1000 + Math.round(opacity * 100);
  let m = mats.get(key);
  if (!m) {
    m = new THREE.SpriteMaterial({
      map: texture(),
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    mats.set(key, m);
  }
  return m;
}

/** Tạo 1 quầng sáng tại vị trí cho trước (kích thước theo mét) */
export function glowSprite(color: number, size: number, x: number, y: number, z: number, opacity = 0.75): THREE.Sprite {
  const s = new THREE.Sprite(glowMaterial(color, opacity));
  s.scale.set(size, size, 1);
  s.position.set(x, y, z);
  s.userData.shared = true; // dùng chung material/texture
  return s;
}
