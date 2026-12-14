import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../data/products.dart';
import '../../math/combinatorics.dart';
import '../../math/statistics.dart';
import '../../widgets/common.dart';
import 'lab_widgets.dart';

// ── 8. Mix & match (kombinatorika & peluang) ────────────────────────────────

class OutfitTool extends StatefulWidget {
  const OutfitTool({super.key});
  @override
  State<OutfitTool> createState() => _OutfitToolState();
}

class _OutfitToolState extends State<OutfitTool> {
  int _tops = 4, _bottoms = 3, _dresses = 1, _outers = 2, _acc = 2;
  int _n = 10, _r = 3;
  int _days = 7;

  @override
  Widget build(BuildContext context) {
    final total = countOutfits(tops: _tops, bottoms: _bottoms, dresses: _dresses, outers: _outers, accessories: _acc);
    final p = randomPickProbability(total);
    final atLeast = atLeastOnce(p, _days);
    final r = _r > _n ? _n : _r;
    return ToolScaffold(
      title: 'Mix & Match',
      concept: 'Kaidah perkalian: outfit = (atasan × bawahan + dress) × (outer + 1) × (aksesori + 1). Pilihan "+1" = tidak memakai. nPr = n!/(n−r)!, nCr = n!/(r!(n−r)!).',
      children: [
        GlassCard(
          padding: const EdgeInsets.all(VSpace.s4),
          child: Column(children: [
            IntField(label: 'Atasan', value: _tops, max: 30, onChanged: (v) => setState(() => _tops = v)),
            const SizedBox(height: VSpace.s2),
            IntField(label: 'Bawahan', value: _bottoms, max: 30, onChanged: (v) => setState(() => _bottoms = v)),
            const SizedBox(height: VSpace.s2),
            IntField(label: 'Dress', value: _dresses, max: 30, onChanged: (v) => setState(() => _dresses = v)),
            const SizedBox(height: VSpace.s2),
            IntField(label: 'Outer', value: _outers, max: 30, onChanged: (v) => setState(() => _outers = v)),
            const SizedBox(height: VSpace.s2),
            IntField(label: 'Aksesori', value: _acc, max: 30, onChanged: (v) => setState(() => _acc = v)),
          ]),
        ),
        const SizedBox(height: VSpace.s4),
        ResultCard(
          headline: '$total kombinasi outfit',
          sub: 'Peluang memilih satu outfit favorit secara acak = ${(p * 100).toStringAsFixed(2)}%',
          steps: [
            'Inti = $_tops × $_bottoms + $_dresses = ${_tops * _bottoms + _dresses}',
            'Total = ${_tops * _bottoms + _dresses} × (${_outers + 1}) × (${_acc + 1}) = $total',
            'P(favorit) = 1 ÷ $total = ${p.toStringAsFixed(4)}',
            'P(≥1 kali dalam $_days hari) = 1 − (1 − p)^$_days = ${(atLeast * 100).toStringAsFixed(1)}%',
          ],
        ),
        IntField(label: 'Lama waktu (hari)', value: _days, min: 1, max: 60, onChanged: (v) => setState(() => _days = v)),
        const LabSection('Packing: pilih r dari n pakaian'),
        GlassCard(
          padding: const EdgeInsets.all(VSpace.s4),
          child: Column(children: [
            IntField(label: 'n (jumlah pakaian)', value: _n, min: 1, max: 40, onChanged: (v) => setState(() => _n = v)),
            const SizedBox(height: VSpace.s2),
            IntField(label: 'r (yang dibawa)', value: r, min: 1, max: _n, onChanged: (v) => setState(() => _r = v)),
          ]),
        ),
        const SizedBox(height: VSpace.s3),
        ResultCard(
          headline: 'C($_n,$r) = ${combination(_n, r)}',
          sub: 'Urutan diperhatikan (mis. dipakai harian): P($_n,$r) = ${permutation(_n, r)}',
          steps: [
            'C(n,r) = n! ÷ (r! (n−r)!) = ${factorial(_n)} ÷ (${factorial(r)} × ${factorial(_n - r)})',
            'P(n,r) = n! ÷ (n−r)! = C(n,r) × r! = ${combination(_n, r)} × ${factorial(r)}',
          ],
        ),
      ],
    );
  }
}

// ── 10. Statistik & regresi ─────────────────────────────────────────────────

class StatsTool extends StatefulWidget {
  const StatsTool({super.key});
  @override
  State<StatsTool> createState() => _StatsToolState();
}

class _StatsToolState extends State<StatsTool> {
  int _dataset = 0; // 0 harga, 1 dada, 2 kustom
  final _custom = TextEditingController(text: '85, 88, 90, 92, 88, 95, 100, 88, 150');
  double _chestQuery = 94;

  @override
  void dispose() {
    _custom.dispose();
    super.dispose();
  }

  List<double> get _data {
    switch (_dataset) {
      case 0:
        return [for (final p in products) p.price.toDouble()];
      case 1:
        return [
          for (final p in products)
            for (final e in p.sizeChart)
              if (e.chest > 0) e.chest
        ];
      default:
        return _custom.text
            .split(RegExp(r'[,\s;]+'))
            .map((e) => double.tryParse(e.replaceAll(',', '.')))
            .whereType<double>()
            .toList();
    }
  }

