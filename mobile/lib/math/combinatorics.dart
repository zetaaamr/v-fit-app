/// Kombinatorika untuk fitur Mix & Match.
BigInt factorial(int n) {
  if (n < 0) throw ArgumentError('n harus ≥ 0');
  var r = BigInt.one;
  for (var i = 2; i <= n; i++) {
    r *= BigInt.from(i);
  }
  return r;
}

/// Permutasi P(n, r) = n! / (n − r)!
BigInt permutation(int n, int r) {
  if (r < 0 || r > n) return BigInt.zero;
  var res = BigInt.one;
  for (var i = 0; i < r; i++) {
    res *= BigInt.from(n - i);
  }
  return res;
}

/// Kombinasi C(n, r) = n! / (r! (n − r)!), dihitung multiplikatif agar tidak overflow.
BigInt combination(int n, int r) {
  if (r < 0 || r > n) return BigInt.zero;
  final k = r > n - r ? n - r : r;
  var res = BigInt.one;
  for (var i = 1; i <= k; i++) {
    res = res * BigInt.from(n - k + i) ~/ BigInt.from(i);
  }
  return res;
}

/// Jumlah outfit dengan kaidah perkalian:
///  inti = atasan × bawahan  +  dress           (salah satu gaya)
///  outer opsional  → (outer + 1)  (pilihan "tanpa outer")
///  aksesori opsional → (aksesori + 1)
BigInt countOutfits({
  required int tops,
  required int bottoms,
  required int dresses,
  required int outers,
  required int accessories,
}) {
  final core = BigInt.from(tops) * BigInt.from(bottoms) + BigInt.from(dresses);
  return core * BigInt.from(outers + 1) * BigInt.from(accessories + 1);
}

/// Peluang memilih satu outfit favorit secara acak = 1 / total.
double randomPickProbability(BigInt total) => total == BigInt.zero ? 0 : 1 / total.toDouble();

/// Peluang paling sedikit satu dari [k] percobaan acak berhasil: 1 − (1 − p)^k.
double atLeastOnce(double p, int k) {
  var q = 1.0;
  for (var i = 0; i < k; i++) {
    q *= (1 - p);
  }
  return 1 - q;
}
