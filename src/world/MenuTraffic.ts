import * as THREE from 'three';
import { MENU_TRAFFIC } from '../config';
import { CharacterFactory, type CharacterInstance, type FoxRole } from '../characters/CharacterFactory';
import { buildObstacleMesh } from '../entities/ObstacleMeshes';

interface Vehicle {
  obj: THREE.Object3D;
  rider: CharacterInstance | null;
  active: boolean;
  dir: 1 | -1;
  speed: number;
}

/**
 * Xe cộ qua lại ở phố xuất phát (cảnh menu): xe máy + ô tô chạy 2 chiều theo luật đi bên phải.
 * Chỉ để trang trí (không va chạm); dừng sinh xe khi rời menu, xe đang chạy tự đi hết rồi ẩn.
 */
export class MenuTraffic {
  private readonly vehicles: Vehicle[] = [];
  private spawning = false;
  private timer = 0;

  constructor(parent: THREE.Object3D) {
    // Chỉ dùng vai có model xe máy (bike khác null trong roles.json), tránh cáo ngồi lái "xe vô hình"
    const roles: FoxRole[] = ['civilian', 'student', 'civilian', 'student'];
    for (const role of roles) {
      const rider = CharacterFactory.create(role, true);
      rider.controller?.play('ride_idle', { loop: true });
      this.add(parent, rider.root, rider);
    }
    for (const type of ['sedan', 'taxi', 'sedan'] as const) this.add(parent, buildObstacleMesh(type, 1).group, null);
  }

  private add(parent: THREE.Object3D, obj: THREE.Object3D, rider: CharacterInstance | null): void {
    obj.visible = false;
    parent.add(obj);
    this.vehicles.push({ obj, rider, active: false, dir: -1, speed: 0 });
  }

  /** Bật/tắt sinh xe mới (xe đang chạy vẫn đi tiếp) */
  setSpawning(on: boolean): void {
    if (on && !this.spawning) this.timer = 0.3;
    this.spawning = on;
  }

  hideAll(): void {
    for (const v of this.vehicles) {
      v.active = false;
      v.obj.visible = false;
    }
  }

  update(dt: number): void {
    if (this.spawning) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.timer = THREE.MathUtils.randFloat(MENU_TRAFFIC.SPAWN_MIN_SEC, MENU_TRAFFIC.SPAWN_MAX_SEC);
        this.spawn();
      }
    }
    for (const v of this.vehicles) {
      if (!v.active) continue;
      v.obj.position.z += v.dir * v.speed * dt;
      if (v.rider) {
        v.rider.controller?.update(dt, 0, 0);
        CharacterFactory.spinWheels(v.rider, v.speed, dt);
      }
      if (v.obj.position.z < MENU_TRAFFIC.Z_FAR || v.obj.position.z > MENU_TRAFFIC.Z_NEAR) {
        v.active = false;
        v.obj.visible = false;
      }
    }
  }

  private spawn(): void {
    const free = this.vehicles.filter((v) => !v.active);
    if (free.length === 0) return;
    const v = free[Math.floor(Math.random() * free.length)];
    // Đi bên phải: cùng chiều người chơi (-Z) ở nửa phải, ngược chiều (+Z) ở nửa trái
    v.dir = Math.random() < 0.5 ? -1 : 1;
    const x = v.dir < 0 ? MENU_TRAFFIC.SAME_X : MENU_TRAFFIC.ONCOMING_X;
    const zStart = v.dir < 0 ? MENU_TRAFFIC.Z_NEAR : MENU_TRAFFIC.Z_FAR;
    // Không sinh chồng lên xe đang ở đầu cùng làn
    for (const o of this.vehicles) if (o.active && o.dir === v.dir && Math.abs(o.obj.position.z - zStart) < 14) return;
    v.speed = v.rider ? THREE.MathUtils.randFloat(8, 12) : THREE.MathUtils.randFloat(9, 13);
    // Không nhanh hơn xe phía trước cùng làn (khỏi xuyên qua nhau)
    for (const o of this.vehicles) if (o.active && o.dir === v.dir) v.speed = Math.min(v.speed, o.speed);
    v.obj.position.set(x + THREE.MathUtils.randFloat(-0.25, 0.25), 0, zStart);
    v.obj.rotation.set(0, v.dir < 0 ? 0 : Math.PI, 0);
    v.obj.visible = true;
    v.active = true;
  }
}
