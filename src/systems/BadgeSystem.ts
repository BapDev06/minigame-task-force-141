import * as THREE from 'three';
import { EASTER_EGG } from '../config';
import type { Obstacle } from '../entities/Obstacle';
import type { Player } from '../entities/Player';
import { drawOuLogo } from '../entities/OuLogo';
import { LaneSystem, type LaneIndex } from '../world/LaneSystem';

export interface BadgeFrame {
  /** false: pha không di chuyển được (Casual Phase 3) → ẩn huy hiệu đang có, không sinh mới */
  allowed: boolean;
  /** Giây chơi đã trôi (không tính cutscene) */
  elapsed: number;
  player: Player;
  speed: number;
  obstacles: readonly Obstacle[];
  groundAt: (x: number, z: number) => number;
}

/** Đồng huy hiệu: mặt trắng in logo OU, viền vàng; xoay tròn + nhấp nhô */
function makeBadgeMesh(): THREE.Group {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(128, 128, 120, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 14;
    g.strokeStyle = '#e8b520';
    g.stroke();
    drawOuLogo(g, 128, 132, 190, () => {
      tex.needsUpdate = true;
    });
  }
  const face = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  const rim = new THREE.MeshStandardMaterial({ color: 0xf5c542, emissive: 0x8a6400, metalness: 0.6, roughness: 0.3 });
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 28), [rim, face, face]);
  coin.rotation.x = Math.PI / 2;
  // Mặt trên/dưới của trụ quay ra trước/sau → xoay map cho logo đứng thẳng
  tex.center.set(0.5, 0.5);
  tex.rotation = Math.PI;
  const group = new THREE.Group();
  group.add(coin);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ color: 0x7fb4ff, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  halo.scale.setScalar(1.5);
  group.add(halo);
  group.visible = false;
  return group;
}

/**
 * Easter egg huy hiệu Trường ĐH Mở (chỉ chế độ Thường):
 * mỗi ván rải 5 huy hiệu theo mốc thời gian, đặt ở làn trống phía trước (có cái treo cao phải nhảy).
 * Gom đủ 5 trong 1 ván → Game bật mưa ngập + cảnh kết ĐH Mở cơ sở Nhà Bè.
 */
export class BadgeSystem {
  private readonly mesh = makeBadgeMesh();
  private readonly hudEl: HTMLDivElement;
  private enabled = false;
  private nextIndex = 0;
  private collected = 0;
  private active = false;
  private time = 0;

  constructor(scene: THREE.Scene, hudParent: HTMLElement) {
    scene.add(this.mesh);
    this.hudEl = document.createElement('div');
    this.hudEl.className = 'ou-badges hidden';
    hudParent.appendChild(this.hudEl);
  }

  get count(): number {
    return this.collected;
  }

  get complete(): boolean {
    return this.collected >= EASTER_EGG.BADGE_TIMES.length;
  }

  /** Bắt đầu ván: enabled = chế độ Thường (không phải hướng dẫn) */
  reset(enabled: boolean): void {
    this.enabled = enabled;
    this.nextIndex = 0;
    this.collected = 0;
    this.active = false;
    this.mesh.visible = false;
    this.renderHud(false);
  }

  /** Trả 'collected' khi vừa nhặt 1 huy hiệu, 'complete' khi vừa đủ bộ */
  update(dt: number, f: BadgeFrame): 'collected' | 'complete' | null {
    if (!this.enabled) return null;
    if (!f.allowed) {
      this.active = false;
      this.mesh.visible = false;
      return null;
    }
    this.time += dt;
    const times = EASTER_EGG.BADGE_TIMES;
    if (!this.active && this.nextIndex < times.length && f.elapsed >= times[this.nextIndex]) this.trySpawn(f);
    if (!this.active) return null;

    const m = this.mesh;
    m.children[0].rotation.z = this.time * 3;
    const p = f.player;
    const baseY = m.userData.baseY as number;
    m.position.y = baseY + Math.sin(this.time * 3) * 0.1;
    const dx = Math.abs(p.x - m.position.x);
    const dz = Math.abs(p.z - m.position.z);
    const dy = m.position.y - p.y;
    if (dx < 0.9 && dz < EASTER_EGG.PICK_RADIUS && dy > 0.1 && dy < 1.9) {
      this.active = false;
      m.visible = false;
      this.collected += 1;
      this.renderHud(true);
      return this.complete ? 'complete' : 'collected';
    }
    // Lỡ mất (đã ra sau lưng)
    if (m.position.z > p.z + 4) {
      this.active = false;
      m.visible = false;
    }
    return null;
  }

  /** Vị trí huy hiệu (để tạo hiệu ứng khi nhặt) */
  get position(): THREE.Vector3 {
    return this.mesh.position;
  }

  private trySpawn(f: BadgeFrame): void {
    const z = f.player.z - Math.max(14, f.speed) * EASTER_EGG.BADGE_AHEAD_SEC;
    // Ưu tiên làn khác làn đang chạy cho "khó nhằn"
    const lanes = ([0, 1, 2] as LaneIndex[]).sort(() => Math.random() - 0.5).sort((a, b) => Number(a === f.player.lane) - Number(b === f.player.lane));
    for (const lane of lanes) {
      const x = LaneSystem.laneToX(lane);
      const blocked = f.obstacles.some((o) => o.active && o.lanes.includes(lane) && Math.abs(o.worldZ - z) < 7);
      const ground = f.groundAt(x, z);
      if (blocked && ground < 1.5) continue;
      const high = ground < 0.5 && Math.random() < EASTER_EGG.HIGH_CHANCE;
      this.mesh.userData.baseY = ground + (high ? EASTER_EGG.HIGH_Y : EASTER_EGG.GROUND_Y);
      this.mesh.position.set(x, this.mesh.userData.baseY as number, z);
      this.mesh.visible = true;
      this.active = true;
      this.nextIndex += 1;
      return;
    }
    // Cả 3 làn đều vướng: thử lại khung sau
  }

  private renderHud(pop: boolean): void {
    const total = EASTER_EGG.BADGE_TIMES.length;
    let html = '';
    for (let i = 0; i < total; i++) html += `<span class="ou-badge${i < this.collected ? ' on' : ''}"></span>`;
    this.hudEl.innerHTML = html;
    this.hudEl.classList.toggle('done', this.complete);
    this.hudEl.classList.toggle('hidden', this.collected === 0);
    if (pop) {
      this.hudEl.classList.remove('pop');
      void this.hudEl.offsetWidth;
      this.hudEl.classList.add('pop');
    }
  }
}
