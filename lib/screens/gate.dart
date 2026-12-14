import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/theme.dart';
import '../state/app_state.dart';
import '../state/session_state.dart';
import 'admin/admin_shell.dart';
import 'auth_screen.dart';
import 'onboarding_screen.dart';
import 'shell.dart';

/// Penentu layar akar berdasarkan sesi: onboarding → login → beranda (pelanggan/admin).
class Gate extends StatelessWidget {
  const Gate({super.key});

  @override
  Widget build(BuildContext context) {
    final s = context.watch<SessionState>();
    final user = s.user;
    if (user == null) {
      return s.onboardingSeen ? const AuthScreen() : const OnboardingScreen();
    }
    if (s.isAdmin) return AdminShell(key: ValueKey(user.id));
    return _UserScope(key: ValueKey(user.id), userId: user.id, name: user.name);
  }
}

/// Memuat [AppState] khusus akun yang sedang login, lalu menampilkan shell pelanggan.
class _UserScope extends StatefulWidget {
  const _UserScope({super.key, required this.userId, required this.name});
  final String userId;
  final String name;

  @override
  State<_UserScope> createState() => _UserScopeState();
}

class _UserScopeState extends State<_UserScope> {
  late final Future<AppState> _future = AppState.load(userId: widget.userId, name: widget.name);
  AppState? _state;
  final _navKey = GlobalKey<NavigatorState>();
  final _heroController = MaterialApp.createMaterialHeroController();

  @override
  void dispose() {
    _heroController.dispose();
    _state?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<AppState>(
      future: _future,
      builder: (context, snap) {
        if (!snap.hasData) {
          return const Scaffold(body: Center(child: CircularProgressIndicator(color: VColors.accent)));
        }
        _state = snap.data;
        // Pages are pushed on this Navigator, which sits *below* the provider, so every screen
        // (product, cart, try-on, …) sees this same AppState. On the app's root Navigator they would not.
        return ChangeNotifierProvider<AppState>.value(
          value: snap.data!,
          child: NavigatorPopHandler(
            onPopWithResult: (_) => _navKey.currentState?.maybePop(),
            child: HeroControllerScope(
              controller: _heroController,
              child: Navigator(
                key: _navKey,
                onGenerateRoute: (_) => MaterialPageRoute<void>(builder: (_) => const AppShell()),
              ),
            ),
          ),
        );
      },
    );
  }
}
