import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/theme.dart';
import '../../data/products.dart';
import '../../models/order.dart';
import '../../services/analytics.dart';
import '../../services/demo_data.dart';
import '../../state/session_state.dart';
import '../../widgets/common.dart';
import '../lab/lab_widgets.dart';

/// Dashboard analitik: statistik deskriptif, tren (regresi linier), prakiraan 7 hari.
class AdminDashboard extends StatefulWidget {
  const AdminDashboard({super.key});

  @override
  State<AdminDashboard> createState() => _AdminDashboardState();
}

class _AdminDashboardState extends State<AdminDashboard> {
  bool _includeDemo = true;

  @override
  Widget build(BuildContext context) {
    final s = context.watch<SessionState>();
    final real = s.shop.orders;
    final today = DateTime.now();
    final demo = _includeDemo
        ? generateDemoOrders([for (final p in products) (id: p.id, name: p.name, price: p.price, sizes: p.sizes.map((e) => e.label).toList())], today)
        : <Order>[];
    final all = [...real, ...demo];
    final a = analyzeSales(all, today: today);

    Widget kpi(String label, String value, IconData icon) => Expanded(
          child: GlassCard(
            padding: const EdgeInsets.all(VSpace.s4),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Icon(icon, size: 18, color: VColors.accent),
              const SizedBox(height: VSpace.s2),
              Text(value, style: VText.display(17, weight: FontWeight.w800), maxLines: 1, overflow: TextOverflow.ellipsis),
              Text(label, style: VText.body(11, color: VColors.textSecondary)),
            ]),
          ),
        );

    final maxUnits = a.bestSellers.isEmpty ? 1 : a.bestSellers.first.units;
    final maxSize = a.sizeDistribution.values.isEmpty ? 1 : a.sizeDistribution.values.reduce(math.max);

    return ListView(
      padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s4, VSpace.s4, VSpace.s8),
      children: [
        Text('DASHBOARD', style: VText.label(10)),
        Text('Analitik penjualan', style: VText.display(26, weight: FontWeight.w800)),
        const SizedBox(height: VSpace.s3),
        Row(children: [
          Expanded(child: Text('${real.length} pesanan nyata · ${demo.length} simulasi', style: VText.body(12, color: VColors.textSecondary))),
          Switch(value: _includeDemo, onChanged: (v) => setState(() => _includeDemo = v)),
          Text('Data simulasi', style: VText.body(12)),
        ]),
        const SizedBox(height: VSpace.s2),
        Row(children: [
          kpi('Pendapatan', rp(a.revenue), Icons.payments_outlined),
          const SizedBox(width: VSpace.s3),
          kpi('Pesanan', '${a.orderCount}', Icons.receipt_long_outlined),
        ]),
        const SizedBox(height: VSpace.s3),
        Row(children: [
          kpi('Rata-rata / pesanan', rp(a.meanOrder), Icons.functions),
          const SizedBox(width: VSpace.s3),
          kpi('Prakiraan 7 hari', rp(a.forecast7), Icons.trending_up_rounded),
        ]),
        const LabSection('Pendapatan 14 hari + tren'),
        GlassCard(
          padding: const EdgeInsets.all(VSpace.s4),
          child: Column(children: [
            SizedBox(height: 190, child: CustomPaint(size: Size.infinite, painter: _TrendPainter(a))),
            const SizedBox(height: VSpace.s3),
            Wrap(spacing: VSpace.s4, children: [
              _legend(VColors.accent, 'Harian'),
              _legend(VColors.warning, 'Rata-rata bergerak (3 hari)'),
              _legend(VColors.success, 'Tren regresi'),
            ]),
            const SizedBox(height: VSpace.s2),
            Text('Tren: y = ${rp(a.trend.slope)}·hari + ${rp(a.trend.intercept)}  ·  R² = ${a.trend.r2.toStringAsFixed(3)}',
                style: VText.body(12, color: VColors.textSecondary)),
          ]),
        ),
        const LabSection('Statistik nilai pesanan'),
        GlassCard(
          padding: const EdgeInsets.all(VSpace.s4),
          child: Column(children: [
            _stat('Rata-rata (mean)', rp(a.meanOrder)),
            _stat('Median', rp(a.medianOrder)),
            _stat('Simpangan baku (s)', rp(a.stdOrder)),
            _stat('Pesanan outlier (IQR)', a.outlierOrders.isEmpty ? 'tidak ada' : a.outlierOrders.map(rp).join(', ')),
          ]),
        ),
        const LabSection('Produk terlaris'),
        GlassCard(
          padding: const EdgeInsets.all(VSpace.s4),
          child: Column(children: [
            for (final b in a.bestSellers) _bar(b.name, b.units / maxUnits, '${b.units} pcs · ${rp(b.revenue)}'),
            if (a.bestSellers.isEmpty) Text('Belum ada data.', style: VText.body(13, color: VColors.textSecondary)),
          ]),
        ),
        const LabSection('Distribusi ukuran terjual'),
        GlassCard(
          padding: const EdgeInsets.all(VSpace.s4),
          child: Column(children: [
            for (final e in (a.sizeDistribution.entries.toList()..sort((x, y) => y.value.compareTo(x.value))))
              _bar('Ukuran ${e.key}', e.value / maxSize, '${e.value} pcs'),
          ]),
        ),
        const LabSection('Pesanan terbaru'),
        for (final o in all.take(6))
          Padding(
            padding: const EdgeInsets.only(bottom: VSpace.s2),
            child: GlassCard(
              padding: const EdgeInsets.symmetric(horizontal: VSpace.s4, vertical: VSpace.s3),
              child: Row(children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${o.id}${o.simulated ? ' (simulasi)' : ''}', style: VText.body(13, weight: FontWeight.w700)),
                    Text('${o.userName} · ${o.itemCount} item', style: VText.body(11, color: VColors.textSecondary)),
                  ]),
                ),
                Text(rp(o.total), style: VText.body(13, color: VColors.accent, weight: FontWeight.w700)),
              ]),
            ),
          ),
      ],
    );
  }

  Widget _legend(Color c, String t) => Row(mainAxisSize: MainAxisSize.min, children: [
        Container(width: 10, height: 10, decoration: BoxDecoration(color: c, shape: BoxShape.circle)),
        const SizedBox(width: 6),
        Text(t, style: VText.body(11, color: VColors.textSecondary)),
      ]);

  Widget _stat(String l, String v) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 5),
        child: Row(children: [
          Expanded(child: Text(l, style: VText.body(13, color: VColors.textSecondary))),
          Flexible(child: Text(v, textAlign: TextAlign.right, style: VText.body(13, weight: FontWeight.w700))),
        ]),
      );

  Widget _bar(String label, double frac, String value) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: VText.body(13))),
            Text(value, style: VText.body(11, color: VColors.textSecondary)),
          ]),
          const SizedBox(height: 4),
          ClipRRect(
            borderRadius: BorderRadius.circular(4),
            child: LinearProgressIndicator(
              value: frac.clamp(0.02, 1.0).toDouble(),
              minHeight: 8,
              backgroundColor: VColors.border,
              valueColor: const AlwaysStoppedAnimation(VColors.accent),
            ),
          ),
        ]),
      );
}

