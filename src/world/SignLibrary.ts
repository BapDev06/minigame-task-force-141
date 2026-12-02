import * as THREE from 'three';

/**
 * Thư viện biển hiệu / poster cho 2 bên đường, QUÉT THƯ MỤC lúc build (Vite import.meta.glob):
 * - src/assets/signs/building/*  → biển hiệu treo trên mặt tiền nhà (khuyên tỉ lệ 3:1, vd 900×300)
 * - src/assets/signs/wall/*      → poster / tranh tường dán ở tầng trệt (khuyên tỉ lệ 2:1, vd 800×400)
 * Chỉ cần thả file .png/.jpg/.webp/.svg vào thư mục rồi build lại, game tự random.
 * Thư mục trống → dùng biển tự vẽ bằng canvas.
 */
const BUILDING_FILES = import.meta.glob('../assets/signs/building/*.{png,jpg,jpeg,webp,svg}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const WALL_FILES = import.meta.glob('../assets/signs/wall/*.{png,jpg,jpeg,webp,svg}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

/** Tên tiệm dự phòng khi thư mục biển hiệu nhà trống */
const FALLBACK_SHOPS: ReadonlyArray<[string, string, string]> = [
  ['TẠP HÓA', '#dc2626', '#fef3c7'],
  ['PHỞ BÒ', '#0e7490', '#ecfeff'],
  ['CƠM TẤM', '#b45309', '#fff7ed'],
  ['SỬA XE', '#1d4ed8', '#eff6ff'],
  ['NHÀ THUỐC', '#15803d', '#f0fdf4'],
  ['TIỆM VÀNG', '#a16207', '#fefce8'],
];

function loadAll(files: Record<string, string>): THREE.Texture[] {
  const loader = new THREE.TextureLoader();
  return Object.keys(files)
    .sort()
    .map((k) => {
      const t = loader.load(files[k]);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    });
}

function shopSign(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 256;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = bg;
    g.fillRect(0, 0, 768, 256);
    g.strokeStyle = fg;
    g.lineWidth = 12;
    g.strokeRect(14, 14, 740, 228);
    g.fillStyle = fg;
    g.font = 'bold 130px "Anton SC", Impact, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 384, 136);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const SignLibrary = {
  /** Ảnh biển hiệu nhà (đã nạp từ thư mục, hoặc tự vẽ) */
  buildingTextures(): THREE.Texture[] {
    const loaded = loadAll(BUILDING_FILES);
    return loaded.length > 0 ? loaded : FALLBACK_SHOPS.map(([t, b, f]) => shopSign(t, b, f));
  },

  /** Ảnh poster / tranh tường (có thể rỗng: khi đó chỉ dùng graffiti tự vẽ) */
  wallTextures(): THREE.Texture[] {
    return loadAll(WALL_FILES);
  },

  get buildingFileCount(): number {
    return Object.keys(BUILDING_FILES).length;
  },

  get wallFileCount(): number {
    return Object.keys(WALL_FILES).length;
  },
};
