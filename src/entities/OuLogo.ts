import logoUrl from '../assets/brand/ou-logo.png';

/**
 * Logo Trường ĐH Mở TP.HCM (ảnh nền trong suốt `src/assets/brand/ou-logo.png`).
 * Ảnh tải 1 lần; vẽ lên canvas texture khi tải xong rồi báo texture cập nhật.
 */
let image: HTMLImageElement | null = null;
const waiting: Array<() => void> = [];

function load(): HTMLImageElement {
  if (image) return image;
  const img = new Image();
  img.onload = () => {
    for (const cb of waiting.splice(0)) cb();
  };
  img.src = logoUrl;
  image = img;
  return img;
}

/** Vẽ logo vừa khung rộng `w` (giữ tỉ lệ), tâm (cx, cy); `done` gọi khi vẽ trễ (để set needsUpdate) */
export function drawOuLogo(g: CanvasRenderingContext2D, cx: number, cy: number, w: number, done?: () => void): void {
  const img = load();
  const draw = (): void => {
    const h = (w * img.naturalHeight) / Math.max(1, img.naturalWidth);
    g.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  };
  // Ảnh đã sẵn: vẽ ngay (texture tạo sau sẽ tự tải canvas), chưa thì vẽ khi tải xong rồi báo `done`
  if (img.complete && img.naturalWidth > 0) draw();
  else
    waiting.push(() => {
      draw();
      done?.();
    });
}
