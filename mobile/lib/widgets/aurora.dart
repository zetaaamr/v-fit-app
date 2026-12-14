import 'package:flutter/material.dart';

import '../core/theme.dart';

/// Latar "aurora": navy gelap dengan cahaya lembut biru/perak/ungu.
class AuroraBackground extends StatelessWidget {
  const AuroraBackground({super.key, required this.child, this.intensity = 1});

  final Widget child;
  final double intensity;

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: [
        const ColoredBox(color: VColors.bg),
        Positioned(top: -120, left: -80, child: _blob(const Color(0xFF3B5BDB), 320)),
        Positioned(top: 140, right: -140, child: _blob(const Color(0xFF7C5CFF), 300)),
        Positioned(bottom: -140, left: -60, child: _blob(const Color(0xFF2AA6C9), 320)),
        child,
      ],
    );
  }

  Widget _blob(Color c, double size) => IgnorePointer(
        child: Container(
          width: size,
          height: size,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: RadialGradient(colors: [
              c.withValues(alpha: 0.30 * intensity),
              c.withValues(alpha: 0),
            ]),
          ),
        ),
      );
}

/// Logo teks V·FIT dengan gradien logam.
class VLogo extends StatelessWidget {
  const VLogo({super.key, this.size = 34});
  final double size;

  @override
  Widget build(BuildContext context) {
    return ShaderMask(
      shaderCallback: (r) => VColors.metal.createShader(r),
      child: Text('V·FIT',
          style: VText.display(size, weight: FontWeight.w800, color: Colors.white, height: 1.0)),
    );
  }
}

/// Lingkaran inisial pengguna.
class InitialsAvatar extends StatelessWidget {
  const InitialsAvatar({super.key, required this.initials, this.size = 48});
  final String initials;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        gradient: VColors.metal,
        shape: BoxShape.circle,
        border: Border.all(color: VColors.glassBorder),
      ),
      child: Text(initials, style: VText.display(size * 0.36, weight: FontWeight.w800, color: VColors.bg, height: 1)),
    );
  }
}
