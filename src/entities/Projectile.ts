import * as THREE from 'three';
import { PHASE_2, ROAD } from '../config';
import type { EventBus } from '../core/EventBus';
import type { Rng } from '../core/Rng';
import type { Player } from './Player';
import { LaneSystem, type LaneIndex } from '../world/LaneSystem';

export type ProjectileType = 'bomb' | 'gun' | 'nails' | 'crate';

interface ActiveProjectile {
  type: ProjectileType;
  lanes: LaneIndex[];
  mesh: THREE.Group;
  warnMesh?: THREE.Mesh;
  effectMesh?: THREE.Mesh;
  worldZ: number;
  timer: number;
  state: 'warning' | 'active' | 'done';
  hitChecked: boolean;
  dodgedEmitted: boolean;
}

export interface ProjectileCollisionOptions {
  invincible: boolean;
  tryAbsorbCrash?: (source: ProjectileType) => boolean;
}

/**
 * Hệ thống đồ cướp ném trong Phase 2 — Áp sát:
 * - bomb: vòng đỏ nhấp nháy 1,2s rồi nổ (đổi làn)
 * - gun: tia laser đỏ dọc 1 làn 1,0s rồi bắn (đổi làn)
 * - nails: đinh rải ngang 1–2 làn, thấy từ xa (nhảy)
 * - crate: két bia lăn theo làn (nhảy hoặc đổi làn)
 * Luôn chừa ít nhất 1 làn an toàn; né thành công +50 điểm; CSGT quét sạch; khiên đỡ được.
 */
export class ProjectileManager {
  readonly group = new THREE.Group();

  private readonly events: EventBus;
  private readonly items: ActiveProjectile[] = [];
  private readonly hitbox = new THREE.Box3();

  // Nhịp ném Phase 2
  private throwCooldown = 2.0;
  private pendingSecondThrowTimer = 0;
  private pendingBlockedLanes: LaneIndex[] = [];
  private animTime = 0;

