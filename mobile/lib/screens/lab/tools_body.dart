import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/theme.dart';
import '../../math/body_metrics.dart';
import '../../state/app_state.dart';
import '../../widgets/common.dart';
import 'lab_widgets.dart';

// ── 2. BMI & berat ideal ────────────────────────────────────────────────────

class BmiTool extends StatefulWidget {
  const BmiTool({super.key});
  @override
  State<BmiTool> createState() => _BmiToolState();
}

class _BmiToolState extends State<BmiTool> {
  late double _h, _w;
  bool _male = false;

  @override
  void initState() {
    super.initState();
    final m = context.read<AppState>().measurements;
    _h = m.height.clamp(120, 210).toDouble();
    _w = m.weight.clamp(30, 150).toDouble();
  }

  @override
  Widget build(BuildContext context) {
    final b = bmi(weightKg: _w, heightCm: _h);
    final cat = classifyBmi(b);
    final range = healthyWeightRange(_h);
    final devine = idealWeightDevine(heightCm: _h, male: _male);
    final color = switch (cat) {
      BmiCategory.normal => VColors.success,
      BmiCategory.underweight || BmiCategory.overweight => VColors.warning,
      _ => VColors.error,
    };
    final diff = _w - range.max;
    return ToolScaffold(
      title: 'BMI & Berat Ideal',
      concept: 'BMI = berat (kg) ÷ tinggi (m)². Kategori memakai ambang WHO Asia-Pasifik: 18,5 · 23 · 25 · 30.',
      children: [
        Row(children: [
          Expanded(child: VChoiceChip(label: 'Wanita', selected: !_male, onSelected: () => setState(() => _male = false))),
          const SizedBox(width: VSpace.s2),
          Expanded(child: VChoiceChip(label: 'Pria', selected: _male, onSelected: () => setState(() => _male = true))),
        ]),
        const SizedBox(height: VSpace.s3),
        LabSlider(label: 'Tinggi badan', value: _h, min: 120, max: 210, unit: 'cm', onChanged: (v) => setState(() => _h = v)),
        LabSlider(label: 'Berat badan', value: _w, min: 30, max: 150, unit: 'kg', onChanged: (v) => setState(() => _w = v)),
        const SizedBox(height: VSpace.s2),
        _BmiBar(bmi: b),
        const SizedBox(height: VSpace.s4),
        ResultCard(
          headline: 'BMI ${b.toStringAsFixed(1)} · ${cat.label}',
          color: color,
          sub: diff > 0
              ? 'Untuk masuk rentang sehat, turunkan ± ${diff.toStringAsFixed(1)} kg.'
              : (_w < range.min ? 'Untuk masuk rentang sehat, naikkan ± ${(range.min - _w).toStringAsFixed(1)} kg.' : 'Berat badanmu berada pada rentang sehat.'),
          steps: [
            '1) Tinggi = ${_h.round()} cm = ${(_h / 100).toStringAsFixed(2)} m',
            '2) BMI = ${_w.round()} ÷ ${(_h / 100).toStringAsFixed(2)}² = ${b.toStringAsFixed(2)}',
            '3) Kategori: ${cat.rule} → ${cat.label}',
            '4) Rentang sehat = 18,5 – 22,9 × ${(_h / 100).toStringAsFixed(2)}² = ${range.min.toStringAsFixed(1)} – ${range.max.toStringAsFixed(1)} kg',
            '5) Berat ideal Devine = ${_male ? '50' : '45,5'} + 2,3 × (tinggi_inci − 60) = ${devine.toStringAsFixed(1)} kg',
          ],
        ),
      ],
    );
  }
}

class _BmiBar extends StatelessWidget {
  const _BmiBar({required this.bmi});
  final double bmi;

  @override
  Widget build(BuildContext context) {
    // skala 14 – 36
    const lo = 14.0, hi = 36.0;
    double frac(double v) => ((v - lo) / (hi - lo)).clamp(0.0, 1.0);
    final segs = [
      (18.5, VColors.warning),
      (23.0, VColors.success),
      (25.0, VColors.warning),
      (30.0, VColors.error),
      (36.0, const Color(0xFFB3262E)),
    ];
    return LayoutBuilder(builder: (context, box) {
      var prev = lo;
      final children = <Widget>[];
      for (final s in segs) {
        final w = (frac(s.$1) - frac(prev)) * box.maxWidth;
        children.add(Container(width: w, height: 10, color: s.$2));
        prev = s.$1;
      }
      return Stack(
        clipBehavior: Clip.none,
        children: [
          ClipRRect(borderRadius: BorderRadius.circular(5), child: Row(children: children)),
          Positioned(
            left: frac(bmi) * box.maxWidth - 7,
            top: -4,
            child: Container(
              width: 14,
              height: 18,
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(4), border: Border.all(color: VColors.bg, width: 2)),
            ),
          ),
        ],
      );
    });
  }
}

// ── 3. Bentuk tubuh ─────────────────────────────────────────────────────────

class BodyShapeTool extends StatefulWidget {
  const BodyShapeTool({super.key});
  @override
  State<BodyShapeTool> createState() => _BodyShapeToolState();
}

class _BodyShapeToolState extends State<BodyShapeTool> {
  late double _bust, _waist, _hip;

  @override
  void initState() {
    super.initState();
    final m = context.read<AppState>().measurements;
    _bust = m.chest.clamp(70, 130).toDouble();
    _waist = m.waist.clamp(50, 130).toDouble();
    _hip = (m.chest + 6).clamp(70, 140).toDouble();
  }

