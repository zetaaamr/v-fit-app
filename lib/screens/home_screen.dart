import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/format.dart';
import '../core/theme.dart';
import '../data/products.dart';
import '../models/models.dart';
import '../services/size_recommender.dart';
import '../state/app_state.dart';
import '../state/session_state.dart';
import '../three_d/model_factory.dart';
import '../three_d/model_view.dart';
import '../widgets/web_model_view.dart';
import '../widgets/aurora.dart';
import '../widgets/common.dart';
import '../widgets/product_card.dart';
import '../widgets/size_card.dart';
import 'navigation.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return AuroraBackground(
      intensity: 0.8,
      child: CustomScrollView(
        slivers: [
          const SliverToBoxAdapter(child: _Header()),
          const SliverToBoxAdapter(child: _Hero3D()),
          const SliverToBoxAdapter(child: _QuickActions()),
          const SliverToBoxAdapter(child: _MeasurementPrompt()),
          const SliverToBoxAdapter(child: _SizingPreview()),
          const SliverToBoxAdapter(child: _Featured()),
          const SliverToBoxAdapter(child: SizedBox(height: VSpace.s8)),
        ],
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header();

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final user = context.watch<SessionState>().user;
    final first = state.name.trim().split(' ').first;
    return SafeArea(
      bottom: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(VSpace.s5, VSpace.s3, VSpace.s3, VSpace.s2),
        child: Row(
          children: [
            InitialsAvatar(initials: user?.initials ?? '?', size: 46),
            const SizedBox(width: VSpace.s3),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('HALO,', style: VText.label(10)),
                  Text(first, maxLines: 1, overflow: TextOverflow.ellipsis, style: VText.display(22, weight: FontWeight.w800)),
                ],
              ),
            ),
            GlassIconButton(
              icon: Icons.favorite_border,
              label: 'Buka favorit',
              badge: state.wishlist.length,
              onPressed: () => openWishlist(context),
            ),
            const SizedBox(width: VSpace.s1),
            GlassIconButton(
              icon: Icons.shopping_bag_outlined,
              label: 'Buka keranjang',
              badge: state.cartCount,
              onPressed: () => openCart(context),
            ),
          ],
        ),
      ),
    );
  }
}

/// Kartu hero: model 3D produk unggulan yang berputar, bisa digeser untuk ganti produk.
class _Hero3D extends StatefulWidget {
  const _Hero3D();

  @override
  State<_Hero3D> createState() => _Hero3DState();
}

