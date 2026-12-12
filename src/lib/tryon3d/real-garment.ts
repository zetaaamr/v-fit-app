/* ==========================================================================
   V-FIT — Real product mesh, skinned to the V-FIT skeleton

   The dataset garment itself (simplified offline, scripts/build-live-garment.ts)
   is drawn in the live try-on, deformed every frame. Its rest pose is the pose
   of the avatar it was modelled on; every bone gets a matrix that maps that
   rest pose onto the tracked body:
     • torso (hip / chest)  → torso position, yaw / roll, torso length; widths
                              fitted so the garment's shoulder / hip joints land
                              on the user's (chest / waist blend in between)
     • upper arm / forearm  → follow the tracked joints (stretch + girth)
     • skirt                → hip transform + a damped pendulum (light sway)
   Then collision (CPU, same pass as skinning):
     • sleeves are kept outside the garment's own body hull (arms crossed in
       front stay in front of the jacket) and outside the other sleeve
     • skirt / hem vertices are kept outside the thigh and shin capsules
     • trousers (header.legwear): the legs are kept outside both legs' capsules
       (bent knee, crossed legs)
   The rest pose is collision-free by construction, so shape and detail of the
   original are untouched when nothing collides.

   File format (.vfg): u32 header length · JSON header · padding to 4 ·
   position f32×3 · normal f32×3 · uv f32×2 · skinIndex u8×4 ·
   skinWeight u8×4 (normalised) · index u32.
   Pure three (no DOM) so it can be built / tested in Node.
   ========================================================================== */

import * as THREE from 'three';
import type { JointName, RigPose } from './garment-rig';
import type { BodyFit } from './body-fit';

export const BONES = [
  'torsoLower',
  'torsoUpper',
  'upperArmL',
  'foreArmL',
  'upperArmR',
  'foreArmR',
  'thighL',
  'shinL',
  'thighR',
  'shinR',
  'skirt',
] as const;
export type BoneName = (typeof BONES)[number];
export const BONE = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>;

/** limb bones: [bone, from joint, to joint, girth from] */
const LIMBS: [BoneName, JointName, JointName, 'shoulder' | 'hip'][] = [
  ['upperArmL', 'shoulderL', 'elbowL', 'shoulder'],
  ['foreArmL', 'elbowL', 'wristL', 'shoulder'],
  ['upperArmR', 'shoulderR', 'elbowR', 'shoulder'],
  ['foreArmR', 'elbowR', 'wristR', 'shoulder'],
  ['thighL', 'hipL', 'kneeL', 'hip'],
  ['shinL', 'kneeL', 'ankleL', 'hip'],
  ['thighR', 'hipR', 'kneeR', 'hip'],
  ['shinR', 'kneeR', 'ankleR', 'hip'],
];

export type GarmentRole = 'fabric' | 'fleece' | 'satin' | 'leather' | 'trim' | 'hardware';

export interface VfgMaterial {
  name: string;
  /** sRGB hex */
  color: string;
  role: GarmentRole;
  roughness: number;
  metalness: number;
  sheen: number;
  /** main fabric: recoloured by non-original swatches / tinted tile */
  main: boolean;
}

export interface VfgHeader {
  version: 1;
  id: string;
  vertexCount: number;
  indexCount: number;
  /** rest joints in torso units: hip-mid at origin, shoulder-mid at y = 1 */
  rest: Record<JointName, [number, number, number]>;
  materials: VfgMaterial[];
  groups: { start: number; count: number; material: number }[];
  /** source stats, for reporting */
  source: { vertices: number; triangles: number };
  /** body hull per height: [y, centre z, half-width, half-depth] (torso units, evenly spaced y) */
  hull?: [number, number, number, number][];
  /** median sleeve radius around [upper arm, forearm] */
  armRadius?: [number, number];
  /** leg capsule radius [thigh, shin], kept clear of the rest-pose skirt */
  legRadius?: [number, number];
  /** trousers: leg vertices collide with the leg capsules too */
  legwear?: boolean;
}

export interface VfgData {
  header: VfgHeader;
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  skinIndex: Uint8Array;
  skinWeight: Uint8Array;
  index: Uint32Array;
}

// ── file format ──────────────────────────────────────────────────────────────

export function encodeVfg(d: VfgData): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify(d.header));
  const headLen = 4 + json.length;
  const pad = (4 - (headLen % 4)) % 4;
  const parts = [d.position, d.normal, d.uv, d.skinIndex, d.skinWeight, d.index];
  const total = headLen + pad + parts.reduce((n, p) => n + p.byteLength, 0);
  const out = new Uint8Array(total);
  new DataView(out.buffer).setUint32(0, json.length, true);
  out.set(json, 4);
  let o = headLen + pad;
  for (const p of parts) {
    out.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), o);
    o += p.byteLength;
  }
  return out;
}

