import * as THREE from 'three';
import { isEmoting, startEmote, stopEmote, updateEmote } from '../characters/Emotes';
import { CROWD, ROAD, EMOTE } from '../config';
import { CharacterFactory, type CharacterInstance, type FoxRole } from '../characters/CharacterFactory';
import type { Rng } from '../core/Rng';
import type { Road } from './Road';

interface Walker {
  ch: CharacterInstance;
  z: number;
  side: -1 | 1;
  cheered: boolean;
  /** Người đi dạo dọc vỉa hè (còn lại đứng xem) */
  strolling: boolean;
}

const ROLES: readonly FoxRole[] = ['civilian', 'shopkeeper', 'vendor', 'mpc', 'civilian', 'shopkeeper'];
const IDLE_CLIPS = ['stand_idle', 'call', 'stand_idle', 'wave'] as const;

/**
 * Người dân trên vỉa hè hai bên đường (pool nhỏ, chỉ animate khi ở gần):
 * đứng xem, gọi điện, đi dạo; khi CSHS chạy ngang thì vẫy tay / cổ vũ.
 * Không có va chạm. Vắng người ở đường đê và vùng ngã tư / cầu vượt.
 */
export class RoadsideCrowd {
  readonly group = new THREE.Group();
  private readonly walkers: Walker[] = [];
  private inited = false;
  /** Số người được dùng (đồ họa thấp dùng ít hơn) */
  private activeCount: number = CROWD.COUNT;

  setActiveCount(n: number): void {
    this.activeCount = Math.max(0, Math.min(CROWD.COUNT, n));
    this.walkers.forEach((w, i) => {
      if (i >= this.activeCount) w.ch.root.visible = false;
    });
  }

  constructor(scene: THREE.Scene) {
    this.group.name = 'RoadsideCrowd';
    scene.add(this.group);
  }

  /** Gọi sau khi model GLB đã tải */
  init(): void {
    if (this.inited) return;
    this.inited = true;
    for (let i = 0; i < CROWD.COUNT; i++) {
      const ch = CharacterFactory.create(ROLES[i % ROLES.length], false);
      ch.root.visible = false;
      this.group.add(ch.root);
      this.walkers.push({ ch, z: 0, side: i % 2 === 0 ? -1 : 1, cheered: false, strolling: false });
    }
  }

  private place(w: Walker, z: number, road: Road, rng: Rng): void {
    w.z = z;
    w.cheered = false;
    w.side = rng.next() < 0.5 ? -1 : 1;
    w.strolling = rng.next() < 0.35;
    const biome = road.biomeAt(z);
    const hidden = biome === 'dyke' || biome === 'park' || biome === 'bason' || biome === 'thuthiem' || road.isClearAt(z);
    w.ch.root.visible = !hidden;
    const x = w.side * (ROAD.WIDTH / 2 + ROAD.CURB_WIDTH + 0.9 + rng.next() * 1.4);
    w.ch.root.position.set(x, ROAD.SIDEWALK_HEIGHT, z);
    if (w.strolling) {
      // Đi dọc vỉa hè về phía người chơi (+Z), mặt hướng theo chiều đi
      w.ch.root.rotation.y = Math.PI;
      w.ch.controller?.play('walk', { loop: true });
    } else {
      // Đứng quay mặt ra đường
      w.ch.root.rotation.y = w.side < 0 ? -Math.PI / 2 : Math.PI / 2;
      w.ch.controller?.play(IDLE_CLIPS[Math.floor(rng.next() * IDLE_CLIPS.length)], { loop: true });
    }
  }

  update(dt: number, playerZ: number, road: Road, rng: Rng): void {
    if (!this.inited) return;
    for (let i = 0; i < this.activeCount && i < this.walkers.length; i++) {
      const w = this.walkers[i];
      // Ra sau camera → đưa lên phía trước
      if (w.z > playerZ + CROWD.RECYCLE_BEHIND || w.z < playerZ - CROWD.SPAWN_MAX_AHEAD - 20) {
        this.place(w, playerZ - rng.range(CROWD.SPAWN_MIN_AHEAD, CROWD.SPAWN_MAX_AHEAD), road, rng);
      }
      if (!w.ch.root.visible) continue;
      if (w.strolling) {
        w.z += CROWD.WALK_SPEED * dt;
        w.ch.root.position.z = w.z;
      }
      const dist = w.z - playerZ;
      // Xe chạy ngang qua: vẫy tay / cổ vũ
      if (!w.cheered && dist > -CROWD.CHEER_DIST && dist < 4) {
        w.cheered = true;
        w.ch.root.rotation.y = w.side < 0 ? -Math.PI / 2 : Math.PI / 2;
        w.ch.controller?.play(rng.next() < 0.5 ? 'cheer' : 'wave', { loop: true });
      }
      if (Math.abs(dist) < CROWD.ANIMATE_DIST) {
        w.ch.controller?.update(dt, 0, 0);
        // Người đứng xem (chưa cổ vũ) thỉnh thoảng vuốt tóc 💁
        if (!w.strolling && !w.cheered) {
          if (!isEmoting(w.ch) && rng.next() < EMOTE.HAIR_FLIP_RATE * dt) startEmote(w.ch, 'hairFlip');
          updateEmote(w.ch, dt);
        } else if (isEmoting(w.ch)) stopEmote(w.ch);
      }
    }
  }

  reset(): void {
    for (const w of this.walkers) {
      w.ch.root.visible = false;
      w.z = 1e6; // buộc đặt lại ở lần update đầu
    }
  }

  dispose(): void {
    for (const w of this.walkers) w.ch.controller?.dispose();
    this.group.removeFromParent();
  }
}
