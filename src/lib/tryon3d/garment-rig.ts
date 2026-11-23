/* ==========================================================================
   V-FIT — Procedural 3D garment rig (three.js)

   Builds a real 3D mesh (front / back / sides all modelled) for each garment
   kind and drives it from a RigPose:
     • the torso shell is attached to a torso transform (yaw/roll/scale)
     • sleeves and legs are tapered tubes stretched between joints
   The same rig is used by the webcam overlay (live pose) and by the product
   card viewer (canonical pose on a mannequin).

   Units: "torso units" (shoulder-mid → hip-mid = 1). Torso-local frame:
   +Y up, +Z front, +X = the wearer's left. Origin = hip-mid.
   ========================================================================== */

import * as THREE from 'three';
import type { GarmentSpec } from './garment-spec';

// ─── Pose types ───────────────────────────────────────────────────────────────

export type JointName =
  | 'shoulderL' | 'shoulderR'
  | 'elbowL' | 'elbowR'
  | 'wristL' | 'wristR'
  | 'hipL' | 'hipR'
  | 'kneeL' | 'kneeR'
  | 'ankleL' | 'ankleR';

export type Joints = Record<JointName, THREE.Vector3>;

export interface RigPose {
  /** world size of one torso unit (px in the webcam overlay, 1 in the viewer) */
  scale: number;
  /** horizontal girth multiplier fitted to the user's shoulder width */
  widthScale: number;
  torsoPos: THREE.Vector3;
  torsoQuat: THREE.Quaternion;
  joints: Joints;
}

export function canonicalPose(): RigPose {
  const v = (x: number, y: number) => new THREE.Vector3(x, y, 0);
  return {
    scale: 1,
    widthScale: 1,
    torsoPos: v(0, 0),
    torsoQuat: new THREE.Quaternion(),
    joints: {
      shoulderL: v(0.44, 1), shoulderR: v(-0.44, 1),
      elbowL: v(0.65, 0.43), elbowR: v(-0.65, 0.43),
      wristL: v(0.77, -0.05), wristR: v(-0.77, -0.05),
      hipL: v(0.2, 0), hipR: v(-0.2, 0),
      kneeL: v(0.23, -0.9), kneeR: v(-0.23, -0.9),
      ankleL: v(0.25, -1.76), ankleR: v(-0.25, -1.76),
    },
  };
}

// ─── Ring-stack geometry ──────────────────────────────────────────────────────

const SEGS = 56;
const Y_AXIS = new THREE.Vector3(0, 1, 0);

interface Ring {
  y: number;
  /** half-width (x) */
  a: number;
  /** half-depth (z) */
  b: number;
  /** lowers the front-centre of the ring (necklines) */
  dyFront?: number;
  /** lowers the back-centre of the ring */
  dyBack?: number;
}

/** φ = 0 is the FRONT centre (+Z). */
function ringPoint(r: Ring, phi: number): THREE.Vector3 {
  const front = Math.max(0, Math.cos(phi));
  const back = Math.max(0, -Math.cos(phi));
  const y = r.y - (r.dyFront ?? 0) * front * front - (r.dyBack ?? 0) * back * back;
  return new THREE.Vector3(r.a * Math.sin(phi), y, r.b * Math.cos(phi));
}

