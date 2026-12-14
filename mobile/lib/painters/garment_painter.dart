import 'package:flutter/material.dart';

import '../models/models.dart';

/// Penempatan awal pakaian di atas foto: lebar relatif terhadap panggung,
/// rasio tinggi/lebar, dan titik tengah (0..1).
class GarmentPlacement {
  const GarmentPlacement({
    required this.widthFactor,
    required this.aspect,
    required this.cx,
    required this.cy,
  });

  final double widthFactor;
  final double aspect;
  final double cx;
  final double cy;

  static GarmentPlacement forCategory(ProductCategory c) {
    switch (c) {
      case ProductCategory.top:
        return const GarmentPlacement(widthFactor: 0.62, aspect: 440 / 360, cx: 0.5, cy: 0.40);
      case ProductCategory.outerwear:
        return const GarmentPlacement(widthFactor: 0.72, aspect: 440 / 360, cx: 0.5, cy: 0.42);
      case ProductCategory.dress:
        return const GarmentPlacement(widthFactor: 0.66, aspect: 520 / 360, cx: 0.5, cy: 0.56);
      case ProductCategory.bottom:
        return const GarmentPlacement(widthFactor: 0.58, aspect: 420 / 360, cx: 0.5, cy: 0.70);
      case ProductCategory.accessory:
        return const GarmentPlacement(widthFactor: 0.34, aspect: 0.42, cx: 0.5, cy: 0.20);
    }
  }
}

/// Siluet pakaian vektor (pengganti SVG `buildGarmentSvg` di versi web).
/// Digambar pada kanvas virtual 360 lebar lalu diskalakan ke ukuran widget.
class GarmentPainter extends CustomPainter {
  GarmentPainter({required this.category, required this.color});

  final ProductCategory category;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    const vw = 360.0;
    final vh = switch (category) {
      ProductCategory.dress => 520.0,
      ProductCategory.bottom => 420.0,
      ProductCategory.accessory => 151.0,
      _ => 440.0,
    };
    canvas.save();
    canvas.scale(size.width / vw, size.height / vh);