export function parseVfg(buf: ArrayBuffer): VfgData {
  const len = new DataView(buf).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as VfgHeader;
  if (header.version !== 1) throw new Error(`unsupported .vfg version ${header.version}`);
  const n = header.vertexCount;
  let o = 4 + len;
  o += (4 - (o % 4)) % 4;
  const take = <T>(ctor: { new (b: ArrayBuffer, off: number, len: number): T; BYTES_PER_ELEMENT: number }, count: number) => {
    const a = new ctor(buf, o, count);
    o += count * ctor.BYTES_PER_ELEMENT;
    return a;
  };
  const position = take(Float32Array, n * 3);
  const normal = take(Float32Array, n * 3);
  const uv = take(Float32Array, n * 2);
  const skinIndex = take(Uint8Array, n * 4);
  const skinWeight = take(Uint8Array, n * 4);
  const pad = (4 - (o % 4)) % 4;
  o += pad;
  const index = take(Uint32Array, header.indexCount);
  return { header, position, normal, uv, skinIndex, skinWeight, index };
}

// ── bone matrices ────────────────────────────────────────────────────────────

const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _dr = new THREE.Vector3();
const _dc = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _s = new THREE.Matrix4();

/** world = pos + quat · (local scaled by sx, sy, sx) — torso frame */
function torsoMatrix(p: RigPose, girth: number, out: THREE.Matrix4, tilt?: THREE.Quaternion) {
  out.compose(p.torsoPos, tilt ? _q.copy(p.torsoQuat).multiply(tilt) : p.torsoQuat, _v.set(p.scale * girth, p.scale, p.scale * girth));
  return out;
}

/**
 * Maps the rest limb a→b (torso units, rest frame) onto the tracked a'→b'
 * (world px). The rest direction is first turned with the torso, then by the
 * minimal rotation onto the tracked direction, so sleeves don't twist when
 * the body yaws; the bone is stretched to the tracked length and its
 * thickness follows torso scale × girth.
 */
function limbMatrix(
  restA: [number, number, number],
  restB: [number, number, number],
  a: THREE.Vector3,
  b: THREE.Vector3,
  p: RigPose,
  girth: number,
  out: THREE.Matrix4
) {
  _a.fromArray(restA);
  _b.fromArray(restB);
  _dr.subVectors(_b, _a);
  const lenR = _dr.length();
  _dc.subVectors(b, a);
  const lenC = _dc.length();
  const sg = p.scale * girth;
  if (lenR < 1e-6 || lenC < 1e-6 || !Number.isFinite(lenC)) {
    // degenerate tracking: carry the limb rigidly with the torso
    return torsoMatrix(p, girth, out);
  }
  _dr.divideScalar(lenR);
  _dc.divideScalar(lenC);
  const restWorldDir = _v.copy(_dr).applyQuaternion(p.torsoQuat);
  _q.setFromUnitVectors(restWorldDir, _dc).multiply(p.torsoQuat);
  // stretch along the rest axis: I + (k-1)·d·dᵀ, k = tracked / scaled rest length
  const k = lenC / (lenR * sg);
  const d = _dr;
  _s.set(
    1 + (k - 1) * d.x * d.x, (k - 1) * d.x * d.y, (k - 1) * d.x * d.z, 0,
    (k - 1) * d.y * d.x, 1 + (k - 1) * d.y * d.y, (k - 1) * d.y * d.z, 0,
    (k - 1) * d.z * d.x, (k - 1) * d.z * d.y, 1 + (k - 1) * d.z * d.z, 0,
    0, 0, 0, 1
  );
  out.makeTranslation(-_a.x, -_a.y, -_a.z); // rest joint → origin
  out.premultiply(_s); // stretch along the bone
  out.premultiply(_m.makeScale(sg, sg, sg));
  out.premultiply(_m.makeRotationFromQuaternion(_q));
  out.premultiply(_m.makeTranslation(a.x, a.y, a.z)); // onto the tracked joint
  return out;
}

// Canonical widths BodyFit is measured against (same values as pose-solver):
// fit.shoulder = (shoulder-joint distance / torso length) / 0.88, hip / 0.40.
const CANON_SHOULDER = 0.88;
const CANON_HIP = 0.4;
const GIRTH_MIN = 0.7;
const GIRTH_MAX = 1.6;

export interface Girth {
  shoulder: number;
  hip: number;
}

/**
 * Width scale that puts the garment's shoulder / hip joints exactly on the
 * user's: the user's measured width ratio over the avatar's own (instead of
 * a ratio against a generic mannequin, which left armholes off the shoulders).
 */
export function garmentGirth(rest: VfgHeader['rest'], fit: BodyFit): Girth {
  const restSh = rest.shoulderL[0] - rest.shoulderR[0];
  const restHip = rest.hipL[0] - rest.hipR[0];
  const c = (v: number) => THREE.MathUtils.clamp(v, GIRTH_MIN, GIRTH_MAX);
  // prefer the raw measured ratios (BodyFit's own values are clamped to the
  // mannequin range, which would hide e.g. a very slim user)
  return {
    shoulder: c((fit.shoulderRatio ?? fit.shoulder * CANON_SHOULDER) / restSh),
    hip: c((fit.hipRatio ?? fit.hip * CANON_HIP) / restHip),
  };
}

/** The BodyFit of someone built exactly like the avatar (girth 1 — tests). */
export function restFit(rest: VfgHeader['rest']): BodyFit {
  return {
    shoulder: (rest.shoulderL[0] - rest.shoulderR[0]) / CANON_SHOULDER,
    hip: (rest.hipL[0] - rest.hipR[0]) / CANON_HIP,
    leg: 1,
  };
}

