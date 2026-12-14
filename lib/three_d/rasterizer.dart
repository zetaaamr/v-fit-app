import 'dart:math' as math;
import 'dart:typed_data';

import 'mesh.dart';
import 'vec3.dart';

/// Palet warna per material (ARGB int).
class Palette {
  const Palette(this.colors);
  final Map<MaterialRole, int> colors;

  /// Palet standar dari satu warna kain; trim emas/perak mengikuti [trim].
  factory Palette.fromFabric(int fabricArgb, {int trim = 0xFFD9B77A}) {
    return Palette({
      MaterialRole.fabric: fabricArgb,
      MaterialRole.lining: _shade(fabricArgb, 0.72),
      MaterialRole.trim: trim,
      MaterialRole.lens: 0xE0101A30,
      MaterialRole.skin: 0xFFA9B6CC,
    });
  }

  int of(MaterialRole r) => colors[r] ?? 0xFFCCCCCC;
}

int _shade(int argb, double f) {
  final a = (argb >> 24) & 0xFF;
  final r = (((argb >> 16) & 0xFF) * f).round().clamp(0, 255);
  final g = (((argb >> 8) & 0xFF) * f).round().clamp(0, 255);
  final b = ((argb & 0xFF) * f).round().clamp(0, 255);
  return (a << 24) | (r << 16) | (g << 8) | b;
}

/// Hasil proyeksi: segitiga tak-berbagi (3 titik per segitiga) terurut dari jauh ke dekat.
class RenderBuffers {
  RenderBuffers(this.positions, this.colors, this.triangles);
  final Float32List positions; // x,y × 3 per segitiga
  final Int32List colors; // ARGB × 3 per segitiga
  final int triangles;
}

/// Renderer perangkat lunak: rotasi → proyeksi perspektif → pencahayaan Gouraud
/// (ambient + diffuse + specular + rim) → painter's algorithm (urut kedalaman).
class SoftRenderer {
  SoftRenderer(this.model);

  final Model3D model;

  /// Arah cahaya di ruang kamera (menuju sumber): kiri-atas-depan.
  static final Vec3 lightDir = const Vec3(-0.45, 0.65, 0.62).normalized();

  RenderBuffers render({
    required Mat3 rotation,
    required double pixelsPerUnit,
    required double centerX,
    required double centerY,
    required Palette palette,
    double cameraDistance = 3.2,
    Vec3? pivot,
  }) {
    final c = pivot ?? model.center;
    final total = model.triangleCount;
    final pos = Float32List(total * 6);
    final col = Int32List(total * 3);
    final depth = Float64List(total);
    final order = List<int>.generate(total, (i) => i);

    var t = 0;
    const view = Vec3(0, 0, 1);
    final half = (lightDir + view).normalized();

    for (final mesh in model.meshes) {
      final n = mesh.vertices.length;
      final sx = Float64List(n), sy = Float64List(n), sz = Float64List(n);
      final nrm = List<Vec3>.filled(n, Vec3.zero);
      for (var i = 0; i < n; i++) {
        final p = rotation.apply(mesh.vertices[i] - c);
        final k = cameraDistance / (cameraDistance - p.z);
        sx[i] = centerX + pixelsPerUnit * p.x * k;
        sy[i] = centerY - pixelsPerUnit * p.y * k;
        sz[i] = p.z;
        nrm[i] = rotation.apply(mesh.normals[i]);
      }
      // Lapisan tambahan (trim/lining/lensa) digeser sedikit ke depan agar tidak
      // berebut dengan kain di bawahnya saat diurutkan (mencegah tepi bergerigi).
      final bias = switch (mesh.role) {
        MaterialRole.trim => 0.016,
        MaterialRole.lens => 0.006,
        MaterialRole.lining => 0.004,
        _ => 0.0,
      };
      final base = palette.of(mesh.role);
      final ba = (base >> 24) & 0xFF;
      final br = (base >> 16) & 0xFF, bg = (base >> 8) & 0xFF, bb = base & 0xFF;
      final shininess = switch (mesh.role) {
        MaterialRole.trim => 40.0,
        MaterialRole.lens => 70.0,
        MaterialRole.skin => 12.0,
        _ => 14.0,
      };
      final specK = switch (mesh.role) {
        MaterialRole.trim => 0.55,
        MaterialRole.lens => 0.9,
        MaterialRole.skin => 0.08,
        MaterialRole.fabric => 0.14,
        MaterialRole.lining => 0.10,
      };

      for (var i = 0; i < mesh.indices.length; i += 3) {
        final ia = mesh.indices[i], ib = mesh.indices[i + 1], ic = mesh.indices[i + 2];
        // Normal bidang (ruang kamera) untuk menentukan sisi depan/belakang.
        final ax = sx[ib] - sx[ia], ay = sy[ib] - sy[ia];
        final bx = sx[ic] - sx[ia], by = sy[ic] - sy[ia];
        // Layar: y ke bawah → tanda dibalik. cross>0 pada layar = menghadap kamera untuk urutan CCW model.
        final screenCross = ax * by - ay * bx;
        final front = screenCross < 0;
        final flip = front ? 1.0 : -1.0;
        final inside = front ? 1.0 : 0.55; // sisi dalam kain lebih gelap

        final ids = [ia, ib, ic];
        for (var v = 0; v < 3; v++) {
          final id = ids[v];
          final nn = nrm[id] * flip;
          final diff = math.max(0.0, nn.dot(lightDir));
          final spec = math.pow(math.max(0.0, nn.dot(half)), shininess) * specK;
          final rim = math.pow(1 - math.max(0.0, nn.dot(view)), 3) * 0.16;
          final lit = (0.34 + 0.78 * diff) * inside;
          final r = (br * lit + 255 * spec + 120 * rim).round().clamp(0, 255);
          final g = (bg * lit + 255 * spec + 140 * rim).round().clamp(0, 255);
          final b = (bb * lit + 255 * spec + 170 * rim).round().clamp(0, 255);
          pos[t * 6 + v * 2] = sx[id];
          pos[t * 6 + v * 2 + 1] = sy[id];
          col[t * 3 + v] = (ba << 24) | (r << 16) | (g << 8) | b;
        }
        depth[t] = (sz[ia] + sz[ib] + sz[ic]) / 3 + bias;
        t++;
      }
    }

    order.sort((a, b) => depth[a].compareTo(depth[b])); // jauh (z kecil) lebih dulu
    final spos = Float32List(total * 6);
    final scol = Int32List(total * 3);
    for (var i = 0; i < total; i++) {
      final o = order[i];
      spos.setRange(i * 6, i * 6 + 6, pos, o * 6);
      scol.setRange(i * 3, i * 3 + 3, col, o * 3);
    }
    return RenderBuffers(spos, scol, total);
  }
}
