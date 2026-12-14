import 'package:flutter/material.dart';

import '../core/format.dart';
import '../core/theme.dart';
import '../models/models.dart';
import '../services/size_recommender.dart';
import 'common.dart';

/// Kartu rekomendasi ukuran pintar (Smart Sizing).
class SizeRecommendationCard extends StatelessWidget {
  const SizeRecommendationCard({
    super.key,
    required this.recommendation,
    this.selected,
    this.onUse,
  });

  final SizeRecommendation recommendation;
  final ClothingSize? selected;
  final ValueChanged<ClothingSize>? onUse;

  @override
  Widget build(BuildContext context) {
    final r = recommendation;
    final applied = selected == r.size;

    return GlassCard(
      padding: const EdgeInsets.all(VSpace.s5),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('SMART SIZING', style: VText.label(10)),
                    const SizedBox(height: VSpace.s1),
                    Text('Temukan ukuran terbaikmu.', style: VText.display(16, weight: FontWeight.w600)),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: VSpace.s3, vertical: 6),
                decoration: BoxDecoration(
                  color: VColors.successSubtle,
                  borderRadius: BorderRadius.circular(VRadius.full),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.check_circle_outline, size: 14, color: VColors.success),
                    const SizedBox(width: 4),
                    Text('${formatConfidence(r.confidence)} FIT',
                        style: VText.label(10, color: VColors.success, weight: FontWeight.w700)),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: VSpace.s5),
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Container(
                width: 72,
                height: 72,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  gradient: VColors.metal,
                  borderRadius: BorderRadius.circular(VRadius.lg),
                ),
                child: Text(r.size.label, style: VText.display(28, color: VColors.bg, weight: FontWeight.w800)),
              ),
              const SizedBox(width: VSpace.s4),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Ukuran yang disarankan', style: VText.body(12, color: VColors.textSecondary)),
                    const SizedBox(height: VSpace.s1),
                    for (final line in r.explanation)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 2),
                        child: Text('• $line', style: VText.body(13, height: 1.4)),
                      ),
                  ],
                ),
              ),
            ],
          ),
          if (r.alternatives.isNotEmpty) ...[
            const SizedBox(height: VSpace.s4),
            Text(
              'Alternatif: ${r.alternatives.map((a) => a.size.label).join(', ')}',
              style: VText.body(12, color: VColors.textSecondary),
            ),
          ],
          if (onUse != null) ...[
            const SizedBox(height: VSpace.s4),
            GhostButton(
              label: applied ? 'Ukuran ${r.size.label} dipilih' : 'Pakai ukuran ${r.size.label}',
              icon: applied ? Icons.check : Icons.straighten,
              height: 48,
              onPressed: applied ? null : () => onUse!(r.size),
            ),
          ],
        ],
      ),
    );
  }
}
