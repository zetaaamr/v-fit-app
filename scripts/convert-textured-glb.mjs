// Source OBJ (DATASET/<id>/, kept outside Git) → public/dataset/<id>/model.glb
// for garments with their own textures. Shape is lossless (float32, indexed).
// Textures stay separate files next to the GLB: the live try-on loads the same
// ones, so the browser downloads them once.
//
//   node --max-old-space-size=8000 scripts/convert-textured-glb.mjs trouser-001 jacket-001
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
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
};

// source material → GLB material; materials not listed (the avatar) are dropped
// and reported. Colours are the MTL's Kd (sRGB).
const JOBS = {
  'trouser-001': {
    obj: 'Womens wide leg trouser.obj',
    copy: { 'stripes027.jpg': 'stripes.jpg', 'knit bg normal.jpg': 'knit-normal.jpg', 'motif1.png': 'motif.png' },
    materials: {
      stylized_rib_knit_wool_FRONT_3671: { name: 'fabric_knit', color: [1, 1, 1], roughness: 0.85, map: 'stripes.jpg', normal: 'knit-normal.jpg' },
      stylized_rib_knit_wool_Copy_1_FRONT_3677: { name: 'trim_cord', color: [0.831373, 0.756863, 0.768627], roughness: 0.8 },
      Material12922115: { name: 'trim_cord', color: [0.831373, 0.756863, 0.768627], roughness: 0.8 },
      PT_FABRIC_FRONT_74083: { name: 'trim_eyelet', color: [0.407843, 0.317647, 0.333333], roughness: 0.7 },
      PT_FABRIC_FRONT_12680479: { name: 'trim_motif', color: [0.831373, 0.756863, 0.768627], opacity: 0.6, roughness: 0.7, map: 'motif.png', alpha: 'BLEND' },
      Material888499: { name: 'trim_stitch_hem', color: [0.831373, 0.8, 0.862745], roughness: 0.8 },
      Material888629: { name: 'trim_stitch_waist', color: [0.14902, 0.211765, 0.301961], roughness: 0.8 },
    },
  },
  'jacket-001': {
    obj: 'BIKE JACKET.obj', // textures: scripts/make-garment-textures.ps1
    materials: {
      'V1_Leather_Full_Grain_Leather_FRONT_3155.003': { name: 'leather_main', color: [1, 1, 1], roughness: 1, metalness: 1, map: 'base.png', normal: 'normal.jpg', orm: 'orm.jpg', alpha: 'MASK' },
    },
  },
};

