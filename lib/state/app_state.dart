import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/cart_item.dart';
import '../models/models.dart';
import '../models/order.dart';

/// State global aplikasi: tab aktif, wishlist, profil ukuran, riwayat & hasil try-on.
/// Disimpan lokal dengan shared_preferences (tanpa backend, sama seperti versi web).
class AppState extends ChangeNotifier {
  AppState._(this._prefs, this.userId, this.name);

  final SharedPreferences _prefs;

  /// Semua data disimpan per akun: kunci diberi awalan id pengguna.
  final String userId;
  String name;

  String _k(String key) => '$userId.$key';

  static const _kWishlist = 'wishlist';
  static const _kMeasurements = 'measurements';
  static const _kMeasured = 'measured';
  static const _kFit = 'preferredFit';
  static const _kHistory = 'tryOnHistory';
  static const _kSaved = 'savedTryOns';
  static const _kCart = 'cart';
  static const _kAddresses = 'addresses';

  int tabIndex = 0;
  UserMeasurements measurements =
      const UserMeasurements(height: 165, weight: 56, chest: 88, waist: 70);
  PreferredFit preferredFit = PreferredFit.regular;

  /// False sampai pengguna menyimpan ukuran badannya sendiri.
  bool measurementsConfirmed = false;

  final Set<String> _wishlist = {};
  final List<String> _history = [];
  final List<SavedTryOn> _saved = [];
  final List<CartItem> _cart = [];
  final List<ShippingAddress> _addresses = [];

  Set<String> get wishlist => Set.unmodifiable(_wishlist);
  List<String> get tryOnHistory => List.unmodifiable(_history);
  List<SavedTryOn> get savedTryOns => List.unmodifiable(_saved);
  List<CartItem> get cart => List.unmodifiable(_cart);
  int get cartCount => _cart.fold(0, (s, e) => s + e.qty);
  List<CartItem> get selectedCart => _cart.where((e) => e.selected).toList();
  List<ShippingAddress> get addresses => List.unmodifiable(_addresses);

  static Future<AppState> load({required String userId, required String name}) async {
    final prefs = await SharedPreferences.getInstance();
    final s = AppState._(prefs, userId, name);

    s._wishlist.addAll(prefs.getStringList(s._k(_kWishlist)) ?? const []);
    s._history.addAll(prefs.getStringList(s._k(_kHistory)) ?? const []);
    s.preferredFit = PreferredFit.parse(prefs.getString(s._k(_kFit)));
    s.measurementsConfirmed = prefs.getBool(s._k(_kMeasured)) ?? false;

    final m = prefs.getString(s._k(_kMeasurements));
    if (m != null) {
      try {
        s.measurements = UserMeasurements.fromJson(jsonDecode(m) as Map<String, dynamic>);
      } catch (_) {/* pakai default */}
    }

    final saved = prefs.getString(s._k(_kSaved));
    if (saved != null) {
      try {
        final list = (jsonDecode(saved) as List).cast<Map<String, dynamic>>();
        s._saved.addAll(
          list.map(SavedTryOn.fromJson).where((e) => File(e.imagePath).existsSync()),
        );
      } catch (_) {/* abaikan data rusak */}
    }

    final cart = prefs.getString(s._k(_kCart));
    if (cart != null) {
      try {
        s._cart.addAll((jsonDecode(cart) as List).cast<Map<String, dynamic>>().map(CartItem.fromJson));
      } catch (_) {/* abaikan */}
    }

    final addr = prefs.getString(s._k(_kAddresses));
    if (addr != null) {
      try {
        s._addresses.addAll((jsonDecode(addr) as List).cast<Map<String, dynamic>>().map(ShippingAddress.fromJson));
      } catch (_) {/* abaikan */}
    }
    return s;
  }

  // ── Navigasi tab ───────────────────────────────────────────────────────
  void setTab(int i) {
    if (i == tabIndex) return;
    tabIndex = i;
    notifyListeners();
  }

  // ── Wishlist ───────────────────────────────────────────────────────────
  bool isWishlisted(String id) => _wishlist.contains(id);

  void toggleWishlist(String id) {
    if (!_wishlist.remove(id)) _wishlist.add(id);
    _prefs.setStringList(_k(_kWishlist), _wishlist.toList());
    notifyListeners();
  }

  void setWishlisted(String id, bool value) {
    final changed = value ? _wishlist.add(id) : _wishlist.remove(id);
    if (!changed) return;
    _prefs.setStringList(_k(_kWishlist), _wishlist.toList());
    notifyListeners();
  }