  @override
  Widget build(BuildContext context) {
    final d = _data;
    // regresi: dada → pinggang dari seluruh size chart katalog
    final xs = <double>[], ys = <double>[];
    for (final p in products) {
      for (final e in p.sizeChart) {
        if (e.chest > 0 && e.waist > 0) {
          xs.add(e.chest);
          ys.add(e.waist);
        }
      }
    }
    final reg = linearRegression(xs, ys);
    final f = d.length >= 2 ? fiveNumberSummary(d) : null;
    String n(double v) => v.abs() >= 1000 ? rp(v) : v.toStringAsFixed(2);
    return ToolScaffold(
      title: 'Statistik & Regresi',
      concept: 'Statistika deskriptif (mean, median, modus, simpangan baku sampel, kuartil, outlier IQR) dan regresi linier kuadrat terkecil y = a·x + b dengan korelasi Pearson r.',
      children: [
        Wrap(spacing: VSpace.s2, runSpacing: VSpace.s2, children: [
          VChoiceChip(label: 'Harga katalog', selected: _dataset == 0, onSelected: () => setState(() => _dataset = 0)),
          VChoiceChip(label: 'Dada size chart', selected: _dataset == 1, onSelected: () => setState(() => _dataset = 1)),
          VChoiceChip(label: 'Data sendiri', selected: _dataset == 2, onSelected: () => setState(() => _dataset = 2)),
        ]),
        if (_dataset == 2) ...[
          const SizedBox(height: VSpace.s3),
          TextField(
            controller: _custom,
            onChanged: (_) => setState(() {}),
            decoration: const InputDecoration(hintText: 'Angka dipisah koma'),
          ),
        ],
        const SizedBox(height: VSpace.s4),
        if (f == null)
          Text('Masukkan minimal 2 angka.', style: VText.body(13, color: VColors.warning))
        else
          ResultCard(
            headline: 'Rata-rata ${n(mean(d))}',
            sub: '${d.length} data · median ${n(median(d))}',
            steps: [
              'Modus: ${mode(d).isEmpty ? 'tidak ada' : mode(d).map(n).join(', ')}',
              'Simpangan baku (sampel) s = ${n(stdDev(d))}',
              'Min ${n(f.min)} · Q1 ${n(f.q1)} · Q2 ${n(f.median)} · Q3 ${n(f.q3)} · Maks ${n(f.max)}',
              'IQR = Q3 − Q1 = ${n(f.iqr)} → pagar [${n(f.lowerFence)}, ${n(f.upperFence)}]',
              'Outlier: ${outliers(d).isEmpty ? 'tidak ada' : outliers(d).map(n).join(', ')}',
            ],
          ),
        const LabSection('Regresi: dada → pinggang (size chart)'),
        SizedBox(height: 180, child: CustomPaint(painter: _ScatterPainter(xs, ys, reg), size: Size.infinite)),
        LabSlider(label: 'Lingkar dada', value: _chestQuery, min: 76, max: 112, unit: 'cm', onChanged: (v) => setState(() => _chestQuery = v)),
        ResultCard(
          headline: 'Pinggang ≈ ${reg.predict(_chestQuery).toStringAsFixed(1)} cm',
          sub: 'r = ${reg.r.toStringAsFixed(3)} · R² = ${reg.r2.toStringAsFixed(3)} · n = ${reg.n}',
          steps: [
            'a = Σ(x−x̄)(y−ȳ) ÷ Σ(x−x̄)² = ${reg.slope.toStringAsFixed(4)}',
            'b = ȳ − a·x̄ = ${reg.intercept.toStringAsFixed(3)}',
            'y = ${reg.slope.toStringAsFixed(3)}·${_chestQuery.round()} + ${reg.intercept.toStringAsFixed(2)} = ${reg.predict(_chestQuery).toStringAsFixed(1)}',
          ],
        ),
      ],
    );
  }
}

class _ScatterPainter extends CustomPainter {
  _ScatterPainter(this.xs, this.ys, this.reg);
  final List<double> xs, ys;
  final Regression reg;

  @override
  void paint(Canvas canvas, Size size) {
    if (xs.isEmpty) return;
    final minX = xs.reduce(math.min) - 2, maxX = xs.reduce(math.max) + 2;
    final minY = ys.reduce(math.min) - 3, maxY = ys.reduce(math.max) + 3;
    Offset pt(double x, double y) => Offset(
        (x - minX) / (maxX - minX) * size.width, size.height - (y - minY) / (maxY - minY) * size.height);
    final grid = Paint()..color = VColors.border..strokeWidth = 1;
    for (var i = 0; i <= 4; i++) {
      final y = size.height * i / 4;
      canvas.drawLine(Offset(0, y), Offset(size.width, y), grid);
    }
    final dot = Paint()..color = VColors.accent;
    for (var i = 0; i < xs.length; i++) {
      canvas.drawCircle(pt(xs[i], ys[i]), 4, dot);
    }
    final line = Paint()
      ..color = VColors.success
      ..strokeWidth = 2.5
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(pt(minX, reg.predict(minX)), pt(maxX, reg.predict(maxX)), line);
  }

  @override
  bool shouldRepaint(_ScatterPainter old) => old.reg != reg || old.xs != xs;
}
