import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../core/format.dart';
import '../core/theme.dart';
import '../data/products.dart';
import '../math/pricing.dart';
import '../models/order.dart';
import '../services/checkout.dart';
import '../state/app_state.dart';
import '../state/session_state.dart';
import '../widgets/common.dart';
import '../widgets/product_card.dart';
import 'orders_screen.dart';

/// Checkout untuk produk yang dipilih di keranjang.
class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({super.key});

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  final _code = TextEditingController();
  int _addressIndex = 0;
  PaymentMethod? _payment;
  Voucher? _voucher;
  String? _voucherMsg;
  String? _error;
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

  Future<void> _editAddress(AppState state, {int? index}) async {
    final saved = await showModalBottomSheet<ShippingAddress>(
      context: context,
      isScrollControlled: true,
      builder: (_) => AddressForm(initial: index == null ? null : state.addresses[index]),
    );
    if (saved == null) return;
    state.saveAddress(saved, index: index);
    setState(() => _addressIndex = index ?? state.addresses.length - 1);
  }

  Future<void> _placeOrder(AppState state, SessionState session, ShippingAddress? address, PriceBreakdown price) async {
    final items = state.selectedCart;
    final err = validateCheckout(items: items, address: address, payment: _payment, shop: session.shop);
    if (err != null) {
      setState(() => _error = err);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final user = session.user!;
    final now = DateTime.now();
    final order = buildOrder(
      id: 'VF-${now.millisecondsSinceEpoch}',
      userId: user.id,
      userName: user.name,
      createdAt: now,
      items: items,
      shop: session.shop,
      price: price,
      voucher: _voucher,
      address: address!,
      payment: _payment!,
    );
    final saveErr = await session.placeOrder(order);
    if (!mounted) return;
    if (saveErr != null) {
      setState(() {
        _busy = false;
        _error = saveErr;
      });
      return;
    }
    state.removeFromCart(items.map((c) => c.key));
    HapticFeedback.heavyImpact();
    Navigator.of(context).pushReplacement(
      MaterialPageRoute<void>(builder: (_) => OrderConfirmationScreen(order: order)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final session = context.watch<SessionState>();
    final items = state.selectedCart;
    final addresses = state.addresses;
    final address = addresses.isEmpty ? null : addresses[_addressIndex.clamp(0, addresses.length - 1)];
    final price = priceCart(items, session.shop, voucher: _voucher, zone: zoneOf(address));

    return Scaffold(
      appBar: AppBar(
        backgroundColor: VColors.bg,
        title: Text('CHECKOUT', style: VText.label(13, color: VColors.textPrimary)),
      ),
      body: items.isEmpty
          ? const EmptyState(
              icon: Icons.shopping_bag_outlined,
              title: 'Belum ada produk dipilih',
              message: 'Kembali ke keranjang dan pilih produk yang ingin dibeli.',
            )
          : ListView(
              padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s2, VSpace.s4, VSpace.s6),
              children: [
                _label('ALAMAT PENGIRIMAN'),
                for (var i = 0; i < addresses.length; i++)
                  Padding(
                    padding: const EdgeInsets.only(bottom: VSpace.s2),
                    child: _AddressTile(
                      address: addresses[i],
                      selected: addresses[i] == address,
                      onTap: () => setState(() => _addressIndex = i),
                      onEdit: () => _editAddress(state, index: i),
                    ),
                  ),
                GhostButton(
                  label: addresses.isEmpty ? 'Tambah alamat' : 'Alamat baru',
                  icon: Icons.add_location_alt_outlined,
                  height: 48,
                  onPressed: () => _editAddress(state),
                ),
                const SizedBox(height: VSpace.s6),
                _label('PRODUK (${items.length})'),
                for (final c in items)
                  if (getProductById(c.productId) case final p?)
                    Padding(
                      padding: const EdgeInsets.only(bottom: VSpace.s3),
                      child: Row(
                        children: [
                          ClipRRect(
                            borderRadius: BorderRadius.circular(VRadius.sm),
                            child: SizedBox(width: 48, height: 60, child: ProductImage(product: p)),
                          ),
                          const SizedBox(width: VSpace.s3),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(p.name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: VText.body(14, weight: FontWeight.w600)),
                                Text('${c.colorName} · ${c.size} · ${c.qty}×',
                                    style: VText.body(12, color: VColors.textSecondary)),
                              ],
                            ),
                          ),
                          Text(formatPrice(p.price * c.qty), style: VText.body(13, weight: FontWeight.w600)),
                        ],
                      ),
                    ),
                const SizedBox(height: VSpace.s4),
                _label('METODE PEMBAYARAN'),
                Wrap(
                  spacing: VSpace.s2,
                  runSpacing: VSpace.s2,
                  children: [
                    for (final m in PaymentMethod.values)
                      VChoiceChip(
                          label: m.label, selected: _payment == m, onSelected: () => setState(() => _payment = m)),
                  ],
                ),
                const SizedBox(height: VSpace.s2),
                Text(
                    'Pembayaran belum terhubung ke payment gateway. Pesanan dibuat dengan status '
                    '"${PaymentStatus.unpaid.label}" dan tidak ada dana yang ditarik.',
                    style: VText.body(12, color: VColors.textSecondary, height: 1.5)),
                const SizedBox(height: VSpace.s6),
                _label('VOUCHER'),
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
                          color:
                              (price.voucherDiscount > 0 && _voucherMsg == null) ? VColors.success : VColors.warning),
                    ),
                  ),
                const SizedBox(height: VSpace.s6),
                GlassCard(
                  padding: const EdgeInsets.all(VSpace.s5),
                  child: Column(
                    children: [
                      _row('Subtotal', formatPrice(price.gross)),
                      if (price.itemDiscount > 0)
                        _row('Diskon item', '− ${formatPrice(price.itemDiscount)}', green: true),
                      if (price.voucherDiscount > 0)
                        _row('Voucher', '− ${formatPrice(price.voucherDiscount)}', green: true),
                      _row('PPN 11%', formatPrice(price.tax)),
                      _row('Ongkir · ${zoneOf(address).label}',
                          price.freeShipping ? 'Gratis' : formatPrice(price.shipping),
                          green: price.freeShipping),
                      const Divider(height: VSpace.s6),
                      Row(
                        children: [
                          Expanded(child: Text('Total', style: VText.display(18, weight: FontWeight.w700))),
                          Text(formatPrice(price.total), style: VText.display(20, weight: FontWeight.w800)),
                        ],
                      ),
                      Theme(
                        data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
                        child: ExpansionTile(
                          tilePadding: EdgeInsets.zero,
                          iconColor: VColors.accent,
                          collapsedIconColor: VColors.textSecondary,
                          title: Text('Lihat langkah perhitungan',
                              style: VText.body(13, color: VColors.accent, weight: FontWeight.w600)),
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
              ],
            ),
      bottomNavigationBar: items.isEmpty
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
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (_error != null)
                        Padding(
                          padding: const EdgeInsets.only(bottom: VSpace.s2),
                          child:
                              Text(_error!, style: VText.body(13, color: VColors.error), textAlign: TextAlign.center),
                        ),
                      PrimaryButton(
                        label: _busy ? 'Memproses…' : 'Buat pesanan · ${formatPrice(price.total)}',
                        onPressed: _busy ? null : () => _placeOrder(state, session, address, price),
                      ),
                    ],
                  ),
                ),
              ),
            ),
    );
  }

  Widget _label(String t) => Padding(
        padding: const EdgeInsets.only(bottom: VSpace.s3),
        child: Text(t, style: VText.label(11)),
      );

  Widget _row(String l, String v, {bool green = false}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          children: [
            Expanded(child: Text(l, style: VText.body(13, color: VColors.textSecondary))),
            Text(v,
                style: VText.body(13, weight: FontWeight.w600, color: green ? VColors.success : VColors.textPrimary)),
          ],
        ),
      );
}

