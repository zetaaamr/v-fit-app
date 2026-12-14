/* ==========================================================================
   V-FIT — Body geometry
   Converts MediaPipe landmarks (normalised, 33 points) into pixel-space body
   points that the garment renderer can use. All coordinates are already
   mirrored so they match a "selfie" (mirror) preview.
   ========================================================================== */

import type { Landmark } from './pose-engine';

export interface Point {
  x: number;
  y: number;
}

/** "L" / "R" are screen-left / screen-right of the mirrored preview. */
export interface BodyPoints {
  shoulderL: Point;
  shoulderR: Point;
  elbowL: Point;
  elbowR: Point;
  wristL: Point;
  wristR: Point;
  hipL: Point;
  hipR: Point;
  kneeL: Point;
  kneeR: Point;
  ankleL: Point;
  ankleR: Point;
  shoulderWidth: number;
  hipWidth: number;
  torsoHeight: number;
  /** average visibility of shoulders + hips, 0–1 */
  confidence: number;
}

// MediaPipe BlazePose landmark indices
const IDX = {
  shoulderL: 11,
  shoulderR: 12,
  elbowL: 13,
  elbowR: 14,
  wristL: 15,
  wristR: 16,
  hipL: 23,
  hipR: 24,
  kneeL: 25,
  kneeR: 26,
  ankleL: 27,
  ankleR: 28,
} as const;

const CORE_MIN_VISIBILITY = 0.5;
const LIMB_MIN_VISIBILITY = 0.4;

const lerp = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/** Exponential smoothing of landmarks to remove jitter. */
export function smoothLandmarks(
  next: Landmark[],
  prev: Landmark[] | null,
  alpha = 0.55
): Landmark[] {
  if (!prev || prev.length !== next.length) return next;
  return next.map((n, i) => {
    // Half-occluded points (body turning) jitter most → follow them more slowly.
    const a = alpha * (0.4 + 0.6 * Math.min(1, Math.max(0, n.visibility ?? 1)));
    return {
      x: prev[i].x + (n.x - prev[i].x) * a,
      y: prev[i].y + (n.y - prev[i].y) * a,
      z: (prev[i].z ?? 0) + ((n.z ?? 0) - (prev[i].z ?? 0)) * a,
      visibility: n.visibility,
    };
  });
}

/**
 * Builds pixel-space body points. Returns null unless shoulders and hips are
 * confidently visible. Limbs that are out of frame (knees / ankles are often
 * cropped by a webcam) are estimated from the torso proportions.
 */
export function extractBodyPoints(
  lm: Landmark[],
  width: number,
  height: number
): BodyPoints | null {
  const core = [
    IDX.shoulderL,
    IDX.shoulderR,
    IDX.hipL,
    IDX.hipR,
  ].map((i) => lm[i]?.visibility ?? 0);
  const confidence = core.reduce((a, b) => a + b, 0) / core.length;
  if (Math.min(...core) < CORE_MIN_VISIBILITY) return null;

  // mirrored pixel position of a landmark
  const px = (i: number): Point => ({
    x: (1 - lm[i].x) * width,
    y: lm[i].y * height,
  });
  const visible = (i: number) => (lm[i]?.visibility ?? 0) >= LIMB_MIN_VISIBILITY;

  let sL = px(IDX.shoulderL);
  let sR = px(IDX.shoulderR);
  let hL = px(IDX.hipL);
  let hR = px(IDX.hipR);

  // Guarantee L is really on the left of the screen
  const flip = sL.x > sR.x;
  const side = <T extends Point>(a: T, b: T): [T, T] => (flip ? [b, a] : [a, b]);
  [sL, sR] = side(sL, sR);
  [hL, hR] = side(hL, hR);

  const shoulderWidth = Math.max(1, Math.hypot(sR.x - sL.x, sR.y - sL.y));
  const hipWidth = Math.max(1, Math.hypot(hR.x - hL.x, hR.y - hL.y));
  const shoulderMid = lerp(sL, sR, 0.5);
  const hipMid = lerp(hL, hR, 0.5);
  const torsoHeight = Math.max(1, Math.hypot(hipMid.x - shoulderMid.x, hipMid.y - shoulderMid.y));

  const limb = (
    iLeft: number,
    iRight: number,
    fallbackL: Point,
    fallbackR: Point
  ): [Point, Point] => {
    const l = visible(iLeft) ? px(iLeft) : fallbackL;
    const r = visible(iRight) ? px(iRight) : fallbackR;
    return flip ? [r, l] : [l, r];
  };

  const [eL, eR] = limb(
    IDX.elbowL,
    IDX.elbowR,
    { x: sL.x - shoulderWidth * 0.1, y: sL.y + torsoHeight * 0.45 },
    { x: sR.x + shoulderWidth * 0.1, y: sR.y + torsoHeight * 0.45 }
  );
  const [wL, wR] = limb(
    IDX.wristL,
    IDX.wristR,
    { x: eL.x - shoulderWidth * 0.05, y: eL.y + torsoHeight * 0.45 },
    { x: eR.x + shoulderWidth * 0.05, y: eR.y + torsoHeight * 0.45 }
  );
  const [kL, kR] = limb(
    IDX.kneeL,
    IDX.kneeR,
    { x: hL.x, y: hL.y + torsoHeight * 0.9 },
    { x: hR.x, y: hR.y + torsoHeight * 0.9 }
  );
  const [aL, aR] = limb(
    IDX.ankleL,
    IDX.ankleR,
    { x: kL.x, y: kL.y + torsoHeight * 0.9 },
    { x: kR.x, y: kR.y + torsoHeight * 0.9 }
  );

  return {
    shoulderL: sL,
    shoulderR: sR,
    elbowL: eL,
    elbowR: eR,
    wristL: wL,
    wristR: wR,
    hipL: hL,
    hipR: hR,
    kneeL: kL,
    kneeR: kR,
    ankleL: aL,
    ankleR: aR,
    shoulderWidth,
    hipWidth,
    torsoHeight,
    confidence,
  };
}
