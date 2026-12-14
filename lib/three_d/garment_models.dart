import 'dart:math' as math;

import 'mesh.dart';
import 'vec3.dart';

enum GarmentKind { top, outerwear, dress, trousers, glasses }

/// Variasi gaya agar tiap produk punya siluet berbeda.
enum GarmentStyle { plain, corsetGown, festiveRobe, bikerJacket, wideLeg, retroGlasses }

/// Parameter model 3D. Semua ukuran dalam **cm** (diambil dari size chart produk),
/// sehingga mengganti ukuran (S → XL) benar-benar mengubah bentuk 3D.
class GarmentSpec {
  const GarmentSpec({
    required this.kind,
    this.style = GarmentStyle.plain,
    this.chestCm = 90,
    this.waistCm = 72,
    this.hipCm = 96,
    this.lengthCm = 65,
    this.sleeveCm = 58,
    this.sizeScale = 1,
    this.withMannequin = false,
  });

  final GarmentKind kind;
  final GarmentStyle style;
  final double chestCm;
  final double waistCm;
  final double hipCm;
  final double lengthCm;
  final double sleeveCm;

  /// Skala umum untuk aksesori (S=0.96, M=1, L=1.05).
  final double sizeScale;
  final bool withMannequin;

  @override
  bool operator ==(Object o) =>
      o is GarmentSpec &&
      o.kind == kind &&
      o.style == style &&
      o.chestCm == chestCm &&
      o.waistCm == waistCm &&
      o.hipCm == hipCm &&
      o.lengthCm == lengthCm &&
      o.sleeveCm == sleeveCm &&
      o.sizeScale == sizeScale &&
      o.withMannequin == withMannequin;

  @override
  int get hashCode =>
      Object.hash(kind, style, chestCm, waistCm, hipCm, lengthCm, sleeveCm, sizeScale, withMannequin);

  GarmentSpec copyWith({bool? withMannequin}) => GarmentSpec(
        kind: kind,
        style: style,
        chestCm: chestCm,
        waistCm: waistCm,
        hipCm: hipCm,
        lengthCm: lengthCm,
        sleeveCm: sleeveCm,
        sizeScale: sizeScale,
        withMannequin: withMannequin ?? this.withMannequin,
      );
}

/// Jari-jari elips (rx, rz) dari keliling [circumferenceCm] dengan rasio kedalaman/lebar 0,66.
/// Memakai aproksimasi Ramanujan sederhana: C ≈ 2π·√((a²+b²)/2).
({double rx, double rz}) radiiFromCircumference(double circumferenceCm, {double depthRatio = 0.66}) {
  final c = circumferenceCm / 100; // meter
  final a = c / (2 * math.pi * math.sqrt((1 + depthRatio * depthRatio) / 2));
  return (rx: a, rz: a * depthRatio);
}

/// Keliling elips (meter) – dipakai untuk verifikasi di unit test.
double ellipseCircumference(double rx, double rz) {
  final h = math.pow(rx - rz, 2) / math.pow(rx + rz, 2);
  return math.pi * (rx + rz) * (1 + 3 * h / (10 + math.sqrt(4 - 3 * h)));
}

Model3D buildGarmentModel(GarmentSpec s) {
  final meshes = switch (s.kind) {
    GarmentKind.top => _upper(s, jacket: false),
    GarmentKind.outerwear => _upper(s, jacket: true),
    GarmentKind.dress => _dress(s),
    GarmentKind.trousers => _trousers(s),
    GarmentKind.glasses => _glasses(s),
  };
  return Model3D(meshes);
}

// ── Mannequin ───────────────────────────────────────────────────────────────

List<Mesh> _mannequinUpper() => [
      ellipsoid(MaterialRole.skin, const Vec3(0, 0.15, -0.004), 0.072, 0.100, 0.088),
      tubeBetween(MaterialRole.skin, const Vec3(0, 0.12, -0.004), const Vec3(0, 0.0, -0.004), 0.042, 0.046),
    ];

