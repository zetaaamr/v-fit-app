// Builds the live (webcam) version of a dataset garment: the real mesh,
// simplified and skinned to the V-FIT skeleton → public/dataset/<id>/live.vfg
//
//   node --max-old-space-size=12000 --import ./scripts/ts-resolve.mjs scripts/build-live-garment.ts <id> [...]
//
// Steps
//  1. load OBJ(+MTL colours) or GLB, drop non-garment materials (avatar)
//  2. normalise with the calibrated joints: hip-mid → origin, torso length → 1
//  3. pattern pieces (CLO exports every piece as its own mesh island):
//     an island well outside the shoulders is a sleeve (L / R), else body
//  4. skin weights: body → hip / chest bones by height (+ skirt bone below
//     the hips); sleeve → upper arm / forearm along the arm, blended into the
//     chest bone at the armhole
//     liveRig.legwear (trousers): panel side → thigh / shin along the leg,
//     blended into the hips at the crotch
//     liveRig.sleeveSplit (sleeves and body in one mesh): split by position,
//     then smooth the arm weight along the surface so the armhole stays closed
//  5. simplify by vertex clustering (grid), never merging across material or
//     body/sleeve, averaging position / normal / weights per cluster
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { datasetModels } from '../src/data/dataset.ts';
import { BONE, encodeVfg } from '../src/lib/tryon3d/real-garment.ts';
import type { GarmentRole, VfgHeader, VfgMaterial } from '../src/lib/tryon3d/real-garment.ts';
import type { JointName } from '../src/lib/tryon3d/garment-rig.ts';

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

