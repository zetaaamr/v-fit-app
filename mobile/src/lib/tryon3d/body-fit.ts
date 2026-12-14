/* ==========================================================================
   V-FIT — Body fit
   Per-user proportions measured from MediaPipe landmarks, as ratios against
   the canonical mannequin the garments are modelled on (1 = mannequin).
   The torso shell is reshaped per vertex by height (torso units, 0 = hip
   line, 1 = shoulder line): the shoulder ratio drives the top, the hip ratio
   the bottom, chest / waist are blended between them (Pose has no chest or
   waist landmarks). Body and garment are scaled by the same factor, so the
   garment's ease over the body is kept: it neither sinks in nor floats off.
   Pure geometry (no DOM) so it can be tested in Node.
   ========================================================================== */

export interface BodyFit {
  /** shoulder width ratio (also drives arm girth) */
  shoulder: number;
  /** hip width ratio (also drives leg girth) */
  hip: number;
  /** leg length ratio; stretches everything below the hip line (skirts) */
  leg: number;
  /**
   * Raw measured widths / torso length (smoothed, frontal views only, NOT
   * clamped to the mannequin range): the real product mesh maps its avatar's
   * shoulders / hips exactly onto these.
   */
  shoulderRatio?: number;
  hipRatio?: number;
}

export const NEUTRAL_FIT: BodyFit = { shoulder: 1, hip: 1, leg: 1 };

/** Girth multiplier at torso height y. Smoothstep keeps the side seam curve smooth. */
export function girthAt(fit: BodyFit, y: number): number {
  const t = Math.min(1, Math.max(0, y));
  const s = t * t * (3 - 2 * t);
  return fit.hip + (fit.shoulder - fit.hip) * s;
}

/** Writes the fitted copy of `rest` (xyz triplets, torso-local) into `out`. */
export function applyFit(rest: ArrayLike<number>, out: { [i: number]: number }, fit: BodyFit) {
  for (let i = 0; i < rest.length; i += 3) {
    const y = rest[i + 1];
    const g = girthAt(fit, y);
    out[i] = rest[i] * g;
    out[i + 1] = y < 0 ? y * fit.leg : y;
    out[i + 2] = rest[i + 2] * g;
  }
}

export function sameFit(a: BodyFit, b: BodyFit, eps = 0.003) {
  return (
    Math.abs(a.shoulder - b.shoulder) < eps &&
    Math.abs(a.hip - b.hip) < eps &&
    Math.abs(a.leg - b.leg) < eps
  );
}
