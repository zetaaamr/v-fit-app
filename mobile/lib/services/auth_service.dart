import 'dart:convert';
import 'dart:math';

import '../core/validators.dart';
import '../models/user_account.dart';
import 'key_value_store.dart';
import 'password_hasher.dart';

/// Logika akun lokal: registrasi, login, sesi, dan pembatasan percobaan login.
/// Murni Dart (tanpa Flutter) → bisa diuji unit.
class AuthService {
  AuthService(
    this._store, {
    PasswordHasher hasher = const PasswordHasher(),
    DateTime Function()? now,
    Random? random,
  })  : _hasher = hasher,
        _now = now ?? DateTime.now,
        _random = random;

  final KeyValueStore _store;
  final PasswordHasher _hasher;
  final DateTime Function() _now;
  final Random? _random;

  static const _kUsers = 'auth.users';
  static const _kSession = 'auth.session';
  static const _kOnboarded = 'auth.onboarded';

  static const maxAttempts = 5;
  static const lockSeconds = 30;

  /// Akun demo untuk penilaian (dibuat otomatis pertama kali aplikasi dijalankan).
  static const demoAdminEmail = 'admin@vfit.id';
  static const demoAdminPassword = 'Admin#123';
  static const demoCustomerEmail = 'demo@vfit.id';
  static const demoCustomerPassword = 'Demo#123';

  final List<UserAccount> _users = [];
  String? _sessionId;
  final Map<String, int> _failed = {};
  final Map<String, DateTime> _lockedUntil = {};

  List<UserAccount> get users => List.unmodifiable(_users);
  bool get onboardingSeen => _store.getBool(_kOnboarded) ?? false;

  UserAccount? get currentUser {
    for (final u in _users) {
      if (u.id == _sessionId) return u;
    }
    return null;
  }

  Future<void> init() async {
    final raw = _store.getString(_kUsers);
    if (raw != null) {
      try {
        _users.addAll((jsonDecode(raw) as List).cast<Map<String, dynamic>>().map(UserAccount.fromJson));
      } catch (_) {
        _users.clear();
      }
    }
    var changed = false;
    if (!_users.any((u) => u.email == demoAdminEmail)) {
      _users.add(_make('Admin V-FIT', demoAdminEmail, demoAdminPassword, UserRole.admin, 'u_admin'));
      changed = true;
    }
    if (!_users.any((u) => u.email == demoCustomerEmail)) {
      _users.add(_make('Anya Rahma', demoCustomerEmail, demoCustomerPassword, UserRole.customer, 'u_demo'));
      changed = true;
    }
    if (changed) await _persist();
    _sessionId = _store.getString(_kSession);
    if (currentUser == null) _sessionId = null;
  }

  UserAccount _make(String name, String email, String password, UserRole role, String id) {
    final salt = _hasher.generateSalt(_random);
    return UserAccount(
      id: id,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      role: role,
      salt: salt,
      passwordHash: _hasher.hash(password, salt),
      createdAt: _now(),
    );
  }

  Future<void> _persist() =>
      _store.setString(_kUsers, jsonEncode(_users.map((u) => u.toJson()).toList()));

  Future<void> markOnboardingSeen() => _store.setBool(_kOnboarded, true);

  /// Mengembalikan pesan error, atau null bila berhasil (pengguna langsung masuk).
  Future<String?> register({
    required String name,
    required String email,
    required String password,
    required String confirm,
  }) async {
    final err = Validators.name(name) ??
        Validators.email(email) ??
        Validators.password(password) ??
        Validators.confirm(confirm, password);
    if (err != null) return err;
    final e = email.trim().toLowerCase();
    if (_users.any((u) => u.email == e)) return 'Email sudah terdaftar. Silakan masuk.';
    final id = 'u_${_now().millisecondsSinceEpoch}';
    final user = _make(name, e, password, UserRole.customer, id);
    _users.add(user);
    await _persist();
    _sessionId = user.id;
    await _store.setString(_kSession, user.id);
    return null;
  }

  /// Mengembalikan pesan error, atau null bila berhasil.
  Future<String?> login({required String email, required String password}) async {
    final e = email.trim().toLowerCase();
    final emailErr = Validators.email(e);
    if (emailErr != null) return emailErr;
    if (password.isEmpty) return 'Kata sandi wajib diisi';

    final lock = _lockedUntil[e];
    if (lock != null) {
      final remain = lock.difference(_now()).inSeconds;
      if (remain > 0) return 'Terlalu banyak percobaan. Coba lagi dalam $remain detik.';
      _lockedUntil.remove(e);
      _failed.remove(e);
    }

    UserAccount? user;
    for (final u in _users) {
      if (u.email == e) user = u;
    }
    final ok = user != null && _hasher.verify(password, user.salt, user.passwordHash);
    if (!ok) {
      final n = (_failed[e] ?? 0) + 1;
      _failed[e] = n;
      if (n >= maxAttempts) {
        _lockedUntil[e] = _now().add(const Duration(seconds: lockSeconds));
        return 'Terlalu banyak percobaan. Coba lagi dalam $lockSeconds detik.';
      }
      return 'Email atau kata sandi salah (sisa percobaan: ${maxAttempts - n}).';
    }
    _failed.remove(e);
    _sessionId = user.id;
    await _store.setString(_kSession, user.id);
    return null;
  }

  Future<void> logout() async {
    _sessionId = null;
    await _store.remove(_kSession);
  }

  Future<void> updateName(String id, String name) async {
    final i = _users.indexWhere((u) => u.id == id);
    if (i < 0) return;
    _users[i] = _users[i].copyWith(name: name.trim());
    await _persist();
  }

  /// Hanya akun pelanggan yang boleh dihapus (admin demo dilindungi).
  Future<bool> deleteUser(String id) async {
    final i = _users.indexWhere((u) => u.id == id);
    if (i < 0 || _users[i].role == UserRole.admin) return false;
    _users.removeAt(i);
    await _persist();
    return true;
  }
}
