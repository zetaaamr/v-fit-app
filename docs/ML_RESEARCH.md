# V-FIT — Riset ML & Dataset untuk Virtual Try-On (Webcam)

## 1. Dua pendekatan try-on

| | A. Real-time overlay (dipakai sekarang) | B. Generative / warping try-on |
|---|---|---|
| Cara kerja | Webcam → deteksi 33 titik tubuh (pose) → pakaian digambar mengikuti bahu/pinggul/lutut | Model deep learning menghasilkan gambar orang yang memakai baju (diffusion/GAN) |
| Kecepatan | Real-time (30+ FPS di browser) | Detik per gambar, butuh GPU server |
| Realisme | Sedang (2D overlay, mirip filter TikTok) | Sangat tinggi |
| Dataset dipakai untuk | Melatih model pose (sudah dilatih oleh Google, tidak perlu train ulang) | Melatih model try-on (VITON-HD, DressCode) |
| Cocok untuk | "Live mirror" lewat kamera | Foto hasil akhir yang realistis |

Chat temanmu ("kayak pakai filter TikTok, realtime") = pendekatan **A**. Ide "generate image" = pendekatan **B**.

## 2. Model yang dipakai sekarang

**MediaPipe PoseLandmarker (BlazePose GHUM)** lewat `@mediapipe/tasks-vision`
- Output: 33 landmark 3D tubuh (bahu, siku, pergelangan, pinggul, lutut, pergelangan kaki, dll).
- Berjalan di browser (WASM + WebGL), tanpa server, video tidak dikirim ke mana pun.
- Data latih (menurut dokumentasi publik Google): sekitar 115 ribu gambar, terdiri dari ±30 ribu gambar AR di kondisi nyata dan ±85 ribu gambar pose fitness. Supervisi kedalaman 3D memakai model tubuh statistik GHUM. Dataset ini **tidak dirilis publik**, tetapi **model hasil latihnya gratis dipakai** (lisensi Apache 2.0). Kamu tidak perlu menyediakan dataset untuk pendekatan A.

Alternatif sejenis: MoveNet (dilatih dari COCO Keypoints + data internal Google). Kami memakainya di percobaan pertama, tetapi package `@tensorflow-models/pose-detection` gagal di-bundle Next.js 16 (Turbopack) karena dependensi `@mediapipe/pose` tidak punya ESM export.

## 3. Dataset publik untuk try-on yang lebih realistis (pendekatan B)

| Dataset | Isi | Catatan |
|---|---|---|
| **VITON-HD** | ±13.7 ribu pasang (foto orang + baju), 1024×768, baju atasan wanita | Benchmark utama try-on resolusi tinggi. Lisensi riset/non-komersial |
| **Dress Code** | ±53.7 ribu pasang, 3 kategori: atasan, bawahan, dress; 1024×768 | Cocok untuk katalog V-FIT (top / bottom / dress). Perlu mengajukan akses |
| **DeepFashion** (In-shop Clothes, Category & Attribute) | Ratusan ribu foto pakaian dengan landmark & atribut | Bagus untuk klasifikasi / retrieval / pra-latih |
| **LIP / ATR / CIHP** (human parsing) | Foto orang dengan label segmentasi bagian pakaian | Untuk memisahkan area baju, tangan, rambut |
| **COCO Keypoints / MPII** | Foto orang dengan label sendi | Dasar model pose |

Catatan penting: sebagian besar dataset try-on berlisensi **riset/non-komersial**. Cek lisensi sebelum dipakai di produk komersial.

Model open-source yang dilatih dari dataset di atas (butuh GPU, bukan real-time): IDM-VTON, OOTDiffusion, CatVTON. Jika nanti V-FIT ingin tombol "Generate hasil realistis", jalankan model ini di backend (Phase 4 di `PROJECT_SPEC.md`), sementara webcam live tetap memakai pendekatan A.

## 4. Peningkatan berikutnya untuk pendekatan A

