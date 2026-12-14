import 'dart:math' as math;

int roundRp(double v) => v.round();

/// Diskon bertingkat berdasarkan jumlah barang yang sama: 1→0 %, 2→5 %, 3–4→10 %, ≥5→15 %.
double bulkDiscountPercent(int qty) {
  if (qty >= 5) return 15;
  if (qty >= 3) return 10;
  if (qty == 2) return 5;
  return 0;
}

class Voucher {
  const Voucher({
    required this.code,
    required this.description,
    this.percent = 0,
    this.flat = 0,
    this.maxDiscount = 0,
    this.minSpend = 0,
  });
  final String code;
  final String description;
  final double percent;
  final int flat;
  final int maxDiscount;
  final int minSpend;
}

const vouchers = <Voucher>[
  Voucher(code: 'VFIT10', description: 'Diskon 10% (maks Rp 150.000), min. belanja Rp 500.000',
      percent: 10, maxDiscount: 150000, minSpend: 500000),
  Voucher(code: 'HEMAT50', description: 'Potongan Rp 50.000, min. belanja Rp 300.000',
      flat: 50000, minSpend: 300000),
  Voucher(code: 'NEWUSER', description: 'Diskon 15% (maks Rp 200.000) untuk semua pembelian',
      percent: 15, maxDiscount: 200000),
];

Voucher? findVoucher(String code) {
  final c = code.trim().toUpperCase();
  for (final v in vouchers) {
    if (v.code == c) return v;
  }
  return null;
}

enum ShippingZone {
  jawa('Pulau Jawa', 15000, 5000),
  luarJawa('Luar Jawa', 35000, 9000),
  internasional('Internasional', 150000, 45000);

  const ShippingZone(this.label, this.base, this.perExtraKg);
  final String label;
  final int base;
  final int perExtraKg;
}

class LineItem {
  const LineItem({
    required this.name,
    required this.unitPrice,
    required this.qty,
    this.extraDiscountPercent = 0,
    this.weightKg = 0.5,
  });
  final String name;
  final int unitPrice;
  final int qty;
  /// Diskon dari admin (persen).
  final double extraDiscountPercent;
  final double weightKg;
}

class PriceBreakdown {
  const PriceBreakdown({
    required this.gross,
    required this.itemDiscount,
    required this.voucherDiscount,
    required this.taxableBase,
    required this.tax,
    required this.shipping,
    required this.total,
    required this.weightKg,
    required this.freeShipping,
    required this.voucherMessage,
    required this.steps,
  });
  final int gross;
  final int itemDiscount;
  final int voucherDiscount;
  final int taxableBase;
  final int tax;
  final int shipping;
  final int total;
  final double weightKg;
  final bool freeShipping;
  final String? voucherMessage;
  final List<String> steps;
}

const double vatRate = 0.11;
const int freeShippingThreshold = 1500000;

