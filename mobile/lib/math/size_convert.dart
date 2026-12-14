/// Konversi ukuran internasional berbasis lingkar dada/bust (pakaian wanita).
class SizeConversion {
  const SizeConversion({
    required this.letter,
    required this.eu,
    required this.us,
    required this.uk,
    required this.jp,
    required this.inch,
  });
  final String letter;
  final double eu;
  final double us;
  final double uk;
  final double jp;
  final double inch;
}

const double cmPerInch = 2.54;
double cmToInch(double cm) => cm / cmPerInch;
double inchToCm(double inch) => inch * cmPerInch;

const _letters = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

/// Interpolasi linier: setiap +4 cm dada = +2 ukuran EU (EU 34 ↔ dada 80 cm).
/// US = EU − 32, UK = EU − 28, JP = EU − 29.
SizeConversion convertBustSize(double bustCm) {
  final eu = 34 + (bustCm - 80) / 2;
  // Huruf: pusat tiap huruf pada 80, 84, 88, 92, 96, 100 → pembulatan ke pusat terdekat.
  final idx = (((bustCm - 80) / 4).round()).clamp(0, _letters.length - 1).toInt();
  return SizeConversion(
    letter: _letters[idx],
    eu: _round1(eu),
    us: _round1(eu - 32),
    uk: _round1(eu - 28),
    jp: _round1(eu - 29),
    inch: _round1(cmToInch(bustCm)),
  );
}

double _round1(double v) => (v * 10).round() / 10;
