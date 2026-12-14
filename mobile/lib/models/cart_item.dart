class CartItem {
  const CartItem({required this.productId, required this.size, required this.colorName, required this.qty});
  final String productId;
  final String size;
  final String colorName;
  final int qty;

  String get key => '$productId|$size|$colorName';

  CartItem withQty(int q) => CartItem(productId: productId, size: size, colorName: colorName, qty: q);

  Map<String, dynamic> toJson() => {'p': productId, 's': size, 'c': colorName, 'q': qty};
  factory CartItem.fromJson(Map<String, dynamic> j) =>
      CartItem(productId: j['p'] as String, size: j['s'] as String, colorName: j['c'] as String, qty: j['q'] as int);
}
