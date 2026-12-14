import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/theme.dart';
import '../../data/products.dart';
import '../../math/fabric.dart';
import '../../math/size_convert.dart';
import '../../models/models.dart';
import '../../services/size_recommender.dart';
import '../../state/app_state.dart';
import '../../widgets/common.dart';
import 'lab_widgets.dart';

// ── 1. Rekomendasi ukuran ───────────────────────────────────────────────────

class SizeRecommendTool extends StatefulWidget {
  const SizeRecommendTool({super.key});
  @override
  State<SizeRecommendTool> createState() => _SizeRecommendToolState();
}

class _SizeRecommendToolState extends State<SizeRecommendTool> {
  late double _chest, _waist;
  late PreferredFit _fit;
  String _productId = 'jacket-001';

  @override
  void initState() {
    super.initState();
    final s = context.read<AppState>();
    _chest = s.measurements.chest.clamp(70, 130).toDouble();
    _waist = s.measurements.waist.clamp(50, 130).toDouble();
    _fit = s.preferredFit;
  }

  @override
  Widget build(BuildContext context) {
    final base = context.read<AppState>().measurements;
    final product = getProductById(_productId)!;
    final rec = recommendSize(
      measurements: base.copyWith(chest: _chest, waist: _waist),
      preferredFit: _fit,
      product: product,
    );
    final targetEase = 4 + _fit.adjustment;
    return ToolScaffold(
      title: 'Rekomendasi Ukuran',
      concept: 'Skor tiap ukuran = 0,40·skor dada + 0,35·skor pinggang + 0,25·skor kelonggaran. Ukuran dengan skor tertinggi dipilih; confidence dari selisih skor ke peringkat kedua.',
      children: [
        Text('PRODUK', style: VText.label(11)),
        const SizedBox(height: VSpace.s2),
        Wrap(spacing: VSpace.s2, runSpacing: VSpace.s2, children: [
          for (final p in products.where((p) => p.category != ProductCategory.accessory))
            VChoiceChip(label: p.name.split(' ').take(2).join(' '), selected: p.id == _productId, onSelected: () => setState(() => _productId = p.id)),
        ]),
        const SizedBox(height: VSpace.s3),
        LabSlider(label: 'Lingkar dada', value: _chest, min: 70, max: 130, unit: 'cm', onChanged: (v) => setState(() => _chest = v)),
        LabSlider(label: 'Lingkar pinggang', value: _waist, min: 50, max: 130, unit: 'cm', onChanged: (v) => setState(() => _waist = v)),
        Wrap(spacing: VSpace.s2, runSpacing: VSpace.s2, children: [
          for (final f in PreferredFit.values) VChoiceChip(label: f.label, selected: _fit == f, onSelected: () => setState(() => _fit = f)),
        ]),
        const SizedBox(height: VSpace.s4),
        ResultCard(
          headline: 'Ukuran ${rec.size.label} · ${(rec.confidence * 100).round()}%',
          sub: rec.explanation.join(' '),
          steps: [
            'Target kelonggaran = 4 + penyesuaian fit (${_fit.adjustment >= 0 ? '+' : ''}${_fit.adjustment}) = $targetEase cm',
            'Toleransi = maks(4, $targetEase) = ${targetEase < 4 ? 4 : targetEase} cm',
            'Skor dimensi: selisih < −2 → 0; 0…toleransi → 1; lebih dari itu turun linear',
            'Alternatif: ${rec.alternatives.isEmpty ? '—' : rec.alternatives.map((a) => '${a.size.label} (skor ${a.score.toStringAsFixed(2)})').join(', ')}',
            'Confidence = 0,78 + 0,13·skor terbaik + 0,45·(selisih ke #2), dibatasi 72–97%',
          ],
        ),
      ],
    );
  }
}

// ── 5. Konversi ukuran ──────────────────────────────────────────────────────

class ConvertTool extends StatefulWidget {
  const ConvertTool({super.key});
  @override
  State<ConvertTool> createState() => _ConvertToolState();
}

class _ConvertToolState extends State<ConvertTool> {
  late double _bust;
  double _cm = 100;

  @override
  void initState() {
    super.initState();
    _bust = context.read<AppState>().measurements.chest.clamp(70, 110).toDouble();
  }

  @override
  Widget build(BuildContext context) {
    final c = convertBustSize(_bust);
    Widget cell(String k, String v) => Expanded(
          child: Column(children: [
            Text(k, style: VText.label(10)),
            const SizedBox(height: 4),
            Text(v, style: VText.display(20, weight: FontWeight.w800, color: VColors.accent)),
          ]),
        );
    return ToolScaffold(
      title: 'Konversi Ukuran',
      concept: 'Interpolasi linear: tiap +4 cm lingkar dada = +2 ukuran EU (EU 34 ↔ 80 cm). US = EU−32, UK = EU−28, JP = EU−29. 1 inci = 2,54 cm.',
      children: [
        LabSlider(label: 'Lingkar dada', value: _bust, min: 70, max: 110, unit: 'cm', onChanged: (v) => setState(() => _bust = v)),
        const SizedBox(height: VSpace.s3),
        GlassCard(
          strong: true,
          padding: const EdgeInsets.all(VSpace.s5),
          child: Column(children: [
            Row(children: [cell('HURUF', c.letter), cell('EU', c.eu.toString()), cell('US', c.us.toString()), cell('UK', c.uk.toString()), cell('JP', c.jp.toString())]),
            const SizedBox(height: VSpace.s4),
            Text('Dada ${_bust.round()} cm = ${c.inch} inci', style: VText.body(13, color: VColors.textSecondary)),
            const SizedBox(height: VSpace.s2),
            Text('EU = 34 + (${_bust.round()} − 80) ÷ 2 = ${c.eu}', style: VText.body(12, color: VColors.textSecondary)),
          ]),
        ),
        const LabSection('Konverter cm ↔ inci'),
        LabSlider(label: 'Nilai', value: _cm, min: 10, max: 200, unit: 'cm', onChanged: (v) => setState(() => _cm = v)),
        Text('${_cm.round()} cm = ${cmToInch(_cm).toStringAsFixed(2)} inci   ·   ${_cm.round()} inci = ${inchToCm(_cm).toStringAsFixed(1)} cm',
            style: VText.body(14, weight: FontWeight.w600)),
      ],
    );
  }
}

