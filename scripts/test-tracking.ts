// Self-check for 360° tracking + occlusion. Run: node scripts/test-tracking.ts
// A synthetic body is rotated in 3D and projected like a webcam would see it,
// with MediaPipe's habits: compressed + noisy depth, far-side landmarks fading,
// and left/right labels swapping when the back faces the camera.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PoseSolver } from '../src/lib/tryon3d/pose-solver.ts';
import type { SolveResult } from '../src/lib/tryon3d/pose-solver.ts';
import { smoothLandmarks } from '../src/lib/tryon/body-detection.ts';
import type { Landmark } from '../src/lib/tryon/pose-engine.ts';

const W = 1000;
const H = 1000;
const T = 200;
const DEG = 180 / Math.PI;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

// body frame, torso units: +x wearer's left, +y up, +z forward
const BODY: Record<number, [number, number, number]> = {
  0: [0, 1.35, 0.12], 2: [0.06, 1.42, 0.1], 5: [-0.06, 1.42, 0.1],
  11: [0.44, 1, 0], 12: [-0.44, 1, 0],
  13: [0.65, 0.43, 0], 14: [-0.65, 0.43, 0],
  15: [0.77, -0.05, 0], 16: [-0.77, -0.05, 0],
  23: [0.2, 0, 0], 24: [-0.2, 0, 0],
  25: [0.23, -0.9, 0], 26: [-0.23, -0.9, 0],
  27: [0.25, -1.76, 0], 28: [-0.25, -1.76, 0],
};
const PAIRS = [[2, 5], [11, 12], [13, 14], [15, 16], [23, 24], [25, 26], [27, 28]];

interface Opts {
  noise?: number;
  /** MediaPipe swaps L/R labels on back views */
  mislabel?: boolean;
  hide?: number[];
  override?: Record<number, [number, number, number]>;
}

function frame(yaw: number, o: Opts = {}): Landmark[] {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const n = o.noise ?? 1;
  const lm: Landmark[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }));
  const cos = Math.cos(yaw);
  const sideOn = Math.abs(Math.sin(yaw)) > 0.75;
  for (const [k, b] of Object.entries({ ...BODY, ...o.override })) {
    const i = Number(k);
    const v = new THREE.Vector3(...b).applyQuaternion(q);
    const far = b[0] !== 0 && Math.sign(b[0]) * Math.sign(Math.sin(yaw)) > 0; // side turned away
    let vis = 0.95;
    if (i <= 5) vis = cos > 0.2 ? 0.95 : cos < -0.2 ? 0.02 : 0.4;
    else if (sideOn && far) vis = 0.25;
    if (o.hide?.includes(i)) vis = 0;
    lm[i] = {
      x: (500 + v.x * T + n * 2 * rnd()) / W,
      y: (450 - v.y * T + n * 2 * rnd()) / H,
      z: -(v.z * T * 0.4 + n * 0.03 * T * rnd()) / W, // depth compressed + noisy
      visibility: vis,
    };
  }
  if (o.mislabel !== false && cos < -0.2) {
    for (const [a, b] of PAIRS) [lm[a], lm[b]] = [lm[b], lm[a]];
  }
  return lm;
}

/** Feeds frames through the same smoothing + solver as CameraTryOn. */
function tracker() {
  const solver = new PoseSolver();
  let smoothed: Landmark[] | null = null;
  return (lm: Landmark[]): SolveResult | null => {
    smoothed = smoothLandmarks(lm, smoothed);
    return solver.solve(smoothed, W, H);
  };
}

const ok = (name: string, fn: () => void) => {
  try {
    fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    console.log(`✗ ${name}: ${(e as Error).message}`);
    process.exitCode = 1;
  }
};

