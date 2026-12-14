import '../math/statistics.dart';
import '../models/order.dart';

class ProductSales {
  const ProductSales(this.productId, this.name, this.units, this.revenue);
  final String productId;
  final String name;
  final int units;
  final int revenue;
}

class SalesAnalytics {
  const SalesAnalytics({
    required this.orderCount,
    required this.revenue,
    required this.meanOrder,
    required this.medianOrder,
    required this.stdOrder,
    required this.outlierOrders,
    required this.bestSellers,
    required this.sizeDistribution,
    required this.dailyRevenue,
    required this.dayLabels,
    required this.trend,
    required this.forecast7,
    required this.movingAvg,
  });
  final int orderCount;
  final int revenue;
  final double meanOrder;
  final double medianOrder;
  final double stdOrder;
  final List<double> outlierOrders;
  final List<ProductSales> bestSellers;
  final Map<String, int> sizeDistribution;
  final List<double> dailyRevenue;
  final List<DateTime> dayLabels;
  final Regression trend;
  final double forecast7;
  final List<double> movingAvg;
}

/// Agregasi pesanan → statistik deskriptif, tren (regresi linier) & prakiraan 7 hari.
SalesAnalytics analyzeSales(List<Order> orders, {DateTime? today}) {
  final totals = orders.map((o) => o.total.toDouble()).toList();
  final byProduct = <String, ({String name, int units, int revenue})>{};
  final sizes = <String, int>{};
  for (final o in orders) {
    for (final l in o.lines) {
      final disc = l.unitPrice * l.qty * (1 - l.adminDiscountPercent / 100);
      final prev = byProduct[l.productId];
      byProduct[l.productId] = (
        name: l.name,
        units: (prev?.units ?? 0) + l.qty,
        revenue: (prev?.revenue ?? 0) + disc.round(),
      );
      sizes[l.size] = (sizes[l.size] ?? 0) + l.qty;
    }
  }
  final best = byProduct.entries
      .map((e) => ProductSales(e.key, e.value.name, e.value.units, e.value.revenue))
      .toList()
    ..sort((a, b) => b.units.compareTo(a.units));

  // Pendapatan harian pada 14 hari terakhir (hari tanpa pesanan = 0).
  final end = _day(today ?? DateTime.now());
  final labels = [for (var i = 13; i >= 0; i--) end.subtract(Duration(days: i))];
  final daily = List<double>.filled(labels.length, 0);
  for (final o in orders) {
    final d = _day(o.createdAt);
    final idx = labels.indexWhere((l) => l == d);
    if (idx >= 0) daily[idx] += o.total;
  }
  final xs = [for (var i = 0; i < daily.length; i++) i.toDouble()];
  final reg = linearRegression(xs, daily);
  var forecast = 0.0;
  for (var k = 1; k <= 7; k++) {
    forecast += (reg.predict(daily.length - 1 + k.toDouble())).clamp(0, double.infinity);
  }

  return SalesAnalytics(
    orderCount: orders.length,
    revenue: orders.fold(0, (s, o) => s + o.total),
    meanOrder: mean(totals),
    medianOrder: median(totals),
    stdOrder: stdDev(totals),
    outlierOrders: outliers(totals),
    bestSellers: best,
    sizeDistribution: sizes,
    dailyRevenue: daily,
    dayLabels: labels,
    trend: reg,
    forecast7: forecast,
    movingAvg: movingAverage(daily, 3),
  );
}

DateTime _day(DateTime d) => DateTime(d.year, d.month, d.day);
