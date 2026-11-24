import type { Product } from '@/types';

// ─── Products Mock Data ───────────────────────────────────────────────────────
// 6 products: 2 tops, 2 bottoms, 2 dresses
// Image paths follow the convention: /images/products/{id}/{filename}
// These will be populated with real photography in later visual phases.

export const products: Product[] = [
  // ── TOPS ──────────────────────────────────────────────────────────────────

  {
    id: 'top-001',
    name: 'Structured Linen Blazer',
    category: 'top',
    price: 1_290_000,
    colors: [
      { name: 'Cocoa', hex: '#684638' },
      { name: 'Ivory', hex: '#F5F0E8' },
      { name: 'Slate', hex: '#6B7280' },
    ],
    images: [
      {
        src: '/images/products/top-001/front.jpg',
        alt: 'Structured Linen Blazer — front view, Cocoa colorway',
      },
      {
        src: '/images/products/top-001/detail.jpg',
        alt: 'Structured Linen Blazer — collar and lapel detail',
      },
    ],
    tryOnImage: '/images/slb_coklat.jpeg',
    tryOnImageColor: 'Cocoa',
    description:
      'A relaxed-fit linen blazer with structured shoulders and a single-button closure. Crafted from washed linen for a sophisticated yet effortless silhouette.',
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    sizeChart: [
      { size: 'XS', chest: 84, waist: 72, length: 68, sleeve: 58 },
      { size: 'S',  chest: 88, waist: 76, length: 69, sleeve: 59 },
      { size: 'M',  chest: 92, waist: 80, length: 70, sleeve: 60 },
      { size: 'L',  chest: 96, waist: 84, length: 71, sleeve: 61 },
      { size: 'XL', chest: 100, waist: 88, length: 72, sleeve: 62 },
    ],
  },

  {
    id: 'top-002',
    name: 'Relaxed Cotton Overshirt',
    category: 'top',
    price: 649_000,
    colors: [
      { name: 'Ecru', hex: '#EDE8DC' },
      { name: 'Tobacco', hex: '#8B6F4E' },
    ],
    images: [
      {
        src: '/images/products/top-002/front.jpg',
        alt: 'Relaxed Cotton Overshirt — front view, Ecru colorway',
      },
      {
        src: '/images/products/top-002/back.jpg',
        alt: 'Relaxed Cotton Overshirt — back view',
      },
    ],
    description:
      'An oversized cotton overshirt with drop shoulders and a boxy silhouette. Versatile enough to wear as a light layer or a standalone piece.',
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    sizeChart: [
      { size: 'S',   chest: 106, waist: 104, length: 74, sleeve: 60 },
      { size: 'M',   chest: 112, waist: 110, length: 75, sleeve: 61 },
      { size: 'L',   chest: 118, waist: 116, length: 76, sleeve: 62 },
      { size: 'XL',  chest: 124, waist: 122, length: 77, sleeve: 63 },
      { size: 'XXL', chest: 130, waist: 128, length: 78, sleeve: 64 },
    ],
  },

  // ── BOTTOMS ───────────────────────────────────────────────────────────────

  {
    id: 'bottom-001',
    name: 'High-Rise Straight Trousers',
    category: 'bottom',
    price: 890_000,
    colors: [
      { name: 'Chalk', hex: '#F0ECE3' },
      { name: 'Caramel', hex: '#C4955A' },
      { name: 'Charcoal', hex: '#3C3C3C' },
    ],
    images: [
      {
        src: '/images/products/bottom-001/front.jpg',
        alt: 'High-Rise Straight Trousers — front view, Chalk colorway',
      },
      {
        src: '/images/products/bottom-001/side.jpg',
        alt: 'High-Rise Straight Trousers — side view showing silhouette',
      },
    ],
    description:
      'Tailored high-rise trousers in a straight-leg cut. The fabric has a gentle drape with a clean, pressed finish that works from office to evening.',
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    sizeChart: [
      { size: 'XS', chest: 0, waist: 64, length: 100 },
      { size: 'S',  chest: 0, waist: 68, length: 101 },
      { size: 'M',  chest: 0, waist: 72, length: 102 },
      { size: 'L',  chest: 0, waist: 76, length: 103 },
      { size: 'XL', chest: 0, waist: 80, length: 104 },
    ],
  },

  {
    id: 'bottom-002',
    name: 'Wide-Leg Linen Pants',
    category: 'bottom',
    price: 749_000,
    colors: [
      { name: 'Dune', hex: '#C8B89A' },
      { name: 'Forest', hex: '#4A5E4A' },
    ],
    images: [
      {
        src: '/images/products/bottom-002/front.jpg',
        alt: 'Wide-Leg Linen Pants — front view, Dune colorway',
      },
    ],
    description:
      'Relaxed wide-leg pants crafted from breathable linen. A relaxed, airy silhouette ideal for warm weather and editorial styling.',
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    sizeChart: [
      { size: 'XS',  chest: 0, waist: 62, length: 108 },
      { size: 'S',   chest: 0, waist: 66, length: 109 },
      { size: 'M',   chest: 0, waist: 70, length: 110 },
      { size: 'L',   chest: 0, waist: 74, length: 111 },
      { size: 'XL',  chest: 0, waist: 78, length: 112 },
      { size: 'XXL', chest: 0, waist: 82, length: 113 },
    ],
  },

  // ── DRESSES ───────────────────────────────────────────────────────────────

  {
    id: 'dress-001',
    name: 'Slip Maxi Dress',
    category: 'dress',
    price: 1_090_000,
    colors: [
      { name: 'Parchment', hex: '#E8E0D0' },
      { name: 'Mocha', hex: '#7D5C45' },
    ],
    images: [
      {
        src: '/images/products/dress-001/front.jpg',
        alt: 'Slip Maxi Dress — full-length front view, Parchment colorway',
      },
      {
        src: '/images/products/dress-001/detail.jpg',
        alt: 'Slip Maxi Dress — neckline and strap detail',
      },
    ],
    description:
      'A fluid satin-finish maxi dress with adjustable straps and a subtle bias cut. Effortlessly elevated for any occasion.',
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    sizeChart: [
      { size: 'XS', chest: 80, waist: 64, length: 140 },
      { size: 'S',  chest: 84, waist: 68, length: 141 },
      { size: 'M',  chest: 88, waist: 72, length: 142 },
      { size: 'L',  chest: 92, waist: 76, length: 143 },
      { size: 'XL', chest: 96, waist: 80, length: 144 },
    ],
  },

  {
    id: 'dress-002',
    name: 'Wrap Midi Dress',
    category: 'dress',
    price: 949_000,
    colors: [
      { name: 'Clay', hex: '#B87D6A' },
      { name: 'Sage', hex: '#8A9B7E' },
      { name: 'Cream', hex: '#F2EDE4' },
    ],
    images: [
      {
        src: '/images/products/dress-002/front.jpg',
        alt: 'Wrap Midi Dress — front view, Clay colorway',
      },
      {
        src: '/images/products/dress-002/back.jpg',
        alt: 'Wrap Midi Dress — back view showing tie detail',
      },
    ],
    description:
      'A classic wrap midi dress in a lightweight woven fabric. The adjustable tie waist creates a universally flattering silhouette.',
    sizes: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
    sizeChart: [
      { size: 'XS',  chest: 82, waist: 66, length: 110 },
      { size: 'S',   chest: 86, waist: 70, length: 111 },
      { size: 'M',   chest: 90, waist: 74, length: 112 },
      { size: 'L',   chest: 94, waist: 78, length: 113 },
      { size: 'XL',  chest: 98, waist: 82, length: 114 },
      { size: 'XXL', chest: 102, waist: 86, length: 115 },
    ],
  },
];

export const getProductById = (id: string): Product | undefined =>
  products.find((p) => p.id === id);
