import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/order.dart';
import '../models/user_account.dart';
import '../services/auth_service.dart';
import '../services/prefs_store.dart';
import '../services/shop_service.dart';

/// Sesi global: akun yang login + data toko (diskon/stok/pesanan).
class SessionState extends ChangeNotifier {
  SessionState._(this.auth, this.shop);

  final AuthService auth;
  final ShopService shop;

  static Future<SessionState> load() async {
    final prefs = await SharedPreferences.getInstance();
    final store = PrefsStore(prefs);
    final auth = AuthService(store);
    final shop = ShopService(store);
    await auth.init();
    await shop.init();
    return SessionState._(auth, shop);
  }

  UserAccount? get user => auth.currentUser;
  bool get loggedIn => user != null;
  bool get isAdmin => user?.role == UserRole.admin;
  bool get onboardingSeen => auth.onboardingSeen;

  Future<void> finishOnboarding() async {
    await auth.markOnboardingSeen();
    notifyListeners();
  }

  Future<String?> login(String email, String password) async {
    final err = await auth.login(email: email, password: password);
    notifyListeners();
    return err;
  }

  Future<String?> register(String name, String email, String password, String confirm) async {
    final err = await auth.register(name: name, email: email, password: password, confirm: confirm);
    notifyListeners();
    return err;
  }

  Future<void> logout() async {
    await auth.logout();
    notifyListeners();
  }

  Future<void> rename(String name) async {
    final u = user;
    if (u == null) return;
    await auth.updateName(u.id, name);
    notifyListeners();
  }

  Future<bool> deleteUser(String id) async {
    final ok = await auth.deleteUser(id);
    notifyListeners();
    return ok;
  }

  // ── Toko ────────────────────────────────────────────────────────────────
  Future<void> setDiscount(String productId, double pct) async {
    await shop.setDiscount(productId, pct);
    notifyListeners();
  }

  Future<void> setStock(String productId, int v) async {
    await shop.setStock(productId, v);
    notifyListeners();
  }

  Future<String?> placeOrder(Order order) async {
    final err = await shop.placeOrder(order);
    notifyListeners();
    return err;
  }
}
