import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/format.dart';
import '../core/theme.dart';
import '../data/products.dart';
import '../models/models.dart';
import '../state/app_state.dart';
import '../widgets/common.dart';
import '../widgets/product_card.dart';
import 'navigation.dart';

class WishlistScreen extends StatelessWidget {
  const WishlistScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final items = products.where((p) => state.isWishlisted(p.id)).toList();

    return Scaffold(
      appBar: AppBar(
        title: Text('Favorit', style: VText.display(20)),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: VSpace.s5),
            child: Center(
              child: Text('${items.length} item', style: VText.body(13, color: VColors.textSecondary)),
            ),
          ),
        ],
      ),
      body: items.isEmpty
          ? EmptyState(
              icon: Icons.favorite_border,
              title: 'Belum ada yang disimpan',
              message: 'Simpan pakaian yang kamu suka saat menjelajahi koleksi.',
              actionLabel: 'Ke koleksi',
              onAction: () {
                Navigator.of(context).pop();
                state.setTab(1);
              },
            )
          : ListView.separated(
              padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s2, VSpace.s4, VSpace.s8),
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(height: VSpace.s3),
              itemBuilder: (context, i) => _WishlistTile(product: items[i]),
            ),
    );
  }
}

class _WishlistTile extends StatelessWidget {
  const _WishlistTile({required this.product});

  final Product product;

  @override
  Widget build(BuildContext context) {
    final state = context.read<AppState>();
    final messenger = ScaffoldMessenger.of(context);

    // Geser ke kiri untuk menghapus (dengan opsi urungkan).
    return Dismissible(
      key: ValueKey('wish-${product.id}'),
      direction: DismissDirection.endToStart,
      background: Container(
        alignment: Alignment.centerRight,
        padding: const EdgeInsets.only(right: VSpace.s6),
        decoration: BoxDecoration(
          color: VColors.errorBg,
          borderRadius: BorderRadius.circular(VRadius.xl),
        ),
        child: const Icon(Icons.delete_outline, color: VColors.error),
      ),
      onDismissed: (_) {
        state.setWishlisted(product.id, false);
        messenger
          ..hideCurrentSnackBar()
          ..showSnackBar(
            SnackBar(
              content: Text('${product.name} dihapus'),
              action: SnackBarAction(
                label: 'URUNGKAN',
                textColor: VColors.accent,
                onPressed: () => state.setWishlisted(product.id, true),
              ),
            ),
          );
      },
      child: GlassCard(
        padding: const EdgeInsets.all(VSpace.s3),
        onTap: () => openProduct(context, product),
        child: Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(VRadius.md),
              child: SizedBox(width: 84, height: 112, child: ProductImage(product: product)),
            ),
            const SizedBox(width: VSpace.s4),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(product.category.label.toUpperCase(), style: VText.label(10)),
                  const SizedBox(height: VSpace.s1),
                  Text(product.name, style: VText.display(15, weight: FontWeight.w600, height: 1.25)),
                  const SizedBox(height: VSpace.s2),
                  Text(formatPrice(product.price),
                      style: VText.body(14, weight: FontWeight.w600, color: VColors.accent)),
                  const SizedBox(height: VSpace.s2),
                  TextButton.icon(
                    onPressed: () => openTryOn(context, product),
                    icon: const Icon(Icons.checkroom_rounded, size: 16),
                    label: Text('COBA', style: VText.label(11, color: VColors.accent, weight: FontWeight.w700)),
                    style: TextButton.styleFrom(
                      foregroundColor: VColors.accent,
                      padding: EdgeInsets.zero,
                      alignment: Alignment.centerLeft,
                      minimumSize: const Size(64, 44),
                    ),
                  ),
                ],
              ),
            ),
            GlassIconButton(
              icon: Icons.delete_outline,
              label: 'Hapus ${product.name} dari favorit',
              onPressed: () => state.setWishlisted(product.id, false),
            ),
          ],
        ),
      ),
    );
  }
}
