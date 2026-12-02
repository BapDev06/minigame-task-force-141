import * as THREE from 'three';
import { HAZARD } from '../config';
import { LaneSystem, type LaneIndex } from '../world/LaneSystem';

export type HazardKind = 'jump' | 'duck' | 'lane';

const STYLE: Record<HazardKind, { fill: string; stroke: string; label: string }> = {
  jump: { fill: '#f5d90a', stroke: '#111318', label: 'NHẢY' },
  duck: { fill: '#29e3f0', stroke: '#0b1020', label: 'CHUI' },
  lane: { fill: '#e23b2e', stroke: '#f5d90a', label: 'NÉ' },
};

/** Vẽ biển cảnh báo: tam giác + mũi tên (nhảy ↑ / chui ↓ / né !) + chữ */
function drawSign(kind: HazardKind): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 160;
  const g = c.getContext('2d');
  if (g) {
    const st = STYLE[kind];
    g.beginPath();
    g.moveTo(64, 6);
    g.lineTo(122, 110);
    g.lineTo(6, 110);
    g.closePath();
    g.lineJoin = 'round';
    g.lineWidth = 10;
    g.fillStyle = st.fill;
    g.strokeStyle = st.stroke;
    g.fill();
    g.stroke();
    g.fillStyle = st.stroke;
    g.strokeStyle = st.stroke;
    g.lineWidth = 12;
    g.lineCap = 'round';
    if (kind === 'lane') {
      g.font = 'bold 72px "Anton SC", Impact, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('!', 64, 72);
    } else {
      // Mũi tên lên (nhảy) hoặc xuống (chui)
      const up = kind === 'jump';
      const tipY = up ? 38 : 96;
      const tailY = up ? 96 : 40;
      g.beginPath();
      g.moveTo(64, tailY);
      g.lineTo(64, tipY);
      g.stroke();
      g.beginPath();
      g.moveTo(40, tipY + (up ? 22 : -22));
      g.lineTo(64, tipY);
      g.lineTo(88, tipY + (up ? 22 : -22));
      g.stroke();
    }
    // Chữ dưới biển
    g.font = 'bold 34px "Anton SC", Impact, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 6;
    g.strokeStyle = '#0b1020';
    g.strokeText(st.label, 64, 138);
    g.fillStyle = st.fill;
    g.fillText(st.label, 64, 138);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Cảnh báo chiêu của cướp: biển nháy trên làn sắp bị tấn công, cho biết cách né
 * (mũi tên lên = NHẢY, xuống = CHUI, ! = NÉ LÀN). Không có banner chữ giữa màn hình.
 */
export class HazardWarning {
  private readonly sprites: THREE.Sprite[] = [];
  private readonly timers = [0, 0, 0];
  private readonly kinds: HazardKind[] = ['lane', 'lane', 'lane'];
  private readonly materials: Record<HazardKind, THREE.SpriteMaterial>;
  private readonly textures: THREE.Texture[] = [];

  constructor(scene: THREE.Scene) {
    const make = (k: HazardKind): THREE.SpriteMaterial => {
      const tex = drawSign(k);
      this.textures.push(tex);
      return new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    };
    this.materials = { jump: make('jump'), duck: make('duck'), lane: make('lane') };
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Sprite(this.materials.lane);
      s.scale.set(1.3, 1.62, 1);
      s.visible = false;
      s.renderOrder = 10;
      scene.add(s);
      this.sprites.push(s);
    }
  }

  show(lanes: readonly LaneIndex[], kind: HazardKind): void {
    for (const l of lanes) {
      this.timers[l] = HAZARD.BLINK_COUNT * HAZARD.BLINK_PERIOD;
      this.kinds[l] = kind;
      this.sprites[l].material = this.materials[kind];
    }
  }

  clear(): void {
    for (let i = 0; i < 3; i++) {
      this.timers[i] = 0;
      this.sprites[i].visible = false;
    }
  }

  update(dt: number, playerZ: number, playerY: number): void {
    for (let i = 0; i < 3; i++) {
      const s = this.sprites[i];
      if (this.timers[i] <= 0) {
        s.visible = false;
        continue;
      }
      this.timers[i] = Math.max(0, this.timers[i] - dt);
      const elapsed = HAZARD.BLINK_COUNT * HAZARD.BLINK_PERIOD - this.timers[i];
      s.visible = elapsed % HAZARD.BLINK_PERIOD < HAZARD.BLINK_PERIOD * 0.65;
      s.position.set(LaneSystem.laneToX(i as LaneIndex), 2.2 + playerY * 0.8, playerZ - HAZARD.AHEAD);
    }
  }

  dispose(): void {
    for (const s of this.sprites) s.removeFromParent();
    for (const m of Object.values(this.materials)) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}