// ── Atasan & outer ──────────────────────────────────────────────────────────

/// Kerangka torso atas: leher → bahu → dada → pinggang → pinggul/hem.
List<Ring> _torsoControls(GarmentSpec s, {required double hemCircumferenceCm, required double waistY}) {
  final chest = radiiFromCircumference(s.chestCm);
  final waist = radiiFromCircumference(s.waistCm);
  final hem = radiiFromCircumference(hemCircumferenceCm);
  final sw = 0.2 * s.chestCm / 90; // setengah lebar bahu
  final hemY = -s.lengthCm / 100;
  return [
    Ring(0.034, 0.064, 0.070, cz: -0.006),
    Ring(0.004, sw * 0.90, chest.rz * 0.80),
    Ring(-0.060, sw * 0.995, chest.rz * 0.96),
    Ring(-0.170, chest.rx, chest.rz),
    Ring(waistY, waist.rx, waist.rz, cz: -0.004),
    Ring(hemY * 0.88 + waistY * 0.12, (waist.rx + hem.rx) / 2, (waist.rz + hem.rz) / 2),
    Ring(hemY, hem.rx, hem.rz),
  ];
}

List<Mesh> _upper(GarmentSpec s, {required bool jacket}) {
  final meshes = <Mesh>[];
  final biker = s.style == GarmentStyle.bikerJacket;
  final waistY = -math.min(0.40, s.lengthCm / 100 * 0.62);
  final hemC = jacket ? s.waistCm * 0.99 : s.chestCm * 0.97;
  final controls = _torsoControls(s, hemCircumferenceCm: hemC, waistY: waistY);
  final rings = smoothRings(controls, perSegment: 4);
  meshes.add(loftRings(MaterialRole.fabric, rings, segments: 32, ripple: jacket ? 0.006 : 0.012));

  // Lengan
  final sw = 0.2 * s.chestCm / 90;
  final armR = 0.060 * math.sqrt(s.chestCm / 90);
  final cuffR = biker ? 0.040 : 0.045;
  for (final side in [-1.0, 1.0]) {
    final start = Vec3(side * (sw * 0.93), -0.050, 0.004);
    final ang = 17 * math.pi / 180;
    final len = s.sleeveCm / 100;
    final end = start + Vec3(side * math.sin(ang) * len, -math.cos(ang) * len, 0.045 * len);
    meshes.add(tubeBetween(MaterialRole.fabric, start, end, armR, cuffR,
        segments: 20, rings: 8, squash: 0.92));
    if (jacket) {
      // manset
      final cuffStart = end - (end - start).normalized() * 0.045;
      meshes.add(tubeBetween(MaterialRole.lining, cuffStart, end, cuffR * 1.06, cuffR * 1.06, segments: 20, rings: 1));
    }
  }

  if (jacket) {
    // Kerah berdiri + ban pinggang + zipper
    meshes.add(loftRings(
        MaterialRole.lining,
        [const Ring(0.030, 0.066, 0.072, cz: -0.006), const Ring(0.078, 0.078, 0.082, cz: -0.002)],
        segments: 24));
    final hemRing = controls.last;
    meshes.add(loftRings(
        MaterialRole.lining,
        [Ring(hemRing.y + 0.05, hemRing.rx * 1.014, hemRing.rz * 1.014, cz: hemRing.cz), Ring(hemRing.y, hemRing.rx * 1.014, hemRing.rz * 1.014, cz: hemRing.cz)],
        segments: 32));
    meshes.add(_frontStrip(rings, MaterialRole.trim, halfWidth: 0.006, startY: 0.034));
    if (biker) {
      // Panel quilting bahu (strip melengkung)
      for (final side in [-1.0, 1.0]) {
        meshes.add(tubeBetween(
          MaterialRole.lining,
          Vec3(side * sw * 0.55, 0.012, 0.0),
          Vec3(side * sw * 0.98, -0.052, 0.002),
          0.016,
          0.016,
          segments: 10,
          rings: 2,
          squash: 2.4,
        ));
      }
    }
  } else {
    // Kerah bulat
    meshes.add(loftRings(
        MaterialRole.lining,
        [const Ring(0.040, 0.064, 0.070, cz: -0.006), const Ring(0.030, 0.066, 0.072, cz: -0.006)],
        segments: 24));
  }
  if (s.withMannequin) meshes.addAll(_mannequinUpper());
  return meshes;
}

