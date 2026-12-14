import 'dart:async';
import 'dart:ui' as ui;

import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../core/theme.dart';
import '../math/fit.dart';
import '../models/models.dart';
import '../state/app_state.dart';
import '../three_d/model_factory.dart';
import '../three_d/model_view.dart';
import '../widgets/body_guide.dart';
import '../widgets/common.dart';
import 'try_on_result_screen.dart';

/// Virtual Try-On layar penuh dengan kamera langsung + model pakaian **3D**.
///
/// Alur: sejajarkan badan dengan siluet panduan → atur posisi pakaian 3D
/// (geser / cubit / putar, slider rotasi 3D) → ambil foto (opsional timer) → "Selesai".
/// Skala pakaian dihitung dari ukuran badan di profil dan ukuran yang dipilih.
class TryOnScreen extends StatefulWidget {
  const TryOnScreen({
    super.key,
    required this.product,
    this.initialSize,
    this.initialColorName,
  });

  final Product product;
  final ClothingSize? initialSize;
  final String? initialColorName;

  @override
  State<TryOnScreen> createState() => _TryOnScreenState();
}

class _TryOnScreenState extends State<TryOnScreen> with WidgetsBindingObserver {
  CameraController? _controller;
  List<CameraDescription> _cameras = const [];
  int _cameraIndex = 0;
  String? _cameraError;
  bool _initializing = true;
  bool _flash = false;

  Uint8List? _photo;
  bool _photoMirrored = false;

  final _stageKey = GlobalKey();
  late int _colorIndex;
  late ClothingSize _size;

  // transformasi overlay 3D
  Offset _pan = Offset.zero;
  double _scale = 1;
  double _roll = 0;
  double _yaw = 0;
  double _baseScale = 1;
  double _baseRoll = 0;
  bool _touched = false;
  bool _busy = false;

  // kontrol kamera
  bool _showGuide = true;
  int _timerSeconds = 0; // 0 / 3 / 5
  int? _countdown;
  bool _cancelCountdown = false;

