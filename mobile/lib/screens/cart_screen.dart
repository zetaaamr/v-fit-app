import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../core/format.dart';
import '../core/theme.dart';
import '../data/products.dart';
import '../math/pricing.dart';
import '../models/cart_item.dart';
import '../models/models.dart';
import '../models/order.dart';
import '../state/app_state.dart';
import '../state/session_state.dart';
import '../widgets/common.dart';
import '../widgets/product_card.dart';
import 'orders_screen.dart';

double _weightFor(Product p) => switch (p.category) {
      ProductCategory.outerwear => 1.2,
      ProductCategory.dress => 0.9,
      ProductCategory.bottom => 0.6,
      ProductCategory.top => 0.3,
      ProductCategory.accessory => 0.1,
    };

/// Keranjang + ringkasan harga (diskon bertingkat, voucher, PPN 11 %, ongkir).
class CartScreen extends StatefulWidget {
  const CartScreen({super.key});

  @override
  State<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends State<CartScreen> {
  final _code = TextEditingController();
  Voucher? _voucher;
  String? _voucherMsg;
  ShippingZone _zone = ShippingZone.jawa;
  bool _busy = false;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  void _applyVoucher() {
    final v = findVoucher(_code.text);
    setState(() {
      _voucher = v;
      _voucherMsg = v == null ? 'Kode voucher tidak ditemukan.' : null;
    });
    HapticFeedback.selectionClick();
  }

  PriceBreakdown _compute(List<CartItem> cart, SessionState session) {
    final items = <LineItem>[];
    for (final c in cart) {
      final p = getProductById(c.productId);
      if (p == null) continue;
      items.add(LineItem(
        name: '${p.name} (${c.size})',
        unitPrice: p.price,
        qty: c.qty,
        extraDiscountPercent: session.shop.discountPercent(p.id),
        weightKg: _weightFor(p),
      ));
    }
    return computePrice(items: items, voucher: _voucher, zone: _zone);
  }

  Future<void> _checkout(AppState state, SessionState session, PriceBreakdown price) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: VColors.surface,
        title: Text('Konfirmasi pesanan', style: VText.display(18)),
        content: Text('Total ${formatPrice(price.total)} (simulasi pembayaran, tanpa transaksi nyata).',
            style: VText.body(14, color: VColors.textSecondary)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Batal')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Bayar')),
        ],
      ),
    );
    if (ok != true || !mounted) return;

    setState(() => _busy = true);
    final lines = <OrderLine>[];
    for (final c in state.cart) {
      final p = getProductById(c.productId);
      if (p == null) continue;
      lines.add(OrderLine(
        productId: p.id,
        name: p.name,
        size: c.size,
        colorName: c.colorName,
        qty: c.qty,
        unitPrice: p.price,
        adminDiscountPercent: session.shop.discountPercent(p.id),
      ));
    }
    final user = session.user!;
    final order = Order(
      id: 'VF-${DateTime.now().millisecondsSinceEpoch}',
      userId: user.id,
      userName: user.name,
      createdAt: DateTime.now(),
      lines: lines,
      gross: price.gross,
      discount: price.itemDiscount,
      voucherCode: price.voucherDiscount > 0 ? _voucher?.code : null,
      voucherDiscount: price.voucherDiscount,
      tax: price.tax,
      shipping: price.shipping,
      total: price.total,
      zone: _zone.label,
    );
    final err = await session.placeOrder(order);
    if (!mounted) return;
    setState(() => _busy = false);
    if (err != null) {
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(err)));
      return;
    }
    state.clearCart();
    HapticFeedback.heavyImpact();
    Navigator.of(context).pushReplacement(MaterialPageRoute<void>(builder: (_) => const OrdersScreen(justOrdered: true)));
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final session = context.watch<SessionState>();
    final cart = state.cart;
    final price = _compute(cart, session);

    return Scaffold(
      appBar: AppBar(
        backgroundColor: VColors.bg,
        title: Text('KERANJANG', style: VText.label(13, color: VColors.textPrimary)),
        actions: [
          if (cart.isNotEmpty)
            TextButton(onPressed: state.clearCart, child: Text('Kosongkan', style: VText.body(13, color: VColors.error))),
        ],
      ),
      body: cart.isEmpty
          ? const EmptyState(
              icon: Icons.shopping_bag_outlined,
              title: 'Keranjang kosong',
              message: 'Tambahkan produk dari halaman detail untuk melihat perhitungan harga otomatis.',
            )
          : ListView(
              padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s2, VSpace.s4, VSpace.s8),
              children: [
                for (final c in cart) _CartTile(item: c, session: session),
                const SizedBox(height: VSpace.s4),
                Text('VOUCHER', style: VText.label(11)),
                const SizedBox(height: VSpace.s2),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _code,
                        textCapitalization: TextCapitalization.characters,
                        decoration: const InputDecoration(hintText: 'VFIT10 / HEMAT50 / NEWUSER'),
                      ),
                    ),
                    const SizedBox(width: VSpace.s2),
                    SizedBox(width: 110, child: PrimaryButton(label: 'Pakai', height: 50, onPressed: _applyVoucher)),
                  ],
                ),
                if (_voucherMsg != null || price.voucherMessage != null)
                  Padding(
                    padding: const EdgeInsets.only(top: VSpace.s2),
                    child: Text(
                      _voucherMsg ?? price.voucherMessage!,
                      style: VText.body(12,
                          color: (price.voucherDiscount > 0 && _voucherMsg == null) ? VColors.success : VColors.warning),
                    ),
                  ),
                const SizedBox(height: VSpace.s5),
                Text('PENGIRIMAN', style: VText.label(11)),
                const SizedBox(height: VSpace.s2),
                Wrap(
                  spacing: VSpace.s2,
                  runSpacing: VSpace.s2,
                  children: [
                    for (final z in ShippingZone.values)
                      VChoiceChip(label: z.label, selected: _zone == z, onSelected: () => setState(() => _zone = z)),
                  ],
                ),
                const SizedBox(height: VSpace.s5),
                GlassCard(
                  padding: const EdgeInsets.all(VSpace.s5),
                  child: Column(
                    children: [
                      _row('Subtotal', formatPrice(price.gross)),
                      _row('Diskon item (bertingkat + admin)', '− ${formatPrice(price.itemDiscount)}', green: price.itemDiscount > 0),
                      _row('Voucher', '− ${formatPrice(price.voucherDiscount)}', green: price.voucherDiscount > 0),
                      _row('PPN 11%', formatPrice(price.tax)),
                      _row('Ongkir (${price.weightKg.toStringAsFixed(1)} kg)',
                          price.freeShipping ? 'GRATIS' : formatPrice(price.shipping),
                          green: price.freeShipping),
                      const Divider(height: VSpace.s6),
                      Row(
                        children: [
                          Expanded(child: Text('Total', style: VText.display(18, weight: FontWeight.w700))),
                          Text(formatPrice(price.total), style: VText.display(20, weight: FontWeight.w800, color: VColors.accent)),
                        ],
                      ),
                      const SizedBox(height: VSpace.s2),
                      Theme(
                        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
                        child: ExpansionTile(
                          tilePadding: EdgeInsets.zero,
                          iconColor: VColors.accent,
                          collapsedIconColor: VColors.textSecondary,
                          title: Text('Lihat langkah perhitungan', style: VText.body(13, color: VColors.accent, weight: FontWeight.w600)),
                          expandedCrossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            for (final s in price.steps)
                              Padding(
                                padding: const EdgeInsets.only(bottom: 6),
                                child: Text('• $s', style: VText.body(12, color: VColors.textSecondary, height: 1.5)),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: VSpace.s5),
                PrimaryButton(
                  label: _busy ? 'Memproses…' : 'Checkout · ${formatPrice(price.total)}',
                  icon: Icons.lock_outline_rounded,
                  onPressed: _busy ? null : () => _checkout(state, session, price),
                ),
              ],
            ),
    );
  }

  Widget _row(String l, String v, {bool green = false}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          children: [
            Expanded(child: Text(l, style: VText.body(13, color: VColors.textSecondary))),
            Text(v, style: VText.body(13, weight: FontWeight.w600, color: green ? VColors.success : VColors.textPrimary)),
          ],
        ),
      );
}