/** All bone matrices for a pose (exported for tests). `skirtTilt` = pendulum. */
export function computeBoneMatrices(
  rest: VfgHeader['rest'],
  p: RigPose,
  fit: BodyFit,
  out: THREE.Matrix4[],
  skirtTilt?: THREE.Quaternion
) {
  const g = garmentGirth(rest, fit);
  torsoMatrix(p, g.hip, out[BONE.torsoLower]);
  torsoMatrix(p, g.shoulder, out[BONE.torsoUpper]);
  for (const [bone, from, to, part] of LIMBS) {
    limbMatrix(rest[from], rest[to], p.joints[from], p.joints[to], p, g[part], out[BONE[bone]]);
  }
  torsoMatrix(p, g.hip, out[BONE.skirt], skirtTilt);
  return out;
}

// ── CPU skinning + collision ─────────────────────────────────────────────────

/** pushed vertices land this far outside the hull / capsule */
const MARGIN = 1.04;
/** collision passes: a vertex squeezed between two shapes needs several; the
 *  loop ends as soon as a pass moves nothing, so free vertices cost one */
const PASSES = 16;

/** Per-vertex data derived once from the skin weights. */
export interface Prepared {
  /** 0 body, 1 sleeve L, 2 sleeve R, 3 legwear */
  side: Uint8Array;
  /** total arm-bone weight 0..1 (armhole blends into the chest) */
  armW: Float32Array;
  weights: Float32Array;
  restY: Float32Array;
}

export function prepare(d: VfgData): Prepared {
  const n = d.header.vertexCount;
  const side = new Uint8Array(n);
  const armW = new Float32Array(n);
  const weights = new Float32Array(n * 4);
  const restY = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let l = 0;
    let r = 0;
    let leg = 0;
    for (let k = 0; k < 4; k++) {
      const w = d.skinWeight[i * 4 + k] / 255;
      weights[i * 4 + k] = w;
      const b = d.skinIndex[i * 4 + k];
      if (b === BONE.upperArmL || b === BONE.foreArmL) l += w;
      if (b === BONE.upperArmR || b === BONE.foreArmR) r += w;
      if (b >= BONE.thighL && b <= BONE.shinR) leg += w;
    }
    // 3 = legwear: moves with the legs, so no leg collision (unless header.legwear)
    side[i] = l > 0 ? 1 : r > 0 ? 2 : leg > 0 ? 3 : 0;
    armW[i] = l + r;
    restY[i] = d.position[i * 3 + 1];
  }
  return { side, armW, weights, restY };
}

export interface DeformStats {
  /** vertices moved by collision this frame */
  pushed: number;
}

let _flat = new Float64Array(BONES.length * 16);

const smooth01 = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Skin every vertex with the bone matrices, then resolve collisions.
 * Writes world positions / normals into `outPos` / `outNor`.
 */
export function deformGarment(
  d: VfgData,
  prep: Prepared,
  mats: THREE.Matrix4[],
  p: RigPose,
  fit: BodyFit,
  outPos: Float32Array,
  outNor: Float32Array,
  collide = true
): DeformStats {
  const n = d.header.vertexCount;
  // all bone matrices in one flat array (hot loop: no per-vertex lookups)
  const E = _flat.length >= mats.length * 16 ? _flat : (_flat = new Float64Array(mats.length * 16));
  mats.forEach((m, b) => E.set(m.elements, b * 16));
  const P = d.position;
  const N = d.normal;
  const SI = d.skinIndex;
  const W = prep.weights;
  for (let i = 0; i < n; i++) {
    const x = P[i * 3];
    const y = P[i * 3 + 1];
    const z = P[i * 3 + 2];
    const nx0 = N[i * 3];
    const ny0 = N[i * 3 + 1];
    const nz0 = N[i * 3 + 2];
    let px = 0;
    let py = 0;
    let pz = 0;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let k = 0; k < 4; k++) {
      const w = W[i * 4 + k];
      if (w === 0) break; // weights are sorted, largest first
      const e = SI[i * 4 + k] * 16;
      px += w * (E[e] * x + E[e + 4] * y + E[e + 8] * z + E[e + 12]);
      py += w * (E[e + 1] * x + E[e + 5] * y + E[e + 9] * z + E[e + 13]);
      pz += w * (E[e + 2] * x + E[e + 6] * y + E[e + 10] * z + E[e + 14]);
      nx += w * (E[e] * nx0 + E[e + 4] * ny0 + E[e + 8] * nz0);
      ny += w * (E[e + 1] * nx0 + E[e + 5] * ny0 + E[e + 9] * nz0);
      nz += w * (E[e + 2] * nx0 + E[e + 6] * ny0 + E[e + 10] * nz0);
    }
    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; // not Math.hypot: slow in V8
    outPos[i * 3] = px;
    outPos[i * 3 + 1] = py;
    outPos[i * 3 + 2] = pz;
    outNor[i * 3] = nx / nl;
    outNor[i * 3 + 1] = ny / nl;
    outNor[i * 3 + 2] = nz / nl;
  }
  const stats: DeformStats = { pushed: 0 };
  if (collide) collideGarment(d, prep, p, fit, outPos, stats);
  return stats;
}

