import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/format.dart';
import '../core/theme.dart';
import '../models/models.dart';
import '../services/size_recommender.dart';
import '../state/app_state.dart';
import '../widgets/common.dart';
import 'product_detail_screen.dart';
import 'try_on_screen.dart';

class TryOnResultScreen extends StatefulWidget {
  const TryOnResultScreen({
    super.key,
    required this.bytes,
    required this.product,
    required this.colorName,
    required this.size,
  });

  final Uint8List bytes;
  final Product product;
  final String colorName;
  final ClothingSize size;

  @override
  State<TryOnResultScreen> createState() => _TryOnResultScreenState();
}

class _TryOnResultScreenState extends State<TryOnResultScreen> {
  bool _saved = false;
  bool _saving = false;

  Future<void> _save() async {
    if (_saved || _saving) return;
    setState(() => _saving = true);
    try {
      await context.read<AppState>().saveTryOn(
            bytes: widget.bytes,
            productId: widget.product.id,
            colorName: widget.colorName,
            size: widget.size.label,
          );
      if (!mounted) return;
      setState(() => _saved = true);
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(const SnackBar(content: Text('Look tersimpan di tab Looks.')));
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(const SnackBar(content: Text('Gagal menyimpan look.')));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final p = widget.product;
    final rec = recommendSize(
      measurements: state.measurements,
      preferredFit: state.preferredFit,
      product: p,
    );
    final matches = rec.size == widget.size;

    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          tooltip: 'Tutup',
          icon: const Icon(Icons.close_rounded),
          onPressed: () => Navigator.of(context).pop(),
        ),
        title: Text('HASIL TRY-ON', style: VText.label(12, color: VColors.textPrimary)),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s2, VSpace.s4, VSpace.s6),
          children: [
            Text('Look siap kamu coba.', style: VText.display(26, weight: FontWeight.w800)),
            const SizedBox(height: VSpace.s4),
            ClipRRect(
              borderRadius: BorderRadius.circular(VRadius.xl),
              child: Image.memory(
                widget.bytes,
                fit: BoxFit.cover,
                semanticLabel: 'Hasil virtual try-on ${p.name}',
              ),
            ),
            const SizedBox(height: VSpace.s5),
            GlassCard(
              padding: const EdgeInsets.all(VSpace.s5),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.auto_awesome, size: 16, color: VColors.accent),
                      const SizedBox(width: VSpace.s2),
                      Text('REKOMENDASI', style: VText.label(10, color: VColors.accent)),
                    ],
                  ),
                  const SizedBox(height: VSpace.s3),
                  Text(p.name, style: VText.display(18, weight: FontWeight.w600)),
                  const SizedBox(height: VSpace.s1),
                  Text(formatPrice(p.price), style: VText.body(14, color: VColors.textSecondary)),
                  const SizedBox(height: VSpace.s4),
                  _line('Warna', widget.colorName),
                  _line('Ukuran dicoba', widget.size.label),
                  _line(
                    'Ukuran disarankan',
                    '${rec.size.label} · ${formatConfidence(rec.confidence)} fit',
                  ),
                  if (!matches) ...[
                    const SizedBox(height: VSpace.s3),
                    Text(
                      'Berdasarkan ukuran badanmu, ukuran ${rec.size.label} lebih disarankan dibanding ${widget.size.label}.',
                      style: VText.body(13, color: VColors.warning, height: 1.5),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: VSpace.s5),
            PrimaryButton(
              label: _saved ? 'Tersimpan' : (_saving ? 'Menyimpan…' : 'Simpan look'),
              icon: _saved ? Icons.check_rounded : Icons.bookmark_add_outlined,
              onPressed: (_saved || _saving) ? null : _save,
            ),
            const SizedBox(height: VSpace.s3),
            Row(
              children: [
                Expanded(
                  child: GhostButton(
                    label: 'Coba lagi',
                    icon: Icons.refresh_rounded,
                    onPressed: () => Navigator.of(context).pushReplacement(
                      MaterialPageRoute<void>(
                        fullscreenDialog: true,
                        builder: (_) => TryOnScreen(
                          product: p,
                          initialSize: widget.size,
                          initialColorName: widget.colorName,
                        ),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: VSpace.s3),
                Expanded(
                  child: GhostButton(
                    label: 'Lihat produk',
                    onPressed: () => Navigator.of(context).pushReplacement(
                      MaterialPageRoute<void>(builder: (_) => ProductDetailScreen(product: p)),
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _line(String k, String v) => Padding(
        padding: const EdgeInsets.only(bottom: VSpace.s2),
        child: Row(
          children: [
            Text(k, style: VText.body(13, color: VColors.textSecondary)),
            const Spacer(),
            Text(v, style: VText.body(14, weight: FontWeight.w600)),
          ],
        ),
      );
}
