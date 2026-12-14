import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/theme.dart';
import '../models/user_account.dart';
import '../state/session_state.dart';
import 'aurora.dart';
import 'common.dart';

/// Kepala profil: avatar inisial, nama, email, lencana peran.
class AccountHeader extends StatelessWidget {
  const AccountHeader({super.key});

  @override
  Widget build(BuildContext context) {
    final u = context.watch<SessionState>().user;
    if (u == null) return const SizedBox.shrink();
    return Row(
      children: [
        InitialsAvatar(initials: u.initials, size: 64),
        const SizedBox(width: VSpace.s4),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(children: [
                Text('PROFIL', style: VText.label(10)),
                const SizedBox(width: VSpace.s2),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                  decoration: BoxDecoration(
                    color: u.role == UserRole.admin ? VColors.warning.withValues(alpha: 0.15) : VColors.accentSubtle,
                    borderRadius: BorderRadius.circular(VRadius.full),
                  ),
                  child: Text(u.role.label.toUpperCase(),
                      style: VText.label(9, color: u.role == UserRole.admin ? VColors.warning : VColors.accent, weight: FontWeight.w700)),
                ),
              ]),
              const SizedBox(height: VSpace.s1),
              Text(u.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: VText.display(22, weight: FontWeight.w800)),
              Text(u.email, maxLines: 1, overflow: TextOverflow.ellipsis, style: VText.body(12, color: VColors.textSecondary)),
            ],
          ),
        ),
      ],
    );
  }
}

class MenuRow extends StatelessWidget {
  const MenuRow({super.key, required this.icon, required this.label, required this.onTap, this.trailing});
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final String? trailing;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: VSpace.s3),
      child: GlassCard(
        padding: const EdgeInsets.symmetric(horizontal: VSpace.s5),
        onTap: onTap,
        child: SizedBox(
          height: 56,
          child: Row(children: [
            Icon(icon, color: VColors.accent),
            const SizedBox(width: VSpace.s4),
            Expanded(child: Text(label, style: VText.body(15, weight: FontWeight.w600))),
            if (trailing != null) Text(trailing!, style: VText.body(14, color: VColors.textSecondary)),
            const SizedBox(width: VSpace.s2),
            const Icon(Icons.chevron_right_rounded, color: VColors.textSecondary),
          ]),
        ),
      ),
    );
  }
}

/// Tombol keluar dengan konfirmasi.
class LogoutButton extends StatelessWidget {
  const LogoutButton({super.key});

  @override
  Widget build(BuildContext context) {
    return GhostButton(
      label: 'Keluar',
      icon: Icons.logout_rounded,
      onPressed: () async {
        final ok = await showDialog<bool>(
          context: context,
          builder: (ctx) => AlertDialog(
            backgroundColor: VColors.surface,
            title: Text('Keluar dari akun?', style: VText.display(18)),
            content: Text('Kamu bisa masuk lagi kapan saja.', style: VText.body(14, color: VColors.textSecondary)),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Batal')),
              TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Keluar')),
            ],
          ),
        );
        if (ok == true && context.mounted) await context.read<SessionState>().logout();
      },
    );
  }
}