/**
 * Push vertex `o` out of capsule `c` of a flat list
 * [ax, ay, az, bx, by, bz, r] × n (weight f). Allocation-free: hot loop.
 */
function pushCapsule(pos: Float32Array, o: number, caps: Float64Array, c: number, f: number): boolean {
  const q = c * 7;
  const ax = caps[q];
  const ay = caps[q + 1];
  const az = caps[q + 2];
  const abx = caps[q + 3] - ax;
  const aby = caps[q + 4] - ay;
  const abz = caps[q + 5] - az;
  const r = caps[q + 6];
  const px = pos[o];
  const py = pos[o + 1];
  const pz = pos[o + 2];
  const len2 = abx * abx + aby * aby + abz * abz;
  let t = len2 > 1e-9 ? ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = px - (ax + abx * t);
  const dy = py - (ay + aby * t);
  const dz = pz - (az + abz * t);
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= r * r || d2 < 1e-12) return false;
  const k = ((r * MARGIN) / Math.sqrt(d2) - 1) * f;
  pos[o] = px + dx * k;
  pos[o + 1] = py + dy * k;
  pos[o + 2] = pz + dz * k;
  return true;
}

/** the posed body hull, flattened once per frame */
interface HullFrame {
  /** torso rotation (column-major 3×3 of torsoQuat) */
  R: Float64Array;
  tx: number;
  ty: number;
  tz: number;
  s: number;
  y0: number;
  dy: number;
  n: number;
  zc: Float64Array;
  a: Float64Array;
  b: Float64Array;
  gHip: number;
  gSh: number;
}

/** Push vertex `o` out of the garment's own body hull (torso frame). */
function pushHull(pos: Float32Array, o: number, h: HullFrame, f: number): boolean {
  const R = h.R;
  const px = pos[o] - h.tx;
  const py = pos[o + 1] - h.ty;
  const pz = pos[o + 2] - h.tz;
  // local = Rᵀ · (p − t) / s
  const lx = (R[0] * px + R[1] * py + R[2] * pz) / h.s;
  const ly = (R[3] * px + R[4] * py + R[5] * pz) / h.s;
  let lz = (R[6] * px + R[7] * py + R[8] * pz) / h.s;
  const u = (ly - h.y0) / h.dy;
  if (!(u >= 0 && u <= h.n - 1)) return false;
  const i0 = u >= h.n - 1 ? h.n - 2 : Math.floor(u);
  const t = u - i0;
  const gy = h.gHip + (h.gSh - h.gHip) * smooth01(0.15, 0.85, ly);
  const zc = (h.zc[i0] + (h.zc[i0 + 1] - h.zc[i0]) * t) * gy;
  const a = (h.a[i0] + (h.a[i0 + 1] - h.a[i0]) * t) * gy;
  const b = (h.b[i0] + (h.b[i0 + 1] - h.b[i0]) * t) * gy;
  const ex = lx / a;
  const ez = (lz - zc) / b;
  const e2 = ex * ex + ez * ez;
  if (e2 >= 1 || e2 < 1e-10) return false;
  const k = (MARGIN / Math.sqrt(e2) - 1) * f;
  const nlx = lx + lx * k;
  lz += (lz - zc) * k;
  // back: p = R · (l · s) + t
  const wx = nlx * h.s;
  const wy = ly * h.s;
  const wz = lz * h.s;
  pos[o] = R[0] * wx + R[3] * wy + R[6] * wz + h.tx;
  pos[o + 1] = R[1] * wx + R[4] * wy + R[7] * wz + h.ty;
  pos[o + 2] = R[2] * wx + R[5] * wy + R[8] * wz + h.tz;
  return true;
}

const _m3 = new THREE.Matrix3();
const _m4 = new THREE.Matrix4();
const ok3 = (v: THREE.Vector3) => Number.isFinite(v.x + v.y + v.z);

/** Everything collision needs for one frame (shared by the CPU and GPU paths). */
export interface CollisionFrame {
  hull: HullFrame | null;
  /** index by sleeve side (1 = left sleeve → right-arm capsules, 2 = left-arm capsules) */
  otherArm: Float64Array[];
  legCaps: Float64Array;
}

