// Real product meshes skinned to the V-FIT skeleton (live try-on):
// skinning, collision, fitting, performance.
// Run: node --no-warnings --import ./scripts/ts-resolve.mjs scripts/test-real-garment.ts
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import {
  BONE,
  BONES,
  RealGarment,
  computeBoneMatrices,
  deformGarment,
  garmentGirth,
  parseVfg,
  prepare,
  restFit,
} from '../src/lib/tryon3d/real-garment.ts';
import type { VfgData } from '../src/lib/tryon3d/real-garment.ts';
import { GarmentRig } from '../src/lib/tryon3d/garment-rig.ts';
import type { RigPose } from '../src/lib/tryon3d/garment-rig.ts';
import { specFromProduct } from '../src/lib/tryon3d/garment-spec.ts';
import type { BodyFit } from '../src/lib/tryon3d/body-fit.ts';
import { datasetModels } from '../src/data/dataset.ts';
import { products } from '../src/data/products.ts';

let failed = 0;
const ok = (name: string, fn: () => void) => {
  try {
    fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`✗ ${name}: ${(e as Error).message}`);
  }
};

const S = 200;
const O = new THREE.Vector3(500, 400, 0);
const V = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const live = datasetModels.filter((m) => m.liveRig);
const cache = new Map<string, VfgData>();
const load = (id: string): VfgData => {
  if (!cache.has(id)) {
    const b = readFileSync(join('public', datasetModels.find((m) => m.id === id)!.liveRig!.out));
    cache.set(id, parseVfg(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer));
  }
  return cache.get(id)!;
};

/** webcam-space pose built from the garment's own rest skeleton */
function poseFrom(d: VfgData, edit?: (j: Record<string, THREE.Vector3>) => void, quat = new THREE.Quaternion()): RigPose {
  const j: Record<string, THREE.Vector3> = {};
  for (const [k, v] of Object.entries(d.header.rest)) j[k] = V(v);
  edit?.(j);
  for (const k of Object.keys(j)) j[k].applyQuaternion(quat).multiplyScalar(S).add(O);
  return { scale: S, widthScale: 1, torsoPos: O.clone(), torsoQuat: quat, joints: j as RigPose['joints'] };
}

/** the runtime path: skinning (+ collision) */
function deform(d: VfgData, p: RigPose, fit: BodyFit = restFit(d.header.rest), collide = true) {
  const mats = computeBoneMatrices(d.header.rest, p, fit, BONES.map(() => new THREE.Matrix4()));
  const pos = new Float32Array(d.position.length);
  const nor = new Float32Array(d.normal.length);
  const stats = deformGarment(d, prepare(d), mats, p, fit, pos, nor, collide);
  return { pos, stats };
}
const vtx = (a: Float32Array, i: number) => V([a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]);
const restWorld = (d: VfgData, i: number) => vtx(d.position, i).multiplyScalar(S).add(O);

/** sleeve vertices (fully on an arm bone) of one side */
const sleeveVerts = (d: VfgData, side: 'L' | 'R') => {
  const out: number[] = [];
  const bones = side === 'L' ? [BONE.upperArmL, BONE.foreArmL] : [BONE.upperArmR, BONE.foreArmR];
  for (let i = 0; i < d.header.vertexCount; i++) if (bones.includes(d.skinIndex[i * 4]) && d.skinWeight[i * 4] === 255) out.push(i);
  return out;
};

/** is world point inside the garment body hull (fitted, posed)? */
function insideHull(d: VfgData, p: RigPose, fit: BodyFit, w: THREE.Vector3, slack = 0.98) {
  const hull = d.header.hull!;
  const g = garmentGirth(d.header.rest, fit);
  const l = w.clone().sub(p.torsoPos).applyQuaternion(p.torsoQuat.clone().invert()).divideScalar(p.scale);
  const y0 = hull[0][0];
  const dy = hull[1][0] - y0;
  const u = (l.y - y0) / dy;
  if (u < 0 || u > hull.length - 1) return false;
  const i0 = Math.min(hull.length - 2, Math.floor(u));
  const t = u - i0;
  const lerp = (k: number) => hull[i0][k] + (hull[i0 + 1][k] - hull[i0][k]) * t;
  const sm = Math.min(1, Math.max(0, (l.y - 0.15) / 0.7));
  const gy = g.hip + (g.shoulder - g.hip) * sm * sm * (3 - 2 * sm);
  const ex = l.x / (lerp(2) * gy);
  const ez = (l.z - lerp(1) * gy) / (lerp(3) * gy);
  return ex * ex + ez * ez < slack;
}

