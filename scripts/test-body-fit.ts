// Self-check for body fitting. Run: node scripts/test-body-fit.ts
import assert from 'node:assert/strict';
import { applyFit, girthAt, NEUTRAL_FIT } from '../src/lib/tryon3d/body-fit.ts';
import type { BodyFit } from '../src/lib/tryon3d/body-fit.ts';
import { PoseSolver } from '../src/lib/tryon3d/pose-solver.ts';

const ok = (name: string, fn: () => void) => {
  try {
    fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    console.log(`✗ ${name}: ${(e as Error).message}`);
    process.exitCode = 1;
  }
};
const near = (a: number, b: number, tol: number, what: string) =>
  assert.ok(Math.abs(a - b) <= tol, `${what}: ${a.toFixed(3)} ≠ ${b.toFixed(3)}`);

// ── mesh fitting ─────────────────────────────────────────────────────────────
// [y, half-width] of the mannequin body and of the blazer at the same heights
const body = [[1.0, 0.43], [0.84, 0.4], [0.6, 0.37], [0.38, 0.31], [0, 0.36]];
const blazer = [[1.0, 0.5], [0.84, 0.47], [0.6, 0.45], [0.38, 0.4], [0, 0.43]];
const fitted = (rings: number[][], fit: BodyFit) =>
  rings.map(([y, a]) => {
    const out = [0, 0, 0];
    applyFit([a, y, 0], out, fit);
    return out[0];
  });

ok('fit netral = mesh asli (fitur lama tidak berubah)', () => {
  const rest = [0.3, 0.5, 0.2, -0.4, -1.2, 0.1];
  const out = [...rest];
  applyFit(rest, out, NEUTRAL_FIT);
  assert.deepEqual(out, rest);
});

const fits: Record<string, BodyFit> = {
  'bahu lebar': { shoulder: 1.3, hip: 0.9, leg: 1 },
  'pinggul lebar': { shoulder: 0.9, hip: 1.3, leg: 1 },
  'badan kecil': { shoulder: 0.85, hip: 0.85, leg: 0.9 },
  'badan besar': { shoulder: 1.3, hip: 1.3, leg: 1.2 },
};
for (const [name, fit] of Object.entries(fits)) {
  ok(`${name}: pakaian tidak menembus & tidak menjauh dari tubuh`, () => {
    const b = fitted(body, fit);
    const g = fitted(blazer, fit);
    b.forEach((bw, i) => {
      assert.ok(g[i] > bw, `ring ${i} menembus: pakaian ${g[i].toFixed(3)} ≤ tubuh ${bw.toFixed(3)}`);
      // gap scales with the body, never more than the original ease ratio
      near(g[i] / bw, blazer[i][1] / body[i][1], 1e-9, `ring ${i} ease`);
    });
  });
}

ok('dada/pinggang di antara bahu & pinggul (tanpa lonjakan)', () => {
  const fit = { shoulder: 1.3, hip: 0.9, leg: 1 };
  let prev = girthAt(fit, -0.5);
  for (let y = -0.5; y <= 1.5; y += 0.05) {
    const g = girthAt(fit, y);
    assert.ok(g >= 0.9 - 1e-9 && g <= 1.3 + 1e-9, `girth ${g} di y=${y}`);
    assert.ok(g >= prev - 1e-9, 'girth tidak monoton');
    prev = g;
  }
});

ok('panjang kaki memanjangkan rok di bawah pinggul saja', () => {
  const out = [0, 0, 0, 0, 0, 0];
  applyFit([0, 0.6, 0, 0, -1.0, 0], out, { shoulder: 1, hip: 1, leg: 1.2 });
  assert.equal(out[1], 0.6);
  near(out[4], -1.2, 1e-9, 'hem');
});

// ── measurement from landmarks ───────────────────────────────────────────────
const W = 1000;
const H = 1000;
const T = 200; // px shoulder-mid → hip-mid

