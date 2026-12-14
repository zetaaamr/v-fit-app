import 'package:flutter_test/flutter_test.dart';
import 'package:v_fit_mobile/models/order.dart';
import 'package:v_fit_mobile/services/analytics.dart';
import 'package:v_fit_mobile/services/demo_data.dart';
import 'package:v_fit_mobile/services/key_value_store.dart';
import 'package:v_fit_mobile/services/shop_service.dart';

Order _order(String id, int total, DateTime at, {String pid = 'a', String size = 'M', int qty = 1}) => Order(
      id: id, userId: 'u', userName: 'U', createdAt: at,
      lines: [OrderLine(productId: pid, name: pid, size: size, colorName: 'x', qty: qty, unitPrice: total)],
      gross: total, discount: 0, voucherCode: null, voucherDiscount: 0, tax: 0, shipping: 0, total: total, zone: 'Jawa');

void main() {
  group('ShopService', () {
    test('diskon admin memengaruhi harga efektif & dibatasi 70%', () async {
      final s = ShopService(MemoryStore());
      await s.init();
      await s.setDiscount('p', 20);
      expect(s.effectivePrice('p', 1000000), 800000);
      await s.setDiscount('p', 99);
      expect(s.discountPercent('p'), 70);
    });

    test('pesanan mengurangi stok; stok kurang ditolak', () async {
      final store = MemoryStore();
      final s = ShopService(store);
      await s.init();
      await s.setStock('a', 2);
      expect(await s.placeOrder(_order('1', 100, DateTime(2026), qty: 2)), isNull);
      expect(s.stock('a'), 0);
      expect(await s.placeOrder(_order('2', 100, DateTime(2026))), contains('Stok'));
      // persisten
      final s2 = ShopService(store);
      await s2.init();
      expect(s2.orders.length, 1);
      expect(s2.stock('a'), 0);
    });
  });

  group('Analitik penjualan', () {
    final today = DateTime(2026, 12, 14);
    test('statistik deskriptif', () {
      final o = [100, 200, 300, 400, 5000].map((t) => _order('$t', t, today)).toList();
      final a = analyzeSales(o, today: today);
      expect(a.orderCount, 5);
      expect(a.revenue, 6000);
      expect(a.meanOrder, 1200);
      expect(a.medianOrder, 300);
      expect(a.outlierOrders, [5000.0]);
    });

    test('tren naik → kemiringan regresi positif & prakiraan > 0', () {
      final orders = <Order>[];
      for (var i = 0; i < 14; i++) {
        orders.add(_order('o$i', 100000 + i * 20000, today.subtract(Duration(days: 13 - i))));
      }
      final a = analyzeSales(orders, today: today);
      expect(a.trend.slope, closeTo(20000, 1e-6));
      expect(a.trend.r2, closeTo(1, 1e-9));
      expect(a.forecast7, greaterThan(a.dailyRevenue.last * 7));
    });

    test('produk terlaris & distribusi ukuran', () {
      final o = [
        _order('1', 100, today, pid: 'x', size: 'S', qty: 3),
        _order('2', 100, today, pid: 'y', size: 'M'),
        _order('3', 100, today, pid: 'x', size: 'M'),
      ];
      final a = analyzeSales(o, today: today);
      expect(a.bestSellers.first.productId, 'x');
      expect(a.bestSellers.first.units, 4);
      expect(a.sizeDistribution['M'], 2);
    });

    test('data simulasi deterministik', () {
      const cat = [(id: 'a', name: 'A', price: 1000000, sizes: ['S', 'M'])];
      final a = generateDemoOrders(cat, today);
      final b = generateDemoOrders(cat, today);
      expect(a.length, 40);
      expect(a.first.total, b.first.total);
      expect(a.every((o) => o.simulated), isTrue);
    });
  });
}