/** both forearms across the chest, in front of the body */
const crossArms = (d: VfgData) => (j: Record<string, THREE.Vector3>) => {
  const r = d.header.rest;
  const up = V(r.elbowL).distanceTo(V(r.shoulderL));
  const fo = V(r.wristL).distanceTo(V(r.elbowL));
  for (const [s, sign] of [['L', 1], ['R', -1]] as const) {
    j[`elbow${s}`] = V(r[`shoulder${s}`]).add(V([0.05 * sign, -0.8, 0.4]).normalize().multiplyScalar(up));
    j[`wrist${s}`] = j[`elbow${s}`].clone().add(V([-0.95 * sign, 0.25, 0.15]).normalize().multiplyScalar(fo));
  }
};

// ── assets ───────────────────────────────────────────────────────────────────
ok('setiap produk pakaian punya model live (mesh asli, ringan, bobot & data collision valid)', () => {
  for (const p of products.filter((x) => x.category !== 'accessory')) {
    const m = live.find((x) => x.id === p.id);
    assert.ok(m, `${p.name} tanpa liveRig`);
    const d = load(p.id);
    const mb = statSync(join('public', m.liveRig!.out)).size / 1048576;
    assert.ok(mb < 3, `${p.id}: ${mb.toFixed(2)} MB`);
    for (let i = 0; i < d.header.vertexCount; i++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += d.skinWeight[i * 4 + k];
      assert.equal(sum, 255, `${p.id} v${i}: bobot ${sum}`);
    }
    assert.equal(d.header.materials.filter((x) => x.main).length, 1, 'satu kain utama');
    assert.ok(d.header.hull?.length === 24 && d.header.armRadius, 'data collision hilang');
  }
  assert.ok(!load('dress-001').header.materials.some((m) => m.name === 'wire_204204204'), 'avatar ikut terbawa');
});

ok('normal vertex konsisten dengan permukaannya', () => {
  for (const m of live) {
    const d = load(m.id);
    const faceN = new Float32Array(d.position.length);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let t = 0; t < d.index.length; t += 3) {
      a.fromArray(d.position, d.index[t] * 3);
      b.fromArray(d.position, d.index[t + 1] * 3).sub(a);
      c.fromArray(d.position, d.index[t + 2] * 3).sub(a);
      const n = b.cross(c);
      for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) faceN[d.index[t + k] * 3 + q] += n.getComponent(q);
    }
    let good = 0;
    let total = 0;
    for (let i = 0; i < d.header.vertexCount; i++) {
      const f = vtx(faceN, i);
      if (f.lengthSq() < 1e-20) continue;
      total++;
      if (Math.abs(f.normalize().dot(vtx(d.normal, i))) > 0.5) good++;
    }
    assert.ok(good / total > 0.9, `${m.id}: ${((good / total) * 100).toFixed(1)}%`);
  }
});

// ── shape preserved ──────────────────────────────────────────────────────────
for (const m of live) {
  ok(`${m.id}: pose asli = bentuk asli persis, collision tidak menggeser apa pun`, () => {
    const d = load(m.id);
    const { pos, stats } = deform(d, poseFrom(d));
    let err = 0;
    for (let i = 0; i < d.header.vertexCount; i++) err = Math.max(err, restWorld(d, i).distanceTo(vtx(pos, i)));
    assert.equal(stats.pushed, 0, `${stats.pushed} vertex terdorong di pose asli`);
    assert.ok(err < 1e-2, `error ${err}`);
  });
}

// ── collision ────────────────────────────────────────────────────────────────
ok('tangan menyilang di depan dada: lengan baju tetap DI LUAR badan baju (tanpa collision tembus)', () => {
  for (const id of ['dress-001', 'jacket-001']) {
    const d = load(id);
    const p = poseFrom(d, crossArms(d));
    const fit = restFit(d.header.rest);
    const count = (pos: Float32Array) =>
      [...sleeveVerts(d, 'L'), ...sleeveVerts(d, 'R')].filter((i) => insideHull(d, p, fit, vtx(pos, i))).length;
    const before = count(deform(d, p, fit, false).pos);
    const { pos, stats } = deform(d, p, fit, true);
    const after = count(pos);
    console.log(`    ${id}: vertex lengan di dalam badan ${before} → ${after} (${stats.pushed} didorong)`);
    assert.ok(before > 30, `${id}: pose uji tidak menyilang (${before})`);
    assert.equal(after, 0);
  }
});

