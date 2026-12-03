// Liệt kê khoá âm thanh của game, đánh dấu khoá nào đã có file thay thế, rồi TỰ SINH:
// - src/assets/audio/README.md (tổng quan) + README.md trong sfx/, voice/, music/
// - docs/AUDIO.md (bản tổng hợp cho tài liệu dự án)
// Chạy: npm run audio:manifest  (nguồn dữ liệu: src/data/audio-manifest.json)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'src/data/audio-manifest.json'), 'utf8'));
const EXT = /\.(mp3|ogg|wav|m4a)$/i;
const AUDIO_DIR = path.join(root, 'src/assets/audio');

/** Mô tả chung từng nhóm: dùng làm phần đầu README trong thư mục */
const GROUPS = {
  music: {
    title: 'Nhạc nền',
    intro: [
      'Đặt file `bg.mp3` (hoặc .ogg/.wav/.m4a) ở đây để thay nhạc nền mặc định `public/music/bg.mp3`.',
      'Nhạc chỉ bắt đầu khi vào chạy (sau cảnh mở đầu), tự vặn nhỏ khi có cutscene / lồng tiếng.',
    ],
    spec: ['Lặp liền mạch (điểm cuối nối khớp điểm đầu)', 'Stereo, 44,1 kHz, MP3 128–192 kbps', 'Âm lượng chuẩn khoảng -14 LUFS, dung lượng nên < 4 MB'],
  },
  sfx: {
    title: 'Hiệu ứng âm thanh',
    intro: [
      'Mỗi file thay 1 tiếng tổng hợp của game. Tên file = khoá (không phân biệt hoa thường), ví dụ `money.mp3`, `crash.ogg`.',
      'Khoá nào chưa có file thì game vẫn phát tiếng tổng hợp sẵn có.',
    ],
    spec: ['Mono hoặc stereo, 44,1 kHz; MP3/OGG cho nhẹ', 'Cắt sát đầu (không khoảng lặng ở đầu file) để phát tức thì', 'Chuẩn hoá đỉnh khoảng -1 dBFS; file ngắn nên < 100 KB'],
  },
  voice: {
    title: 'Lồng tiếng',
    intro: [
      'Lồng tiếng cho phụ đề cutscene và bong bóng thoại. Tên file = mã thoại, ví dụ `cs0_1.mp3`.',
      'Mã cutscene tự sinh theo thứ tự shot: `<mã cutscene>_<số thứ tự shot>`. Câu thoại trong bảng là chữ đang hiện trên màn hình — đọc đúng nội dung đó.',
      'Khi đang phát lồng tiếng, nhạc nền tự vặn nhỏ.',
    ],
    spec: ['Mono, 44,1 kHz, MP3 96–128 kbps', 'Thu khô (ít vang), cắt sát đầu/cuối', 'Độ dài nên khớp thời gian đọc câu (khoảng 1s cho mỗi 15 ký tự)'],
  },
};

function filesIn(group) {
  const dir = path.join(AUDIO_DIR, group);
  if (!fs.existsSync(dir)) return new Map();
  return new Map(
    fs
      .readdirSync(dir)
      .filter((f) => EXT.test(f))
      .map((f) => [f.replace(EXT, '').toLowerCase(), f]),
  );
}

/**
 * Ưu đãi voucher lấy từ src/data/ending.ts (VOUCHER.PERCENT / CUSTOM_DEAL) để lời thoại cần thu âm
 * khớp đúng chữ đang hiện trong game. Trong manifest dùng {DEAL} / {DEAL_UPPER} / {DEAL_CAP}.
 */
function readDeal() {
  const src = fs.readFileSync(path.join(root, 'src/data/ending.ts'), 'utf8');
  const custom = /CUSTOM_DEAL:\s*'([^']*)'/.exec(src)?.[1] ?? '';
  const percent = /PERCENT:\s*(\d+(?:\.\d+)?)/.exec(src)?.[1] ?? '50';
  const deal = custom || `giảm ${percent}%`;
  return { DEAL: deal, DEAL_UPPER: deal.toUpperCase(), DEAL_CAP: deal.charAt(0).toUpperCase() + deal.slice(1) };
}
const DEAL_VARS = readDeal();
const fill = (t) => String(t).replace(/\{(DEAL|DEAL_UPPER|DEAL_CAP)\}/g, (_, k) => DEAL_VARS[k]);

