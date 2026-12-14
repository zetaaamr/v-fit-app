import 'dart:convert';
import 'dart:math';

import 'sha256.dart';

/// Hash kata sandi: SHA-256 bergaram dengan peregangan kunci (iterasi).
/// Catatan: untuk produksi gunakan backend + Argon2/bcrypt; ini cukup untuk
/// penyimpanan lokal pada aplikasi tugas (kata sandi tidak pernah disimpan polos).
class PasswordHasher {
  const PasswordHasher({this.iterations = 4000});
  final int iterations;

  String generateSalt([Random? random]) {
    final r = random ?? Random.secure();
    return toHex(List<int>.generate(16, (_) => r.nextInt(256)));
  }

  String hash(String password, String salt) {
    var digest = sha256Bytes(utf8.encode('$salt:$password'));
    for (var i = 1; i < iterations; i++) {
      digest = sha256Bytes([...digest, ...utf8.encode(salt)]);
    }
    return toHex(digest);
  }

  bool verify(String password, String salt, String expectedHash) {
    final h = hash(password, salt);
    // perbandingan waktu-konstan
    if (h.length != expectedHash.length) return false;
    var diff = 0;
    for (var i = 0; i < h.length; i++) {
      diff |= h.codeUnitAt(i) ^ expectedHash.codeUnitAt(i);
    }
    return diff == 0;
  }
}
