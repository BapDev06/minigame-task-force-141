import * as THREE from 'three';
import { SHARE_PHOTO } from '../config';

/**
 * Máy ảnh riêng cho ảnh chia sẻ: đặt chéo phía trước người chơi, nhìn ngược lại vào CSHS + xe
 * (thay vì chụp đúng khung camera đang chơi — dễ bị vật cản / người che kín nửa khung).
 * Ẩn khung hitbox debug khi chụp. Phải đọc canvas NGAY sau khi gọi (không cần preserveDrawingBuffer).
 */
export class PhotoCamera {
  private readonly cam = new THREE.PerspectiveCamera(SHARE_PHOTO.FOV, 1, 0.1, 400);

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.renderer = renderer;
    this.scene = scene;
  }

  /** Chụp quanh điểm (x, z) mặt đất (vị trí xe mình); trả canvas vừa vẽ */
  shoot(x: number, z: number): HTMLCanvasElement {
    const canvas = this.renderer.domElement;
    const o = SHARE_PHOTO.OFFSET;
    // Lệch về phía có nhiều chỗ trống hơn (giữa đường) để không chui vào nhà
    const side = x > 0 ? -1 : 1;
    this.cam.aspect = canvas.width / Math.max(1, canvas.height);
    this.cam.position.set(x + o[0] * side, o[1], z + o[2]);
    this.cam.lookAt(x, SHARE_PHOTO.LOOK_Y, z + SHARE_PHOTO.LOOK_DZ);
    this.cam.updateProjectionMatrix();

    const hidden: THREE.Object3D[] = [];
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Box3Helper && obj.visible) {
        obj.visible = false;
        hidden.push(obj);
      }
    });
    this.renderer.render(this.scene, this.cam);
    for (const obj of hidden) obj.visible = true;
    return canvas;
  }
}