/** front-facing synthetic body; ratios are relative to the mannequin */
function landmarks(o: { shoulder: number; hip: number; leg: number; kneeBend?: number }) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.2, z: 0, visibility: 1 }));
  const put = (i: number, xPx: number, yPx: number) => (lm[i] = { x: xPx / W, y: yPx / H, z: 0, visibility: 1 });
  const cx = 500;
  const shY = 300;
  const hipY = shY + T;
  for (const side of [1, -1]) {
    const L = side === 1;
    const sx = cx + side * (0.88 * o.shoulder * T) / 2;
    const hx = cx + side * (0.4 * o.hip * T) / 2;
    put(L ? 11 : 12, sx, shY);
    put(L ? 13 : 14, sx + side * 20, shY + 0.6 * T);
    put(L ? 15 : 16, sx + side * 25, shY + 1.1 * T);
    put(L ? 23 : 24, hx, hipY);
    const kneeY = hipY + 0.9 * o.leg * T;
    put(L ? 25 : 26, hx, kneeY);
    const bend = o.kneeBend ?? 0;
    put(L ? 27 : 28, hx + Math.sin(bend) * 0.86 * o.leg * T, kneeY + Math.cos(bend) * 0.86 * o.leg * T);
  }
  return lm;
}
const solveMany = (lm: ReturnType<typeof landmarks>, frames = 80) => {
  const s = new PoseSolver();
  let fit = NEUTRAL_FIT;
  for (let i = 0; i < frames; i++) fit = s.solve(lm, W, H)!.pose.fit!;
  return fit;
};

ok('ukur tubuh mannequin → fit ≈ 1', () => {
  const f = solveMany(landmarks({ shoulder: 1, hip: 1, leg: 1 }));
  near(f.shoulder, 1, 0.01, 'bahu');
  near(f.hip, 1, 0.01, 'pinggul');
  near(f.leg, 1, 0.01, 'kaki');
});

ok('ukur bahu lebar, pinggul lebar, kaki panjang', () => {
  const f = solveMany(landmarks({ shoulder: 1.15, hip: 1.2, leg: 1.1 }));
  near(f.shoulder, 1.15, 0.01, 'bahu');
  near(f.hip, 1.2, 0.01, 'pinggul');
  near(f.leg, 1.1, 0.01, 'kaki');
});

ok('landmark ekstrem dibatasi (tidak menggelembung / menyusut)', () => {
  const big = solveMany(landmarks({ shoulder: 2, hip: 3, leg: 2 }));
  near(big.shoulder, 1.3, 0.01, 'bahu max');
  near(big.hip, 1.3, 0.01, 'pinggul max');
  assert.ok(big.leg <= 1.2 + 1e-9, `kaki ${big.leg}`);
  const small = solveMany(landmarks({ shoulder: 0.5, hip: 0.3, leg: 0.5 }));
  near(small.shoulder, 0.85, 0.01, 'bahu min');
  near(small.hip, 0.85, 0.01, 'pinggul min');
  assert.ok(small.leg >= 0.85 - 1e-9, `kaki ${small.leg}`);
});

ok('rasio mentah bahu/pinggul ikut terukur (tidak dibatasi rentang manekin)', () => {
  // very slim: BodyFit clamps to 0.85, the raw ratio keeps the real width
  const f = solveMany(landmarks({ shoulder: 0.6, hip: 0.6, leg: 1 }));
  near(f.shoulder, 0.85, 0.01, 'bahu (clamp)');
  near(f.shoulderRatio!, 0.88 * 0.6, 0.01, 'bahu mentah');
  near(f.hipRatio!, 0.4 * 0.6, 0.01, 'pinggul mentah');
});

ok('lutut ditekuk tidak mengubah ukuran panjang kaki', () => {
  const f = solveMany(landmarks({ shoulder: 1, hip: 1, leg: 0.9, kneeBend: 1.2 }));
  assert.equal(f.leg, 1);
});

console.log(process.exitCode ? '\nAda tes gagal' : '\nSemua tes lolos');
