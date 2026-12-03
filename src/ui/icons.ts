import type { BuffType } from '../config';

/**
 * Icon SVG lấy từ bộ Lucide (https://lucide.dev, giấy phép ISC), nét 24×24.
 * Dùng chung cho HUD (inline SVG) và icon buff trên đường (vẽ ra CanvasTexture).
 */
const PATHS: Record<BuffType | 'invincible', string> = {
  // lucide: siren — CSGT dọn đường
  csgt:
    '<path d="M7 18v-6a5 5 0 1 1 10 0v6"/><path d="M5 21a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-1a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2z"/>' +
    '<path d="M21 12h1"/><path d="M18.5 4.5 18 5"/><path d="M2 12h1"/><path d="M12 2v1"/><path d="m4.929 4.929.707.707"/><path d="M12 12v6"/>',
  // lucide: shield — CSCĐ hộ tống
  cscd:
    '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  // lucide: magnet — máy hút bụi hút tiền
  vacuum: '<path d="m6 15-4-4 6.75-6.77a7.79 7.79 0 0 1 11 11L13 22l-4-4 6.39-6.36a2.14 2.14 0 0 0-3-3L6 15"/><path d="m5 8 4 4"/><path d="m12 15 4 4"/>',
  // lucide: coins — nhân đôi tiền
  double:
    '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/><path d="m16.71 13.88.7.71-2.82 2.82"/>',
  // lucide: sparkles — x2 EXP (Endless)
  exp:
    '<path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.13-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0L14.06 8.5A2 2 0 0 0 15.5 9.94l6.14 1.58a.5.5 0 0 1 0 .96L15.5 14.06a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/>',
  // lucide: shield-check — bất tử ngắn sau khi vỡ khiên / hết CSGT
  invincible:
    '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
};

export type IconName = keyof typeof PATHS;

/** Màu chủ đạo từng buff */
export const BUFF_COLORS: Record<IconName, string> = {
  csgt: '#f5d90a',
  cscd: '#38bdf8',
  vacuum: '#ff4fd8',
  double: '#ffcd00',
  exp: '#a855f7',
  invincible: '#a3e635',
};

/** Chuỗi <svg> hoàn chỉnh */
export function iconSvg(name: IconName, color = 'currentColor', strokeWidth = 2.2): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" ` +
    `stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`
  );
}

/** Data URL để nạp vào <img> / vẽ lên canvas */
export function iconDataUrl(name: IconName, color: string, strokeWidth = 2.2): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconSvg(name, color, strokeWidth))}`;
}
