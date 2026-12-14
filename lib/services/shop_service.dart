import 'dart:convert';

import '../models/order.dart';
import 'key_value_store.dart';

/// Data toko bersama (lintas pengguna): diskon & stok dari admin, serta pesanan.
class ShopService {
  ShopService(this._store);
  final KeyValueStore _store;

  static const _kDiscount = 'shop.discount';
  static const _kStock = 'shop.stock';
  static const _kOrders = 'shop.orders';
  static const defaultStock = 25;

  final Map<String, double> _discount = {};
  final Map<String, int> _stock = {};
  final List<Order> _orders = [];

  List<Order> get orders => List.unmodifiable(_orders);

  Future<void> init() async {
    try {
      final d = _store.getString(_kDiscount);
      if (d != null) {
        (jsonDecode(d) as Map<String, dynamic>).forEach((k, v) => _discount[k] = (v as num).toDouble());
      }
      final s = _store.getString(_kStock);
      if (s != null) {
        (jsonDecode(s) as Map<String, dynamic>).forEach((k, v) => _stock[k] = v as int);
      }
      final o = _store.getString(_kOrders);
      if (o != null) {
        _orders.addAll((jsonDecode(o) as List).cast<Map<String, dynamic>>().map(Order.fromJson));
      }
    } catch (_) {
      // data rusak → mulai bersih
      _discount.clear();
      _stock.clear();
      _orders.clear();
    }
  }

  double discountPercent(String productId) => _discount[productId] ?? 0;
  int stock(String productId) => _stock[productId] ?? defaultStock;

  /// Harga setelah diskon admin (dibulatkan ke rupiah).
  int effectivePrice(String productId, int basePrice) => (basePrice * (1 - discountPercent(productId) / 100)).round();

  Future<void> setDiscount(String productId, double percent) async {
    final p = percent.clamp(0, 70).toDouble();
    if (p == 0) {
      _discount.remove(productId);
    } else {
      _discount[productId] = p;
    }
    await _store.setString(_kDiscount, jsonEncode(_discount));
  }

  Future<void> setStock(String productId, int value) async {
    _stock[productId] = value < 0 ? 0 : value;
    await _store.setString(_kStock, jsonEncode(_stock));
  }

  /// Mengembalikan pesan error (stok kurang) atau null bila pesanan tersimpan.
  Future<String?> placeOrder(Order order) async {
    // Varian berbeda dari produk yang sama berbagi satu stok.
    final need = <String, int>{};
    for (final l in order.lines) {
      need[l.productId] = (need[l.productId] ?? 0) + l.qty;
    }
    for (final l in order.lines) {
      if (stock(l.productId) < need[l.productId]!) {
        return 'Stok ${l.name} tidak cukup (tersisa ${stock(l.productId)}).';
      }
    }
    for (final l in order.lines) {
      _stock[l.productId] = stock(l.productId) - l.qty;
    }
    _orders.insert(0, order);
    await _store.setString(_kStock, jsonEncode(_stock));
    await _store.setString(_kOrders, jsonEncode(_orders.map((o) => o.toJson()).toList()));
    return null;
  }

  List<Order> ordersOf(String userId) => _orders.where((o) => o.userId == userId).toList();
}
