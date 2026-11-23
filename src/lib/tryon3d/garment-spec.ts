/* ==========================================================================
   V-FIT — Garment spec
   Maps a catalogue Product (+ chosen size) to the parameters used by the
   procedural 3D garment builder. All distances are in "torso units":
   1.0 = distance from shoulder-mid to hip-mid.
   ========================================================================== */

import type { ClothingSize, Product, ProductCategory } from '@/types';

export type GarmentKind =
  | 'blazer'
  | 'overshirt'
  | 'trousers'
  | 'wideLeg'
  | 'slipDress'
  | 'wrapDress';

export interface GarmentSpec {
  kind: GarmentKind;
  category: ProductCategory;
  /** girth multiplier derived from the size (M = 1) */
  ease: number;
  hasSleeves: boolean;
  hasLegs: boolean;
  /** framing for the stand-alone 3D viewer (torso units) */
  frame: { centerY: number; height: number };
}

const SIZE_EASE: Record<ClothingSize, number> = {
  XS: 0.93,
  S: 0.97,
  M: 1,
  L: 1.04,
  XL: 1.08,
  XXL: 1.12,
};

function kindFor(product: Pick<Product, 'name' | 'category'>): GarmentKind {
  const name = product.name.toLowerCase();
  switch (product.category) {
    case 'outerwear':
      return 'blazer';
    case 'top':
      return name.includes('blazer') ? 'blazer' : 'overshirt';
    case 'bottom':
      return name.includes('wide') ? 'wideLeg' : 'trousers';
    case 'dress':
      return name.includes('wrap') || name.includes('midi')
        ? 'wrapDress'
        : 'slipDress';
    default:
      return 'overshirt';
  }
}

export function specFromProduct(
  product: Pick<Product, 'name' | 'category'>,
  size: ClothingSize = 'M'
): GarmentSpec {
  const kind = kindFor(product);
  const ease = SIZE_EASE[size] ?? 1;

  const upper = kind === 'blazer' || kind === 'overshirt';
  const bottom = kind === 'trousers' || kind === 'wideLeg';

  return {
    kind,
    category: product.category,
    ease,
    hasSleeves: upper,
    hasLegs: bottom,
    frame: upper
      ? { centerY: 0.62, height: 2.4 }
      : bottom
        ? { centerY: -0.8, height: 2.7 }
        : { centerY: -0.2, height: 4.0 },
  };
}

export function sizeFromString(value: string | undefined): ClothingSize {
  return value && value in SIZE_EASE ? (value as ClothingSize) : 'M';
}

