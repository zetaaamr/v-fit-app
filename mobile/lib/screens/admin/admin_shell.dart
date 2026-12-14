import 'package:flutter/material.dart';

import '../../core/theme.dart';
import '../../widgets/account_tiles.dart';
import '../../widgets/aurora.dart';
import 'admin_catalog.dart';
import 'admin_dashboard.dart';
import 'admin_users.dart';

/// Kerangka peran Admin: Dashboard, Katalog, Pengguna, Akun.
class AdminShell extends StatefulWidget {
  const AdminShell({super.key});

  @override
  State<AdminShell> createState() => _AdminShellState();
}

class _AdminShellState extends State<AdminShell> {
  int _i = 0;

  @override
  Widget build(BuildContext context) {
    final pages = [
      const AdminDashboard(),
      const AdminCatalog(),
      const AdminUsers(),
      const _AdminAccount(),
    ];
    return Scaffold(
      body: AuroraBackground(intensity: 0.7, child: SafeArea(bottom: false, child: IndexedStack(index: _i, children: pages))),
      bottomNavigationBar: NavigationBar(
        backgroundColor: VColors.surface,
        indicatorColor: VColors.accentSubtle,
        selectedIndex: _i,
        onDestinationSelected: (v) => setState(() => _i = v),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.insights_outlined), selectedIcon: Icon(Icons.insights), label: 'Dashboard'),
          NavigationDestination(icon: Icon(Icons.inventory_2_outlined), selectedIcon: Icon(Icons.inventory_2), label: 'Katalog'),
          NavigationDestination(icon: Icon(Icons.group_outlined), selectedIcon: Icon(Icons.group), label: 'Pengguna'),
          NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: 'Akun'),
        ],
      ),
    );
  }
}

class _AdminAccount extends StatelessWidget {
  const _AdminAccount();

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(VSpace.s5),
      children: [
        const AccountHeader(),
        const SizedBox(height: VSpace.s6),
        Text('Akun admin dipakai untuk memantau penjualan, mengatur diskon & stok, serta mengelola pengguna.',
            style: VText.body(13, color: VColors.textSecondary, height: 1.6)),
        const SizedBox(height: VSpace.s6),
        const LogoutButton(),
      ],
    );
  }
}
