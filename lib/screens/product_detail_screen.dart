import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../core/format.dart';
import '../core/theme.dart';
import '../data/looks.dart';
import '../data/products.dart';
import '../models/models.dart';
import '../services/checkout.dart';
import '../services/size_recommender.dart';
import '../state/app_state.dart';
import '../state/session_state.dart';
import '../three_d/model_factory.dart';
import '../three_d/model_view.dart';
import '../widgets/web_model_view.dart';
import '../widgets/common.dart';
import '../widgets/product_card.dart';
import '../widgets/size_card.dart';
import 'navigation.dart';

class ProductDetailScreen extends StatefulWidget {
  const ProductDetailScreen({super.key, required this.product});

  final Product product;

  @override
  State<ProductDetailScreen> createState() => _ProductDetailScreenState();
}

class _ProductDetailScreenState extends State<ProductDetailScreen> {
  int _colorIndex = 0;
  ClothingSize? _size;
  bool _detailsOpen = true;
  bool _view3d = true;

  Product get p => widget.product;

  void _showSizeGuide() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (_) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(VSpace.s5, 0, VSpace.s5, VSpace.s5),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Panduan ukuran', style: VText.display(22)),
              const SizedBox(height: VSpace.s1),
              Text(p.name, style: VText.body(13, color: VColors.textSecondary)),
              const SizedBox(height: VSpace.s4),
              Table(
                columnWidths: const {0: FlexColumnWidth(1)},
                children: [
                  TableRow(
                    decoration: const BoxDecoration(
                      border: Border(bottom: BorderSide(color: VColors.borderStrong)),
                    ),
                    children: [
                      for (final h in const ['Ukuran', 'Dada', 'Pinggang', 'Panjang'])
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: VSpace.s3),
                          child: Text(h.toUpperCase(), style: VText.label(10)),
                        ),
                    ],
                  ),
                  for (final e in p.sizeChart)
                    TableRow(
                      decoration: const BoxDecoration(
                        border: Border(bottom: BorderSide(color: VColors.border)),
                      ),
                      children: [
                        _cell(e.size.label, bold: true),
                        _cell(e.chest > 0 ? '${e.chest.round()} cm' : '–'),
                        _cell(e.waist > 0 ? '${e.waist.round()} cm' : '–'),
                        _cell(e.length > 0 ? '${e.length.round()} cm' : '–'),
                      ],
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _detail(String k, String v) => Padding(
        padding: const EdgeInsets.only(bottom: VSpace.s2),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(width: 96, child: Text(k, style: VText.body(14, color: VColors.textSecondary))),
            Expanded(child: Text(v, style: VText.body(14))),
          ],
        ),
      );

  void _addToCart(AppState state, ClothingSize size, ColorOption color) {
    final shop = context.read<SessionState>().shop;
    final messenger = ScaffoldMessenger.of(context)..hideCurrentSnackBar();
    final err = variantError(p, size.label, color.name, shop);
    if (err != null) {
      messenger.showSnackBar(SnackBar(content: Text(err)));
      return;
    }
    final max = maxQtyFor(shop, p.id);
    final inCart = state.cart.where((c) => c.key == '${p.id}|${size.label}|${color.name}').firstOrNull?.qty ?? 0;
    if (inCart >= max) {
      messenger.showSnackBar(SnackBar(content: Text('Jumlah di keranjang sudah maksimal ($max).')));
      return;
    }
    state.addToCart(p.id, size.label, color.name, maxQty: max);
    HapticFeedback.mediumImpact();
    messenger.showSnackBar(SnackBar(
      content: Text('Ditambahkan: ${p.name} · ${color.name} · ${size.label}'),
      action: SnackBarAction(label: 'Lihat', onPressed: () => openCart(context)),
    ));
  }

  Widget _cell(String t, {bool bold = false}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: VSpace.s4),
        child: Text(t, style: VText.body(14, weight: bold ? FontWeight.w700 : FontWeight.w400)),
      );

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final rec = recommendSize(
      measurements: state.measurements,
      preferredFit: state.preferredFit,
      product: p,
    );
    final color = p.colors[_colorIndex];
    final wished = state.isWishlisted(p.id);
    final tryOnSize = _size ?? rec.size;
    final screenH = MediaQuery.of(context).size.height;

    return Scaffold(
      body: CustomScrollView(
        slivers: [
          SliverAppBar(
            pinned: true,
            expandedHeight: screenH * 0.56,
            backgroundColor: VColors.bg,
            surfaceTintColor: Colors.transparent,
            automaticallyImplyLeading: false,
            leadingWidth: 64,
            leading: Padding(
              padding: const EdgeInsets.only(left: VSpace.s3),
              child: GlassIconButton(
                icon: Icons.arrow_back_rounded,
                label: 'Kembali',
                onPressed: () => Navigator.of(context).maybePop(),
              ),
            ),
            actions: [
              Padding(
                padding: const EdgeInsets.only(right: VSpace.s3),
                child: GlassIconButton(
                  icon: wished ? Icons.favorite : Icons.favorite_border,
                  label: wished ? 'Hapus dari favorit' : 'Simpan ke favorit',
                  active: wished,
                  onPressed: () => state.toggleWishlist(p.id),
                ),
              ),
            ],
            flexibleSpace: FlexibleSpaceBar(
              collapseMode: CollapseMode.parallax,
              background: Stack(
                fit: StackFit.expand,
                children: [
                  if (_view3d)
                    Padding(
                      padding: const EdgeInsets.fromLTRB(VSpace.s5, 96, VSpace.s5, 64),
                      child: WebModelView(
                        productId: p.id,
                        colorName: color.name,
                        fallback: Model3DView(
                          spec: specForProduct(p, _size ?? rec.size, mannequin: p.category != ProductCategory.bottom),
                          fabricColor: color.color,
                          trimColor: trimColorFor(p, color),
                        ),
                      ),
                    )
                  else
                    ProductImage(product: p),
                  Positioned(
                    left: 0,
                    right: 0,
                    bottom: VSpace.s5,
                    child: Center(
                      child: _MediaToggle(is3d: _view3d, onChanged: (v) => setState(() => _view3d = v)),
                    ),
                  ),
                  if (_view3d)
                    Positioned(
                      left: 0,
                      right: 0,
                      bottom: 68,
                      child: Center(
                        child: Text('Geser ke kiri/kanan untuk memutar',
                            style: VText.body(11, color: VColors.textSecondary)),
                      ),
                    ),
                  const DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [Color(0x66060B1A), Color(0x00060B1A), Color(0x00060B1A), VColors.bg],
                        stops: [0, 0.25, 0.7, 1],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(VSpace.s5, VSpace.s2, VSpace.s5, 0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text(p.category.label.toUpperCase(), style: VText.label(11)),
                      const SizedBox(width: VSpace.s3),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: VSpace.s3, vertical: 5),
                        decoration: BoxDecoration(
                          color: VColors.accentSubtle,
                          borderRadius: BorderRadius.circular(VRadius.full),
                        ),
                        child: Text('VIRTUAL TRY-ON',
                            style: VText.label(9, color: VColors.accent, weight: FontWeight.w700)),
                      ),
                    ],
                  ),
                  const SizedBox(height: VSpace.s3),
                  Text(p.name, style: VText.display(28, weight: FontWeight.w800)),
                  const SizedBox(height: VSpace.s2),
                  _PriceRow(product: p),
                  const SizedBox(height: VSpace.s1),
                  _StockLine(productId: p.id),
                  const SizedBox(height: VSpace.s4),
                  Text(p.description, style: VText.body(15, color: VColors.textSecondary, height: 1.65)),
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: VSpace.s6),
                    child: Divider(height: 1),
                  ),

                  // Warna
                  Row(
                    children: [
                      Text('WARNA', style: VText.label(11)),
                      const SizedBox(width: VSpace.s3),
                      Text(color.name, style: VText.body(14, weight: FontWeight.w500)),
                    ],
                  ),
                  const SizedBox(height: VSpace.s1),
                  Row(
                    children: [
                      for (var i = 0; i < p.colors.length; i++)
                        ColorDot(
                          color: p.colors[i].color,
                          name: p.colors[i].name,
                          selected: i == _colorIndex,
                          size: 32,
                          onTap: () => setState(() => _colorIndex = i),
                        ),
                    ],
                  ),
                  const SizedBox(height: VSpace.s5),

                  // Ukuran
                  Row(
                    children: [
                      Text('UKURAN', style: VText.label(11)),
                      const SizedBox(width: VSpace.s3),
                      if (_size != null) Text(_size!.label, style: VText.body(14, weight: FontWeight.w500)),
                      const Spacer(),
                      if (p.sizeChart.any((e) => e.chest > 0 || e.waist > 0 || e.length > 0))
                        TextButton.icon(
                          onPressed: _showSizeGuide,
                          icon: const Icon(Icons.straighten, size: 16),
                          label: Text('Panduan ukuran',
                              style: VText.body(13, weight: FontWeight.w600, color: VColors.accent)),
                          style: TextButton.styleFrom(
                            foregroundColor: VColors.accent,
                            minimumSize: const Size(48, 44),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: VSpace.s2),
                  Wrap(
                    spacing: VSpace.s2,
                    runSpacing: VSpace.s2,
                    children: [
                      for (final s in p.sizes)
                        VChoiceChip(
                          label: s.label,
                          minWidth: 56,
                          selected: _size == s,
                          onSelected: () => setState(() => _size = s),
                        ),
                    ],
                  ),
                  const SizedBox(height: VSpace.s6),

                  SizeRecommendationCard(
                    recommendation: rec,
                    selected: _size,
                    onUse: (s) {
                      HapticFeedback.lightImpact();
                      setState(() => _size = s);
                    },
                  ),
                  const SizedBox(height: VSpace.s6),

                  // Detail produk (accordion)
                  GlassCard(
                    padding: EdgeInsets.zero,
                    child: Theme(
                      data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
                      child: ExpansionTile(
                        initiallyExpanded: _detailsOpen,
                        onExpansionChanged: (v) => _detailsOpen = v,
                        tilePadding: const EdgeInsets.symmetric(horizontal: VSpace.s5),
                        childrenPadding: const EdgeInsets.fromLTRB(VSpace.s5, 0, VSpace.s5, VSpace.s4),
                        iconColor: VColors.accent,
                        collapsedIconColor: VColors.textSecondary,
                        title: Text('DETAIL PRODUK', style: VText.label(12, color: VColors.textPrimary)),
                        expandedCrossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          _detail('Kategori', p.category.label),
                          _detail('Warna', p.colors.map((c) => c.name).join(', ')),
                          _detail('Ukuran', p.sizes.map((s) => s.label).join(', ')),
                          if (p.material != null) _detail('Material', p.material!),
                          if (p.care != null) _detail('Perawatan', p.care!),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          SliverToBoxAdapter(child: _CompleteTheLook(current: p)),
          SliverToBoxAdapter(child: _Related(current: p)),
          const SliverToBoxAdapter(child: SizedBox(height: VSpace.s8)),
        ],
      ),

      // CTA menempel di bawah (zona jempol).
      bottomNavigationBar: Container(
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
                GlassIconButton(
                  icon: wished ? Icons.favorite : Icons.favorite_border,
                  label: wished ? 'Hapus dari favorit' : 'Simpan ke favorit',
                  active: wished,
                  onPressed: () {
                    state.toggleWishlist(p.id);
                    ScaffoldMessenger.of(context)
                      ..hideCurrentSnackBar()
                      ..showSnackBar(SnackBar(
                        content: Text(wished ? 'Dihapus dari favorit' : 'Disimpan ke favorit'),
                        duration: const Duration(seconds: 2),
                      ));
                  },
                ),
                const SizedBox(width: VSpace.s2),
                Expanded(
                  child: GhostButton(
                    label: 'Keranjang',
                    onPressed: () => _addToCart(state, tryOnSize, color),
                  ),
                ),
                const SizedBox(width: VSpace.s2),
                Expanded(
                  child: PrimaryButton(
                    label: 'Coba · ${tryOnSize.label}',
                    icon: Icons.auto_awesome,
                    onPressed: () => openTryOn(
                      context,
                      p,
                      size: tryOnSize,
                      colorName: color.name,
                    ),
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

class _CompleteTheLook extends StatelessWidget {
  const _CompleteTheLook({required this.current});

  final Product current;

  @override
  Widget build(BuildContext context) {
    final look = curatedLooks.where((l) => l.productIds.contains(current.id)).firstOrNull;
    if (look == null) return const SizedBox.shrink();

    final paired = look.productIds.where((id) => id != current.id).map(getProductById).whereType<Product>().toList();
    if (paired.isEmpty) return const SizedBox.shrink();

    final total = [current, ...paired].fold<int>(0, (sum, p) => sum + p.price);

    return Padding(
      padding: const EdgeInsets.fromLTRB(VSpace.s5, VSpace.s8, VSpace.s5, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SectionHeader(eyebrow: 'Styling', title: 'Lengkapi look-nya.'),
          const SizedBox(height: VSpace.s2),
          Text('Padukan dengan item lain dari look kurasi.', style: VText.body(14, color: VColors.textSecondary)),
          const SizedBox(height: VSpace.s4),
          for (final item in paired) ...[
            GlassCard(
              padding: const EdgeInsets.all(VSpace.s3),
              onTap: () => openProduct(context, item),
              child: Row(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(VRadius.md),
                    child: SizedBox(width: 72, height: 96, child: ProductImage(product: item)),
                  ),
                  const SizedBox(width: VSpace.s4),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(item.category.label.toUpperCase(), style: VText.label(10)),
                        const SizedBox(height: VSpace.s1),
                        Text(item.name, style: VText.display(15, weight: FontWeight.w600)),
                        const SizedBox(height: VSpace.s1),
                        Text(formatPrice(item.price), style: VText.body(13, color: VColors.textSecondary)),
                      ],
                    ),
                  ),
                  const Icon(Icons.arrow_outward_rounded, color: VColors.textSecondary, size: 20),
                ],
              ),
            ),
            const SizedBox(height: VSpace.s3),
          ],
          Row(
            children: [
              Text('Total look', style: VText.body(13, color: VColors.textSecondary)),
              const Spacer(),
              Text(formatPrice(total), style: VText.body(16, weight: FontWeight.w700)),
            ],
          ),
        ],
      ),
    );
  }
}

class _Related extends StatelessWidget {
  const _Related({required this.current});

  final Product current;

  @override
  Widget build(BuildContext context) {
    final related = products.where((p) => p.id != current.id).take(4).toList();
    if (related.isEmpty) return const SizedBox.shrink();
    const w = 168.0;

    return Padding(
      padding: const EdgeInsets.only(top: VSpace.s8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Padding(
            padding: EdgeInsets.symmetric(horizontal: VSpace.s5),
            child: SectionHeader(eyebrow: 'Mungkin kamu suka', title: 'Produk terkait.'),
          ),
          const SizedBox(height: VSpace.s4),
          SizedBox(
            height: ProductCard.heightFor(context, w),
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: VSpace.s4),
              itemCount: related.length,
              separatorBuilder: (_, __) => const SizedBox(width: VSpace.s3),
              itemBuilder: (_, i) => SizedBox(
                width: w,
                child: ProductCard(
                  product: related[i],
                  onTap: () => openProduct(context, related[i]),
                  onTryOn: () => openTryOn(context, related[i]),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MediaToggle extends StatelessWidget {
  const _MediaToggle({required this.is3d, required this.onChanged});
  final bool is3d;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    Widget tab(String label, IconData icon, bool value) {
      final sel = is3d == value;
      return GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => onChanged(value),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 200),
          height: 40,
          padding: const EdgeInsets.symmetric(horizontal: VSpace.s4),
          decoration: BoxDecoration(
            gradient: sel ? VColors.metal : null,
            borderRadius: BorderRadius.circular(VRadius.full),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 16, color: sel ? VColors.bg : VColors.textSecondary),
              const SizedBox(width: 6),
              Text(label,
                  style: VText.body(13, weight: FontWeight.w600, color: sel ? VColors.bg : VColors.textSecondary)),
            ],
          ),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: VColors.glassHud,
        borderRadius: BorderRadius.circular(VRadius.full),
        border: Border.all(color: VColors.glassBorder),
      ),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        tab('3D', Icons.view_in_ar_rounded, true),
        tab('Foto', Icons.image_outlined, false),
      ]),
    );
  }
}

/// Harga dengan diskon admin (harga coret + lencana %).
class _PriceRow extends StatelessWidget {
  const _PriceRow({required this.product});
  final Product product;

  @override
  Widget build(BuildContext context) {
    final shop = context.watch<SessionState>().shop;
    final disc = shop.discountPercent(product.id);
    final eff = shop.effectivePrice(product.id, product.price);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Text(formatPrice(eff), style: VText.body(20, weight: FontWeight.w600, color: VColors.accent)),
        if (disc > 0) ...[
          const SizedBox(width: VSpace.s3),
          Text(formatPrice(product.price),
              style: VText.body(14, color: VColors.textSecondary).copyWith(decoration: TextDecoration.lineThrough)),
          const SizedBox(width: VSpace.s2),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
            decoration: BoxDecoration(color: VColors.successSubtle, borderRadius: BorderRadius.circular(VRadius.full)),
            child: Text('-${disc.round()}%', style: VText.label(10, color: VColors.success, weight: FontWeight.w700)),
          ),
        ],
      ],
    );
  }
}

class _StockLine extends StatelessWidget {
  const _StockLine({required this.productId});
  final String productId;

  @override
  Widget build(BuildContext context) {
    final stock = context.watch<SessionState>().shop.stock(productId);
    final low = stock <= 5;
    return Text(
      stock <= 0 ? 'Stok habis' : (low ? 'Stok tinggal $stock' : 'Stok tersedia ($stock)'),
      style: VText.body(12, color: stock <= 0 ? VColors.error : (low ? VColors.warning : VColors.textSecondary)),
    );
  }
}