// ── rotation ─────────────────────────────────────────────────────────────────
const turns = [
  { dir: 1, speed: 4, mislabel: true },
  { dir: -1, speed: 4, mislabel: true },
  { dir: 1, speed: 4, mislabel: false },
  { dir: -1, speed: 8, mislabel: true },
];
for (const { dir, speed, mislabel } of turns) {
  const label = `${dir > 0 ? 'ke kiri' : 'ke kanan'}, ${speed}°/frame, label L/R ${mislabel ? 'tertukar' : 'benar'} saat membelakangi`;
  ok(`putar 360° (${label}): ikut arah, tidak terbalik`, () => {
    const step = tracker();
    for (let i = 0; i < 20; i++) step(frame(0));
    let prev: number | null = null;
    let maxErr = 0;
    let sumErr = 0;
    let maxJump = 0;
    let frames = 0;
    for (let deg = 0; deg <= 360; deg += speed) {
      const truth = (dir * deg) / DEG;
      const r = step(frame(truth, { mislabel }));
      assert.ok(r, `kehilangan tracking di ${deg}°`);
      const err = Math.abs(wrap(r.yaw - truth)) * DEG;
      if (process.env.DEBUG) console.log(`      ${deg}° → ${(r.yaw * DEG).toFixed(0)}°`);
      maxErr = Math.max(maxErr, err);
      sumErr += err;
      frames++;
      if (prev !== null) maxJump = Math.max(maxJump, Math.abs(wrap(r.yaw - prev)) * DEG);
      prev = r.yaw;
      // never upside down
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(r.pose.torsoQuat);
      assert.ok(up.y > 0.9, `pakaian terbalik di ${deg}° (up.y=${up.y.toFixed(2)})`);
    }
    console.log(`    error rata-rata ${(sumErr / frames).toFixed(1)}°, maks ${maxErr.toFixed(1)}°, lompatan maks ${maxJump.toFixed(1)}°/frame`);
    // fast turns lag briefly at the side view while L/R labels are ambiguous;
    // what must never happen is a flip (error ≥ 90°) or a jump
    const fast = speed > 4;
    assert.ok(maxErr < (fast ? 60 : 45), `error maks ${maxErr.toFixed(1)}°`);
    assert.ok(sumErr / frames < (fast ? 20 : 12), `error rata-rata ${(sumErr / frames).toFixed(1)}°`);
    assert.ok(maxJump < speed + 20, `lompatan ${maxJump.toFixed(1)}°/frame (berbalik/flip)`);
  });
}

ok('diam menghadap kamera: jitter yaw kecil', () => {
  const step = tracker();
  const ys: number[] = [];
  for (let i = 0; i < 120; i++) {
    const r = step(frame(0, { noise: 2 }))!;
    if (i >= 20) ys.push(r.yaw * DEG);
  }
  const mean = ys.reduce((a, b) => a + b, 0) / ys.length;
  const sd = Math.sqrt(ys.reduce((a, b) => a + (b - mean) ** 2, 0) / ys.length);
  console.log(`    yaw ${mean.toFixed(1)}° ± ${sd.toFixed(2)}°`);
  assert.ok(Math.abs(mean) < 10 && sd < 3, `yaw ${mean.toFixed(1)} ± ${sd.toFixed(2)}`);
});

ok('membelakangi kamera (label L/R tertukar): tetap tampak belakang', () => {
  const step = tracker();
  for (let i = 0; i < 80; i++) {
    const r = step(frame(Math.PI))!;
    if (i > 8) assert.ok(Math.abs(wrap(r.yaw)) * DEG > 150, `frame ${i}: yaw ${(r.yaw * DEG).toFixed(0)}°`);
  }
});

ok('satu frame glitch (label tertukar) tidak membalik pakaian', () => {
  const step = tracker();
  for (let i = 0; i < 30; i++) step(frame(0));
  const before = step(frame(0))!.yaw;
  const bad = frame(0);
  for (const [a, b] of PAIRS) [bad[a], bad[b]] = [bad[b], bad[a]];
  const during = step(bad)!.yaw;
  const after = step(frame(0))!.yaw;
  assert.ok(Math.abs(wrap(during - before)) * DEG < 10, `glitch: ${(during * DEG).toFixed(0)}°`);
  assert.ok(Math.abs(wrap(after - before)) * DEG < 10, `setelah glitch: ${(after * DEG).toFixed(0)}°`);
});

