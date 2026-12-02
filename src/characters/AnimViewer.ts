import * as THREE from 'three';
import { AnimationLibrary } from './AnimationLibrary';
import { CharacterFactory, ROLES_CONFIG, type CharacterInstance, type FoxRole } from './CharacterFactory';

/**
 * Trang xem thử nhân vật cáo (?anim=1 theo spec Phase 8a):
 * Chọn 1 trong 5 vai + chọn clip + phát/dừng + tốc độ + bật/tắt skeleton.
 */
export async function startAnimViewer(canvas: HTMLCanvasElement, uiRoot: HTMLElement): Promise<void> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);
  scene.add(new THREE.AmbientLight(0xffffff, 0.8));
  const dir = new THREE.DirectionalLight(0xfff1c9, 1.1);
  dir.position.set(4, 8, 5);
  scene.add(dir);

  const grid = new THREE.GridHelper(10, 10, 0x29e3f0, 0x1e293b);
  scene.add(grid);

  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(2.4, 1.8, 3.6);
  camera.lookAt(0, 0.9, 0);

  await AnimationLibrary.getInstance().load();
  const clipNames = AnimationLibrary.getInstance().getClipNames();

  let currentRole: FoxRole = 'cshs';
  let currentClip = clipNames[0] ?? 'Idle';
  let playing = true;
  let timeScale = 1;
  let showSkeleton = false;
  let currentChar: CharacterInstance | null = null;
  let skeletonHelper: THREE.SkeletonHelper | null = null;

  const spawnRole = () => {
    if (currentChar) {
      scene.remove(currentChar.root);
      currentChar.controller?.dispose();
    }
    if (skeletonHelper) {
      scene.remove(skeletonHelper);
      skeletonHelper = null;
    }

    currentChar = CharacterFactory.create(currentRole, true);
    scene.add(currentChar.root);
    currentChar.controller?.play(currentClip, { loop: true, timeScale });

    if (showSkeleton) {
      skeletonHelper = new THREE.SkeletonHelper(currentChar.foxGroup);
      scene.add(skeletonHelper);
    }
  };

  spawnRole();

  const rolesHtml = (Object.keys(ROLES_CONFIG) as FoxRole[])
    .map((r) => `<option value="${r}">${ROLES_CONFIG[r].label} (${r})</option>`)
    .join('');
  const clipsHtml = (clipNames.length > 0 ? clipNames : ['Idle'])
    .map((c) => `<option value="${c}">${c}</option>`)
    .join('');

  uiRoot.innerHTML = `
    <div class="panel ui-interactive" style="position:fixed;top:12px;left:12px;width:290px;display:flex;flex-direction:column;gap:8px;">
      <div style="font-family:var(--font-display);font-size:24px;color:var(--color-primary);">FOX ANIM VIEWER (?anim=1)</div>
      <label style="font-size:13px;">Vai diễn:
        <select id="av-role" style="width:100%;padding:6px;margin-top:4px;">${rolesHtml}</select>
      </label>
      <label style="font-size:13px;">Animation Clip:
        <select id="av-clip" style="width:100%;padding:6px;margin-top:4px;">${clipsHtml}</select>
      </label>
      <label style="font-size:13px;">Tốc độ: <span id="av-spd-val">1.0x</span>
        <input id="av-spd" type="range" min="0.1" max="2.5" step="0.1" value="1" style="width:100%;" />
      </label>
      <div class="row-btns">
        <button class="btn btn-primary btn-sm" id="av-play">⏸ DỪNG</button>
        <button class="btn btn-dark btn-sm" id="av-skel">🦴 SKELETON</button>
      </div>
      <a href="?" class="btn btn-cyan btn-sm" style="text-decoration:none;">← VÀO GAME</a>
    </div>
  `;

  uiRoot.querySelector<HTMLSelectElement>('#av-role')?.addEventListener('change', (e) => {
    currentRole = (e.target as HTMLSelectElement).value as FoxRole;
    spawnRole();
  });
  uiRoot.querySelector<HTMLSelectElement>('#av-clip')?.addEventListener('change', (e) => {
    currentClip = (e.target as HTMLSelectElement).value;
    currentChar?.controller?.play(currentClip, { loop: true, timeScale });
  });
  uiRoot.querySelector<HTMLInputElement>('#av-spd')?.addEventListener('input', (e) => {
    timeScale = Number((e.target as HTMLInputElement).value);
    const lbl = uiRoot.querySelector('#av-spd-val');
    if (lbl) lbl.textContent = `${timeScale.toFixed(1)}x`;
    currentChar?.controller?.play(currentClip, { loop: true, timeScale });
  });
  uiRoot.querySelector('#av-play')?.addEventListener('click', (e) => {
    playing = !playing;
    (e.target as HTMLButtonElement).textContent = playing ? '⏸ DỪNG' : '▶ PHÁT';
  });
  uiRoot.querySelector('#av-skel')?.addEventListener('click', () => {
    showSkeleton = !showSkeleton;
    spawnRole();
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  let last = performance.now();
  let angle = 0;
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    angle += dt * 0.35;
    camera.position.set(Math.sin(angle) * 3.6, 1.8, Math.cos(angle) * 3.6);
    camera.lookAt(0, 0.9, 0);

    if (playing && currentChar) {
      currentChar.controller?.update(dt, 14, 0);
      for (const w of currentChar.wheels) w.rotation.x -= dt * 15;
    }
    renderer.render(scene, camera);
  };
  requestAnimationFrame(tick);
}
