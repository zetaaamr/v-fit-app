// Per-product visual identity in the live try-on.
// Run: node --import ./scripts/ts-resolve.mjs scripts/test-looks.ts
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { GarmentRig, canonicalPose } from '../src/lib/tryon3d/garment-rig.ts';
import type { RigPose } from '../src/lib/tryon3d/garment-rig.ts';
import { DEFAULT_FABRIC, FABRICS } from '../src/lib/tryon3d/garment-look.ts';
import { GARMENT_GROUP, isTryOnGarment, specFromProduct } from '../src/lib/tryon3d/garment-spec.ts';
import type { GarmentKind } from '../src/lib/tryon3d/garment-spec.ts';
import { products } from '../src/data/products.ts';
import type { Product } from '../src/types/index.ts';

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

interface Mats {
  fabric: THREE.MeshPhysicalMaterial;
  limbFabric: THREE.MeshPhysicalMaterial;
  trim: THREE.MeshStandardMaterial;
  hardware: THREE.MeshStandardMaterial;
  panelMat: THREE.MeshStandardMaterial;
  torsoRest: { geo: THREE.BufferGeometry; rest: Float32Array }[];
  garmentStart: number;
}
const mats = (rig: GarmentRig) => rig as unknown as Mats;
const hex = (c: THREE.Color) => `#${c.getHexString()}`;
const garments = products.filter(isTryOnGarment);
const rigFor = (p: Product, swatch = 0, quality?: 'low' | 'medium' | 'high') =>
  new GarmentRig(specFromProduct(p, 'M'), p.colors[swatch].hex, {
    look: p.look,
    original: swatch === 0,
    quality,
  });
const byId = (id: string) => products.find((p) => p.id === id)!;

/** colour of the shell vertex nearest to height y on the front centre-line */
function shellColorAt(rig: GarmentRig, y: number) {
  const m = mats(rig);
  const { geo, rest } = m.torsoRest[m.garmentStart];
  const col = geo.getAttribute('color');
  assert.ok(col, 'shell has no vertex colours');
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < rest.length / 3; i++) {
    const d = Math.abs(rest[i * 3 + 1] - y) + Math.abs(rest[i * 3]) * 0.5 + (rest[i * 3 + 2] < 0 ? 1 : 0);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return `#${new THREE.Color(col.getX(best), col.getY(best), col.getZ(best)).getHexString()}`;
}

// ── every product looks different ────────────────────────────────────────────
ok('setiap produk punya identitas visual berbeda (kain, warna, trim, tekstur)', () => {
  const seen = new Map<string, string>();
  for (const p of garments) {
    assert.ok(p.look, `${p.name} belum punya look dari dataset`);
    const rig = rigFor(p);
    const m = mats(rig);
    const sig = [
      rig.fabricKind,
      m.fabric.vertexColors ? 'zones' : hex(m.fabric.color),
      hex(m.trim.color),
      hex(m.hardware.color),
      p.look.texture?.map ?? '-',
      p.look.panel ? 'panel' : '-',
    ].join('|');
    assert.ok(!seen.has(sig), `${p.name} sama dengan ${seen.get(sig)}: ${sig}`);
    seen.set(sig, p.name);
    console.log(`    ${p.name.padEnd(24)} ${sig}`);
  }
});

ok('Suit with Corset: zona warna dataset (bra hijau, bodice magenta, korset koral, rok magenta) + panel mint + tali bolero', () => {
  const rig = rigFor(byId('dress-001'));
  const m = mats(rig);
  assert.equal(m.fabric.vertexColors, true);
  const expect: [number, string][] = [
    [0.7, '#8fe057'],
    [0.45, '#b11c95'],
    [0.1, '#e05555'],
    [-1.0, '#b11c95'],
  ];
  for (const [y, c] of expect) {
    const got = shellColorAt(rig, y);
    // vertex colours are stored linear; compare after the same round trip
    assert.equal(got, `#${new THREE.Color(c).getHexString()}`, `y=${y}`);
  }
  assert.equal(hex(m.panelMat.color), `#${new THREE.Color('#56e0c5').getHexString()}`);
  let panel = false;
  rig.root.traverse((o) => {
    if ((o as THREE.Mesh).material === m.panelMat) panel = true;
  });
  assert.ok(panel, 'panel mint tidak dibuat');
  assert.equal(hex(m.trim.color), `#${new THREE.Color('#860606').getHexString()}`);
});