async function build(id: string) {
  const model = datasetModels.find((m) => m.id === id);
  if (!model?.liveRig) throw new Error(`${id}: no liveRig in dataset.ts`);
  const rig = model.liveRig;
  const t0 = Date.now();

  // ── 1. load ────────────────────────────────────────────────────────────────
  const file = join('public', model.path);
  let root: THREE.Object3D;
  const mtlColors = new Map<string, string>();
  if (model.format === 'glb') {
    const b = readFileSync(file);
    // geometry only: Node cannot decode images
    const loader = new GLTFLoader().register(() => ({ name: 'no-images', loadTexture: async () => new THREE.Texture() }));
    root = (await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '')).scene;
  } else {
    root = new OBJLoader().parse(readFileSync(file, 'utf8'));
    const mtlFile = model.mtlPath ? join('public', model.mtlPath) : file.replace(/\.obj$/, '.mtl');
    try {
      const info = new MTLLoader().parse(readFileSync(mtlFile, 'utf8'), '').materialsInfo;
      for (const [name, v] of Object.entries(info)) {
        const kd = (v as { kd?: number[] }).kd ?? [1, 1, 1];
        mtlColors.set(name, `#${new THREE.Color().setRGB(kd[0], kd[1], kd[2], THREE.SRGBColorSpace).getHexString()}`);
      }
    } catch {
      // no MTL: white
    }
  }
  root.updateMatrixWorld(true);

  // flatten to one welded triangle list with a material id per triangle
  const matIndex = new Map<string, number>();
  const materials: VfgMaterial[] = [];
  const pos: number[] = [];
  const nor: number[] = [];
  const uvs: number[] = [];
  const tri: number[] = [];
  const triMat: number[] = [];
  let srcTris = 0;
  let srcVerts = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    let geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    if (!geo.getAttribute('uv')) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.getAttribute('position').count * 2), 2));
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    // a GLB primitive whose material is dropped: leave its vertices out too
    if (model.format === 'glb' && rig.drop?.some((d) => (mesh.material as THREE.Material).name.includes(d))) return;
    const groups = geo.groups.length ? geo.groups : [{ start: 0, count: geo.index ? geo.index.count : geo.getAttribute('position').count, materialIndex: 0 }];
    geo = mergeVertices(geo, 1e-4); // index preserved in order → groups still valid
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const base = pos.length / 3;
    const p = geo.getAttribute('position');
    const n = geo.getAttribute('normal');
    const u = geo.getAttribute('uv');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      uvs.push(u.getX(i), u.getY(i));
    }
    srcVerts += p.count;
    const idx = geo.index!;
    for (const g of groups) {
      const src = mats[g.materialIndex ?? 0] as THREE.MeshStandardMaterial & { sheen?: number };
      const name = src?.name ?? 'material';
      if (rig.drop?.some((d) => name.includes(d))) continue;
      if (!matIndex.has(name)) {
        matIndex.set(name, materials.length);
        materials.push(describeMaterial(name, src, mtlColors.get(name), !!model.fabricTile));
      }
      const mi = matIndex.get(name)!;
      for (let i = g.start; i < g.start + g.count; i += 3) {
        tri.push(base + idx.getX(i), base + idx.getX(i + 1), base + idx.getX(i + 2));
        triMat.push(mi);
        srcTris++;
      }
    }
  });
  pickMainMaterial(materials, tri, triMat, pos);
  // a coloured photo texture already has its look; white sheen would grey it out
  if (model.fabricTile?.colored) for (const m of materials) m.sheen = 0;

  // ── 2. normalise ───────────────────────────────────────────────────────────
  const J = rig.joints;
  const hipMid = new THREE.Vector3(...J.hipL).add(new THREE.Vector3(...J.hipR)).multiplyScalar(0.5);
  const shMid = new THREE.Vector3(...J.shoulderL).add(new THREE.Vector3(...J.shoulderR)).multiplyScalar(0.5);
  const T = shMid.y - hipMid.y;
  const norm = (v: number[]) => [(v[0] - hipMid.x) / T, (v[1] - hipMid.y) / T, (v[2] - hipMid.z) / T] as [number, number, number];
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = norm([pos[i], pos[i + 1], pos[i + 2]]);
    pos[i] = x;
    pos[i + 1] = y;
    pos[i + 2] = z;
  }
  const rest = Object.fromEntries(Object.entries(J).map(([k, v]) => [k, norm(v)])) as VfgHeader['rest'];
  const shoulderX = (rest.shoulderL[0] - rest.shoulderR[0]) / 2;

  // ── 3. pattern pieces → body / sleeveL / sleeveR ──────────────────────────
  const vCount = pos.length / 3;
  const parent = Int32Array.from({ length: vCount }, (_, i) => i);
  const find = (a: number): number => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]];
    return a;
  };
  for (let t = 0; t < tri.length; t += 3) {
    const a = find(tri[t]);
    parent[find(tri[t + 1])] = a;
    parent[find(tri[t + 2])] = a;
  }
  const islands = new Map<number, { sx: number; n: number; cx?: number }>();
  for (let t = 0; t < tri.length; t++) {
    const r = find(tri[t]);
    const s = islands.get(r) ?? { sx: 0, n: 0 };
    s.sx += pos[tri[t] * 3];
    s.n++;
    islands.set(r, s);
  }
  const region = new Uint8Array(vCount); // 0 body, 1 sleeve L (+x), 2 sleeve R
  const regionCount = [0, 0, 0];
  for (const [r, s] of islands) {
    const cx = s.sx / s.n;
    const reg = Math.abs(cx) > shoulderX * 1.15 ? (cx > 0 ? 1 : 2) : 0;
    islands.set(r, { ...s, n: reg, cx });
    regionCount[reg]++;
  }
  for (let i = 0; i < vCount; i++) region[i] = islands.get(find(i))?.n ?? 0;

  // trousers: every panel (and its trims) belongs to one leg; the side comes
  // from the whole panel, because wide hems may cross the body's midline
  if (rig.legwear) {
    const sizes = new Map<number, number>();
    for (let i = 0; i < vCount; i++) sizes.set(find(i), (sizes.get(find(i)) ?? 0) + 1);
    const big = Math.max(...sizes.values()) * 0.25;
    const panel: number[] = [];
    const small: number[] = [];
    for (let i = 0; i < vCount; i++) {
      region[i] = (islands.get(find(i))?.cx ?? 0) >= 0 ? 3 : 4;
      (sizes.get(find(i))! > big ? panel : small).push(i);
    }
    // edge strips and trims: the side of the panel vertex they are sewn to
    for (const i of small) {
      let best = Infinity;
      for (const j of panel) {
        const d = (pos[i * 3] - pos[j * 3]) ** 2 + (pos[i * 3 + 1] - pos[j * 3 + 1]) ** 2 + (pos[i * 3 + 2] - pos[j * 3 + 2]) ** 2;
        if (d < best) {
          best = d;
          region[i] = region[j];
        }
      }
    }
  }

  // one-piece jacket: arm weight per vertex (0 body … 1 sleeve), see armSplit()
  const armOf = rig.sleeveSplit
    ? armSplit(pos, tri, rig.sleeveSplit.map(([y, x]) => [(y - hipMid.y) / T, x / T] as [number, number]))
    : null;
  if (armOf) for (let i = 0; i < vCount; i++) region[i] = armOf[i] > 0.5 ? (pos[i * 3] > 0 ? 1 : 2) : 0;

  // legwear (shorts / trouser legs inside a look): body pieces mostly below
  // the hips that hug the thighs → follow the leg bones, like sleeves
  const legSeg = (s: 'L' | 'R') =>
    [new THREE.Line3(new THREE.Vector3(...rest[`hip${s}` as JointName]), new THREE.Vector3(...rest[`knee${s}` as JointName]))] as const;
  const qv = new THREE.Vector3();
  const cp = new THREE.Vector3();
  const thighDist = (i: number) => {
    qv.fromArray(pos, i * 3);
    return Math.min(...(['L', 'R'] as const).map((s) => legSeg(s)[0].closestPointToPoint(qv, true, cp).distanceTo(qv)));
  };
  const islandVerts = new Map<number, number[]>();
  for (let i = 0; i < vCount; i++) {
    if (region[i] !== 0) continue;
    const r = find(i);
    (islandVerts.get(r) ?? islandVerts.set(r, []).get(r)!).push(i);
  }
  let legPieces = 0;
  for (const vs of islandVerts.values()) {
    const below = vs.filter((i) => pos[i * 3 + 1] < -0.05).length / vs.length;
    if (below < 0.7) continue;
    const ds = vs.map(thighDist).sort((a, b) => a - b);
    if (ds[Math.floor(ds.length / 2)] > 0.2) continue; // a skirt hangs away from the legs
    for (const i of vs) region[i] = pos[i * 3] >= 0 ? 3 : 4;
    legPieces++;
  }
  console.log(`  ${id}: ${legPieces} legwear pieces follow the legs`);

  // ── 4. skin weights (bone index → weight, ≤ 4 per vertex) ─────────────────
  const hasSkirt = (() => {
    // a body piece reaching ~mid-thigh (mini skirt or longer) gets the sway bone
    for (let i = 0; i < vCount; i++) if (region[i] === 0 && pos[i * 3 + 1] < -0.35) return true;
    return false;
  })();
  const weights: Map<number, number>[] = new Array(vCount);
  const v = new THREE.Vector3();
  for (let i = 0; i < vCount; i++) {
    v.fromArray(pos, i * 3);
    const w = new Map<number, number>();
    if (region[i] >= 3) {
      // legwear: thigh → shin along the leg, blended into the hips at the top
      const s = region[i] === 3 ? 'L' : 'R';
      const hp = new THREE.Vector3(...rest[`hip${s}` as JointName]);
      const kn = new THREE.Vector3(...rest[`knee${s}` as JointName]);
      const len = kn.distanceTo(hp);
      const t = v.clone().sub(hp).dot(kn.clone().sub(hp)) / (len * len);
      const shin = smooth(0.85, 1.15, t);
      // crotch / top: stay with the hips
      // (trousers: only above mid-thigh, so a hem crossing the midline stays on its leg)
      const mid = smooth(0.0, 0.08, Math.abs(v.x));
      const leg = smooth(0.0, 0.3, t) * (rig.legwear ? Math.max(mid, smooth(0.2, 0.45, t)) : mid);
      w.set(BONE[`thigh${s}` as 'thighL'], leg * (1 - shin));
      w.set(BONE[`shin${s}` as 'shinL'], leg * shin);
      w.set(BONE.torsoLower, 1 - leg);
    } else if (armOf ? armOf[i] < 1e-3 : region[i] === 0) {
      const up = smooth(0.15, 0.85, v.y);
      // skirt sways with the pendulum bone, more towards the hem
      const sk = hasSkirt ? 0.85 * smooth(-0.05, -1.2, v.y) : 0;
      w.set(BONE.torsoUpper, up * (1 - sk));
      w.set(BONE.torsoLower, (1 - up) * (1 - sk));
      if (sk > 0) w.set(BONE.skirt, sk);
    } else {
      const s = (armOf ? v.x > 0 : region[i] === 1) ? 'L' : 'R';
      const sh = new THREE.Vector3(...rest[`shoulder${s}` as JointName]);
      const el = new THREE.Vector3(...rest[`elbow${s}` as JointName]);
      const wr = new THREE.Vector3(...rest[`wrist${s}` as JointName]);
      const upLen = el.distanceTo(sh);
      const tUp = v.clone().sub(sh).dot(el.clone().sub(sh)) / (upLen * upLen); // 0 shoulder → 1 elbow
      const fore = smooth(0.85, 1.15, tUp);
      const arm = smooth(-0.05, 0.25, tUp) * (armOf ? armOf[i] : 1); // armhole: blend into the chest
      w.set(BONE[`upperArm${s}` as 'upperArmL'], arm * (1 - fore));
      w.set(BONE[`foreArm${s}` as 'foreArmL'], arm * fore);
      if (armOf) {
        // same hip / chest blend as the body it is sewn to
        const up = smooth(0.15, 0.85, v.y);
        w.set(BONE.torsoUpper, (1 - arm) * up);
        w.set(BONE.torsoLower, (1 - arm) * (1 - up));
      } else w.set(BONE.torsoUpper, 1 - arm);
      void wr;
    }
    weights[i] = w;
  }

  // ── 5. simplify by clustering ──────────────────────────────────────────────
  const target = rig.targetVertices ?? 36000;
  const box = new THREE.Box3().setFromArray(pos);
  const size = box.getSize(new THREE.Vector3());
  const cluster = (cell: number) => {
    const key = new Map<string, number>();
    const map = new Int32Array(vCount);
    const firstUv: [number, number][] = [];
    const uvFar = (c: number, i: number) => Math.hypot(firstUv[c][0] - uvs[i * 2], firstUv[c][1] - uvs[i * 2 + 1]) > 0.05;
    for (let i = 0; i < vCount; i++) {
      // the material of the vertex's first triangle is folded in below via triMat
      // normal bucket (dominant axis + sign): CLO cloth has a front and a back
      // layer with opposite normals a few mm apart — merging them would
      // average the normals to noise
      let k = `${Math.floor(pos[i * 3] / cell)},${Math.floor(pos[i * 3 + 1] / cell)},${Math.floor(pos[i * 3 + 2] / cell)},${region[i]},${vMat[i]},${nBucket[i]}`;
      let c = key.get(k);
      // real texture map: never merge across a UV seam (the texture would smear)
      while (model.fabricTile?.colored && c !== undefined && uvFar(c, i)) c = key.get((k += '#'));
      if (c === undefined) {
        key.set(k, (c = key.size));
        firstUv.push([uvs[i * 2], uvs[i * 2 + 1]]);
      }
      map[i] = c;
    }
    return { map, count: key.size };
  };
  const nBucket = new Uint8Array(vCount);
  for (let i = 0; i < vCount; i++) {
    const a = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]];
    const ax = a.map(Math.abs);
    const d = ax[0] >= ax[1] && ax[0] >= ax[2] ? 0 : ax[1] >= ax[2] ? 1 : 2;
    nBucket[i] = d * 2 + (a[d] >= 0 ? 0 : 1);
  }
  const vMat = new Int32Array(vCount).fill(-1);
  for (let t = 0; t < tri.length; t++) if (vMat[tri[t]] < 0) vMat[tri[t]] = triMat[Math.floor(t / 3)];
  let lo = Math.max(size.x, size.y, size.z) / 2000;
  let hi = Math.max(size.x, size.y, size.z) / 20;
  let best = cluster(hi);
  for (let it = 0; it < 22; it++) {
    const mid = Math.sqrt(lo * hi);
    const c = cluster(mid);
    if (c.count > target) lo = mid;
    else {
      hi = mid;
      best = c;
    }
  }
  const { map, count } = best;
  const P = new Float32Array(count * 3);
  const N = new Float32Array(count * 3);
  const UV = new Float32Array(count * 2);
  const cnt = new Uint32Array(count);
  const W: Map<number, number>[] = Array.from({ length: count }, () => new Map());
  for (let i = 0; i < vCount; i++) {
    const c = map[i];
    for (let k = 0; k < 3; k++) {
      P[c * 3 + k] += pos[i * 3 + k];
      N[c * 3 + k] += nor[i * 3 + k];
    }
    if (cnt[c] === 0) {
      UV[c * 2] = uvs[i * 2];
      UV[c * 2 + 1] = uvs[i * 2 + 1];
    }
    cnt[c]++;
    for (const [b, wt] of weights[i]) W[c].set(b, (W[c].get(b) ?? 0) + wt);
  }
  const skinIndex = new Uint8Array(count * 4);
  const skinWeight = new Uint8Array(count * 4);
  for (let c = 0; c < count; c++) {
    for (let k = 0; k < 3; k++) P[c * 3 + k] /= cnt[c];
    const nl = Math.hypot(N[c * 3], N[c * 3 + 1], N[c * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) N[c * 3 + k] /= nl;
    const top = [...W[c]].filter(([, wt]) => wt > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
    // a weight that rounds to 0 would end the runtime's skinning loop early
    const total = top.reduce((s, [, wt]) => s + wt, 0) || 1;
    while (top.length > 1 && Math.round((top[top.length - 2][1] / total) * 255) === 0) top.pop();
    const sum = top.reduce((s, [, wt]) => s + wt, 0) || 1;
    let used = 0;
    top.forEach(([b, wt], k) => {
      const q = k === top.length - 1 ? 255 - used : Math.round((wt / sum) * 255);
      skinIndex[c * 4 + k] = b;
      skinWeight[c * 4 + k] = q;
      used += q;
    });
  }
  // triangles: remap, drop degenerate / duplicate, keep grouped by material
  const byMat: number[][] = materials.map(() => []);
  const seen = new Set<string>();
  for (let t = 0; t < tri.length; t += 3) {
    const a = map[tri[t]];
    const b = map[tri[t + 1]];
    const c = map[tri[t + 2]];
    if (a === b || b === c || a === c) continue;
    const key = [a, b, c].sort((x, y) => x - y).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    byMat[triMat[t / 3]].push(a, b, c);
  }
  const groups: VfgHeader['groups'] = [];
  const index: number[] = [];
  byMat.forEach((list, m) => {
    if (!list.length) return;
    groups.push({ start: index.length, count: list.length, material: m });
    for (const x of list) index.push(x);
  });
  // where the averaged source normal disagrees with the simplified surface
  // (tiny stitch geometry collapsed into a cluster), use the surface normal
  const faceN = new Float32Array(count * 3);
  const ea = new THREE.Vector3();
  const eb = new THREE.Vector3();
  const ec = new THREE.Vector3();
  for (let t = 0; t < index.length; t += 3) {
    ea.fromArray(P, index[t] * 3);
    eb.fromArray(P, index[t + 1] * 3).sub(ea);
    ec.fromArray(P, index[t + 2] * 3).sub(ea);
    const n = eb.cross(ec);
    for (let k = 0; k < 3; k++) {
      faceN[index[t + k] * 3] += n.x;
      faceN[index[t + k] * 3 + 1] += n.y;
      faceN[index[t + k] * 3 + 2] += n.z;
    }
  }
  let replaced = 0;
  for (let c = 0; c < count; c++) {
    const f = ea.fromArray(faceN, c * 3);
    if (f.lengthSq() < 1e-20) continue;
    f.normalize();
    const n = eb.fromArray(N, c * 3);
    const dot = f.dot(n);
    if (Math.abs(dot) > 0.5) continue;
    f.multiplyScalar(dot < 0 ? -1 : 1).toArray(N, c * 3); // keep the layer's side
    replaced++;
  }
  console.log(`  ${id}: ${replaced} normals taken from the simplified surface`);

  // ── collision shape (torso units, rest frame) ──────────────────────────────
  // body hull: per height slice an ellipse (centre z, half-width, half-depth)
  // from the body pieces, slightly inside the cloth so the rest pose is free
  const isBody = (c: number) => skinIndex[c * 4] === BONE.torsoUpper || skinIndex[c * 4] === BONE.torsoLower || skinIndex[c * 4] === BONE.skirt;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (let c = 0; c < count; c++) {
    if (!isBody(c)) continue;
    yMin = Math.min(yMin, P[c * 3 + 1]);
    yMax = Math.max(yMax, P[c * 3 + 1]);
  }
  const SLICES = 24;
  const dy = (yMax - yMin) / (SLICES - 1);
  const pct = (a: number[], q: number) => {
    a.sort((x, y) => x - y);
    return a[Math.min(a.length - 1, Math.max(0, Math.round(q * (a.length - 1))))];
  };
  const hull: [number, number, number, number][] = [];
  for (let s = 0; s < SLICES; s++) {
    const y = yMin + s * dy;
    const xs: number[] = [];
    const zs: number[] = [];
    for (let c = 0; c < count; c++) {
      if (!isBody(c) || Math.abs(P[c * 3 + 1] - y) > dy * 0.75) continue;
      xs.push(Math.abs(P[c * 3]));
      zs.push(P[c * 3 + 2]);
    }
    if (xs.length < 8) {
      hull.push(hull.at(-1) ? [y, ...hull.at(-1)!.slice(1)] as [number, number, number, number] : [y, 0, 0.01, 0.01]);
      continue;
    }
    const z0 = pct(zs, 0.03);
    const z1 = pct(zs, 0.97);
    // 0.9: the ellipse sits just inside the cloth surface
    hull.push([y, (z0 + z1) / 2, pct(xs, 0.97) * 0.9, ((z1 - z0) / 2) * 0.9]);
  }
  // Rest pose must be collision-free (shape untouched): shrink any slice that
  // would hold a rest-pose sleeve vertex (flared peplums, wide skirts).
  let shrunk = 0;
  const isSleeve = (c: number) => skinIndex[c * 4] >= BONE.upperArmL && skinIndex[c * 4] <= BONE.foreArmR;
  const isLeg = (c: number) => skinIndex[c * 4] >= BONE.thighL && skinIndex[c * 4] <= BONE.shinR;
  for (let s = 0; s < SLICES; s++) {
    const h = hull[s];
    for (let iter = 0; iter < 60; iter++) {
      let inside = false;
      for (let c = 0; c < count && !inside; c++) {
        if (!isSleeve(c) || Math.abs(P[c * 3 + 1] - h[0]) > dy) continue;
        const ex = P[c * 3] / h[2];
        const ez = (P[c * 3 + 2] - h[1]) / h[3];
        if (ex * ex + ez * ez < 1.1) inside = true; // keep a 5% gap
      }
      if (!inside) break;
      h[2] *= 0.95;
      h[3] *= 0.95;
      shrunk++;
    }
  }
  console.log(`  ${id}: hull ${SLICES} slices, ${shrunk} shrink steps to keep the rest pose free`);
  // sleeve radius around the arm bones (median distance to the bone axis)
  const armRadius = (['upperArm', 'foreArm'] as const).map((bone) => {
    const ds: number[] = [];
    for (const s of ['L', 'R'] as const) {
      const [a0, b0] = bone === 'upperArm' ? [`shoulder${s}`, `elbow${s}`] : [`elbow${s}`, `wrist${s}`];
      const a = new THREE.Vector3(...rest[a0 as JointName]);
      const b = new THREE.Vector3(...rest[b0 as JointName]);
      const seg = new THREE.Line3(a, b);
      const q = new THREE.Vector3();
      for (let c = 0; c < count; c++) {
        if (skinIndex[c * 4] !== BONE[`${bone}${s}` as 'upperArmL'] || skinWeight[c * 4] < 200) continue;
        seg.closestPointToPoint(q.fromArray(P, c * 3), true, ea);
        ds.push(ea.distanceTo(q));
      }
    }
    return ds.length ? pct(ds, 0.5) : 0.12;
  }) as [number, number];

  // leg capsules: as thick as the mannequin's, but never so thick that the
  // rest-pose skirt / hem would already be inside (fitted minis, long skirts)
  const legRadius = ([['hip', 'knee', 0.17], ['knee', 'ankle', 0.12]] as const).map(([a0, b0, def]) => {
    let min = Infinity;
    const q = new THREE.Vector3();
    for (const s of ['L', 'R'] as const) {
      const seg = new THREE.Line3(new THREE.Vector3(...rest[`${a0}${s}` as JointName]), new THREE.Vector3(...rest[`${b0}${s}` as JointName]));
      for (let c = 0; c < count; c++) {
        if (isSleeve(c) || (isLeg(c) && !rig.legwear) || P[c * 3 + 1] >= -0.05) continue;
        seg.closestPointToPoint(q.fromArray(P, c * 3), true, ea);
        min = Math.min(min, ea.distanceTo(q));
      }
    }
    return Math.min(def, (min / 1.1) * 0.95); // 1.1: the runtime margin + slack
  }) as [number, number];
  console.log(`  ${id}: leg capsules thigh ${legRadius[0].toFixed(3)}, shin ${legRadius[1].toFixed(3)} (mannequin 0.17 / 0.12)`);

  const header: VfgHeader = {
    version: 1,
    id,
    vertexCount: count,
    indexCount: index.length,
    rest,
    materials,
    groups,
    source: { vertices: srcVerts, triangles: srcTris },
    hull,
    armRadius,
    legRadius,
    ...(rig.legwear && { legwear: true }),
  };
  const bytes = encodeVfg({ header, position: P, normal: N, uv: UV, skinIndex, skinWeight, index: Uint32Array.from(index) });
  const out = join('public', rig.out);
  writeFileSync(out, bytes);
  console.log(
    `${id}: ${srcTris} tris / ${srcVerts} verts → ${index.length / 3} tris / ${count} verts; pieces body ${regionCount[0]}, sleeve L ${regionCount[1]}, sleeve R ${regionCount[2]}; skirt ${hasSkirt}; ` +
      `${materials.length} materials; ${(statSync(out).size / 1048576).toFixed(2)} MB in ${((Date.now() - t0) / 1000).toFixed(1)} s`
  );
}

/**
 * Sleeves and body in one mesh: 0 body … 1 sleeve per vertex. `line` is the
 * armhole seam as [y, |x|] (high → low, torso units): outside it = sleeve.
 * The hard split is smoothed along the surface, so weights change gradually
 * across the armhole but never jump the gap between sleeve and body. Separate
 * islands (pads, patches) take the weight of the nearest main-mesh vertex, so
 * they move with what they are sewn on.
 */
function armSplit(pos: number[], tri: number[], line: [number, number][]): Float32Array {
  const n = pos.length / 3;
  // weld by position: UV / normal seams must not cut the surface apart
  const ids = new Map<string, number>();
  const weld = Int32Array.from({ length: n }, (_, i) => {
    const k = [0, 1, 2].map((a) => Math.round(pos[i * 3 + a] * 1e5)).join(',');
    if (!ids.has(k)) ids.set(k, ids.size);
    return ids.get(k)!;
  });
  const m = ids.size;
  const at = new Float32Array(m * 3);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) at[weld[i] * 3 + a] = pos[i * 3 + a];
  const par = Int32Array.from({ length: m }, (_, i) => i);
  const root = (a: number): number => {
    while (par[a] !== a) a = par[a] = par[par[a]];
    return a;
  };
  const nb: Set<number>[] = Array.from({ length: m }, () => new Set());
  for (let t = 0; t < tri.length; t += 3) {
    const q = [weld[tri[t]], weld[tri[t + 1]], weld[tri[t + 2]]];
    for (let k = 0; k < 3; k++) {
      nb[q[k]].add(q[(k + 1) % 3]);
      nb[q[(k + 1) % 3]].add(q[k]);
    }
    par[root(q[1])] = root(q[0]);
    par[root(q[2])] = root(q[0]);
  }
  const xAt = (y: number) => {
    if (y >= line[0][0]) return line[0][1];
    for (let k = 1; k < line.length; k++)
      if (y >= line[k][0]) return line[k][1] + ((line[k - 1][1] - line[k][1]) * (y - line[k][0])) / (line[k - 1][0] - line[k][0]);
    return line[line.length - 1][1];
  };
  let w = Float32Array.from({ length: m }, (_, i) => (Math.abs(at[i * 3]) > xAt(at[i * 3 + 1]) ? 1 : 0));
  const size = new Map<number, number>();
  for (let i = 0; i < m; i++) size.set(root(i), (size.get(root(i)) ?? 0) + 1);
  const main = [...size].sort((a, b) => b[1] - a[1])[0][0];
  for (let it = 0; it < 30; it++) {
    const prev = w;
    w = prev.map((x, i) => {
      if (!nb[i].size) return x;
      let s = 0;
      for (const j of nb[i]) s += prev[j];
      return (x + s / nb[i].size) / 2;
    });
  }
  const mains = [...w.keys()].filter((i) => root(i) === main);
  for (let i = 0; i < m; i++) {
    if (root(i) === main) continue;
    let best = Infinity;
    for (const j of mains) {
      const d = (at[i * 3] - at[j * 3]) ** 2 + (at[i * 3 + 1] - at[j * 3 + 1]) ** 2 + (at[i * 3 + 2] - at[j * 3 + 2]) ** 2;
      if (d < best) {
        best = d;
        w[i] = w[j];
      }
    }
  }
  return Float32Array.from({ length: n }, (_, i) => w[weld[i]]);
}

