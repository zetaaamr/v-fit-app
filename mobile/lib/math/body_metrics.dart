import 'dart:math' as math;

/// Kategori BMI menurut kriteria WHO Asia-Pasifik.
enum BmiCategory {
  underweight('Kurus', 'BMI < 18,5'),
  normal('Normal', '18,5 ≤ BMI < 23'),
  overweight('Berat berlebih', '23 ≤ BMI < 25'),
  obese1('Obesitas I', '25 ≤ BMI < 30'),
  obese2('Obesitas II', 'BMI ≥ 30');

  const BmiCategory(this.label, this.rule);
  final String label;
  final String rule;
}

/// BMI = berat (kg) / tinggi (m)².
double bmi({required double weightKg, required double heightCm}) {
  final h = heightCm / 100;
  if (h <= 0) throw ArgumentError('Tinggi harus > 0');
  return weightKg / (h * h);
}

BmiCategory classifyBmi(double value) {
  if (value < 18.5) return BmiCategory.underweight;
  if (value < 23) return BmiCategory.normal;
  if (value < 25) return BmiCategory.overweight;
  if (value < 30) return BmiCategory.obese1;
  return BmiCategory.obese2;
}

/// Rentang berat sehat: berat yang menghasilkan BMI 18,5 – 22,9 pada tinggi tertentu.
({double min, double max}) healthyWeightRange(double heightCm) {
  final h = heightCm / 100;
  return (min: 18.5 * h * h, max: 22.9 * h * h);
}

/// Berat ideal rumus Devine (1974). Tinggi dikonversi ke inci.
double idealWeightDevine({required double heightCm, required bool male}) {
  final inchesOver5ft = math.max(0.0, heightCm / 2.54 - 60);
  return (male ? 50.0 : 45.5) + 2.3 * inchesOver5ft;
}

enum ActivityLevel {
  sedentary('Jarang olahraga', 1.2),
  light('Ringan (1–3×/minggu)', 1.375),
  moderate('Sedang (3–5×/minggu)', 1.55),
  active('Berat (6–7×/minggu)', 1.725),
  athlete('Sangat berat / atlet', 1.9);

  const ActivityLevel(this.label, this.factor);
  final String label;
  final double factor;
}

enum CalorieGoal {
  lose('Turun berat badan', -500),
  maintain('Pertahankan', 0),
  gain('Naik berat badan', 300);

  const CalorieGoal(this.label, this.delta);
  final String label;
  final int delta;
}

/// BMR persamaan Mifflin–St Jeor: 10W + 6,25H − 5A + s (s = +5 pria, −161 wanita).
double bmrMifflinStJeor({
  required double weightKg,
  required double heightCm,
  required int age,
  required bool male,
}) =>
    10 * weightKg + 6.25 * heightCm - 5 * age + (male ? 5 : -161);

/// TDEE = BMR × faktor aktivitas.
double tdee(double bmr, ActivityLevel level) => bmr * level.factor;

class CalorieResult {
  const CalorieResult(this.bmr, this.tdee, this.target, this.proteinG, this.fatG, this.carbG);
  final double bmr;
  final double tdee;
  final double target;
  final double proteinG;
  final double fatG;
  final double carbG;
}

/// Target kalori + pembagian makro (protein 1,8 g/kg, lemak 25 % kalori, sisanya karbo).
CalorieResult calorieTarget({
  required double weightKg,
  required double heightCm,
  required int age,
  required bool male,
  required ActivityLevel level,
  required CalorieGoal goal,
}) {
  final b = bmrMifflinStJeor(weightKg: weightKg, heightCm: heightCm, age: age, male: male);
  final t = tdee(b, level);
  final target = math.max(1200.0, t + goal.delta);
  final protein = 1.8 * weightKg;
  final fat = target * 0.25 / 9;
  final carb = math.max(0.0, (target - protein * 4 - fat * 9) / 4);
  return CalorieResult(b, t, target, protein, fat, carb);
}

/// Rasio pinggang-pinggul (WHR).
double waistHipRatio(double waist, double hip) => waist / hip;

enum BodyShape {
  hourglass('Hourglass (jam pasir)',
      'Dada & pinggul seimbang dengan pinggang ramping. Cocok: potongan fitted, wrap dress, high-waist.'),
  pear('Pear (buah pir)',
      'Pinggul lebih besar dari dada. Cocok: atasan bervolume/berdetail bahu, bawahan A-line gelap.'),
  invertedTriangle('Inverted triangle',
      'Dada/bahu lebih besar dari pinggul. Cocok: bawahan wide-leg/bervolume, atasan V-neck simpel.'),
  rectangle('Rectangle (persegi panjang)',
      'Dada, pinggang, pinggul relatif sejajar. Cocok: peplum, layering, ikat pinggang untuk membentuk lekuk.'),
  apple('Apple (apel)',
      'Pinggang paling dominan. Cocok: empire waist, potongan lurus longgar, V-neck.');

  const BodyShape(this.label, this.advice);
  final String label;
  final String advice;
}

/// Klasifikasi bentuk tubuh dengan logika bercabang berbasis rasio.
///  1. |dada/pinggul − 1| ≤ 5 % dan pinggang/dada ≤ 0,75 → hourglass
///  2. pinggul/dada > 1,05 → pear
///  3. dada/pinggul > 1,05 → inverted triangle
///  4. pinggang/max(dada, pinggul) ≥ 0,85 → apple
///  5. selain itu → rectangle
BodyShape classifyBodyShape({required double bust, required double waist, required double hip}) {
  final bustHip = bust / hip;
  final waistRatio = waist / math.max(bust, hip);
  if ((bustHip - 1).abs() <= 0.05 && waist / bust <= 0.75) return BodyShape.hourglass;
  if (hip / bust > 1.05) return BodyShape.pear;
  if (bustHip > 1.05) return BodyShape.invertedTriangle;
  if (waistRatio >= 0.85) return BodyShape.apple;
  return BodyShape.rectangle;
}