ok('tangan menyilang: lengan kiri & kanan tidak saling tembus', () => {
  const d = load('jacket-001');
  const p = poseFrom(d, crossArms(d));
  const fit = restFit(d.header.rest);
  const g = garmentGirth(d.header.rest, fit);
  const [rUp, rFo] = d.header.armRadius!;
  const inR = (w: THREE.Vector3) =>
    [
      [p.joints.shoulderR, p.joints.elbowR, rUp],
      [p.joints.elbowR, p.joints.wristR, rFo],
    ].some(([a, b, r]) => new THREE.Line3(a as THREE.Vector3, b as THREE.Vector3).closestPointToPoint(w, true, new THREE.Vector3()).distanceTo(w) < (r as number) * S * g.shoulder * 0.98);
  const before = sleeveVerts(d, 'L').filter((i) => inR(vtx(deform(d, p, fit, false).pos, i))).length;
  const pos = deform(d, p, fit, true).pos;
  const after = sleeveVerts(d, 'L').filter((i) => inR(vtx(pos, i))).length;
  console.log(`    lengan kiri di dalam lengan kanan: ${before} → ${after}`);
  assert.equal(after, 0);
});

ok('badan berputar 60° sambil tangan menyilang: tetap bebas tembus & mengikuti skeleton', () => {
  const d = load('jacket-001');
  const q = new THREE.Quaternion().setFromAxisAngle(V([0, 1, 0]), Math.PI / 3);
  const p = poseFrom(d, crossArms(d), q);
  const fit = restFit(d.header.rest);
  const { pos } = deform(d, p, fit, true);
  const inside = [...sleeveVerts(d, 'L'), ...sleeveVerts(d, 'R')].filter((i) => insideHull(d, p, fit, vtx(pos, i))).length;
  assert.equal(inside, 0);
  // body pieces still exactly follow the rotated torso
  let err = 0;
  for (let i = 0; i < d.header.vertexCount; i++) {
    if (d.skinIndex[i * 4] !== BONE.torsoUpper || d.skinWeight[i * 4] !== 255) continue;
    const want = vtx(d.position, i).applyQuaternion(q).multiplyScalar(S).add(O);
    err = Math.max(err, want.distanceTo(vtx(pos, i)));
  }
  assert.ok(err < 1e-2, `badan bergeser ${err}`);
});

ok('lutut diangkat ke depan: rok terdorong keluar dari paha (tidak tembus)', () => {
  for (const id of ['dress-001', 'dragon-001']) {
    const d = load(id);
    const r = d.header.rest;
    const thigh = V(r.kneeL).distanceTo(V(r.hipL));
    const p = poseFrom(d, (j) => {
      j.kneeL = V(r.hipL).add(V([0.05, -0.45, 0.9]).normalize().multiplyScalar(thigh));
      j.ankleL = j.kneeL.clone().add(V([0, -1, 0.1]).normalize().multiplyScalar(thigh * 0.95));
    });
    const fit = restFit(d.header.rest);
    const g = garmentGirth(r, fit);
    const rT = d.header.legRadius![0] * S * g.hip * 0.98;
    const seg = new THREE.Line3(p.joints.hipL, p.joints.kneeL);
    const inThigh = (pos: Float32Array) => {
      let n = 0;
      for (let i = 0; i < d.header.vertexCount; i++) {
        // skirt / hem only: sleeves and legwear (on the thigh by design) excluded
        const b0 = d.skinIndex[i * 4];
        if (d.position[i * 3 + 1] >= -0.05 || (b0 >= BONE.upperArmL && b0 <= BONE.shinR)) continue;
        const w = vtx(pos, i);
        if (seg.closestPointToPoint(w, true, new THREE.Vector3()).distanceTo(w) < rT) n++;
      }
      return n;
    };
    const before = inThigh(deform(d, p, fit, false).pos);
    const after = inThigh(deform(d, p, fit, true).pos);
    console.log(`    ${id}: vertex rok di dalam paha ${before} → ${after}`);
    assert.ok(before > 5, `${id}: pose uji tidak menembus (${before})`);
    assert.equal(after, 0);
  }
});