export function buildCollisionFrame(d: VfgData, p: RigPose, fit: BodyFit): CollisionFrame {
  const g = garmentGirth(d.header.rest, fit);
  const s = p.scale;
  const j = p.joints;
  const [rUp, rFore] = d.header.armRadius ?? [0.12, 0.1];
  const [rThigh, rShin] = d.header.legRadius ?? [0.17, 0.12];

  // ── per-frame setup (everything that doesn't depend on the vertex) ───────
  const hull = d.header.hull;
  let hf: HullFrame | null = null;
  if (hull && hull.length > 1) {
    _m3.setFromMatrix4(_m4.makeRotationFromQuaternion(p.torsoQuat));
    hf = {
      R: Float64Array.from(_m3.elements),
      tx: p.torsoPos.x,
      ty: p.torsoPos.y,
      tz: p.torsoPos.z,
      s,
      y0: hull[0][0],
      dy: hull[1][0] - hull[0][0],
      n: hull.length,
      zc: Float64Array.from(hull, (h) => h[1]),
      a: Float64Array.from(hull, (h) => h[2]),
      b: Float64Array.from(hull, (h) => h[3]),
      gHip: g.hip,
      gSh: g.shoulder,
    };
  }
  const capsOf = (segs: [THREE.Vector3, THREE.Vector3, number][]) => {
    const valid = segs.filter(([a, b]) => ok3(a) && ok3(b));
    const out = new Float64Array(valid.length * 7);
    valid.forEach(([a, b, r], i) => out.set([a.x, a.y, a.z, b.x, b.y, b.z, r], i * 7));
    return out;
  };
  const sg = s * g.shoulder;
  const armCaps = (sd: 'L' | 'R') =>
    capsOf([
      [j[`shoulder${sd}`], j[`elbow${sd}`], rUp * sg],
      [j[`elbow${sd}`], j[`wrist${sd}`], rFore * sg],
    ]);
  // a left-sleeve vertex collides with the right arm and vice versa
  const otherArm = [new Float64Array(0), armCaps('R'), armCaps('L')];
  const sh = s * g.hip;
  const legCaps = capsOf([
    [j.hipL, j.kneeL, rThigh * sh],
    [j.kneeL, j.ankleL, rShin * sh],
    [j.hipR, j.kneeR, rThigh * sh],
    [j.kneeR, j.ankleR, rShin * sh],
  ]);
  return { hull: hf, otherArm, legCaps };
}

function collideGarment(d: VfgData, prep: Prepared, p: RigPose, fit: BodyFit, pos: Float32Array, stats: DeformStats) {
  const { hull: hf, otherArm, legCaps } = buildCollisionFrame(d, p, fit);
  const nLeg = legCaps.length / 7;
  // bounding box of the leg capsules: most skirt vertices are nowhere near
  let lx0 = Infinity;
  let ly0 = Infinity;
  let lz0 = Infinity;
  let lx1 = -Infinity;
  let ly1 = -Infinity;
  let lz1 = -Infinity;
  for (let c = 0; c < nLeg; c++) {
    const q = c * 7;
    const r = legCaps[q + 6];
    lx0 = Math.min(lx0, legCaps[q] - r, legCaps[q + 3] - r);
    ly0 = Math.min(ly0, legCaps[q + 1] - r, legCaps[q + 4] - r);
    lz0 = Math.min(lz0, legCaps[q + 2] - r, legCaps[q + 5] - r);
    lx1 = Math.max(lx1, legCaps[q] + r, legCaps[q + 3] + r);
    ly1 = Math.max(ly1, legCaps[q + 1] + r, legCaps[q + 4] + r);
    lz1 = Math.max(lz1, legCaps[q + 2] + r, legCaps[q + 5] + r);
  }

  // ── per vertex: capsules, then the hull last (it has priority); another
  //    pass only when the last one moved the vertex ────────────────────────
  const n = d.header.vertexCount;
  for (let i = 0; i < n; i++) {
    const o = i * 3;
    const side = prep.side[i];
    let moved = false;
    if (side === 3 && !d.header.legwear) continue; // legwear rides on the leg bones
    if (side === 1 || side === 2) {
      const f = smooth01(0.5, 0.95, prep.armW[i]); // armhole stays attached
      if (f === 0) continue;
      const caps = otherArm[side];
      const nc = caps.length / 7;
      for (let it = 0; it < PASSES; it++) {
        let m = false;
        for (let c = 0; c < nc; c++) m = pushCapsule(pos, o, caps, c, f) || m;
        if (hf) m = pushHull(pos, o, hf, f) || m;
        moved = moved || m;
        if (!m) break;
      }
    } else if (prep.restY[i] < -0.05 && nLeg) {
      // skirt / hem below the hips stays outside the legs (a lifted knee pushes it)
      const x = pos[o];
      const y = pos[o + 1];
      const z = pos[o + 2];
      if (x < lx0 || x > lx1 || y < ly0 || y > ly1 || z < lz0 || z > lz1) continue;
      for (let it = 0; it < PASSES; it++) {
        let m = false;
        for (let c = 0; c < nLeg; c++) m = pushCapsule(pos, o, legCaps, c, 1) || m;
        moved = moved || m;
        if (!m) break;
      }
    }
    if (moved) stats.pushed++;
  }
}

// ── runtime ──────────────────────────────────────────────────────────────────

export interface RealGarmentOptions {
  /** live skirt sway (off on Low quality) */
  sway?: boolean;
  /** body / garment collision (default on) */
  collide?: boolean;
  /** dataset fabric tile for the main material (e.g. Dragon bouclé) */
  tile?: { map: string; normal?: string; repeat: number; roughness?: number; colored?: boolean };
}

const SKIRT_K = 60; // pendulum stiffness (1/s²)
const SKIRT_C = 9; // damping (1/s)
const SKIRT_GAIN = 0.35; // how much hip acceleration tilts the skirt
const SKIRT_MAX = 0.35; // rad

