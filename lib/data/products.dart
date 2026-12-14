import 'package:flutter/material.dart';

import '../models/models.dart';

const _xs = ClothingSize.xs;
const _s = ClothingSize.s;
const _m = ClothingSize.m;
const _l = ClothingSize.l;
const _xl = ClothingSize.xl;

/// Katalog produk (diport dari `src/data/products.ts`).
const List<Product> products = [
  Product(
    id: 'dress-001',
    name: 'Suit with Corset',
    category: ProductCategory.dress,
    price: 1490000,
    colors: [
      ColorOption('Original', Color(0xFFD4C5B0)),
      ColorOption('Onyx', Color(0xFF2C2C2C)),
      ColorOption('Wine', Color(0xFF7B2D3E)),
    ],
    imageAsset: 'assets/images/products/dress-001/front.jpg',
    imageAlt: 'Suit with Corset — tampak depan',
    description:
        'Gaun formal multi-piece dengan detail korset struktural, bolero, dan rok layered. Model 3D dari 3ds Max dengan warna asli multi-color.',
    sizes: [_xs, _s, _m, _l],
    sizeChart: [
      SizeChartEntry(size: _xs, chest: 80, waist: 64, length: 140, sleeve: 0),
      SizeChartEntry(size: _s, chest: 84, waist: 68, length: 142, sleeve: 0),
      SizeChartEntry(size: _m, chest: 88, waist: 72, length: 143, sleeve: 0),
      SizeChartEntry(size: _l, chest: 92, waist: 76, length: 144, sleeve: 0),
    ],
  ),
  Product(
    id: 'dragon-001',
    name: 'Dragon New Year Look',
    category: ProductCategory.dress,
    price: 2890000,
    colors: [
      ColorOption('Original', Color(0xFFC41E3A)),
      ColorOption('Gold', Color(0xFFC9A96E)),
    ],
    imageAsset: 'assets/images/products/dragon-001/front.jpg',
    imageAlt: 'Dragon New Year Look — tampak depan',
    description: 'Outfit Chinese New Year dengan model 3D dan material merah polos.',
    sizes: [_s, _m, _l, _xl],
    sizeChart: [
      SizeChartEntry(size: _s, chest: 84, waist: 68, length: 145, sleeve: 58),
      SizeChartEntry(size: _m, chest: 88, waist: 72, length: 147, sleeve: 60),
      SizeChartEntry(size: _l, chest: 92, waist: 76, length: 149, sleeve: 62),
      SizeChartEntry(size: _xl, chest: 96, waist: 80, length: 151, sleeve: 64),
    ],
  ),
  Product(
    id: 'trouser-001',
    name: "Women's Wide Leg Trouser",
    category: ProductCategory.bottom,
    price: 1290000,
    colors: [ColorOption('Original', Color(0xFF54100C))],
    imageAsset: 'assets/images/products/trouser-001/front.jpg',
    material: 'Rajut bergaris',
    imageAlt: "Women's Wide Leg Trouser — tampak depan",
    description:
        'Celana wide leg rajut bergaris dengan pinggang serut dan bordir di ujung kaki. Model 3D dari CLO Virtual Fashion.',
    sizes: [_s, _m, _l, _xl],
    sizeChart: [
      SizeChartEntry(size: _s, chest: 86, waist: 68, length: 104),
      SizeChartEntry(size: _m, chest: 90, waist: 72, length: 106),
      SizeChartEntry(size: _l, chest: 94, waist: 76, length: 108),
      SizeChartEntry(size: _xl, chest: 98, waist: 80, length: 110),
    ],
  ),
  Product(
    id: 'jacket-001',
    name: 'Leather Biker Jacket',
    category: ProductCategory.outerwear,
    price: 2490000,
    colors: [ColorOption('Original', Color(0xFF7A2408))],
    imageAsset: 'assets/images/products/jacket-001/front.jpg',
    material: 'Kulit full grain',
    imageAlt: 'Leather Biker Jacket — tampak depan',
    description: 'Jaket biker kulit full grain dengan panel quilting di bahu, siku, dan punggung.',
    sizes: [_s, _m, _l, _xl],
    sizeChart: [
      SizeChartEntry(size: _s, chest: 92, waist: 80, length: 64, sleeve: 62),
      SizeChartEntry(size: _m, chest: 98, waist: 86, length: 66, sleeve: 63),
      SizeChartEntry(size: _l, chest: 104, waist: 92, length: 68, sleeve: 64),
      SizeChartEntry(size: _xl, chest: 110, waist: 98, length: 70, sleeve: 65),
    ],
  ),
  Product(
    id: 'accessory-001',
    name: 'Retro Sunglasses',
    category: ProductCategory.accessory,
    price: 299000,
    colors: [
      ColorOption('Gold', Color(0xFFC9A96E)),
      ColorOption('Silver', Color(0xFFB0B0B0)),
    ],
    imageAsset: 'assets/images/products/accessory-001/front.jpg',
    imageAlt: 'Retro Sunglasses — tampak depan',
    description: 'Kacamata retro dengan frame vintage yang elegan.',
    sizes: [_s, _m, _l],
    sizeChart: [
      SizeChartEntry(size: _s, chest: 0, waist: 0, length: 0, sleeve: 0),
      SizeChartEntry(size: _m, chest: 0, waist: 0, length: 0, sleeve: 0),
      SizeChartEntry(size: _l, chest: 0, waist: 0, length: 0, sleeve: 0),
    ],
  ),
];

Product? getProductById(String id) {
  for (final p in products) {
    if (p.id == id) return p;
  }
  return null;
}
