import 'package:flutter_test/flutter_test.dart';
import 'package:v_fit_mobile/math/body_metrics.dart';
import 'package:v_fit_mobile/math/combinatorics.dart';
import 'package:v_fit_mobile/math/fabric.dart';
import 'package:v_fit_mobile/math/fit.dart';
import 'package:v_fit_mobile/math/pricing.dart';
import 'package:v_fit_mobile/math/size_convert.dart';
import 'package:v_fit_mobile/math/statistics.dart';

void main() {
  group('BMI & berat ideal', () {
    test('BMI 56 kg / 165 cm ≈ 20,57 → Normal', () {
      final b = bmi(weightKg: 56, heightCm: 165);
      expect(b, closeTo(20.57, 0.01));
      expect(classifyBmi(b), BmiCategory.normal);
    });
    test('batas kategori WHO Asia-Pasifik', () {
      expect(classifyBmi(18.4), BmiCategory.underweight);
      expect(classifyBmi(18.5), BmiCategory.normal);
      expect(classifyBmi(23), BmiCategory.overweight);
      expect(classifyBmi(25), BmiCategory.obese1);
      expect(classifyBmi(30), BmiCategory.obese2);
    });
    test('rentang berat sehat 170 cm = 53,5 – 66,2 kg', () {
      final r = healthyWeightRange(170);
      expect(r.min, closeTo(53.465, 0.01));
      expect(r.max, closeTo(66.181, 0.01));
    });
    test('Devine wanita 165 cm ≈ 57,0 kg', () {
      expect(idealWeightDevine(heightCm: 165, male: false), closeTo(57.0, 0.1));
    });
  });

  group('Kalori', () {
    test('Mifflin-St Jeor wanita 56 kg, 165 cm, 22 th = 1.320,25 kkal', () {
      // 10×56 + 6,25×165 − 5×22 − 161 = 560 + 1031,25 − 110 − 161
      expect(bmrMifflinStJeor(weightKg: 56, heightCm: 165, age: 22, male: false), closeTo(1320.25, 1e-9));
    });
    test('TDEE = BMR × faktor aktivitas', () {
      expect(tdee(1320.25, ActivityLevel.moderate), closeTo(1320.25 * 1.55, 1e-9));
    });
    test('target turun BB = TDEE − 500 dan makro tidak negatif', () {
      final r = calorieTarget(
          weightKg: 70, heightCm: 175, age: 25, male: true,
          level: ActivityLevel.moderate, goal: CalorieGoal.lose);
      expect(r.target, closeTo(r.tdee - 500, 0.001));
      expect(r.carbG, greaterThan(0));
    });
  });

  group('Bentuk tubuh', () {
    test('hourglass', () => expect(classifyBodyShape(bust: 92, waist: 66, hip: 94), BodyShape.hourglass));
    test('pear', () => expect(classifyBodyShape(bust: 84, waist: 70, hip: 98), BodyShape.pear));
    test('inverted triangle', () => expect(classifyBodyShape(bust: 100, waist: 80, hip: 88), BodyShape.invertedTriangle));
    test('rectangle', () => expect(classifyBodyShape(bust: 90, waist: 72, hip: 91), BodyShape.rectangle));
    test('apple', () => expect(classifyBodyShape(bust: 96, waist: 90, hip: 95), BodyShape.apple));
  });

  group('Konversi ukuran', () {
    test('dada 88 cm → M / EU 38 / US 6 / UK 10 / JP 9', () {
      final c = convertBustSize(88);
      expect(c.letter, 'M');
      expect(c.eu, 38);
      expect(c.us, 6);
      expect(c.uk, 10);
      expect(c.jp, 9);
    });
    test('dada 80 → XS, 100 → XXL, di luar rentang dijepit', () {
      expect(convertBustSize(80).letter, 'XS');
      expect(convertBustSize(100).letter, 'XXL');
      expect(convertBustSize(60).letter, 'XS');
      expect(convertBustSize(130).letter, 'XXL');
    });
    test('cm ↔ inci', () {
      expect(cmToInch(25.4), closeTo(10, 1e-9));
      expect(inchToCm(10), closeTo(25.4, 1e-9));
    });
  });

  group('Harga', () {
    test('diskon bertingkat', () {
      expect(bulkDiscountPercent(1), 0);
      expect(bulkDiscountPercent(2), 5);
      expect(bulkDiscountPercent(4), 10);
      expect(bulkDiscountPercent(5), 15);
    });
    test('hitung total: 1 jaket 2.490.000, ongkir gratis, PPN 11%', () {
      final r = computePrice(items: const [LineItem(name: 'Jaket', unitPrice: 2490000, qty: 1)]);
      expect(r.gross, 2490000);
      expect(r.freeShipping, isTrue);
      expect(r.tax, 273900);
      expect(r.total, 2490000 + 273900);
    });
    test('voucher VFIT10 dibatasi maksimum 150.000', () {
      final r = computePrice(
        items: const [LineItem(name: 'Dress', unitPrice: 2000000, qty: 1)],
        voucher: findVoucher('vfit10'),
      );
      expect(r.voucherDiscount, 150000);
    });
    test('voucher gagal jika belanja kurang dari minimum', () {
      final r = computePrice(
        items: const [LineItem(name: 'Kacamata', unitPrice: 299000, qty: 1)],
        voucher: findVoucher('HEMAT50'),
      );
      expect(r.voucherDiscount, 0);
      expect(r.voucherMessage, contains('minimal'));
    });
    test('ongkir luar Jawa 3 kg = 35.000 + 2 × 9.000', () {
      final r = computePrice(
        items: const [LineItem(name: 'X', unitPrice: 100000, qty: 6, weightKg: 0.5)],
        zone: ShippingZone.luarJawa,
      );
      expect(r.shipping, 35000 + 2 * 9000);
    });
    test('cicilan anuitas: total bunga < flat pada bunga & tenor sama', () {
      final flat = flatInstallment(principal: 10000000, annualRatePercent: 12, months: 12);
      final ann = annuityInstallment(principal: 10000000, annualRatePercent: 12, months: 12);
      expect(flat.monthly, closeTo(11200000 / 12, 0.01));
      expect(ann.monthly, closeTo(888487.9, 0.5));
      expect(ann.totalInterest, lessThan(flat.totalInterest));
      expect(ann.rows.last.balance, closeTo(0, 0.01));
    });
  });

  group('Kombinatorika', () {
    test('faktorial, permutasi, kombinasi', () {
      expect(factorial(5), BigInt.from(120));
      expect(permutation(5, 2), BigInt.from(20));
      expect(combination(5, 2), BigInt.from(10));
      expect(combination(52, 5), BigInt.from(2598960));
      expect(combination(5, 7), BigInt.zero);
    });
    test('jumlah outfit', () {
      // (3×2 + 1) × (1+1) × (2+1) = 42
      expect(countOutfits(tops: 3, bottoms: 2, dresses: 1, outers: 1, accessories: 2), BigInt.from(42));
    });
    test('peluang', () {
      expect(randomPickProbability(BigInt.from(42)), closeTo(1 / 42, 1e-12));
      expect(atLeastOnce(0.5, 2), closeTo(0.75, 1e-12));
    });
  });

  group('Kain', () {
    test('luas bangun datar', () {
      expect(areaRectangle(3, 4), 12);
      expect(areaTriangle(6, 5), 15);
      expect(areaTrapezoid(4, 6, 3), 15);
      expect(areaCircle(1), closeTo(3.14159, 1e-4));
    });
    test('estimasi kemeja menghasilkan panjang & biaya positif', () {
      final e = estimateFabric(
        pattern: GarmentPattern.shirt, chest: 90, waist: 72, hip: 94,
        garmentLength: 65, sleeveLength: 58, fabricWidth: 110, pricePerMeter: 60000);
      expect(e.pieces.length, 3);
      expect(e.grossAreaCm2, closeTo(e.netAreaCm2 * 1.15, 1e-6));
      expect(e.lengthCm, closeTo(e.grossAreaCm2 / 110, 1e-6));
      expect(e.cost, greaterThan(0));
    });
    test('rok lingkaran: panjang kain ≥ diameter terluar', () {
      final e = estimateFabric(
        pattern: GarmentPattern.circleSkirt, chest: 90, waist: 70, hip: 94,
        garmentLength: 60, sleeveLength: 0, fabricWidth: 150, pricePerMeter: 50000);
      expect(e.lengthCm, greaterThanOrEqualTo(2 * (70 / (2 * 3.141592653589793) + 60)));
    });
  });

  group('Statistik', () {
    final x = [2.0, 4.0, 4.0, 4.0, 5.0, 5.0, 7.0, 9.0];
    test('mean, median, modus', () {
      expect(mean(x), 5);
      expect(median(x), 4.5);
      expect(mode(x), [4.0]);
      expect(mode([1.0, 2.0, 3.0]), isEmpty);
    });
    test('simpangan baku populasi = 2, sampel ≈ 2,138', () {
      expect(stdDev(x, sample: false), closeTo(2.0, 1e-9));
      expect(stdDev(x), closeTo(2.138, 0.001));
    });
    test('kuartil & outlier', () {
      final f = fiveNumberSummary([1, 2, 3, 4, 5, 6, 7, 8, 9, 100].map((e) => e.toDouble()).toList());
      expect(f.median, 5.5);
      expect(outliers([1, 2, 3, 4, 5, 6, 7, 8, 9, 100].map((e) => e.toDouble()).toList()), [100.0]);
    });
    test('regresi linier sempurna y = 2x + 1', () {
      final r = linearRegression([1, 2, 3, 4], [3, 5, 7, 9]);
      expect(r.slope, closeTo(2, 1e-12));
      expect(r.intercept, closeTo(1, 1e-12));
      expect(r.r2, closeTo(1, 1e-12));
      expect(r.predict(10), closeTo(21, 1e-12));
    });
    test('moving average', () {
      expect(movingAverage([1, 2, 3, 4], 2), [1.0, 1.5, 2.5, 3.5]);
    });
  });

  group('Fit & penempatan try-on', () {
    test('klasifikasi rasio dada garmen / badan', () {
      expect(analyzeFit(garmentChestCm: 84, bodyChestCm: 88).verdict, FitVerdict.tight);
      expect(analyzeFit(garmentChestCm: 92, bodyChestCm: 88).verdict, FitVerdict.perfect);
      expect(analyzeFit(garmentChestCm: 98, bodyChestCm: 88).verdict, FitVerdict.relaxed);
      expect(analyzeFit(garmentChestCm: 110, bodyChestCm: 88).verdict, FitVerdict.oversized);
      expect(analyzeFit(garmentChestCm: 98, bodyChestCm: 88).easeCm, 10);
    });
    test('skala piksel/meter: badan lebih besar → piksel/meter lebih kecil', () {
      final a = pixelsPerMeterForBody(stageWidth: 360, bodyChestCm: 80);
      final b = pixelsPerMeterForBody(stageWidth: 360, bodyChestCm: 100);
      expect(a, greaterThan(b));
      expect(pixelsPerMeterForBody(stageWidth: 360, bodyChestCm: 90) * 0.4, closeTo(360 * 0.56, 1e-9));
    });
  });
}
