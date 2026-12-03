import { AUTOPILOT, ROAD } from '../config';
import type { Obstacle } from '../entities/Obstacle';
import type { Pickup } from '../entities/Pickup';
import type { Player } from '../entities/Player';
import type { ProjectileThreat } from '../entities/Projectile';
import type { InputAction } from '../input/InputManager';
import { LaneSystem, type LaneIndex } from '../world/LaneSystem';

/**
 * Chế độ "Tự chơi" (mẹo trong Cài đặt): game tự lái, KHÔNG tính điểm / tiền / nhiệm vụ / xếp hạng.
 * Mỗi bước nhìn trước theo tốc độ:
 * - vật thấp trên làn → nhảy; vật treo → chui; khe giữa 2 thùng xe tải → nhảy nối
 * - vật phải đổi làn (xe, thành xe tải, trụ cầu, đồ ném) → sang làn kề thoáng nhất
 * - đường thoáng thì lượn sang làn có tiền
 */
export class AutoPilot {
  private cooldown = 0;
  private moneyTimer = 0;
  private tapTimer = 0;

  reset(): void {
    this.cooldown = 0;
    this.moneyTimer = 0;
    this.tapTimer = 0;
  }

  /** Bấm húc liên tục ở Phase 3 */
  mash(dt: number): boolean {
    this.tapTimer -= dt;
    if (this.tapTimer > 0) return false;
    this.tapTimer = AUTOPILOT.MASH_INTERVAL;
    return true;
  }

  decide(
    dt: number,
    player: Player,
    obstacles: readonly Obstacle[],
    threats: readonly ProjectileThreat[],
    pickups: readonly Pickup[],
    speed: number,
    groundAt: (x: number, z: number) => number,
  ): InputAction | null {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.moneyTimer = Math.max(0, this.moneyTimer - dt);
    if (this.cooldown > 0) return null;
    const cur = player.lane;
    const pz = player.z;
    const look = speed * AUTOPILOT.LOOK_SEC + 8;
    const block = [999, 999, 999];
    let jumpAt = 999;
    let slideAt = 999;

    const laneOf = (minX: number, maxX: number): LaneIndex[] =>
      ([0, 1, 2] as LaneIndex[]).filter((l) => {
        const x = LaneSystem.laneToX(l);
        return minX < x + ROAD.LANE_WIDTH * 0.35 && maxX > x - ROAD.LANE_WIDTH * 0.35;
      });

    for (const o of obstacles) {
      if (!o.collidable && !o.isTruck) continue;
      if (o.spec.avoid === 'none' || o.pushedAside || o.isWaitingToCross) continue;
      const ahead = pz - o.hitbox.max.z; // > 0: mép gần của vật đang ở phía trước
      const behindEnd = pz - o.hitbox.min.z;
      if (behindEnd < -1 || ahead > look) continue;
      const lanes = laneOf(o.hitbox.min.x, o.hitbox.max.x);
      const d = Math.max(0, ahead);
      if (o.isTruck) {
        // Thành xe tải: chặn nếu đang thấp hơn mặt nóc (ở mặt đường); dốc sau xe thì chạy lên được
        const onTop = player.y > 1.8;
        const surfaceAtBack = o.truckSurfaceAt(o.hitbox.max.z - 0.1);
        const wall = !onTop && (surfaceAtBack > 1.0 || ahead < 0);
        if (wall) for (const l of lanes) block[l] = Math.min(block[l], d);
        continue;
      }
      if (o.spec.avoid === 'lane') {
        for (const l of lanes) block[l] = Math.min(block[l], d);
      } else if (lanes.includes(cur)) {
        if (o.spec.avoid === 'jump') jumpAt = Math.min(jumpAt, d);
        else if (o.spec.avoid === 'slide') slideAt = Math.min(slideAt, d);
      }
    }
    for (const t of threats) {
      const d = pz - t.z;
      if (d < -2 || d > look) continue;
      if (t.kind === 'lane') for (const l of t.lanes) block[l] = Math.min(block[l], Math.max(0, d));
      else if (t.lanes.includes(cur)) jumpAt = Math.min(jumpAt, Math.max(0, d));
    }

    // 1. Đổi làn khi làn hiện tại sắp bị chặn
    if (block[cur] < speed * AUTOPILOT.LANE_REACT_SEC + 5) {
      const options = ([0, 1, 2] as LaneIndex[]).filter((l) => Math.abs(l - cur) === 1 && block[l] > block[cur] + 2);
      options.sort((a, b) => block[b] - block[a]);
      if (options.length > 0) {
        this.cooldown = AUTOPILOT.ACTION_COOLDOWN;
        return options[0] < cur ? 'LEFT' : 'RIGHT';
      }
    }
    // 2. Nhảy / chui vật trên làn
    if (jumpAt < speed * AUTOPILOT.JUMP_LEAD_SEC + 1.2 && player.grounded) {
      this.cooldown = AUTOPILOT.ACTION_COOLDOWN;
      return 'JUMP';
    }
    if (slideAt < speed * AUTOPILOT.SLIDE_LEAD_SEC + 1.0 && player.state !== 'Slide') {
      this.cooldown = AUTOPILOT.ACTION_COOLDOWN;
      return 'SLIDE';
    }
    // 3. Đang lướt nóc xe tải mà phía trước hụt mặt đỡ → nhảy nối sang thùng sau
    if (player.grounded && player.y > 1.5) {
      const ahead = groundAt(player.x, pz - speed * 0.2 - 1);
      // Thùng kế cách 5–7,5 m (+ cabin): dò cả quãng bay của cú nhảy trên nóc
      const further = Math.max(groundAt(player.x, pz - speed * 0.55 - 3), groundAt(player.x, pz - speed * 0.8 - 4));
      if (ahead < player.y - 0.8 && further > 1.5) {
        this.cooldown = AUTOPILOT.ACTION_COOLDOWN;
        return 'JUMP';
      }
    }
    // 4. Đường thoáng: lượn sang làn có tiền
    if (this.moneyTimer <= 0 && block[cur] > speed * 1.4) {
      this.moneyTimer = 0.5;
      let best: LaneIndex | null = null;
      let bestZ = 999;
      for (const p of pickups) {
        const d = pz - p.worldZ;
        if (d < 4 || d > 26) continue;
        const l = LaneSystem.clampLane(p.worldX / ROAD.LANE_WIDTH + 1);
        if (Math.abs(l - cur) === 1 && block[l] > speed * 1.4 && d < bestZ) {
          best = l;
          bestZ = d;
        }
      }
      if (best !== null) {
        this.cooldown = AUTOPILOT.ACTION_COOLDOWN;
        return best < cur ? 'LEFT' : 'RIGHT';
      }
    }
    return null;
  }
}
