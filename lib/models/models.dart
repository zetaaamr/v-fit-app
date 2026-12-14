import 'package:flutter/material.dart';

enum ClothingSize {
  xs('XS'),
  s('S'),
  m('M'),
  l('L'),
  xl('XL'),
  xxl('XXL');

  const ClothingSize(this.label);
  final String label;

  static ClothingSize? tryParse(String? v) {
    if (v == null) return null;
    for (final s in ClothingSize.values) {
      if (s.label == v) return s;
    }
    return null;
  }
}

enum ProductCategory {
  top('Atasan'),
  bottom('Bawahan'),
  dress('Dress'),
  outerwear('Outer'),
  accessory('Aksesori');

  const ProductCategory(this.label);
  final String label;
}

enum PreferredFit {
  slim('Slim fit', -2),
  regular('Regular fit', 0),
  relaxed('Relaxed fit', 2),
  oversized('Oversized fit', 4);

  const PreferredFit(this.label, this.adjustment);
  final String label;

  /// Penyesuaian kelonggaran (cm) terhadap target ease dasar.
  final int adjustment;

  static PreferredFit parse(String? v) =>
      PreferredFit.values.firstWhere((f) => f.name == v, orElse: () => PreferredFit.regular);
}

class ColorOption {
  const ColorOption(this.name, this.color);
  final String name;
  final Color color;
}

class SizeChartEntry {
  const SizeChartEntry({
    required this.size,
    required this.chest,
    required this.waist,
    required this.length,
    this.sleeve,
  });

  final ClothingSize size;
  final double chest;
  final double waist;
  final double length;
  final double? sleeve;
}

class Product {
  const Product({
    required this.id,
    required this.name,
    required this.category,
    required this.price,
    required this.colors,
    required this.imageAsset,
    required this.imageAlt,
    required this.description,
    required this.sizes,
    required this.sizeChart,
    this.material,
    this.care,
  });

  final String id;
  final String name;
  final ProductCategory category;
  final int price;
  final List<ColorOption> colors;
  final String imageAsset;
  final String imageAlt;
  final String description;
  final List<ClothingSize> sizes;
  final List<SizeChartEntry> sizeChart;

  /// Null = tidak ada di data; UI tidak menampilkan apa pun.
  final String? material;
  final String? care;
}

class UserMeasurements {
  const UserMeasurements({
    required this.height,
    required this.weight,
    required this.chest,
    required this.waist,
  });

  final double height; // cm
  final double weight; // kg
  final double chest; // cm
  final double waist; // cm

  UserMeasurements copyWith({double? height, double? weight, double? chest, double? waist}) =>
      UserMeasurements(
        height: height ?? this.height,
        weight: weight ?? this.weight,
        chest: chest ?? this.chest,
        waist: waist ?? this.waist,
      );

  Map<String, dynamic> toJson() =>
      {'height': height, 'weight': weight, 'chest': chest, 'waist': waist};

  factory UserMeasurements.fromJson(Map<String, dynamic> j) => UserMeasurements(
        height: (j['height'] as num).toDouble(),
        weight: (j['weight'] as num).toDouble(),
        chest: (j['chest'] as num).toDouble(),
        waist: (j['waist'] as num).toDouble(),
      );
}

class Look {
  const Look({
    required this.id,
    required this.productIds,
    required this.createdAt,
    required this.title,
  });

  final String id;
  final List<String> productIds;
  final DateTime createdAt;
  final String title;
}

/// Hasil try-on yang disimpan pengguna (gambar disimpan di penyimpanan aplikasi).
class SavedTryOn {
  const SavedTryOn({
    required this.id,
    required this.productId,
    required this.colorName,
    required this.size,
    required this.imagePath,
    required this.createdAt,
  });

  final String id;
  final String productId;
  final String colorName;
  final String size;
  final String imagePath;
  final DateTime createdAt;

  Map<String, dynamic> toJson() => {
        'id': id,
        'productId': productId,
        'colorName': colorName,
        'size': size,
        'imagePath': imagePath,
        'createdAt': createdAt.toIso8601String(),
      };

  factory SavedTryOn.fromJson(Map<String, dynamic> j) => SavedTryOn(
        id: j['id'] as String,
        productId: j['productId'] as String,
        colorName: j['colorName'] as String,
        size: j['size'] as String,
        imagePath: j['imagePath'] as String,
        createdAt: DateTime.parse(j['createdAt'] as String),
      );
}