  @override
  Widget build(BuildContext context) {
    final shape = classifyBodyShape(bust: _bust, waist: _waist, hip: _hip);
    final bustHip = _bust / _hip;
    final waistBust = _waist / _bust;
    final waistMax = _waist / (_bust > _hip ? _bust : _hip);
    final whr = waistHipRatio(_waist, _hip);
    return ToolScaffold(
      title: 'Bentuk Tubuh',
      concept: 'Klasifikasi memakai rasio lingkar dada (bust), pinggang, pinggul lewat aturan if-else bertingkat, lalu memberi saran potongan pakaian.',
      children: [
        LabSlider(label: 'Lingkar dada', value: _bust, min: 70, max: 130, unit: 'cm', onChanged: (v) => setState(() => _bust = v)),
        LabSlider(label: 'Lingkar pinggang', value: _waist, min: 50, max: 130, unit: 'cm', onChanged: (v) => setState(() => _waist = v)),
        LabSlider(label: 'Lingkar pinggul', value: _hip, min: 70, max: 140, unit: 'cm', onChanged: (v) => setState(() => _hip = v)),
        const SizedBox(height: VSpace.s3),
        ResultCard(
          headline: shape.label,
          sub: shape.advice,
          steps: [
            'Dada/Pinggul = ${_bust.round()}/${_hip.round()} = ${bustHip.toStringAsFixed(2)}',
            'Pinggang/Dada = ${_waist.round()}/${_bust.round()} = ${waistBust.toStringAsFixed(2)}',
            'Pinggang/maks(Dada,Pinggul) = ${waistMax.toStringAsFixed(2)}',
            'WHR (pinggang/pinggul) = ${whr.toStringAsFixed(2)}',
            'Aturan: |D/P−1| ≤ 0,05 dan W/D ≤ 0,75 → Hourglass; P/D > 1,05 → Pear; D/P > 1,05 → Inverted triangle; W/maks ≥ 0,85 → Apple; selain itu Rectangle.',
          ],
        ),
      ],
    );
  }
}

// ── 4. Kalori ───────────────────────────────────────────────────────────────

class CalorieTool extends StatefulWidget {
  const CalorieTool({super.key});
  @override
  State<CalorieTool> createState() => _CalorieToolState();
}

class _CalorieToolState extends State<CalorieTool> {
  late double _h, _w;
  double _age = 22;
  bool _male = false;
  ActivityLevel _level = ActivityLevel.light;
  CalorieGoal _goal = CalorieGoal.maintain;

  @override
  void initState() {
    super.initState();
    final m = context.read<AppState>().measurements;
    _h = m.height.clamp(120, 210).toDouble();
    _w = m.weight.clamp(30, 150).toDouble();
  }

  @override
  Widget build(BuildContext context) {
    final r = calorieTarget(
        weightKg: _w, heightCm: _h, age: _age.round(), male: _male, level: _level, goal: _goal);
    return ToolScaffold(
      title: 'Kalori Harian',
      concept: 'BMR (Mifflin–St Jeor) = 10·W + 6,25·H − 5·A + s. TDEE = BMR × faktor aktivitas. Target = TDEE ± penyesuaian tujuan.',
      children: [
        Row(children: [
          Expanded(child: VChoiceChip(label: 'Wanita', selected: !_male, onSelected: () => setState(() => _male = false))),
          const SizedBox(width: VSpace.s2),
          Expanded(child: VChoiceChip(label: 'Pria', selected: _male, onSelected: () => setState(() => _male = true))),
        ]),
        LabSlider(label: 'Usia', value: _age, min: 15, max: 70, unit: 'th', onChanged: (v) => setState(() => _age = v)),
        LabSlider(label: 'Tinggi', value: _h, min: 120, max: 210, unit: 'cm', onChanged: (v) => setState(() => _h = v)),
        LabSlider(label: 'Berat', value: _w, min: 30, max: 150, unit: 'kg', onChanged: (v) => setState(() => _w = v)),
        const LabSection('Aktivitas'),
        Wrap(spacing: VSpace.s2, runSpacing: VSpace.s2, children: [
          for (final l in ActivityLevel.values) VChoiceChip(label: l.label, selected: _level == l, onSelected: () => setState(() => _level = l)),
        ]),
        const LabSection('Tujuan'),
        Wrap(spacing: VSpace.s2, runSpacing: VSpace.s2, children: [
          for (final g in CalorieGoal.values) VChoiceChip(label: g.label, selected: _goal == g, onSelected: () => setState(() => _goal = g)),
        ]),
        const SizedBox(height: VSpace.s4),
        ResultCard(
          headline: '${r.target.round()} kkal/hari',
          sub: 'Protein ${r.proteinG.round()} g · Lemak ${r.fatG.round()} g · Karbo ${r.carbG.round()} g',
          steps: [
            'BMR = 10×${_w.round()} + 6,25×${_h.round()} − 5×${_age.round()} ${_male ? '+ 5' : '− 161'} = ${r.bmr.toStringAsFixed(1)}',
            'TDEE = ${r.bmr.toStringAsFixed(1)} × ${_level.factor} = ${r.tdee.toStringAsFixed(1)}',
            'Target = TDEE ${_goal.delta >= 0 ? '+' : '−'} ${_goal.delta.abs()} = ${r.target.round()} (min. 1200)',
            'Protein = 1,8 g × ${_w.round()} kg = ${r.proteinG.round()} g (${(r.proteinG * 4).round()} kkal)',
            'Lemak = 25% × ${r.target.round()} ÷ 9 = ${r.fatG.round()} g',
            'Karbo = sisa kalori ÷ 4 = ${r.carbG.round()} g',
          ],
        ),
      ],
    );
  }
}
