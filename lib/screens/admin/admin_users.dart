import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/theme.dart';
import '../../models/user_account.dart';
import '../../state/session_state.dart';
import '../../widgets/aurora.dart';
import '../../widgets/common.dart';
import '../orders_screen.dart';

class AdminUsers extends StatelessWidget {
  const AdminUsers({super.key});

  @override
  Widget build(BuildContext context) {
    final s = context.watch<SessionState>();
    final users = s.auth.users;
    return ListView(
      padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s4, VSpace.s4, VSpace.s8),
      children: [
        Text('PENGGUNA', style: VText.label(10)),
        Text('${users.length} akun terdaftar', style: VText.display(26, weight: FontWeight.w800)),
        const SizedBox(height: VSpace.s4),
        for (final u in users)
          Padding(
            padding: const EdgeInsets.only(bottom: VSpace.s3),
            child: GlassCard(
              padding: const EdgeInsets.all(VSpace.s4),
              child: Row(children: [
                InitialsAvatar(initials: u.initials, size: 44),
                const SizedBox(width: VSpace.s3),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(u.name, style: VText.body(14, weight: FontWeight.w700)),
                    Text(u.email, style: VText.body(12, color: VColors.textSecondary)),
                    Text('${u.role.label} · bergabung ${formatDate(u.createdAt)} · ${s.shop.ordersOf(u.id).length} pesanan',
                        style: VText.body(11, color: VColors.disabled)),
                  ]),
                ),
                if (u.role == UserRole.customer)
                  IconButton(
                    tooltip: 'Hapus akun',
                    icon: const Icon(Icons.delete_outline, color: VColors.error),
                    onPressed: () async {
                      final ok = await showDialog<bool>(
                        context: context,
                        builder: (ctx) => AlertDialog(
                          backgroundColor: VColors.surface,
                          title: Text('Hapus ${u.name}?', style: VText.display(18)),
                          content: Text('Akun akan dihapus permanen dari perangkat ini.', style: VText.body(14, color: VColors.textSecondary)),
                          actions: [
                            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Batal')),
                            TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Hapus')),
                          ],
                        ),
                      );
                      if (ok == true) await s.deleteUser(u.id);
                    },
                  ),
              ]),
            ),
          ),
      ],
    );
  }
}
