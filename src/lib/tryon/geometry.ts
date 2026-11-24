/**
 * V-FIT — Try-On Geometry Helpers
 *
 * Pure, deterministic functions for computing garment overlay geometry from
 * MediaPipe Pose Landmarker results.
 *
 * Coordinate system note:
 *   MediaPipe returns normalized coordinates (0–1) relative to the source
 *   image/video frame. The preview element displays that source with
 *   object-fit: cover, which may crop the source. All helpers that produce
 *   frame-space pixel coordinates accept a CoverLayout describing the mapping
 *   from source pixels to rendered frame pixels.
 *
 * These helpers are independent of React, the DOM, and browser APIs so they
 * can be unit-tested and reused in both the live overlay and the canvas
 * composition path.
 */

import type { ClothingSize, Product, SizeChartEntry } from '@/types';

// ─── Coordinate types ────────────────────────────────────────────────────────

export type Point2D = { x: number; y: number };

/** Describes how a source image is cropped and scaled for object-fit: cover. */
export type CoverLayout = {
  /** Width of the preview frame in CSS/canvas pixels. */
  frameW: number;
  /** Height of the preview frame in CSS/canvas pixels. */
  frameH: number;
  /** Width of the source (video or image) in its natural pixels. */
  sourceW: number;
  /** Height of the source in its natural pixels. */
  sourceH: number;
};

/** A single normalised landmark from MediaPipe (x, y, z in [0,1], visibility). */
export type NormLandmark = {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
};

/** The resolved garment overlay rectangle in frame-space pixels. */
export type GarmentRect = {
  /** X coordinate of the overlay center in frame pixels. */
  centerX: number;
  /** Y coordinate of the overlay top edge in frame pixels. */
  topY: number;
  /** Width of the overlay in frame pixels. */
  width: number;
  /** Height of the overlay in frame pixels. */
  height: number;
  /** Rotation in degrees, applied around the center point. */
  rotation: number;
};

// ─── Cover-layout helpers ────────────────────────────────────────────────────

/**
 * Returns the scale factor and offsets needed to map source pixels to frame
 * pixels under object-fit: cover semantics.
 *
 * The source is uniformly scaled so that it completely fills the frame, then
 * centered (excess is cropped equally on each side).
 */
export function computeCoverLayout(layout: CoverLayout): {
  scale: number;
  offsetX: number;
  offsetY: number;
} {
  const { frameW, frameH, sourceW, sourceH } = layout;
  const scale = Math.max(frameW / sourceW, frameH / sourceH);
  const renderedW = sourceW * scale;
  const renderedH = sourceH * scale;
  return {
    scale,
    offsetX: (frameW - renderedW) / 2,
    offsetY: (frameH - renderedH) / 2,
  };
}

/**
 * Maps a single normalised MediaPipe landmark to frame-space pixel coordinates
 * under object-fit: cover.
 */
export function normToFrame(lm: NormLandmark, layout: CoverLayout): Point2D {
  const { scale, offsetX, offsetY } = computeCoverLayout(layout);
  return {
    x: lm.x * layout.sourceW * scale + offsetX,
    y: lm.y * layout.sourceH * scale + offsetY,
  };
}

// ─── Landmark validation ─────────────────────────────────────────────────────

/** Returns true only when a landmark is defined and its coordinates are finite. */
export function isLandmarkUsable(
  lm: NormLandmark | undefined,
  minVisibility = 0.3,
): lm is NormLandmark {
  if (!lm) return false;
  if (!Number.isFinite(lm.x) || !Number.isFinite(lm.y)) return false;
  if ((lm.visibility ?? 1) < minVisibility) return false;
  return true;
}

/** Returns true only when a Point2D has finite coordinates. */
export function isPointFinite(p: Point2D): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y);
}

// ─── Angle helpers ───────────────────────────────────────────────────────────

/**
 * Computes the rotation angle (degrees) of the shoulder axis.
 * Front-facing camera: right shoulder is at smaller x than left shoulder
 * in normalized coordinates. The angle is small for an upright pose.
 */