class _Hero3DState extends State<_Hero3D> {
  static const _ids = ['jacket-001', 'dragon-001', 'dress-001', 'accessory-001'];
  final _controller = PageController();
  int _page = 0;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final list = [for (final id in _ids) getProductById(id)].whereType<Product>().toList();
    final p = list[_page];
    return Padding(
      padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s3, VSpace.s4, 0),
      child: Container(
        height: 430,
        decoration: BoxDecoration(
          gradient: VColors.glassStrong,
          borderRadius: BorderRadius.circular(VRadius.xxl),
          border: Border.all(color: VColors.glassBorder),
        ),
        child: Stack(
          children: [
            Positioned.fill(
              child: PageView.builder(
                controller: _controller,
                itemCount: list.length,
                onPageChanged: (i) => setState(() => _page = i),
                itemBuilder: (_, i) {
                  final item = list[i];
                  final size = item.sizes[item.sizes.length ~/ 2];
                  final isGlasses = item.category == ProductCategory.accessory;
                  return Padding(
                    padding: EdgeInsets.fromLTRB(VSpace.s4, VSpace.s8, VSpace.s4, isGlasses ? 120 : 110),
                    child: WebModelView(
                      productId: item.id,
                      colorName: item.colors.first.name,
                      interactive: false, // swipes go to the PageView
                      fallback: Model3DView(
                        spec: specForProduct(item, size, mannequin: item.category != ProductCategory.bottom),
                        fabricColor: item.colors.first.color,
                        trimColor: trimColorFor(item, item.colors.first),
                        interactive: false,
                        fillFactor: isGlasses ? 1.0 : 1.05,
                      ),
                    ),
                  );
                },
              ),
            ),
            Positioned(
              top: VSpace.s4,
              left: VSpace.s5,
              right: VSpace.s5,
              child: Row(
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: VSpace.s3, vertical: 6),
                    decoration: BoxDecoration(color: VColors.glassHud, borderRadius: BorderRadius.circular(VRadius.full)),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      const Icon(Icons.view_in_ar_rounded, size: 14, color: VColors.accent),
                      const SizedBox(width: 6),
                      Text('MODEL 3D', style: VText.label(10, color: VColors.accent, weight: FontWeight.w700)),
                    ]),
                  ),
                  const Spacer(),
                  for (var i = 0; i < list.length; i++)
                    AnimatedContainer(
                      duration: const Duration(milliseconds: 250),
                      margin: const EdgeInsets.only(left: 5),
                      height: 6,
                      width: i == _page ? 22 : 6,
                      decoration: BoxDecoration(
                        color: i == _page ? VColors.accent : VColors.borderStrong,
                        borderRadius: BorderRadius.circular(VRadius.full),
                      ),
                    ),
                ],
              ),
            ),
            Positioned(
              left: VSpace.s5,
              right: VSpace.s5,
              bottom: VSpace.s5,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(p.category.label.toUpperCase(), style: VText.label(10)),
                  const SizedBox(height: 2),
                  Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: VText.display(22, weight: FontWeight.w800)),
                  const SizedBox(height: 2),
                  Text(formatPrice(context.watch<SessionState>().shop.effectivePrice(p.id, p.price)),
                      style: VText.body(15, color: VColors.accent, weight: FontWeight.w600)),
                  const SizedBox(height: VSpace.s3),
                  Row(
                    children: [
                      Expanded(
                        child: PrimaryButton(
                          label: 'Coba virtual',
                          icon: Icons.auto_awesome,
                          height: 48,
                          onPressed: () => openTryOn(context, p),
                        ),
                      ),
                      const SizedBox(width: VSpace.s3),
                      Expanded(
                        child: GhostButton(label: 'Detail', onPressed: () => openProduct(context, p)),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _QuickActions extends StatelessWidget {
  const _QuickActions();

  @override
  Widget build(BuildContext context) {
    final state = context.read<AppState>();
    final items = <(IconData, String, VoidCallback)>[
      (Icons.checkroom_rounded, 'Try-On', () => state.setTab(2)),
      (Icons.calculate_rounded, 'Lab Hitung', () => state.setTab(3)),
      (Icons.layers_rounded, 'Looks', () => openLooks(context)),
      (Icons.receipt_long_rounded, 'Pesanan', () => openOrders(context)),
    ];
    return Padding(
      padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s5, VSpace.s4, 0),
      child: Row(
        children: [
          for (final (i, it) in items.indexed) ...[
            if (i > 0) const SizedBox(width: VSpace.s3),
            Expanded(
              child: GlassCard(
                padding: const EdgeInsets.symmetric(vertical: VSpace.s4),
                radius: VRadius.lg,
                onTap: it.$3,
                child: Column(
                  children: [
                    Icon(it.$1, color: VColors.accent, size: 26),
                    const SizedBox(height: VSpace.s2),
                    Text(it.$2, style: VText.body(12, weight: FontWeight.w600)),
                  ],
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _MeasurementPrompt extends StatelessWidget {
  const _MeasurementPrompt();

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    if (state.measurementsConfirmed) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s4, VSpace.s4, 0),
      child: GlassCard(
        onTap: () => state.setTab(4),
        child: Row(
          children: [
            const Icon(Icons.straighten, color: VColors.warning),
            const SizedBox(width: VSpace.s3),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Lengkapi ukuran badanmu', style: VText.body(14, weight: FontWeight.w600)),
                  Text('Agar rekomendasi ukuran akurat. Saat ini memakai ukuran contoh.',
                      style: VText.body(12, color: VColors.textSecondary)),
                ],
              ),
            ),
            const Icon(Icons.chevron_right_rounded, color: VColors.textSecondary),
          ],
        ),
      ),
    );
  }
}

/// Pratinjau Smart Sizing — dihitung langsung dari ukuran badan di profil.
class _SizingPreview extends StatelessWidget {
  const _SizingPreview();

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final product = getProductById('jacket-001') ?? products.first;
    final rec = recommendSize(
      measurements: state.measurements,
      preferredFit: state.preferredFit,
      product: product,
    );

    return Padding(
      padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s6, VSpace.s4, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: VSpace.s1),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('SMART SIZING', style: VText.label(11)),
                const SizedBox(height: VSpace.s2),
                Text('UKURAN PAS,\nSEBELUM KAMU PESAN.', style: VText.display(24, weight: FontWeight.w800)),
                const SizedBox(height: VSpace.s3),
                Text('Contoh: ${product.name}', style: VText.body(12, color: VColors.textSecondary)),
                const SizedBox(height: VSpace.s2),
              ],
            ),
          ),
          SizeRecommendationCard(recommendation: rec),
        ],
      ),
    );
  }
}

class _Featured extends StatelessWidget {
  const _Featured();

  @override
  Widget build(BuildContext context) {
    final featured = products.take(4).toList();
    const w = 176.0;
    final h = ProductCard.heightFor(context, w);

    return Padding(
      padding: const EdgeInsets.only(top: VSpace.s8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: VSpace.s5),
            child: SectionHeader(
              eyebrow: 'Pilihan editor',
              title: 'PILIHAN EDITOR.',
              actionLabel: 'Lihat semua',
              onAction: () => context.read<AppState>().setTab(1),
            ),
          ),
          const SizedBox(height: VSpace.s4),
          SizedBox(
            height: h,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: VSpace.s4),
              itemCount: featured.length,
              separatorBuilder: (_, __) => const SizedBox(width: VSpace.s3),
              itemBuilder: (_, i) => SizedBox(
                width: w,
                child: ProductCard(
                  product: featured[i],
                  onTap: () => openProduct(context, featured[i]),
                  onTryOn: () => openTryOn(context, featured[i]),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