/** leg segments of one side with their capsule radius (px) */
const legSegs = (d: VfgData, p: RigPose, side: 'L' | 'R') => {
  const g = garmentGirth(d.header.rest, restFit(d.header.rest));
  const [rT, rS] = d.header.legRadius!;
  const j = p.joints;
  return [
    [new THREE.Line3(j[`hip${side}`], j[`knee${side}`]), rT * S * g.hip],
    [new THREE.Line3(j[`knee${side}`], j[`ankle${side}`]), rS * S * g.hip],
  ] as [THREE.Line3, number][];
};

ok('Trouser: tiap kaki celana ikut tulang kakinya sendiri (bukan rok), pinggang ikut pinggul', () => {
  const d = load('trouser-001');
  const kneeY = d.header.rest.kneeL[1];
  let legs = 0;
  for (let i = 0; i < d.header.vertexCount; i++) {
    const [x, y] = [d.position[i * 3], d.position[i * 3 + 1]];
    const bones = [0, 1, 2, 3].filter((k) => d.skinWeight[i * 4 + k] > 0).map((k) => d.skinIndex[i * 4 + k]);
    assert.ok(!bones.includes(BONE.skirt), 'celana memakai tulang rok');
    const left = bones.some((b) => b === BONE.thighL || b === BONE.shinL);
    const right = bones.some((b) => b === BONE.thighR || b === BONE.shinR);
    assert.ok(!(left && right), `v${i} ikut dua kaki`);
    if (y > 0.05) assert.deepEqual(bones, [BONE.torsoLower], 'pinggang harus ikut pinggul');
    if (y < kneeY * 0.5 && Math.abs(x) > 0.08) assert.ok(x > 0 ? left : right, `v${i} (x ${x.toFixed(2)}) ikut kaki yang salah`);
    if (y < kneeY - 0.15) {
      legs++;
      assert.ok(bones.every((b) => [BONE.shinL, BONE.shinR].includes(b)), 'betis tidak ikut tulang betis');
    }
  }
  assert.ok(legs > 1000);
});

ok('Trouser: lutut diangkat / kaki menyilang — kain tetap di luar kapsul kedua kaki', () => {
  const d = load('trouser-001');
  const r = d.header.rest;
  const thigh = V(r.kneeL).distanceTo(V(r.hipL));
  const poses: [string, [number, number, number], [number, number, number]][] = [
    ['lutut diangkat', [0.05, -0.45, 0.9], [0, -1, 0.1]],
    ['kaki menyilang', [-0.28, -1, 0.15], [-0.2, -1, 0.05]],
  ];
  for (const [name, th, sh] of poses) {
    const p = poseFrom(d, (j) => {
      j.kneeL = V(r.hipL).add(V(th).normalize().multiplyScalar(thigh));
      j.ankleL = j.kneeL.clone().add(V(sh).normalize().multiplyScalar(thigh));
    });
    const inside = (pos: Float32Array) => {
      let deep = 0;
      let n = 0;
      for (let i = 0; i < d.header.vertexCount; i++) {
        if (d.position[i * 3 + 1] >= -0.05) continue;
        const w = vtx(pos, i);
        let bad = false;
        for (const side of ['L', 'R'] as const)
          for (const [seg, rad] of legSegs(d, p, side)) {
            const depth = 1 - seg.closestPointToPoint(w, true, new THREE.Vector3()).distanceTo(w) / rad;
            if (depth > 0.02) bad = true;
            deep = Math.max(deep, depth);
          }
        if (bad) n++;
      }
      return { n, deep };
    };
    const before = inside(deform(d, p, restFit(r), false).pos);
    const after = inside(deform(d, p, restFit(r), true).pos);
    console.log(`    ${name}: vertex di dalam kaki ${before.n} → ${after.n} (terdalam ${(before.deep * 100).toFixed(0)}% → ${(Math.max(0, after.deep) * 100).toFixed(0)}% radius)`);
    assert.ok(before.n > 20, `${name}: pose uji tidak menembus (${before.n})`);
    assert.equal(after.n, 0, `${name}: masih ${after.n} di dalam`);
  }
});