export function shoulderRotationDeg(
  shoulderLeft: Point2D,
  shoulderRight: Point2D,
): number {
  return (
    (Math.atan2(
      shoulderRight.y - shoulderLeft.y,
      shoulderRight.x - shoulderLeft.x,
    ) *
      180) /
    Math.PI
  );
}

/**
 * Shortest angular delta for lerping rotation, handling ±180° wraparound.
 */
export function shortestAngleDelta(from: number, to: number): number {
  let delta = ((to - from + 540) % 360) - 180;
  return delta;
}

// ─── Smoothing ───────────────────────────────────────────────────────────────

/**
 * Exponential moving average. alpha ∈ (0, 1]: higher = snappier.
 */
export function ema(current: number, next: number, alpha: number): number {
  return current * (1 - alpha) + next * alpha;
}

/**
 * Smooth a GarmentRect toward a next target using per-property alpha values.
 * Rotation uses shortest-path interpolation to avoid 360°/0° jumps.
 */
export function smoothGarmentRect(
  current: GarmentRect,
  next: GarmentRect,
  alpha = 0.35,
): GarmentRect {
  const rotDelta = shortestAngleDelta(current.rotation, next.rotation);
  return {
    centerX: ema(current.centerX, next.centerX, alpha),
    topY: ema(current.topY, next.topY, alpha),
    width: ema(current.width, next.width, alpha),
    height: ema(current.height, next.height, alpha),
    rotation: current.rotation + rotDelta * alpha,
  };
}

// ─── Size-aware scale factor ──────────────────────────────────────────────────

/**
 * Computes a restrained proportional scale factor based on the selected size
 * relative to a reference size (preferably M) in the product's size chart.
 *
 * Returns 1.0 when no meaningful chart data is available or the size is M.
 *
 * Category determines which measurements are compared:
 *   - top / outerwear: chest
 *   - bottom:          waist
 *   - dress:           chest (primary dimension for width)
 *   - accessory:       1.0 (not applicable)
 *
 * The factor is clamped to [MIN_SCALE, MAX_SCALE] to prevent extreme distortion.
 * This is a visual approximation — it does NOT simulate exact fabric fit.
 */
const SIZE_SCALE_MIN = 0.88;
const SIZE_SCALE_MAX = 1.14;

export function computeSizeScaleFactor(
  product: Product,
  selectedSize: ClothingSize | undefined,
): number {
  if (!selectedSize) return 1;
  if (product.category === 'accessory') return 1;
  if (!product.sizeChart || product.sizeChart.length === 0) return 1;

  const targetEntry = product.sizeChart.find((e) => e.size === selectedSize);
  if (!targetEntry) return 1;

  // Reference: prefer M, otherwise the median entry by index.
  const mEntry = product.sizeChart.find((e) => e.size === 'M');
  const refEntry: SizeChartEntry =
    mEntry ??
    product.sizeChart[Math.floor((product.sizeChart.length - 1) / 2)] ??
    targetEntry;

  if (refEntry.size === selectedSize) return 1;

  let targetMeasurement: number;
  let refMeasurement: number;

  if (product.category === 'bottom') {
    targetMeasurement = targetEntry.waist;
    refMeasurement = refEntry.waist;
  } else {
    // top, outerwear, dress
    targetMeasurement = targetEntry.chest;
    refMeasurement = refEntry.chest;
  }

  if (!refMeasurement || !targetMeasurement) return 1;

  const raw = targetMeasurement / refMeasurement;
  return Math.max(SIZE_SCALE_MIN, Math.min(SIZE_SCALE_MAX, raw));
}

// ─── Category geometry ───────────────────────────────────────────────────────

/**
 * Computes a GarmentRect for a given set of validated frame-space landmarks.
 * All point inputs are assumed to already be in frame pixels (after cover mapping).
 *
 * @param category   Product category.
 * @param sl         Left shoulder point.
 * @param sr         Right shoulder point.
 * @param hl         Left hip point.
 * @param hr         Right hip point.
 * @param knee       Midpoint between both visible knees (nullable).
 * @param ankle      Midpoint between both visible ankles (nullable).
 * @param sizeScale  Multiplicative scale factor from computeSizeScaleFactor.
 */
