import * as THREE from 'three';
import type { CharacterInstance } from './CharacterFactory';

/**
 * Emote dựng bằng xoay xương (model cáo không có clip này): chạy SAU khi mixer cập nhật mỗi khung.
 * Xoay theo hướng thế giới (chĩa xương về phía mục tiêu) nên không phụ thuộc trục local của rig.
 * - hairFlip: vuốt tóc — 1 tay đưa lên đỉnh đầu rồi hất ra, đầu nghiêng; kèm emoji 💁 bay trên đầu.
 * - handsOnHead: 2 tay ôm đầu "WOW" (cảnh kết "ABSOLUTE CINEMA"); kèm emoji 🤯.
 */
export type EmoteKind = 'hairFlip' | 'handsOnHead';

interface EmoteState {
  kind: EmoteKind;
  t: number;
  /** Thời lượng (giây); Infinity = giữ tới khi stopEmote */
  dur: number;
  sprite: THREE.Sprite;
}

const DUR: Record<EmoteKind, number> = { hairFlip: 1.7, handsOnHead: Infinity };
const EMOJI: Record<EmoteKind, string> = { hairFlip: '💁', handsOnHead: '🤯' };

const states = new WeakMap<CharacterInstance, EmoteState>();
const emojiMats = new Map<string, THREE.SpriteMaterial>();

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const side = new THREE.Vector3();
const fwd = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const qd = new THREE.Quaternion();
const ident = new THREE.Quaternion();

function emojiMaterial(e: string): THREE.SpriteMaterial {
  let m = emojiMats.get(e);
  if (m) return m;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    g.font = '96px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(e, 64, 70);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
  emojiMats.set(e, m);
  return m;
}

export function isEmoting(ch: CharacterInstance): boolean {
  return states.has(ch);
}

export function startEmote(ch: CharacterInstance, kind: EmoteKind): void {
  stopEmote(ch);
  const sprite = new THREE.Sprite(emojiMaterial(EMOJI[kind]));
  sprite.userData.shared = true;
  sprite.scale.setScalar(0.55);
  sprite.position.set(0, 2.45, 0);
  sprite.renderOrder = 5;
  ch.root.add(sprite);
  states.set(ch, { kind, t: 0, dur: DUR[kind], sprite });
}

export function stopEmote(ch: CharacterInstance): void {
  const s = states.get(ch);
  if (!s) return;
  s.sprite.removeFromParent();
  states.delete(ch);
}

/** Xoay xương `bone` để hướng (bone → child) trùng `dir` (thế giới), trộn theo w (0..1) */
function aim(bone: THREE.Object3D, child: THREE.Object3D, dir: THREE.Vector3, w: number): void {
  if (!bone.parent || w <= 0) return;
  bone.getWorldPosition(v1);
  child.getWorldPosition(v2);
  const cur = v2.sub(v1);
  if (cur.lengthSq() < 1e-8) return;
  cur.normalize();
  qd.setFromUnitVectors(cur, dir);
  qd.slerpQuaternions(ident, qd, w);
  bone.getWorldQuaternion(q1);
  q1.premultiply(qd);
  bone.parent.getWorldQuaternion(q2).invert();
  bone.quaternion.copy(q2.multiply(q1));
  bone.updateMatrixWorld(true);
}

/** Nghiêng xương quanh trục thế giới */
function tilt(bone: THREE.Object3D, axis: THREE.Vector3, angle: number): void {
  if (!bone.parent) return;
  bone.getWorldQuaternion(q1);
  qd.setFromAxisAngle(axis, angle);
  q1.premultiply(qd);
  bone.parent.getWorldQuaternion(q2).invert();
  bone.quaternion.copy(q2.multiply(q1));
  bone.updateMatrixWorld(true);
}

interface Rig {
  chest: THREE.Object3D;
  head: THREE.Object3D;
  arms: Record<'L' | 'R', { upper: THREE.Object3D; fore: THREE.Object3D; hand: THREE.Object3D } | null>;
}
const rigs = new WeakMap<CharacterInstance, Rig | null>();