/** Open tube through a list of rings (top → bottom). Seam sits at the back. */
function ringStack(rings: Ring[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let vAcc = 0;

  rings.forEach((ring, i) => {
    if (i > 0) vAcc += Math.abs(rings[i - 1].y - ring.y) + 0.02;
    for (let j = 0; j < SEGS; j++) {
      const phi = (j / SEGS) * Math.PI * 2 + Math.PI;
      const p = ringPoint(ring, phi);
      pos.push(p.x, p.y, p.z);
      uv.push((j / SEGS) * 14, vAcc * 14);
    }
  });

  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < SEGS; j++) {
      const a = i * SEGS + j;
      const b = i * SEGS + ((j + 1) % SEGS);
      const c = (i + 1) * SEGS + j;
      const d = (i + 1) * SEGS + ((j + 1) % SEGS);
      idx.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Linear interpolation of the half-width / half-depth at height y. */
function profileAt(rings: Ring[], y: number): { a: number; b: number } {
  if (y >= rings[0].y) return { a: rings[0].a, b: rings[0].b };
  for (let i = 0; i < rings.length - 1; i++) {
    const hi = rings[i];
    const lo = rings[i + 1];
    if (y <= hi.y && y >= lo.y) {
      const t = (hi.y - y) / Math.max(1e-6, hi.y - lo.y);
      return { a: hi.a + (lo.a - hi.a) * t, b: hi.b + (lo.b - hi.b) * t };
    }
  }
  const last = rings[rings.length - 1];
  return { a: last.a, b: last.b };
}

/** A decal that hugs the front (side = 1) or back (side = -1) surface. */
function surfacePatch(
  rings: Ring[],
  map: (u: number, v: number) => [number, number],
  side: 1 | -1,
  offset = 0.012,
  nu = 6,
  nv = 8
): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let iu = 0; iu <= nu; iu++) {
    for (let iv = 0; iv <= nv; iv++) {
      const [x, y] = map(iu / nu, iv / nv);
      const p = profileAt(rings, y);
      const z = p.b * Math.sqrt(Math.max(0, 1 - (x / p.a) * (x / p.a)));
      pos.push(x, y, side * (z + offset));
    }
  }
  for (let iu = 0; iu < nu; iu++) {
    for (let iv = 0; iv < nv; iv++) {
      const a = iu * (nv + 1) + iv;
      const b = a + 1;
      const c = a + (nv + 1);
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

const rect =
  (x0: number, x1: number, y0: number, y1: number) =>
  (u: number, v: number): [number, number] => [
    x0 + (x1 - x0) * u,
    y0 + (y1 - y0) * v,
  ];

const quad =
  (p00: [number, number], p10: [number, number], p11: [number, number], p01: [number, number]) =>
  (u: number, v: number): [number, number] => [
    (1 - u) * (1 - v) * p00[0] + u * (1 - v) * p10[0] + u * v * p11[0] + (1 - u) * v * p01[0],
    (1 - u) * (1 - v) * p00[1] + u * (1 - v) * p10[1] + u * v * p11[1] + (1 - u) * v * p01[1],
  ];

function ringTube(ring: Ring, radius: number, yOffset = 0): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < 40; i++) {
    const p = ringPoint(ring, (i / 40) * Math.PI * 2);
    p.y += yOffset;
    pts.push(p);
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 80, radius, 8, true);
}

// ─── Materials ────────────────────────────────────────────────────────────────

function makeWeaveTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 64; i += 2) {
      g.fillStyle = i % 4 === 0 ? '#9a9a9a' : '#707070';
      g.fillRect(i, 0, 1, 64);
      g.fillStyle = i % 4 === 0 ? '#707070' : '#9a9a9a';
      g.fillRect(0, i, 64, 1);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

const FINISH: Record<GarmentSpec['kind'], { roughness: number; metalness: number; bump: number }> = {
  blazer: { roughness: 0.85, metalness: 0, bump: 0.8 },
  overshirt: { roughness: 0.92, metalness: 0, bump: 0.9 },
  trousers: { roughness: 0.88, metalness: 0, bump: 0.6 },
  wideLeg: { roughness: 0.95, metalness: 0, bump: 0.9 },
  slipDress: { roughness: 0.4, metalness: 0.06, bump: 0.1 },
  wrapDress: { roughness: 0.7, metalness: 0, bump: 0.4 },
};

// ─── Rig ──────────────────────────────────────────────────────────────────────

interface Limb {
  mesh: THREE.Mesh;
  from: JointName;
  to: JointName;
  toFrac: number;
}
interface Cap {
  mesh: THREE.Mesh;
  joint: JointName;
}

export interface RigOptions {
  /** add a neutral mannequin under the garment (stand-alone viewer) */
  mannequin?: boolean;
}

export class GarmentRig {
  readonly root = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly limbs: Limb[] = [];
  private readonly caps: Cap[] = [];
  private readonly weave: THREE.CanvasTexture;
  private readonly fabric: THREE.MeshStandardMaterial;
  private readonly limbFabric: THREE.MeshStandardMaterial;
  private readonly trim: THREE.MeshStandardMaterial;
  private readonly light: THREE.MeshStandardMaterial;
  private readonly skin: THREE.MeshStandardMaterial;
  private readonly tmp = new THREE.Vector3();

  constructor(
    private readonly spec: GarmentSpec,
    color: string,
    opts: RigOptions = {}
  ) {
    this.root.add(this.torso);

    const finish = FINISH[spec.kind];
    this.weave = makeWeaveTexture();
    const base = {
      roughness: finish.roughness,
      metalness: finish.metalness,
      side: THREE.DoubleSide,
    };
    this.fabric = new THREE.MeshStandardMaterial({
      ...base,
      bumpMap: this.weave,
      bumpScale: finish.bump,
    });
    this.limbFabric = new THREE.MeshStandardMaterial(base);
    this.trim = new THREE.MeshStandardMaterial({ ...base, roughness: 0.8 });
    this.light = new THREE.MeshStandardMaterial({ ...base, roughness: 0.8 });
    this.skin = new THREE.MeshStandardMaterial({ color: '#d9d2c8', roughness: 0.8 });
    this.setColor(color);

    if (opts.mannequin) this.buildMannequin();

    switch (spec.kind) {
      case 'blazer':
        this.buildBlazer();
        break;
      case 'overshirt':
        this.buildOvershirt();
        break;
      case 'trousers':
        this.buildTrousers(false);
        break;
      case 'wideLeg':
        this.buildTrousers(true);
        break;
      case 'slipDress':
        this.buildDress(false);
        break;
      case 'wrapDress':
        this.buildDress(true);
        break;
    }

    this.setPose(canonicalPose());
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  setColor(hex: string) {
    const c = new THREE.Color(hex);
    this.fabric.color.copy(c);
    this.limbFabric.color.copy(c);
    this.trim.color.copy(c).lerp(new THREE.Color(0x000000), 0.28);
    this.light.color.copy(c).lerp(new THREE.Color(0xffffff), 0.14);
  }

  setPose(p: RigPose) {
    this.torso.position.copy(p.torsoPos);
    this.torso.quaternion.copy(p.torsoQuat);
    this.torso.scale.set(p.scale * p.widthScale, p.scale, p.scale * p.widthScale);

    for (const l of this.limbs) {
      const a = p.joints[l.from];
      const b = p.joints[l.to];
      this.tmp.subVectors(b, a).multiplyScalar(l.toFrac);
      const len = this.tmp.length();
      if (len < 1e-6) {
        l.mesh.visible = false;
        continue;
      }
      l.mesh.visible = true;
      l.mesh.position.copy(a);
      l.mesh.quaternion.setFromUnitVectors(Y_AXIS, this.tmp.normalize());
      l.mesh.scale.set(p.scale, len, p.scale);
    }
    for (const c of this.caps) {
      c.mesh.position.copy(p.joints[c.joint]);
      c.mesh.scale.setScalar(p.scale);
    }
  }

  dispose() {
    this.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    this.weave.dispose();
    [this.fabric, this.limbFabric, this.trim, this.light, this.skin].forEach((m) => m.dispose());
  }

  // ── Building blocks ─────────────────────────────────────────────────────────

  private add(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = this.torso) {
    const mesh = new THREE.Mesh(geo, mat);
    parent.add(mesh);
    return mesh;
  }

  private addLimb(
    mat: THREE.Material,
    from: JointName,
    to: JointName,
    rFrom: number,
    rTo: number,
    toFrac = 1
  ) {
    const geo = new THREE.CylinderGeometry(rTo, rFrom, 1, 28, 1, true);
    geo.translate(0, 0.5, 0);
    const mesh = this.add(geo, mat, this.root);
    this.limbs.push({ mesh, from, to, toFrac });
  }

  private addCap(mat: THREE.Material, joint: JointName, r: number) {
    const mesh = this.add(new THREE.SphereGeometry(r, 20, 14), mat, this.root);
    this.caps.push({ mesh, joint });
  }

  private addButton(x: number, y: number, rings: Ring[], radius = 0.02) {
    const p = profileAt(rings, y);
    const z = p.b * Math.sqrt(Math.max(0, 1 - (x / p.a) * (x / p.a)));
    const m = this.add(new THREE.SphereGeometry(radius, 12, 10), this.trim);
    m.position.set(x, y, z + 0.014);
    m.scale.z = 0.6;
  }

  private addSleeves(rShoulder: number, rElbow: number, rCuff: number, cuffFrac: number) {
    for (const s of ['L', 'R'] as const) {
      const sh = `shoulder${s}` as JointName;
      const el = `elbow${s}` as JointName;
      const wr = `wrist${s}` as JointName;
      this.addLimb(this.limbFabric, sh, el, rShoulder, rElbow);
      this.addLimb(this.limbFabric, el, wr, rElbow, rCuff, cuffFrac);
      this.addCap(this.limbFabric, sh, rShoulder);
      this.addCap(this.limbFabric, el, rElbow);
    }
  }

  private addLegs(rThigh: number, rKnee: number, rAnkle: number, mat: THREE.Material) {
    for (const s of ['L', 'R'] as const) {
      const hip = `hip${s}` as JointName;
      const knee = `knee${s}` as JointName;
      const ankle = `ankle${s}` as JointName;
      this.addLimb(mat, hip, knee, rThigh, rKnee);
      this.addLimb(mat, knee, ankle, rKnee, rAnkle, 1.03);
      this.addCap(mat, knee, rKnee);
    }
  }

  // ── Mannequin ───────────────────────────────────────────────────────────────

  private buildMannequin() {
    const rings: Ring[] = [
      { y: 1.02, a: 0.43, b: 0.17 },
      { y: 0.84, a: 0.4, b: 0.21 },
      { y: 0.6, a: 0.37, b: 0.22 },
      { y: 0.38, a: 0.31, b: 0.18 },
      { y: 0, a: 0.36, b: 0.21 },
      { y: -0.15, a: 0.35, b: 0.2 },
    ];
    this.add(ringStack(rings), this.skin);

    const head = this.add(new THREE.SphereGeometry(0.2, 28, 20), this.skin);
    head.position.set(0, 1.4, 0.01);
    head.scale.set(0.9, 1.1, 1);
    const neck = this.add(new THREE.CylinderGeometry(0.07, 0.085, 0.25, 16), this.skin);
    neck.position.set(0, 1.12, 0);

    for (const s of ['L', 'R'] as const) {
      const sh = `shoulder${s}` as JointName;
      const el = `elbow${s}` as JointName;
      const wr = `wrist${s}` as JointName;
      const hip = `hip${s}` as JointName;
      const knee = `knee${s}` as JointName;
      const ankle = `ankle${s}` as JointName;
      this.addLimb(this.skin, sh, el, 0.09, 0.07);
      this.addLimb(this.skin, el, wr, 0.07, 0.05);
      this.addCap(this.skin, sh, 0.09);
      this.addCap(this.skin, el, 0.07);
      this.addCap(this.skin, wr, 0.05);
      this.addLimb(this.skin, hip, knee, 0.17, 0.115);
      this.addLimb(this.skin, knee, ankle, 0.115, 0.075);
      this.addCap(this.skin, knee, 0.115);
      this.addCap(this.skin, ankle, 0.075);
    }
  }

  // ── Garments ────────────────────────────────────────────────────────────────

  private buildBlazer() {
    const e = this.spec.ease;
    const rings: Ring[] = [
      { y: 1.09, a: 0.17, b: 0.15, dyFront: 0.22 },
      { y: 1.0, a: 0.5 * e, b: 0.21 * e, dyFront: 0.14 },
      { y: 0.84, a: 0.47 * e, b: 0.26 * e },
      { y: 0.6, a: 0.45 * e, b: 0.275 * e },
      { y: 0.38, a: 0.4 * e, b: 0.245 * e },
      { y: 0.0, a: 0.43 * e, b: 0.265 * e },
      { y: -0.28, a: 0.44 * e, b: 0.265 * e },
    ];
    this.add(ringStack(rings), this.fabric);
    this.add(ringTube(rings[0], 0.04, 0.01), this.light); // collar
    this.addSleeves(0.165 * e, 0.125 * e, 0.105 * e, 0.78);

    for (const s of [1, -1] as const) {
      // lapels
      this.add(
        surfacePatch(
          rings,
          quad([s * 0.15, 1.0], [s * 0.27, 0.88], [s * 0.015, 0.5], [s * 0.015, 0.86]),
          1,
          0.014
        ),
        this.light
      );
      // flap pockets
      this.add(surfacePatch(rings, rect(s * 0.1, s * 0.32, 0.07, -0.01), 1, 0.01, 4, 2), this.trim);
    }
    this.addButton(0.0, 0.5, rings, 0.024);
    this.addButton(0.0, 0.3, rings, 0.024);
    // back centre seam
    this.add(surfacePatch(rings, rect(-0.006, 0.006, 1.0, -0.27), -1, 0.008, 1, 12), this.trim);
  }

  private buildOvershirt() {
    const e = this.spec.ease;
    const rings: Ring[] = [
      { y: 1.09, a: 0.18, b: 0.16, dyFront: 0.1 },
      { y: 1.0, a: 0.56 * e, b: 0.24 * e, dyFront: 0.06 },
      { y: 0.84, a: 0.54 * e, b: 0.31 * e },
      { y: 0.55, a: 0.53 * e, b: 0.32 * e },
      { y: 0.3, a: 0.52 * e, b: 0.31 * e },
      { y: 0.0, a: 0.52 * e, b: 0.31 * e },
      { y: -0.3, a: 0.52 * e, b: 0.31 * e },
    ];
    this.add(ringStack(rings), this.fabric);
    this.add(ringTube(rings[0], 0.035, 0.015), this.fabric); // collar
    this.addSleeves(0.19 * e, 0.16 * e, 0.15 * e, 0.72);

    // placket + buttons
    this.add(surfacePatch(rings, rect(-0.045, 0.045, 0.93, -0.29), 1, 0.01, 2, 12), this.trim);
    [0.78, 0.56, 0.34, 0.12, -0.1].forEach((y) => this.addButton(0, y, rings, 0.02));
    // chest pockets
    for (const s of [1, -1] as const) {
      this.add(surfacePatch(rings, rect(s * 0.14, s * 0.34, 0.62, 0.4), 1, 0.01, 4, 4), this.trim);
    }
    this.add(surfacePatch(rings, rect(-0.006, 0.006, 1.0, -0.29), -1, 0.008, 1, 12), this.trim);
  }

  private buildTrousers(wide: boolean) {
    const e = this.spec.ease;
    const rings: Ring[] = [
      { y: 0.25, a: 0.385 * e, b: 0.235 * e },
      { y: 0.15, a: 0.395 * e, b: 0.24 * e },
      { y: 0.0, a: 0.435 * e, b: 0.265 * e },
      { y: -0.28, a: 0.42 * e, b: 0.255 * e },
    ];
    this.add(ringStack(rings), this.fabric);
    // waistband
    this.add(
      ringStack([
        { y: 0.255, a: 0.39 * e, b: 0.24 * e },
        { y: 0.14, a: 0.4 * e, b: 0.245 * e },
      ]),
      this.trim
    );

    if (wide) this.addLegs(0.25 * e, 0.27 * e, 0.34 * e, this.limbFabric);
    else this.addLegs(0.22 * e, 0.17 * e, 0.14 * e, this.limbFabric);

    // fly + button + back pockets
    this.add(surfacePatch(rings, rect(-0.012, 0.012, 0.24, -0.15), 1, 0.008, 1, 8), this.trim);
    this.addButton(0, 0.2, rings, 0.022);
    for (const s of [1, -1] as const) {
      this.add(surfacePatch(rings, rect(s * 0.07, s * 0.27, 0.06, -0.12), -1, 0.01, 4, 3), this.trim);
    }
  }

  private buildDress(wrap: boolean) {
    const e = this.spec.ease;
    const bodice: Ring[] = wrap
      ? [
          { y: 0.92, a: 0.38 * e, b: 0.21 * e, dyFront: 0.14, dyBack: 0.04 },
          { y: 0.7, a: 0.42 * e, b: 0.26 * e },
          { y: 0.4, a: 0.355 * e, b: 0.215 * e },
          { y: 0.0, a: 0.44 * e, b: 0.27 * e },
        ]
      : [
          { y: 0.82, a: 0.4 * e, b: 0.215 * e, dyFront: 0.06, dyBack: 0.12 },
          { y: 0.7, a: 0.425 * e, b: 0.255 * e },
          { y: 0.38, a: 0.36 * e, b: 0.22 * e },
          { y: 0.0, a: 0.44 * e, b: 0.265 * e },
        ];
    const skirt: Ring[] = wrap
      ? [
          { y: -0.5, a: 0.5 * e, b: 0.32 * e },
          { y: -0.85, a: 0.56 * e, b: 0.4 * e },
          { y: -1.15, a: 0.61 * e, b: 0.46 * e },
        ]
      : [
          { y: -0.55, a: 0.52 * e, b: 0.34 * e },
          { y: -1.05, a: 0.6 * e, b: 0.43 * e },
          { y: -1.6, a: 0.7 * e, b: 0.53 * e },
        ];
    const rings = [...bodice, ...skirt];
    this.add(ringStack(rings), this.fabric);

    // straps
    const strapR = wrap ? 0.04 : 0.012;
    for (const s of [1, -1] as const) {
      const top = bodice[0];
      const front = ringPoint(top, 0).setX(s * 0.2);
      const back = ringPoint(top, Math.PI).setX(s * 0.2);
      const over = new THREE.Vector3(s * 0.2, 1.02, 0);
      const curve = new THREE.CatmullRomCurve3([front.clone().setZ(front.z * 0.9), over, back.clone().setZ(back.z * 0.9)]);
      this.add(new THREE.TubeGeometry(curve, 24, strapR, 8, false), this.trim);
    }

    if (wrap) {
      // wrap-over flap + sash + bow
      this.add(
        surfacePatch(rings, quad([-0.2, 0.8], [0.02, 0.8], [0.24, 0.42], [0.02, 0.4]), 1, 0.014),
        this.trim
      );
      this.add(ringTube({ y: 0.4, a: 0.36 * e, b: 0.22 * e }, 0.022, 0), this.trim);
      const bow = this.add(new THREE.BoxGeometry(0.1, 0.05, 0.03), this.trim);
      bow.position.set(0.2, 0.38, 0.235 * e);
      bow.rotation.z = 0.4;
      const bow2 = this.add(new THREE.BoxGeometry(0.1, 0.05, 0.03), this.trim);
      bow2.position.set(0.28, 0.35, 0.225 * e);
      bow2.rotation.z = -0.4;
    }
  }
}