class _AddressTile extends StatelessWidget {
  const _AddressTile({required this.address, required this.selected, required this.onTap, required this.onEdit});
  final ShippingAddress address;
  final bool selected;
  final VoidCallback onTap;
  final VoidCallback onEdit;

  @override
  Widget build(BuildContext context) => Semantics(
        selected: selected,
        button: true,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(VRadius.lg),
          child: Container(
            padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s3, VSpace.s1, VSpace.s3),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(VRadius.lg),
              border: Border.all(color: selected ? VColors.accent : VColors.border),
            ),
            child: Row(
              children: [
                Icon(selected ? Icons.radio_button_checked : Icons.radio_button_off,
                    size: 20, color: selected ? VColors.accent : VColors.textSecondary),
                const SizedBox(width: VSpace.s3),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('${address.recipient} · ${address.phone}', style: VText.body(14, weight: FontWeight.w600)),
                      Text(address.oneLine, style: VText.body(12, color: VColors.textSecondary)),
                    ],
                  ),
                ),
                IconButton(tooltip: 'Ubah alamat', icon: const Icon(Icons.edit_outlined, size: 20), onPressed: onEdit),
              ],
            ),
          ),
        ),
      );
}

/// Form alamat (bottom sheet). Mengembalikan alamat yang valid lewat Navigator.pop.
class AddressForm extends StatefulWidget {
  const AddressForm({super.key, this.initial});
  final ShippingAddress? initial;

  @override
  State<AddressForm> createState() => _AddressFormState();
}

class _AddressFormState extends State<AddressForm> {
  final _form = GlobalKey<FormState>();
  late final _recipient = TextEditingController(text: widget.initial?.recipient);
  late final _phone = TextEditingController(text: widget.initial?.phone);
  late final _street = TextEditingController(text: widget.initial?.street);
  late final _city = TextEditingController(text: widget.initial?.city);
  late final _postal = TextEditingController(text: widget.initial?.postalCode);
  late ShippingZone _zone = zoneOf(widget.initial);