/** PBR + role for a source material (GLB values when present, else by name). */
function describeMaterial(
  name: string,
  src: (THREE.MeshStandardMaterial & { sheen?: number }) | undefined,
  mtlColor: string | undefined,
  tiled: boolean
): VfgMaterial {
  const color = mtlColor ?? (src?.color ? `#${src.color.getHexString()}` : '#ffffff');
  const role: GarmentRole = /fleece|sherpa/i.test(name)
    ? 'fleece'
    : /leather/i.test(name)
      ? 'leather'
      : /hardware/i.test(name)
      ? 'hardware'
      : /trim/i.test(name)
        ? 'trim'
        : /^wire_/.test(name)
          ? 'satin' // 3ds Max colours, glossy (Ns 32, Ks 0.35)
          : 'fabric';
  const preset = {
    fleece: [0.95, 0, 1],
    fabric: [tiled ? 0.51 : 0.85, 0, 0.3],
    satin: [0.4, 0.05, 0.5],
    leather: [0.55, 0, 0],
    trim: [0.7, 0, 0],
    hardware: [0.4, 0.3, 0],
  }[role];
  return {
    name,
    color,
    role,
    roughness: typeof src?.roughness === 'number' && src.roughness !== 1 ? src.roughness : preset[0],
    metalness: typeof src?.metalness === 'number' && src.metalness !== 0 ? src.metalness : preset[1],
    sheen: typeof src?.sheen === 'number' && src.sheen > 0 ? src.sheen : preset[2],
    main: false,
  };
}

/** The material covering the most surface is the main fabric (swatch target). */
function pickMainMaterial(materials: VfgMaterial[], tri: number[], triMat: number[], pos: number[]) {
  const area = new Float64Array(materials.length);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let t = 0; t < tri.length; t += 3) {
    a.fromArray(pos, tri[t] * 3);
    b.fromArray(pos, tri[t + 1] * 3).sub(a);
    c.fromArray(pos, tri[t + 2] * 3).sub(a);
    area[triMat[t / 3]] += b.cross(c).length() / 2;
  }
  let best = 0;
  area.forEach((v, i) => {
    if (v > area[best]) best = i;
  });
  if (materials[best]) materials[best].main = true;
}

for (const id of process.argv.slice(2)) await build(id);
