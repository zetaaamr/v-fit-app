import 'dart:io';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/format.dart';
import '../core/theme.dart';
import '../data/looks.dart';
import '../data/products.dart';
import '../models/models.dart';
import '../state/app_state.dart';
import '../widgets/common.dart';
import '../widgets/product_card.dart';
import 'navigation.dart';

class LooksScreen extends StatelessWidget {
  const LooksScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final saved = state.savedTryOns;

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
                  Text('CURATED OUTFITS', style: VText.label(10)),
                  const SizedBox(height: VSpace.s1),
                  Text('Look V-FIT kamu', style: VText.display(28, weight: FontWeight.w800)),
                ],
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: SizedBox(
              height: 104,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: VSpace.s4, vertical: VSpace.s4),
                children: [
                  _Stat(label: 'Look kurasi', value: '${curatedLooks.length}'),
                  _Stat(label: 'Try-on tersimpan', value: '${saved.length}'),
                  _Stat(label: 'Item dipadukan', value: '${products.length}'),
                ],
              ),
            ),
          ),

          // ── Look kurasi ──
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s2, VSpace.s4, 0),
            sliver: SliverList.separated(
              itemCount: curatedLooks.length,
              separatorBuilder: (_, __) => const SizedBox(height: VSpace.s4),
              itemBuilder: (_, i) => _LookCard(look: curatedLooks[i]),
            ),
          ),

          // ── Hasil try-on saya ──
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(VSpace.s5, VSpace.s8, VSpace.s5, VSpace.s4),
              child: const SectionHeader(eyebrow: 'Koleksi pribadi', title: 'Try-on saya'),
            ),
          ),
          if (saved.isEmpty)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: VSpace.s4),
                child: GlassCard(
                  padding: EdgeInsets.zero,
                  child: SizedBox(
                    height: 300,
                    child: EmptyState(
                      icon: Icons.checkroom_outlined,
                      title: 'Belum ada look tersimpan',
                      message: 'Coba pakaian secara virtual lalu simpan hasilnya di sini.',
                      actionLabel: 'Mulai try-on',
                      onAction: () => context.read<AppState>().setTab(2),
                    ),
                  ),
                ),
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.symmetric(horizontal: VSpace.s4),
              sliver: SliverGrid.builder(
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 2,
                  mainAxisSpacing: VSpace.s3,
                  crossAxisSpacing: VSpace.s3,
                  childAspectRatio: 0.72,
                ),
                itemCount: saved.length,
                itemBuilder: (_, i) => _SavedTile(item: saved[i]),
              ),
            ),
          const SliverToBoxAdapter(child: SizedBox(height: VSpace.s8)),
        ],
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(right: VSpace.s3),
      child: SizedBox(
        width: 136,
        child: GlassCard(
          padding: const EdgeInsets.all(VSpace.s4),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text(label, style: VText.body(12, color: VColors.textSecondary)),
              const SizedBox(height: VSpace.s1),
              Text(value, style: VText.display(24, weight: FontWeight.w800)),
            ],
          ),
        ),
      ),
    );
  }
}

class _LookCard extends StatelessWidget {
  const _LookCard({required this.look});

  final Look look;

  @override
  Widget build(BuildContext context) {
    final items = look.productIds.map(getProductById).whereType<Product>().toList();
    if (items.isEmpty) return const SizedBox.shrink();
    final total = items.fold<int>(0, (s, p) => s + p.price);

    return GlassCard(
      padding: EdgeInsets.zero,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            height: 220,
            child: Padding(
              padding: const EdgeInsets.all(VSpace.s2),
              child: Row(
                children: [
                  for (var i = 0; i < items.length; i++) ...[
                    if (i > 0) const SizedBox(width: VSpace.s2),
                    Expanded(
                      child: GestureDetector(
                        onTap: () => openProduct(context, items[i]),
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(VRadius.lg),
                          child: ProductImage(product: items[i]),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s2, VSpace.s4, VSpace.s4),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Icon(Icons.auto_awesome, size: 14, color: VColors.accent),
                    const SizedBox(width: VSpace.s1),
                    Text('${items.length} ITEM', style: VText.label(10, color: VColors.accent)),
                  ],
                ),
                const SizedBox(height: VSpace.s2),
                Text(look.title, style: VText.display(20, weight: FontWeight.w700)),
                const SizedBox(height: VSpace.s1),
                Text(
                  items.map((e) => e.name).join(' · '),
                  style: VText.body(13, color: VColors.textSecondary),
                ),
                const SizedBox(height: VSpace.s4),
                Row(
                  children: [
                    Expanded(
                      child: Text(formatPrice(total), style: VText.body(16, weight: FontWeight.w700)),
                    ),
                    GhostButton(
                      label: 'Lihat item',
                      expanded: false,
                      height: 44,
                      onPressed: () => openProduct(context, items.first),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SavedTile extends StatelessWidget {
  const _SavedTile({required this.item});

  final SavedTryOn item;

  Future<void> _confirmDelete(BuildContext context) async {
    final state = context.read<AppState>();
    final ok = await showModalBottomSheet<bool>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(VSpace.s5, 0, VSpace.s5, VSpace.s5),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Hapus look ini?', style: VText.display(20)),
              const SizedBox(height: VSpace.s2),
              Text('Foto hasil try-on akan dihapus dari perangkat.',
                  textAlign: TextAlign.center,
                  style: VText.body(14, color: VColors.textSecondary)),
              const SizedBox(height: VSpace.s5),
              Row(
                children: [
                  Expanded(
                    child: GhostButton(
                      label: 'Batal',
                      height: 52,
                      onPressed: () => Navigator.of(ctx).pop(false),
                    ),
                  ),
                  const SizedBox(width: VSpace.s3),
                  Expanded(
                    child: PrimaryButton(
                      label: 'Hapus',
                      height: 52,
                      onPressed: () => Navigator.of(ctx).pop(true),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
    if (ok == true) await state.removeSavedTryOn(item.id);
  }

  @override
  Widget build(BuildContext context) {
    final product = getProductById(item.productId);

    return GestureDetector(
      onLongPress: () => _confirmDelete(context),
      child: GlassCard(
        padding: const EdgeInsets.all(VSpace.s2),
        onTap: product == null ? null : () => openProduct(context, product),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: ClipRRect(
                borderRadius: BorderRadius.circular(VRadius.lg),
                child: SizedBox(
                  width: double.infinity,
                  child: Image.file(
                    File(item.imagePath),
                    fit: BoxFit.cover,
                    alignment: Alignment.topCenter,
                    errorBuilder: (_, __, ___) => const ColoredBox(color: VColors.surfaceMuted),
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(VSpace.s1, VSpace.s2, VSpace.s1, VSpace.s1),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      product?.name ?? 'Look',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: VText.body(13, weight: FontWeight.w600),
                    ),
                  ),
                  Text(item.size, style: VText.label(10, color: VColors.accent)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
