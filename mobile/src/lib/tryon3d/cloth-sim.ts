/* ==========================================================================
   V-FIT — Hybrid cloth (rig first, light simulation second)

   The rig (torso transform + BodyFit + FlexLimb) stays the main deformation.
   Only loose parts — a skirt, a jacket / shirt hem — get a small Verlet
   particle grid on top. Each particle is pulled back to its rigged position
   by a spring (stiff near the waist, looser at the hem), so the cloth can
   swing and lag when the body moves but always returns to the rigged shape.
   The resulting offsets are interpolated onto the real mesh vertices.

   Collision is against a simple body proxy: a hip/thigh ellipse in the
   torso frame plus one capsule per leg bone.

   Pure geometry (three only) so it can be tested / benchmarked in Node.
   ========================================================================== */

import * as THREE from 'three';
import { girthAt } from './body-fit';
import type { BodyFit } from './body-fit';

export type ClothQuality = 'low' | 'medium' | 'high';

export interface ClothSettings {
  /** particles per ring; must divide the mesh's 56 ring segments */
  cols: number;
  /** constraint / collision passes per sub-step */
  iterations: number;
  /** extra rings inserted between the simulated rings */
  subdiv: number;
}

export interface QualityPreset {
  /** null = rigging only (no simulation) */
  cloth: ClothSettings | null;
  antialias: boolean;
  /** overlay render resolution relative to the video (GPU fill rate) */
  renderScale: number;
}

// MediaPipe runs on every frame at every level: skipping frames breaks its
// frame-to-frame tracking, and measured slower (≈25 vs 17 ms per inference).
export const QUALITY_PRESETS: Record<ClothQuality, QualityPreset> = {
  low: { cloth: null, antialias: false, renderScale: 0.6 },
  medium: { cloth: { cols: 28, iterations: 2, subdiv: 1 }, antialias: true, renderScale: 0.85 },
  high: { cloth: { cols: 56, iterations: 4, subdiv: 2 }, antialias: true, renderScale: 1 },
};

export interface DeviceHints {
  /** WebGL UNMASKED_RENDERER string ('' if unknown) */
  gpu: string;
  cores?: number;
  /** navigator.deviceMemory (GB, Chrome only) */
  memoryGB?: number;
}

/** Starting quality from what the device reports; runtime FPS can still lower it. */
export function pickQuality(h: DeviceHints): ClothQuality {
  const gpu = h.gpu.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(gpu)) return 'low';
  if ((h.cores ?? 8) < 4 || (h.memoryGB ?? 8) <= 2) return 'low';
  if (/nvidia|geforce|rtx|gtx|radeon rx|radeon pro|apple m\d/.test(gpu)) return 'high';
  if (/intel.*(uhd|hd graphics)|mali|adreno|powervr/.test(gpu)) return 'low';
  return 'medium';
}

/**
 * Auto mode steps quality DOWN (never up, so it can't oscillate) when the
 * per-frame work no longer fits a 30 FPS budget. Work time is used instead of
 * raw FPS because a webcam in dim light delivers only 15 FPS by itself.
 */
export function shouldDowngrade(workMsAvg: number, fps: number): boolean {
  return workMsAvg > 28 || (fps > 0 && fps < 20 && workMsAvg > 16);
}

export const LOWER_QUALITY: Record<ClothQuality, ClothQuality | null> = {
  high: 'medium',
  medium: 'low',
  low: null,
};

/** hard cap on simulated points, whatever the garment / quality */
export const MAX_PARTICLES = 512;
const MESH_SEGS = 56;

// physics, in torso units (shoulder→hip = 1 ≈ 0.5 m) and seconds
const GRAVITY = 20;
const DAMPING = 0.9;
const STEP = 1 / 60;
const MAX_SUBSTEPS = 3;
/** shape spring per sub-step: waist row → hem row */
const STIFF_TOP = 0.35;
const STIFF_HEM = 0.1;
/** max distance a particle may drift from its rigged spot */
const MAX_DEV = 0.35;
/** body proxy (mannequin proportions, slightly inflated) */
const HIP_A = 0.37;
const HIP_B = 0.22;
const HIP_PROXY_BOTTOM = -0.5;
const THIGH_R = 0.17;
const SHIN_R = 0.115;
const PROXY_MARGIN = 1.05;

