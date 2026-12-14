import '../models/models.dart';
import 'garment_models.dart';

/// Menerjemahkan [Product] + ukuran terpilih menjadi parameter model 3D.
/// Dimensi diambil dari size chart produk, sehingga bentuk 3D mengikuti ukuran.
GarmentSpec specForProduct(Product p, ClothingSize size, {bool mannequin = false}) {
  final entry = p.sizeChart.firstWhere(
    (e) => e.size == size,
    orElse: () => p.sizeChart[p.sizeChart.length ~/ 2],
  );
  switch (p.category) {
    case ProductCategory.accessory:
      final idx = p.sizes.indexOf(size);
      final scale = 0.96 + 0.045 * (idx < 0 ? 1 : idx);
      return GarmentSpec(
          kind: GarmentKind.glasses, style: GarmentStyle.retroGlasses, sizeScale: scale, withMannequin: mannequin);
    case ProductCategory.bottom:
      return GarmentSpec(
        kind: GarmentKind.trousers,
        style: GarmentStyle.wideLeg,
        chestCm: entry.chest,
        waistCm: entry.waist,
        hipCm: entry.chest + 8,
        lengthCm: entry.length,
        withMannequin: mannequin,
      );
    case ProductCategory.outerwear:
      return GarmentSpec(
        kind: GarmentKind.outerwear,
        style: GarmentStyle.bikerJacket,
        chestCm: entry.chest,
        waistCm: entry.waist,
        hipCm: entry.waist + 4,
        lengthCm: entry.length,
        sleeveCm: entry.sleeve ?? 62,
        withMannequin: mannequin,
      );
    case ProductCategory.dress:
      final festive = p.id.startsWith('dragon');
      return GarmentSpec(
        kind: GarmentKind.dress,
        style: festive ? GarmentStyle.festiveRobe : GarmentStyle.corsetGown,
        chestCm: entry.chest,
        waistCm: entry.waist,
        hipCm: entry.chest + 6,
        lengthCm: entry.length,
        sleeveCm: festive ? (entry.sleeve ?? 60) : 0,
        withMannequin: mannequin,
      );
    case ProductCategory.top:
      return GarmentSpec(
        kind: GarmentKind.top,
        chestCm: entry.chest,
        waistCm: entry.waist,
        lengthCm: entry.length,
        sleeveCm: entry.sleeve ?? 58,
        withMannequin: mannequin,
      );
  }
}

/// Warna trim mengikuti produk: emas untuk kain gelap/berwarna, perak untuk frame perak.
int trimColorFor(Product p, ColorOption color) {
  if (p.category == ProductCategory.accessory) return color.color.toARGB32();
  return 0xFFD9B77A;
}
