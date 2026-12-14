import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/format.dart';
import '../core/theme.dart';
import '../models/order.dart';
import '../state/session_state.dart';
import '../widgets/common.dart';

String formatDate(DateTime d) {
  const m = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  String two(int v) => v.toString().padLeft(2, '0');
  return '${d.day} ${m[d.month - 1]} ${d.year}, ${two(d.hour)}:${two(d.minute)}';
}

/// Riwayat pesanan milik pengguna yang sedang login.
class OrdersScreen extends StatelessWidget {
  const OrdersScreen({super.key, this.justOrdered = false});
  final bool justOrdered;

  @override
  Widget build(BuildContext context) {
    final session = context.watch<SessionState>();
    final orders = session.shop.ordersOf(session.user?.id ?? '');
    return Scaffold(
      appBar: AppBar(
        backgroundColor: VColors.bg,
        title: Text('PESANAN SAYA', style: VText.label(13, color: VColors.textPrimary)),
      ),
      body: orders.isEmpty
          ? const EmptyState(icon: Icons.receipt_long_outlined, title: 'Belum ada pesanan', message: 'Pesanan yang kamu checkout akan muncul di sini.')
          : ListView(
              padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s2, VSpace.s4, VSpace.s8),
              children: [
                if (justOrdered)
                  Container(
                    margin: const EdgeInsets.only(bottom: VSpace.s4),
                    padding: const EdgeInsets.all(VSpace.s4),
                    decoration: BoxDecoration(color: VColors.successSubtle, borderRadius: BorderRadius.circular(VRadius.lg)),
                    child: Row(children: [
                      const Icon(Icons.check_circle_outline, color: VColors.success),
                      const SizedBox(width: VSpace.s3),
                      Expanded(child: Text('Pesanan berhasil dibuat. Terima kasih!', style: VText.body(14, color: VColors.success))),
                    ]),
                  ),
                for (final o in orders) _OrderTile(order: o),
              ],
            ),
    );
  }
}

class _OrderTile extends StatelessWidget {
  const _OrderTile({required this.order});
  final Order order;

  @override
  Widget build(BuildContext context) {
    Widget row(String l, String v) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 2),
          child: Row(children: [
            Expanded(child: Text(l, style: VText.body(12, color: VColors.textSecondary))),
            Text(v, style: VText.body(12, weight: FontWeight.w600)),
          ]),
        );
    return Padding(
      padding: const EdgeInsets.only(bottom: VSpace.s3),
      child: GlassCard(
        padding: EdgeInsets.zero,
        child: Theme(
          data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
          child: ExpansionTile(
            tilePadding: const EdgeInsets.symmetric(horizontal: VSpace.s4),
            childrenPadding: const EdgeInsets.fromLTRB(VSpace.s4, 0, VSpace.s4, VSpace.s4),
            iconColor: VColors.accent,
            collapsedIconColor: VColors.textSecondary,
            title: Text(order.id, style: VText.body(14, weight: FontWeight.w700)),
            subtitle: Text('${formatDate(order.createdAt)} · ${order.itemCount} item',
                style: VText.body(12, color: VColors.textSecondary)),
            trailing: Text(formatPrice(order.total), style: VText.body(14, weight: FontWeight.w700, color: VColors.accent)),
            expandedCrossAxisAlignment: CrossAxisAlignment.start,
            children: [
              for (final l in order.lines)
                Padding(
                  padding: const EdgeInsets.only(bottom: 4),
                  child: Text('${l.qty}× ${l.name} (${l.size}, ${l.colorName})', style: VText.body(13)),
                ),
              const Divider(height: VSpace.s5),
              row('Subtotal', formatPrice(order.gross)),
              row('Diskon item', '− ${formatPrice(order.discount)}'),
              if (order.voucherCode != null) row('Voucher ${order.voucherCode}', '− ${formatPrice(order.voucherDiscount)}'),
              row('PPN 11%', formatPrice(order.tax)),
              row('Ongkir (${order.zone})', order.shipping == 0 ? 'Gratis' : formatPrice(order.shipping)),
            ],
          ),
        ),
      ),
    );
  }
}
