/// 1290000 → "Rp 1.290.000"
String formatPrice(int amount) {
  final s = amount.toString();
  final buf = StringBuffer();
  for (var i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 == 0) buf.write('.');
    buf.write(s[i]);
  }
  return 'Rp $buf';
}

String formatConfidence(double confidence) => '${(confidence * 100).round()}%';
