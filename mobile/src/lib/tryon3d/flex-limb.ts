/* ==========================================================================
   V-FIT — Skinned limb tube
   One continuous tube bound to a 2-bone chain (shoulder→elbow→wrist or
   hip→knee→ankle). Ring centres follow the bones; around the middle joint
   the centreline is a quadratic Bézier, so the elbow / knee bends smoothly
   instead of breaking into two rigid cylinders. Ring radius never depends on
   bone length, so the cloth does not squash when the limb is foreshortened.
   Pure geometry (only depends on three) so it can be tested in Node.
   ========================================================================== */

import * as THREE from 'three';

const RADIAL = 24;
const RINGS_PER_BONE = 12;
/** fraction of the shorter bone used for the joint bend */
const BEND_WINDOW = 0.35;

export class FlexLimb {
  readonly geometry = new THREE.BufferGeometry();
  private readonly pos: Float32Array;
  private readonly rings = RINGS_PER_BONE * 2 + 1;
  private readonly d1 = new THREE.Vector3();
  private readonly d2 = new THREE.Vector3();
  private readonly start = new THREE.Vector3();
  private readonly end = new THREE.Vector3();
  private readonly pm = new THREE.Vector3();
  private readonly pp = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly t = new THREE.Vector3();
  private readonly n = new THREE.Vector3();
  private readonly bn = new THREE.Vector3();

  /**
   * @param radii   tube radius at [start, middle joint, end] (torso units)
   * @param endFrac how far along the second bone the tube ends (cuffs)
   * @param overlap how far the tube starts *behind* the first joint, so it
   *                sinks into the torso / shoulder and never shows a gap
   */
  private readonly radii: [number, number, number];
  private readonly endFrac: number;
  private readonly overlap: number;

  constructor(radii: [number, number, number], endFrac = 1, overlap = 0) {
    this.radii = radii;
    this.endFrac = endFrac;
    this.overlap = overlap;
    this.pos = new Float32Array(this.rings * RADIAL * 3);
    const idx: number[] = [];
    for (let i = 0; i < this.rings - 1; i++) {
      for (let j = 0; j < RADIAL; j++) {
        const a = i * RADIAL + j;
        const b = i * RADIAL + ((j + 1) % RADIAL);
        const c = a + RADIAL;
        const d = b + RADIAL;
        idx.push(a, b, c, b, d, c);
      }
    }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    // fixed UVs (around × along) so fabric reliefs / textures show on sleeves
    // and legs too; they don't change when the tube bends
    const uv = new Float32Array(this.rings * RADIAL * 2);
    for (let i = 0; i < this.rings; i++) {
      for (let j = 0; j < RADIAL; j++) {
        const o = (i * RADIAL + j) * 2;
        uv[o] = (j / RADIAL) * 4;
        uv[o + 1] = (i / (this.rings - 1)) * 8;
      }
    }
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geometry.setIndex(idx);
  }

  /** Re-skin the tube onto joints a→b→c. Returns false if the chain is degenerate. */
  update(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, scale: number): boolean {
    this.d1.subVectors(b, a);
    this.d2.subVectors(c, b).multiplyScalar(this.endFrac);
    let L1 = this.d1.length();
    const L2 = this.d2.length();
    if (L1 + L2 < 1e-6 || !Number.isFinite(L1 + L2)) return false;
    if (L1 > 1e-6) this.d1.divideScalar(L1);
    if (L2 > 1e-6) this.d2.divideScalar(L2);
    if (L1 <= 1e-6) this.d1.copy(this.d2);
    if (L2 <= 1e-6) this.d2.copy(this.d1);

    const ov = this.overlap * scale;
    this.start.copy(a).addScaledVector(this.d1, -ov);
    L1 += ov;
    this.end.copy(b).addScaledVector(this.d2, L2);

    const w = BEND_WINDOW * Math.min(L1, L2);
    this.pm.copy(b).addScaledVector(this.d1, -w);
    this.pp.copy(b).addScaledVector(this.d2, w);

    let haveFrame = false;
    for (let i = 0; i < this.rings; i++) {
      const onFirst = i <= RINGS_PER_BONE;
      const f = onFirst ? i / RINGS_PER_BONE : (i - RINGS_PER_BONE) / RINGS_PER_BONE;
      const s = onFirst ? f * L1 : L1 + f * L2; // arc position along the chain

      // ── centre + tangent ───────────────────────────────────────────────────
      if (w > 1e-6 && s > L1 - w && s < L1 + w) {
        const u = (s - (L1 - w)) / (2 * w);
        const k0 = (1 - u) * (1 - u);
        const k1 = 2 * u * (1 - u);
        const k2 = u * u;
        this.c.set(
          k0 * this.pm.x + k1 * b.x + k2 * this.pp.x,
          k0 * this.pm.y + k1 * b.y + k2 * this.pp.y,
          k0 * this.pm.z + k1 * b.z + k2 * this.pp.z
        );
        this.t.copy(this.d1).multiplyScalar(1 - u).addScaledVector(this.d2, u);
        if (this.t.lengthSq() < 1e-8) this.t.copy(this.d2); // fully folded joint
        this.t.normalize();
      } else if (onFirst) {
        this.c.copy(this.start).addScaledVector(this.d1, s);
        this.t.copy(this.d1);
      } else {
        this.c.copy(b).addScaledVector(this.d2, s - L1);
        this.t.copy(this.d2);
      }

      // ── frame: parallel transport keeps rings from twisting / flipping ─────
      if (haveFrame) this.n.addScaledVector(this.t, -this.n.dot(this.t));
      if (!haveFrame || this.n.lengthSq() < 1e-8) {
        this.n.set(0, 0, 1);
        if (Math.abs(this.t.z) > 0.9) this.n.set(1, 0, 0);
        this.n.addScaledVector(this.t, -this.n.dot(this.t));
        haveFrame = true;
      }
      this.n.normalize();
      this.bn.crossVectors(this.t, this.n);

      // ── radius ─────────────────────────────────────────────────────────────
      const [r0, r1, r2] = this.radii;
      const r = (onFirst ? r0 + (r1 - r0) * f : r1 + (r2 - r1) * f) * scale;

      for (let j = 0; j < RADIAL; j++) {
        const th = (j / RADIAL) * Math.PI * 2;
        const cs = Math.cos(th) * r;
        const sn = Math.sin(th) * r;
        const o = (i * RADIAL + j) * 3;
        this.pos[o] = this.c.x + this.n.x * cs + this.bn.x * sn;
        this.pos[o + 1] = this.c.y + this.n.y * cs + this.bn.y * sn;
        this.pos[o + 2] = this.c.z + this.n.z * cs + this.bn.z * sn;
      }
    }

    const attr = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
    return true;
  }

  /** test helper: ring i's vertex j */
  vertex(i: number, j: number, out = new THREE.Vector3()) {
    const o = (i * RADIAL + j) * 3;
    return out.set(this.pos[o], this.pos[o + 1], this.pos[o + 2]);
  }

  get ringCount() {
    return this.rings;
  }

  get radial() {
    return RADIAL;
  }
}
