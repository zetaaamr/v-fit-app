import 'dart:math' as math;

import 'vec3.dart';

/// Peran material: menentukan warna & kilap saat dirender.
enum MaterialRole { fabric, lining, trim, lens, skin }

/// Mesh segitiga ber-indeks. Satu mesh = satu material.
class Mesh {
  Mesh(this.role, this.vertices, this.indices) : normals = _computeNormals(vertices, indices);

  final MaterialRole role;
  final List<Vec3> vertices;
  final List<int> indices; // kelipatan 3
  final List<Vec3> normals;

  int get triangleCount => indices.length ~/ 3;

  static List<Vec3> _computeNormals(List<Vec3> v, List<int> idx) {
    final acc = List<Vec3>.filled(v.length, Vec3.zero);
    for (var i = 0; i < idx.length; i += 3) {
      final a = v[idx[i]], b = v[idx[i + 1]], c = v[idx[i + 2]];
      final n = (b - a).cross(c - a); // bobot = luas (tidak dinormalkan)
      acc[idx[i]] = acc[idx[i]] + n;
      acc[idx[i + 1]] = acc[idx[i + 1]] + n;
      acc[idx[i + 2]] = acc[idx[i + 2]] + n;
    }
    return [for (final n in acc) n.normalized()];
  }
}

