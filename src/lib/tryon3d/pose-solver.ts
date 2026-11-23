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
  private yawVec: { c: number; s: number } | null = null;
  private rollVec: { c: number; s: number } | null = null;
  private widthScale = 1;
  private flipCount = 0;
  private backCount = 0;

  reset() {
    this.yawVec = null;
    this.rollVec = null;
    this.widthScale = 1;
    this.flipCount = 0;
    this.backCount = 0;
  }

  solve(lm: Landmark[], W: number, H: number): SolveResult | null {
    const core = [11, 12, 23, 24].map((i) => lm[i]?.visibility ?? 0);
    if (Math.min(...core) < CORE_VIS) return null;
    const confidence = core.reduce((a, b) => a + b, 0) / core.length;

    const p = (i: number) =>
      new THREE.Vector3(lm[i].x * W, (1 - lm[i].y) * H, -(lm[i].z ?? 0) * W);

    const sL = p(IDX.shoulderL);
    const sR = p(IDX.shoulderR);
    const hL = p(IDX.hipL);
    const hR = p(IDX.hipR);
    const shMid = sL.clone().add(sR).multiplyScalar(0.5);
    const hipMid = hL.clone().add(hR).multiplyScalar(0.5);
    const zRef = hipMid.z;

    // ── scale (2D torso length is the most stable measure) ────────────────────
    const ux = shMid.x - hipMid.x;
    const uy = shMid.y - hipMid.y;
    const T = Math.hypot(ux, uy);
    if (T < 8) return null;

    // ── yaw from left/right depth difference ──────────────────────────────────
    const lx = 0.65 * (sL.x - sR.x) + 0.35 * (hL.x - hR.x);
    const lz = 0.65 * (sL.z - sR.z) + 0.35 * (hL.z - hR.z);
    const rawYaw = Math.atan2(-lz, lx);
    this.yawVec = this.blend(this.yawVec, rawYaw, 0.35);
    let yaw = Math.atan2(this.yawVec.s, this.yawVec.c);

    // Left/right labels can swap when someone turns around. Use the face
    // landmarks (visibility) as a tie-breaker, with hysteresis.
    const noseVis = lm[0]?.visibility ?? 1;
    const eyeVis = ((lm[2]?.visibility ?? 1) + (lm[5]?.visibility ?? 1)) / 2;
    const cos = Math.cos(yaw);
    this.flipCount = noseVis > 0.6 && cos < -0.35 ? this.flipCount + 1 : 0;
    this.backCount = noseVis < 0.1 && eyeVis < 0.1 && cos > 0.35 ? this.backCount + 1 : 0;
    if (this.flipCount >= 6 || this.backCount >= 6) yaw = wrapPi(yaw + Math.PI);

    // ── roll (lean in the image plane) ────────────────────────────────────────
    const rawRoll = Math.atan2(-ux, uy);
    this.rollVec = this.blend(this.rollVec, rawRoll, 0.5);
    const roll = Math.atan2(this.rollVec.s, this.rollVec.c);

    const qy = new THREE.Quaternion().setFromAxisAngle(Y, yaw);
    const qz = new THREE.Quaternion().setFromAxisAngle(Z, roll);
    const torsoQuat = qz.multiply(qy);

    // ── width fit (true 3D shoulder distance vs. canonical 0.88 T) ────────────
    const shoulderDist = sL.distanceTo(sR);
    const targetWs = clamp(shoulderDist / (0.88 * T), 0.85, 1.3);
    this.widthScale += (targetWs - this.widthScale) * 0.2;

    // ── joints ────────────────────────────────────────────────────────────────
    const left = new THREE.Vector3(1, 0, 0).applyQuaternion(torsoQuat);
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(torsoQuat);
    const joints = {} as Joints;
    const set = (name: JointName, v: THREE.Vector3) => {
      joints[name] = v.clone().setZ(v.z - zRef);
    };
    const visible = (name: JointName) => (lm[IDX[name]]?.visibility ?? 0) >= LIMB_VIS;
    const at = (name: JointName) => (visible(name) ? p(IDX[name]) : null);

    set('shoulderL', sL);
    set('shoulderR', sR);
    set('hipL', hL);
    set('hipR', hR);

    for (const s of ['L', 'R'] as const) {
      const side = s === 'L' ? 1 : -1;
      const sh = joints[`shoulder${s}`];
      const hip = joints[`hip${s}`];

      const elbow = at(`elbow${s}`);
      set(
        `elbow${s}`,
        elbow ?? sh.clone().addScaledVector(down, 0.6 * T).addScaledVector(left, side * 0.12 * T)
      );
      const wrist = at(`wrist${s}`);
      set(`wrist${s}`, wrist ?? joints[`elbow${s}`].clone().addScaledVector(down, 0.5 * T));
      const knee = at(`knee${s}`);
      set(`knee${s}`, knee ?? hip.clone().addScaledVector(down, 0.9 * T));
      const ankle = at(`ankle${s}`);
      set(`ankle${s}`, ankle ?? joints[`knee${s}`].clone().addScaledVector(down, 0.86 * T));
    }

    return {
      pose: {
        scale: T,
        widthScale: this.widthScale,
        torsoPos: new THREE.Vector3(hipMid.x, hipMid.y, 0),
        torsoQuat,
        joints,
      },
      yaw,
      confidence,
    };
  }

  private blend(prev: { c: number; s: number } | null, angle: number, alpha: number) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    if (!prev) return { c, s };
    return { c: prev.c + (c - prev.c) * alpha, s: prev.s + (s - prev.s) * alpha };
  }
}
