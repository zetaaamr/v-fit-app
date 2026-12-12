// Hybrid cloth: correctness + performance.
// Run: node --import ./scripts/ts-resolve.mjs scripts/test-cloth.ts
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GarmentRig, canonicalPose } from '../src/lib/tryon3d/garment-rig.ts';
import type { RigPose } from '../src/lib/tryon3d/garment-rig.ts';
import {
  LOWER_QUALITY,
  MAX_PARTICLES,
  QUALITY_PRESETS,
  pickQuality,
  shouldDowngrade,
} from '../src/lib/tryon3d/cloth-sim.ts';
import type { ClothQuality } from '../src/lib/tryon3d/cloth-sim.ts';
import { GARMENT_GROUP, specFromProduct } from '../src/lib/tryon3d/garment-spec.ts';
import type { GarmentKind, GarmentSpec } from '../src/lib/tryon3d/garment-spec.ts';

const S = 200; // px per torso unit, like the webcam overlay
const FPS = 30; // webcam frame rate
const BUDGET_MS = 1000 / FPS;
const KINDS = Object.keys(GARMENT_GROUP) as GarmentKind[];
const QUALITIES: (ClothQuality | undefined)[] = [undefined, 'low', 'medium', 'high'];
/** loose parts that get cloth: top hems (except the rib-hem jacket), skirts, dresses */
const LOOSE = new Set<GarmentKind>(['blazer', 'overshirt', 'tshirt', 'shirt', 'tank', 'skirt', 'slipDress', 'wrapDress']);

const spec = (kind: GarmentKind): GarmentSpec =>
  specFromProduct({ name: kind, category: 'top', garmentType: kind });

/** webcam-scale pose: turning, swaying, walking legs */
function pose(t: number, moving = true): RigPose {
  const p = canonicalPose();
  const yaw = moving ? Math.sin(t * 1.6) * 1.4 : 0;
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const pos = new THREE.Vector3(480 + (moving ? Math.sin(t * 2.3) * 60 : 0), 360, 0);
  const swing = moving ? Math.sin(t * 5) * 0.5 : 0;
  for (const [name, j] of Object.entries(p.joints)) {
    const side = name.endsWith('L') ? 1 : -1;
    if (name.startsWith('knee')) j.z += side * swing * 0.5;
    if (name.startsWith('ankle')) j.z += side * swing;
    j.multiplyScalar(S).applyQuaternion(q).add(pos);
  }
  return {
    ...p,
    scale: S,
    torsoPos: pos,
    torsoQuat: q,
    fit: { shoulder: 1.05, hip: 1.1, leg: 1 },
  };
}

const geos = (rig: GarmentRig) => {
  const out: THREE.BufferGeometry[] = [];
  rig.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) out.push(m.geometry);
  });
  return out;
};
const triangles = (rig: GarmentRig) =>
  geos(rig).reduce((n, g) => n + (g.index ? g.index.count : g.getAttribute('position').count) / 3, 0);
const geoBytes = (rig: GarmentRig) =>
  geos(rig).reduce(
    (n, g) => n + Object.values(g.attributes).reduce((m, a) => m + (a.array as Float32Array).byteLength, 0) + (g.index?.array.byteLength ?? 0),
    0
  );
// test hook into the private simulation
const simOf = (rig: GarmentRig) => (rig as unknown as { sim: import('../src/lib/tryon3d/cloth-sim.ts').ClothSim | null }).sim;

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

// ── correctness ──────────────────────────────────────────────────────────────
ok('Low = rigging lama persis (tanpa simulasi, mesh identik)', () => {
  for (const kind of KINDS) {
    const old = new GarmentRig(spec(kind), '#7b6958');
    const low = new GarmentRig(spec(kind), '#7b6958', { quality: 'low' });
    assert.equal(low.clothParticles, 0);
    const p = pose(1.3);
    old.setPose(p, 1 / FPS);
    low.setPose(p, 1 / FPS);
    const a = geos(old);
    const b = geos(low);
    assert.equal(a.length, b.length, kind);
    a.forEach((g, i) => assert.deepEqual(g.getAttribute('position').array, b[i].getAttribute('position').array, kind));
  }
});

ok('simulasi hanya di bagian longgar (rok, dress, ujung atasan), celana/jumpsuit/jaket rib tetap rigging', () => {
  for (const kind of KINDS) {
    const n = new GarmentRig(spec(kind), '#000', { quality: 'high' }).clothParticles;
    assert.equal(n > 0, LOOSE.has(kind), `${kind}: ${n} titik`);
    assert.ok(n <= MAX_PARTICLES, `${kind}: ${n} > ${MAX_PARTICLES}`);
  }
});