ok('Trouser: lebar pinggul & tinggi kaki ikut BodyFit / tracking pengguna', () => {
  const d = load('trouser-001');
  const r = d.header.rest;
  const width = (pos: Float32Array) => {
    let w = 0;
    for (let i = 0; i < d.header.vertexCount; i++) if (Math.abs(d.position[i * 3 + 1]) < 0.02) w = Math.max(w, Math.abs(pos[i * 3] - O.x));
    return w;
  };
  const base = width(deform(d, poseFrom(d)).pos);
  const rf = restFit(r);
  const wide = width(deform(d, poseFrom(d, (j) => {
    j.hipL.x *= 1.2;
    j.hipR.x *= 1.2;
  }), { ...rf, hip: rf.hip * 1.2 }, false).pos);
  assert.ok(Math.abs(wide / base - 1.2) < 0.02, `lebar ×${(wide / base).toFixed(3)}`);
  const low = (pos: Float32Array) => Math.min(...Array.from({ length: d.header.vertexCount }, (_, i) => pos[i * 3 + 1]));
  const longer = low(deform(d, poseFrom(d, (j) => {
    for (const s of ['L', 'R'] as const) {
      j[`knee${s}`].y *= 1.15;
      j[`ankle${s}`].y *= 1.15;
    }
  }), rf, false).pos);
  assert.ok(longer < low(deform(d, poseFrom(d)).pos) - 0.15 * S, 'ujung celana tidak ikut turun');
});

ok('Jacket (satu mesh): bobot lengan halus di lubang lengan, tidak bocor ke badan, sisi benar', () => {
  const d = load('jacket-001');
  const armW = prepare(d).armW;
  let jump = 0;
  for (let t = 0; t < d.index.length; t += 3)
    for (let k = 0; k < 3; k++) jump = Math.max(jump, Math.abs(armW[d.index[t + k]] - armW[d.index[t + ((k + 1) % 3)]]));
  assert.ok(jump < 0.6, `bobot melompat ${jump.toFixed(2)} dalam satu segitiga`);
  for (let i = 0; i < d.header.vertexCount; i++) {
    const [x, y] = [d.position[i * 3], d.position[i * 3 + 1]];
    if (Math.abs(x) < 0.2) assert.equal(armW[i], 0, `badan (x ${x.toFixed(2)}, y ${y.toFixed(2)}) ikut lengan`);
    if (y < 0.4 && Math.abs(x) > 0.5) assert.ok(armW[i] > 0.99, 'lengan bawah ikut badan');
    for (let k = 0; k < 4; k++) {
      if (!d.skinWeight[i * 4 + k]) continue;
      const b = d.skinIndex[i * 4 + k];
      if (b === BONE.upperArmL || b === BONE.foreArmL) assert.ok(x > 0, 'lengan kiri di sisi kanan');
      if (b === BONE.upperArmR || b === BONE.foreArmR) assert.ok(x < 0, 'lengan kanan di sisi kiri');
    }
  }
});

ok('tekstur asli berwarna (colored): warna Original apa adanya, tidak diwarnai swatch', () => {
  for (const id of ['trouser-001', 'jacket-001']) {
    const m = datasetModels.find((x) => x.id === id)!;
    const d = load(id);
    const g = new RealGarment(d, '#123456', true, { tile: m.fabricTile });
    const main = (g.mesh.material as THREE.MeshPhysicalMaterial[]).find((_, i) => d.header.materials[i].main)!;
    assert.equal(main.color.getHexString(), 'ffffff', id);
  }
  const dragon = datasetModels.find((x) => x.id === 'dragon-001')!;
  const d = load('dragon-001');
  const g = new RealGarment(d, '#123456', true, { tile: dragon.fabricTile });
  const main = (g.mesh.material as THREE.MeshPhysicalMaterial[]).find((_, i) => d.header.materials[i].main)!;
  assert.equal(main.color.getHexString(), '123456', 'tile luminance harus tetap diwarnai');
});

ok('tracking rusak (tulang panjang 0 / NaN) tidak merusak mesh', () => {
  const d = load('jacket-001');
  const p = poseFrom(d, (j) => {
    j.elbowL = j.shoulderL.clone();
    j.wristR = new THREE.Vector3(Number.NaN, 0, 0);
  });
  const { pos } = deform(d, p);
  assert.ok(Array.from(pos).every(Number.isFinite), 'NaN');
});

