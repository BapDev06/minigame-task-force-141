// Giảm lưới (decimate) model cáo nặng ~50k tam giác → bản nhẹ trong public/models/lite/ (file gốc giữ nguyên).
// Dùng meshoptimizer (simplify giữ viền + compact lại đỉnh), giữ nguyên xương, skin, hoạt ảnh, texture.
// Chạy: node scripts/decimate-models.mjs [tỉ lệ=0.25]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(__dirname, '../public/models');
const OUT = path.join(SRC, 'lite');
const RATIO = Number(process.argv[2] ?? 0.25);
/** Chỉ giảm model nhân vật nặng (fox_*) */
const MIN_TRIS = 20000;

const COMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const CTOR = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

function parseGlb(buf) {
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binStart = 20 + jsonLen + 8;
  const binLen = buf.readUInt32LE(20 + jsonLen);
  return { json, bin: buf.subarray(binStart, binStart + binLen) };
}

/** Byte của 1 bufferView (giải nén EXT_meshopt_compression nếu có) */
const viewCache = new Map();
function viewBytes(json, bin, v) {
  if (viewCache.has(v)) return viewCache.get(v);
  const bv = json.bufferViews[v];
  const ext = bv.extensions?.EXT_meshopt_compression;
  let out;
  if (ext) {
    out = new Uint8Array(ext.count * ext.byteStride);
    const src = bin.subarray(ext.byteOffset ?? 0, (ext.byteOffset ?? 0) + ext.byteLength);
    MeshoptDecoder.decodeGltfBuffer(out, ext.count, ext.byteStride, new Uint8Array(src), ext.mode, ext.filter);
  } else {
    out = new Uint8Array(bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength));
  }
  viewCache.set(v, out);
  return out;
}

/** Đọc accessor thành mảng liền (bỏ byteStride) */
function readAccessor(json, bin, i) {
  const a = json.accessors[i];
  if (a.sparse) throw new Error('accessor sparse chưa hỗ trợ');
  const Ctor = CTOR[a.componentType];
  const n = COMP[a.type];
  const out = new Ctor(a.count * n);
  if (a.bufferView === undefined) return out;
  const bv = json.bufferViews[a.bufferView];
  const bytes = viewBytes(json, bin, a.bufferView);
  const base = a.byteOffset ?? 0;
  const elem = Ctor.BYTES_PER_ELEMENT;
  const stride = bv.byteStride ?? bv.extensions?.EXT_meshopt_compression?.byteStride ?? n * elem;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const get = {
    5120: (o) => view.getInt8(o),
    5121: (o) => view.getUint8(o),
    5122: (o) => view.getInt16(o, true),
    5123: (o) => view.getUint16(o, true),
    5125: (o) => view.getUint32(o, true),
    5126: (o) => view.getFloat32(o, true),
  }[a.componentType];
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = get(base + k * stride + c * elem);
  return out;
}

