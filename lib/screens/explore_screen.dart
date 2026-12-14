import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/format.dart';
import '../core/theme.dart';
import '../data/products.dart';
import '../models/models.dart';
import '../services/product_query.dart';
import '../state/app_state.dart';
import '../state/session_state.dart';
import '../widgets/common.dart';
import '../widgets/product_card.dart';
import 'navigation.dart';

class ExploreScreen extends StatefulWidget {
  const ExploreScreen({super.key});

  @override
  State<ExploreScreen> createState() => _ExploreScreenState();
}

class _ExploreScreenState extends State<ExploreScreen> {
  final _searchCtrl = TextEditingController();
  String _query = '';
  ProductCategory? _category; // null = semua
  ClothingSize? _size; // null = semua
  bool _wishlistOnly = false;
  String? _color; // null = semua
  RangeValues? _price; // null = semua harga
  ProductSort _sort = ProductSort.relevant;

  static final _colors = catalogColors(products);

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  int get _activeFilters =>
      (_size != null ? 1 : 0) +
      (_wishlistOnly ? 1 : 0) +
      (_color != null ? 1 : 0) +
      (_price != null ? 1 : 0) +
      (_sort != ProductSort.relevant ? 1 : 0);
  bool get _hasAny => _query.trim().isNotEmpty || _category != null || _activeFilters > 0;

  List<Product> _filtered(Set<String> wishlist, int Function(Product) priceOf) => queryProducts(
        products,
        priceOf: priceOf,
        text: _query,
        category: _category,
        size: _size,
        colorName: _color,
        minPrice: _price?.start.round(),
        maxPrice: _price?.end.round(),
        onlyIds: _wishlistOnly ? wishlist : null,
        sort: _sort,
      );

  void _clear() {
    setState(() {
      _searchCtrl.clear();
      _query = '';
      _category = null;
      _size = null;
      _wishlistOnly = false;
      _color = null;
      _price = null;
      _sort = ProductSort.relevant;
    });
  }