  Product get p => widget.product;
  bool get _isGlasses => p.category == ProductCategory.accessory;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);

    final idx = p.colors.indexWhere((c) => c.name == widget.initialColorName);
    _colorIndex = idx >= 0 ? idx : 0;
    _size = (widget.initialSize != null && p.sizes.contains(widget.initialSize))
        ? widget.initialSize!
        : p.sizes[p.sizes.length ~/ 2];

    _initCamera();
  }

  @override
  void dispose() {
    _cancelCountdown = true;
    WidgetsBinding.instance.removeObserver(this);
    _controller?.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final c = _controller;
    if (state == AppLifecycleState.inactive) {
      if (c != null) {
        _controller = null;
        c.dispose();
        if (mounted) setState(() {});
      }
    } else if (state == AppLifecycleState.resumed &&
        _photo == null &&
        _controller == null &&
        !_initializing) {
      _initCamera(desc: _cameras.isEmpty ? null : _cameras[_cameraIndex]);
    }
  }

  // ── Kamera ──────────────────────────────────────────────────────────────

  Future<void> _disposeController() async {
    final old = _controller;
    _controller = null;
    if (mounted) setState(() {});
    await old?.dispose();
  }

  Future<void> _initCamera({CameraDescription? desc}) async {
    setState(() {
      _initializing = true;
      _cameraError = null;
    });
    await _disposeController();

    try {
      if (_cameras.isEmpty) _cameras = await availableCameras();
      if (_cameras.isEmpty) {
        throw CameraException('noCamera', 'Tidak ada kamera pada perangkat ini.');
      }
      if (desc == null) {
        final front = _cameras.indexWhere((c) => c.lensDirection == CameraLensDirection.front);
        _cameraIndex = front >= 0 ? front : 0;
      } else {
        _cameraIndex = _cameras.indexOf(desc).clamp(0, _cameras.length - 1).toInt();
      }

      final c = CameraController(
        _cameras[_cameraIndex],
        ResolutionPreset.high,
        enableAudio: false,
      );
      await c.initialize();
      // Kunci orientasi foto ke potret agar sama dengan pratinjau.
      try {
        await c.lockCaptureOrientation(DeviceOrientation.portraitUp);
        await c.setFlashMode(FlashMode.off);
      } catch (_) {/* tidak semua perangkat mendukung */}
      _flash = false;
      if (!mounted || _photo != null) {
        await c.dispose();
        return;
      }
      setState(() => _controller = c);
    } on CameraException catch (e) {
      _cameraError = _cameraMessage(e);
    } catch (_) {
      _cameraError = 'Kamera tidak dapat dibuka.';
    } finally {
      if (mounted) setState(() => _initializing = false);
    }
  }

  String _cameraMessage(CameraException e) {
    switch (e.code) {
      case 'CameraAccessDenied':
      case 'CameraAccessDeniedWithoutPrompt':
      case 'CameraAccessRestricted':
        return 'Izin kamera ditolak. Aktifkan izin kamera di Pengaturan, atau pilih foto dari galeri.';
      case 'noCamera':
        return e.description ?? 'Tidak ada kamera pada perangkat ini.';
      default:
        return 'Kamera tidak dapat dibuka. Kamu tetap bisa memilih foto dari galeri.';
    }
  }

  bool get _isFront =>
      _cameras.isNotEmpty && _cameras[_cameraIndex].lensDirection == CameraLensDirection.front;

  Future<void> _flipCamera() async {
    if (_cameras.length < 2) return;
    HapticFeedback.selectionClick();
    final next = _cameras[(_cameraIndex + 1) % _cameras.length];
    await _initCamera(desc: next);
  }

  Future<void> _toggleFlash() async {
    final c = _controller;
    if (c == null || _isFront) return;
    HapticFeedback.selectionClick();
    try {
      await c.setFlashMode(_flash ? FlashMode.off : FlashMode.always);
      setState(() => _flash = !_flash);
    } catch (_) {
      _snack('Lampu kilat tidak tersedia.');
    }
  }

  void _cycleTimer() {
    HapticFeedback.selectionClick();
    setState(() => _timerSeconds = _timerSeconds == 0 ? 3 : (_timerSeconds == 3 ? 5 : 0));
  }

  Future<void> _onShutter() async {
    if (_countdown != null) {
      _cancelCountdown = true; // ketuk lagi = batalkan
      return;
    }
    if (_timerSeconds > 0) {
      _cancelCountdown = false;
      for (var s = _timerSeconds; s > 0; s--) {
        if (!mounted || _cancelCountdown) {
          if (mounted) setState(() => _countdown = null);
          return;
        }
        setState(() => _countdown = s);
        HapticFeedback.selectionClick();
        await Future<void>.delayed(const Duration(seconds: 1));
      }
      if (!mounted || _cancelCountdown) {
        if (mounted) setState(() => _countdown = null);
        return;
      }
      setState(() => _countdown = null);
    }
    await _capture();
  }

  Future<void> _capture() async {
    final c = _controller;
    if (c == null || !c.value.isInitialized || c.value.isTakingPicture) return;
    HapticFeedback.mediumImpact();
    try {
      final file = await c.takePicture();
      final bytes = await file.readAsBytes();
      final front = c.description.lensDirection == CameraLensDirection.front;
      if (!mounted) return;
      await _disposeController();
      setState(() {
        _photo = bytes;
        _photoMirrored = front;
      });
    } on CameraException {
      _snack('Gagal mengambil foto. Coba lagi.');
    }
  }

  Future<void> _pickFromGallery() async {
    try {
      final x = await ImagePicker().pickImage(
        source: ImageSource.gallery,
        maxWidth: 1800,
        imageQuality: 92,
      );
      if (x == null) return;
      final bytes = await x.readAsBytes();
      if (!mounted) return;
      await _disposeController();
      setState(() {
        _photo = bytes;
        _photoMirrored = false;
      });
    } catch (_) {
      _snack('Foto tidak dapat dibuka.');
    }
  }

  Future<void> _retake() async {
    setState(() => _photo = null);
    await _initCamera(desc: _cameras.isEmpty ? null : _cameras[_cameraIndex]);
  }

  // ── Overlay pakaian 3D ──────────────────────────────────────────────────

  void _resetOverlay() => setState(() {
        _pan = Offset.zero;
        _scale = 1;
        _roll = 0;
        _yaw = 0;
        _touched = false;
      });

  SizeChartEntry get _entry =>
      p.sizeChart.firstWhere((e) => e.size == _size, orElse: () => p.sizeChart.first);

  Future<void> _finish() async {
    if (_busy) return;
    setState(() => _busy = true);
    try {
      final boundary = _stageKey.currentContext?.findRenderObject() as RenderRepaintBoundary?;
      if (boundary == null) throw StateError('no boundary');
      final image = await boundary.toImage(pixelRatio: 2.0);
      final data = await image.toByteData(format: ui.ImageByteFormat.png);
      if (data == null) throw StateError('no data');
      if (!mounted) return;

      context.read<AppState>().addHistory(p.id);
      await Navigator.of(context).pushReplacement(
        MaterialPageRoute<void>(
          builder: (_) => TryOnResultScreen(
            bytes: data.buffer.asUint8List(),
            product: p,
            colorName: p.colors[_colorIndex].name,
            size: _size,
          ),
        ),
      );
    } catch (_) {
      if (mounted) {
        setState(() => _busy = false);
        _snack('Hasil try-on gagal dibuat. Coba lagi.');
      }
    }
  }

  void _snack(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(msg)));
  }

  // ── UI ──────────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    final inPhotoMode = _photo != null;

    return PopScope(
      canPop: !inPhotoMode,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _retake();
      },
      child: AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.light,
        child: Scaffold(
          body: SafeArea(
            child: Column(
              children: [
                _topBar(inPhotoMode),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: VSpace.s3),
                    child: _stage(inPhotoMode),
                  ),
                ),
                _bottomPanel(inPhotoMode),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _topBar(bool inPhotoMode) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(VSpace.s3, VSpace.s2, VSpace.s3, VSpace.s2),
      child: Row(
        children: [
          GlassIconButton(
            icon: Icons.close_rounded,
            label: 'Tutup try-on',
            onPressed: () => Navigator.of(context).pop(),
          ),
          const SizedBox(width: VSpace.s3),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('VIRTUAL TRY-ON · 3D', style: VText.label(9)),
                Text(p.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: VText.display(16, weight: FontWeight.w600)),
              ],
            ),
          ),
          GlassIconButton(
            icon: Icons.accessibility_new_rounded,
            label: _showGuide ? 'Sembunyikan panduan tubuh' : 'Tampilkan panduan tubuh',
            active: _showGuide,
            onPressed: () => setState(() => _showGuide = !_showGuide),
          ),
          if (!inPhotoMode && !_isFront && _controller != null) ...[
            const SizedBox(width: VSpace.s1),
            GlassIconButton(
              icon: _flash ? Icons.flash_on_rounded : Icons.flash_off_rounded,
              label: 'Lampu kilat',
              active: _flash,
              onPressed: _toggleFlash,
            ),
          ],
          if (!inPhotoMode && _cameras.length > 1) ...[
            const SizedBox(width: VSpace.s1),
            GlassIconButton(
              icon: Icons.cameraswitch_outlined,
              label: 'Ganti kamera',
              onPressed: _initializing ? null : _flipCamera,
            ),
          ],
        ],
      ),
    );
  }

  Widget _stage(bool inPhotoMode) {
    final state = context.watch<AppState>();
    final fit = _isGlasses
        ? null
        : analyzeFit(garmentChestCm: _entry.chest, bodyChestCm: state.measurements.chest);

    return ClipRRect(
      borderRadius: BorderRadius.circular(VRadius.xl),
      child: DecoratedBox(
        decoration: const BoxDecoration(color: VColors.surface),
        child: LayoutBuilder(
          builder: (context, box) {
            final w = box.maxWidth;
            final h = box.maxHeight;

            final ppm = (_isGlasses
                    ? pixelsPerMeterForGlasses(w)
                    : pixelsPerMeterForBody(stageWidth: w, bodyChestCm: state.measurements.chest)) *
                _scale;
            final base = switch (p.category) {
              ProductCategory.bottom => Offset(w * 0.5, h * 0.42),
              ProductCategory.accessory => Offset(w * 0.5, h * 0.10),
              _ => Offset(w * 0.5, h * 0.26),
            };

            return Stack(
              fit: StackFit.expand,
              children: [
                GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onScaleStart: (_) {
                    _baseScale = _scale;
                    _baseRoll = _roll;
                  },
                  onScaleUpdate: (d) => setState(() {
                    _touched = true;
                    _pan += d.focalPointDelta;
                    _scale = (_baseScale * d.scale).clamp(0.4, 3.0).toDouble();
                    _roll = _baseRoll + d.rotation;
                  }),
                  child: RepaintBoundary(
                    key: _stageKey,
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        _backdrop(),
                        Model3DOverlay(
                          spec: specForProduct(p, _size),
                          fabricColor: p.colors[_colorIndex].color,
                          trimColor: trimColorFor(p, p.colors[_colorIndex]),
                          pixelsPerMeter: ppm,
                          anchor: base + _pan,
                          yaw: _yaw,
                          roll: _roll,
                        ),
                      ],
                    ),
                  ),
                ),
                // Elemen di bawah ini TIDAK ikut tercapture.
                if (_showGuide && !inPhotoMode)
                  const IgnorePointer(child: CustomPaint(painter: BodyGuidePainter())),
                if (_hasMedia && !_touched)
                  const Positioned(
                    left: 0,
                    right: 0,
                    bottom: VSpace.s3,
                    child: Center(
                      child: _HudPill(icon: Icons.pan_tool_alt_outlined, text: 'Geser · cubit · putar pakaian'),
                    ),
                  ),
                if (fit != null)
                  Positioned(
                    left: VSpace.s3,
                    top: VSpace.s3,
                    child: FitChip(analysis: fit, size: _size),
                  ),
                if (_hasMedia && (_touched || _scale != 1 || _yaw != 0))
                  Positioned(
                    right: VSpace.s3,
                    top: VSpace.s3,
                    child: GlassIconButton(
                      icon: Icons.restart_alt_rounded,
                      label: 'Reset posisi pakaian',
                      onPressed: _resetOverlay,
                    ),
                  ),
                if (_countdown != null)
                  Center(
                    child: Text('$_countdown',
                        style: VText.display(120, weight: FontWeight.w800, color: Colors.white)),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }

  bool get _hasMedia => _photo != null || (_controller?.value.isInitialized ?? false);

  Widget _backdrop() {
    final photo = _photo;
    if (photo != null) {
      final img = Image.memory(photo, fit: BoxFit.cover, gaplessPlayback: true);
      return SizedBox.expand(
        child: _photoMirrored
            ? Transform(
                alignment: Alignment.center,
                transform: Matrix4.diagonal3Values(-1, 1, 1),
                child: img,
              )
            : img,
      );
    }

    final c = _controller;
    if (c != null && c.value.isInitialized) {
      // `aspectRatio` sudah memperhitungkan orientasi perangkat (potret → lebar/tinggi < 1).
      final ratio = c.value.aspectRatio;
      return SizedBox.expand(
        child: FittedBox(
          fit: BoxFit.cover,
          clipBehavior: Clip.hardEdge,
          child: SizedBox(width: 1000, height: 1000 / ratio, child: CameraPreview(c)),
        ),
      );
    }

    if (_initializing) {
      return const Center(child: CircularProgressIndicator(color: VColors.accent));
    }

    return Center(
      child: Padding(
        padding: const EdgeInsets.all(VSpace.s8),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.no_photography_outlined, size: 44, color: VColors.textSecondary),
            const SizedBox(height: VSpace.s4),
            Text(
              _cameraError ?? 'Kamera tidak tersedia.',
              textAlign: TextAlign.center,
              style: VText.body(14, color: VColors.textSecondary, height: 1.6),
            ),
            const SizedBox(height: VSpace.s5),
            PrimaryButton(
              label: 'Pilih dari galeri',
              icon: Icons.photo_library_outlined,
              expanded: false,
              onPressed: _pickFromGallery,
            ),
            const SizedBox(height: VSpace.s2),
            TextButton(
              onPressed: _initCamera,
              child: Text('Coba kamera lagi',
                  style: VText.body(14, color: VColors.accent, weight: FontWeight.w600)),
            ),
          ],
        ),
      ),
    );
  }

  Widget _bottomPanel(bool inPhotoMode) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s3, VSpace.s4, VSpace.s3),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          // Warna + ukuran
          SizedBox(
            height: 48,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: [
                if (p.colors.length > 1) ...[
                  for (var i = 0; i < p.colors.length; i++)
                    ColorDot(
                      color: p.colors[i].color,
                      name: p.colors[i].name,
                      selected: i == _colorIndex,
                      onTap: () => setState(() => _colorIndex = i),
                    ),
                  const SizedBox(width: VSpace.s3),
                  const VerticalDivider(width: 1, indent: 8, endIndent: 8),
                  const SizedBox(width: VSpace.s3),
                ],
                for (final s in p.sizes) ...[
                  Center(
                    child: VChoiceChip(
                      label: s.label,
                      minWidth: 48,
                      selected: s == _size,
                      onSelected: () => setState(() => _size = s),
                    ),
                  ),
                  const SizedBox(width: VSpace.s2),
                ],
              ],
            ),
          ),
          // Rotasi 3D
          Row(
            children: [
              const Icon(Icons.threed_rotation_rounded, size: 20, color: VColors.textSecondary),
              Expanded(
                child: Slider(
                  value: _yaw,
                  min: -1.2,
                  max: 1.2,
                  onChanged: (v) => setState(() {
                    _yaw = v;
                    _touched = true;
                  }),
                ),
              ),
              SizedBox(
                width: 44,
                child: Text('${(_yaw * 180 / 3.141592653589793).round()}°',
                    textAlign: TextAlign.right, style: VText.body(12, color: VColors.textSecondary)),
              ),
            ],
          ),
          if (inPhotoMode)
            Row(
              children: [
                Expanded(
                  child: GhostButton(
                    label: 'Ulangi',
                    icon: Icons.refresh_rounded,
                    onPressed: _busy ? null : _retake,
                  ),
                ),
                const SizedBox(width: VSpace.s3),
                Expanded(
                  flex: 2,
                  child: PrimaryButton(
                    label: _busy ? 'Memproses…' : 'Selesai',
                    icon: Icons.check_rounded,
                    onPressed: _busy ? null : _finish,
                  ),
                ),
              ],
            )
          else
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                SizedBox(
                  width: 64,
                  child: GlassIconButton(
                    icon: Icons.photo_library_outlined,
                    label: 'Pilih foto dari galeri',
                    onPressed: _pickFromGallery,
                  ),
                ),
                TryOnShutter(
                  enabled: _controller?.value.isInitialized ?? false,
                  counting: _countdown != null,
                  onTap: _onShutter,
                ),
                SizedBox(
                  width: 64,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      GlassIconButton(
                        icon: _timerSeconds == 0 ? Icons.timer_off_outlined : Icons.timer_outlined,
                        label: 'Timer foto',
                        active: _timerSeconds > 0,
                        onPressed: _cycleTimer,
                      ),
                      Text(_timerSeconds == 0 ? 'Timer off' : '${_timerSeconds}s',
                          style: VText.body(10, color: VColors.textSecondary)),
                    ],
                  ),
                ),
              ],
            ),
        ],
      ),
    );
  }
}

