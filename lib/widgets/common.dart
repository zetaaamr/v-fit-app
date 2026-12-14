import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/theme.dart';

/// Kartu kaca (glass) — pengganti `Card` versi web.
class GlassCard extends StatelessWidget {
  const GlassCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(VSpace.s4),
    this.radius = VRadius.xl,
    this.onTap,
    this.strong = false,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final double radius;
  final VoidCallback? onTap;
  final bool strong;

  @override
  Widget build(BuildContext context) {
    final r = BorderRadius.circular(radius);
    return Container(
      decoration: BoxDecoration(
        gradient: strong ? VColors.glassStrong : VColors.glass,
        borderRadius: r,
        border: Border.all(color: VColors.glassBorder),
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: r,
        child: InkWell(
          borderRadius: r,
          onTap: onTap,
          child: Padding(padding: padding, child: child),
        ),
      ),
    );
  }
}

/// Tombol utama bergaya logam perak (CTA).
class PrimaryButton extends StatelessWidget {
  const PrimaryButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.expanded = true,
    this.height = 54,
  });

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool expanded;
  final double height;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null;
    return Opacity(
      opacity: enabled ? 1 : 0.45,
      child: Container(
        height: height,
        decoration: BoxDecoration(
          gradient: VColors.metal,
          borderRadius: BorderRadius.circular(VRadius.full),
          boxShadow: const [
            BoxShadow(color: Color(0x2EAABEE0), blurRadius: 22, offset: Offset(0, 6)),
          ],
        ),
        child: Material(
          color: Colors.transparent,
          child: InkWell(
            borderRadius: BorderRadius.circular(VRadius.full),
            onTap: onPressed == null
                ? null
                : () {
                    HapticFeedback.selectionClick();
                    onPressed!();
                  },
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: VSpace.s6),
              child: Row(
                mainAxisSize: expanded ? MainAxisSize.max : MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  if (icon != null) ...[
                    Icon(icon, size: 20, color: VColors.bg),
                    const SizedBox(width: VSpace.s2),
                  ],
                  Flexible(
                    child: Text(
                      label.toUpperCase(),
                      overflow: TextOverflow.ellipsis,
                      style: VText.label(13, color: VColors.bg, weight: FontWeight.w700),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Tombol sekunder (outline kaca).
class GhostButton extends StatelessWidget {
  const GhostButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.expanded = true,
    this.height = 54,
  });

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool expanded;
  final double height;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: height,
      child: OutlinedButton(
        onPressed: onPressed,
        style: OutlinedButton.styleFrom(
          foregroundColor: VColors.textPrimary,
          side: const BorderSide(color: VColors.borderStrong),
          shape: const StadiumBorder(),
          padding: const EdgeInsets.symmetric(horizontal: VSpace.s6),
          minimumSize: Size(expanded ? double.infinity : 0, height),
        ),
        child: Row(
          mainAxisSize: expanded ? MainAxisSize.max : MainAxisSize.min,
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            if (icon != null) ...[
              Icon(icon, size: 18),
              const SizedBox(width: VSpace.s2),
            ],
            Flexible(
              child: Text(
                label.toUpperCase(),
                overflow: TextOverflow.ellipsis,
                style: VText.label(12, color: VColors.textPrimary, weight: FontWeight.w700),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Tombol ikon bulat dengan area sentuh 48dp.
class GlassIconButton extends StatelessWidget {
  const GlassIconButton({
    super.key,
    required this.icon,
    required this.label,
    required this.onPressed,
    this.active = false,
    this.badge,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onPressed;
  final bool active;
  final int? badge;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: label,
      child: SizedBox(
        width: 48,
        height: 48,
        child: Stack(
          alignment: Alignment.center,
          children: [
            Material(
              color: VColors.glassHud,
              shape: CircleBorder(
                side: BorderSide(color: active ? VColors.accent : VColors.glassBorder),
              ),
              child: InkWell(
                customBorder: const CircleBorder(),
                onTap: onPressed == null
                    ? null
                    : () {
                        HapticFeedback.selectionClick();
                        onPressed!();
                      },
                child: SizedBox(
                  width: 44,
                  height: 44,
                  child: Icon(icon,
                      size: 22, color: active ? VColors.accent : VColors.textPrimary),
                ),
              ),
            ),
            if (badge != null && badge! > 0)
              Positioned(
                top: 2,
                right: 2,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                  constraints: const BoxConstraints(minWidth: 18),
                  decoration: BoxDecoration(
                    gradient: VColors.metal,
                    borderRadius: BorderRadius.circular(VRadius.full),
                  ),
                  child: Text(
                    '$badge',
                    textAlign: TextAlign.center,
                    style: VText.body(10, color: VColors.bg, weight: FontWeight.w700, height: 1.3),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// Judul bagian: eyebrow kecil + judul + aksi opsional.
class SectionHeader extends StatelessWidget {
  const SectionHeader({
    super.key,
    required this.title,
    this.eyebrow,
    this.actionLabel,
    this.onAction,
  });

  final String title;
  final String? eyebrow;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (eyebrow != null) ...[
                Text(eyebrow!.toUpperCase(), style: VText.label(11)),
                const SizedBox(height: VSpace.s2),
              ],
              Text(title, style: VText.display(24)),
            ],
          ),
        ),
        if (actionLabel != null)
          TextButton(
            onPressed: onAction,
            style: TextButton.styleFrom(
              foregroundColor: VColors.accent,
              minimumSize: const Size(48, 48),
            ),
            child: Text(actionLabel!, style: VText.body(14, weight: FontWeight.w600, color: VColors.accent)),
          ),
      ],
    );
  }
}

class EmptyState extends StatelessWidget {
  const EmptyState({
    super.key,
    required this.icon,
    required this.title,
    required this.message,
    this.actionLabel,
    this.onAction,
  });

  final IconData icon;
  final String title;
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(VSpace.s8),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 72,
              height: 72,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: VColors.glass,
                border: Border.all(color: VColors.glassBorder),
              ),
              child: Icon(icon, size: 30, color: VColors.accent),
            ),
            const SizedBox(height: VSpace.s5),
            Text(title, textAlign: TextAlign.center, style: VText.display(20)),
            const SizedBox(height: VSpace.s2),
            Text(
              message,
              textAlign: TextAlign.center,
              style: VText.body(14, color: VColors.textSecondary, height: 1.6),
            ),
            if (actionLabel != null) ...[
              const SizedBox(height: VSpace.s6),
              PrimaryButton(label: actionLabel!, onPressed: onAction, expanded: false),
            ],
          ],
        ),
      ),
    );
  }
}

/// Chip pilihan (kategori / ukuran) dengan tinggi sentuh 44dp.
class VChoiceChip extends StatelessWidget {
  const VChoiceChip({
    super.key,
    required this.label,
    required this.selected,
    required this.onSelected,
    this.minWidth = 0,
  });

  final String label;
  final bool selected;
  final VoidCallback onSelected;
  final double minWidth;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: selected,
      label: label,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () {
          HapticFeedback.selectionClick();
          onSelected();
        },
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 200),
          constraints: BoxConstraints(minWidth: minWidth, minHeight: 44),
          padding: const EdgeInsets.symmetric(horizontal: VSpace.s5),
          alignment: Alignment.center,
          decoration: BoxDecoration(
            gradient: selected ? VColors.metal : null,
            color: selected ? null : VColors.surfaceMuted,
            borderRadius: BorderRadius.circular(VRadius.full),
            border: Border.all(color: selected ? Colors.transparent : VColors.border),
          ),
          child: Text(
            label,
            style: VText.body(
              14,
              weight: FontWeight.w600,
              color: selected ? VColors.bg : VColors.textPrimary,
            ),
          ),
        ),
      ),
    );
  }
}

/// Lingkaran swatch warna (area sentuh 44dp).
class ColorDot extends StatelessWidget {
  const ColorDot({
    super.key,
    required this.color,
    required this.name,
    required this.selected,
    required this.onTap,
    this.size = 30,
  });

  final Color color;
  final String name;
  final bool selected;
  final VoidCallback onTap;
  final double size;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: selected,
      label: 'Warna $name',
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () {
          HapticFeedback.selectionClick();
          onTap();
        },
        child: SizedBox(
          width: 44,
          height: 44,
          child: Center(
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 180),
              width: size + 8,
              height: size + 8,
              padding: const EdgeInsets.all(3),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(
                  color: selected ? VColors.accent : Colors.transparent,
                  width: 1.5,
                ),
              ),
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: color,
                  shape: BoxShape.circle,
                  border: Border.all(color: VColors.borderStrong),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
