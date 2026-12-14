/* ==========================================================================
   V-FIT — Pose solver
   Turns MediaPipe landmarks (normalised image coords + relative depth) into a
   RigPose: torso position / yaw / roll / scale and the joint positions.

   Coordinates: everything is in RAW camera space (not mirrored), three.js
   convention: X right, Y up (flipped from image), Z toward the viewer.
   The overlay is mirrored once at composite time.

   Yaw (rotation about the vertical axis) is what makes front / left / right /
   back views work: it is derived from the depth difference between the left
   and right shoulders (and hips). yaw = 0 → facing the camera, ±90° → side,
   180° → back.
   ========================================================================== */

import * as THREE from 'three';
import type { Landmark } from '@/lib/tryon/pose-engine';
import type { JointName, Joints, RigPose } from './garment-rig';
import type { BodyFit } from './body-fit';

const IDX: Record<JointName, number> = {
  shoulderL: 11, shoulderR: 12,
  elbowL: 13, elbowR: 14,
  wristL: 15, wristR: 16,
  hipL: 23, hipR: 24,
  kneeL: 25, kneeR: 26,
  ankleL: 27, ankleR: 28,
};

const CORE_VIS = 0.5;
const LIMB_VIS = 0.4;
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

const MAX_STRETCH = 1.8;

// Canonical mannequin proportions in torso units (see canonicalPose()).
const CANON_SHOULDER = 0.88;
const CANON_HIP = 0.4;
const CANON_LEG = 0.9 + 0.86;
// Fit ratios outside these are tracking noise, not anatomy: clamping keeps
// the garment from sinking into or ballooning away from the body.
const FIT_MIN = 0.85;
const FIT_MAX = 1.3;
const LEG_MIN = 0.85;
const LEG_MAX = 1.2;
/** knee bend above ~20° foreshortens the leg → don't measure length then */
const STRAIGHT_LEG_COS = 0.94;

// ── 360° tracking ────────────────────────────────────────────────────────────
/** shoulder/hip blend used for the left→right body axis */
const SH_W = 0.65;
const HIP_W = 0.35;
const CANON_SPAN = SH_W * CANON_SHOULDER + HIP_W * CANON_HIP;
/** max yaw change per frame (~20°); a real turn is far slower */
const MAX_YAW_STEP = 0.35;
/** a yaw jump larger than this (40°/frame ≈ 1200°/s) is held as a glitch... */
const YAW_GATE = (40 * Math.PI) / 180;
/** ...unless it persists this many frames */
const GATE_FRAMES = 8;
/** frames of agreement before accepting a MediaPipe left/right label swap */
const SWAP_FRAMES = 4;
/** frames after a label correction during which yaw may catch up past the gate */
const CATCHUP_FRAMES = 6;
/** frames an occluded limb keeps its last pose before fading to rest */
const HOLD_FRAMES = 12;
const FADE_FRAMES = 20;
/** only measure body width when roughly facing (or backing) the camera */
const FRONTAL_COS = 0.9;

const mirror = (n: JointName) =>
  (n.slice(0, -1) + (n.endsWith('L') ? 'R' : 'L')) as JointName;

const LIMB_PARENT: [JointName, JointName][] = [
  ['elbowL', 'shoulderL'], ['wristL', 'elbowL'], ['kneeL', 'hipL'], ['ankleL', 'kneeL'],
  ['elbowR', 'shoulderR'], ['wristR', 'elbowR'], ['kneeR', 'hipR'], ['ankleR', 'kneeR'],
];

/**
 * Re-estimate a weakly visible member of a left/right pair from the visible
 * one and last frame's offset between them, blended by visibility.
 */
function recoverPair(
  a: THREE.Vector3, va: number,
  b: THREE.Vector3, vb: number,
  last: THREE.Vector3 | null
) {
  if (!last || (va >= CORE_VIS && vb >= CORE_VIS)) return;
  if (va < CORE_VIS) a.lerp(b.clone().add(last), 1 - va / CORE_VIS);
  else b.lerp(a.clone().sub(last), 1 - vb / CORE_VIS);
}