// ── fitting ──────────────────────────────────────────────────────────────────
ok('fitting: bahu & pinggul baju jatuh tepat di bahu & pinggul pengguna (lebar berbeda dari avatar)', () => {
  for (const m of live) {
    const d = load(m.id);
    const r = d.header.rest;
    for (const k of [0.85, 1.15, 1.3]) {
      // user's shoulders k× and hips (2-k)× the avatar's, measured by BodyFit
      const p = poseFrom(d, (j) => {
        j.shoulderL = V(r.shoulderL).multiply(V([k, 1, 1]));
        j.shoulderR = V(r.shoulderR).multiply(V([k, 1, 1]));
        j.hipL = V(r.hipL).multiply(V([2 - k, 1, 1]));
        j.hipR = V(r.hipR).multiply(V([2 - k, 1, 1]));
      });
      const rf = restFit(r);
      const fit = { shoulder: rf.shoulder * k, hip: rf.hip * (2 - k), leg: 1 };
      const mats = computeBoneMatrices(r, p, fit, BONES.map(() => new THREE.Matrix4()));
      const shoulder = V(r.shoulderL).applyMatrix4(mats[BONE.torsoUpper]);
      const hip = V(r.hipL).applyMatrix4(mats[BONE.torsoLower]);
      assert.ok(shoulder.distanceTo(p.joints.shoulderL) < 0.5, `${m.id} bahu ×${k}: meleset ${shoulder.distanceTo(p.joints.shoulderL).toFixed(1)} px`);
      assert.ok(hip.distanceTo(p.joints.hipL) < 0.5, `${m.id} pinggul ×${2 - k}: meleset ${hip.distanceTo(p.joints.hipL).toFixed(1)} px`);
    }
  }
});

ok('fitting: pengguna sangat ramping / lebar memakai rasio mentah, bukan nilai yang dibatasi', () => {
  const d = load('dragon-001');
  const r = d.header.rest;
  const restSh = r.shoulderL[0] - r.shoulderR[0];
  const g = garmentGirth(r, { shoulder: 0.85, hip: 0.85, leg: 1, shoulderRatio: restSh * 0.8, hipRatio: (r.hipL[0] - r.hipR[0]) * 1.1 });
  assert.ok(Math.abs(g.shoulder - 0.8) < 1e-9, `bahu ${g.shoulder}`);
  assert.ok(Math.abs(g.hip - 1.1) < 1e-9, `pinggul ${g.hip}`);
});

ok('fitting: lengan baju menebal sesuai bahu, panjangnya ikut lengan pengguna', () => {
  const d = load('jacket-001');
  const r = d.header.rest;
  const p = poseFrom(d, (j) => {
    // 15% longer forearm
    j.wristL = j.elbowL.clone().add(V(r.wristL).sub(V(r.elbowL)).multiplyScalar(1.15));
  });
  const { pos } = deform(d, p, restFit(r), false);
  let maxEnd = 0;
  for (const i of sleeveVerts(d, 'L')) {
    if (d.skinIndex[i * 4] !== BONE.foreArmL) continue;
    // projection along the tracked forearm
    const t = vtx(pos, i).sub(p.joints.elbowL).dot(p.joints.wristL.clone().sub(p.joints.elbowL).normalize());
    maxEnd = Math.max(maxEnd, t);
  }
  const restLen = V(r.wristL).distanceTo(V(r.elbowL)) * S;
  assert.ok(maxEnd > restLen * 1.1, `manset tidak ikut memanjang (${(maxEnd / restLen).toFixed(2)})`);
});

ok('rok berayun saat pinggul bergerak lalu kembali tenang; mati di Low (sway: false)', () => {
  const d = load('dress-001');
  const fit = restFit(d.header.rest);
  const g = new RealGarment(d, '#ffffff', true, { sway: true });
  const p = poseFrom(d);
  let peak = 0;
  for (let f = 0; f < 30; f++) {
    p.torsoPos.x = O.x + Math.sin(f / 3) * 120;
    g.update(p, fit, 1 / 30);
    peak = Math.max(peak, g.skirtTilt);
  }
  for (let f = 0; f < 120; f++) g.update(p, fit, 1 / 30);
  assert.ok(peak > 0.02, `tidak berayun (${peak.toFixed(3)})`);
  assert.ok(g.skirtTilt < 0.01, `tidak tenang (${g.skirtTilt.toFixed(3)})`);
  const off = new RealGarment(d, '#ffffff', true, { sway: false });
  for (let f = 0; f < 30; f++) {
    p.torsoPos.x = O.x + Math.sin(f / 3) * 120;
    off.update(p, fit, 1 / 30);
  }
  assert.equal(off.skirtTilt, 0);
});

