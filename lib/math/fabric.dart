import 'dart:math' as math;

/// Satu potongan pola dengan luas (cm²).
class PatternPiece {
  const PatternPiece(this.name, this.areaCm2, this.formula);
  final String name;
  final double areaCm2;
  final String formula;
}

double areaRectangle(double w, double h) => w * h;
double areaTriangle(double b, double h) => 0.5 * b * h;
double areaTrapezoid(double a, double b, double h) => 0.5 * (a + b) * h;
double areaCircle(double r) => math.pi * r * r;
double areaRing(double outer, double inner) => math.pi * (outer * outer - inner * inner);

/// Luas pola setelah ditambah kampuh [seam] cm di semua sisi (aproksimasi persegi panjang pembatas).
double withSeamRect(double w, double h, double seam) => (w + 2 * seam) * (h + 2 * seam);

enum GarmentPattern { shirt, trousers, circleSkirt }

class FabricEstimate {
  const FabricEstimate({
    required this.pieces,
    required this.netAreaCm2,
    required this.grossAreaCm2,
    required this.lengthCm,
    required this.cost,
  });
  final List<PatternPiece> pieces;
  final double netAreaCm2;
  final double grossAreaCm2;
  final double lengthCm;
  final int cost;
}

/// Perkiraan kebutuhan kain.
///  luas bersih  = Σ luas potongan (+ kampuh)
///  luas kotor   = luas bersih × (1 + sisa 15 %)
///  panjang kain = luas kotor / lebar kain
///  biaya        = panjang (m) × harga per meter
FabricEstimate estimateFabric({
  required GarmentPattern pattern,
  required double chest,
  required double waist,
  required double hip,
  required double garmentLength,
  required double sleeveLength,
  required double fabricWidth,
  required int pricePerMeter,
  double seam = 1.5,
  double wasteFactor = 0.15,
}) {
  final pieces = <PatternPiece>[];
  switch (pattern) {
    case GarmentPattern.shirt:
      final w = chest / 4 + 6; // seperempat lingkar dada + kelonggaran 6 cm
      pieces.add(PatternPiece('Badan depan ×1', withSeamRect(w * 2, garmentLength, seam),
          '(2×${_n(w)} + 2×$seam) × (${_n(garmentLength)} + 2×$seam)'));
      pieces.add(PatternPiece('Badan belakang ×1', withSeamRect(w * 2, garmentLength, seam), 'sama dengan depan'));
      final sw = chest / 6 + 4;
      pieces.add(PatternPiece('Lengan ×2', 2 * withSeamRect(sw, sleeveLength, seam),
          '2 × (${_n(sw)} + 2×$seam) × (${_n(sleeveLength)} + 2×$seam)'));
    case GarmentPattern.trousers:
      final w = hip / 4 + 5;
      final legTop = hip / 4 + 4;
      final legBottom = hip / 6;
      pieces.add(PatternPiece('Kaki depan ×2', 2 * (areaTrapezoid(legTop, legBottom, garmentLength) + 2 * seam * garmentLength),
          '2 × [½(${_n(legTop)}+${_n(legBottom)}) × ${_n(garmentLength)} + kampuh]'));
      pieces.add(PatternPiece('Kaki belakang ×2', 2 * (areaTrapezoid(w, legBottom, garmentLength) + 2 * seam * garmentLength),
          '2 × [½(${_n(w)}+${_n(legBottom)}) × ${_n(garmentLength)} + kampuh]'));
      pieces.add(PatternPiece('Pinggang', withSeamRect(waist + 4, 5, seam), '(${_n(waist + 4)}+2×$seam) × (5+2×$seam)'));
    case GarmentPattern.circleSkirt:
      final r = waist / (2 * math.pi); // jari-jari lingkaran pinggang
      final outer = r + garmentLength;
      pieces.add(PatternPiece('Rok lingkaran penuh', areaRing(outer, r),
          'π × (${_n(outer)}² − ${_n(r)}²)'));
      pieces.add(PatternPiece('Pinggang', withSeamRect(waist + 4, 5, seam), '(${_n(waist + 4)}+2×$seam) × (5+2×$seam)'));
  }
  final net = pieces.fold<double>(0, (s, p) => s + p.areaCm2);
  final gross = net * (1 + wasteFactor);
  var length = gross / fabricWidth;
  if (pattern == GarmentPattern.circleSkirt) {
    // Lingkaran penuh butuh minimal 2R + kampuh pada lebar kain.
    final r = waist / (2 * math.pi);
    length = math.max(length, 2 * (r + garmentLength) + 2 * seam);
  }
  final cost = (length / 100 * pricePerMeter).round();
  return FabricEstimate(
    pieces: pieces,
    netAreaCm2: net,
    grossAreaCm2: gross,
    lengthCm: length,
    cost: cost,
  );
}

String _n(double v) => v.toStringAsFixed(1);