ok('ukuran tubuh (BodyFit) tidak menyusut saat menyamping', () => {
  const step = tracker();
  let front = 0;
  for (let i = 0; i < 40; i++) front = step(frame(0, { noise: 0 }))!.pose.fit!.shoulder;
  let min = Infinity;
  for (let deg = 0; deg <= 90; deg += 3) min = Math.min(min, step(frame(deg / DEG, { noise: 0 }))!.pose.fit!.shoulder);
  for (let i = 0; i < 30; i++) min = Math.min(min, step(frame(Math.PI / 2, { noise: 0 }))!.pose.fit!.shoulder);
  assert.ok(front - min < 0.03, `bahu ${front.toFixed(3)} → ${min.toFixed(3)}`);
});

// ── occlusion / missing landmarks ────────────────────────────────────────────
ok('menyamping: bahu & pinggul jauh tertutup → tracking tetap jalan, tidak bergeser', () => {
  const step = tracker();
  for (let i = 0; i < 20; i++) step(frame(Math.PI / 2 - 0.3));
  let prev: THREE.Vector3 | null = null;
  for (let i = 0; i < 40; i++) {
    const r = step(frame(Math.PI / 2));
    assert.ok(r, `frame ${i} hilang`);
    if (prev) assert.ok(r.pose.torsoPos.distanceTo(prev) < 6, `torso bergeser ${r.pose.torsoPos.distanceTo(prev).toFixed(1)}px`);
    prev = r.pose.torsoPos.clone();
  }
});

ok('lengan tertutup sesaat: tetap di posisi terakhir, lalu kembali halus ke posisi istirahat', () => {
  const step = tracker();
  const raised = { 13: [0.6, 1.5, 0], 15: [0.7, 2.0, 0] } as Record<number, [number, number, number]>;
  let last: THREE.Vector3 | null = null;
  for (let i = 0; i < 30; i++) last = step(frame(0, { override: raised, noise: 0 }))!.pose.joints.wristL.clone();
  const held = step(frame(0, { override: raised, hide: [13, 15], noise: 0 }))!.pose.joints.wristL;
  assert.ok(held.distanceTo(last!) < 0.05 * T, `lengan melompat ${held.distanceTo(last!).toFixed(1)}px`);
  let r: SolveResult | null = null;
  let maxStep = 0;
  let p = held.clone();
  for (let i = 0; i < 60; i++) {
    r = step(frame(0, { override: raised, hide: [13, 15], noise: 0 }));
    maxStep = Math.max(maxStep, r!.pose.joints.wristL.distanceTo(p));
    p = r!.pose.joints.wristL.clone();
  }
  const sh = r!.pose.joints.shoulderL;
  assert.ok(r!.pose.joints.wristL.y < sh.y, 'lengan tidak kembali turun');
  assert.ok(maxStep < 0.15 * T, `lengan meloncat ${maxStep.toFixed(1)}px/frame`);
});

ok('kaki di luar frame: diestimasi, tanpa NaN', () => {
  const step = tracker();
  for (let i = 0; i < 10; i++) {
    const r = step(frame(0.3, { hide: [25, 26, 27, 28] }))!;
    for (const v of Object.values(r.pose.joints)) assert.ok([v.x, v.y, v.z].every(Number.isFinite), 'NaN');
    assert.ok(r.pose.joints.ankleL.y < r.pose.joints.kneeL.y && r.pose.joints.kneeL.y < r.pose.joints.hipL.y, 'kaki tidak ke bawah');
  }
});

ok('tubuh hilang dari frame → null, lalu pulih', () => {
  const step = tracker();
  for (let i = 0; i < 10; i++) step(frame(0));
  assert.equal(step(frame(0, { hide: [11, 12, 23, 24] })), null);
  const empty = Array.from({ length: 10 }, () => ({ x: 0, y: 0, visibility: 0 }));
  assert.equal(new PoseSolver().solve(empty, W, H), null);
  assert.ok(step(frame(0)), 'tidak pulih');
});

console.log(process.exitCode ? '\nAda tes gagal' : '\nSemua tes lolos');
