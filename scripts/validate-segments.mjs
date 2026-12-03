import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SEGMENTS_DIR = path.resolve(__dirname, '../src/data/segments');
/** Đoạn đường màn hướng dẫn (không vào danh sách chọn ngẫu nhiên, vẫn phải hợp lệ) */
const TUTORIAL_DIR = path.resolve(__dirname, '../src/data/tutorial');

const SEGMENT_LENGTH = 120;
const SAFE_MARGIN = 10;
const MIN_ROW_GAP_TIME = 0.6;
const VALIDATE_MAX_SPEED = 28;
const MIN_ROW_GAP_METERS = MIN_ROW_GAP_TIME * VALIDATE_MAX_SPEED;
const ROW_MERGE_TOLERANCE = 2.0;

const OBSTACLE_RULES = {
  motorbike: { avoid: 'lane', length: 2.0, multiLane: false },
  taxi: { avoid: 'lane', length: 4.0, multiLane: false },
  bus: { avoid: 'lane', length: 6.2, multiLane: false },
  cargoTricycle: { avoid: 'lane', length: 3.1, multiLane: false },
  pothole: { avoid: 'jump', length: 1.7, multiLane: false },
  lowBarrier: { avoid: 'jump', length: 0.55, multiLane: true },
  streetVendor: { avoid: 'jump', length: 1.35, multiLane: false },
  hangingSign: { avoid: 'slide', length: 0.45, multiLane: true },
  boomGate: { avoid: 'slide', length: 0.3, multiLane: true },
  clothesline: { avoid: 'slide', length: 0.28, multiLane: true, onlyBiome: 'residential' },
  barrels: { avoid: 'jump', length: 0.9, multiLane: true },
  fallenPole: { avoid: 'jump', length: 0.55, multiLane: true },
  brokenPole: { avoid: 'slide', length: 0.55, multiLane: true },
  rampTruck: { avoid: 'ramp', length: 13.6, width: 2.0, multiLane: false },
  containerTruck: { avoid: 'ramp', length: 11.4, width: 2.0, multiLane: false },
  crossroad: { avoid: 'none', length: 12, multiLane: true },
  sedan: { avoid: 'lane', length: 4.2, multiLane: false },
  coach: { avoid: 'lane', length: 8.4, multiLane: false },
  pedestrian: { avoid: 'lane', length: 0.6, multiLane: false },
  overpassPillar: { avoid: 'lane', length: 1.4, multiLane: false },
  overpass: { avoid: 'none', length: 1.4, multiLane: true },
  fallenBillboard: { avoid: 'slide', length: 0.5, multiLane: true },
  scaffoldDebris: { avoid: 'jump', length: 1.2, multiLane: true },
};
const OVERPASS_CLEAR_AFTER = 28;
const TRUCK_CHAIN_GAP = 12;
const VALID_DIRS = new Set(['same', 'oncoming', 'parked']);
// Bề rộng xe (xe ngã tư quay ngang nên chiều dài theo Z = bề rộng)
const VEHICLE_WIDTH = { motorbike: 0.85, taxi: 1.6, bus: 1.85, cargoTricycle: 1.38, sedan: 1.62, coach: 1.9, pedestrian: 0.6 };

/** Làn bị chặn thật sự (xe ngã tư chặn từ mép đường vào tới `lane`) */
function blockedLanes(obs, lanes) {
  if (obs.enter === 'left') return [0, 1, 2].filter((l) => l <= obs.lane);
  if (obs.enter === 'right') return [0, 1, 2].filter((l) => l >= obs.lane);
  return lanes;
}

const VALID_BIOMES = new Set(['city', 'residential']);
const VALID_LANES = new Set([0, 1, 2]);
const VALID_MONEY_KINDS = new Set(['trail', 'bundle', 'stack']);

/** Đoàn xe tải so le nhiều làn: phải luôn còn hành lang mặt đất liền mạch (xem SegmentSchema.ts) */
const CORRIDOR_SWITCH_M = 6;
function groundCorridorBlockedAt(entries, z0, z1) {
  const STEP = 0.5;
  let reach = null;
  const co = [0, 0, 0];
  for (let z = z0; z <= z1 + 1e-6; z += STEP) {
    const open = [true, true, true];
    for (const e of entries) if (e.hard && e.zStart <= z && z <= e.zEnd) for (const l of e.lanes) open[l] = false;
    if (reach === null) reach = [...open];
    const r = reach;
    for (let l = 0; l < 3; l++) co[l] = open[l] && !r[l] && ((l > 0 && r[l - 1]) || (l < 2 && r[l + 1])) ? co[l] + STEP : 0;
    reach = open.map((o, l) => o && (r[l] || co[l] >= CORRIDOR_SWITCH_M));
    if (!reach.some(Boolean)) return z;
  }
  return null;
}

