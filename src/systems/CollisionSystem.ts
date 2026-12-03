import { COLLISION, PLAYER, type ObstacleType } from '../config';
import type { EventBus } from '../core/EventBus';
import type { BuffPickup } from '../entities/BuffPickup';
import type { Obstacle } from '../entities/Obstacle';
import type { Pickup } from '../entities/Pickup';
import type { Player } from '../entities/Player';

export interface CollisionOptions {
  /** Bật bất tử (CSGT 5s + 1s chuyển tiếp, 1,5s sau vỡ khiên, hoặc phím G debug) */
  invincible: boolean;
  /** Thử dùng Khiên CSCĐ đỡ 1 lần va chạm; trả về true nếu đã đỡ thành công */
  tryAbsorbCrash?: (obstacleType: ObstacleType) => boolean;
}

/**
 * Hệ thống kiểm tra va chạm AABB:
 * - Player vs Obstacle (vấp là thua; ngoại lệ: bất tử hoặc Khiên CSCĐ đỡ 1 lần)
 * - Near-miss khi vượt sát vật cản ở làn kề trong 0,2s
 * - Player vs Pickup (nhặt tiền rơi) & BuffPickup (nhặt 3 buff)
 */
export class CollisionSystem {
  private readonly events: EventBus;

  constructor(events: EventBus) {
    this.events = events;
  }

  /**
   * Kiểm tra va chạm vật cản & Near-miss. Trả về true nếu người chơi vừa va chạm và thua.
   */
  update(
    player: Player,
    obstacles: readonly Obstacle[],
    speed: number,
    options: CollisionOptions,
  ): boolean {
    const nearMissWindowMeters = speed * COLLISION.NEAR_MISS_TIME_WINDOW;

    for (const obs of obstacles) {
      if (!obs.collidable) continue;

      const dz = player.z - obs.worldZ;
      if (Math.abs(dz) > obs.spec.length + nearMissWindowMeters + 4) {
        continue;
      }

      // Xe tải: chạy lên dốc / trên nóc an toàn, chỉ thua khi thấp hơn mặt nóc (tông hông / đầu xe)
      if (obs.isTruck) {
        if (obs.overlapsTruckX(player.x, PLAYER.WIDTH / 2)) {
          const surface = obs.truckSurfaceAt(player.z);
          if (surface > 0 && player.y >= surface - 0.05 && !obs.surfAwarded && surface >= 2) {
            obs.surfAwarded = true;
            this.events.emit('score:truckSurf', { z: player.z });
          }
          // Đang bay mà chạm mép nóc (chưa quá sâu) → bám leo lên, chạy tiếp trên nóc
          const depth = surface - player.y;
          if (surface > 0 && !player.grounded && depth > 0.05 && depth <= PLAYER.AIR_CLIMB) {
            player.climbOnto(surface);
            continue;
          }
          if (!options.invincible && surface > 0 && player.y < surface - PLAYER.SIDE_HIT_TOLERANCE) {
            if (this.tryGraze(player, obs)) continue;
            if (options.tryAbsorbCrash?.(obs.type)) {
              obs.shatter();
              continue;
            }
            this.events.emit('player:crash', { source: obs.type, z: player.z });
            return true;
          }
        }
        continue;
      }

      if (!options.invincible && player.hitbox.intersectsBox(obs.hitbox)) {
        // Chỉ cạ mép lúc đổi làn → choáng, không thua
        if (this.tryGraze(player, obs)) continue;
        // Thử dùng Khiên CSCĐ đỡ đòn (khiên chỉ tiêu hao khi không đang bất tử/Dọn đường)
        if (options.tryAbsorbCrash?.(obs.type)) {
          obs.shatter();
          continue;
        }

        this.events.emit('player:crash', {
          source: obs.type,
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

  /**
   * Chạm nhẹ góc cạnh: đang đổi làn và phần chồng ngang nhỏ → bật về làn cũ + choáng.
   * Trong lúc choáng bỏ qua vật vừa cạ (xe đang bật ra khỏi nó). Trả về true nếu đã xử lý.
   */
  private tryGraze(player: Player, obs: Obstacle): boolean {
    if (obs.grazed && player.isStunned) return true;
    if (!player.isChangingLane || player.isStunned) return false;
    const pMin = player.hitbox.min.x;
    const pMax = player.hitbox.max.x;
    if (obs.overlapX(pMin, pMax) >= (pMax - pMin) * COLLISION.GRAZE_X_RATIO) return false;
    obs.grazed = true;
    player.graze(COLLISION.GRAZE_STUN_SEC);
    const side = player.x > obs.group.position.x ? pMin : pMax;
    this.events.emit('player:graze', { source: obs.type, x: side, y: player.y + 0.6, z: player.z });
    return true;
  }

  /** Kiểm tra nhặt tiền rơi */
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

  /** Kiểm tra nhặt biểu tượng buff trên đường */
  checkBuffPickups(player: Player, buffPickups: readonly BuffPickup[]): void {
    for (const buff of buffPickups) {
      if (!buff.active) continue;
      if (Math.abs(player.z - buff.worldZ) > 3.5) continue;

      if (player.hitbox.intersectsBox(buff.hitbox)) {
        buff.deactivate();
        this.events.emit('buff:collect', {
          type: buff.type,
          z: buff.worldZ,
        });
      }
    }
  }
}
