/* ==========================================================================
   V-FIT — Central Type Definitions
   All domain types are defined here. Import from '@/types' throughout the app.
   ========================================================================== */

// ─── Primitive Unions ────────────────────────────────────────────────────────

export type ClothingSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';

export type ProductCategory =
  | 'top'
  | 'bottom'
  | 'dress'
  | 'outerwear'
  | 'accessory';

export type PreferredFit = 'slim' | 'regular' | 'relaxed' | 'oversized';

export type ColorSwatch = {
  name: string;
  hex: string;
};

// ─── Size Chart ───────────────────────────────────────────────────────────────

export type SizeChartEntry = {
  size: ClothingSize;
  /** chest circumference in cm */
  chest: number;
  /** waist circumference in cm */
  waist: number;
  /** garment length in cm */
  length: number;
  /** sleeve length in cm (optional — bottoms won't have this) */
  sleeve?: number;
};

// ─── Product ──────────────────────────────────────────────────────────────────

export type ProductImage = {
  src: string;
  alt: string;
};

export type Product = {
  id: string;
  name: string;
  category: ProductCategory;
  /** price in local currency units (e.g. 849000 = IDR 849,000) */
  price: number;
  colors: ColorSwatch[];
  images: ProductImage[];
  /**
   * Optional raster garment image for virtual try-on.
   * When present, `tryOnImageColor` should record which color this image
   * depicts so the correct asset is shown per selected color.
   */
  tryOnImage?: string;
  /**
   * The color name (matching a ColorSwatch.name) that the tryOnImage depicts.
   * When set, the raster image is used only for that color; other colors use
   * the SVG fallback. When absent, the raster image is treated as
   * color-unverified and the SVG fallback is always used.
   */
  tryOnImageColor?: string;
  description: string;
  sizes: ClothingSize[];
  sizeChart: SizeChartEntry[];
};

// ─── User ─────────────────────────────────────────────────────────────────────

export type UserMeasurements = {
  /** height in cm */
  height: number;
  /** weight in kg */
  weight: number;
  /** chest circumference in cm */
  chest: number;
  /** waist circumference in cm */
  waist: number;
};

export type User = {
  id: string;
  name: string;
  email: string;
  measurements: UserMeasurements;
  preferredFit: PreferredFit;
  /** Array of Look IDs */
  savedLooks: string[];
  /** Array of product IDs the user has virtually tried on */
  tryOnHistory: string[];
};

// ─── Look ─────────────────────────────────────────────────────────────────────

export type Look = {
  id: string;
  userId: string;
  /** Array of Product IDs that compose this look */
  products: string[];
  previewImage: string;
  createdAt: string; // ISO 8601 date string
};

// ─── Virtual Try-On ───────────────────────────────────────────────────────────

export type TryOnInput = {
  userId: string;
  productId: string;
  /** Local file path or data-URL of the user's uploaded photo */
  userPhoto: string;
};

export type TryOnResult = {
  /** Path or data-URL of the composited result image */
  resultImage: string;
  /** Confidence score 0–1 (for future AI integration) */
  confidence: number;
  /** The recommended size for this product given the user's measurements */
  sizeRecommendation: ClothingSize;
  /** ISO 8601 timestamp */
  timestamp: string;
};

// ─── UI State Helpers ─────────────────────────────────────────────────────────

export type LoadingState = 'idle' | 'loading' | 'success' | 'error';

export type ActionResult<T> =
  | { status: 'success'; data: T }
  | { status: 'error'; message: string };
