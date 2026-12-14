import 'dart:math' as math;

import 'package:flutter_test/flutter_test.dart';
import 'package:v_fit_mobile/three_d/garment_models.dart';
import 'package:v_fit_mobile/three_d/rasterizer.dart';
import 'package:v_fit_mobile/three_d/vec3.dart';

void main() {
  group('Matriks rotasi', () {
    test('rotasi Y 90° memetakan (1,0,0) → (0,0,−1)', () {
      final v = Mat3.rotationY(math.pi / 2).apply(const Vec3(1, 0, 0));
      expect(v.x, closeTo(0, 1e-12));
      expect(v.z, closeTo(-1, 1e-12));
    });
    test('matriks rotasi ortogonal: R·Rᵀ = I dan det = 1', () {
      final r = Mat3.rotationX(0.4) * Mat3.rotationY(1.1) * Mat3.rotationZ(-0.7);
      final i = r * r.transposed;
      for (var k = 0; k < 9; k++) {
        expect(i.m[k], closeTo(Mat3.identity.m[k], 1e-12));
      }
      expect(r.determinant, closeTo(1, 1e-12));
    });
    test('rotasi mempertahankan panjang vektor', () {
      const v = Vec3(1.2, -3.4, 0.7);
      final out = (Mat3.rotationY(0.8) * Mat3.rotationX(0.3)).apply(v);
      expect(out.length, closeTo(v.length, 1e-12));
    });
  });

  group('Model 3D parametrik', () {
    const jacketS = GarmentSpec(
        kind: GarmentKind.outerwear, style: GarmentStyle.bikerJacket,
        chestCm: 92, waistCm: 80, lengthCm: 64, sleeveCm: 62);
    const jacketXL = GarmentSpec(
        kind: GarmentKind.outerwear, style: GarmentStyle.bikerJacket,
        chestCm: 110, waistCm: 98, lengthCm: 70, sleeveCm: 65);

    test('keliling cincin dada sesuai size chart (±2%)', () {
      for (final cm in [80.0, 92.0, 110.0]) {
        final r = radiiFromCircumference(cm);
        expect(ellipseCircumference(r.rx, r.rz) * 100, closeTo(cm, cm * 0.02));
      }
    });

    test('semua kategori menghasilkan mesh valid tanpa NaN', () {
      for (final spec in [
        jacketS,
        const GarmentSpec(kind: GarmentKind.top),
        const GarmentSpec(kind: GarmentKind.dress, style: GarmentStyle.corsetGown, lengthCm: 143, sleeveCm: 0),
        const GarmentSpec(kind: GarmentKind.dress, style: GarmentStyle.festiveRobe, lengthCm: 147, sleeveCm: 60),
        const GarmentSpec(kind: GarmentKind.trousers, style: GarmentStyle.wideLeg, lengthCm: 106),
        const GarmentSpec(kind: GarmentKind.glasses, style: GarmentStyle.retroGlasses, withMannequin: true),
      ]) {
        final m = buildGarmentModel(spec);
        expect(m.triangleCount, greaterThan(500), reason: '${spec.kind}');
        for (final mesh in m.meshes) {
          expect(mesh.indices.length % 3, 0);
          for (final i in mesh.indices) {
            expect(i, inInclusiveRange(0, mesh.vertices.length - 1));
          }
          for (final v in mesh.vertices) {
            expect(v.x.isNaN || v.y.isNaN || v.z.isNaN, isFalse);
          }
        }
      }
    });

    test('ukuran lebih besar → model 3D lebih lebar & lebih panjang', () {
      final s = buildGarmentModel(jacketS);
      final xl = buildGarmentModel(jacketXL);
      expect(xl.width, greaterThan(s.width));
      expect(xl.height, greaterThan(s.height));
    });

    test('normal mengarah keluar: titik di sisi depan torso punya normal z > 0', () {
      final m = buildGarmentModel(const GarmentSpec(kind: GarmentKind.top));
      final torso = m.meshes.first;
      var checked = 0;
      for (var i = 0; i < torso.vertices.length; i++) {
        final v = torso.vertices[i];
        if (v.z > 0.08 && v.x.abs() < 0.02 && v.y < -0.1 && v.y > -0.4) {
          expect(torso.normals[i].z, greaterThan(0.5));
          checked++;
        }
      }
      expect(checked, greaterThan(0));
    });
  });

  group('Renderer', () {
    final model = buildGarmentModel(const GarmentSpec(kind: GarmentKind.top));
    final palette = Palette.fromFabric(0xFF3366CC);

    test('buffer berukuran konsisten & koordinat berhingga', () {
      final b = SoftRenderer(model).render(
          rotation: Mat3.identity, pixelsPerUnit: 300, centerX: 150, centerY: 200, palette: palette);
      expect(b.triangles, model.triangleCount);
      expect(b.positions.length, b.triangles * 6);
      expect(b.colors.length, b.triangles * 3);
      for (final p in b.positions) {
        expect(p.isFinite, isTrue);
      }
    });

    test('hasil simetris: yaw 0 → pusat massa horizontal dekat centerX', () {
      final b = SoftRenderer(model).render(
          rotation: Mat3.identity, pixelsPerUnit: 300, centerX: 150, centerY: 200, palette: palette);
      var minX = double.infinity, maxX = -double.infinity;
      for (var i = 0; i < b.positions.length; i += 2) {
        minX = math.min(minX, b.positions[i]);
        maxX = math.max(maxX, b.positions[i]);
      }
      expect((minX + maxX) / 2, closeTo(150, 3));
    });

    test('perspektif: bagian yang lebih dekat tampak lebih besar', () {
      final near = SoftRenderer(model);
      final a = near.render(rotation: Mat3.identity, pixelsPerUnit: 300, centerX: 0, centerY: 0, palette: palette, cameraDistance: 1.2);
      final b = near.render(rotation: Mat3.identity, pixelsPerUnit: 300, centerX: 0, centerY: 0, palette: palette, cameraDistance: 50);
      double span(List<double> p) {
        var lo = double.infinity, hi = -double.infinity;
        for (var i = 0; i < p.length; i += 2) {
          lo = math.min(lo, p[i]);
          hi = math.max(hi, p[i]);
        }
        return hi - lo;
      }
      expect(span(a.positions.toList()), greaterThan(span(b.positions.toList())));
    });

    test('warna menyimpan alfa kain = 255 dan lensa < 255', () {
      final glasses = buildGarmentModel(const GarmentSpec(kind: GarmentKind.glasses));
      final b = SoftRenderer(glasses).render(
          rotation: Mat3.identity, pixelsPerUnit: 2000, centerX: 0, centerY: 0, palette: Palette.fromFabric(0xFFC9A96E));
      final alphas = b.colors.map((c) => (c >> 24) & 0xFF).toSet();
      expect(alphas.contains(255), isTrue);
      expect(alphas.any((a) => a < 255), isTrue);
    });
  });
}
