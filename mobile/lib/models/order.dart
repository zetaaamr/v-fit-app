class OrderLine {
  const OrderLine({
    required this.productId,
    required this.name,
    required this.size,
    required this.colorName,
    required this.qty,
    required this.unitPrice,
    this.adminDiscountPercent = 0,
  });
  final String productId;
  final String name;
  final String size;
  final String colorName;
  final int qty;
  final int unitPrice;
  final double adminDiscountPercent;

  Map<String, dynamic> toJson() => {
        'productId': productId,
        'name': name,
        'size': size,
        'color': colorName,
        'qty': qty,
        'unitPrice': unitPrice,
        'disc': adminDiscountPercent,
      };

  factory OrderLine.fromJson(Map<String, dynamic> j) => OrderLine(
        productId: j['productId'] as String,
        name: j['name'] as String,
        size: j['size'] as String,
        colorName: j['color'] as String,
        qty: j['qty'] as int,
        unitPrice: j['unitPrice'] as int,
        adminDiscountPercent: (j['disc'] as num?)?.toDouble() ?? 0,
      );
}

class Order {
  const Order({
    required this.id,
    required this.userId,
    required this.userName,
    required this.createdAt,
    required this.lines,
    required this.gross,
    required this.discount,
    required this.voucherCode,
    required this.voucherDiscount,
    required this.tax,
    required this.shipping,
    required this.total,
    required this.zone,
    this.simulated = false,
  });

  final String id;
  final String userId;
  final String userName;
  final DateTime createdAt;
  final List<OrderLine> lines;
  final int gross;
  final int discount;
  final String? voucherCode;
  final int voucherDiscount;
  final int tax;
  final int shipping;
  final int total;
  final String zone;
  final bool simulated;

  int get itemCount => lines.fold(0, (s, l) => s + l.qty);

  Map<String, dynamic> toJson() => {
        'id': id,
        'userId': userId,
        'userName': userName,
        'createdAt': createdAt.toIso8601String(),
        'lines': lines.map((l) => l.toJson()).toList(),
        'gross': gross,
        'discount': discount,
        'voucher': voucherCode,
        'voucherDiscount': voucherDiscount,
        'tax': tax,
        'shipping': shipping,
        'total': total,
        'zone': zone,
      };

  factory Order.fromJson(Map<String, dynamic> j) => Order(
        id: j['id'] as String,
        userId: j['userId'] as String,
        userName: j['userName'] as String,
        createdAt: DateTime.parse(j['createdAt'] as String),
        lines: (j['lines'] as List).cast<Map<String, dynamic>>().map(OrderLine.fromJson).toList(),
        gross: j['gross'] as int,
        discount: j['discount'] as int,
        voucherCode: j['voucher'] as String?,
        voucherDiscount: j['voucherDiscount'] as int,
        tax: j['tax'] as int,
        shipping: j['shipping'] as int,
        total: j['total'] as int,
        zone: j['zone'] as String,
      );
}
