// Liệt kê khoá âm thanh của game + đánh dấu khoá nào đã có file thay thế,
// rồi ghi bảng hướng dẫn vào docs/AUDIO.md. Chạy: npm run audio:manifest
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'src/data/audio-manifest.json'), 'utf8'));
const EXT = /\.(mp3|ogg|wav|m4a)$/i;

function filesIn(group) {
  const dir = path.join(root, 'src/assets/audio', group);
  if (!fs.existsSync(dir)) return new Map();
  return new Map(
    fs
      .readdirSync(dir)
      .filter((f) => EXT.test(f))
      .map((f) => [f.replace(EXT, '').toLowerCase(), f]),
  );
}

const lines = [
  '# Âm thanh & lồng tiếng — CHIẾN DỊCH 141',
  '',
  'Game tự **quét thư mục lúc build**. Thả file `<khoá>.mp3|ogg|wav|m4a` vào đúng thư mục rồi chạy lại `npm run dev` / `npm run build`:',
  'file thật sẽ thay cho tiếng tổng hợp (Web Audio). Thiếu file thì game vẫn chạy bằng tiếng tổng hợp.',
  '',
  '- `src/assets/audio/sfx/` — hiệu ứng âm thanh',
  '- `src/assets/audio/voice/` — lồng tiếng cutscene / bong bóng thoại (mã thoại = tên file)',
  '- `src/assets/audio/music/bg.*` — thay nhạc nền mặc định `public/music/bg.mp3`',
  '',
  'Bảng này sinh tự động bằng `npm run audio:manifest` (✅ = đã có file).',
  '',
];
let missing = 0;
for (const [group, title] of [
  ['music', 'Nhạc nền'],
  ['sfx', 'Hiệu ứng âm thanh'],
  ['voice', 'Lồng tiếng'],
]) {
  const have = filesIn(group);
  lines.push(`## ${title} (\`src/assets/audio/${group}/\`)`, '', '| Khoá / tên file | Có file | Nội dung |', '| --- | --- | --- |');
  for (const [key, desc] of Object.entries(manifest[group] ?? {})) {
    const file = have.get(key);
    if (!file) missing++;
    lines.push(`| \`${key}\` | ${file ? `✅ ${file}` : '—'} | ${String(desc).replace(/\|/g, '\\|')} |`);
  }
  const unknown = [...have.keys()].filter((k) => !(k in (manifest[group] ?? {})));
  if (unknown.length > 0) lines.push('', `> File không khớp khoá nào (bị bỏ qua): ${unknown.map((k) => `\`${have.get(k)}\``).join(', ')}`);
  lines.push('');
}
fs.writeFileSync(path.join(root, 'docs/AUDIO.md'), lines.join('\n'));
console.log(lines.join('\n'));
console.log(`\nĐã ghi docs/AUDIO.md — còn ${missing} khoá đang dùng âm thanh tổng hợp / mặc định.`);