ok('GarmentRig: model asli menggantikan bentuk procedural, swatch & dispose tetap jalan', () => {
  const product = products.find((x) => x.id === 'jacket-001')!;
  const d = load('jacket-001');
  const rig = new GarmentRig(specFromProduct(product), product.colors[0].hex, { look: product.look, quality: 'medium' });
  const real = new RealGarment(d, product.colors[0].hex, true);
  rig.attachReal(real);
  assert.ok(rig.usingRealModel);
  assert.deepEqual(rig.root.children.filter((c) => c.visible), [real.mesh], 'procedural masih terlihat');
  const rp = { ...poseFrom(d), fit: restFit(d.header.rest) };
  rig.setPose(rp, 1 / 30);
  const bone = real.mesh.skeleton.bones[BONE.torsoUpper].matrixWorld.elements;
  assert.ok(bone[12] === O.x && bone[13] === O.y, 'tulang (GPU skinning) tidak di-update');
  assert.ok(real.lastFrame && real.lastFrame.legCaps.length === 4 * 7, 'uniform collision tidak di-update');
  assert.ok(restWorld(d, 0).distanceTo(vtx(real.cpuPositions(rp, rp.fit), 0)) < 1e-2, 'referensi CPU berbeda');
  const main = (real.mesh.material as THREE.MeshPhysicalMaterial[]).find((_, i) => d.header.materials[i].main)!;
  assert.equal(`#${main.color.getHexString()}`, d.header.materials.find((m) => m.main)!.color, 'Original harus warna dataset');
  rig.setColor('#B0A898', false);
  assert.equal(`#${main.color.getHexString()}`, '#b0a898');
  let disposed = false;
  real.mesh.geometry.addEventListener('dispose', () => (disposed = true));
  rig.dispose();
  assert.ok(disposed, 'geometri model asli tidak di-dispose');
});

// ── performance ──────────────────────────────────────────────────────────────
ok('performa: CPU per frame di aplikasi (matriks tulang + uniform collision) sangat kecil', () => {
  for (const m of live) {
    const d = load(m.id);
    const g = new RealGarment(d, '#ffffff', true);
    const fit = restFit(d.header.rest);
    const times: number[] = [];
    for (let f = 0; f < 300; f++) {
      const p = poseFrom(d, f % 2 ? crossArms(d) : undefined, new THREE.Quaternion().setFromAxisAngle(V([0, 1, 0]), Math.sin(f / 20)));
      g.update(p, fit, 1 / 30);
      if (f >= 30) times.push(g.lastMs);
    }
    times.sort((a, b) => a - b);
    const p95 = times[Math.floor(times.length * 0.95)];
    console.log(`    ${m.id}: p95 ${p95.toFixed(3)} ms`);
    assert.ok(p95 < 0.5, `${m.id}: ${p95.toFixed(3)} ms`);
  }
});

ok('referensi CPU (sama persis dengan shader GPU) tetap cukup cepat untuk fallback', () => {
  for (const m of live) {
    const d = load(m.id);
    const g = new RealGarment(d, '#ffffff', true);
    const fit = restFit(d.header.rest);
    const times: number[] = [];
    for (let f = 0; f < 120; f++) {
      const q = new THREE.Quaternion().setFromAxisAngle(V([0, 1, 0]), Math.sin(f / 20));
      const p = poseFrom(d, f % 2 ? crossArms(d) : undefined, q);
      const t0 = performance.now();
      g.cpuPositions(p, fit);
      if (f >= 20) times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const p95 = times[Math.floor(times.length * 0.95)];
    console.log(`    ${m.id}: ${d.header.vertexCount} vertex, rata² ${(times.reduce((a, b) => a + b, 0) / times.length).toFixed(2)} ms, p95 ${p95.toFixed(2)} ms`);
    assert.ok(p95 < 6, `${m.id}: p95 ${p95.toFixed(2)} ms`);
  }
});

console.log(failed ? `\n${failed} tes gagal` : '\nSemua tes lolos');
if (failed) process.exit(1);
