// Product-viewer models: framing fix + optimised dataset assets.
// Run: node --no-warnings --import ./scripts/ts-resolve.mjs scripts/test-viewer-models.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { autofitObject } from '../src/lib/tryon3d/autofit.ts';
import { datasetModels } from '../src/data/dataset.ts';
import { products } from '../src/data/products.ts';

let failed = 0;
let skipped = 0;
/** source-only comparison (assets kept outside Git, see .gitignore): run it, or report it as skipped */
const withSources = (what: string, files: string[], fn: () => void) => {
  const missing = files.filter((f) => !existsSync(f));
  if (!missing.length) return fn();
  assert.equal(missing.length, files.length, `aset sumber tidak lengkap: ${missing.join(', ')}`);
  skipped++;
  console.log(`- DILEWATI (aset sumber tidak ada): ${what}`);
};
const ok = async (name: string, fn: () => void | Promise<void>) => {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`✗ ${name}: ${(e as Error).message}`);
  }
};
const near = (a: number, b: number, tol: number, what: string) =>
  assert.ok(Math.abs(a - b) <= tol, `${what}: ${a.toFixed(4)} ≠ ${b.toFixed(4)}`);

/** what the viewer camera frames: feet on y=0, centred, height 2 */
function assertFramed(obj: THREE.Object3D, label: string) {
  const { height, centerY } = autofitObject(obj, 2);
  const box = new THREE.Box3().setFromObject(obj);
  near(box.min.y, 0, 1e-3, `${label} kaki`);
  near(box.max.y, 2, 1e-3, `${label} tinggi`);
  near((box.min.x + box.max.x) / 2, 0, 1e-3, `${label} tengah X`);
  near((box.min.z + box.max.z) / 2, 0, 1e-3, `${label} tengah Z`);
  near(height, 2, 1e-3, `${label} height`);
  near(centerY, 1, 1e-3, `${label} centerY`);
}

await ok('autofit: model yang jauh dari origin (seperti ekspor CLO) masuk ke frame kamera', () => {
  // feet at y=952, centred at x=300 — the case that used to end up ~950 units below the camera
  const geo = new THREE.BoxGeometry(840, 717, 340).translate(300, 952 + 358.5, -50);
  assertFramed(new THREE.Mesh(geo), 'kotak offset');
  // calling it twice (remount) gives the same result
  const m = new THREE.Mesh(geo);
  autofitObject(m, 2);
  assertFramed(m, 'kotak offset (2x)');
});

const dragon = datasetModels.find((m) => m.id === 'dragon-001')!;
await ok('Dragon: OBJ asli + tile kain ringan, tanpa PNG 4096² di loading', async () => {
  assert.ok(dragon.fabricTile, 'fabricTile tidak diset');
  assert.equal(dragon.mtlPath, undefined, 'MTL (dengan 5 PNG 4096²) masih dimuat');
  let tileBytes = 0;
  for (const url of [dragon.fabricTile.map, dragon.fabricTile.normal!]) {
    const f = join('public', url);
    assert.ok(existsSync(f), `tidak ada: ${url}`);
    tileBytes += statSync(f).size;
  }
  assert.ok(tileBytes < 1048576, `tile ${tileBytes} byte`);
  const atlas = ['uniformDiffuse', 'uniformNormal', 'uniformRoughness', 'uniformMetal', 'uniformTransparent'].map((n) =>
    join('public/dataset/dragon-001', `${n}.png`)
  );
  withSources('Dragon: ukuran tile vs atlas PNG', atlas, () => {
    const atlasBytes = atlas.map((f) => statSync(f).size).reduce((a, b) => a + b, 0);
    console.log(`    tekstur: ${(atlasBytes / 1048576).toFixed(1)} MB → ${(tileBytes / 1048576).toFixed(2)} MB`);
    assert.ok(tileBytes < atlasBytes / 10);
  });
  // 512 px tile from a 4096 px atlas, repeated 8× → same texel density
  assert.equal(dragon.fabricTile.repeat, 4096 / 512);
  const obj = new OBJLoader().parse(readFileSync(join('public', dragon.path), 'utf8'));
  let uv = false;
  obj.traverse((c) => {
    if ((c as THREE.Mesh).isMesh && (c as THREE.Mesh).geometry.getAttribute('uv')) uv = true;
  });
  assert.ok(uv, 'OBJ tanpa UV — tile tidak bisa dipetakan');
  assertFramed(obj, 'Dragon');
});