for (const [q, kind] of [['medium', 'slipDress'], ['high', 'slipDress'], ['high', 'skirt'], ['medium', 'tshirt']] as const) {
  ok(`${q} ${kind}: kain berayun saat bergerak, kembali ke bentuk rigging saat diam`, () => {
    const rig = new GarmentRig(spec(kind), '#000', { quality: q });
    const sim = simOf(rig)!;
    let maxDev = 0;
    for (let f = 0; f < 120; f++) {
      rig.setPose(pose(f / FPS), 1 / FPS);
      for (let i = 0; i < sim.count; i++) maxDev = Math.max(maxDev, sim.particle(i).distanceTo(sim.rigged(i)) / S);
    }
    assert.ok(maxDev > 0.02, `tidak berayun (maks ${maxDev.toFixed(3)})`);
    assert.ok(maxDev <= 0.35 + 1e-6, `melar ${maxDev.toFixed(3)}`);
    for (let f = 0; f < 90; f++) rig.setPose(pose(0, false), 1 / FPS);
    let rest = 0;
    for (let i = 0; i < sim.count; i++) rest = Math.max(rest, sim.particle(i).distanceTo(sim.rigged(i)) / S);
    console.log(`    ayunan maks ${maxDev.toFixed(3)}, sisa saat diam ${rest.toFixed(3)} (satuan torso)`);
    assert.ok(rest < 0.08, `tidak kembali (${rest.toFixed(3)})`);
  });
}

ok('collision: rok tidak menembus kaki (kapsul) saat berjalan + berputar', () => {
  const rig = new GarmentRig(spec('slipDress'), '#000', { quality: 'high' });
  const sim = simOf(rig)!;
  let inside = 0;
  let total = 0;
  const v = new THREE.Vector3();
  for (let f = 0; f < 300; f++) {
    const p = pose(f / FPS);
    rig.setPose(p, 1 / FPS);
    for (let i = sim.cols; i < sim.count; i++) {
      sim.particle(i, v);
      for (const s of ['L', 'R'] as const) {
        const segs: [THREE.Vector3, THREE.Vector3, number][] = [
          [p.joints[`hip${s}`], p.joints[`knee${s}`], 0.17],
          [p.joints[`knee${s}`], p.joints[`ankle${s}`], 0.115],
        ];
        for (const [a, b, r] of segs) {
          const closest = new THREE.Line3(a, b).closestPointToPoint(v, true, new THREE.Vector3());
          if (v.distanceTo(closest) < r * S * 1.1 * 0.9) inside++; // 10% tolerance
        }
      }
      total++;
    }
  }
  const pct = (inside / total) * 100;
  console.log(`    titik di dalam kaki: ${pct.toFixed(2)}%`);
  assert.ok(pct < 2, `${pct.toFixed(2)}% menembus`);
});

ok('stabil: frame terlewat / tracking hilang / dt aneh → tanpa NaN, snap ke rigging', () => {
  const rig = new GarmentRig(spec('wrapDress'), '#000', { quality: 'high' });
  for (const dt of [1 / FPS, 0, -1, 2, Number.NaN, 1 / 144, 0.2]) {
    rig.setPose(pose(Math.random() * 10), dt);
    for (const g of geos(rig)) assert.ok(Array.from(g.getAttribute('position').array).every(Number.isFinite), `NaN (dt=${dt})`);
  }
  // teleport (person re-enters the frame elsewhere)
  const far = pose(3);
  far.torsoPos.x += 5000;
  rig.setPose(far, 1 / FPS);
  for (const g of geos(rig)) assert.ok(Array.from(g.getAttribute('position').array).every(Number.isFinite), 'NaN teleport');
});

// ── quality per device ───────────────────────────────────────────────────────
ok('kualitas awal sesuai perangkat (Auto)', () => {
  const cases: [string, number, number | undefined, ClothQuality][] = [
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)', 12, 8, 'high'],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 6GB Laptop GPU Direct3D11 vs_5_0 ps_5_0, D3D11)', 12, 8, 'high'],
    ['ANGLE (AMD, AMD Radeon RX 6600 Direct3D11 vs_5_0 ps_5_0, D3D11)', 8, 8, 'high'],
    ['Apple M2', 8, 8, 'high'],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)', 8, 8, 'medium'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)', 4, 8, 'low'],
    ['Mali-G57', 8, 4, 'low'],
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)', 8, 8, 'low'],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060)', 2, 8, 'low'], // 2 cores: MediaPipe would starve
    ['', 8, undefined, 'medium'], // unknown GPU
  ];
  for (const [gpu, cores, memoryGB, want] of cases) assert.equal(pickQuality({ gpu, cores, memoryGB }), want, gpu || '(kosong)');
});

