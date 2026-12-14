import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/theme.dart';

class _NavDef {
  const _NavDef(this.label, this.icon, this.activeIcon);
  final String label;
  final IconData icon;
  final IconData activeIcon;
}

const _items = [
  _NavDef('Home', Icons.home_outlined, Icons.home_rounded),
  _NavDef('Explore', Icons.explore_outlined, Icons.explore),
  _NavDef('Try On', Icons.checkroom_outlined, Icons.checkroom_rounded),
  _NavDef('Lab', Icons.calculate_outlined, Icons.calculate),
  _NavDef('Profil', Icons.person_outline, Icons.person),
];

/// Bottom navigation melayang bergaya kaca. Indeks 2 (Try On) adalah aksi utama.
class VBottomNav extends StatelessWidget {
  const VBottomNav({super.key, required this.index, required this.onChanged});

  final int index;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(VSpace.s3, 0, VSpace.s3, VSpace.s3),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(VRadius.full),
          child: BackdropFilter(
            filter: ImageFilter.blur(sigmaX: 18, sigmaY: 18),
            child: Container(
              height: 68,
              decoration: BoxDecoration(
                gradient: VColors.glassStrong,
                borderRadius: BorderRadius.circular(VRadius.full),
                border: Border.all(color: VColors.glassBorder),
              ),
              child: Row(
                children: [
                  for (var i = 0; i < _items.length; i++)
                    Expanded(
                      child: _NavButton(
                        def: _items[i],
                        selected: i == index,
                        primary: i == 2,
                        onTap: () {
                          HapticFeedback.selectionClick();
                          onChanged(i);
                        },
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

class _NavButton extends StatelessWidget {
  const _NavButton({
    required this.def,
    required this.selected,
    required this.primary,
    required this.onTap,
  });

  final _NavDef def;
  final bool selected;
  final bool primary;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = selected ? VColors.textPrimary : VColors.textSecondary;
    final icon = selected ? def.activeIcon : def.icon;

    return Semantics(
      button: true,
      selected: selected,
      label: def.label,
      child: InkResponse(
        onTap: onTap,
        radius: 36,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            if (primary)
              Container(
                width: 46,
                height: 32,
                decoration: BoxDecoration(
                  gradient: VColors.metal,
                  borderRadius: BorderRadius.circular(VRadius.full),
                  boxShadow: const [
                    BoxShadow(color: Color(0x2EAABEE0), blurRadius: 14, offset: Offset(0, 4)),
                  ],
                ),
                child: Icon(icon, size: 20, color: VColors.bg),
              )
            else
              AnimatedContainer(
                duration: const Duration(milliseconds: 200),
                transform: Matrix4.translationValues(0, selected ? -1 : 0, 0),
                child: Icon(icon, size: 24, color: color),
              ),
            const SizedBox(height: 3),
            Text(
              def.label.toUpperCase(),
              maxLines: 1,
              style: VText.label(9, color: color, weight: selected ? FontWeight.w700 : FontWeight.w500),
            ),
          ],
        ),
      ),
    );
  }
}
