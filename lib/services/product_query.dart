import 'package:flutter/painting.dart';

import '../models/models.dart';

enum ProductSort {
  relevant('Relevan'),
  priceLow('Harga terendah'),
  priceHigh('Harga tertinggi'),
  newest('Terbaru');

  const ProductSort(this.label);
  final String label;
}

/// Semua warna di katalog (nama → warna), urut kemunculan.
Map<String, Color> catalogColors(List<Product> source) => {
      for (final p in source)
        for (final c in p.colors) c.name: c.color,
    };

/// Search + filter + sort Explore. [priceOf] = harga yang tampil (sudah diskon admin).
List<Product> queryProducts(
  List<Product> source, {
  required int Function(Product) priceOf,
  String text = '',
  ProductCategory? category,
  ClothingSize? size,
  String? colorName,
  int? minPrice,
  int? maxPrice,
  Set<String>? onlyIds,
  ProductSort sort = ProductSort.relevant,
}) {
  final q = text.trim().toLowerCase();
  final out = source.where((p) {
    final price = priceOf(p);
    return (q.isEmpty ||
            p.name.toLowerCase().contains(q) ||
            p.category.label.toLowerCase().contains(q) ||
            p.description.toLowerCase().contains(q)) &&
        (category == null || p.category == category) &&
        (size == null || p.sizes.contains(size)) &&
        (colorName == null || p.colors.any((c) => c.name == colorName)) &&
        (minPrice == null || price >= minPrice) &&
        (maxPrice == null || price <= maxPrice) &&
        (onlyIds == null || onlyIds.contains(p.id));
  }).toList();

  switch (sort) {
    case ProductSort.relevant:
      break;
    case ProductSort.priceLow:
      out.sort((a, b) => priceOf(a).compareTo(priceOf(b)));
    case ProductSort.priceHigh:
      out.sort((a, b) => priceOf(b).compareTo(priceOf(a)));
    case ProductSort.newest:
      // shortcut: produk belum punya tanggal rilis, jadi item yang ditambahkan terakhir di katalog dianggap terbaru; ganti dengan createdAt dari backend.
      final index = {for (var i = 0; i < source.length; i++) source[i].id: i};
      out.sort((a, b) => index[b.id]!.compareTo(index[a.id]!));
  }
  return out;
}