ok('Auto turun kualitas hanya bila kerja per frame melebihi anggaran', () => {
  assert.equal(shouldDowngrade(12, 30), false); // healthy
  assert.equal(shouldDowngrade(12, 15), false); // dim-light webcam at 15 FPS, work is fine
  assert.equal(shouldDowngrade(30, 30), true); // work doesn't fit 33 ms
  assert.equal(shouldDowngrade(18, 17), true); // slow and heavy
  assert.deepEqual([LOWER_QUALITY.high, LOWER_QUALITY.medium, LOWER_QUALITY.low], ['medium', 'low', null]);
});

ok('preset: Low paling ringan, High paling detail', () => {
  const [l, m, h] = (['low', 'medium', 'high'] as const).map((q) => QUALITY_PRESETS[q]);
  assert.ok(l.cloth === null && !l.antialias);
  assert.ok(l.renderScale < m.renderScale && m.renderScale <= h.renderScale);
  assert.ok(m.cloth!.iterations < h.cloth!.iterations);
});

// ── memory ───────────────────────────────────────────────────────────────────
ok('memori: 300× buat/buang rig (ganti produk / ukuran / kualitas / kamera on-off) tidak bocor', () => {
  const gc = (globalThis as { gc?: () => void }).gc;
  assert.ok(gc, 'jalankan dengan --expose-gc');
  const cycle = (n: number) => {
    for (let i = 0; i < n; i++) {
      const kind = KINDS[i % KINDS.length];
      const rig = new GarmentRig(spec(kind), '#7b6958', { quality: (['low', 'medium', 'high'] as const)[i % 3] });
      for (let f = 0; f < 5; f++) rig.setPose(pose(f / FPS), 1 / FPS);
      let disposed = 0;
      let geoCount = 0;
      rig.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          geoCount++;
          m.geometry.addEventListener('dispose', () => disposed++);
        }
      });
      rig.dispose();
      assert.equal(disposed, geoCount, `${kind}: ${geoCount - disposed} geometri tidak di-dispose`);
    }
  };
  cycle(60); // warm-up: JIT, caches
  gc!();
  const before = process.memoryUsage().heapUsed;
  cycle(300);
  gc!();
  const growth = (process.memoryUsage().heapUsed - before) / 1024 / 1024;
  console.log(`    heap sebelum ${(before / 1048576).toFixed(1)} MB, pertumbuhan setelah 300 siklus: ${growth.toFixed(2)} MB`);
  assert.ok(growth < 2, `heap tumbuh ${growth.toFixed(2)} MB`);
});

// ── performance ──────────────────────────────────────────────────────────────
console.log(`\nPerforma CPU per frame (rig + BodyFit + FlexLimb + kain), ${FPS} FPS kamera, anggaran ${BUDGET_MS.toFixed(1)} ms:`);
console.log('garment     kualitas  titik  segitiga  mesh-RAM  rata2 ms  p95 ms  maks ms');
let worstP95 = 0;
for (const kind of KINDS) {
  for (const q of QUALITIES) {
    const rig = new GarmentRig(spec(kind), '#7b6958', { quality: q });
    const times: number[] = [];
    for (let f = 0; f < 60; f++) rig.setPose(pose(f / FPS), 1 / FPS); // warm-up (JIT)
    for (let f = 0; f < 600; f++) {
      const p = pose(f / FPS);
      const t0 = performance.now();
      rig.setPose(p, 1 / FPS);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const mean = times.reduce((a, b) => a + b, 0) / times.length;
    const p95 = times[Math.floor(times.length * 0.95)];
    worstP95 = Math.max(worstP95, p95);
    console.log(
      `${kind.padEnd(11)} ${(q ?? '(lama)').padEnd(8)}  ${String(rig.clothParticles).padStart(5)}  ${String(triangles(rig)).padStart(8)}  ${(geoBytes(rig) / 1024).toFixed(0).padStart(5)} KB  ${mean.toFixed(3).padStart(8)}  ${p95.toFixed(3).padStart(6)}  ${times[times.length - 1].toFixed(3).padStart(7)}`
    );
    rig.dispose();
  }
}
// rig work must leave most of the frame for MediaPipe + GPU rendering
ok(`p95 terburuk ${worstP95.toFixed(2)} ms < 15% anggaran frame (${(BUDGET_MS * 0.15).toFixed(1)} ms)`, () => {
  assert.ok(worstP95 < BUDGET_MS * 0.15);
});

console.log(failed ? `\n${failed} tes gagal` : '\nSemua tes lolos');
if (failed) process.exit(1);
