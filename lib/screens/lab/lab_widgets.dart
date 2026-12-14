import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../widgets/common.dart';

/// Kerangka umum satu alat hitung: judul, deskripsi rumus, isi.
class ToolScaffold extends StatelessWidget {
  const ToolScaffold({super.key, required this.title, required this.concept, required this.children});

  final String title;
  final String concept;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: VColors.bg,
        title: Text(title.toUpperCase(), style: VText.label(13, color: VColors.textPrimary)),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s2, VSpace.s4, VSpace.s10),
        children: [
          Container(
            padding: const EdgeInsets.all(VSpace.s4),
            decoration: BoxDecoration(
              color: VColors.accentSubtle,
              borderRadius: BorderRadius.circular(VRadius.lg),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(Icons.functions_rounded, color: VColors.accent, size: 20),
                const SizedBox(width: VSpace.s3),
                Expanded(child: Text(concept, style: VText.body(13, color: VColors.textSecondary, height: 1.55))),
              ],
            ),
          ),
          const SizedBox(height: VSpace.s5),
          ...children,
        ],
      ),
    );
  }
}

/// Slider berlabel dengan nilai.
class LabSlider extends StatelessWidget {
  const LabSlider({
    super.key,
    required this.label,
    required this.value,
    required this.min,
    required this.max,
    required this.unit,
    required this.onChanged,
    this.divisions,
    this.decimals = 0,
  });

  final String label;
  final double value;
  final double min;
  final double max;
  final String unit;
  final int? divisions;
  final int decimals;
  final ValueChanged<double> onChanged;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(child: Text(label, style: VText.body(13, color: VColors.textSecondary))),
            Text('${value.toStringAsFixed(decimals)} $unit', style: VText.body(14, weight: FontWeight.w700)),
          ],
        ),
        Slider(
          value: value.clamp(min, max).toDouble(),
          min: min,
          max: max,
          divisions: divisions ?? (decimals == 0 ? (max - min).round() : null),
          onChanged: onChanged,
        ),
      ],
    );
  }
}

/// Kartu hasil dengan angka besar + daftar langkah perhitungan.
class ResultCard extends StatelessWidget {
  const ResultCard({super.key, required this.headline, this.sub, this.steps = const [], this.color});

  final String headline;
  final String? sub;
  final List<String> steps;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      strong: true,
      padding: const EdgeInsets.all(VSpace.s5),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('HASIL', style: VText.label(10)),
          const SizedBox(height: VSpace.s2),
          Text(headline, style: VText.display(28, weight: FontWeight.w800, color: color ?? VColors.accent)),
          if (sub != null) ...[
            const SizedBox(height: VSpace.s1),
            Text(sub!, style: VText.body(14, color: VColors.textSecondary, height: 1.5)),
          ],
          if (steps.isNotEmpty) ...[
            const SizedBox(height: VSpace.s4),
            const Divider(height: 1),
            const SizedBox(height: VSpace.s3),
            Text('LANGKAH PERHITUNGAN', style: VText.label(10)),
            const SizedBox(height: VSpace.s2),
            for (final s in steps)
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Text(s, style: VText.body(12.5, color: VColors.textSecondary, height: 1.5)),
              ),
          ],
        ],
      ),
    );
  }
}

class LabSection extends StatelessWidget {
  const LabSection(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: VSpace.s5, bottom: VSpace.s2),
        child: Text(text.toUpperCase(), style: VText.label(11)),
      );
}

/// Bilangan bulat dari TextField, dengan batas.
class IntField extends StatelessWidget {
  const IntField({super.key, required this.label, required this.value, required this.onChanged, this.min = 0, this.max = 999});

  final String label;
  final int value;
  final int min;
  final int max;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(child: Text(label, style: VText.body(14))),
        _btn(Icons.remove, () => onChanged((value - 1).clamp(min, max).toInt())),
        SizedBox(width: 44, child: Center(child: Text('$value', style: VText.body(16, weight: FontWeight.w700)))),
        _btn(Icons.add, () => onChanged((value + 1).clamp(min, max).toInt())),
      ],
    );
  }

  Widget _btn(IconData i, VoidCallback f) => InkWell(
        customBorder: const CircleBorder(),
        onTap: f,
        child: Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: VColors.borderStrong)),
          child: Icon(i, size: 18),
        ),
      );
}

String rp(num v) {
  final s = v.round().toString();
  final b = StringBuffer();
  for (var i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 == 0 && s[i - 1] != '-') b.write('.');
    b.write(s[i]);
  }
  return 'Rp $b';
}
