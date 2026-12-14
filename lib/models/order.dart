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

/// Alamat pengiriman milik pengguna.
class ShippingAddress {
  const ShippingAddress({
    required this.recipient,
    required this.phone,
    required this.street,
    required this.city,
    required this.postalCode,
    required this.zone,
  });
  final String recipient;
  final String phone;
  final String street;
  final String city;
  final String postalCode;
  final String zone; // nama enum ShippingZone

  String get oneLine => '$street, $city $postalCode';

  Map<String, dynamic> toJson() =>
      {'recipient': recipient, 'phone': phone, 'street': street, 'city': city, 'postal': postalCode, 'zone': zone};

  factory ShippingAddress.fromJson(Map<String, dynamic> j) => ShippingAddress(
        recipient: j['recipient'] as String,
        phone: j['phone'] as String,
        street: j['street'] as String,
        city: j['city'] as String,
        postalCode: j['postal'] as String,
        zone: j['zone'] as String,
      );
}

enum PaymentMethod {
  bankTransfer('Transfer bank'),
  eWallet('E-wallet'),
  cod('Bayar di tempat (COD)');

  const PaymentMethod(this.label);
  final String label;

  static PaymentMethod? tryParse(String? v) => PaymentMethod.values.where((m) => m.name == v).firstOrNull;
}

/// Belum ada payment gateway: setiap pesanan baru berstatus `unpaid` sampai backend mengonfirmasi.
enum PaymentStatus {
  unpaid('Belum dibayar'),
  paid('Lunas');

  const PaymentStatus(this.label);
  final String label;

  static PaymentStatus parse(String? v) =>
      PaymentStatus.values.firstWhere((s) => s.name == v, orElse: () => PaymentStatus.unpaid);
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
    this.address,
    this.paymentMethod,
    this.paymentStatus = PaymentStatus.unpaid,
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
  // Null pada pesanan lama / data simulasi admin.
  final ShippingAddress? address;
  final PaymentMethod? paymentMethod;
  final PaymentStatus paymentStatus;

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
        if (address != null) 'address': address!.toJson(),
        if (paymentMethod != null) 'payment': paymentMethod!.name,
        'paymentStatus': paymentStatus.name,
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
        address: j['address'] == null ? null : ShippingAddress.fromJson(j['address'] as Map<String, dynamic>),
        paymentMethod: PaymentMethod.tryParse(j['payment'] as String?),
        paymentStatus: PaymentStatus.parse(j['paymentStatus'] as String?),
      );
}
