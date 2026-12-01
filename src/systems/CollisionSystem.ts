import { COLLISION } from '../config';
import type { EventBus } from '../core/EventBus';
import type { Obstacle } from '../entities/Obstacle';
import type { Pickup } from '../entities/Pickup';
import type { Player } from '../entities/Player';

export interface CollisionOptions {
  /** Bật bất tử (buff CSGT / khiên bất tử / phím G debug) */
  invincible: boolean;
}

/**
 * Hệ thống kiểm tra va chạm AABB:
 * - Player vs Obstacle (vấp là thua)
 * - Near-miss khi vượt sát vật cản ở làn kề trong 0,2s
 * - Player vs Pickup (nhặt tiền rơi)
 */
export class CollisionSystem {
  private readonly events: EventBus;

  constructor(events: EventBus) {
    this.events = events;
  }

  /**
   * Kiểm tra va chạm vật cản & Near-miss. Trả về true nếu người chơi vừa va chạm.
   */
  update(
    player: Player,
    obstacles: readonly Obstacle[],
    speed: number,
    options: CollisionOptions,
  ): boolean {
    const nearMissWindowMeters = speed * COLLISION.NEAR_MISS_TIME_WINDOW;

    for (const obs of obstacles) {
      if (!obs.active) continue;

      const dz = player.z - obs.worldZ;
      if (Math.abs(dz) > obs.spec.length + nearMissWindowMeters + 4) {
        continue;
      }

      if (!options.invincible && player.hitbox.intersectsBox(obs.hitbox)) {
        this.events.emit('player:crash', {
          obstacleType: obs.type,
          z: player.z,
        });
        return true;
      }

      if (!obs.nearMissChecked) {
        const halfLen = obs.spec.length / 2;
        const passedFrontEdge =
          player.z <= obs.worldZ - halfLen &&
          player.z >= obs.worldZ - halfLen - nearMissWindowMeters;

        if (passedFrontEdge) {
          let minLaneDiff = Infinity;
          for (const ln of obs.lanes) {
            const diff = Math.abs(player.lane - ln);
            if (diff < minLaneDiff) minLaneDiff = diff;
          }

          if (minLaneDiff === 1) {
            obs.nearMissChecked = true;
            this.events.emit('score:nearMiss', {
              obstacleType: obs.type,
              z: player.z,
            });
          } else {
            obs.nearMissChecked = true;
          }
        }
      }
    }

    return false;
  }

  /** Kiểm tra nhặt tiền rơi (hitbox tiền rộng hơn vật cản để dễ thu) */
  checkPickups(player: Player, pickups: readonly Pickup[]): void {
    for (const pickup of pickups) {
      if (!pickup.active) continue;
      if (Math.abs(player.z - pickup.worldZ) > 3.5) continue;

      if (player.hitbox.intersectsBox(pickup.hitbox)) {
        pickup.deactivate();
        this.events.emit('money:collect', {
          kind: pickup.kind,
          amount: pickup.amount,
          z: pickup.worldZ,
        });
      }
    }
  }
}
