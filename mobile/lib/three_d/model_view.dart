import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

import 'garment_models.dart';
import 'mesh.dart';
import 'rasterizer.dart';
import 'vec3.dart';

/// Painter yang menggambar [RenderBuffers] dengan `drawVertices` (warna per-titik → Gouraud).
class _ModelPainter extends CustomPainter {
  _ModelPainter({
    required this.renderer,
    required this.model,
    required this.palette,
    required this.yaw,
    required this.pitch,
    required this.roll,
    required this.fillFactor,
    this.fixedPixelsPerMeter,
    this.anchor,
  });

  final SoftRenderer renderer;
  final Model3D model;
  final Palette palette;
  final double yaw, pitch, roll;
  final double fillFactor;
  final double? fixedPixelsPerMeter;
  /// Titik layar tempat titik asal model (garis bahu / pinggang) diletakkan; null = tengah kanvas.
  final Offset? anchor;

  @override
  void paint(Canvas canvas, Size size) {
    final ppu = fixedPixelsPerMeter ??
        (size.shortestSide == 0
            ? 1.0
            : (size.height / (model.height * 1.06)).clamp(1.0, size.width / (model.width * 1.06)).toDouble() * fillFactor);
    final rot = Mat3.rotationZ(roll) * Mat3.rotationX(pitch) * Mat3.rotationY(yaw);
    final buf = renderer.render(
      rotation: rot,
      pixelsPerUnit: ppu,
      centerX: anchor == null ? size.width / 2 : anchor!.dx + ppu * model.center.x,
      centerY: anchor == null ? size.height / 2 : anchor!.dy + ppu * model.center.y,
      palette: palette,
    );
    final v = ui.Vertices.raw(VertexMode.triangles, buf.positions, colors: buf.colors);
    canvas.drawVertices(v, BlendMode.dst, Paint());
    v.dispose();
  }

  @override
  bool shouldRepaint(_ModelPainter old) =>
      old.yaw != yaw ||
      old.pitch != pitch ||
      old.roll != roll ||
      old.model != model ||
      old.palette != palette ||
      old.fixedPixelsPerMeter != fixedPixelsPerMeter ||
      old.anchor != anchor ||
      old.fillFactor != fillFactor;
}

/// Tampilan model 3D interaktif: putar otomatis, seret untuk memutar.
class Model3DView extends StatefulWidget {
  const Model3DView({
    super.key,
    required this.spec,
    required this.fabricColor,
    this.trimColor = 0xFFD9B77A,
    this.autoRotate = true,
    this.interactive = true,
    this.initialYaw = 0.5,
    this.pitch = 0.10,
    this.fillFactor = 1.0,
  });

  final GarmentSpec spec;
  final Color fabricColor;
  final int trimColor;
  final bool autoRotate;
  final bool interactive;
  final double initialYaw;
  final double pitch;
  final double fillFactor;

  @override
  State<Model3DView> createState() => Model3DViewState();
}

class Model3DViewState extends State<Model3DView> with SingleTickerProviderStateMixin {
  late Model3D _model;
  late SoftRenderer _renderer;
  late Palette _palette;
  late final Ticker _ticker;
  late double _yaw = widget.initialYaw;
  double get _pitch => widget.pitch;
  Duration _last = Duration.zero;
  bool _dragging = false;

  double get yaw => _yaw;

  @override
  void initState() {
    super.initState();
    _build();
    _ticker = createTicker(_tick);
    if (widget.autoRotate) _ticker.start();
  }

  void _build() {
    _model = buildGarmentModel(widget.spec);
    _renderer = SoftRenderer(_model);
    _palette = Palette.fromFabric(widget.fabricColor.toARGB32() | 0xFF000000, trim: widget.trimColor);
  }

  @override
  void didUpdateWidget(Model3DView old) {
    super.didUpdateWidget(old);
    if (old.spec != widget.spec || old.fabricColor != widget.fabricColor || old.trimColor != widget.trimColor) {
      _build();
    }
    if (widget.autoRotate && !_ticker.isActive) {
      _last = Duration.zero;
      _ticker.start();
    } else if (!widget.autoRotate && _ticker.isActive) {
      _ticker.stop();
    }
  }

  void _tick(Duration t) {
    final dt = (t - _last).inMicroseconds / 1e6;
    _last = t;
    if (_dragging || dt <= 0 || dt > 0.2) return;
    setState(() => _yaw += dt * 0.6); // ≈ 34°/detik
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final paint = RepaintBoundary(
      child: CustomPaint(
        size: Size.infinite,
        painter: _ModelPainter(
          renderer: _renderer,
          model: _model,
          palette: _palette,
          yaw: _yaw,
          pitch: _pitch,
          roll: 0,
          fillFactor: widget.fillFactor,
        ),
      ),
    );
    if (!widget.interactive) return paint;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      // Hanya geser horizontal agar scroll vertikal halaman tetap berfungsi.
      onHorizontalDragStart: (_) => _dragging = true,
      onHorizontalDragUpdate: (d) => setState(() => _yaw += d.delta.dx * 0.014),
      onHorizontalDragEnd: (_) => _dragging = false,
      onHorizontalDragCancel: () => _dragging = false,
      child: paint,
    );
  }
}

/// Overlay 3D untuk try-on: ukuran tetap (piksel per meter) agar skala mengikuti ukuran badan.
class Model3DOverlay extends StatefulWidget {
  const Model3DOverlay({
    super.key,
    required this.spec,
    required this.fabricColor,
    required this.pixelsPerMeter,
    this.trimColor = 0xFFD9B77A,
    this.yaw = 0,
    this.pitch = 0.04,
    this.roll = 0,
    required this.anchor,
  });

  final GarmentSpec spec;
  final Color fabricColor;
  final double pixelsPerMeter;
  final int trimColor;
  final double yaw, pitch, roll;
  final Offset anchor;

  @override
  State<Model3DOverlay> createState() => _Model3DOverlayState();
}

class _Model3DOverlayState extends State<Model3DOverlay> {
  late Model3D _model;
  late SoftRenderer _renderer;
  late Palette _palette;

  @override
  void initState() {
    super.initState();
    _build();
  }

  void _build() {
    _model = buildGarmentModel(widget.spec);
    _renderer = SoftRenderer(_model);
    _palette = Palette.fromFabric(widget.fabricColor.toARGB32() | 0xFF000000, trim: widget.trimColor);
  }

  @override
  void didUpdateWidget(Model3DOverlay old) {
    super.didUpdateWidget(old);
    if (old.spec != widget.spec || old.fabricColor != widget.fabricColor || old.trimColor != widget.trimColor) {
      _build();
    }
  }

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: CustomPaint(
        size: Size.infinite,
        painter: _ModelPainter(
          renderer: _renderer,
          model: _model,
          palette: _palette,
          yaw: widget.yaw,
          pitch: widget.pitch,
          roll: widget.roll,
          fillFactor: 1,
          fixedPixelsPerMeter: widget.pixelsPerMeter,
          anchor: widget.anchor,
        ),
      ),
    );
  }
}