function validateSegment(seg, maxLength = SEGMENT_LENGTH * 3) {
  const errors = [];
  if (!seg || typeof seg !== 'object') {
    return ['File JSON phải là một object'];
  }

  if (typeof seg.id !== 'string' || seg.id.trim() === '') errors.push('Thiếu hoặc sai trường id');
  if (!VALID_BIOMES.has(seg.biome)) errors.push(`biome không hợp lệ: ${seg.biome}`);
  if (![1, 2, 3].includes(seg.difficulty)) errors.push(`difficulty phải là 1|2|3 (nhận: ${seg.difficulty})`);
  if (typeof seg.length !== 'number' || seg.length % SEGMENT_LENGTH !== 0 || seg.length < SEGMENT_LENGTH || seg.length > maxLength)
    errors.push(`length phải là 120, 240 hoặc 360 (nhận: ${seg.length})`);
  if (!Array.isArray(seg.obstacles)) errors.push('obstacles phải là mảng');
  if (!Array.isArray(seg.money)) errors.push('money phải là mảng');
  if (!Array.isArray(seg.buffSlots)) errors.push('buffSlots phải là mảng');

  if (errors.length > 0) return errors;

  const spans = [];
  const overpassEnds = [];
  const segLen = typeof seg.length === 'number' ? seg.length : SEGMENT_LENGTH;

  seg.obstacles.forEach((obs, idx) => {
    const rule = OBSTACLE_RULES[obs.type];
    if (!rule) {
      errors.push(`obstacles[${idx}]: loại vật cản không hợp lệ "${obs.type}"`);
      return;
    }

    if (!VALID_LANES.has(obs.lane)) {
      errors.push(`obstacles[${idx}]: lane phải thuộc 0|1|2`);
    }

    const lanes =
      Array.isArray(obs.lanes) && obs.lanes.length > 0
        ? [...new Set(obs.lanes)].sort((a, b) => a - b)
        : [obs.lane];

    for (const ln of lanes) {
      if (!VALID_LANES.has(ln)) {
        errors.push(`obstacles[${idx}]: lanes chứa làn không hợp lệ (${ln})`);
      }
    }
    if (lanes.length > 1 && !rule.multiLane) {
      errors.push(`obstacles[${idx}]: loại "${obs.type}" không hỗ trợ phủ nhiều làn`);
    }
    if (lanes.length > 1) {
      for (let i = 1; i < lanes.length; i++) {
        if (lanes[i] - lanes[i - 1] !== 1) {
          errors.push(`obstacles[${idx}]: lanes phải liền kề nhau (${lanes.join(',')})`);
          break;
        }
      }
    }

    if (rule.onlyBiome && rule.onlyBiome !== seg.biome) {
      errors.push(
        `obstacles[${idx}]: "${obs.type}" chỉ được có ở biome "${rule.onlyBiome}", không được dùng trong "${seg.biome}"`,
      );
    }

    if (typeof obs.z !== 'number' || Number.isNaN(obs.z)) {
      errors.push(`obstacles[${idx}]: z phải là số`);
      return;
    }

    if (obs.enter !== undefined) {
      if (obs.enter !== 'left' && obs.enter !== 'right') errors.push(`obstacles[${idx}]: enter phải là left|right`);
      if (rule.avoid !== 'lane') errors.push(`obstacles[${idx}]: chỉ xe cộ mới lao ra từ ngã tư`);
    }
    if (obs.dir !== undefined && !VALID_DIRS.has(obs.dir)) errors.push(`obstacles[${idx}]: dir phải là same|oncoming|parked`);
    if (obs.type === 'overpass') {
      const blocked = [0, 1, 2].filter((l) => l !== obs.lane);
      spans.push({ obs, rule: { avoid: 'lane', length: 1.4 }, zStart: obs.z - 0.7, zEnd: obs.z + 0.7, lanes: blocked });
      overpassEnds.push(obs.z + 0.7);
      return;
    }
    if (rule.avoid === 'none') return;

    const zLen = obs.enter ? VEHICLE_WIDTH[obs.type] ?? rule.length : rule.length;
    const zStart = obs.z - zLen / 2;
    const zEnd = obs.z + zLen / 2;

    if (zStart < SAFE_MARGIN || zEnd > segLen - SAFE_MARGIN) {
      errors.push(
        `obstacles[${idx}] (${obs.type} tại z=${obs.z}): vi phạm vùng trống ${SAFE_MARGIN}m đầu/cuối (chiếm [${zStart.toFixed(1)}, ${zEnd.toFixed(1)}])`,
      );
    }

    spans.push({ obs, rule, zStart, zEnd, lanes: blockedLanes(obs, lanes) });
  });

  seg.money.forEach((m, idx) => {
    if (!VALID_LANES.has(m.lane)) errors.push(`money[${idx}]: lane phải thuộc 0|1|2`);
    if (!VALID_MONEY_KINDS.has(m.kind)) errors.push(`money[${idx}]: kind không hợp lệ "${m.kind}"`);
    if (typeof m.z !== 'number' || m.z < 0 || m.z > segLen) {
      errors.push(`money[${idx}]: z ngoài phạm vi [0, ${SEGMENT_LENGTH}]`);
      return;
    }

    // Đảm bảo vệt tiền không đặt trùng vào vật cản đổi làn (lane-only)
    const count = m.kind === 'trail' ? Math.max(1, m.count ?? 5) : 1;
    for (let i = 0; i < count; i++) {
      const mz = m.z + i * 2.6;
      for (const s of spans) {
        if (s.rule.avoid !== 'lane') continue;
        if (!s.lanes.includes(m.lane)) continue;
        if (mz >= s.zStart - 0.6 && mz <= s.zEnd + 0.6) {
          errors.push(
            `money[${idx}] (tờ #${i + 1} tại lane=${m.lane}, z=${mz.toFixed(1)}): đặt trùng vật cản đổi làn "${s.obs.type}"`,
          );
        }
      }
    }
  });

  seg.buffSlots.forEach((b, idx) => {
    if (!VALID_LANES.has(b.lane)) errors.push(`buffSlots[${idx}]: lane phải thuộc 0|1|2`);
    if (typeof b.z !== 'number' || b.z < SAFE_MARGIN || b.z > segLen - SAFE_MARGIN) {
      errors.push(`buffSlots[${idx}]: z phải nằm trong [${SAFE_MARGIN}, ${SEGMENT_LENGTH - SAFE_MARGIN}]`);
    }
  });

  // Gom các vật cản gần nhau thành hàng (row)
  // Chuỗi xe tải cùng làn (khe hở ≤ 12m) gộp thành 1 khối liền để nhảy nối nóc thùng
  const truckSpans = spans.filter((s) => s.rule.avoid === 'ramp').sort((a, b) => a.zStart - b.zStart);
  const merged = [];
  for (const t of truckSpans) {
    const prev = merged.find((m) => m.lanes.some((l) => t.lanes.includes(l)) && t.zStart <= m.zEnd + TRUCK_CHAIN_GAP);
    if (prev) prev.zEnd = Math.max(prev.zEnd, t.zEnd);
    else merged.push({ ...t, lanes: [...t.lanes] });
  }
  const sorted = [...spans.filter((s) => s.rule.avoid !== 'ramp'), ...merged].sort((a, b) => a.zStart - b.zStart);
  const rows = [];

  for (const s of spans) {
    for (const oz of overpassEnds) {
      if (s.obs.type !== 'overpass' && s.zStart > oz && s.zStart < oz + OVERPASS_CLEAR_AFTER) {
        errors.push(`obstacles (${s.obs.type} tại z=${s.obs.z}): quá sát sau chân cầu vượt (cần trống ${OVERPASS_CLEAR_AFTER}m)`);
      }
    }
  }

  for (const entry of sorted) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && entry.zStart <= lastRow.zEnd + ROW_MERGE_TOLERANCE) {
      lastRow.entries.push(entry);
      lastRow.zEnd = Math.max(lastRow.zEnd, entry.zEnd);
    } else {
      rows.push({ zStart: entry.zStart, zEnd: entry.zEnd, entries: [entry] });
    }
  }

  rows.forEach((row, rowIdx) => {
    const hardBlocked = [false, false, false];
    for (const entry of row.entries) {
      // Xe tải coi như chặn làn ở mặt đất (cẩn thận hơn mức cần) để luôn còn 1 làn trống
      if (entry.rule.avoid === 'lane' || entry.rule.avoid === 'ramp') {
        for (const ln of entry.lanes) hardBlocked[ln] = true;
      }
    }

    const hasTruck = row.entries.some((e) => e.rule.avoid === 'ramp');
    if (hasTruck) {
      const stuck = groundCorridorBlockedAt(
        row.entries.map((e) => ({ zStart: e.zStart, zEnd: e.zEnd, lanes: e.lanes, hard: e.rule.avoid === 'lane' || e.rule.avoid === 'ramp' })),
        row.zStart,
        row.zEnd,
      );
      if (stuck !== null) errors.push(`Hàng #${rowIdx + 1}: tại z=${stuck.toFixed(1)} không còn hành lang mặt đất liền mạch`);
    } else if (hardBlocked[0] && hardBlocked[1] && hardBlocked[2]) {
      errors.push(
        `Hàng #${rowIdx + 1} (z=${row.zStart.toFixed(1)}..${row.zEnd.toFixed(1)}): chặn kín cả 3 làn bằng vật cản đổi làn — không thể vượt qua`,
      );
    }

    if (rowIdx > 0) {
      const prevRow = rows[rowIdx - 1];
      const gap = row.zStart - prevRow.zEnd;
      if (gap < MIN_ROW_GAP_METERS) {
        errors.push(
          `Khoảng cách giữa hàng #${rowIdx} (${prevRow.zEnd.toFixed(1)}m) và hàng #${rowIdx + 1} (${row.zStart.toFixed(1)}m) là ${gap.toFixed(1)}m < tối thiểu ${MIN_ROW_GAP_METERS.toFixed(1)}m (${MIN_ROW_GAP_TIME}s ở ${VALIDATE_MAX_SPEED} m/s)`,
        );
      }
    }
  });

  return errors;
}