/// Hitung total belanja:
///  harga kotor = Σ harga × qty
///  diskon item = harga kotor × (diskon bertingkat + diskon admin)   [digabung, maks 50 %]
///  voucher     = persen/flat dengan syarat min. belanja & batas maksimum
///  PPN 11 %    = (harga kotor − diskon item − voucher) × 11 %
///  ongkir      = base + ceil(berat − 1 kg) × tarif/kg, gratis jika DPP ≥ Rp 1,5 jt & domestik
PriceBreakdown computePrice({
  required List<LineItem> items,
  Voucher? voucher,
  ShippingZone zone = ShippingZone.jawa,
}) {
  final steps = <String>[];
  var gross = 0;
  var itemDiscount = 0;
  var weight = 0.0;
  for (final it in items) {
    final line = it.unitPrice * it.qty;
    final pct = math.min(50.0, bulkDiscountPercent(it.qty) + it.extraDiscountPercent);
    final disc = roundRp(line * pct / 100);
    gross += line;
    itemDiscount += disc;
    weight += it.weightKg * it.qty;
    steps.add('${it.name}: ${it.unitPrice} × ${it.qty} = $line; diskon ${_fmt(pct)}% = $disc');
  }
  final afterItem = gross - itemDiscount;
  steps.add('Subtotal setelah diskon item = $gross − $itemDiscount = $afterItem');

  var voucherDiscount = 0;
  String? vmsg;
  if (voucher != null) {
    if (afterItem < voucher.minSpend) {
      vmsg = 'Voucher ${voucher.code} butuh belanja minimal ${voucher.minSpend}.';
    } else {
      var d = voucher.percent > 0 ? roundRp(afterItem * voucher.percent / 100) : voucher.flat;
      if (voucher.maxDiscount > 0) d = math.min(d, voucher.maxDiscount);
      voucherDiscount = math.min(d, afterItem);
      vmsg = 'Voucher ${voucher.code} berhasil dipakai.';
      steps.add('Voucher ${voucher.code} = $voucherDiscount');
    }
  }

  final base = afterItem - voucherDiscount;
  final tax = roundRp(base * vatRate);
  steps.add('PPN 11% = $base × 0,11 = $tax');

  var shipping = 0;
  var free = false;
  if (items.isNotEmpty) {
    final extraKg = math.max(0, weight.ceil() - 1);
    shipping = zone.base + extraKg * zone.perExtraKg;
    if (zone != ShippingZone.internasional && base >= freeShippingThreshold) {
      free = true;
      shipping = 0;
    }
    steps.add(free
        ? 'Ongkir gratis (DPP ≥ $freeShippingThreshold)'
        : 'Ongkir ${zone.label}: ${zone.base} + $extraKg × ${zone.perExtraKg} = $shipping');
  }

  final total = base + tax + shipping;
  steps.add('Total = $base + $tax + $shipping = $total');
  return PriceBreakdown(
    gross: gross,
    itemDiscount: itemDiscount,
    voucherDiscount: voucherDiscount,
    taxableBase: base,
    tax: tax,
    shipping: shipping,
    total: total,
    weightKg: weight,
    freeShipping: free,
    voucherMessage: vmsg,
    steps: steps,
  );
}

String _fmt(double v) => v == v.roundToDouble() ? v.round().toString() : v.toStringAsFixed(1);

// ── Cicilan ────────────────────────────────────────────────────────────────

class InstallmentRow {
  const InstallmentRow(this.month, this.payment, this.interest, this.principal, this.balance);
  final int month;
  final double payment;
  final double interest;
  final double principal;
  final double balance;
}

class InstallmentPlan {
  const InstallmentPlan({
    required this.method,
    required this.monthly,
    required this.totalPaid,
    required this.totalInterest,
    required this.rows,
  });
  final String method;
  final double monthly;
  final double totalPaid;
  final double totalInterest;
  final List<InstallmentRow> rows;
}

/// Bunga flat: cicilan = (P + P × r × n/12) / n.
InstallmentPlan flatInstallment({
  required double principal,
  required double annualRatePercent,
  required int months,
}) {
  final interestTotal = principal * (annualRatePercent / 100) * months / 12;
  final monthly = (principal + interestTotal) / months;
  final rows = <InstallmentRow>[];
  var balance = principal;
  final pPer = principal / months;
  final iPer = interestTotal / months;
  for (var m = 1; m <= months; m++) {
    balance = math.max(0.0, balance - pPer);
    rows.add(InstallmentRow(m, monthly, iPer, pPer, balance));
  }
  return InstallmentPlan(
    method: 'Bunga flat',
    monthly: monthly,
    totalPaid: monthly * months,
    totalInterest: interestTotal,
    rows: rows,
  );
}

/// Bunga efektif/anuitas: PMT = P·i / (1 − (1+i)^−n), i = bunga tahunan / 12.
InstallmentPlan annuityInstallment({
  required double principal,
  required double annualRatePercent,
  required int months,
}) {
  final i = annualRatePercent / 100 / 12;
  final pmt = i == 0 ? principal / months : principal * i / (1 - math.pow(1 + i, -months));
  final rows = <InstallmentRow>[];
  var balance = principal;
  for (var m = 1; m <= months; m++) {
    final interest = balance * i;
    final princ = pmt - interest;
    balance = math.max(0.0, balance - princ);
    rows.add(InstallmentRow(m, pmt, interest, princ, balance));
  }
  return InstallmentPlan(
    method: 'Bunga efektif (anuitas)',
    monthly: pmt,
    totalPaid: pmt * months,
    totalInterest: pmt * months - principal,
    rows: rows,
  );
}
