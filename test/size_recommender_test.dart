import 'package:flutter_test/flutter_test.dart';
import 'package:v_fit_mobile/core/format.dart';
import 'package:v_fit_mobile/data/products.dart';
import 'package:v_fit_mobile/models/models.dart';
import 'package:v_fit_mobile/services/size_recommender.dart';

void main() {
  const anya = UserMeasurements(height: 165, weight: 56, chest: 88, waist: 70);

  SizeRecommendation rec(String id, UserMeasurements m, PreferredFit fit) =>
      recommendSize(measurements: m, preferredFit: fit, product: getProductById(id)!);

  group('recommendSize', () {
    test('jaket: dada 88 / pinggang 70 → S', () {
      expect(rec('jacket-001', anya, PreferredFit.regular).size, ClothingSize.s);
    });

    test('dress regular → M, oversized → L', () {
      expect(rec('dress-001', anya, PreferredFit.regular).size, ClothingSize.m);
      expect(rec('dress-001', anya, PreferredFit.oversized).size, ClothingSize.l);
    });

    test('badan besar → XL', () {
      const big = UserMeasurements(height: 175, weight: 85, chest: 105, waist: 95);
      expect(rec('jacket-001', big, PreferredFit.regular).size, ClothingSize.xl);
    });

    test('confidence selalu di antara 72% dan 97%', () {
      for (final p in products) {
        for (final f in PreferredFit.values) {
          final c = recommendSize(measurements: anya, preferredFit: f, product: p).confidence;
          expect(c, inInclusiveRange(0.72, 0.97));
        }
      }
    });

    test('penjelasan maksimal 3 baris dan alternatif maksimal 2', () {
      final r = rec('dress-001', anya, PreferredFit.regular);
      expect(r.explanation.length, lessThanOrEqualTo(3));
      expect(r.alternatives.length, lessThanOrEqualTo(2));
    });
  });

  group('formatPrice', () {
    test('memakai titik sebagai pemisah ribuan', () {
      expect(formatPrice(1290000), 'Rp 1.290.000');
      expect(formatPrice(299000), 'Rp 299.000');
      expect(formatPrice(0), 'Rp 0');
    });
  });
}
