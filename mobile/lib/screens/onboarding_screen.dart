import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../core/theme.dart';
import '../state/session_state.dart';
import '../three_d/garment_models.dart';
import '../three_d/model_view.dart';
import '../widgets/web_model_view.dart';
import '../widgets/aurora.dart';
import '../widgets/body_guide.dart';
import '../widgets/common.dart';

/// Layar "Mulai": 3 halaman pengantar fitur, ditampilkan sekali pada pemakaian pertama.
class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key});

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final _controller = PageController();
  int _page = 0;

  static const _titles = [
    'Lihat pakaian\ndalam 3D.',
    'Coba langsung\nlewat kamera.',
    'Ukuran pas dengan\nhitungan pintar.',
  ];
  static const _texts = [
    'Putar dan zoom model 3D tiap produk. Bentuknya mengikuti tabel ukuran asli, jadi S dan XL benar-benar tampak berbeda.',
    'Sejajarkan badanmu dengan panduan siluet, atur posisi pakaian 3D dengan gestur, lalu simpan hasilnya.',
    'BMI, bentuk tubuh, konversi ukuran, kebutuhan kain, cicilan, sampai kombinasi outfit — semua ada di Lab Hitung.',
  ];

  Future<void> _finish() async {
    HapticFeedback.mediumImpact();
    await context.read<SessionState>().finishOnboarding();
  }

  void _next() {
    if (_page == 2) {
      _finish();
    } else {
      _controller.nextPage(duration: const Duration(milliseconds: 350), curve: Curves.easeOutCubic);
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: AuroraBackground(
        child: SafeArea(
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(VSpace.s5, VSpace.s3, VSpace.s3, 0),
                child: Row(
                  children: [
                    const VLogo(size: 24),
                    const Spacer(),
                    if (_page < 2)
                      TextButton(
                        onPressed: _finish,
                        child: Text('Lewati', style: VText.body(14, color: VColors.textSecondary, weight: FontWeight.w600)),
                      ),
                  ],
                ),
              ),
              Expanded(
                child: PageView(
                  controller: _controller,
                  onPageChanged: (i) => setState(() => _page = i),
                  children: const [_Page3D(), _PageCamera(), _PageMath()],
                ),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: VSpace.s6),
                child: AnimatedSwitcher(
                  duration: const Duration(milliseconds: 250),
                  child: Column(
                    key: ValueKey(_page),
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(_titles[_page], style: VText.display(32, weight: FontWeight.w800, height: 1.1)),
                      const SizedBox(height: VSpace.s3),
                      Text(_texts[_page], style: VText.body(14, color: VColors.textSecondary, height: 1.6)),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: VSpace.s5),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: VSpace.s6),
                child: Row(
                  children: [
                    for (var i = 0; i < 3; i++)
                      AnimatedContainer(
                        duration: const Duration(milliseconds: 250),
                        margin: const EdgeInsets.only(right: 6),
                        height: 6,
                        width: i == _page ? 26 : 6,
                        decoration: BoxDecoration(
                          color: i == _page ? VColors.accent : VColors.borderStrong,
                          borderRadius: BorderRadius.circular(VRadius.full),
                        ),
                      ),
                    const Spacer(),
                    SizedBox(
                      width: 168,
                      child: PrimaryButton(
                        label: _page == 2 ? 'Mulai' : 'Lanjut',
                        icon: _page == 2 ? Icons.rocket_launch_outlined : Icons.arrow_forward_rounded,
                        onPressed: _next,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: VSpace.s6),
            ],
          ),
        ),
      ),
    );
  }
}

class _Page3D extends StatelessWidget {
  const _Page3D();

  @override
  Widget build(BuildContext context) {
    return const Padding(
      padding: EdgeInsets.all(VSpace.s4),
      child: WebModelView(
        productId: 'jacket-001',
        colorName: 'Original',
        fallback: Model3DView(
          spec: GarmentSpec(
            kind: GarmentKind.outerwear,
            style: GarmentStyle.bikerJacket,
            chestCm: 98,
            waistCm: 86,
            lengthCm: 66,
            sleeveCm: 63,
            withMannequin: true,
          ),
          fabricColor: Color(0xFFB8410F),
          fillFactor: 0.95,
        ),
      ),
    );
  }
}

class _PageCamera extends StatelessWidget {
  const _PageCamera();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(VSpace.s6),
      child: GlassCard(
        padding: EdgeInsets.zero,
        child: Stack(
          fit: StackFit.expand,
          children: [
            const CustomPaint(painter: BodyGuidePainter(opacity: 0.8)),
            Positioned(
              left: 0,
              right: 0,
              bottom: VSpace.s5,
              child: Center(
                child: Container(
                  width: 64,
                  height: 64,
                  padding: const EdgeInsets.all(5),
                  decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: VColors.accent, width: 3)),
                  child: const DecoratedBox(decoration: BoxDecoration(gradient: VColors.metal, shape: BoxShape.circle)),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _PageMath extends StatelessWidget {
  const _PageMath();

  static const _items = [
    (Icons.monitor_weight_outlined, 'BMI & kalori'),
    (Icons.accessibility_new_rounded, 'Bentuk tubuh'),
    (Icons.swap_horiz_rounded, 'Konversi ukuran'),
    (Icons.receipt_long_outlined, 'Harga & PPN'),
    (Icons.account_balance_wallet_outlined, 'Cicilan'),
    (Icons.shuffle_rounded, 'Kombinasi outfit'),
    (Icons.content_cut_rounded, 'Kebutuhan kain'),
    (Icons.show_chart_rounded, 'Statistik'),
  ];

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(VSpace.s6),
      child: GridView.count(
        crossAxisCount: 2,
        mainAxisSpacing: VSpace.s3,
        crossAxisSpacing: VSpace.s3,
        childAspectRatio: 1.7,
        physics: const NeverScrollableScrollPhysics(),
        children: [
          for (final (icon, label) in _items)
            GlassCard(
              padding: const EdgeInsets.all(VSpace.s4),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Icon(icon, color: VColors.accent, size: 26),
                  Text(label, style: VText.body(14, weight: FontWeight.w600)),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