// ── GPU collision (vertex shader, right after skinning) ─────────────────────
// A line-by-line port of pushCapsule / pushHull above (same order: capsules,
// then the hull, up to PASSES times; same margin). Per frame the CPU only uploads a
// few uniforms — streaming 36k deformed vertices every frame stalled the GPU
// that MediaPipe shares (measured: 29 → ~20 FPS).
const MAX_CAPS = 8; // 2 per arm + 4 leg segments
const HULL_N = 24;

const GLSL_DECL = /* glsl */ `
attribute vec3 aCollide; // side (0 body, 1 sleeve L, 2 sleeve R, 3 legwear), arm weight, rest y
uniform mat3 uTorsoR;
uniform vec3 uTorsoT;
uniform float uTorsoS;
uniform vec4 uHull[${HULL_N}];   // (y, centre z, half-width, half-depth)
uniform vec4 uHullInfo;          // y0, dy, n, enabled
uniform vec2 uGirth;             // hip, shoulder
uniform vec4 uCaps[${MAX_CAPS * 2}]; // per capsule: (a, r), (b, valid)
uniform vec2 uCollide;           // enabled, margin
uniform float uLegwear;          // trousers: legs collide with the leg capsules
float vfSmooth(float a, float b, float x) {
  float t = clamp((x - a) / (b - a), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}
vec3 vfCapsule(vec3 p, int c, float f) {
  vec4 A = uCaps[c * 2];
  vec4 B = uCaps[c * 2 + 1];
  if (B.w < 0.5) return p;
  vec3 ab = B.xyz - A.xyz;
  float l2 = dot(ab, ab);
  float t = l2 > 1e-9 ? clamp(dot(p - A.xyz, ab) / l2, 0.0, 1.0) : 0.0;
  vec3 d = p - (A.xyz + ab * t);
  float d2 = dot(d, d);
  if (d2 >= A.w * A.w || d2 < 1e-12) return p;
  return p + d * ((A.w * uCollide.y / sqrt(d2) - 1.0) * f);
}
vec3 vfHull(vec3 p, float f) {
  if (uHullInfo.w < 0.5) return p;
  vec3 l = transpose(uTorsoR) * (p - uTorsoT) / uTorsoS;
  float u = (l.y - uHullInfo.x) / uHullInfo.y;
  if (u < 0.0 || u > uHullInfo.z - 1.0) return p;
  int i0 = int(min(floor(u), uHullInfo.z - 2.0));
  float t = u - float(i0);
  vec4 h0 = uHull[i0];
  vec4 h1 = uHull[i0 + 1];
  float gy = uGirth.x + (uGirth.y - uGirth.x) * vfSmooth(0.15, 0.85, l.y);
  float zc = mix(h0.y, h1.y, t) * gy;
  float a = mix(h0.z, h1.z, t) * gy;
  float b = mix(h0.w, h1.w, t) * gy;
  float ex = l.x / a;
  float ez = (l.z - zc) / b;
  float e2 = ex * ex + ez * ez;
  if (e2 >= 1.0 || e2 < 1e-10) return p;
  float k = (uCollide.y / sqrt(e2) - 1.0) * f;
  l.x += l.x * k;
  l.z += (l.z - zc) * k;
  return uTorsoR * (l * uTorsoS) + uTorsoT;
}
`;

const GLSL_APPLY = /* glsl */ `
if (uCollide.x > 0.5) {
  float vfSide = aCollide.x;
  if (vfSide > 0.5 && vfSide < 2.5) {
    float vfF = vfSmooth(0.5, 0.95, aCollide.y); // armhole stays attached
    if (vfF > 0.0) {
      int vfBase = vfSide < 1.5 ? 2 : 0; // left sleeve vs right-arm capsules, and vice versa
      for (int it = 0; it < ${PASSES}; it++) {
        vec3 vfPrev = transformed;
        transformed = vfCapsule(transformed, vfBase, vfF);
        transformed = vfCapsule(transformed, vfBase + 1, vfF);
        transformed = vfHull(transformed, vfF);
        if (transformed == vfPrev) break;
      }
    }
  } else if ((vfSide < 0.5 || (vfSide > 2.5 && uLegwear > 0.5)) && aCollide.z < -0.05) {
    for (int it = 0; it < ${PASSES}; it++) {
      vec3 vfPrev = transformed;
      for (int c = 4; c < ${MAX_CAPS}; c++) transformed = vfCapsule(transformed, c, 1.0);
      if (transformed == vfPrev) break;
    }
  }
}
`;

