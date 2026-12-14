import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:provider/provider.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import '../core/theme.dart';
import '../math/fit.dart';
import '../models/models.dart';
import '../state/app_state.dart';
import '../widgets/common.dart';
import 'try_on_result_screen.dart';
import 'try_on_screen.dart';

/// Origin of the V-FIT website in this project (`src/`, run with `npm run dev`). Set at build time:
/// `flutter run --dart-define=VFIT_WEB_URL=https://your-site`.
/// Debug builds may use http://localhost (Android: `adb reverse tcp:3000 tcp:3000`);
/// every other build must use HTTPS, otherwise the 2D fallback is shown.
const vfitWebUrl = String.fromEnvironment('VFIT_WEB_URL', defaultValue: 'http://localhost:3000');

const _devHosts = {'localhost', '127.0.0.1'};

/// The trusted V-FIT origin, or null when [base] is not allowed for this build.
Uri? trustedOrigin(String base, {bool debug = kDebugMode}) {
  final u = Uri.tryParse(base);
  if (u == null || u.host.isEmpty || u.hasQuery || u.hasFragment) return null;
  if (u.path.isNotEmpty && u.path != '/') return null;
  final ok = u.scheme == 'https' || (debug && u.scheme == 'http' && _devHosts.contains(u.host));
  return ok ? Uri(scheme: u.scheme, host: u.host, port: u.hasPort ? u.port : null) : null;
}

/// /try-on URL with product, size and colour; `app=1` leaves only the camera + 3D garment on the page.
Uri buildTryOnUri(Uri origin, String productId, {String? size, String? color}) =>
    origin.replace(path: '/try-on', queryParameters: {
      'product': productId,
      if (size != null) 'size': size,
      if (color != null) 'color': color,
      'app': '1',
    });

bool isSameOrigin(String? url, Uri origin) {
  final u = Uri.tryParse(url ?? '');
  return u != null &&
      u.scheme == origin.scheme &&
      u.host == origin.host &&
      (u.hasPort ? u.port : _defaultPort(u.scheme)) == (origin.hasPort ? origin.port : _defaultPort(origin.scheme));
}

int _defaultPort(String scheme) => scheme == 'https' ? 443 : 80;

const _capturePrefix = 'capture:data:image/png;base64,';
const _maxCaptureBytes = 25 * 1024 * 1024;
const _pngMagic = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

/// PNG bytes from a website `capture:` message, or null if it is not a sane PNG.
Uint8List? decodeCapture(String message) {
  if (!message.startsWith(_capturePrefix)) return null;
  final b64 = message.substring(_capturePrefix.length);
  if (b64.length > _maxCaptureBytes * 4 ~/ 3 + 4) return null;
  try {
    final bytes = base64Decode(b64);
    for (var i = 0; i < _pngMagic.length; i++) {
      if (i >= bytes.length || bytes[i] != _pngMagic[i]) return null;
    }
    return bytes;
  } on FormatException {
    return null;
  }
}

/// Problems the website (CameraTryOn.tsx) reports through the `VFitApp` channel while the camera runs.
/// Camera denied / error arrive as `state:` messages and get their own native card.
const _issueText = {
  'ml-error': 'Model deteksi tubuh (MediaPipe) gagal dimuat. Periksa koneksi lalu buka lagi.',
  'webgl-error': 'Perangkat ini tidak mendukung WebGL, jadi pakaian 3D tidak bisa ditampilkan.',
};

/// 3D try-on with body / face tracking. The website's engine (MediaPipe + three.js, rig and
/// collision unchanged) runs in a WebView showing only the camera and garment; every control
/// around it is native Flutter and drives the page through `window.vfit` (no reloads).
class WebTryOnScreen extends StatefulWidget {
  const WebTryOnScreen({super.key, required this.product, this.initialSize, this.initialColorName});

  final Product product;
  final ClothingSize? initialSize;
  final String? initialColorName;

  @override
  State<WebTryOnScreen> createState() => _WebTryOnScreenState();
}

