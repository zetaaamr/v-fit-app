// Garment categories: mapping, per-kind shape, rigging, fitting.
// Run: node --import ./scripts/ts-resolve.mjs scripts/test-garments.ts
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GarmentRig, canonicalPose } from '../src/lib/tryon3d/garment-rig.ts';
import type { RigPose } from '../src/lib/tryon3d/garment-rig.ts';
import { GARMENT_GROUP, isTryOnGarment, kindFor, specFromProduct } from '../src/lib/tryon3d/garment-spec.ts';
import type { GarmentKind } from '../src/lib/tryon3d/garment-spec.ts';
import { products } from '../src/data/products.ts';
import type { ProductCategory } from '../src/types/index.ts';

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

const KINDS = Object.keys(GARMENT_GROUP) as GarmentKind[];
const rigOf = (kind: GarmentKind, name: string = kind) =>
  new GarmentRig(specFromProduct({ name, category: 'top', garmentType: kind }), '#7b6958');

interface RigInternals {
  limbs: { mesh: THREE.Mesh; chain: string[]; reach?: number }[];
  torsoRest: { geo: THREE.BufferGeometry }[];
  garmentStart: number;
}
const internals = (rig: GarmentRig) => rig as unknown as RigInternals;
// precise: vertices, not cached bounding boxes (geometry is deformed in place)
const box = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o, true);
const arms = (rig: GarmentRig) => internals(rig).limbs.filter((l) => l.chain[0].startsWith('shoulder'));
const legs = (rig: GarmentRig) => internals(rig).limbs.filter((l) => l.chain[0].startsWith('hip'));
const lowestY = (ls: { mesh: THREE.Mesh }[]) => Math.min(...ls.map((l) => box(l.mesh).min.y));
const shell = (rig: GarmentRig) => internals(rig).torsoRest[internals(rig).garmentStart].geo;
/** max |x| of the torso shell near height y */
const widthAt = (rig: GarmentRig, y: number) => {
  const a = shell(rig).getAttribute('position');
  let w = 0;
  for (let i = 0; i < a.count; i++) if (Math.abs(a.getY(i) - y) < 0.02) w = Math.max(w, Math.abs(a.getX(i)));
  return w;
};

// ── mapping ──────────────────────────────────────────────────────────────────
ok('produk lama tetap dipetakan ke jenis yang sama', () => {
  const expected: Record<string, GarmentKind> = {
    'dress-001': 'slipDress',
    'dragon-001': 'slipDress',
    'trouser-001': 'wideLeg',
    'jacket-001': 'jacket',
  };
  for (const p of products.filter(isTryOnGarment)) assert.equal(kindFor(p), expected[p.id], p.name);
});

ok('Retro Sunglasses = accessory, tidak diproses sebagai pakaian', () => {
  const glasses = products.find((p) => p.id === 'accessory-001')!;
  assert.equal(glasses.category, 'accessory');
  assert.equal(isTryOnGarment(glasses), false);
  assert.deepEqual(products.filter((p) => !isTryOnGarment(p)).map((p) => p.id), ['accessory-001']);
});

ok('nama produk (Indonesia + Inggris) → jenis pakaian', () => {
  const cases: [string, ProductCategory, GarmentKind][] = [
    ['Kaos Polos Oversize', 'top', 'tshirt'],
    ['Basic Tee', 'top', 'tshirt'],
    ['Polo Shirt', 'top', 'tshirt'],
    ['Kemeja Linen', 'top', 'shirt'],
    ['Short Sleeve Shirt', 'top', 'shirt'],
    ['Blouse Satin', 'top', 'shirt'],
    ['Jaket Bomber', 'outerwear', 'jacket'],
    ['Oversized Hoodie', 'outerwear', 'jacket'],
    ['Linen Blazer', 'outerwear', 'blazer'],
    ['Flannel Overshirt', 'top', 'overshirt'],
    ['Tank Top Rib', 'top', 'tank'],
    ['Celana Chino', 'bottom', 'trousers'],
    ['Slim Jeans', 'bottom', 'trousers'],
    ['Celana Kulot', 'bottom', 'wideLeg'],
    ['Wide Leg Trousers', 'bottom', 'wideLeg'],
    ['Celana Pendek Santai', 'bottom', 'shorts'],
    ['Denim Shorts', 'bottom', 'shorts'],
    ['Rok Midi Plisket', 'bottom', 'skirt'],
    ['Mini Skirt', 'bottom', 'skirt'],
    ['Wrap Dress', 'dress', 'wrapDress'],
    ['Shirt Dress', 'dress', 'slipDress'],
    ['Gaun Pesta', 'dress', 'slipDress'],
    ['Jumpsuit Linen', 'dress', 'jumpsuit'],
    ['Denim Overall', 'bottom', 'jumpsuit'],
    ['Summer Romper', 'dress', 'romper'],
    ['Produk Tanpa Kata Kunci', 'bottom', 'trousers'], // category fallback
  ];
  for (const [name, category, kind] of cases) assert.equal(kindFor({ name, category }), kind, name);
  assert.equal(kindFor({ name: 'Kaos', category: 'top', garmentType: 'jacket' }), 'jacket', 'override garmentType');
});

