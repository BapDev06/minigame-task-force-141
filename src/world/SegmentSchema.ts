import { OBSTACLES, OVERPASS, SEGMENT, type Biome, type ObstacleType } from '../config';
import type { LaneIndex } from './LaneSystem';

export type SegmentDifficulty = 1 | 2 | 3;

export interface ObstaclePlacement {
  type: ObstacleType;
  lane: LaneIndex;
  /** Vị trí dọc theo segment tính từ đầu segment (0 → 120m) */
  z: number;
  /** Danh sách làn bị phủ (dành cho vật cản 1–3 làn như lowBarrier, clothesline...) */
  lanes?: LaneIndex[];
  /** Xe ở ngã tư: chờ trên đường ngang bên trái/phải rồi lao ra, chặn từ mép đường tới làn `lane` */
  enter?: 'left' | 'right';
  /** Chiều chạy của xe: mặc định cùng chiều; 'oncoming' = ngược chiều; 'parked' = đỗ yên */
  dir?: 'same' | 'oncoming' | 'parked';
}

export interface MoneyPlacement {
  lane: LaneIndex;
  z: number;
  kind: 'trail' | 'bundle' | 'stack';
  count?: number;
}

export interface BuffSlotPlacement {
  lane: LaneIndex;
  z: number;
}

export interface SegmentData {
  id: string;
  biome: Biome;
  difficulty: SegmentDifficulty;
  length: number;
  obstacles: ObstaclePlacement[];
  money: MoneyPlacement[];
  buffSlots: BuffSlotPlacement[];
  /**
   * Map nối map: id segment BẮT BUỘC đi ngay sau (vd. đoàn xe tải chạy xuyên qua chỗ nối).
   * Chỗ nối không cần 10m trống; chuỗi được ghép thành 1 segment dài lúc tải.
   */
  next?: string;
  /** Chỉ xuất hiện khi được nối sau segment khác (không bao giờ đứng 1 mình) */
  chainOnly?: boolean;
}

/**
 * Hàng có xe tải (đoàn xe nhiều làn so le): quét dọc theo z, phải luôn còn "hành lang mặt đất" liền mạch.
 * Được chuyển sang làn kề chỉ khi làn đó trống song song với làn đang đi ít nhất CORRIDOR_SWITCH_M mét.
 * Trả về z đầu tiên bị kẹt, hoặc null nếu đi được.
 */
const CORRIDOR_SWITCH_M = 6;
export function groundCorridorBlockedAt(entries: ReadonlyArray<{ zStart: number; zEnd: number; lanes: readonly number[]; hard: boolean }>, z0: number, z1: number): number | null {
  const STEP = 0.5;
  let reach: boolean[] | null = null;
  const co = [0, 0, 0];
  for (let z = z0; z <= z1 + 1e-6; z += STEP) {
    const open = [true, true, true];
    for (const e of entries) if (e.hard && e.zStart <= z && z <= e.zEnd) for (const l of e.lanes) open[l] = false;
    if (reach === null) reach = [...open];
    const r: boolean[] = reach;
    for (let l = 0; l < 3; l++) co[l] = open[l] && !r[l] && ((l > 0 && r[l - 1]) || (l < 2 && r[l + 1])) ? co[l] + STEP : 0;
    reach = open.map((o, l): boolean => o && (r[l] || co[l] >= CORRIDOR_SWITCH_M));
    if (!reach.some(Boolean)) return z;
  }
  return null;
}

/** Tối đa số đoạn trong 1 chuỗi nối */
export const MAX_CHAIN_PARTS = 4;

/**
 * Ghép các chuỗi `next` thành segment dài (id "a+b+c"), bỏ các đoạn chainOnly khỏi danh sách chọn.
 * Trả về danh sách segment chơi được + lỗi cấu trúc chuỗi (thiếu đoạn, khác biome, vòng lặp...).
 */