  // Geometry & Material dùng chung (dispose sạch khi hủy)
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];

  private readonly bombRingGeo: THREE.RingGeometry;
  private readonly bombBlastGeo: THREE.SphereGeometry;
  private readonly laserGeo: THREE.BoxGeometry;
  private readonly nailsGeo: THREE.BoxGeometry;
  private readonly crateGeo: THREE.BoxGeometry;

  private readonly warnRedMat: THREE.MeshBasicMaterial;
  private readonly blastMat: THREE.MeshStandardMaterial;
  private readonly laserWarnMat: THREE.MeshBasicMaterial;
  private readonly laserFireMat: THREE.MeshBasicMaterial;
  private readonly nailsMat: THREE.MeshStandardMaterial;
  private readonly crateMat: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene, events: EventBus) {
    this.events = events;
    this.group.name = 'Projectiles';
    scene.add(this.group);

    this.bombRingGeo = new THREE.RingGeometry(0.65, 1.02, 24);
    this.bombRingGeo.rotateX(-Math.PI / 2);
    this.bombBlastGeo = new THREE.SphereGeometry(1.1, 14, 10);
    this.laserGeo = new THREE.BoxGeometry(0.22, 0.14, 34);
    this.nailsGeo = new THREE.BoxGeometry(1, PHASE_2.NAILS_HEIGHT, PHASE_2.NAILS_LENGTH);
    this.crateGeo = new THREE.BoxGeometry(1.25, PHASE_2.CRATE_HEIGHT, PHASE_2.CRATE_LENGTH);

    this.warnRedMat = new THREE.MeshBasicMaterial({
      color: 0xe23b2e,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    this.blastMat = new THREE.MeshStandardMaterial({
      color: 0xff6b2b,
      emissive: 0xe23b2e,
      emissiveIntensity: 2.2,
      transparent: true,
      opacity: 0.9,
    });
    this.laserWarnMat = new THREE.MeshBasicMaterial({
      color: 0xff2d20,
      transparent: true,
      opacity: 0.75,
    });
    this.laserFireMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
    });
    this.nailsMat = new THREE.MeshStandardMaterial({
      color: 0xd8dce6,
      emissive: 0xe23b2e,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.6,
    });
    this.crateMat = new THREE.MeshStandardMaterial({
      color: 0xd97724,
      emissive: 0xf5d90a,
      emissiveIntensity: 0.25,
      roughness: 0.6,
    });

    this.geos.push(
      this.bombRingGeo,
      this.bombBlastGeo,
      this.laserGeo,
      this.nailsGeo,
      this.crateGeo,
    );
    this.mats.push(
      this.warnRedMat,
      this.blastMat,
      this.laserWarnMat,
      this.laserFireMat,
      this.nailsMat,
      this.crateMat,
    );
  }

  get activeCount(): number {
    return this.items.length;
  }

  /** CSGT Dọn đường quét sạch mọi đồ cướp ném */
  clearAll(): void {
    for (const item of this.items) {
      this.group.remove(item.mesh);
    }
    this.items.length = 0;
    this.pendingSecondThrowTimer = 0;
    this.pendingBlockedLanes = [];
  }

  reset(): void {
    this.clearAll();
    this.throwCooldown = 2.0;
    this.animTime = 0;
  }

  /**
   * Cập nhật lịch ném đồ (khi đang ở Phase 2), chuyển động, cảnh báo và va chạm.
   * Trả về true nếu người chơi vừa bị trúng đòn và thua.
   */
  update(
    dt: number,
    phase2Elapsed: number,
    phase2Remaining: number,
    canThrow: boolean,
    player: Player,
    rng: Rng,
    options: ProjectileCollisionOptions,
  ): boolean {
    this.animTime += dt;

    // 1. Lập lịch ném đồ trong Phase 2 (tạm ngưng nếu CSGT đang Dọn đường)
    if (canThrow) {
      if (this.pendingSecondThrowTimer > 0) {
        this.pendingSecondThrowTimer -= dt;
        if (this.pendingSecondThrowTimer <= 0) {
          this.spawnRandomAttack(player, rng, this.pendingBlockedLanes);
          this.pendingBlockedLanes = [];
        }
      } else {
        this.throwCooldown -= dt;
        if (this.throwCooldown <= 0) {
          const usedLanes = this.spawnRandomAttack(player, rng, []);
          const interval =
            phase2Elapsed < 30 ? PHASE_2.THROW_INTERVAL_EARLY : PHASE_2.THROW_INTERVAL_LATE;
          this.throwCooldown = interval;

          // 10s cuối có đợt ném 2 món liên tiếp (luôn chừa ít nhất 1 làn an toàn)
          if (phase2Remaining <= PHASE_2.DOUBLE_THROW_LAST_SEC && usedLanes.length < 2) {
            this.pendingSecondThrowTimer = PHASE_2.DOUBLE_THROW_DELAY;
            this.pendingBlockedLanes = usedLanes;
          }
        }
      }
    }

    // 2. Cập nhật từng projectile đang hoạt động
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];

      if (item.type === 'bomb') {
        const crashed = this.updateBomb(item, dt, player, options);
        if (crashed) return true;
      } else if (item.type === 'gun') {
        const crashed = this.updateGun(item, dt, player, options);
        if (crashed) return true;
      } else if (item.type === 'nails') {
        const crashed = this.updateNails(item, player, options);
        if (crashed) return true;
      } else {
        const crashed = this.updateCrate(item, dt, player, options);
        if (crashed) return true;
      }

      if (item.state === 'done') {
        this.group.remove(item.mesh);
        this.items.splice(i, 1);
      }
    }

    return false;
  }

  /**
   * Chọn loại đồ ném và làn hợp lệ, luôn chừa ít nhất 1 làn an toàn so với `alreadyOccupiedLanes`.
   */
  private spawnRandomAttack(
    player: Player,
    rng: Rng,
    alreadyOccupiedLanes: readonly LaneIndex[],
  ): LaneIndex[] {
    const types: readonly ProjectileType[] = ['bomb', 'gun', 'nails', 'crate'];
    const type = rng.pick(types);

    // Các làn có thể chọn mà vẫn đảm bảo tổng số làn bị đe dọa <= 2 (chừa ít nhất 1 làn an toàn)
    const freeLanes = ([0, 1, 2] as const).filter((ln) => !alreadyOccupiedLanes.includes(ln));
    if (freeLanes.length <= 1) {
      return [];
    }

    // Ưu tiên nhắm vào làn người chơi đang chạy (nếu hợp lệ) để tạo áp lực né
    const preferredLane = freeLanes.includes(player.lane) ? player.lane : rng.pick(freeLanes);

    if (type === 'bomb') {
      this.spawnBomb(preferredLane, player.z);
      return [preferredLane];
    }

    if (type === 'gun') {
      this.spawnGun(preferredLane, player.z);
      return [preferredLane];
    }

    if (type === 'crate') {
      this.spawnCrate(preferredLane, player.z - 36);
      return [preferredLane];
    }

    // nails: rải 1–2 làn (chỉ rải 2 làn khi chưa có làn nào bị chiếm và vẫn chừa 1 làn trống)
    let lanes: LaneIndex[] = [preferredLane];
    if (alreadyOccupiedLanes.length === 0 && rng.next() < 0.55) {
      if (preferredLane === 0) lanes = [0, 1];
      else if (preferredLane === 2) lanes = [1, 2];
      else lanes = rng.next() < 0.5 ? [0, 1] : [1, 2];
    }
    this.spawnNails(lanes, player.z - 42);
    return lanes;
  }

  private spawnBomb(lane: LaneIndex, playerZ: number): void {
    const mesh = new THREE.Group();
    const x = LaneSystem.laneToX(lane);

    const warnMesh = new THREE.Mesh(this.bombRingGeo, this.warnRedMat);
    warnMesh.position.y = 0.05;

    const effectMesh = new THREE.Mesh(this.bombBlastGeo, this.blastMat);
    effectMesh.position.y = 0.9;
    effectMesh.visible = false;

    mesh.add(warnMesh, effectMesh);
    mesh.position.set(x, 0, playerZ - 1.2);
    this.group.add(mesh);

    this.items.push({
      type: 'bomb',
      lanes: [lane],
      mesh,
      warnMesh,
      effectMesh,
      worldZ: playerZ - 1.2,
      timer: PHASE_2.BOMB_WARN_SEC,
      state: 'warning',
      hitChecked: false,
      dodgedEmitted: false,
    });
  }

  private spawnGun(lane: LaneIndex, playerZ: number): void {
    const mesh = new THREE.Group();
    const x = LaneSystem.laneToX(lane);

    const warnMesh = new THREE.Mesh(this.laserGeo, this.laserWarnMat);
    warnMesh.position.set(0, 0.9, -12);

    const effectMesh = new THREE.Mesh(this.laserGeo, this.laserFireMat);
    effectMesh.position.set(0, 0.9, -12);
    effectMesh.scale.set(2.8, 2.8, 1);
    effectMesh.visible = false;

    mesh.add(warnMesh, effectMesh);
    mesh.position.set(x, 0, playerZ);
    this.group.add(mesh);

    this.items.push({
      type: 'gun',
      lanes: [lane],
      mesh,
      warnMesh,
      effectMesh,
      worldZ: playerZ,
      timer: PHASE_2.GUN_WARN_SEC,
      state: 'warning',
      hitChecked: false,
      dodgedEmitted: false,
    });
  }

  private spawnNails(lanes: LaneIndex[], worldZ: number): void {
    const mesh = new THREE.Group();
    const minLane = lanes[0];
    const maxLane = lanes[lanes.length - 1];
    const centerX = (LaneSystem.laneToX(minLane) + LaneSystem.laneToX(maxLane)) / 2;
    const spanWidth =
      lanes.length === 1 ? 1.75 : (maxLane - minLane) * ROAD.LANE_WIDTH + 1.75;

    const strip = new THREE.Mesh(this.nailsGeo, this.nailsMat);
    strip.scale.set(spanWidth, 1, 1);
    strip.position.y = PHASE_2.NAILS_HEIGHT / 2;
    mesh.add(strip);

    mesh.position.set(centerX, 0, worldZ);
    this.group.add(mesh);

    this.items.push({
      type: 'nails',
      lanes,
      mesh,
      worldZ,
      timer: 0,
      state: 'active',
      hitChecked: false,
      dodgedEmitted: false,
    });
  }

  private spawnCrate(lane: LaneIndex, worldZ: number): void {
    const mesh = new THREE.Group();
    const x = LaneSystem.laneToX(lane);

    const box = new THREE.Mesh(this.crateGeo, this.crateMat);
    box.position.y = PHASE_2.CRATE_HEIGHT / 2;
    mesh.add(box);

    mesh.position.set(x, 0, worldZ);
    this.group.add(mesh);

    this.items.push({
      type: 'crate',
      lanes: [lane],
      mesh,
      effectMesh: box,
      worldZ,
      timer: 0,
      state: 'active',
      hitChecked: false,
      dodgedEmitted: false,
    });
  }

  private updateBomb(
    item: ActiveProjectile,
    dt: number,
    player: Player,
    options: ProjectileCollisionOptions,
  ): boolean {
    item.worldZ = player.z - 1.2;
    item.mesh.position.z = item.worldZ;
    item.timer -= dt;

    if (item.state === 'warning') {
      if (item.warnMesh) {
        const pulse = 0.85 + Math.sin(this.animTime * 22) * 0.2;
        item.warnMesh.scale.set(pulse, pulse, 1);
      }
      if (item.timer <= 0) {
        item.state = 'active';
        item.timer = PHASE_2.BOMB_ACTIVE_SEC;
        if (item.warnMesh) item.warnMesh.visible = false;
        if (item.effectMesh) item.effectMesh.visible = true;
      }
      return false;
    }

    if (item.state === 'active') {
      if (!item.hitChecked && player.lane === item.lanes[0]) {
        item.hitChecked = true;
        if (!options.invincible) {
          if (options.tryAbsorbCrash?.('bomb')) {
            item.state = 'done';
            return false;
          }
          this.events.emit('player:crash', { source: 'bomb', z: player.z });
          return true;
        }
      }

      if (item.timer <= 0) {
        item.state = 'done';
        if (!item.hitChecked && !item.dodgedEmitted) {
          item.dodgedEmitted = true;
          this.events.emit('score:dodgeProjectile', { projectileType: 'bomb' });
        }
      }
    }
    return false;
  }

  private updateGun(
    item: ActiveProjectile,
    dt: number,
    player: Player,
    options: ProjectileCollisionOptions,
  ): boolean {
    item.worldZ = player.z;
    item.mesh.position.z = item.worldZ;
    item.timer -= dt;

    if (item.state === 'warning') {
      if (item.warnMesh) {
        item.warnMesh.visible = Math.floor(this.animTime * 18) % 2 === 0;
      }
      if (item.timer <= 0) {
        item.state = 'active';
        item.timer = PHASE_2.GUN_ACTIVE_SEC;
        if (item.warnMesh) item.warnMesh.visible = false;
        if (item.effectMesh) item.effectMesh.visible = true;
      }
      return false;
    }

    if (item.state === 'active') {
      if (!item.hitChecked && player.lane === item.lanes[0]) {
        item.hitChecked = true;
        if (!options.invincible) {
          if (options.tryAbsorbCrash?.('gun')) {
            item.state = 'done';
            return false;
          }
          this.events.emit('player:crash', { source: 'gun', z: player.z });
          return true;
        }
      }

      if (item.timer <= 0) {
        item.state = 'done';
        if (!item.hitChecked && !item.dodgedEmitted) {
          item.dodgedEmitted = true;
          this.events.emit('score:dodgeProjectile', { projectileType: 'gun' });
        }
      }
    }
    return false;
  }

  private updateNails(
    item: ActiveProjectile,
    player: Player,
    options: ProjectileCollisionOptions,
  ): boolean {
    const minLane = item.lanes[0];
    const maxLane = item.lanes[item.lanes.length - 1];
    const centerX = (LaneSystem.laneToX(minLane) + LaneSystem.laneToX(maxLane)) / 2;
    const spanWidth =
      item.lanes.length === 1 ? 1.6 : (maxLane - minLane) * ROAD.LANE_WIDTH + 1.6;

    this.hitbox.min.set(
      centerX - spanWidth / 2,
      0,
      item.worldZ - PHASE_2.NAILS_LENGTH * 0.45,
    );
    this.hitbox.max.set(
      centerX + spanWidth / 2,
      PHASE_2.NAILS_HEIGHT,
      item.worldZ + PHASE_2.NAILS_LENGTH * 0.45,
    );

    if (!item.hitChecked && !options.invincible && player.hitbox.intersectsBox(this.hitbox)) {
      item.hitChecked = true;
      if (options.tryAbsorbCrash?.('nails')) {
        item.state = 'done';
        return false;
      }
      this.events.emit('player:crash', { source: 'nails', z: player.z });
      return true;
    }

    // Vượt qua thảm đinh an toàn → +50 điểm
    if (player.z < item.worldZ - 2.2) {
      if (!item.hitChecked && !item.dodgedEmitted) {
        item.dodgedEmitted = true;
        this.events.emit('score:dodgeProjectile', { projectileType: 'nails' });
      }
      if (player.z < item.worldZ - 14) {
        item.state = 'done';
      }
    }
    return false;
  }

  private updateCrate(
    item: ActiveProjectile,
    dt: number,
    player: Player,
    options: ProjectileCollisionOptions,
  ): boolean {
    // Két bia lăn ngược về phía người chơi (+Z)
    item.worldZ += PHASE_2.CRATE_ROLL_SPEED * dt;
    item.mesh.position.z = item.worldZ;
    if (item.effectMesh) {
      item.effectMesh.rotation.x += dt * 10;
    }

    const x = LaneSystem.laneToX(item.lanes[0]);
    this.hitbox.min.set(x - 0.56, 0, item.worldZ - PHASE_2.CRATE_LENGTH * 0.45);
    this.hitbox.max.set(x + 0.56, PHASE_2.CRATE_HEIGHT * 0.9, item.worldZ + PHASE_2.CRATE_LENGTH * 0.45);

    if (!item.hitChecked && !options.invincible && player.hitbox.intersectsBox(this.hitbox)) {
      item.hitChecked = true;
      if (options.tryAbsorbCrash?.('crate')) {
        item.state = 'done';
        return false;
      }
      this.events.emit('player:crash', { source: 'crate', z: player.z });
      return true;
    }

    if (player.z < item.worldZ - 2.2) {
      if (!item.hitChecked && !item.dodgedEmitted) {
        item.dodgedEmitted = true;
        this.events.emit('score:dodgeProjectile', { projectileType: 'crate' });
      }
      if (player.z < item.worldZ - 12) {
        item.state = 'done';
      }
    }
    return false;
  }

  dispose(): void {
    this.clearAll();
    for (const geo of this.geos) geo.dispose();
    for (const mat of this.mats) mat.dispose();
    this.geos.length = 0;
    this.mats.length = 0;
    this.group.removeFromParent();
  }
}
