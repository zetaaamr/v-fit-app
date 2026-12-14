import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../core/format.dart';
import '../core/theme.dart';
import '../data/products.dart';
import '../math/pricing.dart';
import '../models/cart_item.dart';
import '../services/checkout.dart';
import '../state/app_state.dart';
import '../state/session_state.dart';
import '../widgets/common.dart';
import '../widgets/product_card.dart';
import 'navigation.dart';

/// Keranjang: pilih produk yang ikut checkout, atur jumlah, hapus.
class CartScreen extends StatelessWidget {
  const CartScreen({super.key});

  Future<void> _confirmClear(BuildContext context, AppState state) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: VColors.surface,
        title: Text('Kosongkan keranjang?', style: VText.display(18)),
        content: Text('Semua produk akan dihapus dari keranjang.', style: VText.body(14, color: VColors.textSecondary)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Batal')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Kosongkan')),
        ],
      ),
    );
    if (ok == true) state.clearCart();
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final shop = context.watch<SessionState>().shop;
    final cart = state.cart;
    final selected = state.selectedCart;
    final price = priceCart(selected, shop);
    final blocked = selected.any((c) => cartLineError(c, shop) != null);
    final allSelected = cart.isNotEmpty && selected.length == cart.length;
    final count = selected.fold<int>(0, (s, c) => s + c.qty);

    return Scaffold(
      appBar: AppBar(
        backgroundColor: VColors.bg,
        title: Text('KERANJANG', style: VText.label(13, color: VColors.textPrimary)),
        actions: [
          if (cart.isNotEmpty)
            TextButton(
              onPressed: () => _confirmClear(context, state),
              child: Text('Kosongkan', style: VText.body(13, color: VColors.error)),
            ),
        ],
      ),
      body: cart.isEmpty
          ? EmptyState(
              icon: Icons.shopping_bag_outlined,
              title: 'Keranjang kosong',
              message: 'Pilih ukuran dan warna di halaman produk, lalu tambahkan ke keranjang.',
              actionLabel: 'Mulai belanja',
              onAction: () {
                Navigator.of(context).popUntil((r) => r.isFirst);
                state.setTab(1);
              },
            )
          : ListView(
              padding: const EdgeInsets.fromLTRB(VSpace.s4, 0, VSpace.s4, VSpace.s6),
              children: [
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  controlAffinity: ListTileControlAffinity.leading,
                  activeColor: VColors.accent,
                  checkColor: VColors.bg,
                  value: allSelected,
                  onChanged: (v) => state.setAllCartSelected(v ?? false),
                  title: Text('Pilih semua (${cart.length})', style: VText.body(14, weight: FontWeight.w500)),
                ),
                for (final c in cart) _CartTile(key: ValueKey(c.key), item: c),
              ],
            ),
      bottomNavigationBar: cart.isEmpty
          ? null
          : Container(
              decoration: const BoxDecoration(
                color: VColors.surface,
                border: Border(top: BorderSide(color: VColors.border)),
              ),
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s3, VSpace.s4, VSpace.s3),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('Subtotal · $count item', style: VText.body(12, color: VColors.textSecondary)),
                            Text(formatPrice(price.gross - price.itemDiscount),
                                style: VText.display(18, weight: FontWeight.w700)),
                            if (price.itemDiscount > 0)
                              Text('Hemat ${formatPrice(price.itemDiscount)}',
                                  style: VText.body(11, color: VColors.success)),
                          ],
                        ),
                      ),
                      SizedBox(
                        width: 168,
                        child: PrimaryButton(
                          label: 'Checkout (${selected.length})',
                          onPressed: selected.isEmpty || blocked ? null : () => openCheckout(context),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
    );
  }
}

class _CartTile extends StatelessWidget {
  const _CartTile({super.key, required this.item});
  final CartItem item;

  @override
  Widget build(BuildContext context) {
    final p = getProductById(item.productId);
    final state = context.read<AppState>();
    final shop = context.watch<SessionState>().shop;
    final error = cartLineError(item, shop);
    final max = maxQtyFor(shop, item.productId);
    final bulk = bulkDiscountPercent(item.qty);
    final disc = p == null ? 0.0 : shop.discountPercent(p.id);

    return Padding(
      padding: const EdgeInsets.only(bottom: VSpace.s3),
      child: GlassCard(
        padding: const EdgeInsets.fromLTRB(0, VSpace.s3, 0, VSpace.s3),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Checkbox(
              value: item.selected,
              activeColor: VColors.accent,
              checkColor: VColors.bg,
              semanticLabel: 'Pilih ${p?.name ?? 'produk'} untuk checkout',
              onChanged: (v) => state.setCartSelected(item.key, v ?? false),
            ),
            ClipRRect(
              borderRadius: BorderRadius.circular(VRadius.md),
              child: SizedBox(
                width: 72,
                height: 92,
                child: p == null ? const ColoredBox(color: VColors.surfaceMuted) : ProductImage(product: p),
              ),
            ),
            const SizedBox(width: VSpace.s3),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(p?.name ?? 'Produk tidak tersedia',
                      maxLines: 1, overflow: TextOverflow.ellipsis, style: VText.body(14, weight: FontWeight.w600)),
                  Text('${item.colorName} · Ukuran ${item.size}', style: VText.body(12, color: VColors.textSecondary)),
                  if (p != null) ...[
                    const SizedBox(height: 2),
                    Text(formatPrice(shop.effectivePrice(p.id, p.price)), style: VText.body(13, color: VColors.accent)),
                  ],
                  if (bulk > 0 || disc > 0)
                    Text('Diskon ${_pct(bulk + disc)}%${bulk > 0 ? ' (bertingkat ${_pct(bulk)}%)' : ''}',
                        style: VText.body(11, color: VColors.success)),
                  if (error != null) Text(error, style: VText.body(11, color: VColors.warning)),
                  const SizedBox(height: VSpace.s2),
                  Row(
                    children: [
                      _QtyButton(
                        icon: Icons.remove,
                        label: 'Kurangi',
                        onTap: item.qty > 1 ? () => state.setCartQty(item.key, item.qty - 1, maxQty: max) : null,
                      ),
                      SizedBox(
                          width: 36,
                          child: Center(child: Text('${item.qty}', style: VText.body(15, weight: FontWeight.w700)))),
                      _QtyButton(
                        icon: Icons.add,
                        label: 'Tambah',
                        onTap: item.qty < max ? () => state.setCartQty(item.key, item.qty + 1, maxQty: max) : null,
                      ),
                    ],
                  ),
                ],
              ),
            ),
            IconButton(
              tooltip: 'Hapus',
              icon: const Icon(Icons.delete_outline, color: VColors.textSecondary),
              onPressed: () => state.removeFromCart([item.key]),
            ),
          ],
        ),
      ),
    );
  }

  static String _pct(double v) => v == v.roundToDouble() ? v.round().toString() : v.toStringAsFixed(1);
}

class _QtyButton extends StatelessWidget {
  const _QtyButton({required this.icon, required this.label, required this.onTap});
  final IconData icon;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        enabled: onTap != null,
        label: label,
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: onTap == null
              ? null
              : () {
                  HapticFeedback.selectionClick();
                  onTap!();
                },
          child: Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: VColors.borderStrong)),
            child: Icon(icon, size: 18, color: onTap == null ? VColors.disabled : null),
          ),
        ),
      );
}