/** Pull `child` toward `parent` if the bone exceeds MAX_STRETCH × typical. Mutates child. */
function clampBone(parent: THREE.Vector3, child: THREE.Vector3, typical: number) {
  const max = typical * MAX_STRETCH;
  const len = child.distanceTo(parent);
  if (len > max) child.sub(parent).multiplyScalar(max / len).add(parent);
}

const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export interface SolveResult {
  pose: RigPose;
  /** radians; 0 = front, ±π/2 = side, π = back */
  yaw: number;
  /** average visibility of shoulders + hips */
  confidence: number;
}

export function viewLabel(yaw: number): string {
  const a = wrapPi(yaw);
  const deg = Math.abs(a) * (180 / Math.PI);
  if (deg < 35) return 'Depan';
  if (deg > 145) return 'Belakang';
  // Which side of the wearer faces the camera (independent of preview mirroring)
  return a > 0 ? 'Samping kanan' : 'Samping kiri';
}

export class PoseSolver {
  private yaw: number | null = null;
  /** sign of sin(yaw), kept while the depth cue is too weak to tell */
  private yawSign = 1;
  private jumpCount = 0;
  private catchUp = 0;
  /** true while MediaPipe's left/right labels are swapped (back view) */
  private swapped = false;
  private swapCount = 0;
  /** user's frontal left→right span in torso units (learned) */
  private spanRef = CANON_SPAN;
  /** MediaPipe depth is compressed vs. x; learned ratio (|lz| / true depth) */
  private depthGain = 0.5;
  private rollVec: { c: number; s: number } | null = null;
  private widthScale = 1;
  private hipScale = 1;
  private shoulderRatio: number | null = null;
  private hipRatio: number | null = null;
  private legScale = 1;
  private lastShoulderDelta: THREE.Vector3 | null = null;
  private lastHipDelta: THREE.Vector3 | null = null;
  /** last seen limb offsets from their parent joint, torso-local / T */
  private held: Partial<Record<JointName, { v: THREE.Vector3; age: number }>> = {};

  reset() {
    this.yaw = null;
    this.yawSign = 1;
    this.jumpCount = 0;
    this.catchUp = 0;
    this.swapped = false;
    this.swapCount = 0;
    this.spanRef = CANON_SPAN;
    this.depthGain = 0.5;
    this.rollVec = null;
    this.widthScale = 1;
    this.hipScale = 1;
    this.shoulderRatio = null;
    this.hipRatio = null;
    this.legScale = 1;
    this.lastShoulderDelta = null;
    this.lastHipDelta = null;
    this.held = {};
  }

