// One-time conversion of a large dataset OBJ+MTL into a compact binary GLB for
// the product viewer. Lossless for the shape (float32 positions / normals /
// UVs); what shrinks is the text format and the duplication:
//   • OBJLoader emits one vertex per face corner → vertices are de-duplicated
//     and indexed (mergeVertices)
//   • CLO exports one material per piece (255 for Sherpa, most identical) →
//     merged by colour + role, so the viewer issues a handful of draw calls
//   • MTL Phong values (CLO defaults like Ns 128 on fleece) → PBR materials
//     per role: fleece/fabric matte with sheen, hardware slightly metallic
//
//   node --max-old-space-size=12000 scripts/convert-obj-to-glb.mjs public/dataset/outfit-001
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGroups, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// GLTFExporter reads its Blob through FileReader (browser API) → minimal shim
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((buf) => {
      this.result = buf;
      this.onloadend?.();
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((buf) => {
      this.result = `data:${blob.type};base64,${Buffer.from(buf).toString('base64')}`;
      this.onloadend?.();
    });
  }
};

const dir = process.argv[2];
if (!dir) throw new Error('usage: convert-obj-to-glb.mjs <dataset dir>');
const objFile = join(dir, 'model.obj');
const t0 = Date.now();

const mtl = new MTLLoader().parse(readFileSync(join(dir, 'model.mtl'), 'utf8'), '');
const info = mtl.materialsInfo;
const obj = new OBJLoader().parse(readFileSync(objFile, 'utf8'));
console.log(`parsed OBJ in ${((Date.now() - t0) / 1000).toFixed(1)} s`);

/** role from the CLO material name */
const role = (name) =>
  /sherpa|fleece/i.test(name)
    ? 'fleece'
    : /fabric/i.test(name)
      ? 'fabric'
      : /hardware|^Material1[0-9]{6}/i.test(name)
        ? 'hardware'
        : 'trim';
const ROLE_PBR = {
  fleece: { roughness: 0.95, metalness: 0, sheen: 1, sheenRoughness: 0.6 },
  fabric: { roughness: 0.85, metalness: 0, sheen: 0.3, sheenRoughness: 0.8 },
  trim: { roughness: 0.7, metalness: 0, sheen: 0, sheenRoughness: 1 },
  hardware: { roughness: 0.4, metalness: 0.3, sheen: 0, sheenRoughness: 1 },
};

const meshes = [];
obj.traverse((c) => c.isMesh && meshes.push(c));
const out = new THREE.Scene();
for (const mesh of meshes) {
  const srcMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const unique = new Map(); // key → index
  const mats = [];
  const remap = srcMats.map((m) => {
    const kd = info[m.name]?.kd ?? [1, 1, 1];
    const r = role(m.name);
    const color = new THREE.Color().setRGB(kd[0], kd[1], kd[2], THREE.SRGBColorSpace);
    const key = `${r}|${color.getHexString()}`;
    if (!unique.has(key)) {
      unique.set(key, mats.length);
      mats.push(
        new THREE.MeshPhysicalMaterial({
          name: `${r}_${color.getHexString()}`,
          color,
          side: THREE.DoubleSide,
          ...ROLE_PBR[r],
        })
      );
    }
    return unique.get(key);
  });
  let geo = mesh.geometry;
  if (!geo.groups.length) geo.addGroup(0, geo.getAttribute('position').count, 0);
  for (const g of geo.groups) g.materialIndex = remap[g.materialIndex ?? 0];
  const before = geo.getAttribute('position').count;
  geo = mergeGroups(geo); // contiguous triangles per merged material
  geo = mergeVertices(geo, 1e-4);
  geo.computeBoundingBox();
  console.log(
    `mesh: ${srcMats.length} materials → ${mats.length} (${mats.map((m) => m.name).join(', ')}); vertices ${before} → ${geo.getAttribute('position').count}`
  );
  out.add(new THREE.Mesh(geo, mats));
}

const glb = await new GLTFExporter().parseAsync(out, { binary: true });
const outFile = join(dir, 'model.glb');
writeFileSync(outFile, Buffer.from(glb));
const mb = (f) => (statSync(f).size / 1048576).toFixed(1);
console.log(`${objFile} ${mb(objFile)} MB → ${outFile} ${mb(outFile)} MB in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