  Future<void> _openFilters(int Function(Product) priceOf) async {
    ClothingSize? size = _size;
    bool wishOnly = _wishlistOnly;
    String? color = _color;
    var sort = _sort;
    final prices = products.map(priceOf);
    final bounds = RangeValues(
      prices.reduce((a, b) => a < b ? a : b).toDouble(),
      prices.reduce((a, b) => a > b ? a : b).toDouble(),
    );
    var range = _price ?? bounds;

    final applied = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(VSpace.s5, 0, VSpace.s5, VSpace.s5),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Filter', style: VText.display(22)),
                  const SizedBox(height: VSpace.s5),
                  Text('URUTKAN', style: VText.label(11)),
                  const SizedBox(height: VSpace.s3),
                  Wrap(
                    spacing: VSpace.s2,
                    runSpacing: VSpace.s2,
                    children: [
                      for (final o in ProductSort.values)
                        VChoiceChip(label: o.label, selected: sort == o, onSelected: () => setSheet(() => sort = o)),
                    ],
                  ),
                  const SizedBox(height: VSpace.s5),
                  Row(
                    children: [
                      Text('HARGA', style: VText.label(11)),
                      const Spacer(),
                      Text('${formatPrice(range.start.round())} – ${formatPrice(range.end.round())}',
                          style: VText.body(13, color: VColors.textSecondary)),
                    ],
                  ),
                  RangeSlider(
                    values: range,
                    min: bounds.start,
                    max: bounds.end,
                    divisions: 20,
                    activeColor: VColors.accent,
                    inactiveColor: VColors.border,
                    onChanged: (v) => setSheet(() => range = v),
                  ),
                  const SizedBox(height: VSpace.s3),
                  Text('WARNA', style: VText.label(11)),
                  const SizedBox(height: VSpace.s3),
                  Wrap(
                    spacing: VSpace.s2,
                    runSpacing: VSpace.s2,
                    children: [
                      VChoiceChip(
                          label: 'Semua', selected: color == null, onSelected: () => setSheet(() => color = null)),
                      for (final name in _colors.keys)
                        VChoiceChip(
                            label: name, selected: color == name, onSelected: () => setSheet(() => color = name)),
                    ],
                  ),
                  const SizedBox(height: VSpace.s5),
                  Text('UKURAN', style: VText.label(11)),
                  const SizedBox(height: VSpace.s3),
                  Wrap(
                    spacing: VSpace.s2,
                    runSpacing: VSpace.s2,
                    children: [
                      VChoiceChip(
                        label: 'Semua',
                        selected: size == null,
                        onSelected: () => setSheet(() => size = null),
                      ),
                      for (final s in ClothingSize.values)
                        VChoiceChip(
                          label: s.label,
                          minWidth: 56,
                          selected: size == s,
                          onSelected: () => setSheet(() => size = s),
                        ),
                    ],
                  ),
                  const SizedBox(height: VSpace.s4),
                  SwitchListTile.adaptive(
                    contentPadding: EdgeInsets.zero,
                    title: Text('Hanya favorit', style: VText.body(15, weight: FontWeight.w500)),
                    value: wishOnly,
                    onChanged: (v) => setSheet(() => wishOnly = v),
                  ),
                  const SizedBox(height: VSpace.s4),
                  Row(
                    children: [
                      Expanded(
                        child: GhostButton(
                          label: 'Reset',
                          height: 52,
                          onPressed: () => setSheet(() {
                            size = null;
                            wishOnly = false;
                            color = null;
                            sort = ProductSort.relevant;
                            range = bounds;
                          }),
                        ),
                      ),
                      const SizedBox(width: VSpace.s3),
                      Expanded(
                        flex: 2,
                        child: PrimaryButton(
                          label: 'Terapkan',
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
        ),
      ),
    );

    if (applied == true && mounted) {
      setState(() {
        _size = size;
        _wishlistOnly = wishOnly;
        _color = color;
        _sort = sort;
        _price = range == bounds ? null : range;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final shop = context.watch<SessionState>().shop;
    int priceOf(Product p) => shop.effectivePrice(p.id, p.price);
    final results = _filtered(state.wishlist, priceOf);
    final width = MediaQuery.of(context).size.width;
    const gap = VSpace.s3;
    const pad = VSpace.s4;
    final cardW = (width - pad * 2 - gap) / 2;

    return SafeArea(
      bottom: false,
      child: CustomScrollView(
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        slivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(VSpace.s5, VSpace.s3, VSpace.s3, 0),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('BELANJA KOLEKSI', style: VText.label(10)),
                        const SizedBox(height: VSpace.s1),
                        Text('Koleksi Kami', style: VText.display(28, weight: FontWeight.w800)),
                      ],
                    ),
                  ),
                  GlassIconButton(
                    icon: Icons.favorite_border,
                    label: 'Buka favorit',
                    badge: state.wishlist.length,
                    onPressed: () => openWishlist(context),
                  ),
                ],
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(pad, VSpace.s4, pad, 0),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _searchCtrl,
                      onChanged: (v) => setState(() => _query = v),
                      textInputAction: TextInputAction.search,
                      style: VText.body(15),
                      decoration: InputDecoration(
                        hintText: 'Cari koleksi',
                        prefixIcon: const Icon(Icons.search, color: VColors.textSecondary),
                        suffixIcon: _query.isEmpty
                            ? null
                            : IconButton(
                                tooltip: 'Hapus pencarian',
                                icon: const Icon(Icons.close, size: 20),
                                onPressed: () => setState(() {
                                  _searchCtrl.clear();
                                  _query = '';
                                }),
                              ),
                      ),
                    ),
                  ),
                  const SizedBox(width: VSpace.s2),
                  GlassIconButton(
                    icon: Icons.tune_rounded,
                    label: 'Buka filter',
                    active: _activeFilters > 0,
                    badge: _activeFilters,
                    onPressed: () => _openFilters(priceOf),
                  ),
                ],
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: SizedBox(
              height: 68,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: pad, vertical: VSpace.s3),
                children: [
                  VChoiceChip(
                    label: 'Semua',
                    selected: _category == null,
                    onSelected: () => setState(() => _category = null),
                  ),
                  for (final c in ProductCategory.values) ...[
                    const SizedBox(width: VSpace.s2),
                    VChoiceChip(
                      label: c.label,
                      selected: _category == c,
                      onSelected: () => setState(() => _category = c),
                    ),
                  ],
                ],
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(VSpace.s5, 0, VSpace.s3, VSpace.s2),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      _hasAny ? '${results.length} produk ditemukan' : '${results.length} produk',
                      style: VText.body(13, color: VColors.textSecondary),
                      semanticsLabel: '${results.length} produk',
                    ),
                  ),
                  if (_hasAny)
                    TextButton.icon(
                      onPressed: _clear,
                      icon: const Icon(Icons.restart_alt, size: 16),
                      label: Text('Hapus', style: VText.body(13, weight: FontWeight.w600, color: VColors.accent)),
                      style: TextButton.styleFrom(
                        foregroundColor: VColors.accent,
                        minimumSize: const Size(48, 44),
                      ),
                    ),
                ],
              ),
            ),
          ),
          if (results.isEmpty)
            SliverFillRemaining(
              hasScrollBody: false,
              child: EmptyState(
                icon: Icons.search_off_rounded,
                title: 'Produk tidak ditemukan.',
                message: 'Coba ubah pencarianmu atau hapus salah satu filter untuk melihat lebih banyak pilihan.',
                actionLabel: 'Hapus filter',
                onAction: _clear,
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(pad, VSpace.s1, pad, VSpace.s6),
              sliver: SliverGrid(
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 2,
                  mainAxisSpacing: gap,
                  crossAxisSpacing: gap,
                  mainAxisExtent: ProductCard.heightFor(context, cardW),
                ),
                delegate: SliverChildBuilderDelegate(
                  (_, i) => ProductCard(
                    product: results[i],
                    onTap: () => openProduct(context, results[i]),
                    onTryOn: () => openTryOn(context, results[i]),
                  ),
                  childCount: results.length,
                ),
              ),
            ),
        ],
      ),
    );
  }
}
