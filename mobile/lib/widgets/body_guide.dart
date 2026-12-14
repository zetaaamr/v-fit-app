import 'package:flutter/material.dart';

import '../core/theme.dart';

/// Siluet panduan tubuh untuk menyejajarkan badan dengan pakaian saat try-on.
/// Koordinat dinormalisasi terhadap kotak [size]; kepala di atas, kaki di bawah.
class BodyGuidePainter extends CustomPainter {
  const BodyGuidePainter({this.opacity = 0.55});
  final double opacity;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    final p = Paint()
      ..color = VColors.accent.withValues(alpha: opacity)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2
      ..strokeCap = StrokeCap.round;

    Offset o(double x, double y) => Offset(w * x, h * y);

    // kepala
    canvas.drawOval(Rect.fromCenter(center: o(.5, .095), width: w * .17, height: h * .12), p);
    // leher + bahu + lengan + badan (satu jalur putus-putus halus)
    final path = Path()
      ..moveTo(w * .46, h * .15)
      ..lineTo(w * .45, h * .19)
      ..cubicTo(w * .36, h * .20, w * .27, h * .22, w * .24, h * .26)
      ..lineTo(w * .19, h * .50)
      ..moveTo(w * .54, h * .15)
      ..lineTo(w * .55, h * .19)
      ..cubicTo(w * .64, h * .20, w * .73, h * .22, w * .76, h * .26)
      ..lineTo(w * .81, h * .50)
      ..moveTo(w * .30, h * .26)
      ..cubicTo(w * .33, h * .36, w * .36, h * .42, w * .35, h * .50)
      ..lineTo(w * .34, h * .56)
      ..moveTo(w * .70, h * .26)
      ..cubicTo(w * .67, h * .36, w * .64, h * .42, w * .65, h * .50)
      ..lineTo(w * .66, h * .56)
      ..moveTo(w * .34, h * .56)
      ..lineTo(w * .36, h * .98)
      ..moveTo(w * .66, h * .56)
      ..lineTo(w * .64, h * .98)
      ..moveTo(w * .50, h * .56)
      ..lineTo(w * .50, h * .98);
    canvas.drawPath(path, p);
    // garis bahu & pinggang (acuan)
    final ref = Paint()
      ..color = VColors.accent.withValues(alpha: opacity * .6)
      ..strokeWidth = 1;
    canvas.drawLine(o(.22, .26), o(.78, .26), ref);
    canvas.drawLine(o(.30, .42), o(.70, .42), ref);
  }

  @override
  bool shouldRepaint(BodyGuidePainter old) => old.opacity != opacity;
}