// ── 9. Kebutuhan kain ───────────────────────────────────────────────────────

class FabricTool extends StatefulWidget {
  const FabricTool({super.key});
  @override
  State<FabricTool> createState() => _FabricToolState();
}

class _FabricToolState extends State<FabricTool> {
  GarmentPattern _pattern = GarmentPattern.shirt;
  late double _chest, _waist, _hip;
  double _length = 65;
  double _sleeve = 58;
  double _width = 110;
  double _price = 60000;

  @override
  void initState() {
    super.initState();
    final m = context.read<AppState>().measurements;
    _chest = m.chest.clamp(70, 130).toDouble();
    _waist = m.waist.clamp(50, 130).toDouble();
    _hip = (m.chest + 6).clamp(70, 140).toDouble();
  }

  void _setPattern(GarmentPattern p) => setState(() {
        _pattern = p;
        _length = switch (p) {
          GarmentPattern.shirt => 65,
          GarmentPattern.trousers => 100,
          GarmentPattern.circleSkirt => 60,
        };
      });

  @override
  Widget build(BuildContext context) {
    final e = estimateFabric(
      pattern: _pattern,
      chest: _chest,
      waist: _waist,
      hip: _hip,
      garmentLength: _length,
      sleeveLength: _sleeve,
      fabricWidth: _width,
      pricePerMeter: _price.round(),
    );
    return ToolScaffold(
      title: 'Kebutuhan Kain',
      concept: 'Luas tiap potongan pola (persegi panjang, trapesium, cincin lingkaran π(R²−r²)) + kampuh 1,5 cm + sisa 15%, dibagi lebar kain = panjang kain.',
      children: [
        Wrap(spacing: VSpace.s2, runSpacing: VSpace.s2, children: [
          VChoiceChip(label: 'Kemeja', selected: _pattern == GarmentPattern.shirt, onSelected: () => _setPattern(GarmentPattern.shirt)),
          VChoiceChip(label: 'Celana', selected: _pattern == GarmentPattern.trousers, onSelected: () => _setPattern(GarmentPattern.trousers)),
          VChoiceChip(label: 'Rok lingkaran', selected: _pattern == GarmentPattern.circleSkirt, onSelected: () => _setPattern(GarmentPattern.circleSkirt)),
        ]),
        const SizedBox(height: VSpace.s3),
        if (_pattern == GarmentPattern.shirt)
          LabSlider(label: 'Lingkar dada', value: _chest, min: 70, max: 130, unit: 'cm', onChanged: (v) => setState(() => _chest = v)),
        if (_pattern != GarmentPattern.shirt)
          LabSlider(label: 'Lingkar pinggang', value: _waist, min: 50, max: 130, unit: 'cm', onChanged: (v) => setState(() => _waist = v)),
        if (_pattern == GarmentPattern.trousers)
          LabSlider(label: 'Lingkar pinggul', value: _hip, min: 70, max: 140, unit: 'cm', onChanged: (v) => setState(() => _hip = v)),
        LabSlider(label: 'Panjang pakaian', value: _length, min: 30, max: 140, unit: 'cm', onChanged: (v) => setState(() => _length = v)),
        if (_pattern == GarmentPattern.shirt)
          LabSlider(label: 'Panjang lengan', value: _sleeve, min: 10, max: 70, unit: 'cm', onChanged: (v) => setState(() => _sleeve = v)),
        Wrap(spacing: VSpace.s2, children: [
          for (final w in const [110.0, 150.0]) VChoiceChip(label: 'Lebar kain ${w.round()} cm', selected: _width == w, onSelected: () => setState(() => _width = w)),
        ]),
        LabSlider(label: 'Harga kain / meter', value: _price, min: 20000, max: 250000, unit: 'Rp', divisions: 46, onChanged: (v) => setState(() => _price = v)),
        const SizedBox(height: VSpace.s3),
        ResultCard(
          headline: '${(e.lengthCm / 100).toStringAsFixed(2)} m kain',
          sub: 'Perkiraan biaya ${rp(e.cost)}',
          steps: [
            for (final p in e.pieces) '${p.name}: ${p.formula} = ${p.areaCm2.round()} cm²',
            'Luas bersih = ${e.netAreaCm2.round()} cm²',
            'Luas kotor (+15% sisa) = ${e.grossAreaCm2.round()} cm²',
            'Panjang = ${e.grossAreaCm2.round()} ÷ ${_width.round()} = ${e.lengthCm.toStringAsFixed(1)} cm',
            'Biaya = ${(e.lengthCm / 100).toStringAsFixed(2)} m × ${rp(_price)} = ${rp(e.cost)}',
          ],
        ),
      ],
    );
  }
}
