import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import 'core/theme.dart';
import 'screens/splash_screen.dart';
import 'state/session_state.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Aplikasi mobile dikunci potret, seperti pengalaman belanja pada umumnya.
  await SystemChrome.setPreferredOrientations(const [DeviceOrientation.portraitUp]);
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarIconBrightness: Brightness.light,
    statusBarBrightness: Brightness.dark,
    systemNavigationBarColor: VColors.bg,
    systemNavigationBarIconBrightness: Brightness.light,
  ));

  final session = await SessionState.load();
  runApp(
    ChangeNotifierProvider<SessionState>.value(
      value: session,
      child: const VFitApp(),
    ),
  );
}

class VFitApp extends StatelessWidget {
  const VFitApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'V-FIT',
      debugShowCheckedModeBanner: false,
      theme: buildVFitTheme(),
      themeMode: ThemeMode.dark,
      home: const SplashScreen(),
    );
  }
}
