/// Perhitungan kecocokan (fit) garmen terhadap badan dan penempatan di layar try-on.

enum FitVerdict {
  tight('Ketat'),
  perfect('Pas'),
  relaxed('Longgar nyaman'),
  oversized('Oversize');

  const FitVerdict(this.label);
  final String label;
}

class FitAnalysis {
  const FitAnalysis(this.ratio, this.easeCm, this.verdict);
  final double ratio; // lingkar dada garmen / lingkar dada badan
  final double easeCm; // selisih (kelonggaran) dalam cm
  final FitVerdict verdict;
}

/// ratio = dada garmen ÷ dada badan.
///  < 1,00 → ketat · 1,00–1,08 → pas · 1,08–1,18 → longgar nyaman · > 1,18 → oversize
FitAnalysis analyzeFit({required double garmentChestCm, required double bodyChestCm}) {
  final r = garmentChestCm / bodyChestCm;
  final v = r < 1.0
      ? FitVerdict.tight
      : r <= 1.08
          ? FitVerdict.perfect
          : r <= 1.18
              ? FitVerdict.relaxed
              : FitVerdict.oversized;
  return FitAnalysis(r, garmentChestCm - bodyChestCm, v);
}

/// Piksel per meter agar bahu badan pengguna (≈ 0,4 m × dada/90) tepat selebar panduan
/// siluet di layar (56 % lebar panggung). Garmen yang lebih besar otomatis tampak lebih lebar.
double pixelsPerMeterForBody({required double stageWidth, required double bodyChestCm}) {
  final bodyShoulderMeters = 0.4 * bodyChestCm / 90;
  return stageWidth * 0.56 / bodyShoulderMeters;
}

/// Kacamata: lebar kepala di panduan = 17 % lebar panggung ↔ ±0,15 m.
double pixelsPerMeterForGlasses(double stageWidth) => stageWidth * 0.17 / 0.15;