/// Kumpulan mesh = satu model 3D.
class Model3D {
  Model3D(this.meshes) {
    var minX = double.infinity, minY = double.infinity, minZ = double.infinity;
    var maxX = -double.infinity, maxY = -double.infinity, maxZ = -double.infinity;
    for (final m in meshes) {
      for (final v in m.vertices) {
        minX = math.min(minX, v.x);
        minY = math.min(minY, v.y);
        minZ = math.min(minZ, v.z);
        maxX = math.max(maxX, v.x);
        maxY = math.max(maxY, v.y);
        maxZ = math.max(maxZ, v.z);
      }
    }
    min = Vec3(minX, minY, minZ);
    max = Vec3(maxX, maxY, maxZ);
    center = Vec3((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
    var r = 0.0;
    for (final m in meshes) {
      for (final v in m.vertices) {
        r = math.max(r, (v - center).length);
      }
    }
    radius = r;
  }

  final List<Mesh> meshes;
  late final Vec3 min;
  late final Vec3 max;
  late final Vec3 center;
  late final double radius;

  int get triangleCount => meshes.fold(0, (s, m) => s + m.triangleCount);
  int get vertexCount => meshes.fold(0, (s, m) => s + m.vertices.length);
  double get width => max.x - min.x;
  double get height => max.y - min.y;
  double get depth => max.z - min.z;
}

/// Satu cincin (irisan elips) pada kerangka loft.
class Ring {
  const Ring(this.y, this.rx, this.rz, {this.cx = 0, this.cz = 0});
  final double y, rx, rz, cx, cz;

  Ring lerp(Ring o, double t) => Ring(
        y + (o.y - y) * t,
        rx + (o.rx - rx) * t,
        rz + (o.rz - rz) * t,
        cx: cx + (o.cx - cx) * t,
        cz: cz + (o.cz - cz) * t,
      );
}

/// Interpolasi Catmull–Rom antar cincin kontrol → permukaan halus.
List<Ring> smoothRings(List<Ring> c, {int perSegment = 4}) {
  if (c.length < 3) return c;
  double cr(double p0, double p1, double p2, double p3, double t) {
    final t2 = t * t, t3 = t2 * t;
    return 0.5 *
        ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }

  final out = <Ring>[];
  for (var i = 0; i < c.length - 1; i++) {
    final p0 = c[math.max(0, i - 1)], p1 = c[i], p2 = c[i + 1], p3 = c[math.min(c.length - 1, i + 2)];
    for (var s = 0; s < perSegment; s++) {
      final t = s / perSegment;
      out.add(Ring(
        cr(p0.y, p1.y, p2.y, p3.y, t),
        math.max(0.003, cr(p0.rx, p1.rx, p2.rx, p3.rx, t)),
        math.max(0.003, cr(p0.rz, p1.rz, p2.rz, p3.rz, t)),
        cx: cr(p0.cx, p1.cx, p2.cx, p3.cx, t),
        cz: cr(p0.cz, p1.cz, p2.cz, p3.cz, t),
      ));
    }
  }
  out.add(c.last);
  return out;
}

/// Loft sebuah tabung dari deretan cincin elips (sumbu Y). [ripple] menambah lipatan kain.
Mesh loftRings(
  MaterialRole role,
  List<Ring> rings, {
  int segments = 28,
  double ripple = 0,
  int rippleLobes = 7,
  bool capTop = false,
  bool capBottom = false,
}) {
  final verts = <Vec3>[];
  final idx = <int>[];
  for (var i = 0; i < rings.length; i++) {
    final r = rings[i];
    for (var s = 0; s < segments; s++) {
      final th = 2 * math.pi * s / segments;
      final rip = ripple == 0 ? 1.0 : 1 + ripple * math.sin(rippleLobes * th + r.y * 9);
      verts.add(Vec3(r.cx + r.rx * rip * math.cos(th), r.y, r.cz + r.rz * rip * math.sin(th)));
    }
  }
  for (var i = 0; i < rings.length - 1; i++) {
    for (var s = 0; s < segments; s++) {
      final s2 = (s + 1) % segments;
      final a = i * segments + s, b = i * segments + s2;
      final c = (i + 1) * segments + s, d = (i + 1) * segments + s2;
      idx.addAll([a, b, c, b, d, c]);
    }
  }
  void cap(int ringIndex, bool top) {
    final r = rings[ringIndex];
    final center = verts.length;
    verts.add(Vec3(r.cx, r.y, r.cz));
    for (var s = 0; s < segments; s++) {
      final s2 = (s + 1) % segments;
      final a = ringIndex * segments + s, b = ringIndex * segments + s2;
      idx.addAll(top ? [center, b, a] : [center, a, b]);
    }
  }

  if (capTop) cap(0, true);
  if (capBottom) cap(rings.length - 1, false);
  return Mesh(role, verts, idx);
}

/// Tabung mengikuti garis dari [a] ke [b] dengan jari-jari berubah (elips opsional).
Mesh tubeBetween(
  MaterialRole role,
  Vec3 a,
  Vec3 b,
  double r0,
  double r1, {
  int segments = 18,
  int rings = 6,
  double squash = 1.0, // pengali jari-jari sumbu kedua
  bool capEnd = false,
}) {
  final dir = (b - a).normalized();
  final helper = dir.y.abs() < 0.9 ? const Vec3(0, 1, 0) : const Vec3(1, 0, 0);
  final u = dir.cross(helper).normalized();
  final v = dir.cross(u).normalized();
  final verts = <Vec3>[];
  final idx = <int>[];
  for (var i = 0; i <= rings; i++) {
    final t = i / rings;
    final c = a + (b - a) * t;
    final r = r0 + (r1 - r0) * t;
    for (var s = 0; s < segments; s++) {
      final th = 2 * math.pi * s / segments;
      verts.add(c + u * (r * math.cos(th)) + v * (r * squash * math.sin(th)));
    }
  }
  for (var i = 0; i < rings; i++) {
    for (var s = 0; s < segments; s++) {
      final s2 = (s + 1) % segments;
      final p = i * segments + s, q = i * segments + s2;
      final c = (i + 1) * segments + s, d = (i + 1) * segments + s2;
      idx.addAll([p, q, c, q, d, c]);
    }
  }
  if (capEnd) {
    final center = verts.length;
    verts.add(b);
    for (var s = 0; s < segments; s++) {
      final s2 = (s + 1) % segments;
      idx.addAll([center, rings * segments + s2, rings * segments + s]);
    }
  }
  return Mesh(role, verts, idx);
}

/// Bola (elipsoid) untuk kepala mannequin.
Mesh ellipsoid(MaterialRole role, Vec3 center, double rx, double ry, double rz,
    {int lon = 24, int lat = 14}) {
  final verts = <Vec3>[];
  final idx = <int>[];
  for (var i = 0; i <= lat; i++) {
    final phi = math.pi * i / lat;
    for (var s = 0; s < lon; s++) {
      final th = 2 * math.pi * s / lon;
      verts.add(Vec3(
        center.x + rx * math.sin(phi) * math.cos(th),
        center.y + ry * math.cos(phi),
        center.z + rz * math.sin(phi) * math.sin(th),
      ));
    }
  }
  for (var i = 0; i < lat; i++) {
    for (var s = 0; s < lon; s++) {
      final s2 = (s + 1) % lon;
      final a = i * lon + s, b = i * lon + s2;
      final c = (i + 1) * lon + s, d = (i + 1) * lon + s2;
      idx.addAll([a, b, c, b, d, c]);
    }
  }
  return Mesh(role, verts, idx);
}

/// Torus (bingkai kacamata): lingkaran utama [major] di bidang XY.
Mesh torusXY(MaterialRole role, Vec3 center, double majorX, double majorY, double minor,
    {int seg = 28, int tube = 8}) {
  final verts = <Vec3>[];
  final idx = <int>[];
  for (var i = 0; i < seg; i++) {
    final th = 2 * math.pi * i / seg;
    final ring = Vec3(math.cos(th) * majorX, math.sin(th) * majorY, 0);
    final outward = Vec3(math.cos(th), math.sin(th), 0);
    for (var j = 0; j < tube; j++) {
      final ph = 2 * math.pi * j / tube;
      verts.add(center + ring + outward * (minor * math.cos(ph)) + const Vec3(0, 0, 1) * (minor * math.sin(ph)));
    }
  }
  for (var i = 0; i < seg; i++) {
    final i2 = (i + 1) % seg;
    for (var j = 0; j < tube; j++) {
      final j2 = (j + 1) % tube;
      final a = i * tube + j, b = i * tube + j2;
      final c = i2 * tube + j, d = i2 * tube + j2;
      idx.addAll([a, c, b, b, c, d]);
    }
  }
  return Mesh(role, verts, idx);
}

/// Cakram elips datar (lensa kacamata).
Mesh discXY(MaterialRole role, Vec3 center, double rx, double ry, {int seg = 28}) {
  final verts = <Vec3>[center];
  final idx = <int>[];
  for (var i = 0; i < seg; i++) {
    final th = 2 * math.pi * i / seg;
    verts.add(center + Vec3(math.cos(th) * rx, math.sin(th) * ry, 0));
  }
  for (var i = 0; i < seg; i++) {
    final i2 = (i + 1) % seg;
    idx.addAll([0, 1 + i, 1 + i2]);
  }
  return Mesh(role, verts, idx);
}