await ok('Dragon: warna Original tetap #C41E3A', () => {
  const p = products.find((x) => x.id === 'dragon-001')!;
  assert.equal(p.colors[0].name, 'Original');
  assert.equal(p.colors[0].hex, '#C41E3A');
});

// Node cannot decode images; geometry and materials are what is checked here
const gltfLoader = new GLTFLoader().register(() => ({ name: 'no-images', loadTexture: async () => new THREE.Texture() }));
for (const { id, triangles, height, src, skip } of [
  { id: 'trouser-001', triangles: 497_379, height: 1088.003, src: 'DATASET/trouser-001/Womens wide leg trouser.obj', skip: /^Mara:/ },
  { id: 'jacket-001', triangles: 60_454, height: 0.736, src: 'DATASET/jacket-001/BIKE JACKET.obj', skip: /^$/ },
]) {
  await ok(`${id}: GLB hasil konversi = bentuk OBJ asli (tanpa avatar), lebih kecil, tekstur lengkap`, async () => {
    const m = datasetModels.find((x) => x.id === id)!;
    assert.equal(m.format, 'glb');
    const glbFile = join('public', m.path);
    assert.equal(statSync(glbFile).size, m.fileSize, 'fileSize di manifest tidak cocok');

    const buf = readFileSync(glbFile);
    const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
    assert.ok(json.images.length >= 3, 'tekstur hilang');
    const files = json.images.map((i: { uri: string }) => join('public/dataset', id, i.uri));
    for (const url of [m.fabricTile!.map, m.fabricTile!.normal!]) files.push(join('public', url));
    for (const f of files) assert.ok(existsSync(f), `tidak ada: ${f}`);
    const gltf = await gltfLoader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
    let tris = 0;
    let mats = 0;
    gltf.scene.traverse((c) => {
      const mesh = c as THREE.Mesh;
      if (!mesh.isMesh) return;
      mats++;
      tris += mesh.geometry.index!.count / 3;
      assert.ok(mesh.geometry.getAttribute('normal') && mesh.geometry.getAttribute('uv'), 'normal/uv hilang');
    });
    // triangle count of the source OBJ, so a damaged GLB fails without the OBJ too
    assert.equal(tris, triangles, 'jumlah segitiga berubah');
    const objFile = src;
    withSources(`${id}: GLB vs OBJ sumber`, [objFile], () => {
      const objBytes = statSync(objFile).size;
      console.log(`    ${(objBytes / 1048576).toFixed(1)} MB OBJ → ${(statSync(glbFile).size / 1048576).toFixed(1)} MB GLB`);
      assert.ok(statSync(glbFile).size < objBytes / 3);
      // quads count as 2 triangles; avatar materials are not part of the garment
      let objTris = 0;
      let mat = '';
      for (const l of readFileSync(objFile, 'utf8').split('\n')) {
        if (l.startsWith('usemtl ')) mat = l.slice(7).trim();
        else if (l.startsWith('f ') && !skip.test(mat)) objTris += l.trim().split(/\s+/).length - 3;
      }
      assert.equal(tris, objTris, 'jumlah segitiga beda dari OBJ');
    });
    assert.ok(mats <= 8, `${mats} material (draw call)`);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const size = box.getSize(new THREE.Vector3());
    near(size.y, height, height * 1e-3, 'tinggi asli');
    assertFramed(gltf.scene, id);
    console.log(`    ${tris} segitiga, ${mats} material`);
  });
}

if (skipped) console.log(`\n${skipped} perbandingan dengan aset sumber dilewati`);
console.log(failed ?`\n${failed} tes gagal` : '\nSemua tes lolos');
if (failed) process.exit(1);
