import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/theme.dart';
import '../data/products.dart';
import '../models/models.dart';
import '../state/app_state.dart';
import '../widgets/common.dart';
import '../widgets/product_card.dart';
import 'navigation.dart';

/// Tab "Try On": pilih pakaian yang ingin dicoba (pengganti `TryOnHandoff` di web).
class TryOnHubScreen extends StatelessWidget {
  const TryOnHubScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final history = state.tryOnHistory.map(getProductById).whereType<Product>().take(6).toList();

    return SafeArea(
      bottom: false,
      child: CustomScrollView(
        slivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(VSpace.s5, VSpace.s3, VSpace.s5, 0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('VIRTUAL TRY-ON', style: VText.label(10)),
                  const SizedBox(height: VSpace.s1),
                  Text('Pilih yang ingin\nkamu coba.', style: VText.display(28, weight: FontWeight.w800)),
                  const SizedBox(height: VSpace.s3),
                  Text(
                    'Gunakan kamera atau foto dari galeri, lalu geser, cubit, dan putar pakaian agar pas di badanmu.',
                    style: VText.body(14, color: VColors.textSecondary, height: 1.6),
                  ),
                ],
              ),
            ),
          ),
          if (history.isNotEmpty) ...[
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(VSpace.s5, VSpace.s6, VSpace.s5, VSpace.s3),
                child: Text('TERAKHIR DICOBA', style: VText.label(11)),
              ),
            ),
          ],
          if (history.isNotEmpty)
            SliverToBoxAdapter(
              child: SizedBox(
                height: 108,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: VSpace.s4),
                  itemCount: history.length,
                  separatorBuilder: (_, __) => const SizedBox(width: VSpace.s3),
                  itemBuilder: (_, i) => _HistoryChip(product: history[i]),
                ),
              ),
            ),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s6, VSpace.s4, VSpace.s6),
            sliver: SliverList.separated(
              itemCount: products.length,
              separatorBuilder: (_, __) => const SizedBox(height: VSpace.s3),
              itemBuilder: (_, i) => _TryOnTile(product: products[i]),
            ),
          ),
        ],
      ),
    );
  }
}

class _HistoryChip extends StatelessWidget {
  const _HistoryChip({required this.product});

  final Product product;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: 'Coba lagi ${product.name}',
      child: GestureDetector(
        onTap: () => openTryOn(context, product),
        child: Column(
          children: [
            Container(
              width: 76,
              height: 76,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: VColors.borderStrong, width: 1.5),
              ),
              padding: const EdgeInsets.all(3),
              child: ClipOval(child: ProductImage(product: product)),
            ),
            const SizedBox(height: VSpace.s1),
            SizedBox(
              width: 80,
              child: Text(
                product.name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.center,
                style: VText.body(11, color: VColors.textSecondary),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _TryOnTile extends StatelessWidget {
  const _TryOnTile({required this.product});

  final Product product;

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      padding: const EdgeInsets.all(VSpace.s3),
      onTap: () => openTryOn(context, product),
      child: Row(
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(VRadius.md),
            child: SizedBox(width: 78, height: 104, child: ProductImage(product: product)),
          ),
          const SizedBox(width: VSpace.s4),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(product.category.label.toUpperCase(), style: VText.label(10)),
                const SizedBox(height: VSpace.s1),
                Text(product.name, style: VText.display(16, weight: FontWeight.w600, height: 1.25)),
                const SizedBox(height: VSpace.s2),
                Row(
                  children: [
                    for (final c in product.colors)
                      Container(
                        width: 14,
                        height: 14,
                        margin: const EdgeInsets.only(right: 6),
                        decoration: BoxDecoration(
                          color: c.color,
                          shape: BoxShape.circle,
                          border: Border.all(color: VColors.borderStrong),
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
          Container(
            width: 48,
            height: 48,
            decoration: const BoxDecoration(gradient: VColors.metal, shape: BoxShape.circle),
            child: const Icon(Icons.videocam_outlined, color: VColors.bg),
          ),
        ],
      ),
    );
  }
}