  // ── Profil ─────────────────────────────────────────────────────────────
  void updateProfile({
    UserMeasurements? measurements,
    PreferredFit? preferredFit,
  }) {
    if (measurements != null) {
      this.measurements = measurements;
      measurementsConfirmed = true;
      _prefs.setString(_k(_kMeasurements), jsonEncode(measurements.toJson()));
      _prefs.setBool(_k(_kMeasured), true);
    }
    if (preferredFit != null) {
      this.preferredFit = preferredFit;
      _prefs.setString(_k(_kFit), preferredFit.name);
    }
    notifyListeners();
  }

  void renameLocal(String newName) {
    name = newName;
    notifyListeners();
  }

  // ── Keranjang ──────────────────────────────────────────────────────────
  /// Validasi varian dilakukan pemanggil (lihat `variantError` di services/checkout.dart).
  /// [maxQty] = batas stok; jumlah total varian tidak melebihi itu.
  void addToCart(String productId, String size, String colorName, {int qty = 1, int maxQty = 10}) {
    if (maxQty <= 0) return;
    final i = _cart.indexWhere((e) => e.key == '$productId|$size|$colorName');
    if (i >= 0) {
      _cart[i] = _cart[i].copyWith(qty: (_cart[i].qty + qty).clamp(1, maxQty).toInt(), selected: true);
    } else {
      _cart.add(CartItem(productId: productId, size: size, colorName: colorName, qty: qty.clamp(1, maxQty).toInt()));
    }
    _persistCart();
  }

  void setCartQty(String key, int qty, {int maxQty = 10}) {
    final i = _cart.indexWhere((e) => e.key == key);
    if (i < 0) return;
    if (qty <= 0) {
      _cart.removeAt(i);
    } else {
      _cart[i] = _cart[i].copyWith(qty: qty.clamp(1, maxQty < 1 ? 1 : maxQty).toInt());
    }
    _persistCart();
  }

  void removeFromCart(Iterable<String> keys) {
    final k = keys.toSet();
    _cart.removeWhere((e) => k.contains(e.key));
    _persistCart();
  }

  void setCartSelected(String key, bool selected) {
    final i = _cart.indexWhere((e) => e.key == key);
    if (i < 0) return;
    _cart[i] = _cart[i].copyWith(selected: selected);
    _persistCart();
  }

  void setAllCartSelected(bool selected) {
    for (var i = 0; i < _cart.length; i++) {
      _cart[i] = _cart[i].copyWith(selected: selected);
    }
    _persistCart();
  }

  void clearCart() {
    _cart.clear();
    _persistCart();
  }

  void _persistCart() {
    _prefs.setString(_k(_kCart), jsonEncode(_cart.map((e) => e.toJson()).toList()));
    notifyListeners();
  }

  // ── Alamat pengiriman ──────────────────────────────────────────────────
  /// [index] null = tambah baru; selain itu ganti alamat di posisi tersebut.
  void saveAddress(ShippingAddress a, {int? index}) {
    if (index != null && index >= 0 && index < _addresses.length) {
      _addresses[index] = a;
    } else {
      _addresses.add(a);
    }
    _persistAddresses();
  }

  void removeAddress(int index) {
    if (index < 0 || index >= _addresses.length) return;
    _addresses.removeAt(index);
    _persistAddresses();
  }

  void _persistAddresses() {
    _prefs.setString(_k(_kAddresses), jsonEncode(_addresses.map((e) => e.toJson()).toList()));
    notifyListeners();
  }

  // ── Riwayat try-on ─────────────────────────────────────────────────────
  void addHistory(String productId) {
    _history.remove(productId);
    _history.insert(0, productId);
    if (_history.length > 20) _history.removeLast();
    _prefs.setStringList(_k(_kHistory), _history);
    notifyListeners();
  }

  // ── Hasil try-on tersimpan ─────────────────────────────────────────────
  Future<SavedTryOn> saveTryOn({
    required Uint8List bytes,
    required String productId,
    required String colorName,
    required String size,
  }) async {
    final dir = await getApplicationDocumentsDirectory();
    final id = DateTime.now().millisecondsSinceEpoch.toString();
    final file = File('${dir.path}/tryon_$id.png');
    await file.writeAsBytes(bytes, flush: true);

    final item = SavedTryOn(
      id: id,
      productId: productId,
      colorName: colorName,
      size: size,
      imagePath: file.path,
      createdAt: DateTime.now(),
    );
    _saved.insert(0, item);
    await _persistSaved();
    notifyListeners();
    return item;
  }

  Future<void> removeSavedTryOn(String id) async {
    final idx = _saved.indexWhere((e) => e.id == id);
    if (idx < 0) return;
    final item = _saved.removeAt(idx);
    try {
      final f = File(item.imagePath);
      if (await f.exists()) await f.delete();
    } catch (_) {/* abaikan */}
    await _persistSaved();
    notifyListeners();
  }

  Future<void> _persistSaved() =>
      _prefs.setString(_k(_kSaved), jsonEncode(_saved.map((e) => e.toJson()).toList()));
}