class _CartTile extends StatelessWidget {
  const _CartTile({required this.item, required this.session});
  final CartItem item;
  final SessionState session;

  @override
  Widget build(BuildContext context) {
    final p = getProductById(item.productId);
    if (p == null) return const SizedBox.shrink();
    final state = context.read<AppState>();
    final disc = session.shop.discountPercent(p.id);
    final bulk = bulkDiscountPercent(item.qty);
    return Padding(
      padding: const EdgeInsets.only(bottom: VSpace.s3),
      child: GlassCard(
        padding: const EdgeInsets.all(VSpace.s3),
        child: Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(VRadius.md),
              child: SizedBox(width: 72, height: 92, child: ProductImage(product: p)),
            ),
            const SizedBox(width: VSpace.s3),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: VText.body(14, weight: FontWeight.w600)),
                  Text('Ukuran ${item.size} · ${item.colorName}', style: VText.body(12, color: VColors.textSecondary)),
                  const SizedBox(height: 2),
                  Text(formatPrice(p.price), style: VText.body(13, color: VColors.accent)),
                  if (bulk > 0 || disc > 0)
                    Text('Diskon ${(bulk + disc).toStringAsFixed(bulk + disc == (bulk + disc).roundToDouble() ? 0 : 1)}%'
                        '${bulk > 0 ? ' (bertingkat $bulk%)' : ''}',
                        style: VText.body(11, color: VColors.success)),
                  const SizedBox(height: VSpace.s2),
                  Row(
                    children: [
                      _QtyButton(icon: Icons.remove, label: 'Kurangi', onTap: () => state.setCartQty(item.key, item.qty - 1)),
                      SizedBox(width: 36, child: Center(child: Text('${item.qty}', style: VText.body(15, weight: FontWeight.w700)))),
                      _QtyButton(icon: Icons.add, label: 'Tambah', onTap: () => state.setCartQty(item.key, item.qty + 1)),
                    ],
                  ),
                ],
              ),
            ),
            IconButton(
              tooltip: 'Hapus',
              icon: const Icon(Icons.delete_outline, color: VColors.textSecondary),
              onPressed: () => state.setCartQty(item.key, 0),
            ),
          ],
        ),
      ),
    );
  }
}

class _QtyButton extends StatelessWidget {
  const _QtyButton({required this.icon, required this.label, required this.onTap});
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: label,
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: () {
            HapticFeedback.selectionClick();
            onTap();
          },
          child: Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: VColors.borderStrong)),
            child: Icon(icon, size: 18),
          ),
        ),
      );
}