  @override
  void dispose() {
    for (final c in [_recipient, _phone, _street, _city, _postal]) {
      c.dispose();
    }
    super.dispose();
  }

  void _save() {
    if (!_form.currentState!.validate()) return;
    Navigator.of(context).pop(ShippingAddress(
      recipient: _recipient.text.trim(),
      phone: _phone.text.trim(),
      street: _street.text.trim(),
      city: _city.text.trim(),
      postalCode: _postal.text.trim(),
      zone: _zone.name,
    ));
  }

  @override
  Widget build(BuildContext context) {
    Widget field(TextEditingController c, String label, String? Function(String?) v,
            {TextInputType? type, int maxLines = 1}) =>
        Padding(
          padding: const EdgeInsets.only(bottom: VSpace.s3),
          child: TextFormField(
            controller: c,
            keyboardType: type,
            maxLines: maxLines,
            validator: v,
            decoration: InputDecoration(labelText: label),
          ),
        );

    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      child: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(VSpace.s5, 0, VSpace.s5, VSpace.s5),
          child: Form(
            key: _form,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(widget.initial == null ? 'Alamat baru' : 'Ubah alamat', style: VText.display(22)),
                const SizedBox(height: VSpace.s4),
                field(_recipient, 'Nama penerima', (v) => requiredField(v, 'Nama penerima')),
                field(_phone, 'Nomor HP', phoneError, type: TextInputType.phone),
                field(_street, 'Alamat lengkap', (v) => requiredField(v, 'Alamat', min: 8), maxLines: 2),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(flex: 3, child: field(_city, 'Kota', (v) => requiredField(v, 'Kota'))),
                    const SizedBox(width: VSpace.s3),
                    Expanded(flex: 2, child: field(_postal, 'Kode pos', postalCodeError, type: TextInputType.number)),
                  ],
                ),
                Text('WILAYAH', style: VText.label(11)),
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
                PrimaryButton(label: 'Simpan alamat', onPressed: _save),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Konfirmasi setelah pesanan tersimpan. Status pembayaran ditampilkan apa adanya (belum dibayar).
class OrderConfirmationScreen extends StatelessWidget {
  const OrderConfirmationScreen({super.key, required this.order});
  final Order order;

  @override
  Widget build(BuildContext context) {
    final a = order.address;
    return Scaffold(
      appBar: AppBar(backgroundColor: VColors.bg, automaticallyImplyLeading: false),
      body: ListView(
        padding: const EdgeInsets.all(VSpace.s5),
        children: [
          const Icon(Icons.check_circle_outline, size: 56, color: VColors.success),
          const SizedBox(height: VSpace.s4),
          Text('Pesanan dibuat', textAlign: TextAlign.center, style: VText.display(24, weight: FontWeight.w800)),
          const SizedBox(height: VSpace.s1),
          Text(order.id, textAlign: TextAlign.center, style: VText.body(13, color: VColors.textSecondary)),
          const SizedBox(height: VSpace.s6),
          GlassCard(
            padding: const EdgeInsets.all(VSpace.s5),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _kv('Status pembayaran', order.paymentStatus.label, color: VColors.warning),
                if (order.paymentMethod != null) _kv('Metode', order.paymentMethod!.label),
                _kv('Jumlah item', '${order.itemCount}'),
                _kv('Total', formatPrice(order.total)),
                if (a != null) ...[
                  const Divider(height: VSpace.s6),
                  Text('Dikirim ke', style: VText.label(10)),
                  const SizedBox(height: VSpace.s1),
                  Text('${a.recipient} · ${a.phone}', style: VText.body(14, weight: FontWeight.w600)),
                  Text(a.oneLine, style: VText.body(13, color: VColors.textSecondary)),
                ],
              ],
            ),
          ),
          const SizedBox(height: VSpace.s3),
          Text(
              'Simulasi: belum ada integrasi pembayaran, jadi pesanan ini belum dibayar dan tidak ada dana yang ditarik.',
              textAlign: TextAlign.center,
              style: VText.body(12, color: VColors.textSecondary, height: 1.5)),
          const SizedBox(height: VSpace.s6),
          PrimaryButton(
            label: 'Lihat pesanan',
            onPressed: () => Navigator.of(context).pushReplacement(
              MaterialPageRoute<void>(builder: (_) => const OrdersScreen()),
            ),
          ),
          const SizedBox(height: VSpace.s3),
          GhostButton(
            label: 'Lanjut belanja',
            onPressed: () => Navigator.of(context).popUntil((r) => r.isFirst),
          ),
        ],
      ),
    );
  }

  Widget _kv(String k, String v, {Color? color}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          children: [
            Expanded(child: Text(k, style: VText.body(13, color: VColors.textSecondary))),
            Text(v, style: VText.body(13, weight: FontWeight.w600, color: color ?? VColors.textPrimary)),
          ],
        ),
      );
}
