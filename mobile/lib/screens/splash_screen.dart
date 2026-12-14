import 'dart:async';

import 'package:flutter/material.dart';

import '../core/theme.dart';
import '../three_d/garment_models.dart';
import '../three_d/model_view.dart';
import '../widgets/aurora.dart';
import 'gate.dart';

/// Splash screen animasi: logo muncul, model 3D berputar, bar progres,
/// lalu otomatis masuk ke onboarding / login / beranda sesuai status sesi.
class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> with SingleTickerProviderStateMixin {
  static const _duration = Duration(milliseconds: 2800);
  late final AnimationController _c = AnimationController(vsync: this, duration: _duration);
  Timer? _timer;

  static const _spec = GarmentSpec(
    kind: GarmentKind.dress,
    style: GarmentStyle.festiveRobe,
    chestCm: 88,
    waistCm: 72,
    hipCm: 94,
    lengthCm: 147,
    sleeveCm: 60,
  );

  static const _messages = ['Menyiapkan model 3D…', 'Memuat katalog…', 'Mengkalibrasi ukuran…', 'Siap!'];

  @override
  void initState() {
    super.initState();
    _c.forward();
    _timer = Timer(_duration + const Duration(milliseconds: 250), _next);
  }

  void _next() {
    if (!mounted) return;
    Navigator.of(context).pushReplacement(PageRouteBuilder<void>(
      transitionDuration: const Duration(milliseconds: 500),
      pageBuilder: (_, __, ___) => const Gate(),
      transitionsBuilder: (_, a, __, child) => FadeTransition(opacity: a, child: child),
    ));
  }

  @override
  void dispose() {
    _timer?.cancel();
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: AuroraBackground(
        child: SafeArea(
          child: AnimatedBuilder(
            animation: _c,
            builder: (context, _) {
              final t = _c.value;
              final logoT = Curves.easeOutCubic.transform((t / 0.45).clamp(0.0, 1.0));
              final msgIndex = (t * (_messages.length - 0.001)).floor().clamp(0, _messages.length - 1).toInt();
              return Column(
                children: [
                  const Spacer(flex: 2),
                  SizedBox(
                    height: 300,
                    child: Opacity(
                      opacity: Curves.easeIn.transform((t / 0.3).clamp(0.0, 1.0)),
                      child: const Model3DView(
                        spec: _spec,
                        fabricColor: Color(0xFFC41E3A),
                        interactive: false,
                        initialYaw: 0.3,
                      ),
                    ),
                  ),
                  const SizedBox(height: VSpace.s4),
                  Opacity(
                    opacity: logoT,
                    child: Transform.translate(
                      offset: Offset(0, (1 - logoT) * 18),
                      child: const VLogo(size: 56),
                    ),
                  ),
                  const SizedBox(height: VSpace.s2),
                  Opacity(
                    opacity: logoT,
                    child: Text('VIRTUAL TRY-ON · SMART SIZING', style: VText.label(10)),
                  ),
                  const Spacer(flex: 2),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 72),
                    child: Column(
                      children: [
                        ClipRRect(
                          borderRadius: BorderRadius.circular(VRadius.full),
                          child: LinearProgressIndicator(
                            value: Curves.easeInOut.transform(t),
                            minHeight: 4,
                            backgroundColor: VColors.border,
                            valueColor: const AlwaysStoppedAnimation(VColors.accent),
                          ),
                        ),
                        const SizedBox(height: VSpace.s3),
                        Text(_messages[msgIndex], style: VText.body(12, color: VColors.textSecondary)),
                      ],
                    ),
                  ),
                  const SizedBox(height: VSpace.s8),
                  Text('Proyek UAS Pemrograman Mobile', style: VText.body(11, color: VColors.disabled)),
                  const SizedBox(height: VSpace.s5),
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}
