import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;

/// Flutter web (Chrome) has no WebView: show the page in an iframe instead.
Widget? webIframe(Uri url) => HtmlElementView.fromTagName(
      key: ValueKey(url),
      tagName: 'iframe',
      onElementCreated: (e) {
        final f = e as web.HTMLIFrameElement;
        f.src = url.toString();
        f.style
          ..border = '0'
          ..width = '100%'
          ..height = '100%';
      },
    );