ok('swatch lain: kain utama ikut swatch, aksen produk (trim/hardware) tetap', () => {
  const dress = rigFor(byId('dress-001'), 1); // Onyx
  const d = mats(dress);
  assert.equal(d.fabric.vertexColors, false);
  assert.equal(hex(d.fabric.color), `#${new THREE.Color('#2C2C2C').getHexString()}`);
  assert.equal(hex(d.trim.color), `#${new THREE.Color('#860606').getHexString()}`);
  // switching back at runtime restores the zones
  dress.setColor(byId('dress-001').colors[0].hex, true);
  assert.equal(d.fabric.vertexColors, true);

  const jacket = byId('jacket-001');
  const b = mats(rigFor({ ...jacket, colors: [...jacket.colors, { name: 'Warm Gray', hex: '#B0A898' }] }, 1));
  assert.equal(hex(b.fabric.color), `#${new THREE.Color('#B0A898').getHexString()}`);
  assert.equal(hex(b.trim.color), `#${new THREE.Color(jacket.look!.trim!).getHexString()}`);
});

ok('Dragon: tekstur bouclé asli dari dataset (file ada) + roughness MTL', () => {
  const p = byId('dragon-001');
  const rig = rigFor(p);
  assert.equal(rig.fabricKind, 'boucle');
  assert.equal(mats(rig).fabric.roughness, 0.51);
  for (const url of [p.look!.texture!.map!, p.look!.texture!.normal!]) {
    assert.ok(existsSync(join('public', url)), `tidak ada: ${url}`);
  }
  assert.equal(hex(mats(rig).fabric.color), `#${new THREE.Color('#C41E3A').getHexString()}`);
});

ok('kain sherpa ber-sheen; Trouser & Jacket: kain, roughness & trim sesuai produk masing-masing', () => {
  const sherpa = rigFor({ ...byId('jacket-001'), look: { fabric: 'sherpa' } });
  assert.ok(mats(sherpa).fabric.sheen >= 0.9, 'fleece tanpa sheen');
  const t = rigFor(byId('trouser-001'));
  const j = rigFor(byId('jacket-001'));
  assert.equal(t.fabricKind, 'rib');
  assert.equal(mats(t).fabric.roughness, 0.85);
  assert.equal(mats(j).fabric.roughness, 0.55);
  assert.equal(hex(mats(t).trim.color), `#${new THREE.Color('#d4c1c4').getHexString()}`);
  assert.equal(hex(mats(j).trim.color), `#${new THREE.Color('#d8d6d2').getHexString()}`);
  assert.equal(hex(mats(j).hardware.color), `#${new THREE.Color('#b8b8b8').getHexString()}`);
  assert.ok(mats(j).hardware.metalness > 0, 'hardware harus beda dari kain');
});

ok('tanpa data dataset pun tiap jenis pakaian punya kain sendiri (bukan satu material generik)', () => {
  const kinds = Object.keys(GARMENT_GROUP) as GarmentKind[];
  const fabrics = new Set(kinds.map((k) => DEFAULT_FABRIC[k]));
  assert.ok(fabrics.size >= 7, `hanya ${fabrics.size} kain`);
  const r = (k: GarmentKind) =>
    mats(new GarmentRig(specFromProduct({ name: k, category: 'top', garmentType: k }), '#777777')).fabric;
  assert.ok(r('slipDress').roughness < r('tshirt').roughness, 'satin harus lebih mengilap dari jersey');
  assert.ok(FABRICS.sherpa.sheen > FABRICS.denim.sheen);
});

ok('lengan/kaki FlexLimb punya UV (tekstur kain ikut tampil di lengan)', () => {
  const rig = rigFor(byId('jacket-001'));
  let limbs = 0;
  rig.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.material === mats(rig).limbFabric && m.geometry.index && m.geometry.getAttribute('position').count === 25 * 24) {
      limbs++;
      assert.ok(m.geometry.getAttribute('uv'), 'FlexLimb tanpa UV');
    }
  });
  assert.ok(limbs >= 2, `lengan tidak ditemukan (${limbs})`);
});

// ── old features still work with a look ──────────────────────────────────────
ok('look + FlexLimb + BodyFit + kain: tetap bergerak, tanpa NaN, warna zona tidak bergeser', () => {
  const rig = rigFor(byId('dress-001'), 0, 'high');
  assert.ok(rig.clothParticles > 0, 'kain hybrid hilang');
  const before = shellColorAt(rig, 0.1);
  for (let f = 0; f < 60; f++) {
    const p: RigPose = canonicalPose();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(f / 10));
    for (const j of Object.values(p.joints)) j.multiplyScalar(200).applyQuaternion(q).add(new THREE.Vector3(480, 360, 0));
    rig.setPose({ ...p, scale: 200, torsoPos: new THREE.Vector3(480, 360, 0), torsoQuat: q, fit: { shoulder: 1.1, hip: 1.15, leg: 1.05 } }, 1 / 30);
  }
  rig.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) assert.ok(Array.from(m.geometry.getAttribute('position').array).every(Number.isFinite), 'NaN');
  });
  assert.equal(shellColorAt(rig, 0.1), before, 'zona warna ikut bergeser saat kain bergerak');
});

console.log(failed ? `\n${failed} tes gagal` : '\nSemua tes lolos');
if (failed) process.exit(1);
