# V-FIT Mobile (Flutter)

Aplikasi belanja fashion dengan **model 3D**, **virtual try-on kamera**, **Smart Sizing**, akun multi-peran
(Pelanggan & Admin), dan **Lab Hitung** berisi 11 fitur matematika/logika (penilaian SC3).

## Menjalankan
```bash
bash setup_platform.sh   # buat android/ios, izin kamera, splash native & ikon (sekali saja)
flutter run
flutter test             # 65+ uji unit
```
Butuh Flutter ≥ 3.27. Font memakai `google_fonts` (unduh saat pertama kali online; jika offline otomatis memakai font sistem).

## Akun demo
| Peran | Email | Kata sandi |
|---|---|---|
| Admin | admin@vfit.id | Admin#123 |
| Pelanggan | demo@vfit.id | Demo#123 |

## Fitur
- **Splash screen** animasi + splash native, **onboarding "Mulai"** (sekali), **login/registrasi** (validasi, kekuatan sandi, hash SHA-256 + salt, kunci 30 dtk setelah 5× gagal).
- **3D**: mesin renderer sendiri (`lib/three_d`) — model dibangkitkan dari size chart produk, tanpa file `.glb`/plugin. Ada di beranda, detail produk, splash, login, dan overlay try-on.
- **Try-on kamera**: pratinjau rasio benar, foto potret, mirror kamera depan, siluet panduan, timer 3/5 dtk, flash, galeri, skala pakaian dari ukuran badan, chip analisis fit.
- **Keranjang & checkout**: diskon bertingkat, voucher (VFIT10, HEMAT50, NEWUSER), PPN 11%, ongkir, stok.
- **Admin**: dashboard analitik (mean/median/σ/outlier, tren regresi, prakiraan 7 hari), kelola diskon & stok, kelola pengguna.

## Lab Hitung (SC3, 11 aktivitas)
1 Rekomendasi ukuran · 2 BMI & berat ideal · 3 Bentuk tubuh · 4 Kalori (BMR/TDEE) · 5 Konversi ukuran ·
6 Kalkulator harga · 7 Cicilan flat vs anuitas · 8 Mix & Match (kombinatorika) · 9 Kebutuhan kain (geometri) ·
10 Statistik & regresi linier · 11 Transformasi 3D (matriks rotasi).
Seluruh rumus ada di `lib/math/` (Dart murni) dan diuji di `test/`.

## Struktur
`lib/math` logika hitung · `lib/three_d` mesin 3D · `lib/services` auth/toko/analitik · `lib/state` Provider ·
`lib/screens` UI (`lab/`, `admin/`) · `test/` uji unit.

## Catatan
- Data lokal (shared_preferences); pembayaran hanya simulasi. Untuk produksi, autentikasi harus di server (Argon2/bcrypt).
- Jika punya model `.glb` asli, bisa dipasang via `model_viewer_plus`; mesin parametrik tetap berfungsi sebagai cadangan.
