import { CLUB } from '../config';
import type { RunSummary } from '../systems/ScoreSystem';
import { vnd } from './kit';

export interface ShareCardInfo {
  summary: RunSummary;
  playerName: string;
  modeLabel: string;
  /** Khung hình 3D cảnh kết quả (canvas WebGL vừa render xong) — null thì vẽ nền đêm thay thế */
  scene: HTMLCanvasElement | null;
}

const W = 1080;
const H = 1350;
/** Phần ảnh 3D ở trên */
const SCENE_H = 840;

const TITLE: Record<RunSummary['reason'], { text: string; color: string }> = {
  win: { text: 'BẮT GỌN!', color: '#22c55e' },
  crash: { text: 'NGÃ XE', color: '#ef4444' },
  escape: { text: 'CƯỚP TẨU THOÁT', color: '#f97316' },
};

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Vẽ ảnh 3D theo kiểu "cover" (lấy phần trên ~70% khung hình, nơi nhân vật đứng) */
function drawScene(g: CanvasRenderingContext2D, src: HTMLCanvasElement): void {
  const sw = src.width;
  const sh = src.height * 0.72;
  const target = W / SCENE_H;
  let cw = sw;
  let ch = sw / target;
  if (ch > sh) {
    ch = sh;
    cw = sh * target;
  }
  const cx = (sw - cw) / 2;
  const cy = Math.max(0, (sh - ch) * 0.35);
  g.drawImage(src, cx, cy, cw, ch, 0, 0, W, SCENE_H);
}

/** Nền thay thế khi không chụp được cảnh 3D: trời đêm + phố xa */
function drawFallback(g: CanvasRenderingContext2D): void {
  const sky = g.createLinearGradient(0, 0, 0, SCENE_H);
  sky.addColorStop(0, '#0b1230');
  sky.addColorStop(1, '#1e3a8a');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, SCENE_H);
  g.fillStyle = '#0a0f24';
  for (let x = 0; x < W; x += 90) {
    const h = 180 + ((x * 37) % 220);
    g.fillRect(x, SCENE_H - h, 80, h);
    g.fillStyle = 'rgba(253,230,138,0.55)';
    for (let y = SCENE_H - h + 20; y < SCENE_H - 20; y += 36) g.fillRect(x + 14, y, 16, 12);
    g.fillStyle = '#0a0f24';
  }
}