class _WebTryOnScreenState extends State<WebTryOnScreen> {
  final Uri? _origin = trustedOrigin(vfitWebUrl);
  WebViewController? _controller;
  bool _loading = true;
  String? _error; // page could not load: full-screen fallback
  String? _issue; // camera runs but ML / WebGL failed
  /// Camera state reported by the page: null until its bridge is ready, then idle / requesting / active / denied / error.
  String? _cam;
  bool _osDenied = false;
  late int _colorIndex;
  late ClothingSize _size;

  int? _countdown;
  bool _capturing = false;
  Timer? _captureTimeout;

  Product get p => widget.product;

  @override
  void initState() {
    super.initState();
    final idx = p.colors.indexWhere((c) => c.name == widget.initialColorName);
    _colorIndex = idx >= 0 ? idx : 0;
    _size = (widget.initialSize != null && p.sizes.contains(widget.initialSize))
        ? widget.initialSize!
        : p.sizes[p.sizes.length ~/ 2];

    // shortcut: WebView path is Android-only (no iOS camera plist / WKWebView setup), add those before shipping iOS.
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) {
      _error = 'Try-on 3D dengan tracking saat ini hanya untuk Android.';
    } else if (_origin == null) {
      _error = kDebugMode
          ? 'VFIT_WEB_URL tidak valid: "$vfitWebUrl".'
          : 'Try-on 3D butuh alamat HTTPS. Build ini memakai "$vfitWebUrl".';
    } else {
      _init(_origin);
    }
  }

  @override
  void dispose() {
    _countdown = null;
    _captureTimeout?.cancel();
    super.dispose();
  }

  Future<void> _init(Uri origin) async {
    final c = WebViewController(onPermissionRequest: _onPermission);
    await c.setJavaScriptMode(JavaScriptMode.unrestricted);
    await c.setBackgroundColor(VColors.bg);
    await c.addJavaScriptChannel('VFitApp', onMessageReceived: (m) => _onMessage(m.message));
    await c.setNavigationDelegate(NavigationDelegate(
      onNavigationRequest: (req) {
        if (!isSameOrigin(req.url, origin)) return NavigationDecision.prevent;
        if (Uri.parse(req.url).path.startsWith('/try-on')) return NavigationDecision.navigate;
        // Other site pages: the app has its own screens for those.
        if (req.isMainFrame && mounted) Navigator.of(context).maybePop();
        return NavigationDecision.prevent;
      },
      onPageStarted: (_) => mounted ? setState(() => _loading = true) : null,
      onPageFinished: (_) => mounted ? setState(() => _loading = false) : null,
      onHttpError: (e) {
        final uri = e.request?.uri;
        final status = e.response?.statusCode ?? 0;
        if (uri != null && uri.path.startsWith('/try-on') && status >= 400 && mounted) {
          setState(() => _error = 'Server membalas HTTP $status.');
        }
      },
      onWebResourceError: (e) {
        if ((e.isForMainFrame ?? true) && mounted) setState(() => _error = e.description);
      },
    ));
    if (c.platform is AndroidWebViewController) {
      // getUserMedia's <video> must play without a tap inside the page.
      await (c.platform as AndroidWebViewController).setMediaPlaybackRequiresUserGesture(false);
    }
    _controller = c; // _onPermission reads currentUrl from it
    await c.loadRequest(buildTryOnUri(origin, p.id, size: _size.label, color: p.colors[_colorIndex].name));
    if (mounted) setState(() {});
  }

  void _onMessage(String msg) {
    if (!mounted) return;
    if (msg.startsWith('state:')) {
      setState(() => _cam = msg.substring(6));
    } else if (msg.startsWith('capture')) {
      _onCapture(msg);
    } else if (_issueText.containsKey(msg)) {
      setState(() => _issue = msg);
    }
  }

  /// getUserMedia from the page lands here: camera only, only for the V-FIT origin,
  /// only if Android has granted the app the camera permission. Everything else is denied.
  Future<void> _onPermission(WebViewPermissionRequest req) async {
    final cameraOnly = req.types.length == 1 && req.types.contains(WebViewPermissionResourceType.camera);
    final current = await _controller?.currentUrl();
    if (!cameraOnly || _origin == null || !isSameOrigin(current, _origin)) return req.deny();
    if (!await _ensureCameraPermission()) return req.deny();
    return req.grant();
  }

  /// Android WebView can use the camera only if the app itself holds the permission.
  Future<bool> _ensureCameraPermission() async {
    final status = await Permission.camera.request();
    if (mounted) setState(() => _osDenied = !status.isGranted);
    return status.isGranted;
  }

  Future<void> _js(String code) async {
    try {
      await _controller?.runJavaScript(code);
    } catch (_) {/* page not ready / navigated away: the state messages tell the user */}
  }

  // ── Controls ────────────────────────────────────────────────────────────

  Future<void> _startCamera() async {
    HapticFeedback.selectionClick();
    // Ask natively first (clear Android dialog); the page's own request is then granted at once.
    if (!await _ensureCameraPermission()) {
      setState(() => _cam = 'denied');
      return;
    }
    await _js('window.vfit && window.vfit.start();');
  }

  void _selectColor(int i) {
    setState(() => _colorIndex = i);
    _js('window.vfit && window.vfit.setColor(${jsonEncode(p.colors[i].name)});');
  }

  void _selectSize(ClothingSize s) {
    setState(() => _size = s);
    _js('window.vfit && window.vfit.setSize(${jsonEncode(s.label)});');
  }

  Future<void> _onShutter() async {
    if (_countdown != null) {
      setState(() => _countdown = null); // tap again = cancel
      return;
    }
    if (_cam != 'active' || _capturing) return;
    for (var s = 3; s > 0; s--) {
      if (!mounted) return;
      setState(() => _countdown = s);
      HapticFeedback.selectionClick();
      await Future<void>.delayed(const Duration(seconds: 1));
      if (!mounted || _countdown == null) return; // cancelled
    }
    setState(() {
      _countdown = null;
      _capturing = true;
    });
    HapticFeedback.mediumImpact();
    _captureTimeout = Timer(const Duration(seconds: 8), () => _captureFailed());
    await _js('window.vfit ? window.vfit.capture() : VFitApp.postMessage("capture-failed");');
  }

  Future<void> _onCapture(String message) async {
    if (!_capturing) return; // only answers to our own shutter
    _captureTimeout?.cancel();
    final o = _origin;
    final bytes = decodeCapture(message);
    // Only accept captures from the V-FIT page itself.
    if (bytes == null || o == null || !isSameOrigin(await _controller?.currentUrl(), o)) {
      return _captureFailed();
    }
    if (!mounted) return;
    context.read<AppState>().addHistory(p.id);
    await Navigator.of(context).pushReplacement(MaterialPageRoute<void>(
      builder: (_) => TryOnResultScreen(
        bytes: bytes,
        product: p,
        colorName: p.colors[_colorIndex].name,
        size: _size,
      ),
    ));
  }

  void _captureFailed() {
    _captureTimeout?.cancel();
    if (!mounted) return;
    setState(() => _capturing = false);
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(const SnackBar(content: Text('Foto gagal diambil. Pastikan kamera menyala, lalu coba lagi.')));
  }

  void _openFallback2D() {
    Navigator.of(context).pushReplacement(MaterialPageRoute<void>(
      fullscreenDialog: true,
      builder: (_) => TryOnScreen(product: p, initialSize: _size, initialColorName: p.colors[_colorIndex].name),
    ));
  }

  // ── UI: Dark Navy + Silver, liquid glass ────────────────────────────────

  @override
  Widget build(BuildContext context) {
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: VColors.bg,
        body: SafeArea(
          child: Column(children: [
            _topBar(),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: VSpace.s2),
                child: _stage(),
              ),
            ),
            _controls(),
          ]),
        ),
      ),
    );
  }

  Widget _topBar() {
    final state = context.watch<AppState>();
    final entry = p.sizeChart.firstWhere((e) => e.size == _size, orElse: () => p.sizeChart.first);
    final fit = p.category == ProductCategory.accessory
        ? null
        : analyzeFit(garmentChestCm: entry.chest, bodyChestCm: state.measurements.chest);
    return Padding(
      padding: const EdgeInsets.fromLTRB(VSpace.s3, VSpace.s2, VSpace.s3, VSpace.s2),
      child: Row(children: [
        GlassIconButton(
          icon: Icons.arrow_back_rounded,
          label: 'Kembali',
          onPressed: () => Navigator.of(context).maybePop(),
        ),
        const SizedBox(width: VSpace.s3),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('VIRTUAL TRY-ON · 3D', style: VText.label(9)),
            Text(p.name,
                maxLines: 1, overflow: TextOverflow.ellipsis, style: VText.display(16, weight: FontWeight.w600)),
          ]),
        ),
        if (fit != null) FitChip(analysis: fit, size: _size),
      ]),
    );
  }

  Widget _stage() {
    final c = _controller;
    return ClipRRect(
      borderRadius: BorderRadius.circular(VRadius.xl),
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: VColors.bg,
          border: Border.all(color: VColors.glassBorder),
          borderRadius: BorderRadius.circular(VRadius.xl),
        ),
        child: _error != null
            ? _centerCard(
                icon: Icons.wifi_off_rounded,
                text: 'Gagal memuat try-on 3D.\n$_error',
                actions: [PrimaryButton(label: 'Pakai mode 2D', onPressed: _openFallback2D)],
              )
            : Stack(fit: StackFit.expand, children: [
                if (c != null) WebViewWidget(controller: c),
                ..._cameraOverlay(),
                if (_issue != null && _cam == 'active')
                  Positioned(
                    left: VSpace.s3,
                    right: VSpace.s3,
                    bottom: VSpace.s3,
                    child: GlassCard(
                      strong: true,
                      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                        Text(_issueText[_issue]!, style: VText.body(14)),
                        const SizedBox(height: VSpace.s3),
                        PrimaryButton(label: 'Pakai mode 2D', onPressed: _openFallback2D, height: 48),
                      ]),
                    ),
                  ),
                if (_countdown != null)
                  Center(child: Text('$_countdown', style: VText.display(120, weight: FontWeight.w800, color: Colors.white))),
              ]),
      ),
    );
  }

  /// Native replacements for the page's own start button, spinner and camera errors.
  List<Widget> _cameraOverlay() {
    if (_loading || _cam == null) {
      return [
        const ColoredBox(
          color: VColors.bg,
          child: Center(child: CircularProgressIndicator(color: VColors.accent)),
        ),
      ];
    }
    return switch (_cam) {
      'idle' => [
          _centerCard(
            icon: Icons.videocam_rounded,
            text: p.category == ProductCategory.accessory
                ? 'Nyalakan kamera depan. Hadapkan wajah ke kamera, kacamata 3D akan mengikuti kepalamu.'
                : 'Nyalakan kamera depan, lalu mundur sampai badan terlihat. Pakaian 3D akan mengikuti gerakanmu.',
            actions: [PrimaryButton(label: 'Nyalakan Kamera', icon: Icons.videocam_rounded, onPressed: _startCamera)],
          ),
        ],
      'requesting' => [
          _centerCard(
            icon: Icons.lock_open_rounded,
            text: 'Meminta izin kamera…',
            actions: const [Center(child: CircularProgressIndicator(color: VColors.accent))],
          ),
        ],
      'denied' => [
          _centerCard(
            icon: Icons.no_photography_rounded,
            text: _osDenied
                ? 'Izin kamera untuk V-FIT ditolak. Aktifkan di Pengaturan > Aplikasi > V-FIT > Izin, lalu coba lagi.'
                : 'Akses kamera ditolak. Coba lagi dan pilih "Izinkan".',
            actions: [
              PrimaryButton(label: 'Coba lagi', icon: Icons.refresh_rounded, onPressed: _startCamera),
              const SizedBox(height: VSpace.s2),
              const GhostButton(label: 'Buka Pengaturan', icon: Icons.settings_rounded, onPressed: openAppSettings),
              TextButton(onPressed: _openFallback2D, child: const Text('Pakai mode 2D')),
            ],
          ),
        ],
      'error' => [
          _centerCard(
            icon: Icons.videocam_off_rounded,
            text: 'Kamera tidak bisa diaktifkan. Tutup aplikasi lain yang sedang memakai kamera, lalu coba lagi.',
            actions: [
              PrimaryButton(label: 'Coba lagi', icon: Icons.refresh_rounded, onPressed: _startCamera),
              TextButton(onPressed: _openFallback2D, child: const Text('Pakai mode 2D')),
            ],
          ),
        ],
      _ => const [],
    };
  }

  Widget _centerCard({required IconData icon, required String text, required List<Widget> actions}) => Center(
        child: Padding(
          padding: const EdgeInsets.all(VSpace.s5),
          child: GlassCard(
            strong: true,
            padding: const EdgeInsets.all(VSpace.s5),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Icon(icon, size: 40, color: VColors.accent),
              const SizedBox(height: VSpace.s3),
              Text(text, textAlign: TextAlign.center, style: VText.body(14, color: VColors.textSecondary, height: 1.5)),
              const SizedBox(height: VSpace.s4),
              ...actions,
            ]),
          ),
        ),
      );

  Widget _controls() => Container(
        margin: const EdgeInsets.fromLTRB(VSpace.s2, VSpace.s2, VSpace.s2, VSpace.s2),
        padding: const EdgeInsets.fromLTRB(VSpace.s4, VSpace.s3, VSpace.s4, VSpace.s3),
        decoration: BoxDecoration(
          gradient: VColors.glassStrong,
          borderRadius: BorderRadius.circular(VRadius.xl),
          border: Border.all(color: VColors.glassBorder),
        ),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          if (p.colors.length > 1)
            _row('Warna', [
              for (var i = 0; i < p.colors.length; i++)
                ColorDot(
                  color: p.colors[i].color,
                  name: p.colors[i].name,
                  selected: i == _colorIndex,
                  onTap: () => _selectColor(i),
                ),
            ]),
          _row('Ukuran', [
            for (final s in p.sizes)
              Padding(
                padding: const EdgeInsets.only(right: VSpace.s2),
                child: VChoiceChip(label: s.label, minWidth: 48, selected: s == _size, onSelected: () => _selectSize(s)),
              ),
          ]),
          const SizedBox(height: VSpace.s2),
          Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            _sideButton(Icons.view_in_ar_outlined, 'Mode 2D', _openFallback2D),
            TryOnShutter(
              enabled: _cam == 'active' && !_capturing,
              counting: _countdown != null,
              onTap: _onShutter,
            ),
            SizedBox(
              width: 72,
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                const Icon(Icons.timer_3_rounded, color: VColors.textSecondary),
                Text(_capturing ? 'Memproses…' : 'Timer 3s', style: VText.body(10, color: VColors.textSecondary)),
              ]),
            ),
          ]),
        ]),
      );

  Widget _row(String label, List<Widget> children) => SizedBox(
        height: 52,
        child: Row(children: [
          SizedBox(width: 56, child: Text(label.toUpperCase(), style: VText.label(9))),
          Expanded(child: ListView(scrollDirection: Axis.horizontal, children: children)),
        ]),
      );

  Widget _sideButton(IconData icon, String label, VoidCallback onPressed) => SizedBox(
        width: 72,
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          GlassIconButton(icon: icon, label: label, onPressed: onPressed),
          Text(label, style: VText.body(10, color: VColors.textSecondary)),
        ]),
      );
}
