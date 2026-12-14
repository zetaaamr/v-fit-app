import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../three_d/garment_models.dart';
import '../../three_d/model_view.dart';
import '../../three_d/vec3.dart';
import '../../widgets/common.dart';
import 'lab_widgets.dart';

// ── 11. Lab transformasi 3D ─────────────────────────────────────────────────

class Transform3DTool extends StatefulWidget {
  const Transform3DTool({super.key});
  @override
  State<Transform3DTool> createState() => _Transform3DToolState();
}

class _Transform3DToolState extends State<Transform3DTool> {
  double _yaw = 30, _pitch = 10, _roll = 0, _dist = 3.2;

  static const _spec = GarmentSpec(
    kind: GarmentKind.outerwear,
    style: GarmentStyle.bikerJacket,
    chestCm: 98,
    waistCm: 86,
    lengthCm: 66,
    sleeveCm: 63,
  );

  double _rad(double d) => d * math.pi / 180;

  @override
  Widget build(BuildContext context) {
    final ry = Mat3.rotationY(_rad(_yaw));
    final rx = Mat3.rotationX(_rad(_pitch));
    final rz = Mat3.rotationZ(_rad(_roll));
    final r = rz * rx * ry;
    const v = Vec3(0.2, 0.3, 0.1);
    final w = r.apply(v);
    final k = _dist / (_dist - w.z);
    String f(double x) => x.toStringAsFixed(3);
    return ToolScaffold(
      title: 'Lab Transformasi 3D',
      concept: 'Rotasi model memakai matriks R = Rz·Rx·Ry (aljabar linear). Proyeksi perspektif: x\' = x·D/(D−z). Inilah yang dihitung renderer 3D V-FIT tiap frame.',
      children: [
        SizedBox(
          height: 240,
          child: LayoutBuilder(
            builder: (context, box) => ClipRRect(
              borderRadius: BorderRadius.circular(VRadius.xl),
              child: DecoratedBox(
                decoration: const BoxDecoration(gradient: VColors.glassStrong),
                child: Model3DOverlay(
                  spec: _spec,
                  fabricColor: const Color(0xFFB8410F),
                  pixelsPerMeter: 230,
                  anchor: Offset(box.maxWidth / 2, 120),
                  yaw: _rad(_yaw),
                  pitch: _rad(_pitch),
                  roll: _rad(_roll),
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: VSpace.s3),
        LabSlider(label: 'Yaw (sumbu Y)', value: _yaw, min: -180, max: 180, unit: '°', onChanged: (x) => setState(() => _yaw = x)),
        LabSlider(label: 'Pitch (sumbu X)', value: _pitch, min: -60, max: 60, unit: '°', onChanged: (x) => setState(() => _pitch = x)),
        LabSlider(label: 'Roll (sumbu Z)', value: _roll, min: -90, max: 90, unit: '°', onChanged: (x) => setState(() => _roll = x)),
        LabSlider(label: 'Jarak kamera D', value: _dist, min: 1.5, max: 8, unit: 'm', decimals: 1, divisions: 65, onChanged: (x) => setState(() => _dist = x)),
        const SizedBox(height: VSpace.s2),
        GlassCard(
          padding: const EdgeInsets.all(VSpace.s4),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('MATRIKS R = Rz · Rx · Ry', style: VText.label(10)),
            const SizedBox(height: VSpace.s3),
            for (var row = 0; row < 3; row++)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Row(children: [
                  for (var c = 0; c < 3; c++)
                    Expanded(child: Text(r.at(row, c).toStringAsFixed(3), textAlign: TextAlign.center, style: VText.body(14, weight: FontWeight.w600))),
                ]),
              ),
            const SizedBox(height: VSpace.s3),
            Text('det(R) = ${r.determinant.toStringAsFixed(4)} (rotasi murni = 1)', style: VText.body(12, color: VColors.textSecondary)),
          ]),
        ),
        const SizedBox(height: VSpace.s3),
        ResultCard(
          headline: 'Titik → layar',
          sub: 'Contoh titik v = (0,2; 0,3; 0,1) meter',
          steps: [
            'R·v = (${f(w.x)}, ${f(w.y)}, ${f(w.z)})',
            'Faktor perspektif k = D ÷ (D − z) = ${_dist.toStringAsFixed(1)} ÷ (${_dist.toStringAsFixed(1)} − ${f(w.z)}) = ${f(k)}',
            'x\' = ${f(w.x)} × ${f(k)} = ${f(w.x * k)}  ·  y\' = ${f(w.y)} × ${f(k)} = ${f(w.y * k)}',
            'Pencahayaan: I = ambient + diffuse·max(0, n·L) + specular·(n·H)^m',
          ],
        ),
      ],
    );
  }
}