ok('panjang rok dari nama: mini / selutut / midi / maxi', () => {
  const len = (name: string) => specFromProduct({ name, category: 'bottom' }).length;
  assert.equal(len('Rok Mini'), 'mini');
  assert.equal(len('Rok Span'), 'knee');
  assert.equal(len('Rok Midi'), 'midi');
  assert.equal(len('Maxi Skirt'), 'maxi');
});

// ── per-kind shape ───────────────────────────────────────────────────────────
ok('setiap jenis punya mesh sendiri (tidak ada dua yang identik)', () => {
  const sig = new Map<string, GarmentKind>();
  for (const kind of KINDS) {
    const rig = rigOf(kind);
    let verts = 0;
    rig.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) verts += m.geometry.getAttribute('position').count;
    });
    const b = box(rig.root);
    const key = `${verts}|${b.min.toArray().map((v) => v.toFixed(2))}|${b.max.toArray().map((v) => v.toFixed(2))}`;
    assert.ok(!sig.has(key), `${kind} sama dengan ${sig.get(key)}`);
    sig.set(key, kind);
  }
});

const ELBOW_Y = 0.43;
const WRIST_Y = -0.05;
const KNEE_Y = -0.9;
const ANKLE_Y = -1.76;

ok('lengan: kaos/jumpsuit pendek, kemeja/jaket/blazer panjang, tank tanpa lengan', () => {
  for (const k of ['tshirt', 'jumpsuit', 'romper'] as const) {
    const a = arms(rigOf(k));
    assert.equal(a.length, 2, k);
    assert.ok(lowestY(a) > ELBOW_Y, `${k}: lengan sampai ${lowestY(a).toFixed(2)} (harus di atas siku)`);
  }
  for (const k of ['shirt', 'jacket', 'blazer', 'overshirt'] as const) {
    const a = arms(rigOf(k));
    assert.equal(a.length, 2, k);
    assert.ok(lowestY(a) < WRIST_Y + 0.35, `${k}: lengan hanya sampai ${lowestY(a).toFixed(2)}`);
  }
  for (const k of ['tank', 'skirt', 'trousers', 'shorts', 'slipDress', 'wrapDress'] as const) {
    assert.equal(arms(rigOf(k)).length, 0, k);
  }
});

ok('kaki: celana panjang sampai mata kaki, celana pendek/romper di atas lutut, rok/dress tanpa kaki', () => {
  for (const k of ['trousers', 'wideLeg', 'jumpsuit'] as const) {
    const l = legs(rigOf(k));
    assert.equal(l.length, 2, k);
    assert.ok(lowestY(l) < ANKLE_Y + 0.15, `${k}: kaki hanya sampai ${lowestY(l).toFixed(2)}`);
  }
  for (const k of ['shorts', 'romper'] as const) {
    const l = legs(rigOf(k));
    assert.equal(l.length, 2, k);
    const y = lowestY(l);
    assert.ok(y > KNEE_Y && y < -0.25, `${k}: kaki sampai ${y.toFixed(2)}`);
  }
  for (const k of ['skirt', 'slipDress', 'wrapDress', 'tshirt', 'tank'] as const) assert.equal(legs(rigOf(k)).length, 0, k);
});

ok('panjang rok mengikuti nama: mini < selutut < midi < maxi', () => {
  const hem = (name: string) => box(new GarmentRig(specFromProduct({ name, category: 'bottom' }), '#000').root).min.y;
  const ys = ['Rok Mini', 'Rok Span', 'Rok Midi', 'Rok Maxi'].map(hem);
  console.log(`    hem: ${ys.map((y) => y.toFixed(2)).join(' > ')}`);
  for (let i = 1; i < ys.length; i++) assert.ok(ys[i] < ys[i - 1], `${ys[i]} ≥ ${ys[i - 1]}`);
  assert.ok(ys[0] > KNEE_Y, 'mini harus di atas lutut');
});

ok('panjang atasan: jaket rib & kaos pendek, kemeja/overshirt menutup pinggul', () => {
  const bottom = (k: GarmentKind) => box(new THREE.Mesh(shell(rigOf(k)))).min.y;
  assert.ok(bottom('jacket') > bottom('tshirt'), 'jaket harus lebih pendek dari kaos');
  assert.ok(bottom('tshirt') > bottom('shirt'), 'kaos harus lebih pendek dari kemeja');
  assert.ok(bottom('shirt') < -0.25, 'shirttail kemeja menutup pinggul');
});

