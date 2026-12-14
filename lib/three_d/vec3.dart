import 'dart:math' as math;

/// Vektor 3D immutable.
class Vec3 {
  const Vec3(this.x, this.y, this.z);
  final double x, y, z;

  static const zero = Vec3(0, 0, 0);

  Vec3 operator +(Vec3 o) => Vec3(x + o.x, y + o.y, z + o.z);
  Vec3 operator -(Vec3 o) => Vec3(x - o.x, y - o.y, z - o.z);
  Vec3 operator *(double s) => Vec3(x * s, y * s, z * s);
  Vec3 operator -() => Vec3(-x, -y, -z);

  double dot(Vec3 o) => x * o.x + y * o.y + z * o.z;
  Vec3 cross(Vec3 o) => Vec3(y * o.z - z * o.y, z * o.x - x * o.z, x * o.y - y * o.x);
  double get length => math.sqrt(x * x + y * y + z * z);

  Vec3 normalized() {
    final l = length;
    return l < 1e-12 ? const Vec3(0, 1, 0) : Vec3(x / l, y / l, z / l);
  }

  @override
  String toString() => 'Vec3(${x.toStringAsFixed(3)}, ${y.toStringAsFixed(3)}, ${z.toStringAsFixed(3)})';
}

/// Matriks rotasi 3×3 (baris-utama). Dipakai untuk memutar model dan
/// ditampilkan langsung di menu "Lab 3D" sebagai penerapan aljabar linear.
class Mat3 {
  const Mat3(this.m);
  final List<double> m; // 9 elemen: m[r*3 + c]

  static const identity = Mat3([1, 0, 0, 0, 1, 0, 0, 0, 1]);

  /// Rotasi mengelilingi sumbu X (pitch) sebesar [a] radian.
  factory Mat3.rotationX(double a) {
    final c = math.cos(a), s = math.sin(a);
    return Mat3([1, 0, 0, 0, c, -s, 0, s, c]);
  }

  /// Rotasi mengelilingi sumbu Y (yaw).
  factory Mat3.rotationY(double a) {
    final c = math.cos(a), s = math.sin(a);
    return Mat3([c, 0, s, 0, 1, 0, -s, 0, c]);
  }

  /// Rotasi mengelilingi sumbu Z (roll).
  factory Mat3.rotationZ(double a) {
    final c = math.cos(a), s = math.sin(a);
    return Mat3([c, -s, 0, s, c, 0, 0, 0, 1]);
  }

  double at(int r, int c) => m[r * 3 + c];

  Mat3 operator *(Mat3 o) {
    final out = List<double>.filled(9, 0);
    for (var r = 0; r < 3; r++) {
      for (var c = 0; c < 3; c++) {
        var s = 0.0;
        for (var k = 0; k < 3; k++) {
          s += at(r, k) * o.at(k, c);
        }
        out[r * 3 + c] = s;
      }
    }
    return Mat3(out);
  }

  Vec3 apply(Vec3 v) => Vec3(
        m[0] * v.x + m[1] * v.y + m[2] * v.z,
        m[3] * v.x + m[4] * v.y + m[5] * v.z,
        m[6] * v.x + m[7] * v.y + m[8] * v.z,
      );

  Mat3 get transposed => Mat3([m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);

  double get determinant =>
      m[0] * (m[4] * m[8] - m[5] * m[7]) -
      m[1] * (m[3] * m[8] - m[5] * m[6]) +
      m[2] * (m[3] * m[7] - m[4] * m[6]);
}
