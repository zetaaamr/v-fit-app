// Validator aset 3D V-FIT: OBJ (+MTL) dan GLB/GLTF.
// Pakai: npm run validate:dataset  (exit 1 jika ada masalah)
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const root = process.argv[2] ?? path.join(process.cwd(), "public", "dataset");
let failed = 0;
const dirs = fs.readdirSync(root).filter((d) => fs.statSync(path.join(root, d)).isDirectory());

function parseMtl(file) {
  const mats = {};
  let cur = null;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const [k, ...rest] = line.split(/\s+/);
    if (k === 'newmtl') { cur = rest.join(' '); mats[cur] = { maps: [], props: {} }; continue; }
    if (!cur) continue;
    if (/^(map_|bump|disp|norm|refl)/i.test(k)) {
      // nama file = token terakhir (opsi seperti -bm 1 dilewati)
      mats[cur].maps.push({ kind: k, file: rest[rest.length - 1] });
    } else mats[cur].props[k] = rest.join(' ');
  }
  return mats;
}

async function validateObj(dir) {
  const objFile = path.join(dir, 'model.obj');
  const issues = [];
  let v = 0, vt = 0, vn = 0, f = 0, tris = 0, badIdx = 0, degenerate = 0;
  const mtllibs = [], used = new Set();
  const verts = [];
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  // area per arah normal: +X -X +Y -Y +Z -Z
  const dirArea = [0, 0, 0, 0, 0, 0];
  const rl = readline.createInterface({ input: fs.createReadStream(objFile), crlfDelay: Infinity });
  let firstLine = null;
  for await (const raw of rl) {
    if (firstLine === null) firstLine = raw;
    const line = raw.trim();
    if (!line || line[0] === '#') continue;
    const sp = line.indexOf(' ');
    const k = sp < 0 ? line : line.slice(0, sp);
    const rest = sp < 0 ? '' : line.slice(sp + 1).trim();
    if (k === 'v') {
      const p = rest.split(/\s+/).map(Number);
      if (p.length < 3 || p.slice(0, 3).some((n) => !Number.isFinite(n))) issues.push(`vertex NaN di v#${v + 1}`);
      verts.push(p[0], p[1], p[2]);
      for (let i = 0; i < 3; i++) { if (p[i] < min[i]) min[i] = p[i]; if (p[i] > max[i]) max[i] = p[i]; }
      v++;
    } else if (k === 'vt') vt++;
    else if (k === 'vn') vn++;
    else if (k === 'mtllib') mtllibs.push(rest);
    else if (k === 'usemtl') used.add(rest);
    else if (k === 'f') {
      f++;
      const idx = rest.split(/\s+/).map((tok) => {
        const [a, b, c] = tok.split('/');
        const res = (s, n) => { if (!s) return 0; const i = parseInt(s, 10); return i < 0 ? n + i + 1 : i; };
        const iv = res(a, v), it = res(b, vt), inn = res(c, vn);
        if (iv < 1 || iv > v || (b && (it < 1 || it > vt)) || (c && (inn < 1 || inn > vn))) badIdx++;
        return iv;
      });
      if (idx.length < 3) { badIdx++; continue; }
      for (let t = 1; t < idx.length - 1; t++) {
        tris++;
        const [a, b, c] = [idx[0] - 1, idx[t] - 1, idx[t + 1] - 1];
        if (a < 0 || b < 0 || c < 0 || a >= v || b >= v || c >= v) continue;
        const ux = verts[b * 3] - verts[a * 3], uy = verts[b * 3 + 1] - verts[a * 3 + 1], uz = verts[b * 3 + 2] - verts[a * 3 + 2];
        const wx = verts[c * 3] - verts[a * 3], wy = verts[c * 3 + 1] - verts[a * 3 + 1], wz = verts[c * 3 + 2] - verts[a * 3 + 2];
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        const len = Math.hypot(nx, ny, nz);
        if (len === 0) { degenerate++; continue; }
        // pakai |n| (double side): kain tipis — yang penting permukaan ada di arah itu
        dirArea[nx > 0 ? 0 : 1] += Math.abs(nx) / 2;
        dirArea[ny > 0 ? 2 : 3] += Math.abs(ny) / 2;
        dirArea[nz > 0 ? 4 : 5] += Math.abs(nz) / 2;
      }
    }
  }
  if (v === 0) issues.push('tidak ada vertex');
  if (f === 0) issues.push('tidak ada face');
  if (badIdx) issues.push(`${badIdx} index face di luar jangkauan`);
  if (firstLine?.startsWith('version https://git-lfs')) issues.push('file masih pointer Git LFS, bukan geometri');

  // material
  const mtl = {};
  for (const lib of mtllibs) {
    const p = path.join(dir, lib);
    if (!fs.existsSync(p)) { issues.push(`mtllib hilang: ${lib}`); continue; }
    Object.assign(mtl, parseMtl(p));
  }
  for (const u of used) if (!mtl[u]) issues.push(`usemtl "${u}" tidak ada di MTL`);
  const textures = [];
  for (const [name, m] of Object.entries(mtl)) {
    for (const t of m.maps) {
      const ok = fs.existsSync(path.join(dir, t.file));
      textures.push(`${t.kind}=${t.file}${ok ? '' : ' (HILANG)'}`);
      if (!ok) issues.push(`tekstur hilang di ${name}: ${t.file}`);
      if (/^(bump|map_bump)$/i.test(t.kind) && /normal/i.test(t.file)) issues.push(`${t.file} adalah normal map tapi dipasang sebagai ${t.kind} (gunakan "norm")`);
    }
  }
  if (used.size > 0 && vt === 0 && textures.length) issues.push('ada tekstur tapi tidak ada UV (vt)');

  // kelengkapan sisi: total proyeksi tiap sisi relatif terhadap sisi terbesar
  const total = Math.max(...dirArea);
  const labels = ['+X kanan', '-X kiri', '+Y atas', '-Y bawah', '+Z depan', '-Z belakang'];
  const coverage = Object.fromEntries(labels.map((l, i) => [l, +(dirArea[i] / total).toFixed(2)]));
  for (const i of [0, 1, 4, 5]) if (dirArea[i] / total < 0.2) issues.push(`permukaan sisi ${labels[i]} sangat sedikit (${coverage[labels[i]]})`);

  return {
    counts: { v, vt, vn, f, tris, degenerate },
    bbox: { min: min.map((n) => +n.toFixed(2)), max: max.map((n) => +n.toFixed(2)) },
    materials: { declared: Object.keys(mtl).length, used: used.size },
    textures, coverage, issues,
  };
}

