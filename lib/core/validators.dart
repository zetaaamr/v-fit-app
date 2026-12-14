/// Validasi form — mengembalikan pesan error (Bahasa Indonesia) atau null jika valid.
class Validators {
  Validators._();

  static final _email = RegExp(r'^[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]+)+$');

  static String? name(String? v) {
    final s = (v ?? '').trim();
    if (s.isEmpty) return 'Nama wajib diisi';
    if (s.length < 3) return 'Nama minimal 3 karakter';
    if (s.length > 40) return 'Nama maksimal 40 karakter';
    return null;
  }

  static String? email(String? v) {
    final s = (v ?? '').trim();
    if (s.isEmpty) return 'Email wajib diisi';
    if (!_email.hasMatch(s)) return 'Format email tidak valid';
    return null;
  }

  static String? password(String? v) {
    final s = v ?? '';
    if (s.isEmpty) return 'Kata sandi wajib diisi';
    if (s.length < 6) return 'Minimal 6 karakter';
    if (!RegExp(r'[A-Za-z]').hasMatch(s) || !RegExp(r'\d').hasMatch(s)) {
      return 'Harus mengandung huruf dan angka';
    }
    return null;
  }

  static String? confirm(String? v, String original) {
    if ((v ?? '').isEmpty) return 'Ulangi kata sandi';
    if (v != original) return 'Kata sandi tidak sama';
    return null;
  }

  /// Skor kekuatan 0–4: panjang ≥ 8, huruf besar, angka, simbol.
  static int passwordStrength(String s) {
    var score = 0;
    if (s.length >= 8) score++;
    if (RegExp(r'[A-Z]').hasMatch(s) && RegExp(r'[a-z]').hasMatch(s)) score++;
    if (RegExp(r'\d').hasMatch(s)) score++;
    if (RegExp(r'[^A-Za-z0-9]').hasMatch(s)) score++;
    return score;
  }
}
