import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/theme.dart';
import '../data/products.dart';
import '../models/models.dart';
import '../state/app_state.dart';
import '../widgets/account_tiles.dart';
import '../widgets/common.dart';
import '../widgets/product_card.dart';
import 'navigation.dart';

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final m = state.measurements;
    final history = state.tryOnHistory.map(getProductById).whereType<Product>().take(5).toList();

    return SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s3, VSpace.s4, VSpace.s8),
        children: [
          const AccountHeader(),
          const SizedBox(height: VSpace.s5),
          PrimaryButton(
            label: 'Mulai try-on',
            icon: Icons.videocam_outlined,
            onPressed: () => state.setTab(2),
          ),
          const SizedBox(height: VSpace.s5),

          // Ringkasan
          Row(
            children: [
              Expanded(child: _Stat(icon: Icons.height_rounded, label: 'Tinggi', value: '${m.height.round()} cm')),
              const SizedBox(width: VSpace.s3),
              Expanded(child: _Stat(icon: Icons.accessibility_new_rounded, label: 'Fit', value: state.preferredFit.label.split(' ').first)),
              const SizedBox(width: VSpace.s3),
              Expanded(child: _Stat(icon: Icons.favorite_border, label: 'Favorit', value: '${state.wishlist.length}')),
            ],
          ),
          const SizedBox(height: VSpace.s5),

          // Ukuran badan
          GlassCard(
            padding: const EdgeInsets.all(VSpace.s5),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(child: Text('Ukuran badan', style: VText.display(18, weight: FontWeight.w600))),
                    TextButton.icon(
                      onPressed: () => _editMeasurements(context),
                      icon: const Icon(Icons.edit_outlined, size: 16),
                      label: Text('Ubah', style: VText.body(14, weight: FontWeight.w600, color: VColors.accent)),
                      style: TextButton.styleFrom(
                        foregroundColor: VColors.accent,
                        minimumSize: const Size(64, 44),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: VSpace.s3),
                Row(
                  children: [
                    Expanded(child: _Measure(label: 'Dada', value: '${m.chest.round()} cm')),
                    Expanded(child: _Measure(label: 'Pinggang', value: '${m.waist.round()} cm')),
                    Expanded(child: _Measure(label: 'Berat', value: '${m.weight.round()} kg')),
                  ],
                ),
                const SizedBox(height: VSpace.s3),
                Text(
                  'Dipakai untuk rekomendasi ukuran di setiap produk.',
                  style: VText.body(12, color: VColors.textSecondary),
                ),
              ],
            ),
          ),
          const SizedBox(height: VSpace.s5),

          MenuRow(icon: Icons.shopping_bag_outlined, label: 'Keranjang', trailing: '${state.cartCount}', onTap: () => openCart(context)),
          MenuRow(icon: Icons.receipt_long_outlined, label: 'Pesanan saya', onTap: () => openOrders(context)),
          MenuRow(icon: Icons.layers_outlined, label: 'Looks tersimpan', trailing: '${state.savedTryOns.length}', onTap: () => openLooks(context)),

          // Favorit
          GlassCard(
            padding: const EdgeInsets.symmetric(horizontal: VSpace.s5, vertical: VSpace.s2),
            onTap: () => openWishlist(context),
            child: SizedBox(
              height: 56,
              child: Row(
                children: [
                  const Icon(Icons.favorite_border, color: VColors.accent),
                  const SizedBox(width: VSpace.s4),
                  Expanded(child: Text('Favorit saya', style: VText.body(15, weight: FontWeight.w600))),
                  Text('${state.wishlist.length}', style: VText.body(14, color: VColors.textSecondary)),
                  const SizedBox(width: VSpace.s2),
                  const Icon(Icons.chevron_right_rounded, color: VColors.textSecondary),
                ],
              ),
            ),
          ),
          const SizedBox(height: VSpace.s6),

          // Riwayat
          Text('RIWAYAT TRY-ON', style: VText.label(11)),
          const SizedBox(height: VSpace.s3),
          if (history.isEmpty)
            Text('Belum ada riwayat.', style: VText.body(14, color: VColors.textSecondary))
          else
            for (final p in history) ...[
              GlassCard(
                padding: const EdgeInsets.all(VSpace.s3),
                onTap: () => openProduct(context, p),
                child: Row(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(VRadius.md),
                      child: SizedBox(width: 56, height: 72, child: ProductImage(product: p)),
                    ),
                    const SizedBox(width: VSpace.s4),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(p.name, style: VText.body(14, weight: FontWeight.w600)),
                          const SizedBox(height: 2),
                          Text('${p.category.label} · ${p.colors.first.name}',
                              style: VText.body(12, color: VColors.textSecondary)),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: 'Coba lagi ${p.name}',
                      onPressed: () => openTryOn(context, p),
                      icon: const Icon(Icons.refresh_rounded, color: VColors.accent),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: VSpace.s2),
            ],
          const SizedBox(height: VSpace.s6),
          const LogoutButton(),
        ],
      ),
    );
  }

  Future<void> _editMeasurements(BuildContext context) async {
    final state = context.read<AppState>();
    var m = state.measurements;
    var fit = state.preferredFit;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) {
          Widget slider(String label, double value, double min, double max, String unit,
              ValueChanged<double> onChanged) {
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Text(label.toUpperCase(), style: VText.label(11)),
                    const Spacer(),
                    Text('${value.round()} $unit', style: VText.body(15, weight: FontWeight.w600)),
                  ],
                ),
                Slider(
                  value: value.clamp(min, max).toDouble(),
                  min: min,
                  max: max,
                  divisions: (max - min).round(),
                  label: '${value.round()} $unit',
                  onChanged: (v) => setSheet(() => onChanged(v)),
                ),
              ],
            );
          }

          return SafeArea(
            child: SingleChildScrollView(
              padding: EdgeInsets.fromLTRB(
                VSpace.s5,
                0,
                VSpace.s5,
                VSpace.s5 + MediaQuery.of(ctx).viewInsets.bottom,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Ukuran badan', style: VText.display(22)),
                  const SizedBox(height: VSpace.s4),
                  slider('Tinggi', m.height, 140, 200, 'cm', (v) => m = m.copyWith(height: v)),
                  slider('Berat', m.weight, 35, 130, 'kg', (v) => m = m.copyWith(weight: v)),
                  slider('Lingkar dada', m.chest, 70, 130, 'cm', (v) => m = m.copyWith(chest: v)),
                  slider('Lingkar pinggang', m.waist, 55, 120, 'cm', (v) => m = m.copyWith(waist: v)),
                  const SizedBox(height: VSpace.s2),
                  Text('PREFERENSI FIT', style: VText.label(11)),
                  const SizedBox(height: VSpace.s3),
                  Wrap(
                    spacing: VSpace.s2,
                    runSpacing: VSpace.s2,
                    children: [
                      for (final f in PreferredFit.values)
                        VChoiceChip(
                          label: f.label,
                          selected: fit == f,
                          onSelected: () => setSheet(() => fit = f),
                        ),
                    ],
                  ),
                  const SizedBox(height: VSpace.s6),
                  PrimaryButton(
                    label: 'Simpan',
                    onPressed: () {
                      state.updateProfile(measurements: m, preferredFit: fit);
                      Navigator.of(ctx).pop();
                    },
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.icon, required this.label, required this.value});

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      padding: const EdgeInsets.all(VSpace.s4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 20, color: VColors.accent),
          const SizedBox(height: VSpace.s3),
          Text(label, style: VText.body(11, color: VColors.textSecondary)),
          const SizedBox(height: 2),
          Text(value,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: VText.body(15, weight: FontWeight.w700)),
        ],
      ),
    );
  }
}

class _Measure extends StatelessWidget {
  const _Measure({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: VText.body(12, color: VColors.textSecondary)),
        const SizedBox(height: 2),
        Text(value, style: VText.display(18, weight: FontWeight.w700)),
      ],
    );
  }
}