export function composeSegmentChains(all: readonly SegmentData[]): { playable: SegmentData[]; errors: string[] } {
  const byId = new Map(all.map((s) => [s.id, s]));
  const used = new Set<string>();
  const playable: SegmentData[] = [];
  const errors: string[] = [];
  for (const head of all) {
    if (head.chainOnly) continue;
    if (!head.next) {
      playable.push(head);
      continue;
    }
    const parts: SegmentData[] = [head];
    let cur = head;
    while (cur.next) {
      const nxt = byId.get(cur.next);
      if (!nxt) {
        errors.push(`${cur.id}: next "${cur.next}" không tồn tại`);
        break;
      }
      if (!nxt.chainOnly) errors.push(`${nxt.id}: được nối sau ${cur.id} nên phải có "chainOnly": true`);
      if (nxt.biome !== head.biome) errors.push(`${nxt.id}: biome khác đoạn đầu chuỗi ${head.id}`);
      if (parts.includes(nxt) || parts.length >= MAX_CHAIN_PARTS) {
        errors.push(`${head.id}: chuỗi nối bị lặp hoặc dài quá ${MAX_CHAIN_PARTS} đoạn`);
        break;
      }
      parts.push(nxt);
      used.add(nxt.id);
      cur = nxt;
    }
    playable.push(mergeChain(parts));
  }
  for (const s of all) if (s.chainOnly && !used.has(s.id)) errors.push(`${s.id}: chainOnly nhưng không segment nào nối tới`);
  return { playable, errors };
}

/** Nối các đoạn liên tiếp thành 1 segment (dời z theo chiều dài các đoạn trước) */
function mergeChain(parts: readonly SegmentData[]): SegmentData {
  const merged: SegmentData = {
    id: parts.map((p) => p.id).join('+'),
    biome: parts[0].biome,
    difficulty: Math.max(...parts.map((p) => p.difficulty)) as SegmentDifficulty,
    length: 0,
    obstacles: [],
    money: [],
    buffSlots: [],
  };
  for (const p of parts) {
    const off = merged.length;
    for (const o of p.obstacles) merged.obstacles.push({ ...o, z: o.z + off });
    for (const m of p.money) merged.money.push({ ...m, z: m.z + off });
    for (const b of p.buffSlots) merged.buffSlots.push({ ...b, z: b.z + off });
    merged.length += p.length;
  }
  return merged;
}

const VALID_BIOMES: readonly Biome[] = ['city', 'residential'];
const VALID_LANES = new Set<number>([0, 1, 2]);
const VALID_MONEY_KINDS = new Set<string>(['trail', 'bundle', 'stack']);

export function isObstacleType(value: string): value is ObstacleType {
  return Object.prototype.hasOwnProperty.call(OBSTACLES, value);
}

/** Lấy danh sách làn chuẩn hóa (đã sắp xếp tăng dần) của 1 vật cản */
export function resolveObstacleLanes(item: ObstaclePlacement): LaneIndex[] {
  if (item.lanes && item.lanes.length > 0) {
    return [...new Set(item.lanes)].sort((a, b) => a - b) as LaneIndex[];
  }
  return [item.lane];
}

/**
 * Các làn thực sự bị chặn khi người chơi chạy tới (xe ngã tư chặn từ mép đường vào tới `lane`).
 */
export function blockedLanesOf(item: ObstaclePlacement): LaneIndex[] {
  if (item.enter === 'left') return ([0, 1, 2] as LaneIndex[]).filter((l) => l <= item.lane);
  if (item.enter === 'right') return ([0, 1, 2] as LaneIndex[]).filter((l) => l >= item.lane);
  return resolveObstacleLanes(item);
}

/** Chiều dài theo trục Z (xe ngã tư quay ngang nên dùng bề rộng) */
export function zLengthOf(item: ObstaclePlacement): number {
  const spec = OBSTACLES[item.type];
  return item.enter ? spec.width : spec.length;
}

