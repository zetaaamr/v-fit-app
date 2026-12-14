import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:v_fit_mobile/data/products.dart';
import 'package:v_fit_mobile/models/cart_item.dart';
import 'package:v_fit_mobile/models/models.dart';
import 'package:v_fit_mobile/models/order.dart';
import 'package:v_fit_mobile/screens/cart_screen.dart';
import 'package:v_fit_mobile/screens/checkout_screen.dart';
import 'package:v_fit_mobile/screens/product_detail_screen.dart';
import 'package:v_fit_mobile/services/checkout.dart';
import 'package:v_fit_mobile/services/key_value_store.dart';
import 'package:v_fit_mobile/services/product_query.dart';
import 'package:v_fit_mobile/services/shop_service.dart';
import 'package:v_fit_mobile/state/app_state.dart';
import 'package:v_fit_mobile/state/session_state.dart';
import 'package:v_fit_mobile/widgets/common.dart';

const _addr = ShippingAddress(
  recipient: 'Uji Coba',
  phone: '081234567890',
  street: 'Jl. Merdeka No. 10',
  city: 'Bandung',
  postalCode: '40111',
  zone: 'jawa',
);

Future<ShopService> _shop() async {
  final s = ShopService(MemoryStore());
  await s.init();
  return s;
}

void main() {
  group('Cart (AppState)', () {
    setUp(() => SharedPreferences.setMockInitialValues({}));

    test('varian sama digabung, varian beda jadi baris baru, hapus & persisten', () async {
      final s = await AppState.load(userId: 'u1', name: 'U');
      s.addToCart('dress-001', 'M', 'Onyx');
      s.addToCart('dress-001', 'M', 'Onyx');
      s.addToCart('dress-001', 'M', 'Wine');
      expect(s.cart.length, 2);
      expect(s.cart.first.qty, 2);
      expect(s.cartCount, 3);

      s.addToCart('dress-001', 'M', 'Onyx', qty: 5, maxQty: 4);
      expect(s.cart.first.qty, 4, reason: 'dibatasi stok');

      s.removeFromCart(['dress-001|M|Wine']);
      expect(s.cart.map((c) => c.colorName), ['Onyx']);

      final reloaded = await AppState.load(userId: 'u1', name: 'U');
      expect(reloaded.cart.single.key, 'dress-001|M|Onyx');
      expect(reloaded.cart.single.qty, 4);
    });

    test('pilih produk untuk checkout', () async {
      final s = await AppState.load(userId: 'u2', name: 'U');
      s.addToCart('dress-001', 'S', 'Original');
      s.addToCart('jacket-001', 'L', 'Original');
      expect(s.selectedCart.length, 2, reason: 'item baru otomatis terpilih');
      s.setCartSelected('dress-001|S|Original', false);
      expect(s.selectedCart.single.productId, 'jacket-001');
      s.setAllCartSelected(false);
      expect(s.selectedCart, isEmpty);
    });

    test('setCartQty 0 menghapus, qty dibatasi maxQty', () async {
      final s = await AppState.load(userId: 'u3', name: 'U');
      s.addToCart('jacket-001', 'M', 'Original');
      s.setCartQty('jacket-001|M|Original', 99, maxQty: 3);
      expect(s.cart.single.qty, 3);
      s.setCartQty('jacket-001|M|Original', 0);
      expect(s.cart, isEmpty);
    });
  });

  group('Varian & stok', () {
    test('ukuran / warna yang tidak ada ditolak', () async {
      final shop = await _shop();
      final dress = getProductById('dress-001');
      expect(variantError(dress, 'M', 'Onyx', shop), isNull);
      expect(variantError(dress, 'XL', 'Onyx', shop), contains('Ukuran XL'));
      expect(variantError(dress, 'M', 'Biru', shop), contains('Warna Biru'));
      expect(variantError(null, 'M', 'Onyx', shop), isNotNull);
      await shop.setStock('dress-001', 0);
      expect(variantError(dress, 'M', 'Onyx', shop), contains('habis'));
      expect(maxQtyFor(shop, 'dress-001'), 0);
    });
  });

  group('Perhitungan total', () {
    test('subtotal, diskon bertingkat, PPN, ongkir dari data produk', () async {
      final shop = await _shop();
      const items = [CartItem(productId: 'accessory-001', size: 'M', colorName: 'Gold', qty: 2)];
      final p = priceCart(items, shop);
      expect(p.gross, 598000);
      expect(p.itemDiscount, 29900); // 5 % untuk 2 barang
      const base = 598000 - 29900;
      expect(p.tax, (base * 0.11).round());
      expect(p.shipping, 15000);
      expect(p.total, base + p.tax + 15000);
    });

    test('diskon admin ikut; perubahan qty memperbarui total', () async {
      final shop = await _shop();
      await shop.setDiscount('jacket-001', 10);
      final one = priceCart(const [CartItem(productId: 'jacket-001', size: 'M', colorName: 'Original', qty: 1)], shop);
      final two = priceCart(const [CartItem(productId: 'jacket-001', size: 'M', colorName: 'Original', qty: 2)], shop);
      expect(one.itemDiscount, 249000);
      expect(two.gross, 2 * one.gross);
      expect(two.total, greaterThan(one.total));
    });
  });

  group('Validasi checkout', () {
    const item = CartItem(productId: 'dress-001', size: 'M', colorName: 'Onyx', qty: 1);

    test('urutan pesan error & sukses', () async {
      final shop = await _shop();
      String? v(List<CartItem> i, ShippingAddress? a, PaymentMethod? m) =>
          validateCheckout(items: i, address: a, payment: m, shop: shop);

      expect(v([], _addr, PaymentMethod.cod), contains('Pilih minimal'));
      expect(v([item], null, PaymentMethod.cod), contains('alamat'));
      const badPhone = ShippingAddress(
          recipient: 'Uji', phone: '123', street: 'Jl. Merdeka 10', city: 'Bandung', postalCode: '40111', zone: 'jawa');
      expect(v([item], badPhone, PaymentMethod.cod), contains('belum lengkap'));
      expect(v([item], _addr, null), contains('pembayaran'));
      expect(v([item], _addr, PaymentMethod.bankTransfer), isNull);
    });

    test('stok dijumlah lintas varian produk yang sama', () async {
      final shop = await _shop();
      await shop.setStock('dress-001', 3);
      final items = [item.copyWith(qty: 2), const CartItem(productId: 'dress-001', size: 'S', colorName: 'Wine', qty: 2)];
      expect(validateCheckout(items: items, address: _addr, payment: PaymentMethod.cod, shop: shop), contains('tidak cukup'));
      // ShopService juga menolak (pertahanan kedua).
      final order = buildOrder(
          id: 'x', userId: 'u', userName: 'U', createdAt: DateTime(2026), items: items, shop: shop,
          price: priceCart(items, shop), voucher: null, address: _addr, payment: PaymentMethod.cod);
      expect(await shop.placeOrder(order), contains('tidak cukup'));
      expect(shop.stock('dress-001'), 3);
    });

    test('pesanan baru berstatus belum dibayar & tersimpan lengkap', () async {
      final shop = await _shop();
      final order = buildOrder(
          id: 'VF-1', userId: 'u', userName: 'U', createdAt: DateTime(2026), items: const [item], shop: shop,
          price: priceCart(const [item], shop), voucher: null, address: _addr, payment: PaymentMethod.eWallet);
      expect(order.paymentStatus, PaymentStatus.unpaid);
      final back = Order.fromJson(order.toJson());
      expect(back.address!.city, 'Bandung');
      expect(back.paymentMethod, PaymentMethod.eWallet);
      expect(back.paymentStatus, PaymentStatus.unpaid);
      expect(back.lines.single.colorName, 'Onyx');
    });
  });

  group('Search & filter', () {
    int price(Product p) => p.price;
    List<String> ids(List<Product> l) => l.map((p) => p.id).toList();

    test('nama, kategori, ukuran, warna, harga', () {
      expect(ids(queryProducts(products, priceOf: price, text: 'biker')), ['jacket-001']);
      expect(queryProducts(products, priceOf: price, category: ProductCategory.dress).length, 2);
      expect(ids(queryProducts(products, priceOf: price, size: ClothingSize.xs)), ['dress-001']);
      expect(ids(queryProducts(products, priceOf: price, colorName: 'Gold')), ['dragon-001', 'accessory-001']);
      expect(ids(queryProducts(products, priceOf: price, maxPrice: 1300000)), ['trouser-001', 'accessory-001']);
      expect(queryProducts(products, priceOf: price, text: 'tidak-ada'), isEmpty);
    });

    test('sorting', () {
      final low = queryProducts(products, priceOf: price, sort: ProductSort.priceLow);
      expect(low.first.id, 'accessory-001');
      expect(low.last.id, 'dragon-001');
      expect(queryProducts(products, priceOf: price, sort: ProductSort.priceHigh).first.id, 'dragon-001');
      expect(queryProducts(products, priceOf: price, sort: ProductSort.newest).first.id, products.last.id);
    });
  });

  testWidgets('Product Detail → Cart → Checkout (ukuran & warna terbawa)', (tester) async {
    SharedPreferences.setMockInitialValues({});
    final session = (await tester.runAsync(SessionState.load))!;
    await tester.runAsync(() => session.register('Uji', 'uji@vfit.test', 'Rahasia123!', 'Rahasia123!'));
    final app = (await tester.runAsync(() => AppState.load(userId: session.user!.id, name: 'Uji')))!;

    // Font uji (Ahem) lebih lebar dari font asli → ProductCard "Produk terkait" overflow hanya di test.
    final onError = FlutterError.onError;
    FlutterError.onError = (d) {
      if (!d.exceptionAsString().contains('overflowed')) onError?.call(d);
    };
    await tester.binding.setSurfaceSize(const Size(430, 932));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(MultiProvider(
      providers: [
        ChangeNotifierProvider<SessionState>.value(value: session),
        ChangeNotifierProvider<AppState>.value(value: app),
      ],
      child: MaterialApp(home: ProductDetailScreen(product: getProductById('dress-001')!)),
    ));
    await tester.pump();

    await tester.tap(find.bySemanticsLabel('Warna Wine'));
    final sizeS = find.widgetWithText(VChoiceChip, 'S');
    await tester.ensureVisible(sizeS);
    await tester.pump();
    await tester.tap(sizeS);
    await tester.pump();
    await tester.tap(find.text('KERANJANG'));
    await tester.pump();
    expect(app.cart.single.size, 'S');
    expect(app.cart.single.colorName, 'Wine');

    await tester.pump(const Duration(milliseconds: 500)); // snackbar masuk
    await tester.tap(find.text('Lihat'));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(find.byType(CartScreen), findsOneWidget);

    await tester.tap(find.text('CHECKOUT (1)'));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(find.byType(CheckoutScreen), findsOneWidget);

    await tester.tap(find.textContaining('BUAT PESANAN'));
    await tester.pump();
    expect(find.text('Pilih alamat pengiriman.'), findsOneWidget);
    expect(session.shop.orders, isEmpty);
    FlutterError.onError = onError;
  });
}
