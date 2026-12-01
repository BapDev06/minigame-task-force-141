import { COLLISION } from '../config';
import type { EventBus } from '../core/EventBus';
import type { Obstacle } from '../entities/Obstacle';
import type { Player } from '../entities/Player';

export interface CollisionOptions {
  /** Bật bất tử (buff CSGT / khiên bất tử / phím G debug) */
  invincible: boolean;
}

/**
 * Hệ thống kiểm tra va chạm AABB giữa người chơi và vật cản,
 * đồng thời phát hiện Near-miss khi vượt sát vật cản ở làn kề trong cửa sổ 0,2s.
 */
export class CollisionSystem {
  private readonly events: EventBus;

  constructor(events: EventBus) {
    this.events = events;
  }

  /**
   * Trả về true nếu người chơi vừa va chạm và thua.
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

      // Bỏ qua nhanh các vật cản nằm quá xa theo trục Z
      const dz = player.z - obs.worldZ;
      if (Math.abs(dz) > obs.spec.length + nearMissWindowMeters + 4) {
        continue;
      }

      // 1. Kiểm tra va chạm AABB (hitbox vật cản đã thu nhỏ 10% so với mesh)
      if (!options.invincible && player.hitbox.intersectsBox(obs.hitbox)) {
        this.events.emit('player:crash', {
          obstacleType: obs.type,
          z: player.z,
        });
        return true;
      }

      // 2. Kiểm tra Near-miss: đi ngang qua vật cản ở làn kề trong khoảng 0,2s mà không chạm
      if (!obs.nearMissChecked) {
        const halfLen = obs.spec.length / 2;
        // Người chơi chạy về phía -Z nên khi vừa vượt qua mặt trước vật cản:
        // player.z nằm trong khoảng [obs.worldZ - halfLen - window, obs.worldZ - halfLen]
        // hoặc đang đi song song sát cạnh vật cản
        const passedFrontEdge =
          player.z <= obs.worldZ - halfLen &&
          player.z >= obs.worldZ - halfLen - nearMissWindowMeters;

        if (passedFrontEdge) {
          let minLaneDiff = Infinity;
          for (const ln of obs.lanes) {
            const diff = Math.abs(player.lane - ln);
            if (diff < minLaneDiff) minLaneDiff = diff;
          }

          // Làn kề: cách đúng 1 làn và không nằm trong cùng làn vật cản
          if (minLaneDiff === 1) {
            obs.nearMissChecked = true;
            this.events.emit('score:nearMiss', {
              obstacleType: obs.type,
              z: player.z,
            });
          } else {
            // Đã vượt qua vật cản không ở làn kề → không cần xét lại
            obs.nearMissChecked = true;
          }
        }
      }
    }

    return false;
  }
}
