import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:v_fit_mobile/screens/gate.dart';
import 'package:v_fit_mobile/screens/shell.dart';
import 'package:v_fit_mobile/state/app_state.dart';
import 'package:v_fit_mobile/state/session_state.dart';

void main() {
  // Regression: pages pushed from the shell (product, cart, try-on, …) threw
  // "Could not find the correct Provider<AppState>" because they lived on the root Navigator.
  testWidgets('pushed pages get the same AppState as the shell', (tester) async {
    SharedPreferences.setMockInitialValues({});
    final session = await tester.runAsync(SessionState.load);
    final err = await tester.runAsync(() => session!.register('Uji', 'uji@vfit.test', 'Rahasia123!', 'Rahasia123!'));
    expect(err, isNull);

    await tester.pumpWidget(ChangeNotifierProvider<SessionState>.value(
      value: session!,
      child: const MaterialApp(home: Gate()),
    ));
    for (var i = 0; i < 20 && find.byType(AppShell).evaluate().isEmpty; i++) {
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 20)));
      await tester.pump();
    }

    final shellContext = tester.element(find.byType(AppShell));
    AppState? pushed;
    Navigator.of(shellContext).push(MaterialPageRoute<void>(builder: (ctx) {
      pushed = ctx.read<AppState>();
      return const SizedBox();
    }));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));

    expect(pushed, isNotNull);
    expect(identical(pushed, shellContext.read<AppState>()), isTrue);
  });
}
