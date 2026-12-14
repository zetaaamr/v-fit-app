/* ==========================================================================
   V-FIT — Face solver
   MediaPipe face landmarks → head pose for glasses: where the nose bridge is,
   how the head is rotated, how wide the face is and how far back the ears are.

   Same coordinates as the pose solver: raw camera pixels (not mirrored), X
   right, Y up, Z toward the viewer. A head facing the camera has the identity
   rotation; the wearer's left is +X.
   ========================================================================== */

import * as THREE from 'three';
import type { Landmark } from '@/lib/tryon/pose-engine';

/** MediaPipe face mesh indices (R / L = the wearer's right / left) */
export const FACE = {
  eyeOuterR: 33, eyeInnerR: 133, eyeInnerL: 362, eyeOuterL: 263,
  /** nose bridge, between the eyes → just below */
  bridgeTop: 168, bridge: 6,
  templeR: 127, templeL: 356,
  /** in front of the ears */
  earR: 234, earL: 454,
  forehead: 10, chin: 152,
} as const;

/** the mesh ends in front of the ear; the ear root is this much further back (× face width) */
const EAR_BEHIND_MESH = 0.15;
/** pupils sit a little above the lens centre (× face width) */
const LENS_DROP = 0.01;
/** ear distance / face width of a typical head: the start value, and its sane range */
const EAR_TYPICAL = 0.63;
const EAR_MIN = 0.5;
const EAR_MAX = 0.8;
/** width and depth are anatomy: only (re)measured while roughly facing the camera */
const FRONTAL_COS = 0.85;

export interface FacePose {
  /** nose bridge at eye height (px) */
  anchor: THREE.Vector3;
  quat: THREE.Quaternion;
  /** face width at the temples (px) */
  width: number;
  /** distance from the bridge back to the ear root (px) */
  earDepth: number;
  /** radians, same sign as PoseSolver: > 0 shows the wearer's right side */
  yaw: number;
}

/** Landmark → raw camera pixels, Y up, Z toward the viewer (MediaPipe z is in image widths). */
export function facePoint(l: Landmark, w: number, h: number, out = new THREE.Vector3()): THREE.Vector3 {
  return out.set(l.x * w, h - l.y * h, -(l.z ?? 0) * w);
}

export class FaceSolver {
  private last: { anchor: THREE.Vector3; quat: THREE.Quaternion; width: number } | null = null;
  private earRatio = EAR_TYPICAL;
  private earSeen = false;

  reset() {
    this.last = null;
    this.earRatio = EAR_TYPICAL;
    this.earSeen = false;
  }

  /** null when the landmarks are unusable. `dt` in seconds. */
  solve(lm: Landmark[], w: number, h: number, dt = 1 / 30): FacePose | null {
    const p = (k: keyof typeof FACE) => facePoint(lm[FACE[k]], w, h);
    const eyeR = p('eyeOuterR').add(p('eyeInnerR')).multiplyScalar(0.5);
    const eyeL = p('eyeOuterL').add(p('eyeInnerL')).multiplyScalar(0.5);
    const templeR = p('templeR');
    const templeL = p('templeL');
    const earR = p('earR');
    const earL = p('earL');

    // head axes from the widest, most rigid pairs
    const x = templeL.clone().sub(templeR).add(earL).sub(earR).add(eyeL).sub(eyeR);
    const up = p('forehead').sub(p('chin'));
    const z = new THREE.Vector3().crossVectors(x, up);
    const width = templeL.distanceTo(templeR);
    if (!(x.lengthSq() > 1) || !(z.lengthSq() > 1) || !(width > 4) || !Number.isFinite(x.lengthSq() + z.lengthSq())) return null;
    x.normalize();
    z.normalize();
    const y = new THREE.Vector3().crossVectors(z, x);
    const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));

    // sideways and depth from the nose, height from the eyes
    const nose = p('bridgeTop').add(p('bridge')).multiplyScalar(0.5);
    const eyes = eyeR.add(eyeL).multiplyScalar(0.5);
    const anchor = nose.clone().addScaledVector(y, eyes.clone().sub(nose).dot(y) - LENS_DROP * width);

    // the mesh's side edge → ear root
    const ears = earR.add(earL).multiplyScalar(0.5);
    const depth = nose.sub(ears).dot(z) / width + EAR_BEHIND_MESH;
    const frontal = z.z > FRONTAL_COS;
    if (frontal && Number.isFinite(depth)) {
      const d = THREE.MathUtils.clamp(depth, EAR_MIN, EAR_MAX);
      this.earRatio += (d - this.earRatio) * (this.earSeen ? 0.1 : 1);
      this.earSeen = true;
    }

    // Light smoothing (MediaPipe already filters video landmarks): a still head
    // is steadied, a moving one is followed at once.
    const prev = this.last;
    if (!prev) this.last = { anchor, quat, width };
    else {
      const moved = anchor.distanceTo(prev.anchor) / width; // face widths
      const turned = quat.angleTo(prev.quat);
      const ease = (speed: number) => 1 - Math.exp(-dt * (12 + 60 * speed)); // speed per second
      const step = Math.max(dt, 1e-3);
      prev.anchor.lerp(anchor, ease(moved / step));
      prev.quat.slerp(quat, ease(turned / step));
      prev.width += (width - prev.width) * ease(Math.abs(width / prev.width - 1) / step);
    }
    const s = this.last!;
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(s.quat);
    return {
      anchor: s.anchor.clone(),
      quat: s.quat.clone(),
      width: s.width,
      earDepth: this.earRatio * s.width,
      yaw: Math.atan2(fwd.x, fwd.z),
    };
  }
}

/** Anchor points of a glasses model, in its own (GLB scene) coordinates; it faces +Z. */
export interface GlassesRig {
  /** back of the nose bridge, at lens-centre height */
  bridge: [number, number, number];
  /** outer width of the frame */
  width: number;
  /** z where the temple arms bend down behind the ear */
  earZ: number;
}

/** Model → camera pixels: bridge on the nose, frame as wide as the face, arms reaching the ears. */
export function glassesMatrix(rig: GlassesRig, pose: FacePose, out = new THREE.Matrix4()): THREE.Matrix4 {
  const s = pose.width / rig.width;
  const sz = pose.earDepth / (rig.bridge[2] - rig.earZ);
  return out
    .compose(pose.anchor, pose.quat, new THREE.Vector3(s, s, sz))
    .multiply(new THREE.Matrix4().makeTranslation(-rig.bridge[0], -rig.bridge[1], -rig.bridge[2]));
}