export interface SimRing {
  y: number;
  a: number;
  b: number;
}

export interface BodyProxy {
  /** torso transform (local → world): world = pos + quat · (local · scale) */
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: number;
  fit: BodyFit;
  /** hip, knee, ankle per leg, world space */
  legs: [THREE.Vector3, THREE.Vector3, THREE.Vector3][];
}

/** Vertex → 4 grid nodes + bilinear weights. */
export interface Binding {
  vertex: Uint32Array;
  nodes: Uint16Array; // 4 per bound vertex
  weights: Float32Array; // 4 per bound vertex
}

/** Inserts `n` linearly interpolated rings between consecutive rings (shape unchanged). */
export function subdivideRings<R extends SimRing>(rings: R[], n: number): R[] {
  if (n <= 0) return rings;
  const out: R[] = [];
  rings.forEach((r, i) => {
    out.push(r);
    const next = rings[i + 1];
    if (!next) return;
    for (let k = 1; k <= n; k++) {
      const t = k / (n + 1);
      // necklines (dyFront/dyBack) only exist on top rings → not copied
      out.push({
        y: r.y + (next.y - r.y) * t,
        a: r.a + (next.a - r.a) * t,
        b: r.b + (next.b - r.b) * t,
      } as R);
    }
  });
  return out;
}

/** Largest divisor of the mesh ring that keeps rows × cols under MAX_PARTICLES. */
export function capCols(rows: number, cols: number): number {
  let c = cols;
  while (c > 4 && (rows * c > MAX_PARTICLES || MESH_SEGS % c !== 0)) c--;
  return c;
}

export class ClothSim {
  readonly rows: number;
  readonly cols: number;
  readonly count: number;
  private readonly iterations: number;
  private readonly rings: SimRing[];
  private readonly restLocal: Float32Array;
  private readonly fitted: Float32Array;
  private readonly target: Float32Array;
  private readonly pos: Float32Array;
  private readonly prev: Float32Array;
  /** fitted-torso-local offset from the rigged position (what the mesh gets) */
  readonly disp: Float32Array;
  private ready = false;
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly invQ = new THREE.Quaternion();

