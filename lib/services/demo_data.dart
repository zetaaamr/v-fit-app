import 'dart:math';

import '../models/order.dart';

typedef DemoProduct = ({String id, String name, int price, List<String> sizes});

/// Data pesanan simulasi (deterministik, seed tetap) agar dashboard admin
/// tidak kosong saat demo. Selalu ditandai `simulated: true`.
List<Order> generateDemoOrders(List<DemoProduct> catalog, DateTime today, {int count = 40, int seed = 42}) {
  final rnd = Random(seed);
  final names = ['Dewi', 'Rizky', 'Sari', 'Bagas', 'Citra', 'Fajar', 'Nadia', 'Eko', 'Putri', 'Hendra'];
  final out = <Order>[];
  for (var i = 0; i < count; i++) {
    final daysAgo = (rnd.nextDouble() * rnd.nextDouble() * 14).floor(); // lebih ramai mendekati hari ini
    final at = DateTime(today.year, today.month, today.day, 9 + rnd.nextInt(12), rnd.nextInt(60))
        .subtract(Duration(days: daysAgo));
    final lines = <OrderLine>[];
    final n = 1 + (rnd.nextDouble() < 0.3 ? 1 : 0);
    for (var k = 0; k < n; k++) {
      final p = catalog[rnd.nextInt(catalog.length)];
      lines.add(OrderLine(
        productId: p.id,
        name: p.name,
        size: p.sizes[rnd.nextInt(p.sizes.length)],
        colorName: 'Original',
        qty: 1 + (rnd.nextDouble() < 0.2 ? 1 : 0),
        unitPrice: p.price,
      ));
    }
    final gross = lines.fold<int>(0, (s, l) => s + l.unitPrice * l.qty);
    final tax = (gross * 0.11).round();
    final ship = gross >= 1500000 ? 0 : 15000;
    out.add(Order(
      id: 'SIM-${1000 + i}',
      userId: 'sim',
      userName: names[rnd.nextInt(names.length)],
      createdAt: at,
      lines: lines,
      gross: gross,
      discount: 0,
      voucherCode: null,
      voucherDiscount: 0,
      tax: tax,
      shipping: ship,
      total: gross + tax + ship,
      zone: 'Pulau Jawa',
      simulated: true,
    ));
  }
  out.sort((a, b) => b.createdAt.compareTo(a.createdAt));
  return out;
}
