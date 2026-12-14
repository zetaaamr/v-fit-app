import 'package:flutter_test/flutter_test.dart';
import 'package:v_fit_mobile/core/validators.dart';
import 'package:v_fit_mobile/models/user_account.dart';
import 'package:v_fit_mobile/services/auth_service.dart';
import 'package:v_fit_mobile/services/key_value_store.dart';
import 'package:v_fit_mobile/services/password_hasher.dart';
import 'package:v_fit_mobile/services/sha256.dart';

void main() {
  group('SHA-256 (vektor uji NIST)', () {
    test('string kosong', () {
      expect(sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    });
    test('"abc"', () {
      expect(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    });
    test('pesan 448-bit (dua blok)', () {
      expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'),
          '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
    });
  });

  group('PasswordHasher', () {
    const hasher = PasswordHasher(iterations: 50);
    test('hash deterministik, berbeda untuk garam berbeda', () {
      expect(hasher.hash('Rahasia1', 'aa'), hasher.hash('Rahasia1', 'aa'));
      expect(hasher.hash('Rahasia1', 'aa'), isNot(equals(hasher.hash('Rahasia1', 'bb'))));
    });
    test('verify benar/salah', () {
      final salt = hasher.generateSalt();
      final h = hasher.hash('Rahasia1', salt);
      expect(hasher.verify('Rahasia1', salt, h), isTrue);
      expect(hasher.verify('rahasia1', salt, h), isFalse);
    });
  });

  group('Validators', () {
    test('email', () {
      expect(Validators.email('a@b.co'), isNull);
      expect(Validators.email('a@b'), isNotNull);
      expect(Validators.email(''), isNotNull);
    });
    test('password: min 6, huruf + angka', () {
      expect(Validators.password('abc12'), isNotNull);
      expect(Validators.password('abcdefg'), isNotNull);
      expect(Validators.password('abc123'), isNull);
    });
    test('kekuatan kata sandi', () {
      expect(Validators.passwordStrength('abc'), 0);
      expect(Validators.passwordStrength('Abcdef12'), 3);
      expect(Validators.passwordStrength('Abcdef1!'), 4);
    });
  });

  group('AuthService', () {
    var clock = DateTime(2026, 12, 13, 10);
    late AuthService auth;
    late MemoryStore store;

    Future<AuthService> fresh() async {
      store = MemoryStore();
      final a = AuthService(store,
          hasher: const PasswordHasher(iterations: 20), now: () => clock);
      await a.init();
      return a;
    }

    test('akun demo admin & pelanggan dibuat otomatis', () async {
      auth = await fresh();
      expect(auth.users.where((u) => u.role == UserRole.admin).length, 1);
      expect(await auth.login(email: AuthService.demoAdminEmail, password: AuthService.demoAdminPassword), isNull);
      expect(auth.currentUser?.role, UserRole.admin);
    });

    test('registrasi sukses lalu langsung login, kata sandi tidak disimpan polos', () async {
      auth = await fresh();
      final err = await auth.register(
          name: 'Budi Santoso', email: 'Budi@Mail.com', password: 'Budi123', confirm: 'Budi123');
      expect(err, isNull);
      expect(auth.currentUser?.email, 'budi@mail.com');
      expect(auth.currentUser?.role, UserRole.customer);
      expect(store.getString('auth.users')!.contains('Budi123'), isFalse);
    });

    test('registrasi menolak email ganda & konfirmasi tidak cocok', () async {
      auth = await fresh();
      expect(await auth.register(name: 'Aaa Bbb', email: 'demo@vfit.id', password: 'Abc123', confirm: 'Abc123'),
          contains('sudah terdaftar'));
      expect(await auth.register(name: 'Aaa Bbb', email: 'x@y.com', password: 'Abc123', confirm: 'Abc124'),
          contains('tidak sama'));
    });

    test('login gagal menghitung sisa percobaan lalu terkunci 30 detik', () async {
      auth = await fresh();
      for (var i = 1; i <= 4; i++) {
        final e = await auth.login(email: 'demo@vfit.id', password: 'salah$i');
        expect(e, contains('sisa percobaan: ${5 - i}'));
      }
      expect(await auth.login(email: 'demo@vfit.id', password: 'salah5'), contains('Terlalu banyak'));
      // walau password benar, tetap terkunci
      expect(await auth.login(email: 'demo@vfit.id', password: AuthService.demoCustomerPassword), contains('Terlalu banyak'));
      clock = clock.add(const Duration(seconds: 31));
      expect(await auth.login(email: 'demo@vfit.id', password: AuthService.demoCustomerPassword), isNull);
    });

    test('sesi bertahan setelah init ulang; logout menghapus sesi', () async {
      auth = await fresh();
      await auth.login(email: 'demo@vfit.id', password: AuthService.demoCustomerPassword);
      final again = AuthService(store, hasher: const PasswordHasher(iterations: 20), now: () => clock);
      await again.init();
      expect(again.currentUser?.email, 'demo@vfit.id');
      await again.logout();
      expect(again.currentUser, isNull);
    });

    test('admin tidak bisa dihapus, pelanggan bisa', () async {
      auth = await fresh();
      expect(await auth.deleteUser('u_admin'), isFalse);
      expect(await auth.deleteUser('u_demo'), isTrue);
    });
  });
}