// ── rigging follows the skeleton ─────────────────────────────────────────────
function movedPose(): RigPose {
  const p = canonicalPose();
  p.joints.elbowL.set(0.95, 1.3, 0.1); // arm raised
  p.joints.wristL.set(1.2, 1.8, 0.2);
  p.joints.kneeL.set(0.35, -0.6, 0.5); // knee lifted
  p.joints.ankleL.set(0.3, -1.4, 0.3);
  return p;
}
const tubeEnd = (l: { mesh: THREE.Mesh }) => {
  // last ring centre of the FlexLimb tube
  const a = l.mesh.geometry.getAttribute('position');
  const radial = 24;
  const c = new THREE.Vector3();
  for (let j = 0; j < radial; j++) c.add(new THREE.Vector3().fromBufferAttribute(a, a.count - radial + j));
  return c.divideScalar(radial);
};

ok('lengan pendek & kaki pendek ikut tulang (ujung di titik yang benar saat bergerak)', () => {
  const p = movedPose();
  for (const [k, reach] of [['tshirt', 0.45], ['jumpsuit', 0.4]] as const) {
    const rig = rigOf(k);
    rig.setPose(p);
    const left = arms(rig).find((l) => l.chain[0] === 'shoulderL')!;
    const want = p.joints.shoulderL.clone().lerp(p.joints.elbowL, reach);
    assert.ok(tubeEnd(left).distanceTo(want) < 0.02, `${k}: ujung lengan ${tubeEnd(left).distanceTo(want).toFixed(3)} dari target`);
  }
  for (const [k, reach] of [['shorts', 0.55], ['romper', 0.4]] as const) {
    const rig = rigOf(k);
    rig.setPose(p);
    const left = legs(rig).find((l) => l.chain[0] === 'hipL')!;
    const want = p.joints.hipL.clone().lerp(p.joints.kneeL, reach);
    assert.ok(tubeEnd(left).distanceTo(want) < 0.02, `${k}: ujung kaki ${tubeEnd(left).distanceTo(want).toFixed(3)} dari target`);
  }
  // long sleeve / long leg still bend at elbow / knee (FlexLimb)
  const shirt = rigOf('shirt');
  shirt.setPose(p);
  const sl = arms(shirt).find((l) => l.chain[0] === 'shoulderL')!;
  assert.ok(box(sl.mesh).max.y > p.joints.elbowL.y, 'lengan kemeja tidak ikut terangkat');
});

ok('tanpa NaN untuk semua jenis di pose bergerak', () => {
  for (const kind of KINDS) {
    const rig = rigOf(kind);
    rig.setPose(movedPose());
    rig.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) assert.ok(Array.from(m.geometry.getAttribute('position').array).every(Number.isFinite), kind);
    });
  }
});

// ── BodyFit per category ─────────────────────────────────────────────────────
ok('BodyFit: atasan ikut bahu, bawahan/rok ikut pinggul', () => {
  const fitted = (k: GarmentKind, fit: RigPose['fit']) => {
    const rig = rigOf(k);
    rig.setPose({ ...canonicalPose(), fit });
    return rig;
  };
  for (const k of ['tshirt', 'shirt', 'jacket', 'jumpsuit'] as const) {
    const base = widthAt(fitted(k, { shoulder: 1, hip: 1, leg: 1 }), 1.0);
    const wide = widthAt(fitted(k, { shoulder: 1.2, hip: 1, leg: 1 }), 1.0);
    assert.ok(Math.abs(wide / base - 1.2) < 0.01, `${k}: bahu ×${(wide / base).toFixed(3)}`);
  }
  for (const k of ['skirt', 'shorts', 'trousers', 'jumpsuit'] as const) {
    const base = widthAt(fitted(k, { shoulder: 1, hip: 1, leg: 1 }), 0);
    const wide = widthAt(fitted(k, { shoulder: 1, hip: 1.2, leg: 1 }), 0);
    assert.ok(Math.abs(wide / base - 1.2) < 0.01, `${k}: pinggul ×${(wide / base).toFixed(3)}`);
  }
  // long legs → longer skirt hem
  const hem = (leg: number) => box(fitted('skirt', { shoulder: 1, hip: 1, leg }).root).min.y;
  assert.ok(hem(1.15) < hem(1), 'rok tidak memanjang dengan kaki');
});

console.log(failed ? `\n${failed} tes gagal` : '\nSemua tes lolos');
if (failed) process.exit(1);