function main() {
  if (!fs.existsSync(SEGMENTS_DIR)) {
    console.error(`Không tìm thấy thư mục segment: ${SEGMENTS_DIR}`);
    process.exit(1);
  }

  const files = [SEGMENTS_DIR, TUTORIAL_DIR]
    .filter((d) => fs.existsSync(d))
    .flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(d, f)));

  if (files.length === 0) {
    console.error('Không có file segment JSON nào để kiểm tra.');
    process.exit(1);
  }

  const seenIds = new Set();
  let totalErrors = 0;
  const all = [];
  for (const file of files) {
    try {
      all.push({ file: path.basename(file), data: JSON.parse(fs.readFileSync(file, 'utf8')) });
    } catch (err) {
      console.error(`✗ ${path.basename(file)}: JSON lỗi cú pháp — ${err.message}`);
      totalErrors += 1;
    }
  }
  // Map nối map: ghép chuỗi `next` thành 1 segment dài rồi mới kiểm tra (chỗ nối không cần 10m trống)
  const byId = new Map(all.map((e) => [e.data.id, e.data]));
  const usedTail = new Set();
  const targets = [];
  for (const { file, data } of all) {
    if (data.chainOnly) continue;
    if (!data.next) {
      targets.push({ file, data, maxLength: SEGMENT_LENGTH * 3, chainErrors: [] });
      continue;
    }
    const parts = [data];
    const chainErrors = [];
    let cur = data;
    while (cur.next) {
      const nxt = byId.get(cur.next);
      if (!nxt) {
        chainErrors.push(`next "${cur.next}" không tồn tại`);
        break;
      }
      if (!nxt.chainOnly) chainErrors.push(`${nxt.id} phải có "chainOnly": true`);
      if (nxt.biome !== data.biome) chainErrors.push(`${nxt.id} khác biome`);
      if (parts.includes(nxt) || parts.length >= 4) {
        chainErrors.push('chuỗi lặp hoặc quá 4 đoạn');
        break;
      }
      parts.push(nxt);
      usedTail.add(nxt.id);
      cur = nxt;
    }
    const merged = { id: parts.map((p) => p.id).join('+'), biome: data.biome, difficulty: Math.max(...parts.map((p) => p.difficulty)), length: 0, obstacles: [], money: [], buffSlots: [] };
    for (const p of parts) {
      const off = merged.length;
      merged.obstacles.push(...p.obstacles.map((o) => ({ ...o, z: o.z + off })));
      merged.money.push(...p.money.map((m) => ({ ...m, z: m.z + off })));
      merged.buffSlots.push(...p.buffSlots.map((b) => ({ ...b, z: b.z + off })));
      merged.length += p.length;
    }
    targets.push({ file: `${file} (+${parts.length - 1} đoạn nối)`, data: merged, maxLength: SEGMENT_LENGTH * 3 * 4, chainErrors });
  }
  for (const { file, data } of all) {
    if (data.chainOnly && !usedTail.has(data.id)) {
      console.error(`✗ ${file}: chainOnly nhưng không segment nào nối tới`);
      totalErrors += 1;
    }
  }

  for (const { file, data, maxLength, chainErrors } of targets) {
    const errors = [...chainErrors, ...validateSegment(data, maxLength)];
    if (data?.id) {
      if (seenIds.has(data.id)) {
        errors.push(`Trùng id segment "${data.id}"`);
      }
      seenIds.add(data.id);
    }

    if (errors.length > 0) {
      console.error(`✗ ${file} (${errors.length} lỗi):`);
      for (const msg of errors) {
        console.error(`    - ${msg}`);
      }
      totalErrors += errors.length;
    } else {
      console.log(
        `✓ ${file} — ${data.biome} | độ khó ${data.difficulty} | ${data.obstacles.length} vật cản`,
      );
    }
  }

  console.log(`\nĐã kiểm tra ${files.length} file → ${targets.length} segment chơi được (tổng lỗi: ${totalErrors}).`);
  if (totalErrors > 0) {
    process.exit(1);
  }
}

main();
