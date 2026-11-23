import type { Product } from '@/types';

// ─── Products — Mapped ke dataset aktual ──────────────────────────────────────
// Dataset yang tersedia di /public/dataset/:
//   dress-001    → Suit with Corset (OBJ, 23MB) — 3ds Max, multi-color wireframe
//   dragon-001   → Dragon New Year Look (OBJ, 194MB) — Style3D, tekstur lengkap
//   outfit-001   → Orange Outfit Variant A (OBJ, 190MB) — CLO Virtual Fashion
//   outfit-002   → Orange Outfit Variant B (OBJ, 190MB) — CLO Virtual Fashion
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
      'Outfit Chinese New Year yang megah dengan motif naga. Model 3D dari Style3D dengan tekstur diffuse, normal map, roughness, dan metalness.',
    sizes: ['S', 'M', 'L', 'XL'],
    sizeChart: [
      { size: 'S', chest: 84, waist: 68, length: 145, sleeve: 58 },
      { size: 'M', chest: 88, waist: 72, length: 147, sleeve: 60 },
      { size: 'L', chest: 92, waist: 76, length: 149, sleeve: 62 },
      { size: 'XL', chest: 96, waist: 80, length: 151, sleeve: 64 },
    ],
  },
  {
    id: 'outfit-001',
    name: 'Sherpa Fleece Outfit A',
    category: 'outerwear',
    price: 1_890_000,
    colors: [
      { name: 'Original', hex: '#E8DED0' },
      { name: 'Cream', hex: '#F5F0E8' },
    ],
    images: [
      {
        src: '/images/products/outfit-001/front.jpg',
        alt: 'Sherpa Fleece Outfit A — tampak depan',
      },
    ],
    description:
      'Outfit lengkap dengan material Sherpa Faux Sheepskin Fleece. Model 3D dari CLO Virtual Fashion.',
    sizes: ['S', 'M', 'L', 'XL'],
    sizeChart: [
      { size: 'S', chest: 86, waist: 70, length: 68, sleeve: 60 },
      { size: 'M', chest: 90, waist: 74, length: 70, sleeve: 62 },
      { size: 'L', chest: 94, waist: 78, length: 72, sleeve: 64 },
      { size: 'XL', chest: 98, waist: 82, length: 74, sleeve: 66 },
    ],
  },
  {
    id: 'outfit-002',
    name: 'Sherpa Fleece Outfit B',
    category: 'outerwear',
    price: 1_890_000,
    colors: [
      { name: 'Original', hex: '#E8DED0' },
      { name: 'Warm Gray', hex: '#B0A898' },
    ],
    images: [
      {
        src: '/images/products/outfit-002/front.jpg',
        alt: 'Sherpa Fleece Outfit B — tampak depan',
      },
    ],
    description:
      'Outfit lengkap varian B dengan material Sherpa Faux Sheepskin Fleece. Model 3D dari CLO Virtual Fashion.',
    sizes: ['S', 'M', 'L', 'XL'],
    sizeChart: [
      { size: 'S', chest: 86, waist: 70, length: 68, sleeve: 60 },
      { size: 'M', chest: 90, waist: 74, length: 70, sleeve: 62 },
      { size: 'L', chest: 94, waist: 78, length: 72, sleeve: 64 },
      { size: 'XL', chest: 98, waist: 82, length: 74, sleeve: 66 },
    ],
  },
  {
    id: 'accessory-001',
    name: 'Retro Sunglasses',
    category: 'outerwear',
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
