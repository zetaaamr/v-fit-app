import type { Product } from '@/types';

// ─── Products — Mapped ke dataset aktual ──────────────────────────────────────
// Dataset yang tersedia di /public/dataset/:
//   dress-001    → Suit with Corset (OBJ, 23MB) — 3ds Max, multi-color wireframe
//   dragon-001   → Dragon New Year Look (OBJ, 6.9MB) — CLO, material merah polos
//   trouser-001  → Women's Wide Leg Trouser (GLB, 14MB) — CLO, rajut bergaris
//   jacket-001   → Leather Biker Jacket (GLB, 1.4MB) — Blender, atlas PBR
//   accessory-001 → Retro Sunglasses (GLB, 74KB)

export const products: Product[] = [
  {
    id: 'dress-001',
    name: 'Suit with Corset',
    category: 'dress',
    price: 1_490_000,
    colors: [
      { name: 'Original', hex: '#D4C5B0' },
      { name: 'Onyx', hex: '#2C2C2C' },
      { name: 'Wine', hex: '#7B2D3E' },
    ],
    images: [
      {
        src: '/images/products/dress-001/front.jpg',
        alt: 'Suit with Corset — tampak depan',
      },
    ],
    description:
      'Gaun formal multi-piece dengan detail korset struktural, bolero, dan rok layered. Model 3D dari 3ds Max dengan warna asli multi-color.',
    sizes: ['XS', 'S', 'M', 'L'],
    sizeChart: [
      { size: 'XS', chest: 80, waist: 64, length: 140, sleeve: 0 },
      { size: 'S', chest: 84, waist: 68, length: 142, sleeve: 0 },
      { size: 'M', chest: 88, waist: 72, length: 143, sleeve: 0 },
      { size: 'L', chest: 92, waist: 76, length: 144, sleeve: 0 },
    ],
    // From model.mtl colours + OBJ area/height per material (mannequin #cccccc ignored):
    // skirt magenta 55% (dataset y .05–.80), bolero dark red .61–.86, corset coral
    // .49–.61, bra green .69–.80, narrow mint centre panel .39–.72; glossy (Ns 32, Ks .35).
    look: {
      fabric: 'satin',
      zones: [
        { from: 0.57, color: '#8fe057' }, // bra
        { from: 0.3, color: '#b11c95' }, // bodice
        { from: -0.11, color: '#e05555' }, // corset waist band
        { from: -99, color: '#b11c95' }, // skirt (everything below)
      ],
      panel: { color: '#56e0c5', top: 0.67, bottom: -0.49, halfWidth: 0.08 },
      trim: '#860606', // bolero colour on the straps
    },
  },
  {
    id: 'dragon-001',
    name: 'Dragon New Year Look',
    category: 'dress',
    price: 2_890_000,
    colors: [
      { name: 'Original', hex: '#C41E3A' },
      { name: 'Gold', hex: '#C9A96E' },
    ],
    images: [
      {
        src: '/images/products/dragon-001/front.jpg',
        alt: 'Dragon New Year Look — tampak depan',
      },
    ],
    description:
      'Outfit Chinese New Year dengan model 3D dan material merah polos.',
    sizes: ['S', 'M', 'L', 'XL'],
    sizeChart: [
      { size: 'S', chest: 84, waist: 68, length: 145, sleeve: 58 },
      { size: 'M', chest: 88, waist: 72, length: 147, sleeve: 60 },
      { size: 'L', chest: 92, waist: 76, length: 149, sleeve: 62 },
      { size: 'XL', chest: 96, waist: 80, length: 151, sleeve: 64 },
    ],
    // Real fabric from the dataset: bouclé knit cut from uniformDiffuse/uniformNormal
    // (scripts/make-fabric-tiles.ps1), roughness = MTL Pr 0.51. The tile is luminance
    // only, so the chosen swatch colours it.
    look: {
      fabric: 'boucle',
      roughness: 0.51,
      texture: {
        map: '/dataset/dragon-001/tile-diffuse.jpg',
        normal: '/dataset/dragon-001/tile-normal.png',
        repeat: 0.15,
      },
    },
  },
  {
    id: 'trouser-001',
    name: "Women's Wide Leg Trouser",
    category: 'bottom',
    price: 1_290_000,
    colors: [{ name: 'Original', hex: '#54100C' }],
    images: [
      {
        src: '/images/products/trouser-001/front.jpg',
        alt: "Women's Wide Leg Trouser — tampak depan",
      },
    ],
    description:
      'Celana wide leg rajut bergaris dengan pinggang serut dan bordir di ujung kaki. Model 3D dari CLO Virtual Fashion.',
    sizes: ['S', 'M', 'L', 'XL'],
    sizeChart: [
      { size: 'S', chest: 86, waist: 68, length: 104 },
      { size: 'M', chest: 90, waist: 72, length: 106 },
      { size: 'L', chest: 94, waist: 76, length: 108 },
      { size: 'XL', chest: 98, waist: 80, length: 110 },
    ],
    // MTL: rajut bergaris (stripes027), tali serut Kd #d4c1c4
    look: { fabric: 'rib', roughness: 0.85, trim: '#d4c1c4' },
  },
  {
    id: 'jacket-001',
    name: 'Leather Biker Jacket',
    category: 'outerwear',
    price: 2_490_000,
    colors: [{ name: 'Original', hex: '#7A2408' }],
    images: [
      {
        src: '/images/products/jacket-001/front.jpg',
        alt: 'Leather Biker Jacket — tampak depan',
      },
    ],
    description:
      'Jaket biker kulit full grain dengan panel quilting di bahu, siku, dan punggung.',
    sizes: ['S', 'M', 'L', 'XL'],
    sizeChart: [
      { size: 'S', chest: 92, waist: 80, length: 64, sleeve: 62 },
      { size: 'M', chest: 98, waist: 86, length: 66, sleeve: 63 },
      { size: 'L', chest: 104, waist: 92, length: 68, sleeve: 64 },
      { size: 'XL', chest: 110, waist: 98, length: 70, sleeve: 65 },
    ],
    // bentuk procedural hanya tampil sampai model asli termuat
    look: { fabric: 'nylon', roughness: 0.55, trim: '#d8d6d2', hardware: '#b8b8b8' },
  },
  {
    id: 'accessory-001',
    name: 'Retro Sunglasses',
    category: 'accessory',
    price: 299_000,
    colors: [
      { name: 'Gold', hex: '#C9A96E' },
      { name: 'Silver', hex: '#B0B0B0' },
    ],
    images: [
      {
        src: '/images/products/accessory-001/front.jpg',
        alt: 'Retro Sunglasses — tampak depan',
      },
    ],
    description: 'Kacamata retro dengan frame vintage yang elegan. File GLB siap render.',
    sizes: ['S', 'M', 'L'],
    sizeChart: [
      { size: 'S', chest: 0, waist: 0, length: 0, sleeve: 0 },
      { size: 'M', chest: 0, waist: 0, length: 0, sleeve: 0 },
      { size: 'L', chest: 0, waist: 0, length: 0, sleeve: 0 },
    ],
  },
];

export function getProductById(id: string): Product | undefined {
  return products.find((p) => p.id === id);
}

export function getProductsByCategory(category: string): Product[] {
  return products.filter((p) => p.category === category);
}
