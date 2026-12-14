/* ==========================================================================
   V-FIT — Garment spec
   Maps a catalogue Product (+ chosen size) to the parameters used by the
   procedural 3D garment builder. All distances are in "torso units":
   1.0 = distance from shoulder-mid to hip-mid.
   ========================================================================== */

import type { ClothingSize, Product, ProductCategory } from '@/types';

export type GarmentKind =
  // tops
  | 'blazer'
  | 'overshirt'
  | 'tshirt'
  | 'shirt'
  | 'jacket'
  | 'tank'
  // bottoms
  | 'trousers'
  | 'wideLeg'
  | 'shorts'
  // skirts & dresses
  | 'skirt'
  | 'slipDress'
  | 'wrapDress'
  // one-piece
  | 'jumpsuit'
  | 'romper';

export type GarmentGroup = 'top' | 'bottom' | 'skirt' | 'dress' | 'onepiece';

export type SkirtLength = 'mini' | 'knee' | 'midi' | 'maxi';

export interface GarmentSpec {
  kind: GarmentKind;
  category: ProductCategory;
  /** girth multiplier derived from the size (M = 1) */
  ease: number;
  hasSleeves: boolean;
  hasLegs: boolean;
  /** hem length for skirts (other kinds ignore it) */
  length?: SkirtLength;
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

export const GARMENT_GROUP: Record<GarmentKind, GarmentGroup> = {
  blazer: 'top',
  overshirt: 'top',
  tshirt: 'top',
  shirt: 'top',
  jacket: 'top',
  tank: 'top',
  trousers: 'bottom',
  wideLeg: 'bottom',
  shorts: 'bottom',
  skirt: 'skirt',
  slipDress: 'dress',
  wrapDress: 'dress',
  jumpsuit: 'onepiece',
  romper: 'onepiece',
};

/**
 * Name keywords (Indonesian + English), checked in order — more specific
 * first ("t-shirt" before "shirt", "dress" before "shirt" for shirt dresses).
 */
const NAME_RULES: [RegExp, GarmentKind | ((name: string) => GarmentKind)][] = [
  [/\b(jumpsuit|overall|overalls|coverall|wearpack)\b/, 'jumpsuit'],
  [/\b(romper|playsuit)\b/, 'romper'],
  [/\b(dress|gaun|terusan)\b/, (n) => (/\b(wrap|midi)\b/.test(n) ? 'wrapDress' : 'slipDress')],
  [/\b(rok|skirt)\b/, 'skirt'],
  // "shorts" only in the plural: "short sleeve shirt" is a shirt
  [/\b(celana pendek|shorts|bermuda|hot ?pants)\b/, 'shorts'],
  [/\b(kulot|culottes?|palazzo|wide)\b/, 'wideLeg'],
  [/\b(celana|pants|trousers|jeans|chinos?|joggers?|leggings?|slacks)\b/, 'trousers'],
  [/\b(blazer|jas)\b/, 'blazer'],
  [/\b(jaket|jacket|hoodie|bomber|parka|windbreaker|sweater|cardigan|coat)\b/, 'jacket'],
  [/\b(overshirt|shacket|flanel|flannel)\b/, 'overshirt'],
  [/\b(kaos|kaus|t-?shirt|tee|polo)\b/, 'tshirt'],
  [/\b(kemeja|shirt|blouse|blus)\b/, 'shirt'],
  [/\b(tank|tanktop|singlet|camisole|cami|vest|rompi)\b/, 'tank'],
];

/** No keyword → the category decides (the original mapping). */
function kindForCategory(product: Pick<Product, 'name' | 'category'>): GarmentKind {
  const name = product.name.toLowerCase();
  switch (product.category) {
    case 'outerwear':
      return 'blazer';
    case 'top':
      return name.includes('blazer') ? 'blazer' : 'overshirt';
    case 'bottom':
      return name.includes('wide') ? 'wideLeg' : 'trousers';
    case 'dress':
      return name.includes('wrap') || name.includes('midi') ? 'wrapDress' : 'slipDress';
    default:
      return 'overshirt';
  }
}

export function kindFor(product: Pick<Product, 'name' | 'category' | 'garmentType'>): GarmentKind {
  if (product.garmentType) return product.garmentType;
  const name = product.name.toLowerCase();
  for (const [re, kind] of NAME_RULES) {
    if (re.test(name)) return typeof kind === 'function' ? kind(name) : kind;
  }
  return kindForCategory(product);
}

function skirtLength(name: string): SkirtLength {
  const n = name.toLowerCase();
  if (/\bmaxi\b/.test(n)) return 'maxi';
  if (/\bmidi\b/.test(n)) return 'midi';
  if (/\b(mini|pendek)\b/.test(n)) return 'mini';
  return 'knee';
}

/** hem height per skirt length (torso units, hip line = 0) */
export const SKIRT_HEM: Record<SkirtLength, number> = {
  mini: -0.45,
  knee: -0.9,
  midi: -1.25,
  maxi: -1.65,
};

export function specFromProduct(
  product: Pick<Product, 'name' | 'category' | 'garmentType'>,
  size: ClothingSize = 'M'
): GarmentSpec {
  const kind = kindFor(product);
  const ease = SIZE_EASE[size] ?? 1;
  const group = GARMENT_GROUP[kind];
  const length = kind === 'skirt' ? skirtLength(product.name) : undefined;

  const frame =
    group === 'top'
      ? { centerY: 0.62, height: 2.4 }
      : kind === 'shorts'
        ? { centerY: -0.2, height: 1.6 }
        : group === 'bottom'
          ? { centerY: -0.8, height: 2.7 }
          : kind === 'skirt'
            ? { centerY: (0.3 + SKIRT_HEM[length!]) / 2, height: 0.9 - SKIRT_HEM[length!] }
            : kind === 'romper'
              ? { centerY: 0.3, height: 2.6 }
              : { centerY: -0.2, height: 4.0 };

  return {
    kind,
    category: product.category,
    ease,
    hasSleeves: (group === 'top' && kind !== 'tank') || group === 'onepiece',
    hasLegs: group === 'bottom' || group === 'onepiece',
    length,
    frame,
  };
}

/** Accessories (glasses, bags, …) are not garments: no body rig / cloth try-on. */
export function isTryOnGarment(product: Pick<Product, 'category'>): boolean {
  return product.category !== 'accessory';
}

export function sizeFromString(value: string | undefined): ClothingSize {
  return value && value in SIZE_EASE ? (value as ClothingSize) : 'M';
}