async function convert(id) {
  const job = JOBS[id];
  if (!job) throw new Error(`unknown id ${id}`);
  const srcDir = join('DATASET', id);
  const outDir = join('public', 'dataset', id);
  mkdirSync(outDir, { recursive: true });
  for (const [from, to] of Object.entries(job.copy ?? {})) copyFileSync(join(srcDir, from), join(outDir, to));

  // ── kept triangles, grouped by target material ───────────────────────────
  const root = new OBJLoader().parse(readFileSync(join(srcDir, job.obj), 'utf8'));
  const specs = [];
  const buckets = []; // per spec: { position, normal, uv }
  const dropped = new Map();
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const geo = mesh.geometry;
    const mats = [mesh.material].flat();
    const groups = geo.groups.length ? geo.groups : [{ start: 0, count: geo.getAttribute('position').count, materialIndex: 0 }];
    for (const g of groups) {
      const name = mats[g.materialIndex ?? 0].name;
      const spec = job.materials[name];
      if (!spec) {
        dropped.set(name, (dropped.get(name) ?? 0) + g.count / 3);
        continue;
      }
      let b = specs.findIndex((s) => s.name === spec.name);
      if (b < 0) {
        b = specs.push(spec) - 1;
        buckets.push({ position: [], normal: [], uv: [] });
      }
      for (const key of ['position', 'normal', 'uv']) {
        const a = geo.getAttribute(key);
        if (!a) throw new Error(`${id}: ${name} has no ${key}`);
        for (let i = g.start * a.itemSize; i < (g.start + g.count) * a.itemSize; i++) buckets[b][key].push(a.array[i]);
      }
    }
  });
  let geo = new THREE.BufferGeometry();
  const concat = (key) => {
    const out = new Float32Array(buckets.reduce((n, b) => n + b[key].length, 0));
    let o = 0;
    for (const b of buckets) {
      out.set(b[key], o);
      o += b[key].length;
    }
    return out;
  };
  const uv = concat('uv');
  for (let i = 1; i < uv.length; i += 2) uv[i] = 1 - uv[i]; // OBJ v-up → glTF v-down
  geo.setAttribute('position', new THREE.BufferAttribute(concat('position'), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(concat('normal'), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  let start = 0;
  buckets.forEach((b, i) => {
    geo.addGroup(start, b.position.length / 3, i);
    start += b.position.length / 3;
  });
  const before = start;
  geo = mergeVertices(mergeGroups(geo), 1e-6);
  const mats = specs.map((s) => new THREE.MeshStandardMaterial({
    name: s.name,
    color: new THREE.Color().setRGB(...s.color, THREE.SRGBColorSpace),
    roughness: s.roughness,
    metalness: s.metalness ?? 0,
    side: THREE.DoubleSide,
  }));
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(geo, mats));
  const glb = Buffer.from(await new GLTFExporter().parseAsync(scene, { binary: true }));

  // ── add the external textures to the GLB's JSON chunk ────────────────────
  const jsonLen = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString('utf8'));
  json.images = [];
  json.textures = [];
  json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  const tex = (uri) => {
    if (!existsSync(join(outDir, uri))) throw new Error(`${id}: missing texture ${uri}`);
    let i = json.images.findIndex((x) => x.uri === uri);
    if (i < 0) {
      i = json.images.push({ uri, mimeType: uri.endsWith('.png') ? 'image/png' : 'image/jpeg' }) - 1;
      json.textures.push({ source: i, sampler: 0 });
    }
    return { index: i };
  };
  for (const s of specs) {
    const m = json.materials.find((x) => x.name === s.name);
    m.pbrMetallicRoughness ??= {};
    // written explicitly: the exporter omits/rounds nothing we rely on below
    m.pbrMetallicRoughness.roughnessFactor = s.roughness;
    m.pbrMetallicRoughness.metallicFactor = s.metalness ?? 0;
    if (s.map) m.pbrMetallicRoughness.baseColorTexture = tex(s.map);
    if (s.orm) m.pbrMetallicRoughness.metallicRoughnessTexture = tex(s.orm);
    if (s.normal) m.normalTexture = tex(s.normal);
    if (s.alpha) m.alphaMode = s.alpha;
    if (s.opacity !== undefined) {
      const c = new THREE.Color().setRGB(...s.color, THREE.SRGBColorSpace);
      m.pbrMetallicRoughness.baseColorFactor = [c.r, c.g, c.b, s.opacity];
    }
  }
  const pad = (b, fill) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);
  const jsonBuf = pad(Buffer.from(JSON.stringify(json)), 0x20);
  const rest = glb.subarray(20 + jsonLen); // BIN chunk, unchanged
  const head = Buffer.alloc(20);
  head.write('glTF', 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + jsonBuf.length + rest.length, 8);
  head.writeUInt32LE(jsonBuf.length, 12);
  head.write('JSON', 16);
  const out = join(outDir, 'model.glb');
  writeFileSync(out, Buffer.concat([head, jsonBuf, rest]));
  console.log(`${id}: ${before / 3} triangles, ${before} → ${geo.getAttribute('position').count} vertices, materials ${specs.map((s) => s.name).join(', ')}`);
  if (dropped.size) console.log(`  dropped: ${[...dropped].map(([n, c]) => `${n} (${c})`).join(', ')}`);
  console.log(`  ${out} ${(statSync(out).size / 1048576).toFixed(2)} MB`);
}

for (const id of process.argv.slice(2)) await convert(id);
