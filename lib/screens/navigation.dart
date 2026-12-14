import 'package:flutter/material.dart';

import '../core/theme.dart';
import '../models/models.dart';
import 'cart_screen.dart';
import 'checkout_screen.dart';
import 'looks_screen.dart';
import 'orders_screen.dart';
import 'product_detail_screen.dart';
import 'web_try_on_screen.dart';
import 'wishlist_screen.dart';

void openProduct(BuildContext context, Product product) {
  Navigator.of(context).push(
    MaterialPageRoute<void>(builder: (_) => ProductDetailScreen(product: product)),
  );
}

void openTryOn(
  BuildContext context,
  Product product, {
  ClothingSize? size,
  String? colorName,
}) {
  Navigator.of(context).push(
    MaterialPageRoute<void>(
      fullscreenDialog: true,
      builder: (_) => WebTryOnScreen(product: product, initialSize: size, initialColorName: colorName),
    ),
  );
}

void openWishlist(BuildContext context) {
  Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const WishlistScreen()));
}

void openCart(BuildContext context) {
  Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const CartScreen()));
}

void openCheckout(BuildContext context) {
  Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const CheckoutScreen()));
}

void openOrders(BuildContext context) {
  Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const OrdersScreen()));
}

void openLooks(BuildContext context) {
  Navigator.of(context).push(MaterialPageRoute<void>(
    builder: (_) => Scaffold(
      appBar: AppBar(
        backgroundColor: VColors.bg,
        title: Text('LOOKS', style: VText.label(13, color: VColors.textPrimary)),
      ),
      body: const LooksScreen(),
    ),
  ));
}