export class RealGarment {
  readonly mesh: THREE.SkinnedMesh;
  readonly header: VfgHeader;
  private readonly data: VfgData;
  private readonly prep: Prepared;
  private readonly bones: THREE.Bone[];
  private readonly collide: boolean;
  private readonly uniforms = {
    uTorsoR: { value: new THREE.Matrix3() },
    uTorsoT: { value: new THREE.Vector3() },
    uTorsoS: { value: 1 },
    uHull: { value: Array.from({ length: HULL_N }, () => new THREE.Vector4(0, 0, 1, 1)) },
    uHullInfo: { value: new THREE.Vector4(0, 1, 2, 0) },
    uGirth: { value: new THREE.Vector2(1, 1) },
    uCaps: { value: Array.from({ length: MAX_CAPS * 2 }, () => new THREE.Vector4()) },
    uCollide: { value: new THREE.Vector2(0, MARGIN) },
    uLegwear: { value: 0 },
  };
  /** last frame's last collision frame (tests / diagnostics) */
  lastFrame: CollisionFrame | null = null;
  /** ms spent on the CPU (bone matrices + collision uniforms) last frame */
  lastMs = 0;
  private readonly mats: THREE.MeshPhysicalMaterial[];
  private readonly textures: THREE.Texture[] = [];
  private readonly sway: boolean;
  private disposed = false;
  // skirt pendulum state (tilt about torso-local X and Z)
  private tilt = new THREE.Vector2();
  private tiltVel = new THREE.Vector2();
  private lastPos: THREE.Vector3 | null = null;
  private lastVel = new THREE.Vector3();
  private readonly tiltQ = new THREE.Quaternion();
  private readonly matrices: THREE.Matrix4[] = BONES.map(() => new THREE.Matrix4());