/// Pita tipis mengikuti garis tengah depan torso (zipper / kancing / korset).
Mesh _frontStrip(List<Ring> rings, MaterialRole role, {required double halfWidth, required double startY, double? endY}) {
  final verts = <Vec3>[];
  final idx = <int>[];
  final used = rings.where((r) => r.y <= startY && (endY == null || r.y >= endY)).toList();
  for (final r in used) {
    final z = r.cz + r.rz + 0.0035;
    verts.add(Vec3(-halfWidth, r.y, z));
    verts.add(Vec3(halfWidth, r.y, z));
  }
  for (var i = 0; i < used.length - 1; i++) {
    final a = i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.addAll([a, c, b, b, c, d]);
  }
  return Mesh(role, verts, idx);
}

// ── Dress ───────────────────────────────────────────────────────────────────

List<Mesh> _dress(GarmentSpec s) {
  final meshes = <Mesh>[];
  final corset = s.style == GarmentStyle.corsetGown;
  final festive = s.style == GarmentStyle.festiveRobe;

  final chest = radiiFromCircumference(s.chestCm);
  final waistC = corset ? s.waistCm * 0.92 : s.waistCm;
  final waist = radiiFromCircumference(waistC);
  final hipC = math.max(s.hipCm, s.chestCm + 4);
  final hip = radiiFromCircumference(hipC);
  final sw = 0.2 * s.chestCm / 90;
  final len = s.lengthCm / 100;
  final hemFlare = corset ? 2.3 : (festive ? 1.12 : 1.5);
  final hem = radiiFromCircumference(hipC * hemFlare);

  List<Ring> controls;
  if (corset) {
    // tanpa lengan: tepi atas bentuk sweetheart di bawah bahu
    controls = [
      Ring(-0.035, sw * 0.82, chest.rz * 0.84),
      Ring(-0.090, chest.rx * 1.02, chest.rz * 1.0),
      Ring(-0.190, chest.rx, chest.rz),
      Ring(-0.360, waist.rx, waist.rz),
      Ring(-0.520, hip.rx * 0.98, hip.rz),
      Ring(-len * 0.55, hip.rx * 1.35, hip.rz * 1.35),
      Ring(-len * 0.82, (hip.rx + hem.rx) / 2 * 1.02, (hip.rz + hem.rz) / 2 * 1.02),
      Ring(-len, hem.rx, hem.rz),
    ];
  } else {
    controls = [
      Ring(0.034, 0.064, 0.070, cz: -0.006),
      Ring(0.004, sw * 0.90, chest.rz * 0.80),
      Ring(-0.060, sw * 0.995, chest.rz * 0.96),
      Ring(-0.170, chest.rx, chest.rz),
      Ring(-0.380, waist.rx, waist.rz),
      Ring(-0.580, hip.rx, hip.rz),
      Ring(-len * 0.62, hip.rx * 1.02 + (hem.rx - hip.rx) * 0.45, hip.rz * 1.02 + (hem.rz - hip.rz) * 0.45),
      Ring(-len, hem.rx, hem.rz),
    ];
  }
  final rings = smoothRings(controls, perSegment: 4);
  meshes.add(loftRings(MaterialRole.fabric, rings, segments: 36, ripple: corset ? 0.02 : 0.012, rippleLobes: corset ? 9 : 6));

  if (corset) {
    // Korset: pita renda depan + dua strap bahu + rok berlapis (layered) + bolero
    meshes.add(_frontStrip(rings, MaterialRole.trim, halfWidth: 0.014, startY: -0.05, endY: -0.40));
    for (final side in [-1.0, 1.0]) {
      meshes.add(tubeBetween(MaterialRole.fabric, Vec3(side * sw * 0.70, 0.003, 0.0),
          Vec3(side * sw * 0.62, -0.060, 0.012), 0.011, 0.011, segments: 8, rings: 2, squash: 0.6));
    }
    final layer = smoothRings([
      Ring(-0.360, waist.rx * 1.04, waist.rz * 1.04),
      Ring(-0.52, hip.rx * 1.18, hip.rz * 1.18),
      Ring(-len * 0.58, hip.rx * 1.55, hip.rz * 1.55),
      Ring(-len * 0.66, hip.rx * 1.75, hip.rz * 1.75),
    ], perSegment: 4);
    meshes.add(loftRings(MaterialRole.lining, layer, segments: 36, ripple: 0.03, rippleLobes: 8));
  } else {
    // Lengan panjang
    final armR = 0.060 * math.sqrt(s.chestCm / 90);
    final cuffR = festive ? 0.072 : 0.045;
    for (final side in [-1.0, 1.0]) {
      final start = Vec3(side * sw * 0.93, -0.050, 0.004);
      final ang = (festive ? 24 : 16) * math.pi / 180;
      final l = (s.sleeveCm <= 0 ? 55 : s.sleeveCm) / 100;
      final end = start + Vec3(side * math.sin(ang) * l, -math.cos(ang) * l, 0.04 * l);
      meshes.add(tubeBetween(MaterialRole.fabric, start, end, armR, cuffR, segments: 20, rings: 8, squash: 0.92));
      if (festive) {
        meshes.add(tubeBetween(MaterialRole.trim, end - (end - start).normalized() * 0.04, end,
            cuffR * 1.05, cuffR * 1.05, segments: 20, rings: 1));
      }
    }
    // Kerah mandarin
    meshes.add(loftRings(
        festive ? MaterialRole.trim : MaterialRole.lining,
        [const Ring(0.030, 0.066, 0.072, cz: -0.006), Ring(festive ? 0.085 : 0.055, festive ? 0.072 : 0.064, festive ? 0.076 : 0.070, cz: -0.004)],
        segments: 24));
  }

  if (festive) {
    // Pita hias emas: pinggir hem, ikat pinggang, kancing tengah depan
    final hemRing = controls.last;
    meshes.add(loftRings(MaterialRole.trim, [
      Ring(hemRing.y + 0.06, hemRing.rx * 1.014, hemRing.rz * 1.014),
      Ring(hemRing.y, hemRing.rx * 1.014, hemRing.rz * 1.014),
    ], segments: 36));
    meshes.add(loftRings(MaterialRole.trim, [
      Ring(-0.335, waist.rx * 1.04, waist.rz * 1.04),
      Ring(-0.395, waist.rx * 1.04, waist.rz * 1.04),
    ], segments: 36));
    meshes.add(_frontStrip(rings, MaterialRole.trim, halfWidth: 0.009, startY: 0.03));
  }
  if (s.withMannequin) meshes.addAll(_mannequinUpper());
  return meshes;
}

