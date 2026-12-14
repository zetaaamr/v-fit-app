import 'dart:convert';


import 'package:flutter_test/flutter_test.dart';
import 'package:v_fit_mobile/screens/web_try_on_screen.dart';

void main() {
  test('trustedOrigin: HTTPS always, http only localhost in debug', () {
    expect(trustedOrigin('https://vfit.example', debug: false).toString(), 'https://vfit.example');
    expect(trustedOrigin('http://localhost:3000', debug: true).toString(), 'http://localhost:3000');
    expect(trustedOrigin('http://localhost:3000', debug: false), isNull);
    expect(trustedOrigin('http://192.168.1.5:3000', debug: true), isNull);
    expect(trustedOrigin('https://vfit.example/sub', debug: false), isNull);
    expect(trustedOrigin('javascript:alert(1)', debug: true), isNull);
  });

  test('buildTryOnUri encodes params', () {
    final u = buildTryOnUri(Uri.parse('https://vfit.example'), 'dress-001', size: 'M', color: 'Wine & Red');
    expect(u.path, '/try-on');
    expect(u.queryParameters, {'product': 'dress-001', 'size': 'M', 'color': 'Wine & Red', 'app': '1'});
    expect(u.toString(), contains('color=Wine+%26+Red'));
  });

  test('isSameOrigin rejects lookalikes and other ports', () {
    final o = Uri.parse('https://vfit.example');
    expect(isSameOrigin('https://vfit.example/try-on?x=1', o), isTrue);
    expect(isSameOrigin('https://vfit.example:443/try-on', o), isTrue);
    expect(isSameOrigin('https://vfit.example.evil.com/', o), isFalse);
    expect(isSameOrigin('http://vfit.example/', o), isFalse);
    expect(isSameOrigin('https://vfit.example:8443/', o), isFalse);
    expect(isSameOrigin('data:text/html,x', o), isFalse);
    expect(isSameOrigin(null, o), isFalse);
  });

  test('decodeCapture accepts only PNG data URLs', () {
    final png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3];
    expect(decodeCapture('capture:data:image/png;base64,${base64Encode(png)}'), png);
    expect(decodeCapture('capture:data:image/png;base64,${base64Encode([1, 2, 3])}'), isNull);
    expect(decodeCapture('capture:data:text/html;base64,${base64Encode(png)}'), isNull);
    expect(decodeCapture('capture:data:image/png;base64,@@not-base64@@'), isNull);
    expect(decodeCapture('capture:none'), isNull);
  });
}
