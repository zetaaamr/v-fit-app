// Glasses on the tracked face: head pose, fit to the face, real GLB.
// Run: node --no-warnings --import ./scripts/ts-resolve.mjs scripts/test-face-tryon.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FACE, FaceSolver, facePoint, glassesMatrix } from '../src/lib/tryon3d/face-solver.ts';
import { Glasses, SKULL_HALF_WIDTH, occluderPoint } from '../src/lib/tryon3d/face-overlay.ts';
import { viewLabel } from '../src/lib/tryon3d/pose-solver.ts';
import { datasetModels } from '../src/data/dataset.ts';

let failed = 0;
const ok = async (name: string, fn: () => void | Promise<void>) => {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`✗ ${name}: ${(e as Error).message}`);
  }
};

const W = 960;
const H = 720;
// head-local points in face widths (1 = temple to temple), +X = wearer's left
const HEAD: Record<keyof typeof FACE, [number, number, number]> = {
  eyeOuterR: [-0.29, 0, 0.2], eyeInnerR: [-0.12, 0, 0.24], eyeInnerL: [0.12, 0, 0.24], eyeOuterL: [0.29, 0, 0.2],
  bridgeTop: [0, 0.02, 0.3], bridge: [0, -0.04, 0.34],
  templeR: [-0.5, 0.02, -0.1], templeL: [0.5, 0.02, -0.1],
  earR: [-0.49, -0.08, -0.16], earL: [0.49, -0.08, -0.16],
  forehead: [0, 0.38, 0.28], chin: [0, -0.72, 0.28],
};
interface Head {
  x?: number;
  y?: number;
  width?: number;
  yaw?: number;
  pitch?: number;
  roll?: number;
  ear?: number;
}
const quatOf = (o: Head) => new THREE.Quaternion().setFromEuler(new THREE.Euler(o.pitch ?? 0, o.yaw ?? 0, o.roll ?? 0, 'YXZ'));
/** what MediaPipe would return for this head: normalised, y down, z toward the camera negative */
function face(o: Head = {}) {
  const { x = 480, y = 400, width = 200 } = o;
  const q = quatOf(o);
  const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  for (const [k, i] of Object.entries(FACE) as [keyof typeof FACE, number][]) {
    const p = new THREE.Vector3(...HEAD[k]);
    if (k.startsWith('ear')) p.z -= o.ear ?? 0;
    p.applyQuaternion(q).multiplyScalar(width);
    lm[i] = { x: (x + p.x) / W, y: (H - (y + p.y)) / H, z: -p.z / W };
  }
  return lm;
}
const solve = (o: Head = {}) => new FaceSolver().solve(face(o), W, H)!;
const deg = (r: number) => (r * 180) / Math.PI;
const model = datasetModels.find((m) => m.id === 'accessory-001')!;
const rig = model.faceRig!;

await ok('rotasi kepala (menoleh / mengangguk / miring) terbaca tepat', () => {
  for (const yaw of [-50, -25, 0, 25, 50])
    for (const pitch of [-25, 0, 25])
      for (const roll of [-30, 0, 30]) {
        const o = { yaw: THREE.MathUtils.degToRad(yaw), pitch: THREE.MathUtils.degToRad(pitch), roll: THREE.MathUtils.degToRad(roll) };
        const err = deg(solve(o).quat.angleTo(quatOf(o)));
        assert.ok(err < 0.5, `yaw ${yaw} pitch ${pitch} roll ${roll}: meleset ${err.toFixed(2)}°`);
      }
});

await ok('arah tampilan sama dengan PoseSolver (menoleh ke kirinya → sisi kanan terlihat)', () => {
  assert.equal(viewLabel(solve().yaw), 'Depan');
  assert.equal(viewLabel(solve({ yaw: 0.9 }).yaw), 'Samping kanan');
  assert.equal(viewLabel(solve({ yaw: -0.9 }).yaw), 'Samping kiri');
});

