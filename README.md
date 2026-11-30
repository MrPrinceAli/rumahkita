# Griya Aksa

**Satu kejadian, satu cluster siaga.** Simulasi pusat komando keamanan perumahan cluster (BTN Housingpreneur Batch 3). Semua data fiktif.

## Jalankan
```bash
npm run static          # tanpa server: http://localhost:8080 (AI & BMKG mode Putar ulang)
npm run server            # vercel dev: http://localhost:3000 (butuh .env.local + login Vercel CLI)
npm test                # uji mesin + functions
```

## Deploy gratis
GitLab → Vercel (Add New Project → import dari GitLab, Framework: Other). `vercel.json` sudah mengatur folder `public` dan rute `/api`. Isi variabel sesuai `.env.example`. Langkah lengkap ada di `PRD.md` §15.

## Dokumen
- `PRD.md`: spesifikasi produk & teknis, status fitur, rencana kerja
- `CLAUDE.md`: panduan untuk Claude Code

Halaman depan ada di `/` (landing page); dashboard simulasinya di `/app` (tanpa `.html` — `vercel.json` memakai `cleanUrls`, dan `tools/static.cjs` menirukannya saat pengembangan).

## Deteksi CCTV (panel Kamera)
Panel **Kamera** di dashboard (panel kiri → *Buka panel Kamera*) memutar klip video dari
`public/media/cctv/` secara berulang. Setiap rumah punya lima kamera (halaman depan, ruang tamu,
ruang keluarga, dapur, kamar tidur) dan videonya hanya untuk pemilik rumah itu; kamera area umum
untuk satpam & pengurus. Pilih lokasi → kamera → kejadian (bawaan: *Normal*). Klip dibaca dengan dua cara:

- **YOLO di browser.** Ultralytics YOLO26 nano (objek) dan YOLO26 nano-pose (orang jatuh)
  dihitung di browser pengunjung lewat onnxruntime-web (WebGPU, cadangan WASM) di Web Worker.
  Frame tidak dikirim ke mana pun untuk langkah ini. Aturannya ada di `public/js/10_cctv_detect.js`
  (`CCTVR`) dan diuji di `tests/cctv.test.cjs`.
- **Astra lewat `/api/ai`.** Satu frame tiap 30 detik per kamera aktif (task `cctv_scan`) untuk
  api, asap, banjir, hewan liar, dan orang jatuh; satu frame lagi setiap kali aturan YOLO memicu,
  untuk penjelasan. Mode Putar ulang tidak memanggil API.

### Membuat ulang model
Model ONNX (`public/models/yolo26n.onnx`, `public/models/yolo26n-pose.onnx`) sudah ikut repo.
Mesin `onnxruntime-web` 1.22.0 (MIT) disalin ke `public/vendor/ort/`, jadi panel Kamera jalan tanpa internet;
CDN jsDelivr hanya cadangan. Untuk mencoba mode cadangan tanpa WebGPU di laptop presentasi: buka `/app?wasm=1`.
Untuk mengekspor ulang (butuh Python 3 dan internet; lingkungan Python dibuat di `.venv-yolo/`,
tidak ikut git):
```bash
bash scripts/export-models.sh
```
Skrip memasang `ultralytics`, mengunduh bobot `yolo26n.pt` dan `yolo26n-pose.pt`, lalu mengekspornya
ke ONNX dengan `imgsz=640`.

### Klip
Normal per kamera (`depan`, `tamu`, `keluarga`, `dapur`, `tidur`, `jalan`) dan kejadian (`maling`, `ular_halaman`, `penyusup`, `lewat`, `api_dapur`, `jatuh_dapur`, `jatuh`, `kebakaran`, `banjir`, `hewan_liar`) (`.mp4`, 640×360, tanpa suara). Asal tiap klip di `public/media/cctv/KREDIT.md`.
Asal tiap klip dicatat di `public/media/cctv/KREDIT.md`. Klip `maling` dan `jatuh` memakai tokoh 3D
hasil render, bukan orang sungguhan. Klip pengganti harus rekaman sendiri yang fiktif dan disetujui
semua orang di dalamnya.

### Lisensi YOLO (AGPL-3.0)
Ultralytics YOLO, termasuk bobot YOLO26 dan berkas ONNX hasil ekspornya, berlisensi
**AGPL-3.0**. Karena model ini disajikan ke pengunjung lewat situs, AGPL mewajibkan kode sumber
seluruh aplikasi yang memakainya tersedia untuk pengguna dengan lisensi yang sesuai AGPL.
Karena itu repo ini berlisensi **AGPL-3.0** (berkas `LICENSE`), dan repo GitLab harus dibuat **publik** saat di-push. Kalau repo harus tetap privat atau
dipakai komersial, diperlukan lisensi Enterprise dari Ultralytics, atau model diganti dengan yang
berlisensi longgar. Catatan ini bukan nasihat hukum.
