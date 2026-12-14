import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../state/app_state.dart';
import '../widgets/bottom_nav.dart';
import 'explore_screen.dart';
import 'home_screen.dart';
import 'lab/lab_screen.dart';
import 'profile_screen.dart';
import 'try_on_hub_screen.dart';

/// Kerangka utama pelanggan: 5 tab (Home, Explore, Try On, Lab Hitung, Profil) dengan bottom navigation. Back di tab selain Home kembali ke Home.
class AppShell extends StatelessWidget {
  const AppShell({super.key});

  static const _pages = <Widget>[
    HomeScreen(),
    ExploreScreen(),
    TryOnHubScreen(),
    LabScreen(),
    ProfileScreen(),
  ];

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();

    return PopScope(
      canPop: state.tabIndex == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) state.setTab(0);
      },
      child: AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.light,
        child: Scaffold(
          body: IndexedStack(index: state.tabIndex, children: _pages),
          bottomNavigationBar: VBottomNav(index: state.tabIndex, onChanged: state.setTab),
        ),
      ),
    );
  }
}
