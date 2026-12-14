import 'dart:math' as math;

import '../models/models.dart';

/// Hasil rekomendasi ukuran.
class SizeRecommendation {
  const SizeRecommendation({
    required this.size,
    required this.confidence,
    required this.explanation,
    required this.alternatives,
  });

  final ClothingSize size;
  final double confidence;
  final List<String> explanation;
  final List<({ClothingSize size, double score})> alternatives;
}

double _dimensionScore(double body, double garment, double tolerance) {
  if (garment <= 0) return 0.75;
  final difference = garment - body;
  if (difference < -2) return 0;
  if (difference <= tolerance) return 1;
  final penalty = math.min(1.0, (difference - tolerance) / (tolerance * 2));
  return 1 - penalty;
}

double _sizeScore(UserMeasurements m, PreferredFit fit, SizeChartEntry e) {
  final targetEase = (4 + fit.adjustment).toDouble();
  final chestEase = e.chest > 0 ? math.max(0.0, e.chest - m.chest) : targetEase;
  final tolerance = math.max(4.0, targetEase);

  final chestScore = _dimensionScore(m.chest, e.chest, tolerance);
  final waistScore = _dimensionScore(m.waist, e.waist, tolerance);
  final easeScore = math.max(0.0, 1 - (chestEase - targetEase).abs() / 12) * 0.25;

  return chestScore * 0.4 + waistScore * 0.35 + easeScore;
}

double _confidence(double best, double? second) {
  final separation = second == null ? 0.08 : math.max(0.0, best - second);
  final c = 0.78 + best * 0.13 + separation * 0.45;
  return math.min(0.97, math.max(0.72, c));
}

List<String> _explain(UserMeasurements m, PreferredFit fit, SizeChartEntry e) {
  final out = <String>[];
  if (e.chest > 0) {
    final d = e.chest - m.chest;
    if (d >= 4) {
      out.add('Lingkar dada memberi ruang yang nyaman.');
    } else if (d >= 0) {
      out.add('Lingkar dada sangat pas.');
    }
  }
  if (e.waist > 0) {
    final d = e.waist - m.waist;
    if (d >= 4) {
      out.add('Lingkar pinggang memberi ruang yang nyaman.');
    } else if (d >= 0) {
      out.add('Lingkar pinggang sangat pas.');
    }
  }
  out.add('Preferensi ${fit.label.toLowerCase()} ikut diperhitungkan.');
  if (e.length > 0) {
    out.add('Panjang pakaian ${e.length.round()} cm.');
  }
  return out.take(3).toList();
}

/// Port langsung dari `src/lib/size/index.ts`.
SizeRecommendation recommendSize({
  required UserMeasurements measurements,
  required PreferredFit preferredFit,
  required Product product,
}) {
  final scored = product.sizeChart
      .where((e) => product.sizes.contains(e.size))
      .map((e) => (entry: e, score: _sizeScore(measurements, preferredFit, e)))
      .toList()
    ..sort((a, b) => b.score.compareTo(a.score));

  if (scored.isEmpty) {
    return SizeRecommendation(
      size: product.sizes.isNotEmpty ? product.sizes.first : ClothingSize.m,
      confidence: 0.72,
      explanation: const ['Ukuran default dipilih karena produk ini belum punya tabel ukuran lengkap.'],
      alternatives: const [],
    );
  }

  final best = scored.first;
  final second = scored.length > 1 ? scored[1] : null;

  return SizeRecommendation(
    size: best.entry.size,
    confidence: _confidence(best.score, second?.score),
    explanation: _explain(measurements, preferredFit, best.entry),
    alternatives: scored
        .skip(1)
        .take(2)
        .map((s) => (size: s.entry.size, score: s.score))
        .toList(),
  );
}