await ok('jembatan di hidung, lensa di depan mata — di semua posisi, ukuran, dan rotasi', () => {
  for (const o of [{}, { x: 200, y: 600, width: 90 }, { width: 420 }, { yaw: 0.6 }, { pitch: 0.4 }, { roll: 0.5 }, { yaw: -0.5, pitch: 0.3, roll: -0.3, width: 140 }] as Head[]) {
    const pose = solve(o);
    const m = glassesMatrix(rig, pose);
    const w = o.width ?? 200;
    const toHead = (v: THREE.Vector3) => v.sub(new THREE.Vector3(o.x ?? 480, o.y ?? 400, 0)).applyQuaternion(quatOf(o).invert()).divideScalar(w);
    const bridge = toHead(new THREE.Vector3(...rig.bridge).applyMatrix4(m));
    assert.ok(Math.abs(bridge.x) < 0.005 && Math.abs(bridge.y) < 0.03 && Math.abs(bridge.z - 0.32) < 0.03, `jembatan ${bridge.toArray().map((v) => v.toFixed(3))}`);
    for (const s of [-1, 1]) {
      // lens opening in the model: |x| .0159 … .0949, centred on the bridge height
      const inner = toHead(new THREE.Vector3(rig.bridge[0] + s * 0.0159, rig.bridge[1], rig.bridge[2]).applyMatrix4(m));
      const outer = toHead(new THREE.Vector3(rig.bridge[0] + s * 0.0949, rig.bridge[1], rig.bridge[2]).applyMatrix4(m));
      const eye = 0.205;
      assert.ok(Math.abs(inner.x) < eye - 0.08 && Math.abs(outer.x) > eye + 0.08, `mata di luar lensa: ${inner.x.toFixed(2)} … ${outer.x.toFixed(2)}`);
      assert.ok(Math.abs(inner.y) < 0.03, 'lensa tidak setinggi mata');
    }
  }
});

await ok('ukuran mengikuti wajah: lebar frame = lebar wajah, gagang sampai telinga', () => {
  const size = (o: Head) => {
    const m = glassesMatrix(rig, solve(o));
    const at = (x: number, z: number) => new THREE.Vector3(rig.bridge[0] + x, rig.bridge[1], z).applyMatrix4(m);
    return { width: at(rig.width / 2, rig.bridge[2]).distanceTo(at(-rig.width / 2, rig.bridge[2])), arm: at(0, rig.bridge[2]).distanceTo(at(0, rig.earZ)) };
  };
  for (const width of [80, 200, 400]) {
    const s = size({ width });
    assert.ok(Math.abs(s.width / width - 1) < 0.01, `lebar ${s.width.toFixed(1)} untuk wajah ${width}`);
    assert.ok(Math.abs(s.arm / width - 0.63) < 0.02, `gagang ${(s.arm / width).toFixed(3)}`);
  }
  // a deeper head gets longer arms, at the same frame width
  const deep = size({ ear: 0.1 });
  assert.ok(Math.abs(deep.width - size({}).width) < 1 && deep.arm > size({}).arm * 1.1, 'gagang tidak ikut jarak telinga');
  // turning the head must not change the fitted size
  const solver = new FaceSolver();
  const front = solver.solve(face(), W, H)!;
  let turned = front;
  for (let f = 0; f < 30; f++) turned = solver.solve(face({ yaw: 0.9, ear: 0.3 }), W, H)!;
  assert.ok(Math.abs(turned.earDepth / turned.width - front.earDepth / front.width) < 1e-6, 'panjang gagang berubah saat menoleh');
});

await ok('kepala tak terlihat (penghalang) lebih sempit dari gagang: gagang dekat tidak terpotong', () => {
  for (const o of [{}, { yaw: 0.6 }, { yaw: -0.4, roll: 0.3 }] as Head[]) {
    const pose = solve(o);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(pose.quat);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(pose.quat);
    // inner side of the temple arms in the model: |x| = .0917
    const arm = (0.0917 / rig.width) * pose.width;
    const lm = face(o);
    for (const k of ['templeL', 'templeR', 'earL', 'earR'] as const) {
      const p = occluderPoint(facePoint(lm[FACE[k]], W, H), pose, right, fwd);
      assert.ok(Math.abs(p.sub(pose.anchor).dot(right)) < arm, `${k} menutupi gagang`);
    }
    assert.ok(SKULL_HALF_WIDTH * pose.width < arm);
  }
});

