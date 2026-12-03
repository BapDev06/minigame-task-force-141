import * as THREE from 'three';
import { AnimationLibrary, type ModelKey } from './AnimationLibrary';
import { ANIM_FALLBACK_MAP, type AnimStateKey } from './animMap';

export interface PlayOptions {
  loop?: boolean;
  fadeIn?: number;
  timeScale?: number;
}

/**
 * Điều khiển AnimationMixer cho từng nhân vật cáo + chuyển động thứ cấp
 * (đuôi và tai lắc theo gió, thân cúi khi chui / nghiêng khi đổi làn).
 */
export class AnimationController {
  public readonly mixer: THREE.AnimationMixer;
  private currentAction: THREE.AnimationAction | null = null;
  private currentKey: string | null = null;
  private lib = AnimationLibrary.getInstance();

  private tailBones: THREE.Bone[] = [];
  private earBones: THREE.Bone[] = [];
  private windPhase = Math.random() * Math.PI * 2;
  private onFinishedCallback: (() => void) | null = null;

  private readonly modelKey: ModelKey;

  constructor(root: THREE.Object3D, modelKey: ModelKey) {
    this.modelKey = modelKey;
    this.mixer = new THREE.AnimationMixer(root);
    root.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        const bone = obj as THREE.Bone;
        if (bone.name.startsWith('tail.')) this.tailBones.push(bone);
        if (bone.name.startsWith('ear.')) this.earBones.push(bone);
      }
    });

    this.mixer.addEventListener('finished', () => {
      const cb = this.onFinishedCallback;
      this.onFinishedCallback = null;
      cb?.();
    });
  }

  play(name: AnimStateKey | string, opts: PlayOptions = {}): void {
    const { loop = true, fadeIn = 0.12, timeScale = 1 } = opts;
    if (this.currentKey === name && this.currentAction?.isRunning()) {
      this.currentAction.timeScale = timeScale;
      return;
    }

    const fallback = ANIM_FALLBACK_MAP[name as AnimStateKey];
    const clip = this.lib.getClip(this.modelKey, name, fallback);
    if (!clip) return;

    const nextAction = this.mixer.clipAction(clip);
    nextAction.reset();
    nextAction.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    nextAction.clampWhenFinished = !loop;
    nextAction.timeScale = timeScale;

    if (this.currentAction && this.currentAction !== nextAction) {
      nextAction.crossFadeFrom(this.currentAction, fadeIn, false);
    }
    nextAction.play();
    this.currentAction = nextAction;
    this.currentKey = name;
  }

  /**
   * Dừng mọi clip (kể cả clip one-shot đang kẹp ở khung cuối như nghiêng xe) rồi về ngay `name`.
   * Dùng khi chơi lại để nhân vật không bị giữ tư thế cũ.
   */
  hardReset(name: AnimStateKey | string = 'ride_idle'): void {
    this.onFinishedCallback = null;
    this.mixer.stopAllAction();
    this.currentAction = null;
    this.currentKey = null;
    this.play(name, { loop: true, fadeIn: 0 });
    this.mixer.update(0);
    for (const b of this.tailBones) b.rotation.z = 0;
    for (const b of this.earBones) b.rotation.x = 0;
  }

  playOnce(name: AnimStateKey | string, then: AnimStateKey | string = 'ride_idle'): void {
    this.onFinishedCallback = () => this.play(then, { loop: true, fadeIn: 0.15 });
    this.play(name, { loop: false, fadeIn: 0.08 });
  }

  /**
   * Chạy NGƯỢC 1 clip từ khung cuối về đầu rồi chuyển sang `then`
   * (vd FacePlant chạy ngược = tự chống tay ngồi dậy, không cần clip riêng).
   */
  playReverse(name: AnimStateKey | string, then: AnimStateKey | string = 'stand_idle', speed = 1): void {
    const clip = this.lib.getClip(this.modelKey, name, ANIM_FALLBACK_MAP[name as AnimStateKey]);
    if (!clip) return;
    const action = this.mixer.clipAction(clip);
    action.reset();
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.timeScale = -speed;
    action.time = clip.duration;
    if (this.currentAction && this.currentAction !== action) action.crossFadeFrom(this.currentAction, 0.1, false);
    action.play();
    this.currentAction = action;
    this.currentKey = `${name}#reverse`;
    this.onFinishedCallback = () => this.play(then, { loop: true, fadeIn: 0.2 });
  }

  update(dt: number, speed = 14, lateralLean = 0): void {
    this.mixer.update(dt);

    // Chuyển động thứ cấp: đuôi và tai lắc theo gió (tăng theo tốc độ xe)
    this.windPhase += dt * (4 + speed * 0.35);
    const windAmp = Math.min(0.28, 0.06 + speed * 0.005);

    for (let i = 0; i < this.tailBones.length; i++) {
      const bone = this.tailBones[i];
      const wave = Math.sin(this.windPhase - i * 0.5) * windAmp;
      bone.rotation.z += (wave + lateralLean * 0.15) * dt * 8;
    }

    for (let i = 0; i < this.earBones.length; i++) {
      const bone = this.earBones[i];
      const flutter = Math.sin(this.windPhase * 1.4 + i) * windAmp * 0.35;
      bone.rotation.x += flutter * dt * 6;
    }
  }

  dispose(): void {
    this.mixer.stopAllAction();
  }
}