function validateGlb(file) {
  const issues = [];
  const buf = fs.readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x46546c67) return { issues: ['magic bukan glTF'] };
  const version = buf.readUInt32LE(4), length = buf.readUInt32LE(8);
  if (version !== 2) issues.push(`versi glTF ${version}`);
  if (length !== buf.length) issues.push(`panjang header ${length} ≠ ukuran file ${buf.length}`);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8').replace(/\0+$/, ''));
  let binLen = 0;
  if (20 + jsonLen < buf.length) binLen = buf.readUInt32LE(20 + jsonLen);
  for (const [i, bv] of (json.bufferViews ?? []).entries()) {
    if ((bv.byteOffset ?? 0) + bv.byteLength > binLen) issues.push(`bufferView ${i} melewati BIN chunk`);
  }
  for (const img of json.images ?? []) if (img.uri && !img.uri.startsWith('data:') && !fs.existsSync(path.join(path.dirname(file), img.uri))) issues.push(`gambar hilang: ${img.uri}`);
  let tris = 0;
  for (const m of json.meshes ?? []) for (const p of m.primitives) {
    const acc = json.accessors[p.indices ?? p.attributes.POSITION];
    tris += Math.floor(acc.count / 3);
    if (!p.attributes.NORMAL) issues.push(`mesh "${m.name}" tanpa NORMAL`);
  }
  return {
    counts: { meshes: json.meshes?.length ?? 0, tris, materials: json.materials?.length ?? 0, textures: json.textures?.length ?? 0, images: json.images?.length ?? 0 },
    materials: (json.materials ?? []).map((m) => m.name),
    issues,
  };
}

for (const d of dirs) {
  const dir = path.join(root, d);
  const files = fs.readdirSync(dir);
  let r;
  if (files.includes('model.obj')) r = await validateObj(dir);
  else if (files.find((f) => /\.gl(b|tf)$/.test(f))) r = validateGlb(path.join(dir, files.find((f) => /\.gl(b|tf)$/.test(f))));
  else r = { issues: ['tidak ada file model'] };
  console.log(`\n=== ${d} ===`);
  console.log(JSON.stringify(r, null, 1));
  if (r.issues.length) failed++;
}
console.log(failed ? `\n${failed} model bermasalah.` : '\nSemua model valid.');
process.exit(failed ? 1 : 0);