/** Ảnh chia sẻ 1080×1350 (tỉ lệ 4:5 hợp mạng xã hội): cảnh 3D cuối ván + bảng thành tích */
export function drawShareCard(info: ShareCardInfo): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  if (!g) return canvas;
  const s = info.summary;

  // 1. Nền + cảnh 3D
  g.fillStyle = '#0b1020';
  g.fillRect(0, 0, W, H);
  try {
    if (info.scene) drawScene(g, info.scene);
    else drawFallback(g);
  } catch {
    drawFallback(g);
  }
  // Viền tối 4 góc + chuyển dần xuống bảng thành tích
  const vig = g.createRadialGradient(W / 2, SCENE_H * 0.45, SCENE_H * 0.3, W / 2, SCENE_H * 0.45, SCENE_H * 0.85);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = vig;
  g.fillRect(0, 0, W, SCENE_H);
  const fade = g.createLinearGradient(0, SCENE_H - 260, 0, SCENE_H + 40);
  fade.addColorStop(0, 'rgba(11,16,32,0)');
  fade.addColorStop(1, 'rgba(11,16,32,1)');
  g.fillStyle = fade;
  g.fillRect(0, SCENE_H - 260, W, 300);

  // 2. Logo góc trên trái
  g.textBaseline = 'alphabetic';
  g.font = '700 30px "Playpen Sans", sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillText('TỔ CÔNG TÁC ĐẶC BIỆT', 56, 92);
  g.font = '86px "Anton SC", Impact, sans-serif';
  g.lineJoin = 'round';
  g.lineWidth = 12;
  g.strokeStyle = '#7f1d1d';
  g.strokeText('CHIẾN DỊCH 141', 52, 182);
  g.fillStyle = '#ffcd00';
  g.fillText('CHIẾN DỊCH 141', 52, 182);

  // 3. Dấu kết quả (đóng dấu nghiêng góc phải)
  const t = TITLE[s.reason];
  g.save();
  g.translate(W - 230, 150);
  g.rotate(-0.12);
  g.font = '64px "Anton SC", Impact, sans-serif';
  const tw = g.measureText(t.text).width + 60;
  roundRect(g, -tw / 2, -58, tw, 96, 18);
  g.fillStyle = 'rgba(11,16,32,0.55)';
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = t.color;
  g.stroke();
  g.fillStyle = t.color;
  g.textAlign = 'center';
  g.fillText(t.text, 0, 14);
  g.restore();

  // 4. Bảng thành tích
  const px = 56;
  let y = SCENE_H + 6;
  g.textAlign = 'left';
  g.font = '700 38px "Playpen Sans", sans-serif';
  g.fillStyle = '#ffffff';
  g.fillText(info.playerName, px, y);
  g.font = '600 28px "Playpen Sans", sans-serif';
  g.fillStyle = '#93c5fd';
  g.fillText(info.modeLabel, px, y + 44);
  if (s.won && s.stars > 0) {
    g.font = '54px sans-serif';
    g.textAlign = 'right';
    g.fillStyle = '#facc15';
    g.fillText('★'.repeat(s.stars) + '☆'.repeat(3 - s.stars), W - px, y + 30);
    g.textAlign = 'left';
  }
  y += 70;
  g.font = '600 30px "Playpen Sans", sans-serif';
  g.fillStyle = '#fde68a';
  g.fillText('ĐIỂM', px, y + 46);
  g.font = '168px "Anton SC", Impact, sans-serif';
  const score = s.finalScore.toLocaleString('vi-VN');
  const sg = g.createLinearGradient(0, y + 40, 0, y + 200);
  sg.addColorStop(0, '#ffffff');
  sg.addColorStop(1, '#fde68a');
  g.lineWidth = 10;
  g.strokeStyle = '#7f1d1d';
  g.strokeText(score, px + 120, y + 196);
  g.fillStyle = sg;
  g.fillText(score, px + 120, y + 196);

  // 3 ô số liệu
  y += 218;
  const stats: Array<[string, string]> = [
    [`${s.distance.toLocaleString('vi-VN')} m`, 'Quãng đường'],
    [vnd(s.moneyEarned), 'Thu hồi'],
    [String(s.dodgeCount), 'Né đòn'],
  ];
  const gap = 20;
  const bw = (W - px * 2 - gap * 2) / 3;
  stats.forEach(([v, label], i) => {
    const bx = px + i * (bw + gap);
    roundRect(g, bx, y, bw, 104, 22);
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(253,230,138,0.45)';
    g.stroke();
    g.textAlign = 'center';
    g.font = '46px "Anton SC", Impact, sans-serif';
    g.fillStyle = '#facc15';
    g.fillText(v, bx + bw / 2, y + 56, bw - 24);
    g.font = '600 24px "Playpen Sans", sans-serif';
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.fillText(label, bx + bw / 2, y + 90);
  });

  // 5. Chân thẻ: dải cảnh báo vàng đen + tên CLB
  const fy = H - 40;
  g.save();
  g.beginPath();
  g.rect(0, fy, W, 40);
  g.clip();
  for (let x = -40; x < W + 40; x += 56) {
    g.fillStyle = '#facc15';
    g.beginPath();
    g.moveTo(x, fy + 40);
    g.lineTo(x + 28, fy);
    g.lineTo(x + 56, fy);
    g.lineTo(x + 28, fy + 40);
    g.closePath();
    g.fill();
  }
  g.restore();
  g.textAlign = 'center';
  g.font = '600 26px "Playpen Sans", sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.7)';
  g.fillText(`${CLUB.NAME} · Bạn có bắt kịp tên cướp không?`, W / 2, fy - 16);
  return canvas;
}
