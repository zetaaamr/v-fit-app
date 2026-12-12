// Self-check for the skinned limb tube. Run: node scripts/test-flex-limb.ts
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlexLimb } from '../src/lib/tryon3d/flex-limb.ts';

const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const S = 200; // px per torso unit, like the webcam overlay
const RADII: [number, number, number] = [0.165, 0.125, 0.105];

// joint positions in torso units, then scaled to px
const poses: Record<string, [THREE.Vector3, THREE.Vector3, THREE.Vector3]> = {
  'lengan turun': [v(0.44, 1), v(0.65, 0.43), v(0.77, -0.05)],
  'lengan T-pose': [v(0.44, 1), v(1.04, 1), v(1.54, 1)],
  'lengan ke atas': [v(0.44, 1), v(0.5, 1.6), v(0.55, 2.1)],
  'siku 90°': [v(0.44, 1), v(0.5, 0.4), v(0.0, 0.4)],
  'siku terlipat': [v(0.44, 1), v(0.5, 0.4), v(0.45, 0.95)],
  'tangan ke kamera': [v(0.44, 1), v(0.46, 0.95, 0.55), v(0.47, 0.9, 1.0)],
  'pinggul bungkuk / lutut 120°': [v(0.2, 0), v(0.3, -0.85), v(0.1, -1.55, -0.6)],
  'kaki menendang': [v(0.2, 0), v(0.8, -0.6), v(1.4, -1.0)],
  'tulang nol (landmark tumpuk)': [v(0.44, 1), v(0.44, 1), v(0.77, -0.05)],
};

const center = (f: FlexLimb, i: number) => {
  const c = new THREE.Vector3();
  for (let j = 0; j < f.radial; j++) c.add(f.vertex(i, j));
  return c.divideScalar(f.radial);
};

let failed = 0;
for (const [name, js] of Object.entries(poses)) {
  const [a, b, c] = js.map((p) => p.clone().multiplyScalar(S));
  const f = new FlexLimb(RADII, 1, 0.06);
  try {
    assert.ok(f.update(a, b, c, S), 'update returned false');
    const pos = f.geometry.getAttribute('position').array;
    assert.ok(Array.from(pos).every(Number.isFinite), 'NaN / Infinity in vertices');

    const mid = (f.ringCount - 1) / 2;
    let maxGap = 0;
    for (let i = 0; i < f.ringCount; i++) {
      const ci = center(f, i);
      // shape kept: every vertex sits at the intended radius (no squash/stretch)
      const fr = i <= mid ? i / mid : (i - mid) / mid;
      const r = (i <= mid ? RADII[0] + (RADII[1] - RADII[0]) * fr : RADII[1] + (RADII[2] - RADII[1]) * fr) * S;
      for (let j = 0; j < f.radial; j++) {
        const d = f.vertex(i, j).distanceTo(ci);
        assert.ok(Math.abs(d - r) < r * 0.01, `ring ${i} radius ${d.toFixed(2)} ≠ ${r.toFixed(2)}`);
      }
      if (i > 0) maxGap = Math.max(maxGap, ci.distanceTo(center(f, i - 1)));
    }
    // continuity: no ring jumps more than a bone-length / rings-per-bone (+ overlap)
    const bone = Math.max(a.distanceTo(b) + 0.06 * S, b.distanceTo(c));
    assert.ok(maxGap <= (bone / 12) * 1.001, `gap between rings ${maxGap.toFixed(1)}px (max ${(bone / 12).toFixed(1)})`);
    // skeleton binding: tube ends on the wrist and bends close to the elbow
    assert.ok(center(f, f.ringCount - 1).distanceTo(c) < 1e-3, 'tube end not on end joint');
    assert.ok(center(f, mid).distanceTo(b) < 0.35 * S, 'tube does not pass the middle joint');
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`✗ ${name}: ${(e as Error).message}`);
  }
}

// fully degenerate chain must hide, not crash
const z = v(0, 0);
assert.equal(new FlexLimb(RADII).update(z, z, z, S), false);
console.log('✓ rantai degenerate disembunyikan');

if (failed) {
  console.log(`\n${failed} pose gagal`);
  process.exit(1);
}
console.log('\nSemua pose lolos');
