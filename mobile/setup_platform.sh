#!/usr/bin/env bash
# Membuat folder android/ dan ios/ lalu menambahkan izin kamera & galeri.
# Jalankan SEKALI dari folder proyek ini:  bash setup_platform.sh
set -euo pipefail

if ! command -v flutter >/dev/null 2>&1; then
  echo "Flutter belum terpasang. Lihat https://docs.flutter.dev/get-started/install" >&2
  exit 1
fi

# 1. Buat file platform (tidak menimpa lib/ dan pubspec.yaml yang sudah ada)
flutter create --project-name v_fit_mobile --org id.vfit --platforms=android,ios .

# 2. Android: izin kamera
MANIFEST=android/app/src/main/AndroidManifest.xml
if ! grep -q "android.permission.CAMERA" "$MANIFEST"; then
  sed -i.bak 's#<application#<uses-permission android:name="android.permission.CAMERA"/>\n    <uses-feature android:name="android.hardware.camera" android:required="false"/>\n    <application#' "$MANIFEST"
  rm -f "$MANIFEST.bak"
fi
# camera plugin butuh minSdk 21+ (default Flutter modern sudah 21+); Android: nama aplikasi
sed -i.bak 's#android:label="[^"]*"#android:label="V-FIT"#' "$MANIFEST" && rm -f "$MANIFEST.bak"

# 3. iOS: deskripsi izin + nama aplikasi (butuh python3; kalau tidak ada, lihat README)
PLIST=ios/Runner/Info.plist
if command -v python3 >/dev/null 2>&1; then
python3 - "$PLIST" <<'PY'
import re, sys
path = sys.argv[1]
s = open(path, encoding="utf-8").read()
entries = {
    "NSCameraUsageDescription": "V-FIT memakai kamera untuk mencoba pakaian secara virtual.",
    "NSPhotoLibraryUsageDescription": "V-FIT membutuhkan akses galeri agar kamu bisa memilih foto untuk try-on.",
    "CFBundleDisplayName": "V-FIT",
}
for key, text in entries.items():
    pat = re.compile(r"(<key>%s</key>\s*<string>)[^<]*(</string>)" % re.escape(key))
    if pat.search(s):
        s = pat.sub(lambda m: m.group(1) + text + m.group(2), s)
    else:
        idx = s.rindex("</dict>")
        s = s[:idx] + "\t<key>%s</key>\n\t<string>%s</string>\n" % (key, text) + s[idx:]
open(path, "w", encoding="utf-8").write(s)
PY
else
  echo "python3 tidak ditemukan: tambahkan NSCameraUsageDescription & NSPhotoLibraryUsageDescription ke ios/Runner/Info.plist secara manual." >&2
fi

flutter pub get

# 4. Splash screen native + ikon aplikasi
dart run flutter_native_splash:create
dart run flutter_launcher_icons

echo
echo "Selesai. Jalankan: flutter run"
