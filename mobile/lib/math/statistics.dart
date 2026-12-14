import 'dart:math' as math;

double mean(List<double> x) => x.isEmpty ? 0 : x.reduce((a, b) => a + b) / x.length;

double median(List<double> x) {
  if (x.isEmpty) return 0;
  final s = [...x]..sort();
  final m = s.length ~/ 2;
  return s.length.isOdd ? s[m] : (s[m - 1] + s[m]) / 2;
}

/// Modus (bisa lebih dari satu nilai). Kosong jika semua nilai unik.
List<double> mode(List<double> x) {
  final counts = <double, int>{};
  for (final v in x) {
    counts[v] = (counts[v] ?? 0) + 1;
  }
  if (counts.isEmpty) return [];
  final maxC = counts.values.reduce(math.max);
  if (maxC == 1) return [];
  return counts.entries.where((e) => e.value == maxC).map((e) => e.key).toList()..sort();
}

double variance(List<double> x, {bool sample = true}) {
  if (x.length < 2) return 0;
  final m = mean(x);
  final ss = x.fold<double>(0, (s, v) => s + (v - m) * (v - m));
  return ss / (sample ? x.length - 1 : x.length);
}

double stdDev(List<double> x, {bool sample = true}) => math.sqrt(variance(x, sample: sample));

/// Persentil dengan interpolasi linier (metode R-7).
double percentile(List<double> x, double p) {
  if (x.isEmpty) return 0;
  final s = [...x]..sort();
  final pos = (s.length - 1) * p;
  final lo = pos.floor();
  final hi = pos.ceil();
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

class FiveNumber {
  const FiveNumber(this.min, this.q1, this.median, this.q3, this.max);
  final double min, q1, median, q3, max;
  double get iqr => q3 - q1;
  double get lowerFence => q1 - 1.5 * iqr;
  double get upperFence => q3 + 1.5 * iqr;
}

FiveNumber fiveNumberSummary(List<double> x) {
  final s = [...x]..sort();
  return FiveNumber(s.first, percentile(s, .25), percentile(s, .5), percentile(s, .75), s.last);
}

List<double> outliers(List<double> x) {
  if (x.length < 4) return [];
  final f = fiveNumberSummary(x);
  return x.where((v) => v < f.lowerFence || v > f.upperFence).toList();
}

class Regression {
  const Regression(this.slope, this.intercept, this.r, this.n);
  final double slope;
  final double intercept;
  final double r;
  final int n;
  double get r2 => r * r;
  double predict(double x) => slope * x + intercept;
}

/// Regresi linier kuadrat terkecil y = a·x + b dan koefisien korelasi Pearson r.
Regression linearRegression(List<double> x, List<double> y) {
  assert(x.length == y.length);
  final n = x.length;
  if (n < 2) return Regression(0, n == 1 ? y.first : 0, 0, n);
  final mx = mean(x), my = mean(y);
  var sxy = 0.0, sxx = 0.0, syy = 0.0;
  for (var i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) * (x[i] - mx);
    syy += (y[i] - my) * (y[i] - my);
  }
  if (sxx == 0) return Regression(0, my, 0, n);
  final slope = sxy / sxx;
  final r = syy == 0 ? 0.0 : sxy / math.sqrt(sxx * syy);
  return Regression(slope, my - slope * mx, r, n);
}

double zScore(double v, double mean, double sd) => sd == 0 ? 0 : (v - mean) / sd;

List<double> movingAverage(List<double> x, int window) {
  final out = <double>[];
  for (var i = 0; i < x.length; i++) {
    final from = math.max(0, i - window + 1);
    out.add(mean(x.sublist(from, i + 1)));
  }
  return out;
}
