import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../math/pricing.dart';
import '../../widgets/common.dart';
import 'lab_widgets.dart';

// ── 6. Kalkulator harga ─────────────────────────────────────────────────────

class PriceTool extends StatefulWidget {
  const PriceTool({super.key});
  @override
  State<PriceTool> createState() => _PriceToolState();
}

class _PriceToolState extends State<PriceTool> {
  double _price = 1290000;
  int _qty = 1;
  double _adminDisc = 0;
  Voucher? _voucher;
  ShippingZone _zone = ShippingZone.jawa;

  @override
  Widget build(BuildContext context) {
    final r = computePrice(
      items: [LineItem(name: 'Produk', unitPrice: _price.round(), qty: _qty, extraDiscountPercent: _adminDisc)],
      voucher: _voucher,
      zone: _zone,
    );
    return ToolScaffold(
      title: 'Kalkulator Harga',
      concept: 'Total = (harga × qty − diskon − voucher) × 1,11 + ongkir. Diskon bertingkat: 2 pcs 5%, 3–4 pcs 10%, ≥5 pcs 15%. Ongkir gratis bila DPP ≥ Rp 1,5 jt (domestik).',
      children: [
        LabSlider(label: 'Harga satuan', value: _price, min: 100000, max: 3000000, unit: 'Rp', divisions: 58, onChanged: (v) => setState(() => _price = (v / 50000).round() * 50000.0)),
        IntField(label: 'Jumlah barang', value: _qty, min: 1, max: 10, onChanged: (v) => setState(() => _qty = v)),
        LabSlider(label: 'Diskon admin', value: _adminDisc, min: 0, max: 50, unit: '%', onChanged: (v) => setState(() => _adminDisc = v)),
        const LabSection('Voucher'),
        Wrap(spacing: VSpace.s2, runSpacing: VSpace.s2, children: [
          VChoiceChip(label: 'Tanpa', selected: _voucher == null, onSelected: () => setState(() => _voucher = null)),
          for (final v in vouchers) VChoiceChip(label: v.code, selected: _voucher == v, onSelected: () => setState(() => _voucher = v)),
        ]),
        if (_voucher != null)
          Padding(padding: const EdgeInsets.only(top: 6), child: Text(_voucher!.description, style: VText.body(12, color: VColors.textSecondary))),
        const LabSection('Pengiriman'),
        Wrap(spacing: VSpace.s2, runSpacing: VSpace.s2, children: [
          for (final z in ShippingZone.values) VChoiceChip(label: z.label, selected: _zone == z, onSelected: () => setState(() => _zone = z)),
        ]),
        const SizedBox(height: VSpace.s4),
        ResultCard(
          headline: rp(r.total),
          sub: r.voucherMessage,
          steps: [for (final s in r.steps) '• $s'],
        ),
      ],
    );
  }
}

// ── 7. Cicilan ──────────────────────────────────────────────────────────────

class InstallmentTool extends StatefulWidget {
  const InstallmentTool({super.key});
  @override
  State<InstallmentTool> createState() => _InstallmentToolState();
}

class _InstallmentToolState extends State<InstallmentTool> {
  double _principal = 5000000;
  double _rate = 12;
  int _months = 12;

  @override
  Widget build(BuildContext context) {
    final flat = flatInstallment(principal: _principal, annualRatePercent: _rate, months: _months);
    final ann = annuityInstallment(principal: _principal, annualRatePercent: _rate, months: _months);
    final save = flat.totalInterest - ann.totalInterest;
    Widget plan(InstallmentPlan p, bool best) => Expanded(
          child: GlassCard(
            strong: best,
            padding: const EdgeInsets.all(VSpace.s4),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(p.method.toUpperCase(), style: VText.label(9)),
              const SizedBox(height: VSpace.s2),
              Text(rp(p.monthly), style: VText.display(17, weight: FontWeight.w800, color: VColors.accent)),
              Text('/ bulan', style: VText.body(11, color: VColors.textSecondary)),
              const SizedBox(height: VSpace.s2),
              Text('Bunga ${rp(p.totalInterest)}', style: VText.body(12)),
              Text('Total ${rp(p.totalPaid)}', style: VText.body(12, color: VColors.textSecondary)),
              if (best) Text('Lebih hemat', style: VText.body(11, color: VColors.success, weight: FontWeight.w700)),
            ]),
          ),
        );
    return ToolScaffold(
      title: 'Simulasi Cicilan',
      concept: 'Flat: cicilan = (P + P·r·n/12) ÷ n. Efektif/anuitas: PMT = P·i ÷ (1 − (1+i)^−n) dengan i = r/12; bunga dihitung dari sisa pokok.',
      children: [
        LabSlider(label: 'Harga / pokok pinjaman', value: _principal, min: 500000, max: 20000000, unit: 'Rp', divisions: 39, onChanged: (v) => setState(() => _principal = v)),
        LabSlider(label: 'Bunga per tahun', value: _rate, min: 0, max: 36, unit: '%', onChanged: (v) => setState(() => _rate = v)),
        Wrap(spacing: VSpace.s2, children: [
          for (final m in const [3, 6, 12, 24]) VChoiceChip(label: '$m bln', selected: _months == m, onSelected: () => setState(() => _months = m)),
        ]),
        const SizedBox(height: VSpace.s4),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [plan(flat, false), const SizedBox(width: VSpace.s3), plan(ann, true)]),
        const SizedBox(height: VSpace.s4),
        ResultCard(
          headline: 'Hemat ${rp(save)}',
          sub: 'Selisih total bunga flat − efektif pada tenor $_months bulan.',
          steps: [
            'i = ${_rate.round()}% ÷ 12 = ${(_rate / 12).toStringAsFixed(3)}% per bulan',
            'PMT = ${rp(_principal)} × i ÷ (1 − (1+i)^−$_months) = ${rp(ann.monthly)}',
            'Flat: (${rp(_principal)} + ${rp(flat.totalInterest)}) ÷ $_months = ${rp(flat.monthly)}',
          ],
        ),
        const LabSection('Tabel angsuran efektif'),
        GlassCard(
          padding: const EdgeInsets.all(VSpace.s4),
          child: Column(children: [
            Row(children: [
              for (final h in const ['Bln', 'Bunga', 'Pokok', 'Sisa']) Expanded(child: Text(h.toUpperCase(), style: VText.label(9))),
            ]),
            const Divider(),
            for (final row in ann.rows)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 3),
                child: Row(children: [
                  Expanded(child: Text('${row.month}', style: VText.body(12))),
                  Expanded(child: Text(_k(row.interest), style: VText.body(12, color: VColors.warning))),
                  Expanded(child: Text(_k(row.principal), style: VText.body(12, color: VColors.success))),
                  Expanded(child: Text(_k(row.balance), style: VText.body(12, color: VColors.textSecondary))),
                ]),
              ),
          ]),
        ),
      ],
    );
  }

  String _k(double v) => v >= 1000000 ? '${(v / 1000000).toStringAsFixed(2)}jt' : '${(v / 1000).round()}rb';
}