1. **Aset pakaian PNG transparan.** Saat ini pakaian digambar prosedural (bentuk + warna). Ganti dengan foto produk yang di-cutout (misal dengan `rembg`) lalu di-warp mengikuti bahu/pinggul.
2. **Segmentasi orang** (MediaPipe Image Segmenter) agar lengan/tangan bisa tampil di depan baju (oklusi).
3. **Rekomendasi ukuran dari kamera**: pakai jarak antar-landmark (lebar bahu, panjang torso) dikalibrasi dengan tinggi badan dari profil → masukkan ke `lib/size`.
4. Smoothing lebih halus (One-Euro filter) dan dukungan multi-lapis (atasan + bawahan sekaligus).

## 5. Setup lokal

```bash
npm install        # otomatis menjalankan scripts/setup-ml.mjs
npm run setup:ml   # jalankan manual jika download model gagal
npm run dev
```

Setup menyalin runtime WASM ke `public/mediapipe/wasm` dan mengunduh `pose_landmarker_lite.task` (±6 MB) ke `public/models`. Keduanya di-host lokal sehingga tidak bergantung CDN.



---

## 6. Update: pipeline 3D (depan / kiri / kanan / belakang)

Filter 2D tidak bisa menampilkan sisi samping dan belakang. Sekarang pakaian adalah **mesh 3D** (three.js) yang diputar mengikuti orientasi tubuh.

```
Webcam → MediaPipe PoseLandmarker (33 landmark + kedalaman relatif)
       → PoseSolver: posisi, skala, roll, YAW (dari selisih kedalaman bahu kiri/kanan), sendi lengan & kaki
       → GarmentRig: mesh 3D (badan, lengan, kaki, kerah, saku, kancing, jahitan belakang)
       → render WebGL transparan → digabung dengan video (mirror)
```

- `yaw = 0` menampilkan baju tampak depan, ±90° menampilkan samping, 180° menampilkan belakang.
- Tampak depan dan belakang berbeda (kerah, lapel, kancing di depan; jahitan tengah di belakang).
- Mesh yang sama dipakai sebagai viewer 3D yang bisa diputar di product card, halaman detail, dan panel try-on.
- Kode: `src/lib/tryon3d/*` dan `src/components/product/Garment3DViewer.tsx`.

### Dataset yang bisa dipakai untuk naik level (semua riset / non-komersial, cek lisensi)

| Kebutuhan | Dataset | Catatan |
|---|---|---|
| Try-on dari banyak sudut pandang | **MPV** (multi-pose try-on), **MVG / MV-VTON** | Orang yang sama dengan pose/sudut berbeda; untuk model generatif di server |
| Mesh pakaian 3D asli | **DeepFashion3D** (±2 ribu garmen 3D, 10 kategori) | Bisa dijadikan template bentuk; bukan siap pakai di web |
| Pakaian terdrap di tubuh bergerak | **CLOTH3D** (simulasi 3D sintetis skala besar) | Untuk melatih model draping / neural skinning |
| Pakaian nyata 4D | **4D-DRESS** (scan 3D bertekstur + label per vertex + SMPL-X) | Ideal untuk belajar bentuk baju nyata dari berbagai sudut |
| Variasi ukuran | **SIZER** (scan pakaian per ukuran + SMPL) | Cocok untuk rekomendasi ukuran visual |
| Pola jahit parametrik | **GarmentCodeData** / **GarmentCode** (kode MIT) | Menghasilkan garmen 3D dari parameter ukuran; paling dekat dengan pendekatan "mesh parametrik" kami |

Jalur peningkatan realistis:
1. Ganti mesh prosedural dengan **GLB** hasil GarmentCode / scan produk asli, lalu skin ke 33 landmark.
2. Tambah **segmentasi orang** agar tangan/rambut bisa menutupi baju (oklusi).
3. Untuk foto hasil akhir yang fotorealistis: model diffusion (IDM-VTON, OOTDiffusion, CatVTON) di backend GPU, dilatih dari VITON-HD / Dress Code / MPV.
