import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../core/theme.dart';
import '../screens/web_try_on_screen.dart' show isSameOrigin, trustedOrigin, vfitWebUrl;
import 'web_iframe_stub.dart' if (dart.library.js_interop) 'web_iframe_web.dart';

/// The product's real 3D model from the V-FIT website (`/viewer`, same dataset models as
/// the try-on). [fallback] (the built-in Flutter model) shows while it loads, and stays
/// when the website cannot be reached. In Chrome (Flutter web) the page shows in an iframe.
class WebModelView extends StatefulWidget {
  const WebModelView({
    super.key,
    required this.productId,
    required this.colorName,
    required this.fallback,
    this.interactive = true,
  });

  final String productId;
  final String colorName;
  final Widget fallback;

  /// false: touches pass through (e.g. to a PageView), the model only auto-rotates.
  final bool interactive;

  @override
  State<WebModelView> createState() => _WebModelViewState();
}

class _WebModelViewState extends State<WebModelView> {
  final Uri? _origin = trustedOrigin(vfitWebUrl);
  WebViewController? _controller;
  bool _ready = false;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    final o = _origin;
    // No WebView implementation (other platforms, widget tests): keep the built-in model.
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android || o == null || WebViewPlatform.instance == null) {
      return;
    }
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(VColors.bg)
      ..addJavaScriptChannel('VFitApp', onMessageReceived: (m) {
        if (m.message == 'viewer:ready' && mounted) setState(() => _ready = true);
      })
      ..setNavigationDelegate(NavigationDelegate(
        onNavigationRequest: (req) => isSameOrigin(req.url, o) && Uri.parse(req.url).path == '/viewer'
            ? NavigationDecision.navigate
            : NavigationDecision.prevent,
        onHttpError: (e) {
          if (e.request?.uri.path == '/viewer' && mounted) setState(() => _failed = true);
        },
        onWebResourceError: (e) {
          if ((e.isForMainFrame ?? true) && mounted) setState(() => _failed = true);
        },
      ))
      ..loadRequest(_url(o));
  }

  Uri _url(Uri origin) => origin.replace(path: '/viewer', queryParameters: {
        'product': widget.productId,
        'color': widget.colorName,
        'app': '1',
      });

  @override
  void didUpdateWidget(WebModelView old) {
    super.didUpdateWidget(old);
    final c = _controller, o = _origin;
    if (c == null || o == null) return;
    if (old.productId != widget.productId) {
      setState(() => _ready = false);
      c.loadRequest(_url(o));
    } else if (old.colorName != widget.colorName) {
      c.runJavaScript('window.vfitView && window.vfitView.setColor(${jsonEncode(widget.colorName)});');
    }
  }

  @override
  Widget build(BuildContext context) {
    final o = _origin;
    if (kIsWeb && o != null) {
      // Chrome: iframe, no channel back, so no placeholder swap; a colour change reloads it.
      final frame = webIframe(_url(o));
      if (frame != null) return IgnorePointer(ignoring: !widget.interactive, child: frame);
    }
    final c = _controller;
    if (c == null || _failed) return widget.fallback;
    return Stack(fit: StackFit.expand, children: [
      // Loads underneath while the built-in model is shown, then takes over.
      Opacity(
        opacity: _ready ? 1 : 0,
        child: IgnorePointer(ignoring: !widget.interactive || !_ready, child: WebViewWidget(controller: c)),
      ),
      if (!_ready) widget.fallback,
    ]);
  }
}