export function computeGarmentRect(
  category: Product['category'],
  sl: Point2D,
  sr: Point2D,
  hl: Point2D,
  hr: Point2D,
  knee: Point2D | null,
  ankle: Point2D | null,
  sizeScale: number,
): GarmentRect | null {
  const shoulderCenterX = (sl.x + sr.x) / 2;
  const shoulderCenterY = (sl.y + sr.y) / 2;
  const hipCenterX = (hl.x + hr.x) / 2;
  const hipCenterY = (hl.y + hr.y) / 2;

  const shoulderWidth = Math.hypot(sr.x - sl.x, sr.y - sl.y);
  const hipWidth = Math.hypot(hr.x - hl.x, hr.y - hl.y);
  const torsoHeight = Math.hypot(
    hipCenterX - shoulderCenterX,
    hipCenterY - shoulderCenterY,
  );

  // Minimum viable geometry thresholds (frame pixels).
  if (shoulderWidth < 20 || torsoHeight < 20) return null;

  const rotation = shoulderRotationDeg(sl, sr);
  if (!Number.isFinite(rotation)) return null;

  // Neck clearance — shift anchor slightly above shoulder center so the
  // garment top edge sits at the collar, not mid-shoulder.
  const neckOffset = shoulderWidth * 0.08;

  switch (category) {
    case 'top':
    case 'outerwear': {
      // Width: shoulder span with generous body room (outerwear is slightly wider).
      const widthMult = category === 'outerwear' ? 2.1 : 1.95;
      const width = shoulderWidth * widthMult * sizeScale;
      // Height: torso height with length for the hem.
      const heightMult = category === 'outerwear' ? 1.9 : 1.75;
      const height = torsoHeight * heightMult * sizeScale;
      return {
        centerX: shoulderCenterX,
        topY: shoulderCenterY - neckOffset,
        width,
        height,
        rotation,
      };
    }

    case 'dress': {
      const width = shoulderWidth * 1.9 * sizeScale;
      // Prefer ankle, then knee, then torso-based estimate for dress length.
      let bottomY: number;
      if (ankle) {
        bottomY = ankle.y + torsoHeight * 0.15;
      } else if (knee) {
        bottomY = knee.y + torsoHeight * 0.55;
      } else {
        bottomY = shoulderCenterY + torsoHeight * 3.2;
      }
      const height = Math.max(torsoHeight * 2, bottomY - (shoulderCenterY - neckOffset));
      return {
        centerX: shoulderCenterX,
        topY: shoulderCenterY - neckOffset,
        width,
        height,
        rotation,
      };
    }

    case 'bottom': {
      // Bottoms anchor at hip center.
      const width = Math.max(hipWidth * 1.85, shoulderWidth * 1.4) * sizeScale;
      let bottomY: number;
      if (ankle) {
        bottomY = ankle.y + torsoHeight * 0.08;
      } else if (knee) {
        bottomY = knee.y + torsoHeight * 0.9;
      } else {
        // Fallback: estimated full leg length from hip.
        bottomY = hipCenterY + torsoHeight * 1.9;
      }
      const height = Math.max(torsoHeight * 0.8, bottomY - hipCenterY);
      // Waistband sits a little above the detected hip center.
      const topY = hipCenterY - shoulderWidth * 0.1;
      return {
        centerX: hipCenterX,
        topY,
        width,
        height,
        rotation,
      };
    }

    case 'accessory':
      // Accessories do not have a torso placement strategy.
      return null;

    default:
      // Generic fallback for unknown categories.
      return {
        centerX: shoulderCenterX,
        topY: shoulderCenterY - neckOffset,
        width: shoulderWidth * 1.95 * sizeScale,
        height: torsoHeight * 1.75 * sizeScale,
        rotation,
      };
  }
}