  constructor(data: VfgData, color: string, original: boolean, opts: RealGarmentOptions = {}) {
    this.header = data.header;
    this.data = data;
    this.prep = prepare(data);
    this.sway = opts.sway ?? true;
    this.collide = opts.collide ?? true;
    const geo = new THREE.BufferGeometry();
    // static buffers: skinning + collision run on the GPU
    geo.setAttribute('position', new THREE.BufferAttribute(data.position, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(data.normal, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(data.uv, 2));
    geo.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(data.skinIndex, 4));
    geo.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(data.skinWeight, 4, true));
    const coll = new Float32Array(data.header.vertexCount * 3);
    for (let i = 0; i < data.header.vertexCount; i++) {
      coll[i * 3] = this.prep.side[i];
      coll[i * 3 + 1] = this.prep.armW[i];
      coll[i * 3 + 2] = this.prep.restY[i];
    }
    geo.setAttribute('aCollide', new THREE.BufferAttribute(coll, 3));
    geo.setIndex(new THREE.BufferAttribute(data.index, 1));
    for (const g of data.header.groups) geo.addGroup(g.start, g.count, g.material);
    const hull = data.header.hull;
    if (hull && hull.length === HULL_N) {
      hull.forEach((h, i) => this.uniforms.uHull.value[i].set(h[0], h[1], h[2], h[3]));
      this.uniforms.uHullInfo.value.set(hull[0][0], hull[1][0] - hull[0][0], HULL_N, 1);
    }
    this.uniforms.uCollide.value.x = this.collide ? 1 : 0;
    this.uniforms.uLegwear.value = data.header.legwear ? 1 : 0;

    this.mats = data.header.materials.map(
      (m) =>
        new THREE.MeshPhysicalMaterial({
          name: m.name,
          color: new THREE.Color(m.color),
          roughness: m.roughness,
          metalness: m.metalness,
          sheen: m.sheen,
          sheenRoughness: 0.6,
          sheenColor: new THREE.Color(0xffffff),
          side: THREE.DoubleSide,
        })
    );
    for (const m of this.mats) {
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, this.uniforms); // shared objects: one update per frame
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\n${GLSL_DECL}`)
          .replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${GLSL_APPLY}`);
      };
      m.customProgramCacheKey = () => 'vfit-collide-v3';
    }
    this.bones = BONES.map(() => {
      const b = new THREE.Bone();
      b.matrixAutoUpdate = false; // matrices are written directly each frame
      b.matrixWorldAutoUpdate = false;
      return b;
    });
    this.mesh = new THREE.SkinnedMesh(geo, this.mats);
    this.mesh.bind(new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    this.mesh.frustumCulled = false; // vertices move on the GPU
    // a coloured map is the original colourway as it is; only luminance tiles are tinted
    this.tiled = !!opts.tile && !opts.tile.colored;
    this.setColor(color, original);
    if (opts.tile) this.loadTile(opts.tile);
  }

  /** Original swatch → dataset colours; other swatches recolour the main fabric. */
  setColor(hex: string, original: boolean) {
    this.header.materials.forEach((m, i) => {
      // a tiled fabric is luminance only: always tinted by the swatch (decided
      // by the option, not by the texture, which arrives asynchronously)
      const tinted = m.main && (!original || this.tiled);
      this.mats[i].color.set(tinted ? hex : m.color);
    });
  }
  private tiled = false;

  update(p: RigPose, fit: BodyFit, dt = 0) {
    const t0 = performance.now();
    this.updateSway(p, dt);
    computeBoneMatrices(this.header.rest, p, fit, this.matrices, this.tiltQ);
    this.matrices.forEach((m, i) => this.bones[i].matrixWorld.copy(m));
    if (this.collide) this.updateCollisionUniforms(p, fit);
    this.lastMs = performance.now() - t0;
  }

  private updateCollisionUniforms(p: RigPose, fit: BodyFit) {
    const f = buildCollisionFrame(this.data, p, fit);
    this.lastFrame = f;
    const u = this.uniforms;
    const g = garmentGirth(this.header.rest, fit);
    u.uTorsoR.value.setFromMatrix4(_m4.makeRotationFromQuaternion(p.torsoQuat));
    u.uTorsoT.value.copy(p.torsoPos);
    u.uTorsoS.value = p.scale;
    u.uGirth.value.set(g.hip, g.shoulder);
    // slots: 0-1 left arm, 2-3 right arm, 4-7 legs (missing ones disabled)
    const put = (slot: number, caps: Float64Array, c: number) => {
      const a = u.uCaps.value[slot * 2];
      const b = u.uCaps.value[slot * 2 + 1];
      if (c * 7 >= caps.length) {
        b.w = 0;
        return;
      }
      const q = c * 7;
      a.set(caps[q], caps[q + 1], caps[q + 2], caps[q + 6]);
      b.set(caps[q + 3], caps[q + 4], caps[q + 5], 1);
    };
    put(0, f.otherArm[2], 0); // left-arm capsules
    put(1, f.otherArm[2], 1);
    put(2, f.otherArm[1], 0); // right-arm capsules
    put(3, f.otherArm[1], 1);
    for (let c = 0; c < 4; c++) put(4 + c, f.legCaps, c);
  }

  /**
   * CPU reference of what the GPU draws (same bone matrices, same collision
   * maths) — used by tests; not called per frame.
   */
  cpuPositions(p: RigPose, fit: BodyFit) {
    const mats = computeBoneMatrices(this.header.rest, p, fit, BONES.map(() => new THREE.Matrix4()), this.tiltQ);
    const pos = new Float32Array(this.data.position.length);
    const nor = new Float32Array(this.data.normal.length);
    deformGarment(this.data, this.prep, mats, p, fit, pos, nor, this.collide);
    return pos;
  }

  /** Damped pendulum driven by the hips' acceleration (torso frame). */
  private updateSway(p: RigPose, dt: number) {
    if (!this.sway || !(dt > 0) || dt > 0.25 || !this.lastPos) {
      this.lastPos = p.torsoPos.clone();
      this.lastVel.set(0, 0, 0);
      this.tilt.set(0, 0);
      this.tiltVel.set(0, 0);
      this.tiltQ.identity();
      return;
    }
    const vel = _v.subVectors(p.torsoPos, this.lastPos).divideScalar(dt * p.scale); // torso units / s
    const acc = _a.subVectors(vel, this.lastVel).divideScalar(dt);
    this.lastVel.copy(vel);
    this.lastPos.copy(p.torsoPos);
    acc.applyQuaternion(_q.copy(p.torsoQuat).invert()); // into the torso frame
    // hips accelerate +x → hem lags → tilt about z by +; +z → tilt about x by −
    const fx = -SKIRT_K * this.tilt.x - SKIRT_C * this.tiltVel.x - SKIRT_GAIN * acc.z;
    const fz = -SKIRT_K * this.tilt.y - SKIRT_C * this.tiltVel.y + SKIRT_GAIN * acc.x;
    this.tiltVel.x += fx * dt;
    this.tiltVel.y += fz * dt;
    this.tilt.x = THREE.MathUtils.clamp(this.tilt.x + this.tiltVel.x * dt, -SKIRT_MAX, SKIRT_MAX);
    this.tilt.y = THREE.MathUtils.clamp(this.tilt.y + this.tiltVel.y * dt, -SKIRT_MAX, SKIRT_MAX);
    this.tiltQ.setFromEuler(new THREE.Euler(this.tilt.x, 0, this.tilt.y));
  }

  /** current skirt tilt in radians (tests) */
  get skirtTilt() {
    return Math.hypot(this.tilt.x, this.tilt.y);
  }

  private loadTile(tile: NonNullable<RealGarmentOptions['tile']>) {
    if (typeof document === 'undefined') return;
    const loader = new THREE.TextureLoader();
    const main = this.header.materials.map((m, i) => (m.main ? this.mats[i] : null)).filter(Boolean) as THREE.MeshPhysicalMaterial[];
    const prep = (t: THREE.Texture) => {
      if (this.disposed) {
        t.dispose();
        return false;
      }
      t.wrapS = t.wrapT = tile.colored ? THREE.RepeatWrapping : THREE.MirroredRepeatWrapping;
      if (tile.colored) t.flipY = false; // built from a GLB: glTF UVs
      t.repeat.set(tile.repeat, tile.repeat);
      this.textures.push(t);
      return true;
    };
    loader.load(tile.map, (t) => {
      if (!prep(t)) return;
      t.colorSpace = THREE.SRGBColorSpace;
      for (const m of main) {
        m.map = t;
        if (tile.colored) m.alphaTest = 0.5; // cut-outs (zip pulls)
        if (tile.roughness !== undefined) m.roughness = tile.roughness;
        m.needsUpdate = true;
      }
    });
    if (tile.normal) {
      loader.load(tile.normal, (t) => {
        if (!prep(t)) return;
        for (const m of main) {
          m.normalMap = t;
          m.needsUpdate = true;
        }
      });
    }
  }

  dispose() {
    this.disposed = true;
    this.mesh.geometry.dispose();
    this.mats.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.mesh.skeleton.dispose();
  }
}

/** Fetch + parse a live garment (browser). */
export async function loadRealGarment(url: string, signal?: AbortSignal): Promise<VfgData> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return parseVfg(await res.arrayBuffer());
}