// ── Celana ──────────────────────────────────────────────────────────────────

List<Mesh> _trousers(GarmentSpec s) {
  final meshes = <Mesh>[];
  final wide = s.style == GarmentStyle.wideLeg;
  final waist = radiiFromCircumference(s.waistCm);
  final hip = radiiFromCircumference(math.max(s.hipCm, s.waistCm + 14));
  final len = s.lengthCm / 100;

  final pelvis = smoothRings([
    Ring(0.0, waist.rx, waist.rz),
    Ring(-0.10, (waist.rx + hip.rx) / 2, (waist.rz + hip.rz) / 2),
    Ring(-0.21, hip.rx, hip.rz),
    Ring(-0.29, hip.rx * 0.97, hip.rz * 0.97),
  ], perSegment: 4);
  meshes.add(loftRings(MaterialRole.fabric, pelvis, segments: 32, ripple: 0.01));
  // ban pinggang
  meshes.add(loftRings(MaterialRole.lining, [
    Ring(0.012, waist.rx * 1.02, waist.rz * 1.02),
    Ring(-0.038, waist.rx * 1.022, waist.rz * 1.022),
  ], segments: 32));

  final legBase = math.max(s.hipCm, s.waistCm + 14);
  final thigh = radiiFromCircumference(legBase * 0.60, depthRatio: 0.9);
  final hemC = legBase * (wide ? 0.78 : 0.56);
  final hemR = radiiFromCircumference(hemC, depthRatio: 0.9);
  final kneeC = legBase * (wide ? 0.62 : 0.50);
  final knee = radiiFromCircumference(kneeC, depthRatio: 0.9);

  for (final side in [-1.0, 1.0]) {
    final cx0 = side * hip.rx * 0.46;
    final cx1 = side * hip.rx * 0.50;
    final leg = smoothRings([
      Ring(-0.20, thigh.rx, thigh.rz, cx: cx0),
      Ring(-0.30, thigh.rx * 0.98, thigh.rz * 0.98, cx: cx0),
      Ring(-len * 0.52, knee.rx, knee.rz, cx: cx1),
      Ring(-len * 0.80, (knee.rx + hemR.rx) / 2, (knee.rz + hemR.rz) / 2, cx: cx1),
      Ring(-len, hemR.rx, hemR.rz, cx: cx1),
    ], perSegment: 4);
    meshes.add(loftRings(MaterialRole.fabric, leg, segments: 24, ripple: wide ? 0.02 : 0.008, rippleLobes: 5));
    meshes.add(loftRings(MaterialRole.trim, [
      Ring(-len + 0.045, hemR.rx * 1.015, hemR.rz * 1.015, cx: cx1),
      Ring(-len, hemR.rx * 1.015, hemR.rz * 1.015, cx: cx1),
    ], segments: 24));
  }
  return meshes;
}

