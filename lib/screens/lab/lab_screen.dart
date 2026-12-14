import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../widgets/common.dart';
import 'tools_body.dart';
import 'tools_money.dart';
import 'tools_other.dart';
import 'tools_size.dart';
import 'tools_3d.dart';

class _Tool {
  const _Tool(this.no, this.icon, this.title, this.subtitle, this.concept, this.builder);
  final int no;
  final IconData icon;
  final String title;
  final String subtitle;
  final String concept;
  final WidgetBuilder builder;
}

/// Tab "Lab Hitung": kumpulan fitur berbasis perhitungan matematis & logika (SC3).
class LabScreen extends StatelessWidget {
  const LabScreen({super.key});

  static final _tools = <_Tool>[
    _Tool(1, Icons.auto_awesome_rounded, 'Rekomendasi Ukuran', 'Skor berbobot & confidence', 'Pembobotan, fungsi skor, pengurutan', (_) => const SizeRecommendTool()),
    _Tool(2, Icons.monitor_weight_outlined, 'BMI & Berat Ideal', 'Kategori WHO Asia-Pasifik', 'Rumus BMI, logika percabangan', (_) => const BmiTool()),
    _Tool(3, Icons.accessibility_new_rounded, 'Bentuk Tubuh', 'Rasio dada–pinggang–pinggul', 'Rasio & aturan if-else bertingkat', (_) => const BodyShapeTool()),
    _Tool(4, Icons.local_fire_department_outlined, 'Kalori Harian', 'BMR Mifflin–St Jeor & TDEE', 'Persamaan linear, faktor aktivitas', (_) => const CalorieTool()),
    _Tool(5, Icons.swap_horiz_rounded, 'Konversi Ukuran', 'cm ↔ inci, XS–XXL, EU/US/UK/JP', 'Interpolasi linear & pembulatan', (_) => const ConvertTool()),
    _Tool(6, Icons.receipt_long_outlined, 'Kalkulator Harga', 'Diskon, voucher, PPN, ongkir', 'Persentase, batas min/maks, aljabar', (_) => const PriceTool()),
    _Tool(7, Icons.account_balance_wallet_outlined, 'Simulasi Cicilan', 'Flat vs anuitas', 'Deret geometri, rumus PMT', (_) => const InstallmentTool()),
    _Tool(8, Icons.shuffle_rounded, 'Mix & Match', 'Permutasi, kombinasi, peluang', 'Kaidah perkalian, nPr, nCr, peluang', (_) => const OutfitTool()),
    _Tool(9, Icons.content_cut_rounded, 'Kebutuhan Kain', 'Luas pola & panjang kain', 'Geometri bangun datar, luas lingkaran', (_) => const FabricTool()),
    _Tool(10, Icons.show_chart_rounded, 'Statistik & Regresi', 'Mean, median, σ, regresi linier', 'Statistika deskriptif, kuadrat terkecil', (_) => const StatsTool()),
    _Tool(11, Icons.threed_rotation_rounded, 'Lab Transformasi 3D', 'Matriks rotasi & perspektif', 'Aljabar linear, trigonometri', (_) => const Transform3DTool()),
  ];

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s3, VSpace.s4, 120),
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: VSpace.s1),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('LAB HITUNG', style: VText.label(10)),
                const SizedBox(height: VSpace.s1),
                Text('Matematika di\nbalik gayamu.', style: VText.display(28, weight: FontWeight.w800)),
                const SizedBox(height: VSpace.s3),
                Text(
                  '${_tools.length} alat hitung yang dipakai aplikasi: dari ukuran, tubuh, harga, hingga rendering 3D. Setiap hasil menampilkan langkah perhitungannya.',
                  style: VText.body(13, color: VColors.textSecondary, height: 1.6),
                ),
              ],
            ),
          ),
          const SizedBox(height: VSpace.s5),
          for (final t in _tools)
            Padding(
              padding: const EdgeInsets.only(bottom: VSpace.s3),
              child: GlassCard(
                padding: const EdgeInsets.symmetric(horizontal: VSpace.s4, vertical: VSpace.s4),
                onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: t.builder)),
                child: Row(
                  children: [
                    Container(
                      width: 48,
                      height: 48,
                      decoration: BoxDecoration(color: VColors.accentSubtle, borderRadius: BorderRadius.circular(VRadius.md)),
                      child: Icon(t.icon, color: VColors.accent),
                    ),
                    const SizedBox(width: VSpace.s4),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('${t.no.toString().padLeft(2, '0')} · ${t.title}', style: VText.body(15, weight: FontWeight.w700)),
                          const SizedBox(height: 2),
                          Text(t.subtitle, style: VText.body(12, color: VColors.textSecondary)),
                          const SizedBox(height: 2),
                          Text(t.concept, style: VText.body(11, color: VColors.disabled)),
                        ],
                      ),
                    ),
                    const Icon(Icons.chevron_right_rounded, color: VColors.textSecondary),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}