  solve(lm: Landmark[], W: number, H: number): SolveResult | null {
    const coreIdx = [11, 12, 23, 24];
    if (coreIdx.some((i) => !lm[i])) return null;
    const [rvsL, rvsR, rvhL, rvhR] = coreIdx.map((i) => lm[i].visibility ?? 0);
    // Turned sideways the far shoulder / hip fades; one of each pair is enough.
    if (Math.max(rvsL, rvsR) < CORE_VIS || Math.max(rvhL, rvhR) < CORE_VIS) return null;
    const confidence = (rvsL + rvsR + rvhL + rvhR) / 4;

    const p = (i: number) =>
      new THREE.Vector3(lm[i].x * W, (1 - lm[i].y) * H, -(lm[i].z ?? 0) * W);

    let sL = p(IDX.shoulderL);
    let sR = p(IDX.shoulderR);
    let hL = p(IDX.hipL);
    let hR = p(IDX.hipR);
    let [vsL, vsR, vhL, vhR] = [rvsL, rvsR, rvhL, rvhR];

    const T = Math.hypot(
      (sL.x + sR.x - hL.x - hR.x) / 2,
      (sL.y + sR.y - hL.y - hR.y) / 2
    );
    if (T < 8) return null;

    // ── left/right label swap ─────────────────────────────────────────────────
    // MediaPipe's L/R labels can swap (it assumes a front view). Swapped labels
    // look exactly like a 180° turn, so a single frame cannot tell them apart:
    //  • face clearly visible / clearly hidden + body wide → face decides;
    //  • otherwise (side views) → continuity: keep the reading nearer last yaw.
    const noseVis = lm[0]?.visibility ?? 1;
    const eyeVis = ((lm[2]?.visibility ?? 1) + (lm[5]?.visibility ?? 1)) / 2;
    const face = noseVis > 0.6 ? 1 : noseVis < 0.15 && eyeVis < 0.15 ? -1 : 0;
    const lxRaw = SH_W * (sL.x - sR.x) + HIP_W * (hL.x - hR.x);
    const lzRaw = SH_W * (sL.z - sR.z) + HIP_W * (hL.z - hR.z);
    let snap = false;
    const toggleSwap = () => {
      // yaw was stuck near the side view while labels were ambiguous → let it
      // catch up (rate-limited) for a few frames instead of gating it as a glitch
      this.catchUp = CATCHUP_FRAMES;
      this.swapped = !this.swapped;
      this.yawSign = -this.yawSign;
      this.swapCount = 0;
      this.lastShoulderDelta = null;
      this.lastHipDelta = null;
    };
    let continuityWantsSwap = false;
    if (this.yaw !== null) {
      const k = this.swapped ? -1 : 1; // swapping labels negates the L→R axis
      const cur = this.measureYaw(k * lxRaw, k * lzRaw, T, false);
      const alt = wrapPi(cur + Math.PI);
      continuityWantsSwap =
        Math.abs(wrapPi(alt - this.yaw)) + 0.5 < Math.abs(wrapPi(cur - this.yaw));
    }
    if (face !== 0 && Math.abs(lxRaw) > 0.3 * this.spanRef * T) {
      const want = face > 0 ? lxRaw < 0 : lxRaw > 0;
      this.swapCount = want !== this.swapped ? this.swapCount + 1 : 0;
      if (want !== this.swapped) {
        if (continuityWantsSwap || this.yaw === null) toggleSwap();
        else if (this.swapCount >= SWAP_FRAMES) {
          toggleSwap();
          snap = true; // persistent face evidence beats the tracked yaw
        }
      }
    } else {
      this.swapCount = 0;
      if (continuityWantsSwap) toggleSwap();
    }
    const id = (n: JointName) => IDX[this.swapped ? mirror(n) : n];
    if (this.swapped) {
      [sL, sR, hL, hR] = [sR, sL, hR, hL];
      [vsL, vsR, vhL, vhR] = [vsR, vsL, vhR, vhL];
    }

    // ── occluded shoulder / hip: rebuild from the visible partner ─────────────
    recoverPair(sL, vsL, sR, vsR, this.lastShoulderDelta);
    recoverPair(hL, vhL, hR, vhR, this.lastHipDelta);
    this.lastShoulderDelta = sL.clone().sub(sR);
    this.lastHipDelta = hL.clone().sub(hR);

    const shMid = sL.clone().add(sR).multiplyScalar(0.5);
    const hipMid = hL.clone().add(hR).multiplyScalar(0.5);
    const zRef = hipMid.z;
    const ux = shMid.x - hipMid.x;
    const uy = shMid.y - hipMid.y;

    // ── yaw ───────────────────────────────────────────────────────────────────
    const lx = SH_W * (sL.x - sR.x) + HIP_W * (hL.x - hR.x);
    const lz = SH_W * (sL.z - sR.z) + HIP_W * (hL.z - hR.z);
    const span = clamp(Math.abs(lx) / T, CANON_SPAN * FIT_MIN, CANON_SPAN * FIT_MAX);
    const facingCam = face > 0 && Math.abs(lz) < 0.1 * T;
    if (facingCam) this.spanRef += (span - this.spanRef) * 0.1;
    this.spanRef = Math.max(this.spanRef, span);
    const measured = this.measureYaw(lx, lz, T, true);

    if (this.yaw === null || snap) {
      this.yaw = measured;
    } else {
      const d = wrapPi(measured - this.yaw);
      const catchUp = this.catchUp > 0;
      if (catchUp) this.catchUp--;
      if (Math.abs(d) <= YAW_GATE || catchUp) {
        // speed-adaptive: small d = noise → smooth hard; large d = real turn →
        // follow fast. Shaky (low-visibility) frames are trusted less.
        const motion = clamp((Math.abs(d) - 0.1) / 0.25, 0, 1);
        const alpha = Math.min(0.95, 0.2 + 0.4 * confidence + 0.35 * motion);
        this.yaw = wrapPi(this.yaw + clamp(d * alpha, -MAX_YAW_STEP, MAX_YAW_STEP));
        this.jumpCount = 0;
      } else if (++this.jumpCount >= GATE_FRAMES) {
        this.yaw = measured; // persistent → real; snap instead of spinning
        this.jumpCount = 0;
      } // else: hold — a one-off glitch must not flip the garment
    }
    const yaw = this.yaw;

    // ── roll (lean in the image plane) ────────────────────────────────────────
    const rawRoll = Math.atan2(-ux, uy);
    this.rollVec = this.blend(this.rollVec, rawRoll, 0.5);
    const roll = Math.atan2(this.rollVec.s, this.rollVec.c);

    const qy = new THREE.Quaternion().setFromAxisAngle(Y, yaw);
    const qz = new THREE.Quaternion().setFromAxisAngle(Z, roll);
    const torsoQuat = qz.multiply(qy);

    // ── width fit (true 3D shoulder distance vs. canonical 0.88 T) ────────────
    // Only when facing / backing the camera, and with depth rescaled by the
    // learned gain: MediaPipe's compressed z makes a turned body look narrow.
    if (facingCam || Math.abs(Math.cos(yaw)) > FRONTAL_COS) {
      const dist = (a: THREE.Vector3, b: THREE.Vector3) =>
        Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) / this.depthGain);
      const targetWs = clamp(dist(sL, sR) / (CANON_SHOULDER * T), FIT_MIN, FIT_MAX);
      this.widthScale += (targetWs - this.widthScale) * 0.2;
      const targetHip = clamp(dist(hL, hR) / (CANON_HIP * T), FIT_MIN, FIT_MAX);
      this.hipScale += (targetHip - this.hipScale) * 0.2;
      // unclamped (only sanity-bounded) ratios for the real product mesh
      const sr = clamp(dist(sL, sR) / T, 0.35, 1.5);
      const hr = clamp(dist(hL, hR) / T, 0.15, 0.9);
      this.shoulderRatio = this.shoulderRatio === null ? sr : this.shoulderRatio + (sr - this.shoulderRatio) * 0.2;
      this.hipRatio = this.hipRatio === null ? hr : this.hipRatio + (hr - this.hipRatio) * 0.2;
    }

    // ── joints ────────────────────────────────────────────────────────────────
    const left = new THREE.Vector3(1, 0, 0).applyQuaternion(torsoQuat);
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(torsoQuat);
    const joints = {} as Joints;
    const set = (name: JointName, v: THREE.Vector3) => {
      joints[name] = v.clone().setZ(v.z - zRef);
    };
    const visible = (name: JointName) => (lm[id(name)]?.visibility ?? 0) >= LIMB_VIS;
    const at = (name: JointName) => (visible(name) ? p(id(name)) : null);

    set('shoulderL', sL);
    set('shoulderR', sR);
    set('hipL', hL);
    set('hipR', hR);

    // Occluded limb: keep its last pose (torso-local, so it turns with the
    // body) for HOLD_FRAMES, then fade to the rest pose instead of snapping.
    const limb = (name: JointName, parent: THREE.Vector3, rest: THREE.Vector3) => {
      const seen = at(name);
      if (seen) return set(name, seen);
      const h = this.held[name];
      if (!h) {
        joints[name] = parent.clone().add(rest); // parent is already depth-relative
        return;
      }
      h.age++;
      const k = clamp((h.age - HOLD_FRAMES) / FADE_FRAMES, 0, 1);
      const off = h.v.clone().multiplyScalar(T).applyQuaternion(torsoQuat).lerp(rest, k);
      joints[name] = parent.clone().add(off);
    };

    for (const s of ['L', 'R'] as const) {
      const side = s === 'L' ? 1 : -1;
      const sh = joints[`shoulder${s}`];
      const hip = joints[`hip${s}`];

      limb(
        `elbow${s}`,
        sh,
        down.clone().multiplyScalar(0.6 * T).addScaledVector(left, side * 0.12 * T)
      );
      limb(`wrist${s}`, joints[`elbow${s}`], down.clone().multiplyScalar(0.5 * T));
      limb(`knee${s}`, hip, down.clone().multiplyScalar(0.9 * T));
      limb(`ankle${s}`, joints[`knee${s}`], down.clone().multiplyScalar(0.86 * T));

      // A glitched landmark must not stretch the garment: cap each bone at
      // MAX_STRETCH × its typical length (same ratios as the fallbacks above).
      clampBone(joints[`shoulder${s}`], joints[`elbow${s}`], 0.6 * T);
      clampBone(joints[`elbow${s}`], joints[`wrist${s}`], 0.5 * T);
      clampBone(joints[`hip${s}`], joints[`knee${s}`], 0.9 * T);
      clampBone(joints[`knee${s}`], joints[`ankle${s}`], 0.86 * T);
    }

    const inv = torsoQuat.clone().invert();
    for (const [child, parent] of LIMB_PARENT) {
      if (!visible(child)) continue;
      const v = joints[child].clone().sub(joints[parent]).applyQuaternion(inv).divideScalar(T);
      this.held[child] = { v, age: 0 };
    }

    // ── leg length: only from fully tracked, nearly straight legs ─────────────
    const legs: number[] = [];
    for (const s of ['L', 'R'] as const) {
      if (!visible(`knee${s}`) || !visible(`ankle${s}`)) continue;
      const thigh = joints[`knee${s}`].clone().sub(joints[`hip${s}`]);
      const shin = joints[`ankle${s}`].clone().sub(joints[`knee${s}`]);
      const lt = thigh.length();
      const ls = shin.length();
      if (lt < 1e-6 || ls < 1e-6 || thigh.dot(shin) / (lt * ls) < STRAIGHT_LEG_COS) continue;
      legs.push((lt + ls) / (CANON_LEG * T));
    }
    if (legs.length) {
      const target = clamp(legs.reduce((a, b) => a + b, 0) / legs.length, LEG_MIN, LEG_MAX);
      this.legScale += (target - this.legScale) * 0.1;
    }

    const fit: BodyFit = { shoulder: this.widthScale, hip: this.hipScale, leg: this.legScale };
    if (this.shoulderRatio !== null && this.hipRatio !== null) {
      fit.shoulderRatio = this.shoulderRatio;
      fit.hipRatio = this.hipRatio;
    }

    return {
      pose: {
        scale: T,
        widthScale: this.widthScale,
        torsoPos: new THREE.Vector3(hipMid.x, hipMid.y, 0),
        torsoQuat,
        joints,
        fit,
      },
      yaw,
      confidence,
    };
  }

  /**
   * Yaw from the left→right body axis (lx, lz).
   *  • Turned (|cos| < 0.8): |cos| = apparent width / frontal width — 2D,
   *    reliable; depth only gives the sign (which side is nearer).
   *  • Near front/back that is too noise-sensitive (d yaw / d cos → ∞), so
   *    the angle comes from depth, rescaled by the learned depth gain.
   */
  private measureYaw(lx: number, lz: number, T: number, learn: boolean) {
    const c = clamp(lx / (this.spanRef * T), -1, 1);
    const sinW = Math.sqrt(1 - c * c);
    if (Math.abs(lz) > 0.04 * T) {
      const sign = lz < 0 ? 1 : -1;
      if (learn) this.yawSign = sign;
      // calibrate MediaPipe's depth scale where both cues are trustworthy
      if (learn && Math.abs(c) > 0.3 && Math.abs(c) < 0.8) {
        const k = clamp(Math.abs(lz) / (this.spanRef * T * sinW), 0.1, 1.5);
        this.depthGain += (k - this.depthGain) * 0.05;
      }
    }
    const byWidth = Math.atan2(this.yawSign * sinW, c);
    const byDepth = Math.atan2(-lz / this.depthGain, lx);
    const w = clamp((Math.abs(c) - 0.8) / 0.15, 0, 1);
    return wrapPi(byWidth + w * wrapPi(byDepth - byWidth));
  }

  private blend(prev: { c: number; s: number } | null, angle: number, alpha: number) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    if (!prev) return { c, s };
    return { c: prev.c + (c - prev.c) * alpha, s: prev.s + (s - prev.s) * alpha };
  }
}
