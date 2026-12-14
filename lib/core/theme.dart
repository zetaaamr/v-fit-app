import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Token warna V-FIT (diport dari `src/styles/tokens.css` — Liquid Glass / Dark Navy / Silver).
class VColors {
  VColors._();

  static const bg = Color(0xFF060B1A);
  static const textPrimary = Color(0xFFEEF2F8);
  static const textSecondary = Color(0xFFA3B2CA);
  static const surface = Color(0xFF0F1A33);
  static const surfaceMuted = Color(0x12BECEE8);
  static const border = Color(0x26C8D6EC);
  static const borderStrong = Color(0x57C8D6EC);
  static const accent = Color(0xFFCBD5E4);
  static const accentSubtle = Color(0x21CBD5E4);
  static const success = Color(0xFF6FE0B4);
  static const successSubtle = Color(0x216FE0B4);
  static const warning = Color(0xFFF0C27A);
  static const error = Color(0xFFFF949B);
  static const errorBg = Color(0x24FF6E78);
  static const disabled = Color(0xFF6B7A94);
  static const overlay = Color(0xA8030610);
  static const glassHud = Color(0x94070D1F);
  static const glassBorder = Color(0x2ED6E2F6);

  static const glass = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0x21D6E2F6), Color(0x0D96AED6), Color(0x177892BE)],
    stops: [0, 0.42, 1],
  );

  static const glassStrong = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0xBD223052), Color(0xC70C142A)],
  );

  static const metal = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [
      Color(0xFFF5F8FC),
      Color(0xFFC4CEDD),
      Color(0xFFEEF2F8),
      Color(0xFFA4B1C5),
    ],
    stops: [0, 0.38, 0.58, 1],
  );
}

/// Skala spasi (grid 8px) dan radius.
class VSpace {
  VSpace._();
  static const double s1 = 4;
  static const double s2 = 8;
  static const double s3 = 12;
  static const double s4 = 16;
  static const double s5 = 20;
  static const double s6 = 24;
  static const double s8 = 32;
  static const double s10 = 40;
  static const double s12 = 48;
}

class VRadius {
  VRadius._();
  static const double sm = 8;
  static const double md = 12;
  static const double lg = 18;
  static const double xl = 24;
  static const double xxl = 32;
  static const double full = 999;
}

/// Gaya teks: Sora untuk judul, Inter untuk isi.
class VText {
  VText._();

  static TextStyle display(
    double size, {
    FontWeight weight = FontWeight.w700,
    Color color = VColors.textPrimary,
    double? height = 1.15,
  }) =>
      GoogleFonts.sora(
        fontSize: size,
        fontWeight: weight,
        color: color,
        height: height,
        letterSpacing: -0.03 * size,
      );

  static TextStyle body(
    double size, {
    FontWeight weight = FontWeight.w400,
    Color color = VColors.textPrimary,
    double? height = 1.5,
    double letterSpacing = 0,
  }) =>
      GoogleFonts.inter(
        fontSize: size,
        fontWeight: weight,
        color: color,
        height: height,
        letterSpacing: letterSpacing,
      );

  /// Label kapital dengan tracking lebar (eyebrow, nav, badge).
  static TextStyle label(
    double size, {
    Color color = VColors.textSecondary,
    FontWeight weight = FontWeight.w600,
  }) =>
      GoogleFonts.inter(
        fontSize: size,
        fontWeight: weight,
        color: color,
        height: 1.2,
        letterSpacing: 0.14 * size,
      );
}

ThemeData buildVFitTheme() {
  final base = ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    scaffoldBackgroundColor: VColors.bg,
    colorScheme: const ColorScheme.dark(
      primary: VColors.accent,
      onPrimary: VColors.bg,
      secondary: VColors.accent,
      surface: VColors.surface,
      onSurface: VColors.textPrimary,
      error: VColors.error,
    ),
  );

  return base.copyWith(
    textTheme: GoogleFonts.interTextTheme(base.textTheme).apply(
      bodyColor: VColors.textPrimary,
      displayColor: VColors.textPrimary,
    ),
    splashFactory: InkRipple.splashFactory,
    dividerColor: VColors.border,
    appBarTheme: AppBarTheme(
      backgroundColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: VText.display(18),
    ),
    bottomSheetTheme: const BottomSheetThemeData(
      backgroundColor: VColors.surface,
      modalBackgroundColor: VColors.surface,
      showDragHandle: true,
      dragHandleColor: VColors.borderStrong,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(VRadius.xl)),
      ),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: VColors.surface,
      contentTextStyle: VText.body(14),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(VRadius.md),
        side: const BorderSide(color: VColors.border),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: VColors.surfaceMuted,
      hintStyle: VText.body(15, color: VColors.textSecondary),
      contentPadding:
          const EdgeInsets.symmetric(horizontal: VSpace.s4, vertical: VSpace.s4),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(VRadius.full),
        borderSide: const BorderSide(color: VColors.border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(VRadius.full),
        borderSide: const BorderSide(color: VColors.border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(VRadius.full),
        borderSide: const BorderSide(color: VColors.accent, width: 1.5),
      ),
    ),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith(
        (s) => s.contains(WidgetState.selected) ? VColors.bg : VColors.textSecondary,
      ),
      trackColor: WidgetStateProperty.resolveWith(
        (s) => s.contains(WidgetState.selected) ? VColors.accent : VColors.surfaceMuted,
      ),
    ),
    sliderTheme: const SliderThemeData(
      activeTrackColor: VColors.accent,
      inactiveTrackColor: VColors.border,
      thumbColor: VColors.accent,
      overlayColor: VColors.accentSubtle,
    ),
  );
}