/**
 * Giãn 1 segment theo hệ số `factor` (≥ 1) khi chạy nhanh: mỗi "hàng" vật cản (các vật chồng nhau theo Z,
 * chuỗi xe tải cùng làn khe ≤ 12m) giữ nguyên bố cục bên trong — chỉ KHOẢNG TRỐNG giữa các hàng nhân factor.
 * Tiền/buff nằm giữa 2 hàng được nội suy tuyến tính. Chỉ giãn ra nên segment hợp lệ vẫn hợp lệ.
 */
export function stretchSegment(data: SegmentData, factor: number): SegmentData {
  type Span = { s: number; e: number; lane: number; ramp: boolean };
  const spans: Span[] = [];
  for (const o of data.obstacles) {
    if (!isObstacleType(o.type)) continue;
    const spec = OBSTACLES[o.type];
    const half = (o.type === 'overpass' ? OBSTACLES.overpassPillar.length : zLengthOf(o)) / 2;
    spans.push({ s: o.z - half, e: o.z + half, lane: o.lane, ramp: spec.avoid === 'ramp' });
  }
  spans.sort((a, b) => a.s - b.s);
  // Chuỗi xe tải cùng làn gộp trước, sau đó gộp mọi khối chồng nhau (dung sai 2m) thành hàng
  const chains: Span[] = [];
  for (const sp of spans) {
    const prev = sp.ramp ? chains.find((c) => c.ramp && c.lane === sp.lane && sp.s <= c.e + 12) : undefined;
    if (prev) prev.e = Math.max(prev.e, sp.e);
    else chains.push({ ...sp });
  }
  chains.sort((a, b) => a.s - b.s);
  const rows: { s: number; e: number }[] = [];
  for (const c of chains) {
    const last = rows[rows.length - 1];
    if (last && c.s <= last.e + 2) last.e = Math.max(last.e, c.e);
    else rows.push({ s: c.s, e: c.e });
  }
  // Ánh xạ z cũ → z mới: trong hàng giữ nguyên khoảng cách, giữa các hàng nội suy
  const newLen = data.length * factor;
  const map = (z: number): number => {
    let prevEnd = 0;
    let prevEndNew = 0;
    for (const r of rows) {
      const sNew = r.s * factor;
      if (z < r.s) return prevEndNew + ((z - prevEnd) / Math.max(1e-6, r.s - prevEnd)) * (sNew - prevEndNew);
      if (z <= r.e) return sNew + (z - r.s);
      prevEnd = r.e;
      prevEndNew = sNew + (r.e - r.s);
    }
    return prevEndNew + ((z - prevEnd) / Math.max(1e-6, data.length - prevEnd)) * (newLen - prevEndNew);
  };
  return {
    ...data,
    length: newLen,
    obstacles: data.obstacles.map((o) => ({ ...o, z: map(o.z) })),
    money: data.money.map((m) => ({ ...m, z: map(m.z) })),
    buffSlots: data.buffSlots.map((b) => ({ ...b, z: map(b.z) })),
  };
}

/**
 * Kiểm tra tính hợp lệ của 1 segment JSON theo đầy đủ quy tắc GDD & Phase 3.
 * Trả về danh sách lỗi (mảng rỗng = hợp lệ).
 */