  /** rings top → bottom; the first ring is pinned to the rig (waist / hip seam). */
  constructor(rings: SimRing[], cols: number, iterations: number) {
    this.rings = rings;
    this.rows = rings.length;
    this.cols = capCols(this.rows, cols);
    this.count = this.rows * this.cols;
    this.iterations = iterations;
    const n = this.count * 3;
    this.restLocal = new Float32Array(n);
    this.fitted = new Float32Array(n);
    this.target = new Float32Array(n);
    this.pos = new Float32Array(n);
    this.prev = new Float32Array(n);
    this.disp = new Float32Array(n);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        // same angle convention as the garment ring mesh (seam at the back)
        const phi = (c / this.cols) * Math.PI * 2 + Math.PI;
        const o = (r * this.cols + c) * 3;
        this.restLocal[o] = rings[r].a * Math.sin(phi);
        this.restLocal[o + 1] = rings[r].y;
        this.restLocal[o + 2] = rings[r].b * Math.cos(phi);
      }
    }
  }

  /** Bind torso-local (un-fitted) vertices that sit inside the simulated band. */
  bind(rest: ArrayLike<number>): Binding | null {
    const top = this.rings[0].y + 1e-6;
    const vs: number[] = [];
    const ns: number[] = [];
    const ws: number[] = [];
    for (let i = 0; i < rest.length / 3; i++) {
      const x = rest[i * 3];
      const y = rest[i * 3 + 1];
      const z = rest[i * 3 + 2];
      if (y > top) continue;
      let u = (Math.atan2(x, z) - Math.PI) / (Math.PI * 2);
      u = (u - Math.floor(u)) * this.cols;
      const c0 = Math.floor(u) % this.cols;
      const c1 = (c0 + 1) % this.cols;
      const tu = u - Math.floor(u);
      let r0 = this.rows - 2;
      let tv = 1;
      for (let r = 0; r < this.rows - 1; r++) {
        if (y >= this.rings[r + 1].y) {
          r0 = r;
          tv = (this.rings[r].y - y) / Math.max(1e-6, this.rings[r].y - this.rings[r + 1].y);
          break;
        }
      }
      tv = Math.min(1, Math.max(0, tv));
      const r1 = r0 + 1;
      vs.push(i);
      ns.push(r0 * this.cols + c0, r0 * this.cols + c1, r1 * this.cols + c0, r1 * this.cols + c1);
      ws.push((1 - tu) * (1 - tv), tu * (1 - tv), (1 - tu) * tv, tu * tv);
    }
    if (!vs.length) return null;
    return { vertex: Uint32Array.from(vs), nodes: Uint16Array.from(ns), weights: Float32Array.from(ws) };
  }

  /** Adds the simulated offsets onto already-fitted positions. */
  apply(b: Binding, out: { [i: number]: number }) {
    const d = this.disp;
    for (let k = 0; k < b.vertex.length; k++) {
      const o = b.vertex[k] * 3;
      let dx = 0;
      let dy = 0;
      let dz = 0;
      for (let j = 0; j < 4; j++) {
        const n = b.nodes[k * 4 + j] * 3;
        const wt = b.weights[k * 4 + j];
        dx += d[n] * wt;
        dy += d[n + 1] * wt;
        dz += d[n + 2] * wt;
      }
      out[o] += dx;
      out[o + 1] += dy;
      out[o + 2] += dz;
    }
  }

  /** Advance by dt seconds. dt ≤ 0 or a long gap (tracking lost) snaps to the rig. */
  step(body: BodyProxy, dt: number) {
    this.updateTargets(body);
    if (!this.ready || !(dt > 0) || dt > 0.25) {
      this.pos.set(this.target);
      this.prev.set(this.target);
      this.disp.fill(0);
      this.ready = true;
      return;
    }
    const subs = Math.min(MAX_SUBSTEPS, Math.max(1, Math.round(dt / STEP)));
    const h = dt / subs;
    const g = GRAVITY * body.scale * h * h;
    const { pos, prev, target, cols } = this;

    for (let s = 0; s < subs; s++) {
      for (let i = 0; i < this.count; i++) {
        const o = i * 3;
        const row = Math.floor(i / cols);
        if (row === 0) {
          // pinned to the rig at the waist seam
          pos[o] = prev[o] = target[o];
          pos[o + 1] = prev[o + 1] = target[o + 1];
          pos[o + 2] = prev[o + 2] = target[o + 2];
          continue;
        }
        const f = row / (this.rows - 1);
        const k = STIFF_TOP + (STIFF_HEM - STIFF_TOP) * f;
        for (let a = 0; a < 3; a++) {
          const p = pos[o + a];
          const vel = (p - prev[o + a]) * DAMPING;
          prev[o + a] = p;
          let np = p + vel - (a === 1 ? g : 0);
          np += (target[o + a] - np) * k;
          pos[o + a] = np;
        }
      }
      for (let it = 0; it < this.iterations; it++) {
        this.constrain();
        this.collide(body);
      }
    }
    this.limitAndExport(body);
  }

  /** debug / test helpers */
  particle(i: number, out = new THREE.Vector3()) {
    return out.fromArray(this.pos, i * 3);
  }
  rigged(i: number, out = new THREE.Vector3()) {
    return out.fromArray(this.target, i * 3);
  }

  // ── internals ──────────────────────────────────────────────────────────────

  private updateTargets(body: BodyProxy) {
    const { restLocal, fitted, target, v } = this;
    for (let i = 0; i < this.count; i++) {
      const o = i * 3;
      const y = restLocal[o + 1];
      const gth = girthAt(body.fit, y);
      fitted[o] = restLocal[o] * gth;
      fitted[o + 1] = y < 0 ? y * body.fit.leg : y;
      fitted[o + 2] = restLocal[o + 2] * gth;
      v.fromArray(fitted, o).multiplyScalar(body.scale).applyQuaternion(body.quat).add(body.pos);
      v.toArray(target, o);
    }
  }

  /** Stretch-only distance constraints (cloth folds freely, never stretches). */
  private constrain() {
    const { cols, rows } = this;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (r + 1 < rows) this.link(i, i + cols);
        this.link(i, r * cols + ((c + 1) % cols));
      }
    }
  }

  private link(i: number, j: number) {
    const { pos, target, cols } = this;
    const wi = i < cols ? 0 : 1;
    const wj = j < cols ? 0 : 1;
    if (wi + wj === 0) return;
    const a = i * 3;
    const b = j * 3;
    const dx = pos[b] - pos[a];
    const dy = pos[b + 1] - pos[a + 1];
    const dz = pos[b + 2] - pos[a + 2];
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const rest = Math.hypot(target[b] - target[a], target[b + 1] - target[a + 1], target[b + 2] - target[a + 2]);
    if (len <= rest || len < 1e-9) return;
    const corr = (len - rest) / len / (wi + wj);
    pos[a] += dx * corr * wi;
    pos[a + 1] += dy * corr * wi;
    pos[a + 2] += dz * corr * wi;
    pos[b] -= dx * corr * wj;
    pos[b + 1] -= dy * corr * wj;
    pos[b + 2] -= dz * corr * wj;
  }

  private collide(body: BodyProxy) {
    const { pos, v, invQ } = this;
    invQ.copy(body.quat).invert();
    const s = body.scale;
    for (let i = this.cols; i < this.count; i++) {
      const o = i * 3;
      // hips / upper thighs: ellipse in the torso frame
      v.fromArray(pos, o).sub(body.pos).applyQuaternion(invQ).divideScalar(s);
      if (v.y > HIP_PROXY_BOTTOM) {
        const gth = girthAt(body.fit, v.y) * PROXY_MARGIN;
        const a = HIP_A * gth;
        const b = HIP_B * gth;
        const e = (v.x / a) ** 2 + (v.z / b) ** 2;
        if (e < 1 && e > 1e-9) {
          const k = 1 / Math.sqrt(e);
          v.x *= k;
          v.z *= k;
          v.multiplyScalar(s).applyQuaternion(body.quat).add(body.pos).toArray(pos, o);
        }
      }
      // legs: capsules hip→knee, knee→ankle
      for (const [hip, knee, ankle] of body.legs) {
        this.capsule(o, hip, knee, THIGH_R * s * body.fit.hip * PROXY_MARGIN);
        this.capsule(o, knee, ankle, SHIN_R * s * body.fit.hip * PROXY_MARGIN);
      }
    }
  }

  private capsule(o: number, a: THREE.Vector3, b: THREE.Vector3, r: number) {
    const { pos, v, w } = this;
    v.fromArray(pos, o);
    w.subVectors(b, a);
    const len2 = w.lengthSq();
    const proj = (v.x - a.x) * w.x + (v.y - a.y) * w.y + (v.z - a.z) * w.z;
    const t = len2 > 1e-9 ? Math.min(1, Math.max(0, proj / len2)) : 0;
    w.multiplyScalar(t).add(a); // closest point on the bone
    const dx = v.x - w.x;
    const dy = v.y - w.y;
    const dz = v.z - w.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= r * r || d2 < 1e-12) return;
    const k = r / Math.sqrt(d2);
    pos[o] = w.x + dx * k;
    pos[o + 1] = w.y + dy * k;
    pos[o + 2] = w.z + dz * k;
  }

  private limitAndExport(body: BodyProxy) {
    const { pos, prev, target, disp, v, invQ } = this;
    const max = MAX_DEV * body.scale;
    invQ.copy(body.quat).invert();
    for (let i = 0; i < this.count; i++) {
      const o = i * 3;
      let dx = pos[o] - target[o];
      let dy = pos[o + 1] - target[o + 1];
      let dz = pos[o + 2] - target[o + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (!Number.isFinite(d)) {
        // never let a numeric blow-up reach the mesh
        pos[o] = prev[o] = target[o];
        pos[o + 1] = prev[o + 1] = target[o + 1];
        pos[o + 2] = prev[o + 2] = target[o + 2];
        dx = dy = dz = 0;
      } else if (d > max) {
        const k = max / d;
        dx *= k;
        dy *= k;
        dz *= k;
        pos[o] = target[o] + dx;
        pos[o + 1] = target[o + 1] + dy;
        pos[o + 2] = target[o + 2] + dz;
      }
      // world offset → fitted torso-local offset
      v.set(dx, dy, dz).applyQuaternion(invQ).divideScalar(body.scale);
      disp[o] = v.x;
      disp[o + 1] = v.y;
      disp[o + 2] = v.z;
    }
  }
}
