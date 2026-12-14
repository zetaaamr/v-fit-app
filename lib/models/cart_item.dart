/// Satu varian produk di keranjang (produk + ukuran + warna).
class CartItem {
  const CartItem({
    required this.productId,
    required this.size,
    required this.colorName,
    required this.qty,
    this.selected = true,
  });
  final String productId;
  final String size;
  final String colorName;
  final int qty;

  /// Ikut checkout atau tidak.
  final bool selected;

  String get key => '$productId|$size|$colorName';

  CartItem copyWith({int? qty, bool? selected}) => CartItem(
      productId: productId, size: size, colorName: colorName, qty: qty ?? this.qty, selected: selected ?? this.selected);

  Map<String, dynamic> toJson() => {'p': productId, 's': size, 'c': colorName, 'q': qty, 'sel': selected};
  factory CartItem.fromJson(Map<String, dynamic> j) => CartItem(
      productId: j['p'] as String,
      size: j['s'] as String,
      colorName: j['c'] as String,
      qty: j['q'] as int,
      selected: j['sel'] as bool? ?? true);
}