/** Mục manifest có thể là chuỗi (mô tả) hoặc { desc, hint } */
function entry(v) {
  return typeof v === 'string' ? { desc: fill(v), hint: '' } : { desc: fill(v.desc ?? ''), hint: fill(v.hint ?? '') };
}

const esc = (t) => String(t).replace(/\|/g, '\\|');
const AUTO = '<!-- File này sinh tự động bằng `npm run audio:manifest` — sửa nội dung trong src/data/audio-manifest.json -->';

function groupTable(group) {
  const have = filesIn(group);
  const rows = ['| Tên file (khoá) | Đã có | Nội dung | Yêu cầu |', '| --- | --- | --- | --- |'];
  let missing = 0;
  for (const [key, raw] of Object.entries(manifest[group] ?? {})) {
    const { desc, hint } = entry(raw);
    const file = have.get(key);
    if (!file) missing++;
    rows.push(`| \`${key}.mp3\` | ${file ? `✅ ${file}` : '—'} | ${esc(desc)} | ${esc(hint)} |`);
  }
  const unknown = [...have.keys()].filter((k) => !(k in (manifest[group] ?? {})));
  if (unknown.length > 0) rows.push('', `> ⚠️ File không khớp khoá nào (bị bỏ qua): ${unknown.map((k) => `\`${have.get(k)}\``).join(', ')}`);
  return { rows, missing };
}

let totalMissing = 0;
const docLines = [
  '# Âm thanh & lồng tiếng — CHIẾN DỊCH 141',
  '',
  AUTO,
  '',
  'Game tự **quét thư mục `src/assets/audio/` lúc build**. Thả file đúng tên vào đúng thư mục rồi chạy lại `npm run dev` / `npm run build`: file thật thay cho tiếng tổng hợp (Web Audio). Thiếu file thì game vẫn chạy bình thường.',
  '',
];

for (const [group, info] of Object.entries(GROUPS)) {
  const { rows, missing } = groupTable(group);
  totalMissing += missing;
  const readme = [
    `# ${info.title} (\`src/assets/audio/${group}/\`)`,
    '',
    AUTO,
    '',
    ...info.intro.map((l) => `- ${l}`),
    '',
    '## Định dạng khuyên dùng',
    '',
    ...info.spec.map((l) => `- ${l}`),
    '- Định dạng nhận: `.mp3`, `.ogg`, `.wav`, `.m4a`',
    '',
    `## Danh sách file cần (${Object.keys(manifest[group] ?? {}).length - missing}/${Object.keys(manifest[group] ?? {}).length} đã có)`,
    '',
    ...rows,
    '',
  ];
  fs.mkdirSync(path.join(AUDIO_DIR, group), { recursive: true });
  fs.writeFileSync(path.join(AUDIO_DIR, group, 'README.md'), readme.join('\n'));
  docLines.push(`## ${info.title} (\`src/assets/audio/${group}/\`)`, '', ...rows, '');
}

const overview = [
  '# Âm thanh thay thế (`src/assets/audio/`)',
  '',
  AUTO,
  '',
  'Thả file vào thư mục con, build lại là game tự dùng. Xem README trong từng thư mục để biết cần file nào, nội dung gì:',
  '',
  '| Thư mục | Dùng cho |',
  '| --- | --- |',
  '| [`sfx/`](sfx/README.md) | Hiệu ứng âm thanh (nhặt tiền, va chạm, còi, nổ...) |',
  '| [`voice/`](voice/README.md) | Lồng tiếng cutscene & bong bóng thoại |',
  '| [`music/`](music/README.md) | Nhạc nền (`bg.mp3`) |',
  '',
  `Hiện còn **${totalMissing}** khoá dùng âm thanh tổng hợp / mặc định. Thêm khoá mới: sửa \`src/data/audio-manifest.json\` rồi gọi khoá đó trong \`AudioSystem\`.`,
  '',
];
fs.writeFileSync(path.join(AUDIO_DIR, 'README.md'), overview.join('\n'));
fs.writeFileSync(path.join(root, 'docs/AUDIO.md'), docLines.join('\n'));
console.log(`Đã sinh README trong src/assets/audio (+ sfx, voice, music) và docs/AUDIO.md — còn ${totalMissing} khoá chưa có file.`);
