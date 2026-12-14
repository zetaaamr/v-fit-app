import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/format.dart';
import '../../core/theme.dart';
import '../../data/products.dart';
import '../../state/session_state.dart';
import '../../widgets/common.dart';
import '../../widgets/product_card.dart';
import '../lab/lab_widgets.dart';

/// Kelola katalog: diskon (%) dan stok per produk. Perubahan langsung berlaku bagi pelanggan.
class AdminCatalog extends StatelessWidget {
  const AdminCatalog({super.key});

  @override
  Widget build(BuildContext context) {
    final s = context.watch<SessionState>();
    return ListView(
      padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s4, VSpace.s4, VSpace.s8),
      children: [
        Text('KATALOG', style: VText.label(10)),
        Text('Diskon & stok', style: VText.display(26, weight: FontWeight.w800)),
        const SizedBox(height: VSpace.s4),
        for (final p in products)
          Padding(
            padding: const EdgeInsets.only(bottom: VSpace.s3),
            child: GlassCard(
              padding: const EdgeInsets.all(VSpace.s4),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(VRadius.md),
                      child: SizedBox(width: 52, height: 64, child: ProductImage(product: p)),
                    ),
                    const SizedBox(width: VSpace.s3),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: VText.body(14, weight: FontWeight.w700)),
                        Text('Harga dasar ${formatPrice(p.price)}', style: VText.body(12, color: VColors.textSecondary)),
                        Text('Harga jual ${formatPrice(s.shop.effectivePrice(p.id, p.price))}',
                            style: VText.body(12, color: VColors.accent, weight: FontWeight.w600)),
                      ]),
                    ),
                  ]),
                  const SizedBox(height: VSpace.s2),
                  LabSlider(
                    label: 'Diskon',
                    value: s.shop.discountPercent(p.id),
                    min: 0,
                    max: 50,
                    unit: '%',
                    onChanged: (v) => s.setDiscount(p.id, v.roundToDouble()),
                  ),
                  IntField(
                    label: 'Stok',
                    value: s.shop.stock(p.id),
                    max: 500,
                    onChanged: (v) => s.setStock(p.id, v),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}