// ── Kacamata ────────────────────────────────────────────────────────────────

List<Mesh> _glasses(GarmentSpec s) {
  final sc = s.sizeScale;
  final meshes = <Mesh>[];
  const z = 0.016;
  final lensRx = 0.031 * sc, lensRy = 0.027 * sc, gap = 0.040 * sc;
  for (final side in [-1.0, 1.0]) {
    final c = Vec3(side * gap, 0, z);
    meshes.add(torusXY(MaterialRole.trim, c, lensRx, lensRy, 0.0030, seg: 32, tube: 8));
    meshes.add(discXY(MaterialRole.lens, c + const Vec3(0, 0, 0.0006), lensRx, lensRy, seg: 32));
    // gagang ke belakang
    final from = Vec3(side * (gap + lensRx + 0.002), 0.006 * sc, z);
    final to = Vec3(side * (gap + lensRx + 0.003), 0.002, z - 0.130);
    meshes.add(tubeBetween(MaterialRole.trim, from, to, 0.0026, 0.0024, segments: 8, rings: 4));
  }
  // jembatan hidung
  meshes.add(tubeBetween(MaterialRole.trim, Vec3(-gap + lensRx, 0.008 * sc, z), Vec3(gap - lensRx, 0.008 * sc, z),
      0.0028, 0.0028, segments: 8, rings: 3));
  // alis atas (retro)
  meshes.add(tubeBetween(MaterialRole.trim, Vec3(-gap - lensRx * 0.9, lensRy * 0.92, z), Vec3(gap + lensRx * 0.9, lensRy * 0.92, z),
      0.0030, 0.0030, segments: 8, rings: 8));
  if (s.withMannequin) {
    meshes.add(ellipsoid(MaterialRole.skin, const Vec3(0, -0.012, -0.100), 0.066, 0.100, 0.098, lon: 40, lat: 24));
  }
  return meshes;
}