class _TrendPainter extends CustomPainter {
  _TrendPainter(this.a);
  final SalesAnalytics a;

  @override
  void paint(Canvas canvas, Size size) {
    final n = a.dailyRevenue.length;
    if (n < 2) return;
    final maxV = math.max(1.0, [...a.dailyRevenue, a.trend.predict(0), a.trend.predict(n - 1.0)].reduce(math.max)) * 1.1;
    Offset pt(int i, double v) => Offset(i / (n - 1) * size.width, size.height - (v / maxV).clamp(0.0, 1.0) * size.height);

    final grid = Paint()..color = VColors.border..strokeWidth = 1;
    for (var i = 0; i <= 4; i++) {
      final y = size.height * i / 4;
      canvas.drawLine(Offset(0, y), Offset(size.width, y), grid);
    }
    Path path(List<double> v) {
      final p = Path()..moveTo(pt(0, v[0]).dx, pt(0, v[0]).dy);
      for (var i = 1; i < v.length; i++) {
        p.lineTo(pt(i, v[i]).dx, pt(i, v[i]).dy);
      }
      return p;
    }

    canvas.drawPath(path(a.dailyRevenue), Paint()..color = VColors.accent..style = PaintingStyle.stroke..strokeWidth = 2.5..strokeJoin = StrokeJoin.round);
    canvas.drawPath(path(a.movingAvg), Paint()..color = VColors.warning..style = PaintingStyle.stroke..strokeWidth = 2);
    canvas.drawLine(pt(0, a.trend.predict(0)), pt(n - 1, a.trend.predict(n - 1.0)),
        Paint()..color = VColors.success..strokeWidth = 2.5..strokeCap = StrokeCap.round);
    final dot = Paint()..color = VColors.accent;
    for (var i = 0; i < n; i++) {
      canvas.drawCircle(pt(i, a.dailyRevenue[i]), 3, dot);
    }
  }

  @override
  bool shouldRepaint(_TrendPainter old) => old.a != a;
}