async function decimate(file) {
  viewCache.clear();
  const { json, bin } = parseGlb(fs.readFileSync(path.join(SRC, file)));
  // Dữ liệu mới cho từng accessor (mặc định giữ nguyên)
  const data = json.accessors.map((_, i) => readAccessor(json, bin, i));
  let before = 0;
  let after = 0;
  const cloneAccessor = (i, arr) => {
    json.accessors.push({ ...json.accessors[i], count: arr.length / COMP[json.accessors[i].type], byteOffset: undefined });
    data.push(arr);
    return json.accessors.length - 1;
  };
  for (const mesh of json.meshes ?? []) {
    for (const prim of mesh.primitives) {
      if (prim.indices === undefined || (prim.mode ?? 4) !== 4 || prim.attributes.POSITION === undefined) continue;
      const idx = Uint32Array.from(data[prim.indices]);
      // Vị trí có thể bị lượng tử hoá (int16): đổi sang float để tính, chỉ cần đúng tỉ lệ
      const pos = Float32Array.from(data[prim.attributes.POSITION]);
      before += idx.length / 3;
      const target = Math.max(3, Math.floor((idx.length * RATIO) / 3) * 3);
      let [simp] = MeshoptSimplifier.simplify(idx, pos, 3, target, 0.02, ['LockBorder']);
      // Viền khoá làm giảm chưa đủ → cho phép gộp cả viền (sai số nhỏ)
      if (simp.length > idx.length * RATIO * 1.6) [simp] = MeshoptSimplifier.simplify(idx, pos, 3, target, 0.01);
      const [remap, unique] = MeshoptSimplifier.compactMesh(simp);
      after += simp.length / 3;
      const remapAttr = (accIndex) => {
        const src = data[accIndex];
        const n = COMP[json.accessors[accIndex].type];
        const dst = new src.constructor(unique * n);
        for (let v = 0; v < remap.length; v++) {
          const w = remap[v];
          if (w === 0xffffffff) continue;
          for (let c = 0; c < n; c++) dst[w * n + c] = src[v * n + c];
        }
        return cloneAccessor(accIndex, dst);
      };
      for (const key of Object.keys(prim.attributes)) prim.attributes[key] = remapAttr(prim.attributes[key]);
      for (const t of prim.targets ?? []) for (const key of Object.keys(t)) t[key] = remapAttr(t[key]);
      const outIdx = unique < 65536 ? Uint16Array.from(simp) : simp;
      prim.indices = cloneAccessor(prim.indices, outIdx);
      json.accessors[prim.indices].componentType = outIdx instanceof Uint16Array ? 5123 : 5125;
    }
  }
  // Đóng gói lại: chỉ giữ accessor còn được dùng + bufferView ảnh
  const used = new Set();
  for (const mesh of json.meshes ?? [])
    for (const p of mesh.primitives) {
      if (p.indices !== undefined) used.add(p.indices);
      Object.values(p.attributes).forEach((a) => used.add(a));
      (p.targets ?? []).forEach((t) => Object.values(t).forEach((a) => used.add(a)));
    }
  for (const s of json.skins ?? []) if (s.inverseBindMatrices !== undefined) used.add(s.inverseBindMatrices);
  for (const an of json.animations ?? []) for (const sm of an.samplers) (used.add(sm.input), used.add(sm.output));
  const newAcc = [];
  const accMap = new Map();
  const chunks = [];
  const views = [];
  let offset = 0;
  const push = (bytes, extra) => {
    const pad = (4 - (offset % 4)) % 4;
    if (pad) (chunks.push(Buffer.alloc(pad)), (offset += pad));
    views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...extra });
    chunks.push(bytes);
    offset += bytes.length;
    return views.length - 1;
  };
  [...used].sort((a, b) => a - b).forEach((i) => {
    const a = { ...json.accessors[i] };
    const arr = data[i];
    const isIndex = json.meshes.some((m) => m.primitives.some((p) => p.indices === i));
    const isVertex = !isIndex && json.meshes.some((m) => m.primitives.some((p) => Object.values(p.attributes).includes(i) || (p.targets ?? []).some((t) => Object.values(t).includes(i))));
    let bytes = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    let extra = isIndex ? { target: 34963 } : isVertex ? { target: 34962 } : {};
    const elemSize = COMP[a.type] * arr.BYTES_PER_ELEMENT;
    if (isVertex && elemSize % 4 !== 0) {
      // glTF: mỗi phần tử đỉnh phải canh 4 byte → chèn đệm, khai byteStride
      const stride = Math.ceil(elemSize / 4) * 4;
      const padded = Buffer.alloc(stride * a.count);
      for (let k = 0; k < a.count; k++) bytes.copy(padded, k * stride, k * elemSize, (k + 1) * elemSize);
      bytes = padded;
      extra = { ...extra, byteStride: stride };
    }
    a.bufferView = push(bytes, extra);
    delete a.byteOffset;
    if (a.min && a.type === 'VEC3' && a.componentType === 5126) {
      const n = 3;
      const mn = [Infinity, Infinity, Infinity];
      const mx = [-Infinity, -Infinity, -Infinity];
      for (let k = 0; k < arr.length; k += n) for (let c = 0; c < n; c++) (mn[c] = Math.min(mn[c], arr[k + c]), (mx[c] = Math.max(mx[c], arr[k + c])));
      a.min = mn;
      a.max = mx;
    }
    accMap.set(i, newAcc.length);
    newAcc.push(a);
  });
  for (const img of json.images ?? []) {
    if (img.bufferView === undefined) continue;
    img.bufferView = push(Buffer.from(viewBytes(json, bin, img.bufferView)), {});
  }
  const fix = (i) => accMap.get(i);
  for (const mesh of json.meshes ?? [])
    for (const p of mesh.primitives) {
      if (p.indices !== undefined) p.indices = fix(p.indices);
      for (const k of Object.keys(p.attributes)) p.attributes[k] = fix(p.attributes[k]);
      for (const t of p.targets ?? []) for (const k of Object.keys(t)) t[k] = fix(t[k]);
    }
  for (const s of json.skins ?? []) if (s.inverseBindMatrices !== undefined) s.inverseBindMatrices = fix(s.inverseBindMatrices);
  for (const an of json.animations ?? []) for (const sm of an.samplers) ((sm.input = fix(sm.input)), (sm.output = fix(sm.output)));
  json.accessors = newAcc;
  json.bufferViews = views;
  const binBuf = Buffer.concat(chunks);
  const binPad = Buffer.concat([binBuf, Buffer.alloc((4 - (binBuf.length % 4)) % 4)]);
  json.buffers = [{ byteLength: binPad.length }];
  // Bản lite không nén meshopt (đã giải nén), vẫn giữ lượng tử hoá + webp
  const drop = (list) => list?.filter((e) => e !== 'EXT_meshopt_compression');
  json.extensionsUsed = drop(json.extensionsUsed);
  if (json.extensionsRequired) json.extensionsRequired = drop(json.extensionsRequired);
  let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
  jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + binPad.length, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(jsonBuf.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(binPad.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(path.join(OUT, file), Buffer.concat([header, jh, jsonBuf, bh, binPad]));
  return { before: Math.round(before), after: Math.round(after) };
}

await MeshoptSimplifier.ready;
await MeshoptDecoder.ready;
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(SRC).filter((n) => n.startsWith('fox_') && n.endsWith('.glb'))) {
  const { json, bin } = parseGlb(fs.readFileSync(path.join(SRC, f)));
  let tris = 0;
  for (const m of json.meshes ?? []) for (const p of m.primitives) if (p.indices !== undefined) tris += json.accessors[p.indices].count / 3;
  void bin;
  if (tris < MIN_TRIS) continue;
  const r = await decimate(f);
  console.log(`${f.padEnd(24)} ${r.before} → ${r.after} tam giác`);
}