function rigOf(ch: CharacterInstance): Rig | null {
  if (rigs.has(ch)) return rigs.get(ch) ?? null;
  const f = ch.foxGroup;
  const get = (n: string): THREE.Object3D | undefined => f.getObjectByName(n);
  const arm = (s: 'L' | 'R'): Rig['arms']['L'] => {
    const upper = get(`upper_arm.${s}`);
    const fore = get(`forearm.${s}`);
    const hand = get(`hand.${s}`);
    return upper && fore && hand ? { upper, fore, hand } : null;
  };
  const chest = get('chest');
  const head = get('head');
  const rig = chest && head ? { chest, head, arms: { L: arm('L'), R: arm('R') } } : null;
  rigs.set(ch, rig);
  return rig;
}

/** Gọi sau controller.update mỗi khung; trả false khi emote đã xong (hoặc không có) */
export function updateEmote(ch: CharacterInstance, dt: number): boolean {
  const s = states.get(ch);
  if (!s) return false;
  s.t += dt;
  // Emoji nhấp nhô
  s.sprite.position.y = 2.45 + Math.sin(s.t * 6) * 0.06;
  if (s.t >= s.dur) {
    stopEmote(ch);
    return false;
  }
  const rig = rigOf(ch);
  if (!rig) return true;
  ch.root.updateMatrixWorld(true);
  const chestPos = rig.chest.getWorldPosition(new THREE.Vector3());
  const headPos = rig.head.getWorldPosition(new THREE.Vector3());
  const scale = Math.max(0.3, headPos.y - chestPos.y);

  const armPose = (key: 'L' | 'R', upperDir: THREE.Vector3, handTarget: THREE.Vector3, w: number): void => {
    const a = rig.arms[key];
    if (!a) return;
    aim(a.upper, a.fore, upperDir, w);
    a.fore.getWorldPosition(v3);
    aim(a.fore, a.hand, v1.copy(handTarget).sub(v3).normalize(), w);
  };
  const sideOf = (key: 'L' | 'R'): THREE.Vector3 => {
    const a = rig.arms[key];
    if (!a) return side.set(0, 0, 0);
    a.upper.getWorldPosition(side).sub(chestPos);
    side.y = 0;
    return side.lengthSq() > 1e-6 ? side.normalize() : side.set(key === 'L' ? 1 : -1, 0, 0);
  };

  if (s.kind === 'handsOnHead') {
    const w = Math.min(1, s.t / 0.3);
    const top = headPos.clone().addScaledVector(up, scale * 0.45);
    for (const key of ['L', 'R'] as const) {
      const sd = sideOf(key).clone();
      armPose(key, sd.clone().multiplyScalar(0.75).addScaledVector(up, 0.66).normalize(), top.clone().addScaledVector(sd, scale * 0.12), w);
    }
    // Ngửa đầu nhẹ kiểu "wow"
    fwd.crossVectors(sideOf('L'), up).normalize();
    tilt(rig.head, sideOf('L'), Math.sin(Math.min(1, s.t / 0.3) * Math.PI * 0.5) * -0.25);
    return true;
  }

  // hairFlip: lên (0–35%) → giữ vuốt (35–70%) → hất ra & hạ (70–100%)
  const p = s.t / s.dur;
  const w = p < 0.15 ? p / 0.15 : p > 0.85 ? (1 - p) / 0.15 : 1;
  const sd = sideOf('R').clone();
  const sweep = p < 0.35 ? 0 : Math.min(1, (p - 0.35) / 0.5);
  const target = headPos.clone().addScaledVector(up, scale * (0.35 - sweep * 0.15)).addScaledVector(sd, scale * (0.1 + sweep * 0.55));
  armPose('R', sd.clone().multiplyScalar(0.55).addScaledVector(up, 0.8).normalize(), target, w);
  fwd.crossVectors(sd, up).normalize();
  tilt(rig.head, fwd, -Math.sin(sweep * Math.PI) * 0.35 * w);
  return true;
}

/**
 * NPC rảnh rỗi thỉnh thoảng vuốt tóc (gọi sau khi đã cập nhật hoạt ảnh của danh sách này).
 * ratePerSec: xác suất bắt đầu mỗi giây cho mỗi người.
 */
export function tickIdleEmotes(chars: readonly CharacterInstance[], dt: number, ratePerSec: number): void {
  for (const ch of chars) {
    if (!ch.root.visible) {
      if (states.has(ch)) stopEmote(ch);
      continue;
    }
    if (!states.has(ch) && Math.random() < ratePerSec * dt) startEmote(ch, 'hairFlip');
    updateEmote(ch, dt);
  }
}
