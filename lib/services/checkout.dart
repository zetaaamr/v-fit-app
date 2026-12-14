import 'dart:math' as math;

import '../data/products.dart';
import '../math/pricing.dart';
import '../models/cart_item.dart';
import '../models/models.dart';
import '../models/order.dart';
import 'shop_service.dart';

/// Logika bisnis keranjang & checkout — satu tempat untuk Product Detail, Cart, Checkout, dan test.

const maxQtyPerItem = 10;

/// Batas jumlah per varian: maks 10 dan tidak melebihi stok.
int maxQtyFor(ShopService shop, String productId) => math.min(maxQtyPerItem, shop.stock(productId));

/// Null bila varian (ukuran + warna) memang ada di data produk dan stoknya ada.
String? variantError(Product? p, String size, String colorName, ShopService shop) {
  if (p == null) return 'Produk tidak lagi tersedia.';
  if (!p.sizes.any((s) => s.label == size)) return 'Ukuran $size tidak tersedia untuk ${p.name}.';
  if (!p.colors.any((c) => c.name == colorName)) return 'Warna $colorName tidak tersedia untuk ${p.name}.';
  if (shop.stock(p.id) <= 0) return 'Stok ${p.name} habis.';
  return null;
}

/// Masalah pada satu baris keranjang (varian hilang / stok kurang), atau null.
String? cartLineError(CartItem c, ShopService shop) {
  final err = variantError(getProductById(c.productId), c.size, c.colorName, shop);
  if (err != null) return err;
  final stock = shop.stock(c.productId);
  return c.qty > stock ? 'Stok tersisa $stock.' : null;
}

double weightKgFor(Product p) => switch (p.category) {
      ProductCategory.outerwear => 1.2,
      ProductCategory.dress => 0.9,
      ProductCategory.bottom => 0.6,
      ProductCategory.top => 0.3,
      ProductCategory.accessory => 0.1,
    };

/// Harga dihitung dari data produk + diskon admin (sama seperti yang tampil di katalog).
PriceBreakdown priceCart(
  List<CartItem> items,
  ShopService shop, {
  Voucher? voucher,
  ShippingZone zone = ShippingZone.jawa,
}) {
  final lines = <LineItem>[];
  for (final c in items) {
    final p = getProductById(c.productId);
    if (p == null) continue;
    lines.add(LineItem(
      name: '${p.name} (${c.size})',
      unitPrice: p.price,
      qty: c.qty,
      extraDiscountPercent: shop.discountPercent(p.id),
      weightKg: weightKgFor(p),
    ));
  }
  return computePrice(items: lines, voucher: voucher, zone: zone);
}

ShippingZone zoneOf(ShippingAddress? a) =>
    ShippingZone.values.firstWhere((z) => z.name == a?.zone, orElse: () => ShippingZone.jawa);

// ── Validasi alamat (dipakai form) ────────────────────────────────────────
String? requiredField(String? v, String label, {int min = 3}) {
  final s = (v ?? '').trim();
  if (s.isEmpty) return '$label wajib diisi';
  if (s.length < min) return '$label minimal $min karakter';
  return null;
}

String? phoneError(String? v) {
  final s = (v ?? '').replaceAll(RegExp(r'[\s-]'), '');
  if (s.isEmpty) return 'Nomor HP wajib diisi';
  if (!RegExp(r'^(\+62|62|0)8\d{7,11}$').hasMatch(s)) return 'Nomor HP tidak valid (contoh 0812xxxxxxx)';
  return null;
}

String? postalCodeError(String? v) {
  final s = (v ?? '').trim();
  if (!RegExp(r'^\d{5}$').hasMatch(s)) return 'Kode pos harus 5 angka';
  return null;
}

/// Null bila pesanan boleh dibuat.
String? validateCheckout({
  required List<CartItem> items,
  required ShippingAddress? address,
  required PaymentMethod? payment,
  required ShopService shop,
}) {
  if (items.isEmpty) return 'Pilih minimal satu produk untuk checkout.';
  for (final c in items) {
    final err = cartLineError(c, shop);
    if (err != null) return err;
  }
  // Stok per produk, jadi beberapa varian dari produk yang sama dijumlahkan.
  final perProduct = <String, int>{};
  for (final c in items) {
    perProduct[c.productId] = (perProduct[c.productId] ?? 0) + c.qty;
  }
  for (final e in perProduct.entries) {
    if (e.value > shop.stock(e.key)) {
      return 'Stok ${getProductById(e.key)!.name} tidak cukup (tersisa ${shop.stock(e.key)}).';
    }
  }
  if (address == null) return 'Pilih alamat pengiriman.';
  if (requiredField(address.recipient, 'Nama penerima') != null ||
      phoneError(address.phone) != null ||
      requiredField(address.street, 'Alamat', min: 8) != null ||
      requiredField(address.city, 'Kota') != null ||
      postalCodeError(address.postalCode) != null) {
    return 'Alamat pengiriman belum lengkap.';
  }
  if (payment == null) return 'Pilih metode pembayaran.';
  return null;
}

/// Pesanan baru selalu `unpaid`: belum ada integrasi pembayaran.
Order buildOrder({
  required String id,
  required String userId,
  required String userName,
  required DateTime createdAt,
  required List<CartItem> items,
  required ShopService shop,
  required PriceBreakdown price,
  required Voucher? voucher,
  required ShippingAddress address,
  required PaymentMethod payment,
}) {
  final lines = <OrderLine>[
    for (final c in items)
      if (getProductById(c.productId) case final p?)
        OrderLine(
          productId: p.id,
          name: p.name,
          size: c.size,
          colorName: c.colorName,
          qty: c.qty,
          unitPrice: p.price,
          adminDiscountPercent: shop.discountPercent(p.id),
        ),
  ];
  return Order(
    id: id,
    userId: userId,
    userName: userName,
    createdAt: createdAt,
    lines: lines,
    gross: price.gross,
    discount: price.itemDiscount,
    voucherCode: price.voucherDiscount > 0 ? voucher?.code : null,
    voucherDiscount: price.voucherDiscount,
    tax: price.tax,
    shipping: price.shipping,
    total: price.total,
    zone: zoneOf(address).label,
    address: address,
    paymentMethod: payment,
  );
}