class FitChip extends StatelessWidget {
  const FitChip({super.key, required this.analysis, required this.size});

  final FitAnalysis analysis;
  final ClothingSize size;

  @override
  Widget build(BuildContext context) {
    final color = switch (analysis.verdict) {
      FitVerdict.tight => VColors.warning,
      FitVerdict.perfect => VColors.success,
      FitVerdict.relaxed => VColors.accent,
      FitVerdict.oversized => VColors.warning,
    };
    final ease = analysis.easeCm >= 0 ? '+${analysis.easeCm.round()}' : '${analysis.easeCm.round()}';
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: VSpace.s3, vertical: 6),
      decoration: BoxDecoration(
        color: VColors.glassHud,
        borderRadius: BorderRadius.circular(VRadius.full),
        border: Border.all(color: VColors.glassBorder),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.straighten, size: 14, color: color),
          const SizedBox(width: 6),
          Text('${size.label} · ${analysis.verdict.label} ($ease cm)',
              style: VText.body(12, weight: FontWeight.w600, color: color)),
        ],
      ),
    );
  }
}

class _HudPill extends StatelessWidget {
  const _HudPill({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: VSpace.s4, vertical: VSpace.s2),
      decoration: BoxDecoration(
        color: VColors.glassHud,
        borderRadius: BorderRadius.circular(VRadius.full),
        border: Border.all(color: VColors.glassBorder),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 16, color: VColors.accent),
          const SizedBox(width: VSpace.s2),
          Text(text, style: VText.body(12, weight: FontWeight.w500)),
        ],
      ),
    );
  }
}

class TryOnShutter extends StatelessWidget {
  const TryOnShutter({super.key, required this.enabled, required this.counting, required this.onTap});

  final bool enabled;
  final bool counting;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      enabled: enabled,
      label: counting ? 'Batalkan hitung mundur' : 'Ambil foto',
      child: GestureDetector(
        onTap: enabled ? onTap : null,
        child: Opacity(
          opacity: enabled ? 1 : 0.4,
          child: Container(
            width: 76,
            height: 76,
            padding: const EdgeInsets.all(5),
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              border: Border.all(color: VColors.accent, width: 3),
            ),
            child: Container(
              decoration: BoxDecoration(
                gradient: counting ? null : VColors.metal,
                color: counting ? VColors.error : null,
                shape: BoxShape.circle,
              ),
              child: counting ? const Icon(Icons.stop_rounded, color: Colors.white) : null,
            ),
          ),
        ),
      ),
    );
  }
}
