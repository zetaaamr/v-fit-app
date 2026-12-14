import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/format.dart';
import '../core/theme.dart';
import '../models/models.dart';
import '../state/app_state.dart';
import '../state/session_state.dart';
import 'common.dart';

/// Foto produk dari aset lokal (fallback placeholder bila gagal dimuat).
class ProductImage extends StatelessWidget {
  const ProductImage({super.key, required this.product, this.fit = BoxFit.cover});

  final Product product;
  final BoxFit fit;

  @override
  Widget build(BuildContext context) {
    return Image.asset(
      product.imageAsset,
      fit: fit,
      alignment: Alignment.topCenter,
      semanticLabel: product.imageAlt,
      errorBuilder: (_, __, ___) => Container(
        color: VColors.surfaceMuted,
        alignment: Alignment.center,
        child: const Icon(Icons.image_not_supported_outlined, color: VColors.textSecondary),
      ),
    );
  }
}

/// Kartu produk — dipakai di grid Explore dan carousel Home.
class ProductCard extends StatefulWidget {
  const ProductCard({
    super.key,
    required this.product,
    required this.onTap,
    required this.onTryOn,
  });

  final Product product;
  final VoidCallback onTap;
  final VoidCallback onTryOn;

  /// Tinggi total kartu untuk lebar tertentu (foto 3:4 + teks + tombol).
  /// Dipakai sebagai `mainAxisExtent` grid / tinggi carousel; teks ikut skala font sistem.
  static double heightFor(BuildContext context, double width) {
    final scale = math.min(1.4, math.max(1.0, MediaQuery.textScalerOf(context).scale(14) / 14));
    final photo = (width - 16) * 4 / 3 + 16;
    return photo + 96 + 79 * scale + 6;
  }

  @override
  State<ProductCard> createState() => _ProductCardState();
}

class _ProductCardState extends State<ProductCard> {
  int _colorIndex = 0;

  @override
  Widget build(BuildContext context) {
    final p = widget.product;
    final state = context.watch<AppState>();
    final wished = state.isWishlisted(p.id);

    return GlassCard(
      padding: EdgeInsets.zero,
      onTap: widget.onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.all(VSpace.s2),
            child: AspectRatio(
              aspectRatio: 3 / 4,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(VRadius.lg),
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    ProductImage(product: p),
                    Positioned(
                      top: 2,
                      right: 2,
                      child: GlassIconButton(
                        icon: wished ? Icons.favorite : Icons.favorite_border,
                        label: wished ? 'Hapus ${p.name} dari favorit' : 'Simpan ${p.name} ke favorit',
                        active: wished,
                        onPressed: () => state.toggleWishlist(p.id),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(VSpace.s3, VSpace.s1, VSpace.s3, 0),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(p.category.label.toUpperCase(), style: VText.label(10)),
                const SizedBox(height: VSpace.s1),
                Text(
                  p.name,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: VText.display(14, weight: FontWeight.w600, height: 1.25),
                ),
                const SizedBox(height: VSpace.s1),
                _CardPrice(product: p),
              ],
            ),
          ),
          const Spacer(),
          if (p.colors.length > 1)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: VSpace.s2),
              child: Row(
                children: [
                  for (var i = 0; i < p.colors.length; i++)
                    ColorDot(
                      color: p.colors[i].color,
                      name: p.colors[i].name,
                      selected: i == _colorIndex,
                      size: 16,
                      onTap: () => setState(() => _colorIndex = i),
                    ),
                ],
              ),
            ),
          Padding(
            padding: const EdgeInsets.fromLTRB(VSpace.s2, 0, VSpace.s2, VSpace.s2),
            child: SizedBox(
              height: 44,
              width: double.infinity,
              child: OutlinedButton.icon(
                onPressed: widget.onTryOn,
                icon: const Icon(Icons.checkroom_rounded, size: 16),
                label: Text('Coba sekarang'.toUpperCase(),
                    style: VText.label(10, color: VColors.textPrimary, weight: FontWeight.w700)),
                style: OutlinedButton.styleFrom(
                  foregroundColor: VColors.textPrimary,
                  side: const BorderSide(color: VColors.borderStrong),
                  shape: const StadiumBorder(),
                  padding: EdgeInsets.zero,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}


/// Harga di kartu: memakai diskon dari admin bila ada.
class _CardPrice extends StatelessWidget {
  const _CardPrice({required this.product});
  final Product product;

  @override
  Widget build(BuildContext context) {
    final shop = context.watch<SessionState>().shop;
    final disc = shop.discountPercent(product.id);
    final eff = shop.effectivePrice(product.id, product.price);
    final style = VText.body(13, color: VColors.textSecondary, weight: FontWeight.w500);
    if (disc <= 0) return Text(formatPrice(eff), style: style);
    return Row(
      children: [
        Flexible(child: Text(formatPrice(eff), style: style.copyWith(color: VColors.accent), maxLines: 1, overflow: TextOverflow.ellipsis)),
        const SizedBox(width: 6),
        Text('-${disc.round()}%', style: VText.label(10, color: VColors.success, weight: FontWeight.w700)),
      ],
    );
  }
}