await ok('real-time: gerakan cepat diikuti ≤ 3 frame, kepala diam tidak bergetar', () => {
  const s = new FaceSolver();
  s.solve(face(), W, H);
  let p = s.solve(face({ x: 560, yaw: 0.5 }), W, H)!;
  for (let i = 0; i < 2; i++) p = s.solve(face({ x: 560, yaw: 0.5 }), W, H)!;
  assert.ok(p.anchor.distanceTo(solve({ x: 560, yaw: 0.5 }).anchor) < 4, `tertinggal ${p.anchor.distanceTo(solve({ x: 560, yaw: 0.5 }).anchor).toFixed(1)} px`);
  assert.ok(deg(p.quat.angleTo(quatOf({ yaw: 0.5 }))) < 2, 'rotasi tertinggal');
  // ±0.5 px jitter
  const j = new FaceSolver();
  let raw = 0;
  let out = 0;
  let last: THREE.Vector3 | null = null;
  for (let f = 0; f < 120; f++) {
    const x = 480 + (f % 2 ? 0.5 : -0.5);
    const a = j.solve(face({ x }), W, H)!.anchor;
    if (last && f > 20) {
      raw += 1;
      out += a.distanceTo(last);
    }
    last = a;
  }
  assert.ok(out < raw * 0.6, `getaran ${((out / raw) * 100).toFixed(0)}% dari input`);
});

await ok('landmark rusak / wajah terlalu kecil → null, bukan NaN', () => {
  const s = new FaceSolver();
  assert.equal(s.solve(Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 })), W, H), null);
  const bad = face();
  bad[FACE.templeL] = { x: Number.NaN, y: 0, z: 0 };
  assert.equal(s.solve(bad, W, H), null);
  assert.ok(s.solve(face(), W, H), 'tidak pulih setelah landmark rusak');
});

const buf = readFileSync(join('public', model.path));
const gltf = await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, '');
await ok('titik jangkar (faceRig) cocok dengan mesh kacamata asli', () => {
  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltf.scene);
  assert.ok(Math.abs(box.max.x - box.min.x - rig.width) < 1e-3, 'lebar');
  assert.ok(Math.abs((box.max.x + box.min.x) / 2 - rig.bridge[0]) < 1e-3, 'tengah');
  assert.ok(rig.earZ > box.min.z && rig.earZ < rig.bridge[2] && rig.bridge[2] < box.max.z, 'gagang');
});

await ok('kacamata = GLB 3D asli; swatch mewarnai frame, lensa tetap; gagang dipotong di belakang telinga', () => {
  const g = new Glasses(gltf.scene, rig, '#B0B0B0', true);
  const mats: THREE.MeshPhysicalMaterial[] = [];
  let tris = 0;
  g.root.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    mats.push(m.material as THREE.MeshPhysicalMaterial);
    tris += m.geometry.index!.count / 3;
  });
  assert.equal(tris, 2272);
  const lens = mats.find((m) => /glass/.test(m.name))!;
  const frame = mats.find((m) => !/glass/.test(m.name))!;
  assert.ok(lens.transparent && lens.opacity < 1 && !lens.depthWrite, 'lensa tidak tembus pandang');
  const original = frame.color.getHexString();
  g.setColor('#b0b0b0', false);
  assert.equal(frame.color.getHexString(), 'b0b0b0');
  assert.notEqual(lens.color.getHexString(), 'b0b0b0');
  g.setColor('#b0b0b0', true);
  assert.equal(frame.color.getHexString(), original);
  const pose = solve({ yaw: 0.4 });
  g.setPose(pose);
  const back = (k: number) => pose.anchor.clone().add(new THREE.Vector3(0, 0, -pose.earDepth * k).applyQuaternion(pose.quat));
  assert.ok(g.earPlane.distanceToPoint(back(0.95)) > 0 && g.earPlane.distanceToPoint(back(1.15)) < 0, 'bidang potong salah');
});

await ok('model FaceLandmarker tersedia lokal (setup:ml)', () => {
  assert.ok(existsSync('public/models/face_landmarker.task'), 'jalankan npm run setup:ml');
});

console.log(failed ? `\n${failed} tes gagal` : '\nSemua tes lolos');
if (failed) process.exit(1);