    switch (category) {
      case ProductCategory.top:
        _top(canvas);
      case ProductCategory.dress:
        _dress(canvas);
      case ProductCategory.bottom:
        _bottom(canvas);
      case ProductCategory.outerwear:
        _outerwear(canvas);
      case ProductCategory.accessory:
        _glasses(canvas);
    }
    canvas.restore();
  }

  Paint _fill(double opacity) =>
      Paint()..color = color.withAlpha((opacity * 255).round())..style = PaintingStyle.fill;

  Paint get _highlight => Paint()..color = const Color(0x29FFFFFF);

  Path _poly(List<double> pts) {
    final p = Path()..moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) {
      p.lineTo(pts[i], pts[i + 1]);
    }
    return p..close();
  }

  RRect _r(double x, double y, double w, double h, double r) =>
      RRect.fromRectAndRadius(Rect.fromLTWH(x, y, w, h), Radius.circular(r));

  void _top(Canvas c) {
    c.drawRRect(_r(80, 46, 200, 210, 34), _fill(.96));
    c.drawPath(
      _poly([118, 96, 86, 164, 68, 246, 120, 228, 136, 168, 178, 136, 182, 136, 224, 168, 240, 228, 292, 246, 274, 164, 246, 96]),
      _fill(.92),
    );
    c.drawRRect(_r(102, 250, 32, 132, 14), _fill(.9));
    c.drawRRect(_r(226, 250, 32, 132, 14), _fill(.9));
    c.drawPath(_poly([142, 64, 110, 12, 165, 40, 181, 76]), _fill(.8));
    c.drawPath(_poly([218, 64, 250, 12, 195, 40, 179, 76]), _fill(.8));
    c.drawPath(_poly([117, 92, 152, 66, 181, 76, 181, 105]), _highlight);
    c.drawPath(_poly([243, 92, 208, 66, 181, 76, 181, 105]), _highlight);
  }

  void _dress(Canvas c) {
    final body = Path()
      ..moveTo(132, 74)
      ..cubicTo(150, 44, 210, 44, 228, 74)
      ..lineTo(262, 152)
      ..lineTo(290, 450)
      ..lineTo(70, 450)
      ..lineTo(98, 152)
      ..close();
    c.drawPath(body, _fill(.96));
    c.drawPath(_poly([126, 84, 92, 158, 162, 206, 154, 450, 206, 450, 198, 206, 268, 158, 234, 84]), _fill(.88));

    final line = Paint()
      ..color = const Color(0x40FFFFFF)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 12
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    c.drawPath(Path()..moveTo(135, 78)..lineTo(180, 118)..lineTo(225, 78), line);
    c.drawPath(
      Path()..moveTo(170, 118)..lineTo(180, 198)..lineTo(190, 118),
      line..strokeWidth = 8..color = const Color(0x33FFFFFF),
    );
  }

  void _bottom(Canvas c) {
    c.drawPath(_poly([112, 42, 148, 92, 150, 164, 124, 404, 78, 404, 96, 146, 74, 92]), _fill(.96));
    c.drawPath(_poly([248, 42, 212, 92, 210, 164, 236, 404, 282, 404, 264, 146, 286, 92]), _fill(.96));
    c.drawPath(_poly([150, 72, 210, 72, 202, 164, 158, 164]), _fill(.9));
    final shade = Paint()..color = const Color(0x24FFFFFF);
    c.drawPath(_poly([122, 162, 170, 162, 166, 404, 128, 404]), shade);
    c.drawPath(_poly([238, 162, 190, 162, 194, 404, 232, 404]), shade);
  }

  void _outerwear(Canvas c) {
    c.drawPath(
      _poly([86, 112, 110, 68, 180, 42, 250, 68, 274, 112, 298, 286, 238, 350, 226, 404, 134, 404, 122, 350, 62, 286]),
      _fill(.96),
    );
    c.drawPath(
      _poly([106, 132, 133, 100, 180, 118, 227, 100, 254, 132, 238, 316, 180, 356, 122, 316]),
      Paint()..color = const Color(0x1FFFFFFF),
    );
    c.drawRRect(_r(118, 250, 34, 116, 14), _fill(.84));
    c.drawRRect(_r(208, 250, 34, 116, 14), _fill(.84));
    // zipper tengah
    c.drawLine(
      const Offset(180, 118),
      const Offset(180, 356),
      Paint()
        ..color = const Color(0x55FFFFFF)
        ..strokeWidth = 3,
    );
  }

  void _glasses(Canvas c) {
    final frame = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 12
      ..strokeCap = StrokeCap.round;
    final lens = Paint()..color = const Color(0xCC0B1224);

    const l = Rect.fromLTWH(12, 36, 138, 92);
    const r = Rect.fromLTWH(210, 36, 138, 92);
    final lr = RRect.fromRectAndRadius(l, const Radius.circular(40));
    final rr = RRect.fromRectAndRadius(r, const Radius.circular(40));

    c.drawRRect(lr, lens);
    c.drawRRect(rr, lens);
    c.drawRRect(lr, frame);
    c.drawRRect(rr, frame);
    // jembatan hidung & gagang
    c.drawPath(
      Path()
        ..moveTo(150, 66)
        ..quadraticBezierTo(180, 44, 210, 66),
      frame,
    );
    c.drawLine(const Offset(12, 62), const Offset(0, 40), frame);
    c.drawLine(const Offset(348, 62), const Offset(360, 40), frame);
    // kilau lensa
    final glint = Paint()
      ..color = const Color(0x40FFFFFF)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 6
      ..strokeCap = StrokeCap.round;
    c.drawLine(const Offset(40, 60), const Offset(70, 52), glint);
    c.drawLine(const Offset(238, 60), const Offset(268, 52), glint);
  }

  @override
  bool shouldRepaint(GarmentPainter old) => old.category != category || old.color != color;
}