export function validateSegmentData(
  raw: unknown,
  maxSpeed: number = SEGMENT.VALIDATE_MAX_SPEED,
  /** Segment ghép từ chuỗi nối được dài hơn 360m */
  maxLength: number = SEGMENT.LENGTH * 3,
): string[] {
  const errors: string[] = [];

  if (!raw || typeof raw !== 'object') {
    return ['Segment phải là một object JSON'];
  }

  const seg = raw as Partial<SegmentData>;

  if (typeof seg.id !== 'string' || seg.id.trim().length === 0) {
    errors.push('Thiếu hoặc sai trường id');
  }
  if (!seg.biome || !VALID_BIOMES.includes(seg.biome)) {
    errors.push(`biome không hợp lệ: ${String(seg.biome)}`);
  }
  if (seg.difficulty !== 1 && seg.difficulty !== 2 && seg.difficulty !== 3) {
    errors.push(`difficulty phải là 1, 2 hoặc 3 (nhận: ${String(seg.difficulty)})`);
  }
  // Segment dài cho các chuỗi xe tải: bội số 120m (120 / 240 / 360)
  if (typeof seg.length !== 'number' || seg.length % SEGMENT.LENGTH !== 0 || seg.length < SEGMENT.LENGTH || seg.length > maxLength) {
    errors.push(`length phải là 120, 240 hoặc 360m (nhận: ${String(seg.length)})`);
  }
  if (!Array.isArray(seg.obstacles)) {
    errors.push('obstacles phải là mảng');
  }
  if (!Array.isArray(seg.money)) {
    errors.push('money phải là mảng');
  }
  if (!Array.isArray(seg.buffSlots)) {
    errors.push('buffSlots phải là mảng');
  }

  if (errors.length > 0) {
    return errors;
  }

  const obstacles = seg.obstacles as ObstaclePlacement[];
  const money = seg.money as MoneyPlacement[];
  const buffSlots = seg.buffSlots as BuffSlotPlacement[];

  interface SpanEntry {
    index: number;
    item: ObstaclePlacement;
    zStart: number;
    zEnd: number;
    lanes: LaneIndex[];
  }

  const spans: SpanEntry[] = [];
  const overpassZs: number[] = [];

  obstacles.forEach((obs, idx) => {
    if (!isObstacleType(obs.type)) {
      errors.push(`obstacles[${idx}]: loại vật cản không hợp lệ "${String(obs.type)}"`);
      return;
    }

    const spec = OBSTACLES[obs.type];

    if (!VALID_LANES.has(obs.lane)) {
      errors.push(`obstacles[${idx}]: lane phải thuộc 0|1|2`);
    }

    const lanes = resolveObstacleLanes(obs);
    for (const ln of lanes) {
      if (!VALID_LANES.has(ln)) {
        errors.push(`obstacles[${idx}]: lanes chứa làn không hợp lệ ${String(ln)}`);
      }
    }
    if (lanes.length > 1 && !spec.multiLane) {
      errors.push(`obstacles[${idx}]: loại "${obs.type}" không hỗ trợ phủ nhiều làn`);
    }
    // Kiểm tra các làn phải liền kề nhau khi dùng multiLane
    if (lanes.length > 1) {
      for (let i = 1; i < lanes.length; i++) {
        if (lanes[i] - lanes[i - 1] !== 1) {
          errors.push(`obstacles[${idx}]: lanes phải liền kề nhau (${lanes.join(',')})`);
          break;
        }
      }
    }

    // Dây phơi đồ chỉ được xuất hiện ở khu dân cư (residential)
    if ('onlyBiome' in spec && spec.onlyBiome && spec.onlyBiome !== seg.biome) {
      errors.push(
        `obstacles[${idx}]: "${obs.type}" chỉ được phép xuất hiện ở biome "${spec.onlyBiome}", không được có ở "${seg.biome}"`,
      );
    }

    if (typeof obs.z !== 'number' || Number.isNaN(obs.z)) {
      errors.push(`obstacles[${idx}]: z phải là số`);
      return;
    }

    if (obs.enter !== undefined) {
      if (obs.enter !== 'left' && obs.enter !== 'right') {
        errors.push(`obstacles[${idx}]: enter phải là "left" hoặc "right"`);
      }
      if (spec.avoid !== 'lane') {
        errors.push(`obstacles[${idx}]: chỉ xe cộ (đổi làn) mới có thể lao ra từ ngã tư`);
      }
    }

    // Cảnh trang trí (ngã tư) không tính vào hàng vật cản
    // Cầu vượt: trụ chặn mọi làn trừ `lane`; sau chân cầu phải trống để kịp thấy vật cản
    if (obs.type === 'overpass') {
      const pillar = OBSTACLES.overpassPillar;
      const blocked = ([0, 1, 2] as LaneIndex[]).filter((l) => l !== obs.lane);
      spans.push({ index: idx, item: obs, zStart: obs.z - pillar.length / 2, zEnd: obs.z + pillar.length / 2, lanes: blocked });
      overpassZs.push(obs.z + pillar.length / 2);
      return;
    }
    if (spec.avoid === 'none') return;

    const halfLen = zLengthOf(obs) / 2;
    const zStart = obs.z - halfLen;
    const zEnd = obs.z + halfLen;

    // 10m đầu và 10m cuối phải để trống cả 3 làn
    if (zStart < SEGMENT.SAFE_MARGIN || zEnd > (seg.length as number) - SEGMENT.SAFE_MARGIN) {
      errors.push(
        `obstacles[${idx}] (${obs.type} tại z=${obs.z}): vi phạm vùng trống ${SEGMENT.SAFE_MARGIN}m đầu/cuối (chiếm [${zStart.toFixed(1)}, ${zEnd.toFixed(1)}])`,
      );
    }

    spans.push({ index: idx, item: obs, zStart, zEnd, lanes: blockedLanesOf(obs) });
  });

  // Kiểm tra money và buffSlots theo schema
  money.forEach((m, idx) => {
    if (!VALID_LANES.has(m.lane)) {
      errors.push(`money[${idx}]: lane phải thuộc 0|1|2`);
    }
    if (!VALID_MONEY_KINDS.has(m.kind)) {
      errors.push(`money[${idx}]: kind không hợp lệ "${String(m.kind)}"`);
    }
    if (typeof m.z !== 'number' || m.z < 0 || m.z > (seg.length as number)) {
      errors.push(`money[${idx}]: z ngoài phạm vi [0, ${SEGMENT.LENGTH}]`);
    }
  });

  buffSlots.forEach((b, idx) => {
    if (!VALID_LANES.has(b.lane)) {
      errors.push(`buffSlots[${idx}]: lane phải thuộc 0|1|2`);
    }
    if (typeof b.z !== 'number' || b.z < SEGMENT.SAFE_MARGIN || b.z > (seg.length as number) - SEGMENT.SAFE_MARGIN) {
      errors.push(`buffSlots[${idx}]: z nên nằm trong [${SEGMENT.SAFE_MARGIN}, ${SEGMENT.LENGTH - SEGMENT.SAFE_MARGIN}]`);
    }
  });

  // Sau chân cầu vượt phải trống OVERPASS.MIN_CLEAR_AFTER mét (tránh bị che tầm nhìn)
  for (const oz of overpassZs) {
    for (const sp of spans) {
      if (sp.item.type === 'overpass') continue;
      if (sp.zStart > oz && sp.zStart < oz + OVERPASS.MIN_CLEAR_AFTER) {
        errors.push(`obstacles[${sp.index}] (${sp.item.type}) quá sát sau chân cầu vượt (cần trống ${OVERPASS.MIN_CLEAR_AFTER}m)`);
      }
    }
  }

  // Gom vật cản chồng/gần nhau theo Z thành các "hàng" (row) để kiểm tra thế bí & khoảng cách 0,6s
  // Chuỗi xe tải cùng làn cách nhau ≤ 12m tính chung 1 hàng (nhảy nối nóc thùng)
  const TRUCK_CHAIN_GAP = 12;
  const isTruckEntry = (e: SpanEntry): boolean => OBSTACLES[e.item.type].avoid === 'ramp';
  // Chuỗi xe tải cùng làn (khe hở ≤ 12m) gộp thành 1 khối liền để nhảy nối nóc thùng
  const truckSpans = spans.filter((e) => isTruckEntry(e)).sort((x, y) => x.zStart - y.zStart);
  const chains: SpanEntry[] = [];
  for (const t of truckSpans) {
    const prev = chains.find((c) => c.lanes.some((l) => t.lanes.includes(l)) && t.zStart <= c.zEnd + TRUCK_CHAIN_GAP);
    if (prev) prev.zEnd = Math.max(prev.zEnd, t.zEnd);
    else chains.push({ ...t, lanes: [...t.lanes] });
  }
  const sorted = [...spans.filter((e) => !isTruckEntry(e)), ...chains].sort((x, y) => x.zStart - y.zStart);
  const rows: { zStart: number; zEnd: number; entries: SpanEntry[] }[] = [];
  const ROW_MERGE_TOLERANCE = 2.0;

  for (const entry of sorted) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && entry.zStart <= lastRow.zEnd + ROW_MERGE_TOLERANCE) {
      lastRow.entries.push(entry);
      lastRow.zEnd = Math.max(lastRow.zEnd, entry.zEnd);
    } else {
      rows.push({ zStart: entry.zStart, zEnd: entry.zEnd, entries: [entry] });
    }
  }

  const minGapMeters = SEGMENT.MIN_ROW_GAP_TIME * maxSpeed;

  rows.forEach((row, rowIdx) => {
    // Kiểm tra: mọi hàng phải có ít nhất 1 làn có thể vượt qua (trống, nhảy được hoặc chui được)
    const laneBlockedHard = [false, false, false];
    for (const entry of row.entries) {
      const spec = OBSTACLES[entry.item.type];
      // Xe tải tính là chặn làn ở mặt đất (cẩn thận hơn mức cần) để luôn còn 1 làn trống
      if (spec.avoid === 'lane' || spec.avoid === 'ramp') {
        for (const ln of entry.lanes) {
          laneBlockedHard[ln] = true;
        }
      }
    }
    const hasTruck = row.entries.some((e) => OBSTACLES[e.item.type].avoid === 'ramp');
    if (hasTruck) {
      // Đoàn xe tải so le nhiều làn: kiểm tra hành lang mặt đất theo từng đoạn z thay vì gộp cả hàng
      const stuck = groundCorridorBlockedAt(
        row.entries.map((e) => ({ zStart: e.zStart, zEnd: e.zEnd, lanes: e.lanes, hard: ['lane', 'ramp'].includes(OBSTACLES[e.item.type].avoid) })),
        row.zStart,
        row.zEnd,
      );
      if (stuck !== null) errors.push(`Hàng vật cản #${rowIdx + 1}: tại z=${stuck.toFixed(1)} không còn hành lang mặt đất liền mạch (đổi làn cần ≥ ${CORRIDOR_SWITCH_M}m trống song song)`);
    } else if (laneBlockedHard[0] && laneBlockedHard[1] && laneBlockedHard[2]) {
      errors.push(
        `Hàng vật cản #${rowIdx + 1} (z=${row.zStart.toFixed(1)}..${row.zEnd.toFixed(1)}): chặn kín cả 3 làn bằng vật cản đổi làn, không thể vượt qua`,
      );
    }

    // Kiểm tra khoảng cách giữa 2 hàng liên tiếp >= 0.6s ở tốc độ tối đa
    if (rowIdx > 0) {
      const prevRow = rows[rowIdx - 1];
      const gap = row.zStart - prevRow.zEnd;
      if (gap < minGapMeters) {
        errors.push(
          `Khoảng cách giữa hàng #${rowIdx} (kết thúc ${prevRow.zEnd.toFixed(1)}m) và hàng #${rowIdx + 1} (bắt đầu ${row.zStart.toFixed(1)}m) chỉ là ${gap.toFixed(1)}m < tối thiểu ${minGapMeters.toFixed(1)}m (${SEGMENT.MIN_ROW_GAP_TIME}s ở ${maxSpeed} m/s)`,
        );
      }
    }
  });

  return errors;
}
