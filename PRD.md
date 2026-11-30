# PRD — RumahKita

**Satu kejadian, satu cluster siaga.**
Simulasi web pusat komando keamanan untuk perumahan cluster. Dibuat untuk BTN Housingpreneur Batch 3 (Business Ideation, jalur Umum, kategori Housing Innovation).

| | |
|---|---|
| Versi dokumen | 1.1 (29 Nov 2026): + deteksi CCTV di browser (F-33). Mandiri: cukup file ini untuk membangun dari nol |
| Batas daftar lomba | 30 Nov 2026 |
| Bentuk | Simulasi web. Tanpa perangkat keras. **Semua data fiktif.** |
| Model AI | Lapisan AI bernama **Astra**, dijalankan lewat Lucif (format OpenAI-compatible). Model yang dipakai diatur lewat `AI_MODEL`. Per 26 Nov 2026 paket Lucif yang dipegang hanya membuka `claude-lucif-flash` dan `lucif-flash`; `gpt-6.2-astra` **tidak tersedia** (`LX-400-PLAN`). Keduanya sudah diuji dan bisa membaca gambar |
| Hosting | Vercel Hobby (gratis) + satu Vercel Function, repo di GitLab |

---

## 0. Panduan untuk Claude Code

- Bangun mengikuti **Urutan kerja (§22)**. Setiap milestone harus lulus ujinya sebelum lanjut.
- **Aturan keras:**
  - Semua data fiktif. Tanpa nama, alamat, telepon, atau foto orang sungguhan. Label "DATA FIKTIF · SIMULASI" selalu terlihat.
  - API key, token, dan URL rahasia **tidak boleh** ada di folder `public/`. Rahasia hanya ada di Environment Variables Vercel atau `.env.local`.
  - AI hanya menjelaskan. Skor dan aksi dihitung oleh **aturan** (deterministik). Tindakan berisiko (Siaga 3, panggil polisi/damkar/ambulans) selalu lewat konfirmasi manusia. Kunci gerbang saat maling berjalan otomatis di Siaga 2 dan **hanya satpam** yang bisa membukanya.
  - Saat maling, semua rumah yang sedang kosong **langsung** dikunci otomatis sejak sinyal pertama. Rumah berpenghuni **tidak pernah** dikunci otomatis. Seluruh warga menerima alert, dan setiap pemilik (rumah kosong maupun berpenghuni) memilih di HP: tetap kunci atau buka, kunci atau biarkan. Saat kebakaran dan gempa kunci dilepas; kebakaran, banjir, dan gempa membuka gerbang.
  - **Semua rumah punya perlindungan yang sama.** Jangan membuat paket berbayar atau fitur keselamatan khusus sebagian rumah.
  - Privasi:
    - Foto kamera rumah hanya untuk AI dan pemilik rumah itu.
    - Tanpa pengenalan wajah.
    - Darurat medis tanpa nama penyakit.
  - Jangan menulis klaim akurasi atau "patuh UU PDP". Gempa = respons cepat, bukan prediksi.
  - Teks UI dalam bahasa yang awam, dalam dua bahasa: Inggris (bawaan untuk pengunjung)
    dan Bahasa Indonesia. Juri lomba memakai Indonesia, pengunjung umum memakai Inggris,
    jadi keduanya harus setara isinya. Lihat §10.1.
  - Hanya layanan gratis. Kalau butuh layanan baru, catat alasannya di §13.
- **Teknologi:**
  - Tanpa framework dan tanpa langkah build.
  - Frontend berupa HTML + CSS + JavaScript biasa (skrip klasik berurutan, scope global) agar bisa dibuka langsung dan diuji di Node.
  - Peta digambar di `<canvas>`.
- **Selesai** berarti: `npm test` lulus, tidak ada galat di konsol Chrome, dan dua cerita utama (§4) berjalan dari awal sampai akhir.

## 1. Ringkasan

Produk keamanan rumah saat ini bekerja **per rumah**. Kalau maling masuk ke rumah A, tetangga dan satpam sering baru tahu belakangan. RumahKita menghubungkan semua rumah dalam satu cluster:

1. Sensor di satu rumah mendeteksi kejadian.
2. Sistem menilai bahayanya. **Astra 6.2** membaca foto kamera luar dan menjelaskannya dengan bahasa awam.
3. Rumah sekitar ikut siaga, gerbang bereaksi, dan notifikasi masuk ke HP.
4. **Manusia memutuskan** tindakan berisiko, dengan urutan satpam → pengurus → pemilik.
5. Kejadian ditutup dan tercatat.

Video kamera tidak pernah keluar dari rumah. Yang keluar hanya teks alert.

## 2. Konteks lomba

- Yang dinilai adalah **deck maksimal 7 slide**. Demo web adalah penguat, terutama untuk Orisinalitas & Kesiapan Wujud.
- Bobot penilaian: Relevansi 15%, Orisinalitas & Kesiapan Wujud 25%, Dampak 25%, Skalabilitas 20%, Kelayakan Bisnis 15%.
- Tema "Elevate Beyond Your Limit" dengan pilar Sustainability, Technology, dan Access.
- Batasan proyek:
  - Gratis.
  - Tanpa perangkat keras.
  - Tanpa data pribadi nyata.
  - Tanpa data atau aset kantor pemilik proyek.

## 3. Pengguna

| Peran | Kebutuhan |
|---|---|
| Satpam | Tahu cepat, tahu lokasi, tahu harus berbuat apa |
| Pengurus cluster | Ringkasan, eskalasi, mengatur ambang |
| Pemilik / penghuni | Tahu rumahnya aman, bisa bertindak dari HP |
| Keluarga / kontak darurat | Kabar saat darurat medis |
| Developer & BTN | Nilai tambah perumahan (§23) |

## 4. Cerita utama (pitch & demo)

Saat presentasi, cukup **dua cerita**. Kejadian lain hanya disebut.

1. **Maling di Blok A No. 3.**
   - Kamera luar menangkap orang di halaman belakang, lalu Astra menjelaskan: "orang tak dikenal, bergerak ke jendela".
   - Skor naik, tetangga siaga, gerbang ditutup & dikunci (hanya satpam yang membuka), rumah kosong langsung dikunci otomatis sejak sinyal pertama, dan seluruh warga menerima alert berisi pilihan kunci atau buka.
   - Satpam memverifikasi lalu bergerak ke lokasi. Kalau satpam tidak merespons, kasus naik ke pengurus.
2. **Banjir.**
   - Prakiraan hujan BMKG, sensor air saluran, dan CCTV jalan dengan **patok warna** dibaca bersama.
   - Astra membaca patok: "air sudah di batas KUNING".
   - Peta kontur menunjukkan **zona rendah di barat** tergenang lebih dulu, sedangkan **zona tinggi di timur** tetap kering.
   - Gerbang dibuka dan warga berjalan ke titik kumpul.

Disebut saja: kebakaran, gempa, cuaca ekstrem, darurat medis, alarm palsu, sensor mati, dan internet putus.

## 5. Prinsip produk (tidak boleh dilanggar)

1. **AI menyarankan, manusia memutuskan.**
2. **Keselamatan jiwa di atas keamanan properti.** Saat kebakaran, gempa, atau banjir, gerbang dibuka (kebakaran & gempa juga melepas kunci pintu), walaupun maling sedang menguncinya.
3. **Rumah berpenghuni tidak pernah dikunci otomatis.** Kunci otomatis hanya untuk rumah kosong saat maling, langsung pada sinyal pertama. Setiap pemilik, termasuk yang sedang di rumah, diberi pilihan di HP untuk mengunci atau membuka, dan selalu bisa membuka kuncinya.
4. **Privasi sejak rancangan** (§12).
5. **Perlindungan setara.** Semua rumah mendapat perlindungan yang sama, dan biayanya ditanggung bersama seperti satpam dan lampu jalan.
6. **Jujur.** Data fiktif diberi label, gempa dijelaskan sebagai respons, dan tidak ada klaim akurasi.
7. **Tetap jalan saat gagal.** Kalau internet putus, alarm lokal dan aturan tetap berjalan. Kalau AI gagal, sistem memakai hasil rekaman yang diberi label.

## 6. Lingkup fitur

P0 wajib untuk demo, P1 penguat, P2 roadmap (hanya disebut di slide).

Status per 29 Nov 2026: ✅ selesai & teruji · 🚧 belum dikerjakan.

| ID | Fitur | Prioritas | Status |
|---|---|---|---|
| F-01 | Peta cluster isometrik 2.5D: putar ±45°, zoom, tampilan atas, tur, ikuti insiden | P0 | ✅ |
| F-02 | Tata letak cluster modern, 40 rumah (§9) | P0 | ✅ |
| F-03 | Kontur & zona banjir (§9) dengan sakelar "Kontur" | P0 | ✅ |
| F-04 | Fasilitas umum + warga NPC (§9) | P0 | ✅ |
| F-05 | Kontrol simulasi: rumah target, 8 skenario, gangguan sistem, kecepatan 1×/2×/4×, jeda, reset | P0 | ✅ |
| F-06 | Siaga satu cluster: tetangga waspada + gelombang siaga di peta | P0 | ✅ |
| F-07 | Skor risiko berbasis aturan + ambang (§8) | P0 | ✅ |
| F-08 | Verifikasi manusia + eskalasi otomatis (satpam → pengurus → pemilik) | P0 | ✅ |
| F-09 | Gerbang: terbuka / ditahan / terkunci; kunci karena maling tidak lepas sendiri, hanya satpam yang membuka (pengingat ke satpam) | P0 | ✅ |
| F-10 | Tiga peran (satpam / pengurus / pemilik A3) dan hak akses (§11). Peran dipilih lewat akun demo di `/masuk` (F-34), bukan saklar di kepala dashboard | P0 | ✅ |
| F-11 | Panel rumah: Ringkas, Penghuni, Sensor, Kamera | P0 | ✅ |
| F-12 | Kamera luar + Astra 6.2, mode Putar ulang / Langsung (§16) | P0 | ✅ |
| F-13 | Banjir: hujan BMKG + sensor air + CCTV jalan dengan patok warna | P0 | ✅ |
| F-14 | HP warga: daftar notifikasi, "kunci pintu saya", "saya baik-baik saja" | P0 | ✅ |
| F-15 | Kebakaran: asap **dan** panas, lalu kunci pintu & gerbang dibuka otomatis | P0 | ✅ |
| F-16 | Gempa: sensor getar multi-titik + info gempa BMKG, evakuasi | P1 | ✅ |
| F-17 | Cuaca ekstrem: peringatan dini BMKG, lalu siaga dini & saran | P1 | ✅ |
| F-18 | Darurat medis: tombol / sensor jatuh radar, atau pose orang jatuh dari kamera (F-33), tanya penghuni 30 dtk | P1 | ✅ |
| F-19 | Alarm palsu, sensor mati, internet putus | P1 | ✅ |
| F-20 | Panel BMKG: Putar ulang / Langsung, prakiraan 3 jam, gempa terkini, slot peringatan dini gempa (SIMULASI) | P1 | ✅ |
| F-21 | Linimasa kejadian + langkah alur + tab Alasan AI / HP warga / SOP / Metrik / Log akses | P1 | ✅ |
| F-22 | Ringkasan penutup oleh Astra (mode Langsung) | P1 | ✅ |
| F-23 | Notifikasi Telegram demo (opsional) | P1 | ✅ kode siap · bot belum dibuat |
| F-24 | Mode presentasi: memutar Cerita 1 lalu Cerita 2 dengan sorotan otomatis | P1 | ✅ |
| F-25 | Tampilan HP (lebar < 900 px) untuk peran pemilik | P1 | ✅ |
| F-26 | Peta 3D penuh (Three.js): orbit 360° + mode **Keliling** dari ketinggian mata, rumah bergaya modern klasik | P2 → **P1** | ✅ |
| F-30 | Mode malam pada peta 3D: lampu jalan, jendela rumah menyala, langit berbintang | P2 | ✅ |
| F-31 | Lapisan pantau 3D: kisi, sapuan radar, jangkauan kamera area umum, penanda rumah, jalur tanggapan | P2 | ✅ |
| F-32 | Kamera area umum di jalan (8 titik) + patok warna banjir & sensor tinggi air, tampil di peta 2D dan 3D | P1 | ✅ |
| F-33 | Deteksi CCTV: panel Kamera memutar klip berulang; YOLO26 nano + nano-pose dihitung di browser (Web Worker, WebGPU/WASM) untuk orang, hewan, dan orang jatuh; Astra memindai satu frame tiap 30 dtk untuk api, asap, banjir, hewan liar (§16, §19.1). Lima kamera per rumah (halaman depan, ruang tamu, ruang keluarga, dapur, kamar tidur), klip Normal sebagai bawaan; yang ditampilkan hanya label kelas, tanpa angka keyakinan | P1 | ✅ · belum diuji di Vercel & laptop presentasi |
| F-29 | Dua bahasa (Inggris / Indonesia) dengan sakelar di landing page dan dashboard, bawaan Inggris | P1 | ✅ |
| F-34 | Halaman masuk `/masuk` dengan akun demo per peran (Satpam, Pengurus, Pemilik A3, Mode Juri), animasi gerbang membuka, transisi antarhalaman (View Transitions), tombol Keluar yang menutup gerbang | P1 | ✅ |
| F-27 | Peringatan dini gempa resmi (menunggu layanan publik BMKG) | P2 | 🚧 roadmap |
| F-28 | Perangkat & sensor sungguhan, CCTV RTSP, kerja sama CCTV kota | P2 | 🚧 roadmap |

## 7. Aturan per kejadian

Aturan respons insiden direvisi pemilik proyek pada 30 Nov 2026.

| Kejadian | Pemicu | Otomatis | Diputuskan manusia | Kunci & gerbang | Diberi tahu |
|---|---|---|---|---|---|
| Maling | Kamera/pintu/jendela/gerak saat rumah kosong | Lampu & sirine rumah, tetangga waspada | Satpam dulu (nyata / cek / palsu), lalu pengurus dan pemilik | **Gerbang utama ditutup & dikunci** otomatis di Siaga 2; **hanya satpam** yang bisa membukanya (tidak lepas sendiri, satpam diingatkan setelah 120 dtk). **Semua rumah kosong** (termasuk rumah target) **langsung** dikunci otomatis pada sinyal pertama (Siaga 1). Rumah berpenghuni tidak dikunci sistem. **Semua pemilik** diberi pilihan di HP: rumah kosong "tetap kunci / buka kunci", rumah berpenghuni "kunci pintu / biarkan tidak terkunci" | **Seluruh warga** (sejak Siaga 1), tetangga terdekat, pemilik, satpam, pengurus |
| Kebakaran | Asap **dan** panas | Sirine, putus listrik lewat relay, tetangga waspada | Satpam memverifikasi dalam **maks. 2 menit**, memanggil damkar (113) bila nyata | Kunci rumah itu, **rumah tetangga**, dan gerbang **dibuka otomatis**. Pintu tidak didorong terbuka. Bila alarm palsu, kunci dikembalikan seperti sebelum insiden | Penghuni, tetangga, satpam, pengurus |
| Banjir | Hujan BMKG + sensor air + CCTV jalan + kontur & elevasi | Rumah terdampak & berpotensi terdampak dipetakan; alert sesuai risiko ke tiap rumah; **peta area terdampak ke satpam** | **Pengurus** memutuskan evakuasi & koordinasi bantuan | Gerbang dibuka saat ambang Siaga 2 | Rumah terdampak & berisiko, satpam, pengurus |
| Gempa | ≥ 3 sensor getar dalam 5 dtk + info BMKG | Sirine evakuasi, arahan titik kumpul, pendataan aman/bantuan | Satpam mendatangi rumah yang tidak menjawab | Gerbang dibuka; **semua kunci pintar dilepas** dan kunci otomatis diblokir sementara | Seluruh cluster |
| Cuaca ekstrem | Peringatan dini BMKG | Siaga dini, relay memutus saat lonjakan | – (aksi bisa dibalik) | Tidak berubah | Seluruh warga & satpam |
| Darurat medis | Tombol / sensor jatuh (radar) / kamera: pose berbaring & diam ≥ 5 dtk (F-33) | Tanya penghuni 30 dtk (sensor jatuh & kamera rumah; kamera area umum langsung ke satpam) | Satpam datang, ambulans (119) bila perlu | Pintu dibuka **setelah satpam tiba** | Kontak darurat, satpam, 1–2 tetangga yang setuju |
| Alarm palsu | Hewan (kamera: hanya kucing/anjing, tanpa orang), getar truk | Disaring Astra / aturan multi-titik | – | Normal | – |
| Hewan liar (F-33) | Kamera area umum: hewan liar COCO ≥ 3 dari 5 frame, atau label Astra `hewan_liar` | Notifikasi ke pos satpam, tanpa aksi lain | Satpam: cek dari jarak aman, jauhkan warga, damkar (113) bila berbahaya | Tidak berubah | Pos satpam |
| Sensor mati | Heartbeat hilang 30 dtk | Tanda titik buta | Pengurus jadwalkan teknisi | Tidak berubah | Pengurus |
| Internet putus | Hub offline | Alarm & aturan lokal jalan, notifikasi mengantre, AI nonaktif | Satpam menelepon manual | Tetap bekerja | Terkirim setelah tersambung |
| Peringatan dini gempa | – | – | – | – | Roadmap: rencana integrasi InaEEWS BMKG (tergantung ketersediaan & izin). Tanpa klaim prediksi sebelum itu |

**Prioritas gerbang:** kalau ada insiden "buka demi keselamatan" (kebakaran Siaga 2+, banjir Siaga 2+, gempa Siaga 2+), gerbang **tetap terbuka** walaupun insiden lain meminta tahan/kunci. Kejadian ini dicatat di linimasa.

**Kunci pintu otomatis** (`kunciOtomatis` / `bukaOtomatis` / `pulihkanPintu` di 02_engine.js): status `dikunci otomatis` hanya untuk rumah kosong (`h.kosong`, sebagian rumah berbibit tetap kosong sejak awal), dipasang langsung pada sinyal maling pertama. Pilihan pemilik dicatat di `S.lockSug` (satu alert `pilihkunci` untuk seluruh warga; tombolnya mengikuti keadaan rumah pembaca) dan hilang begitu dijawab: "Tetap kunci" (`keepDoor`, kunci otomatis menjadi kunci pemilik sehingga tidak dipulihkan saat alarm palsu), "Buka kunci" / "Kunci pintu" (`toggleDoor`), atau "Biarkan tidak terkunci" (`skipDoor`). Selama gempa, atau kebakaran/banjir Siaga 2 yang mengenai rumah itu, kunci otomatis diblokir. Alarm palsu mengembalikan kunci seperti sebelum insiden.

**Pemilik mengunci pintu:** hanya pemilik rumah itu yang bisa, lewat HP, termasuk membuka rumah yang dikunci otomatis atau memilih "tetap kunci". Mengunci diblokir selama kebakaran di rumah itu atau saat gempa.

## 8. Spesifikasi simulasi

**Waktu**
- Jam simulasi mulai 21:47:00.
- Langkah 0,05 dtk dengan kecepatan 1×/2×/4×.
- Penjadwal berbasis waktu simulasi (`after(delay, fn)`). Semua kejadian terjadwal milik insiden dibatalkan saat insiden ditutup.

**Asumsi waktu** (bisa digeser lewat slider, diberi label "asumsi"):

| Nama | Default | Rentang |
|---|---|---|
| Analisis AI per sinyal | 3 dtk | 1–10 |
| Batas waktu verifikasi | 30 dtk | 10–60 |
| Satpam ke lokasi (rata-rata) | 25 dtk | 8–60 |
| Pengingat gerbang terkunci ke satpam | 120 dtk | 30–300 |
| Titik getar untuk konfirmasi gempa | 3 | 2–5 |

**Level status:** 0 AMAN (#2dd4bf), 1 WASPADA (#f5b83d), 2 SIAGA (#ff7a45), 3 DARURAT (#ff4d5e).

**Insiden**
- Field: id `INC-001…`, jenis, rumah (atau cluster), level, skor 0–0,99, status, daftar alasan AI, rumah terdampak beserta levelnya, verifikasi (peran, batas waktu), daftar tindakan (checklist), dan stempel waktu per fase.
- Fase linimasa: `deteksi`, `konfirmasi`, `aksi`, `verifikasi`, `tindak`, `selesai`, `sistem`.

**Eskalasi**
- Verifikasi diminta ke satpam. Kalau tidak dijawab dalam batas waktu, diteruskan ke pengurus, lalu ke pemilik rumah (dengan notifikasi).
- Kalau tetap tidak ada jawaban, status **dipertahankan** tanpa aksi berisiko tambahan, lalu ditutup "tanpa respons" setelah 60 dtk.
- Pengurus boleh memverifikasi kapan saja. Pemilik hanya bisa memverifikasi maling/kebakaran di rumahnya sendiri.

**Maling**
- Rumah target diberi status "kosong", sehingga sinyal pertama mendapat +0,05.
- Urutan sinyal dan bobotnya:

| Detik | Sinyal | Bobot |
|---|---|---|
| 0 | Kamera luar (lalu Astra membaca foto) | +0,45 |
| 2 | Jendela: getar + kontak terbuka | +0,25 |
| 5 | Pintu belakang dibuka paksa | +0,35 |
| 7 | Gerak dalam rumah | +0,15 |

- Tiap sinyal diproses setelah jeda analisis AI. Skor maksimal 0,99.
- **Ambang:**
  - Waspada (Siaga 1) ≥ 0,40.
  - Siaga 2 ≥ 0,70.
  - Siaga 3 hanya lewat konfirmasi manusia ("Ancaman nyata").
  - Pengurus boleh mengubah ambang di tab SOP.
- **Aksi per level:**
  - **Siaga 1 (langsung, sinyal pertama):**
    - alert ke pos, notifikasi pemilik rumah target
    - semua rumah kosong (termasuk rumah target) dikunci otomatis; rumah berpenghuni tidak
    - alert ke seluruh warga dengan pilihan di HP: rumah kosong "tetap kunci / buka kunci", rumah berpenghuni "kunci pintu / biarkan tidak terkunci"
  - **Siaga 2:** semua aksi Siaga 1, ditambah:
    - lampu & sirine rumah
    - gerbang utama ditutup & dikunci (hanya satpam yang membuka); seluruh warga diberi tahu
    - tetangga dalam radius 20 m menerima alert dan berstatus WASPADA
    - notifikasi pengurus
  - **Siaga 3:** semua aksi Siaga 2, ditambah saran ke satpam untuk menghubungi polisi (110).
- **Terduga** (titik merah dengan jejak putus-putus):
  - Mulai bergerak di detik 8 lewat jalur belakang barisnya, menjauh sejauh 40 m ke arah tembok samping.
  - Setiap rumah yang dilewati dan punya kamera menambah +0,10 ("terlihat di kamera rumah X") dan menjadi WASPADA. Kamera yang mati menimbulkan "titik buta".
- **Opsi verifikasi:**
  - "Ancaman nyata": Siaga 3, satpam ke lokasi.
  - "Cek lapangan dulu": satpam ke lokasi, melapor, lalu verifikasi diminta lagi.
  - "Alarm palsu": tutup.

**Kebakaran**
- Urutan sinyal: asap +0,40 (dtk 0), suhu naik cepat +0,30 (dtk 3), kamera melihat asap +0,35 (dtk 5).
- Ambang yang sama, 0,40 / 0,70. Dengan begitu, Siaga 2 hanya tercapai bila asap **dan** panas terdeteksi.
- **Siaga 2:** sirine, relay memutus listrik rumah, kunci pintu dibuka otomatis, gerbang dibuka, tetangga waspada.
- **Siaga 3** (konfirmasi satpam): tetangga evakuasi pencegahan, saran hubungi damkar.

**Banjir** (tingkat cluster)
- Muka air saluran `w` (m), dengan τ = detik sejak mulai:
  - Naik dari 0,10 ke 0,90 secara halus (smoothstep) selama τ 0–55.
  - Bertahan 0,90 sampai τ 70.
  - Surut ke 0,20 pada τ 125.
- Hujan: 0 → 1 pada τ 0–8, bertahan sampai 60, turun sampai 85.
- Skor = 0,35·hujan + 0,45·(w−0,10)/0,80 + 0,20·rata-rata risiko lokasi. Kategori: ≥ 0,65 TINGGI, ≥ 0,35 SEDANG.
- Per rumah, d = w − elev(rumah):
  - d ≥ 0,30: air masuk rumah (level 3, relay memutus listrik).
  - d ≥ 0: air di halaman (level 2).
  - d ≥ −0,20: air mendekat (level 1).
- Level insiden:
  - 1 bila skor ≥ 0,35.
  - 2 bila skor ≥ 0,65 atau ada rumah di level 2 (gerbang dibuka).
  - 3 bila ada rumah di level 3.
- Verifikasi di Siaga 2:
  - "Kirim peringatan evakuasi": notifikasi rumah terdampak, dan daftar rumah butuh bantuan evakuasi tampil ke satpam.
  - "Tahan & pantau".
- **Patok CCTV jalan:** w < 0,35 hijau, < 0,65 kuning, sisanya merah. Setiap pergantian ke kuning atau merah membuat satu foto CCTV jalan yang dibaca Astra.
- Pada τ > 130 status menjadi "mereda", lalu ditutup otomatis 40 dtk kemudian.

**Gempa** (tingkat cluster)
- Episentrum fiktif berada di luar barat daya.
- Getaran sampai ke tiap rumah pada `3 + jarak/22` dtk.
- Konfirmasi: ≥ N titik aktif dalam 5 dtk, lalu Siaga 2:
  - semua rumah siaga, gerbang dibuka, kunci otomatis diblokir
  - sirine evakuasi, notifikasi seluruh warga
  - NPC berjalan ke titik kumpul
- Pada dtk 9: info gempa BMKG (putar ulang/langsung) dicatat sebagai penguat.
- Kalau sampai dtk 14 tidak terkonfirmasi, insiden ditutup sebagai "ditahan".
- Siaga 3 (konfirmasi satpam):
  - Pendataan "aman / butuh bantuan" per rumah dalam 4–32 dtk. Rumah ber-penghuni rentan bisa memilih "butuh bantuan".
  - Satu rumah acak tidak menjawab, dan satpam diminta mengeceknya pada dtk 40.

**Cuaca ekstrem**
- Peringatan dini BMKG, lalu Siaga 1, saran ke warga, dan notifikasi seluruh warga.
- Kilat di peta setiap 1,5–5 dtk.
- Mulai dtk 9, setiap 7 dtk ada lonjakan tegangan di 4 rumah acak: relay memutus sementara, dan sensor keamanan tetap hidup lewat baterai hub.
- Selesai otomatis pada dtk 48.

**Darurat medis**
- **Rumah dengan sensor jatuh:**
  - Terdeteksi pola jatuh lalu diam 20 dtk, skor 0,6, Siaga 1.
  - Rumah bertanya "Anda baik-baik saja?" lewat speaker hub & HP selama 30 dtk. Penghuni bisa membatalkan ("Saya baik"), dan insiden ditutup sebagai alarm palsu.
  - Kalau tidak dijawab: Siaga 2, notifikasi kontak darurat + satpam + 2 tetangga terdekat, lalu minta verifikasi satpam.
- **Kalau sensor jatuh mati:** pemicunya tombol darurat. Langsung Siaga 2 tanpa hitung mundur.
- Verifikasi "Datangi sekarang": satpam ke lokasi, lalu setelah tiba kunci pintu dibuka dan Siaga 3. Pilihan lain: "Keluarga sudah menangani".

**Alarm palsu** (acak salah satu)
- Kucing di kamera (+0,08, Astra: "hewan") ditutup "ditahan" setelah ±9 dtk.
- Satu sensor getar aktif (mirip truk lewat): tidak memenuhi syarat multi-titik.

**Sensor mati:** satu sensor rumah target berhenti mengirim heartbeat, menjadi titik buta, dan pengurus diberi tahu. Dipulihkan lewat panel Sensor (peran pengurus) atau tombol tutup.

**Internet putus**
- Banner di peta.
- Notifikasi HP masuk antrean "TERTUNDA".
- Ringkasan AI dimatikan, dan aturan & alarm lokal tetap berjalan.
- Saat tersambung kembali, antrean terkirim.

**Gelombang siaga:** saat tetangga diberi status waspada, cincin melebar dari rumah sumber selama 7 dtk (kuning untuk maling, oranye untuk kebakaran, merah untuk medis).

## 9. Peta cluster, kontur, fasilitas, NPC

**Dunia dan jalan**
- Ukuran 120 × 132 m (x ke timur, y ke selatan).
- Gerbang di tembok utara x = 55–65, dengan pos satpam di (68, 6.5).
- Kawasan 120 × 150 m, gerbang di tepi utara (y = 150).
- **Tiga** jalan utama selebar 10 m di y = 8, 68, dan 128 (29 Nov 2026, sebelumnya dua jalan).
- Boulevard gerbang x = 55–65 dari gerbang sampai jalan y = 8, dengan median hijau dan pohon di x = 60. Simpangnya dengan jalan y = 128 adalah **bundaran besar** (`BUNDAR`, jari-jari luar 8,2 m).
- Jalur belakang tiap baris: baris "S" di y = cy + 10,5, baris "N" di y = cy − 11.
- Saluran air di luar tembok barat (x −5…−1).

**40 rumah** (4 blok × 10)

| Blok | cy | Menghadap | Jalan |
|---|---|---|---|
| B | 112 | utara, **ke arah gerbang** | y = 128 |
| A | 84 | selatan | y = 68 |
| C | 52 | utara | y = 68 |
| D | 24 | selatan | y = 8 |

- Deret terdepan (Blok B) menghadap gerbang, jadi dari gerbang terlihat bundaran lalu muka rumah. Punggung rumah berpasangan (B–A, C–D) dan tersembunyi di antara deret, dipisah dua lorong servis dan jalur hijau.
- Kolom x = 5,2 … 46,7 (enam di barat boulevard) dan 70,6 … 95,5 (empat di timur), kavling 8,3 m.
- Pagar depan 6,6 m dari sumbu jalan, sempadan 9,4 m, batas belakang 10 m.
- ID rumah `A1…D5`, ditulis sebagai "Blok A No. 1".
- **Bentuk rumah modern:**
  - Lebar 10,4–11,1 m dan dalam 9,2 m.
  - Atap datar ber-overhang atau atap miring satu arah (bergantian).
  - Rumah dua lantai punya lantai atas yang mundur dari jalan dan bergeser ke satu sisi.
  - Carport di depan, kaca besar, dan panel kayu.
  - Warna atap = warna status, dan berdenyut saat level > 0. Jendela menyala hangat bila listrik hidup.
  - Ikon gembok tampil bila pintu terkunci.
- Rumah dengan cerita khusus (sisanya dibuat otomatis dengan nama fiktif dari daftar nama umum):

| Rumah | Isi |
|---|---|
| A1 | Keluarga dengan balita, zona rendah, butuh bantuan evakuasi |
| A3 | 2 lantai, target default skenario |
| B2 | Pasangan lansia, butuh bantuan |
| C1 | Lansia tinggal sendiri, untuk demo medis |
| C3 | Anak penyandang disabilitas |
| D2 | Balita |
| B5 | 2 lantai |
| D5 | Penghuni tunggal |

- Data per rumah:
  - tipe (36/72, 45/90, 54/108), LT/LB, jumlah kamar, daya listrik
  - pemilik (nama, umur, pekerjaan, telepon `0812-0000-xxxx`)
  - kontak darurat
  - anggota keluarga (nama, hubungan, umur, catatan)
  - penanda butuh bantuan evakuasi
- **Sensor yang sama di semua rumah:** tombol darurat, kontak pintu, detektor asap + suhu, sensor jendela, sensor tinggi air, pemantau listrik + relay, sensor getar, sensor gerak dalam rumah (aktif saat rumah kosong), kamera luar + Astra, penangkal petir & SPD, kunci pintu pintar (bisa dibuka manual dari dalam, juga saat listrik padam), dan sensor jatuh radar (tanpa gambar).
- Per sensor tersimpan status (online/alert/offline), baterai, lokasi, dan waktu terakhir.

**Kontur** (rekaan untuk simulasi, bukan topografi nyata)
- `elev(x,y) = 0,22 + 0,0165·x + 0,0018·(132 − y)` meter di atas muka air saluran awal. Tanah turun ke **barat**.
- Pembagian zona:
  - **rendah** < 0,8 m: B1, A1, A2, C1, C2, D1, D2. Tergenang lebih dulu.
  - **sedang** 0,8–1,15 m.
  - **tinggi** > 1,15 m: kolom timur, tetap kering.
- Risiko lokasi = clamp(1 − (elev − 0,3)/1,6, 0,05, 0,95).
- Tampilan di peta:
  - Arsiran biru tipis di zona rendah.
  - Garis kontur tiap 0,25 m. Garis 0,75 m paling jelas.
  - Label "ZONA RENDAH · rawan banjir lebih dulu", "ZONA TINGGI · relatif aman", dan "SALURAN".
  - Sakelar "Kontur".
- Panel rumah menampilkan elevasi dan zona.

**Fasilitas umum**

| Fasilitas | x | y | Catatan |
|---|---|---|---|
| Musala | 103–116 | 15–31 | |
| Lapangan basket | 102–117 | 50–63 | Garis lapangan, ring |
| Taman bermain | 102–117 | 66–77 | Perosotan, ayunan |
| Balai warga | 103–116 | 80–93 | |
| Kolam renang | 102–117 | 110–127 | |
| Taman saku | 44,5–53,5 | 50–62 dan 110–124 | |
| Jogging track | 100,5–118,5 | 48,5–95 | Melingkar |
| Titik kumpul | 84–114 | 3–10 | Dekat gerbang |
| CCTV jalan + patok | (5, 102) | | Titik terendah |

**Warga NPC** (fiktif, sosok kecil, murni visual)
- 4 pejalan kaki di trotoar (bergerak lewat jaringan jalan), 2 pelari di jogging track, 3 pemain basket dengan bola memantul, dan 2 anak di taman bermain.
- Saat gempa/banjir Siaga 2+ atau kebakaran Siaga 3, semuanya berlari (3,4 m/dtk) ke titik kumpul dengan penanda hijau di atas kepala. Setelah aman, mereka kembali beraktivitas.

**Performa:** harus ≥ 50 fps di Chrome desktop saat banjir aktif. Jangan menambah rumah di atas ±24 atau NPC di atas ±20 tanpa mengukur ulang.

**Interaksi peta**
- Seret untuk menggeser, roda mouse untuk zoom, Shift+seret atau klik kanan+seret untuk memutar.
- Klik rumah membuka panel rumah. Hover menampilkan tooltip (status + catatan).
- Tombol: Atas, Isometrik, Tur (berputar pelan), putar kiri/kanan, zoom.
- Kotak centang: "Ikuti insiden" (kamera mendekat ke rumah insiden) dan "Kontur".
- Efek: hujan, kilat, guncangan layar saat gempa, api/asap di atap, sirine berkedip, air banjir per petak 4×4 m.

## 10. Tata letak UI (desktop, tema terang editorial)

Sejak 27 Nov 2026 dashboard memakai bahasa visual yang sama dengan landing page:
kertas abu hangat, panel putih, garis rambut, sudut hampir tajam, nyaris tanpa bayangan,
dan tipografi display untuk angka besar. Aksi utama hitam, warna hanya untuk status.

Tata letaknya pusat komando: **peta mengisi seluruh layar** dan panel mengambang di atasnya,
bukan tiga kolom yang membagi ruang. Alasannya, yang dilihat operator adalah clusternya,
sedangkan kontrol cuma dipakai sesekali. Panel memakai putih tembus pandang dengan blur supaya
peta di baliknya tetap terbaca sebagai konteks.

- Kiri: kontrol simulasi dan BMKG. Kanan: insiden, alasan AI, HP warga, SOP, metrik, log akses.
  Bawah tengah: alur dan linimasa. Semuanya mengambang, dan bisa disembunyikan sekaligus lewat
  tombol **Peta saja** di kepala halaman.
- Peta 3D menjadi tampilan awal begitu Three.js siap, dengan jarak kamera dihitung agar seluruh
  cluster masuk bingkai. Kalau WebGL atau CDN gagal, peta 2D yang tampil dan semuanya tetap jalan.
- Di bawah 1181 px tata letak lama dipakai: tiga kolom, lalu bertumpuk, lalu tampilan HP (F-25).

### 10.0 Landing page

Halaman depan dan dashboard sengaja tidak seragam. Dashboard adalah alat kerja yang padat,
sedangkan landing page adalah halaman yang dibaca juri dan pengunjung sekali jalan, jadi
gayanya editorial: kertas abu hangat (`--l-paper`), lembar putih di tengah selebar 1320 px,
garis rambut sebagai pemisah, judul display besar, dan gambar penuh lebar lembar.

- Tipografi: Instrument Sans untuk judul, Inter untuk teks.
- Warna: hampir seluruhnya hitam putih. Warna status dari `tokens.css` hanya dipakai sebagai
  titik kecil pada pita skenario dan label cerita, supaya yang menonjol tetap isinya.
- Gambar diambil dari peta 3D aplikasi sendiri (`public/media/shots/`): aerial, rumah siaga,
  banjir, mode keliling, ditambah tangkapan layar dashboard dan HP.
- Angka di bagian Angka berasal dari mesin (40 rumah, 12 jenis sensor, batas verifikasi 30 dtk,
  pelepasan gerbang 120 dtk) dan diberi keterangan bahwa itu keluaran simulasi, bukan data lapangan.

### 10.1 Dua bahasa

Situsnya dipakai dua jenis pembaca: juri lomba yang membaca Bahasa Indonesia, dan
pengunjung umum yang datang dari tautan. Bawaannya Inggris, dan pilihan bahasa
disimpan di `localStorage` kunci `rk_lang`.

Mesinnya satu berkas, `public/js/i18n.js`, dimuat paling awal di `index.html` dan
`app.html` karena hampir semua modul memanggilnya.

- `lbl('teks Indonesia','English text')` mengembalikan satu teks biasa sesuai bahasa aktif.
  Namanya bukan `L` karena `L` sudah dipakai sebagai variabel lokal di beberapa modul.
- Halaman statis memakai atribut `data-id` pada elemen. Isi elemen ditulis dalam bahasa
  Inggris, dan `applyLang()` menukarnya. Untuk atribut seperti `title` atau `placeholder`,
  pakai `data-id-attr="atribut|teks Indonesia"`.
- Kunci internal tetap Bahasa Indonesia, karena logika mesin, nama kelas CSS, dan uji
  bergantung padanya: status gerbang (`terbuka`/`ditahan`/`terkunci`), status pintu,
  fase linimasa, nama zona, hasil log akses, dan warna patok. Yang diterjemahkan hanya
  tampilannya, lewat peta label di `08_ui.js` (`GATELAB`, `DOORLAB`, `PHLAB`, `TABLAB`,
  `ZONALAB`, `RESLAB`, `RAINLAB`, `PATOKLAB`).
- Mengganti bahasa di dashboard memuat ulang halaman. Alasannya dua: banyak label
  dihitung sekali saat berkas dimuat (`SC`, `TYPE.nama`, `ROLE`, `STEPS`), dan pesan
  linimasa yang sudah tercatat memakai bahasa saat dicatat. Tanpa muat ulang, layarnya
  tersisa setengah berbahasa lama. Landing page menukar teksnya di tempat.
- Jawaban AI ikut bahasa aktif. Klien mengirim `lang` di badan permintaan `/api/ai`, dan
  server menambahkan satu baris perintah bahasa ke prompt sistem.


**URL.** `vercel.json` memakai `cleanUrls: true` dan `trailingSlash: false`, jadi alamat yang dilihat juri adalah `rumahkita-id.vercel.app` dan `rumahkita-id.vercel.app/app` — tanpa akhiran `.html`. Tautan lama `/app.html` tetap hidup dan dialihkan 308. `trailingSlash: false` bukan pilihan gaya: pada `/app/` seluruh tautan relatif di halaman (`css/…`, `js/…`) akan dicari di dalam `/app/` dan dashboard gagal dimuat. Server pengembangan `tools/static.cjs` memakai aturan yang sama supaya mode statis tidak berbeda perilaku dengan produksi.

**Dua halaman.** `index.html` adalah **landing page** (halaman depan: masalah, cara kerja, prinsip, model bisnis, batasan, lalu ajakan membuka simulasi). Dashboard simulasi ada di `app.html`. Keduanya memakai `css/tokens.css` yang sama supaya selalu sewarna. Logo di kiri atas dashboard kembali ke landing.

- **Atas:**
  - Logo RumahKita, nama cluster, dan lencana **DATA FIKTIF · SIMULASI**.
  - KPI: jam, insiden aktif, jumlah rumah per level, mode AI.
  - Pilihan peran (Satpam / Pengurus / Pemilik) dan pemilih rumah untuk peran pemilik.
- **Kiri:**
  - Kontrol simulasi (bertanda "bukan bagian aplikasi"): rumah target, 8 tombol kejadian, Sensor mati, Putus internet.
  - Tombol "Penghuni: Saya baik-baik saja" (saat hitung mundur medis).
  - Panel **Cuaca & gempa · BMKG**.
  - Panel **AI (Astra 6.2)**.
  - Waktu: jeda, kecepatan, reset.
  - Asumsi (slider) dan "Cara baca".
- **Tengah:**
  - Peta dengan overlay: tombol tampilan, pita status insiden tertinggi, kotak gerbang (status, alasan, durasi, Buka manual / Kunci ulang), meter banjir (skor, kategori, muka air, warna patok), legenda, dan toast.
  - Di bawah peta: **Alur** (6 langkah dengan waktu relatif) dan **Linimasa** (filter Semua / Insiden terpilih).
- **Kanan:**
  - Daftar insiden (kartu berwarna level, bar skor, hitung mundur verifikasi, tombol keputusan sesuai peran, gembok "keputusan ada di …").
  - Tab: **Alasan AI**, **HP warga**, **SOP** (tabel aturan §7, ambang, checklist, tombol tutup), **Metrik**, **Log akses**.
- **Panel rumah** (laci dari kanan): tab Ringkas, Penghuni, Sensor, Kamera. Isinya mengikuti §11.
- **Tema (diperbarui 26 Nov 2026):** latar putih, aksen biru (`--pri #1E40AF`, `--pri-600 #2563EB`), kedalaman dari garis tepi bukan bayangan tebal. Sebelumnya tema gelap "ruang kendali"; diganti agar terbaca saat diproyeksikan di ruangan terang dan terasa seperti perangkat lunak enterprise.
  - Semua warna lewat token di `:root` (`public/css/app.css`). Kontras teks minimal 4.5:1.
  - Warna status ada di **tiga** tempat yang harus sinkron: `--aman/--waspada/--siaga/--darurat` (CSS), `SC[]` (02_engine.js, dipakai teks UI **dan** peta), dan `MAPC` (07_render.js, khusus peta).
  - Peta canvas digambar sebagai **denah arsitektur terang**, bukan pemandangan malam: perkerasan lebih terang dari kavling, massa bangunan putih dengan atap pekat dan garis tepi tegas.
- **Peta 3D (F-26).** Tombol **3D** di bar sudut pandang membuka denah tiga dimensi yang bisa diputar 360°, dan tombol **Keliling** menurunkan kamera ke ketinggian mata (seret untuk melihat sekeliling, WASD/panah untuk berjalan, Shift untuk lari). Klik rumah tetap membuka panel rumah yang sama.
  - Peta 2D **tidak diganti**, hanya ditambah. Kalau Three.js gagal dimuat atau laptop presentasi berat, tombol 3D nonaktif / bisa dimatikan dan seluruh demo tetap berjalan di peta isometrik. Penghitung fps ditampilkan saat 3D aktif dan berubah merah di bawah 30 fps.
  - Memilih Atas/Isometrik/Tur — termasuk saat mode presentasi berjalan — selalu mengembalikan ke peta 2D.
  - Tanah 3D dibentuk dari `elev()` yang sama, jadi saat banjir sisi barat benar-benar terendam lebih dulu sementara sisi timur tetap kering.
  - **Gaya rumah: modern klasik** (mengikuti rujukan cluster developer Indonesia): dinding plester putih, lis horizontal pemisah lantai, **atap limas biru tua**, jendela tinggi-ramping berbingkai hitam, jendela melengkung di lantai 2, balkon berpagar, kanopi berkolom, pagar rendah, cemara lilin, dan mobil di carport. Semuanya geometri prosedural — **bukan model/tekstur foto-realistis**, jadi dari dekat tidak ada ukiran detail seperti pada render arsitektur.
  - Bentuk rumah tetap mengikuti data (`lantai`, `roof`, `w`, `face`), jadi yang tampil di 3D konsisten dengan isi panel rumah.
  - **Tidak ada dua rumah yang sama (27 Nov 2026).** Tinggi lantai, kedalaman bangunan, kemiringan dan panjang punggungan atap, lebar tritisan, warna plester (6 nada terang), warna genteng (5 nada gelap), lebar carport, kedalaman teras, gaya pagar (3 varian), serta ada-tidaknya menara, tandon, antena, parabola, mobil, motor, jemuran, kursi teras, dan sepeda — semuanya diacak **per rumah dari bibit tetap** (`houseVars()` di 12_three.js, dibibit dari id rumah). Konsekuensinya cluster tampil persis sama di setiap demo, sehingga gladi bersih tetap berarti. Yang sengaja **tidak** divariasikan: lebar rumah dan garis sempadan (9,4 m dari tengah kavling), karena kavling cluster sungguhan memang seragam dan jarak antar kavling di denah ini hanya 14 m.
  - **Tanah tidak rata warna.** Petak rumput besar memakai warna per simpul dari derau nilai tiga lapis, jadi pengulangan tekstur (26×) tidak terbaca dari kamera atas. Di atasnya ditempel **bercak aus** di jalur yang sering dilewati orang, di bawah pohon, di depan pintu, dan di bawah jemuran. Marka jalan panjang, tebal, dan posisinya digoyang sedikit; ditambah tambalan galian dan retak rambut. Semuanya dari bibit tetap, bukan `Math.random()`.
  - **Perabot kecil yang berulang.** Kursi teras, sepeda, antena UHF, kamera area umum di tiang lampu, rambu, hidran, kotak meteran air, pot median, gerobak jualan, tiang bendera balai, dan timbunan pasir-bata di rumah yang sedang direnovasi. Semuanya `InstancedMesh` atau geometri gabungan: tambahan seluruh daftar ini hanya **+15 draw call** (257 → 272) dan tetap 60 fps.
  - **Gerbang di sisi utara + bundaran bertugu (28 Nov 2026).** Gerbang pindah dari tepi selatan ke tepi utara; seluruh denah dicerminkan terhadap y = 66, bukan digeser sebagian, karena pelataran gerbang butuh 16 m di belakang deret terdepan dan ruang itu hanya ada di satu sisi. Letaknya kini ditulis sekali di `GATE` (01_data.js) dan semua koordinat sisi gerbang dinyatakan sebagai jarak masuk lewat `gy()`.
    - **Bundaran** berjari-jari 5,8 m di pelataran, 9,5 m di dalam garis gerbang, dengan pulau bertingkat: rumput, kolam dangkal, lalu **tugu** berbentuk abstrak dengan puncak beratap limas — lambang cluster, bukan patung orang, karena patung orang berarti wajah dan wajah berarti pertanyaan "ini siapa" pada produk yang datanya fiktif. Dilengkapi lampu sorot, tanaman keliling, marka melingkar, dan rambu wajib memutar.
    - Jari-jari jalur putar 4,3 m bukan angka bebas: pada sudut 40° dan 140° lingkaran itu memotong tepat di x = 60 ± 2,76, yaitu lajur masuk dan keluar yang sudah ada, sehingga kendaraan tidak perlu patah arah saat masuk bundaran.
    - **Sisi lajur masuk dan keluar bertukar** mengikuti lalu lintas kiri. Arah "dalam" berubah saat gerbang pindah, jadi lajur kiri bagi yang masuk pindah dari barat ke timur.
  - **Lingkungan di luar cluster (28 Nov 2026).** Konsepnya cluster baru di pinggir kota: jalan kabupaten di depan gerbang, sembilan ruko kecil beserta parkir motor di seberangnya, empat baris kampung lama di baliknya, sawah berpematang dengan empat umur tanam di sisi barat, timur, dan belakang, barisan pohon pembatas, rumpun palem, dan empat menara SUTET di kejauhan. Semuanya kasar dengan sengaja — jaraknya 40–200 m, tertutup kabut, dan tidak pernah didekati karena mode Keliling dibatasi di dalam cluster.
  - **Audit pergerakan (28 Nov 2026).** Tiga kejanggalan ditemukan dengan mengukur posisi benda bergerak selama 26 detik, bukan dengan melihat:
    1. Kendaraan lewat menaikkan satu sumbu lalu membungkus dari x=120 ke x=0 — artinya **menembus tembok timur dan muncul lagi dari tembok barat**. Sekarang keduanya mengikuti lintasan tertutup di atas aspal dengan putar balik di ujung jalan, karena jalan cluster ini memang buntu. Hasil ukur: 0 dari 432 sampel di luar badan jalan, simpangan terjauh 2,6 m dari sumbu.
    2. Pejalan kaki berjalan 3,2 m dari sumbu jalan, padahal aspal berhenti di 5,0 m — mereka berjalan **di jalur mobil**. Dipindah ke trotoar 6,1 m dan rutenya diubah agar menyusuri trotoar dulu baru menyeberang tegak lurus. Sampel posisi di atas aspal turun dari 37% ke 7% (sisanya memang saat menyeberang).
    3. Mobil gerbang akan menembus tugu bundaran. Sekarang mengitarinya; jarak terdekat terukur 4,24 m terhadap pulau berjari-jari 2,9 m.
  - **Bundaran besar di simpang (29 Nov 2026).** Bundaran kecil di pelataran gerbang dihapus; perempatan boulevard × jalan terdekat gerbang menjadi bundaran besar (`BUNDAR`: jari-jari luar 8,2 m, pulau 4,0 m bertugu, cincin trotoar di keempat sudut). Mobil gerbang & kendaraan lewat memutarinya searah jarum jam; satpam memutari pulau; warga menyeberang di zebra cross di luar cincin. Ikut dibersihkan: trotoar jalan umum yang melintang di mulut gerbang, dua bangku yang berdiri di aspal boulevard, pot & lampu di badan jalan, dan peta 2D yang masih menggambar gerbang di sisi selatan. Ditambah papan reklame "BTN Housingpreneur · Batch 3" di tepi titik kumpul (teks, bukan logo resmi).
  - **Kamera area umum (F-32).** Delapan kamera, semuanya di ruang bersama: dua titik pantau genangan di sisi barat yang terendah (jalan y=128 dan y=68), mulut gerbang, dua simpang boulevard, lorong belakang, area fasilitas, dan titik kumpul. Letaknya ditulis satu kali di `CAMS` (01_data.js) dan dibaca peta 2D, peta 3D, dan lapisan pantau — tidak ada kamera yang muncul di satu peta saja.
    - Tiap tiang punya lengan, selongsong kamera, kotak panel, dan papan penanda area berkamera. Tinggi 4,3 m (5,2 m di titik banjir) — untuk melihat badan jalan, bukan halaman.
    - Di titik banjir berdiri **patok warna** setinggi 1,7 m dengan garis skala tiap 20 cm. Pitanya memakai ambang yang sama dengan mesin (`PATOK_AMBANG`: hijau < 0,35 m, kuning 0,35–0,65 m, merah ≥ 0,65 m) dan berdiri pada datum elevasi yang sama dengan bidang air, jadi bagian yang terendam benar-benar tertutup air saat skenario banjir berjalan. Yang dibaca AI lewat kamera dan yang dilihat penonton adalah warna yang sama.
    - Pita **hijau** hampir selalu berada di bawah permukaan jalan, karena hijau berarti air masih di dalam saluran. Karena itu di samping patok ada papan keterangan berisi tiga keping warna beserta angka ambangnya, tanpa teks sehingga tidak perlu ikut berganti bahasa.
    - Di saluran barat dipasang **sensor tinggi air** (kotak ultrasonik menggantung di atas saluran) pada dua titik. Penentu utama keputusan banjir tetap sensor ini; kamera hanya menjelaskan apa yang terlihat (PRD §7).
    - **Privasi:** tidak ada kamera yang diarahkan ke halaman, teras, atau jendela rumah, dan `tests/engine.test.cjs` menolak kamera yang jatuh di dalam kavling rumah.
  - **Kepadatan kavling (27 Nov 2026).** Tata letak lama memakai 20 rumah dengan jarak antar kavling 14 m dan menyisakan lubang selebar 38 m di tengah cluster: lahan terbangunnya hanya 11% dari 15.840 m². Angka itu tidak ada di perumahan mana pun, dan dari kamera atas langsung terbaca sebagai maket. Sekarang **40 rumah** pada kavling 8,3 m (rumah 6,8–7,3 m, celah samping ~1,1 m), enam kavling di barat boulevard dan empat di timur, dengan garis sempadan lurus.
    - **Tembok batas samping dan belakang di tiap kavling**, tembok samping dipakai berdua dengan tetangga. Ini perubahan yang paling besar efeknya: tanpa tembok batas, deretan rumah terbaca sebagai bangunan yang mengambang di satu hamparan rumput.
    - Pagar depan membentang selebar kavling, jadi garis pagar satu deret tersambung tanpa putus. Carport pindah ke halaman depan (kavling 8,3 m tidak muat carport di samping rumah), dengan jalan setapak ke pintu di sisi satunya.
    - Halaman belakang tidak lagi kosong: perkerasan servis, gudang/dapur belakang, tandon tanah pada rumah yang tandonnya tidak di atap, bedeng tanaman menempel tembok, dan jemuran selebar 3,2 m.
    - Jalur belakang dihitung ulang dari batas kavling dan dijadikan **lorong servis** 2,4 m. Delapan meter di tengah cluster antara blok A dan C, yang dulu rumput kosong, kini lorong di kedua sisi dengan jalur hijau memanjang di tengahnya.
    - Pelataran gerbang (y = 0..16, lahan di belakang blok B) diisi **parkir tamu** bermarka dengan deretan motor, rambu, dan lampu taman.
    - Deret rumah dirapatkan ke jalan sampai semua pagar depan berjarak tepat **6,6 m dari sumbu jalan**. Sebelumnya pagar blok A dan D berdiri 0,4 m di dalam aspal.
  - **Kelengkapan cluster (27 Nov 2026).** Saluran air bertutup di kedua sisi jalan dan boulevard, cermin tikungan di empat mulut boulevard, papan penunjuk blok di tiap deret, gardu listrik berpagar, tempat sampah bersama berkanopi, mobil dan motor parkir di pinggir jalan, penghijauan sepanjang trotoar (semak dan pohon kecil berselang), serta pagar besi di atas tembok keliling. Fasilitasnya ikut dilengkapi: marka lapangan basket, bak pasir dan jungkat-jungkit di taman bermain, kursi santai berpayung dan pagar keliling kolam renang, jalur setapak berlampu dan gazebo di taman, papan pengumuman dan deretan kursi di balai warga, tempat wudu berkeran dan rak sandal di musala. Semuanya `InstancedMesh` atau geometri gabungan.
  - **Lapisan pantau (F-31).** Tombol **Pantau** di bilah tampilan (hanya saat peta 3D aktif) menyalakan lapisan pengawasan di atas peta: kisi tanah yang mengikuti kontur, sapuan radar berputar, kerucut jangkauan **kamera area umum** (yang di tiang lampu, bukan kamera rumah), pelat penanda melayang di atas rumah yang bermasalah, denyut sonar dari rumah paling gawat, dan pita berpanah yang menunjukkan jalur tanggapan dari gerbang ke rumah terpilih. Kamera juga berputar pelan sendiri setelah lima detik tidak disentuh, dan berhenti begitu operator menyeret peta.
    - Isi pelat penanda **hanya blok, nomor, dan tingkat status** — sama dengan yang sudah tampil di peta 2D. Tidak ada nama penghuni, tidak ada gambar kamera. Warnanya diambil dari `SC[]` yang sama dengan UI, jadi merah di penanda berarti persis apa yang merah di panel insiden. `tests/view3d.test.cjs` menjaga keduanya.
    - Mode presentasi menyalakan lapisan ini lewat fungsi yang sama dengan tombolnya (`hud3Toggle`), dan mematikannya lagi saat selesai — kecuali operator memang sudah menyalakannya lebih dulu.
    - Anggaran gambar setelah seluruh penambahan ini (termasuk 40 rumah): **362 draw call, 347 rb segitiga, 60 fps**, termasuk saat lapisan pantau, mode malam, kebakaran, banjir, dan hujan berjalan bersamaan.
  - **Mode malam (F-30).** Tombol bulan di bar tampilan hanya muncul saat peta 3D aktif. Yang berpindah: arah dan warna cahaya (matahari rendah → bulan), peta lingkungan, kabut, pajanan kamera, lampu jalan (genangan cahaya aditif di aspal, **bukan** 40 PointLight), jendela rumah yang berlistrik dan berpenghuni (tiga suhu warna berbeda), kaca loket pos satpam, dan langit (kubah langit fisik disembunyikan, diganti latar gelap + 700 bintang — shader langit menghasilkan cokelat keruh saat matahari di bawah cakrawala). **Tidak ada keadaan simulasi yang berubah**: jam linimasa, skor, dan aturan tetap apa adanya, dan `tests/view3d.test.cjs` menjaganya.
  - **Gerbang cluster (animasi terikat aturan).** Gapura dua pilar dengan balok lintang dan papan nama, jalur masuk & keluar dipisah pulau, pos satpam beratap limas, jalan umum + zebra cross di depan gerbang. Dua **palang portal** merah-putih dianimasikan **membaca `S.gate`**, bukan berjalan sendiri:
    - `terbuka` → kedua palang melayani kendaraan seperti biasa;
    - `ditahan` → palang **keluar tetap turun**, mobil mengantre di garis henti, sementara jalur masuk tetap boleh — persis aturan §7 "palang menahan kendaraan keluar sampai diperiksa satpam";
    - `terkunci` → kedua palang turun.
    Satpam keluar dari pos menghampiri palang saat ada kendaraan tertahan. Jadi saat Siaga 2 maling, penonton melihat aturannya bekerja, bukan sekadar membaca tulisan "DITAHAN".
  - **Kehidupan lingkungan:** tiang listrik berkabel membentang di sepanjang jalan, motor parkir di halaman, jemuran berisi kain di halaman belakang, pot tanaman mengapit teras, parabola di sebagian atap, tenda teras, bangku taman, pos ronda beratap limas, papan nama cluster di gerbang, serta satu motor dan satu mobil yang lewat di jalan utama.
  - **Warga latar** (±15 sosok diam di tempat wajar: mengobrol di depan rumah, duduk di bangku, anak-anak di taman bermain) **bukan bagian simulasi** — mereka tidak mengikuti aturan evakuasi. Karena itu warga latar dan kendaraan lewat **disembunyikan otomatis saat ada insiden tingkat cluster** (banjir, gempa, cuaca ekstrem); membiarkan mereka berdiri santai saat gempa justru merusak ceritanya. Warga yang ikut berevakuasi tetap yang dari `S.npc` di mesin simulasi.
  - **Warga, satpam, dan terduga** digambar sebagai sosok bersendi (kaki, badan, lengan baju, tangan, leher, kepala, rambut, sepatu), bukan kapsul berkepala bola — di tengah scene sedetail ini kapsul langsung terlihat seperti mainan. Warna baju berbeda-beda per orang lewat `instanceColor`, dan setiap sosok menghadap arah jalannya dengan sedikit ayunan langkah. Satpam diberi topi pet agar terbaca dari jauh. Semuanya tetap tiga `InstancedMesh` (baju / kulit / gelap).
  - **Detail lengkap:** bubungan & jurai atap, talang, lisplang, pilaster sudut, ambang & lintel jendela, batu kunci pada lengkungan, undakan, pediment di atas kanopi, tandon air dan unit AC di atap, pilar pagar bata dengan daun gerbang besi, paving conblock, kanstin & marka jalan, manhole, polisi tidur, lampu jalan berlengan, bolder, tong sampah, semak, dan tiga jenis pohon (bulat, palem, cemara). Fasilitas umum ikut dilengkapi: ring & papan basket, perosotan & ayunan, tangga kolam, kolom balai warga, serta menara musala.
  - **Tekstur digambar sendiri ke canvas saat runtime** (plester, genteng, aspal, conblock, rumput, bata, rumpun daun) — tidak ada berkas gambar yang perlu diunduh, tapi permukaan berhenti terlihat seperti plastik polos. Bayangan kontak di bawah tiap bangunan memakai bidang bergradasi, pengganti murah untuk ambient occlusion.
  - **Pencahayaan:** langit fisik (hamburan Rayleigh + Mie, addon `Sky`) menjadi sumber cahaya lingkungan lewat `PMREMGenerator` — pantulan di kaca, mobil, dan aspal basah berasal dari langit itu, bukan dari warna tebakan. Matahari sengaja **rendah (±26°, seperti sore)**: pada sudut tinggi bayangan hanya 0,84× tinggi bangunan dan hampir seluruhnya jatuh di balik bangunan itu sendiri sehingga tidak terbaca dari udara. `scene.environmentIntensity` harus kecil (0,075): langit fisik memancarkan radiansi jauh di atas 1, dan pada nilai besar cahaya lingkungannya menyamai matahari sampai setiap bayangan terisi penuh dan hilang.
  - **Pasca-proses** (addon, opsional): GTAO (bayangan halus di sudut & sela — pembeda terbesar antara "model 3D" dan "render"), bloom tipis pada jendela menyala, dan SMAA (MSAA bawaan mati begitu memakai EffectComposer). Ambang bloom harus di atas 1,0; di bawah itu seluruh gambar ikut berkilau dan tampak berkabut.
  - **Zoom** memakai besar putaran roda/cubitan, bukan sekadar arahnya, dinormalkan menurut satuan delta (piksel/baris/halaman), dibatasi agar satu lonjakan tidak meloncat, lalu dilicinkan ke jarak tujuan. Geser dua jari mendatar menggeser peta, bukan zoom. Peta 2D memakai perbaikan yang sama.
  - **Tombol Grafis** mematikan pasca-proses, memperkecil peta bayangan, dan menurunkan resolusi render — jaring pengaman kalau laptop presentasi tidak kuat, tanpa harus keluar dari 3D.
  - **Batas yang jujur:** ini render waktu-nyata 60 fps di browser, bukan render offline seperti V-Ray/Lumion yang menghitung satu frame berbijit-menit. Yang tidak ada dan tidak akan ada tanpa aset buatan desainer: tekstur foto, pagar besi tempa berukir, dan depth of field.
  - **Anggaran gambar:** detail boleh banyak, draw call tidak boleh. Geometri statis digabung per bahan (`mergeGeos`, ditulis sendiri agar tidak menambah dependensi) dan benda berulang jadi `InstancedMesh`. Hasilnya **122 draw call / 73k segitiga / 60 fps** — lebih detail daripada versi sebelumnya yang 465 draw call dengan 53k segitiga.
  - Karena geometri rumah sudah digabung, klik rumah diuji terhadap **kotak batas per rumah** (`V3.aabb`), bukan sinar ke mesh.
- **Teknis:**
  - Panel yang punya tombol hanya diganti isinya bila HTML-nya berubah, supaya klik tidak hilang.
  - Angka berjalan (hitung mundur, durasi) diperbarui di tempat setiap 250 ms.

## 11. Hak akses

| Data | Satpam | Pengurus | Pemilik (rumah sendiri) | Pemilik (rumah lain) |
|---|---|---|---|---|
| Status rumah | ✓ | ✓ | ✓ | ✓ |
| Nama pemilik & telepon | ✓ | ✓ | ✓ | – |
| Kontak darurat | – | ✓ | ✓ | – |
| Nama anggota keluarga | – | – | ✓ | – |
| Penanda butuh bantuan evakuasi | Saat insiden | Saat insiden | ✓ | – |
| Foto & video kamera rumah (termasuk panel Kamera) | – | – | ✓ | – |
| CCTV jalan & video kamera area umum | ✓ | ✓ | – | – |
| Kotak deteksi panel Kamera (tanpa video) | ✓ | ✓ | ✓ | ✓ |
| Log akses | – | ✓ | ✓ (rumahnya) | – |
| Verifikasi insiden | Saat gilirannya | ✓ | Maling/kebakaran rumahnya | – |
| Ubah ambang / pulihkan sensor | – | ✓ | – | – |

- Setiap pembukaan panel rumah atau tab dicatat di Log akses: waktu, siapa, rumah, bagian, hasil (penuh / terbatas / ditolak).
- Peran pemilik hanya melihat insiden rumahnya, insiden tingkat cluster, dan insiden yang menandai rumahnya.

## 12. Privasi

- Foto kamera dikirim ke Astra lewat server saat ada sinyal mencurigakan, dan ditampilkan hanya ke pemilik rumah itu. Peran lain melihat kotak "Privasi" dan teks penjelasan saja.
- Panel Kamera (F-33), keputusan pemilik proyek 29 Nov 2026: Astra juga menerima **satu frame tiap 30 dtk per kamera aktif**, termasuk kamera rumah, supaya api, asap, dan banjir terbaca tanpa menunggu sensor. Deteksi YOLO berjalan di browser dan frame-nya tidak keluar dari browser. Video kamera rumah tetap hanya untuk pemiliknya; peran lain hanya melihat kotak deteksi.
- Lima kamera rumah (keputusan pemilik proyek 29 Nov 2026): halaman depan, ruang tamu, ruang keluarga, dapur, dan **kamar tidur**. Kelima video hanya untuk pemilik rumah itu; satpam dan pengurus hanya menerima alert teks. Kamera kamar tidur ikut dipindai Astra tiap 30 dtk seperti kamera lain. Sensor jatuh di kamar & kamar mandi tetap radar tanpa gambar.
- Kamera juga dipakai untuk mendeteksi orang jatuh lewat pose (keputusan 29 Nov 2026, di kamera mana pun). Tanpa pengenalan wajah: YOLO hanya memberi kelas "person" dan titik tubuh. Yang dikirim ke orang lain tetap hanya "Blok X butuh bantuan medis".
- Prompt AI melarang pengenalan wajah dan tebakan identitas.
- Darurat medis: yang dikirim hanya "Blok X butuh bantuan medis".
- Data anak dan penyandang disabilitas: nama tidak tampil ke petugas, hanya penanda kebutuhan evakuasi saat insiden.
- Mode Langsung hanya mengirim gambar **fiktif** ke penyedia AI.
- Kalimat di slide: "**privasi sejak rancangan**".

## 13. Arsitektur dan layanan

```
Browser (statis dari public/, tanpa build)          Vercel Function api/index.js (router)
┌──────────────────────────────────────┐            ┌──────────────────────────────────────┐
│ index.html + css + js/*.js (klasik)  │  /api/ai   │ lib/handlers.js                       │
│  · mesin simulasi (aturan, skor)     │ ─────────► │  handleAi     → Lucif (OpenAI-compat.)│──► Astra 6.2
│  · peta isometrik canvas             │  /api/bmkg │  handleBmkg   → BMKG (cache CDN 2 mnt) │──► BMKG
│  · klien AI (antrean ≤10/menit)      │ ─────────► │  handleNotify → Telegram Bot API      │──► Telegram
│  · adapter BMKG (Putar ulang/Langsung)│ /api/notify│  handleHealth → fitur aktif apa saja  │
│  · frame CCTV fiktif (canvas → JPEG) │ ─────────► │  rahasia hanya di Environment Vars    │
└──────────────────────────────────────┘            └──────────────────────────────────────┘
   repo GitLab → integrasi Git Vercel → deploy otomatis
```

| Layanan | Dipakai? | Alasan |
|---|---|---|
| GitLab | Ya | Repo + CI uji ringan |
| Vercel Hobby | Ya | Gratis, integrasi GitLab, durasi fungsi cukup untuk panggilan AI. **Hanya untuk pemakaian pribadi non-komersial.** Kalau dikomersialkan, perlu paket Pro atau pindah hosting |
| Supabase | Tidak | Proyek gratis di-pause setelah 1 minggu tidak aktif. Semua state simulasi ada di browser |
| Telegram Bot | Opsional | Notifikasi ke HP juri/penonton |
| Three.js (CDN jsDelivr) | Ya, untuk F-26 | Pustaka 3D, gratis & sumber terbuka (MIT). Dimuat sebagai ES module lewat importmap dengan versi **dipatok** (`three@0.172.0`), tanpa langkah build. Pemuatannya **dua tahap**: inti (gagal → tombol 3D nonaktif, aplikasi tetap jalan) dan addon kualitas gambar (gagal → peta 3D tetap jalan, hanya tanpa efek) |
| onnxruntime-web 1.22.0 | Ya, untuk F-33 | Menjalankan model ONNX di browser (MIT). **Disalin ke `public/vendor/ort/`** supaya jalan tanpa internet; CDN jsDelivr versi yang sama hanya cadangan. WebGPU bila ada, WASM bila tidak. Thread WASM butuh header `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: credentialless` (vercel.json & tools/static.cjs) |
| Ultralytics YOLO26 nano + nano-pose | Ya, untuk F-33 | Model ONNX di `public/models/`, dibuat `scripts/export-models.sh` (imgsz 640). Lisensi **AGPL-3.0**: karena disajikan ke pengunjung, kode seluruh aplikasi harus tersedia publik (repo GitLab publik, berkas `LICENSE`), atau perlu lisensi Enterprise Ultralytics untuk pemakaian tertutup/komersial |

- Server dibuat sebagai **satu** fungsi agar cold start minimal.
- Handler memakai `Request → Response` standar, sehingga mudah dipindah ke hosting lain.

## 14. Struktur repo

```
public/
  index.html               LANDING PAGE (halaman depan untuk juri), disajikan di /
  masuk.html               halaman masuk akun demo (F-34), disajikan di /masuk; js/masuk.js, css/masuk.css
  css/transisi.css         transisi antarhalaman (View Transitions) untuk landing, masuk, dashboard
  js/14_akun.js            akun demo di dashboard: peran awal, chip akun, Keluar, gerbang layar penuh
  app.html                 dashboard simulasi: tata letak + urutan <script>, disajikan di /app
  css/tokens.css           token warna & tipografi, dipakai landing + dashboard
  css/landing.css          gaya landing page
  css/app.css              gaya dashboard (token diambil dari tokens.css)
  media/shots/*.jpg        tangkapan layar untuk landing page
  js/00_util.js            ikon SVG inline, esc(), rng(seed)
  js/01_data.js            cluster, 40 rumah (kavling 8,3 m), sensor, kontur elev()/zona(), fasilitas, jalan, pohon, lampu, titik kumpul, CCTV jalan
  js/02_engine.js          state S, penjadwal, insiden, skor, eskalasi, gerbang, skenario inti, akses, step(dt)
  js/03_scenarios_plus.js  darurat medis, kunci pintu milik pemilik, warga NPC
  js/04_ai.js              klien AI: mode, antrean/throttle, hasil rekaman, aiCam/aiRoadCam/aiSummary, Telegram
  js/05_bmkg.js            adapter BMKG + data putar ulang fiktif
  js/06_cctv.js            frame kamera fiktif (canvas → JPEG) + foto pengganti via manifest
  js/07_render.js          peta isometrik canvas, kamera, hit-test
  js/08_ui.js              semua panel
  js/09_main.js            init, loop requestAnimationFrame, delegasi event (atribut data-act)
  js/10_present.js         mode presentasi (F-24): babak Cerita 1 & 2 + sorotan otomatis
  js/11_mobile.js          tampilan HP (F-25): bar navigasi bawah untuk lebar < 900 px
  js/12_three.js           peta 3D (F-26): scene, kamera orbit & Keliling, klik rumah, siang/malam (F-30)
  js/13_hud3.js            lapisan pantau 3D (F-31): kisi, radar, jangkauan kamera, penanda rumah, jalur tanggapan
  media/cctv/manifest.json {"files":[]}  ← daftar foto pengganti (opsional)
  media/cctv/*.mp4         klip panel Kamera (F-33): Normal per kamera (depan, tamu, keluarga, dapur, tidur, jalan) + kejadian (maling, kucing, penyusup, lewat, api_dapur, jatuh_dapur, jatuh, kebakaran, banjir, hewan_liar) + KREDIT.md
  js/10_cctv_detect.js     panel Kamera (F-33): aturan murni CCTVR, aksi ke skenario lama, pemindaian Astra, privasi video
  js/cctv_worker.js        Web Worker: YOLO26 nano + nano-pose lewat onnxruntime-web, letterbox, NMS
  models/yolo26n*.onnx     model deteksi (AGPL-3.0)
  vendor/ort/              salinan onnxruntime-web 1.22.0 (MIT)
scripts/export-models.sh   ekspor ulang model YOLO ke ONNX (venv Python terpisah di .venv-yolo/)
LICENSE                    AGPL-3.0 (karena model YOLO)
api/index.js               satu Vercel Function: router /api/ai, /api/bmkg, /api/notify, /api/health
lib/handlers.js            logika server, prompt AI, validasi, pembatas laju
vercel.json                outputDirectory=public, rewrite /api/:path* → /api?path=:path*, maxDuration 30 dtk
package.json               "type":"module"; skrip static, server (vercel dev), test, check
                           (skrip server TIDAK boleh dinamai "dev": vercel dev akan memanggil dirinya sendiri)
.env.example               daftar variabel (tanpa nilai rahasia)
.gitlab-ci.yml             node:22-alpine → cek sintaks + npm test
tests/engine.test.cjs      memuat skrip 00–05 ke node:vm, menjalankan semua skenario (§21)
tests/present.test.cjs     memutar kedua cerita F-24 dan mencocokkan narasi dengan keadaan mesin
tests/view3d.test.cjs      penjaga arsitektur peta 3D (tidak mengubah simulasi, versi CDN dipatok)
tools/static.cjs           server statis lokal untuk `npm run static`: meniru cleanUrls Vercel, tanpa dependensi
tests/functions.test.mjs   menguji handler dengan fetch tiruan + router
tests/cctv.test.cjs        aturan deteksi CCTV (murni), aksi ke skenario lama, privasi video, penjaga statis F-33
```

- Proyeksi peta: putar titik dunia sebesar sudut `a` di sekitar pusat (60, 66), lalu `sx = rx·k`, `sy = ry·k·q − z·k·zf`.
  - Isometrik: q = 0,5, zf = 0,85, a = 45°.
  - Atas: q = 1, zf = 0, a = 0.
  - Kedalaman = ry. Objek diurutkan dari belakang ke depan (painter's algorithm).
  - Dinding hanya digambar bila normalnya menghadap kamera.

## 15. Model data (ringkas)

```js
S = { t, speed, running, role:'satpam'|'pengurus'|'pemilik', ownerHouse, net,
      sop:{1:{ambang:0.40}, 2:{ambang:0.70}}, delay:{ai,verif,tempuh,lepas,gempa},
      incs:[Incident], logs:[{t,inc,phase,who,text}], access:[...], phone:[{t,inc,who,text,houses,act,sent}],
      gate:'terbuka'|'ditahan'|'terkunci', gateWhy, gateSince, gateManual,
      sp:{x,y,path}, intr:{...}|null, flood:{w,rain,score,cat,patok}|null, quake, petir, med,
      npc:[{kind,x,y,path,speed,mode}], ball, wave:[{x,y,t,c}], lockSug:{houseId:incId},
      roadFrame:{img,patok}|null, drawer:{open,id,tab}, metrics:{...} }
House = { id, blok, no, cx, cy, rowCy, face:'N'|'S', road, lantai, roof:'datar'|'miring', w,
          tipe, lt, lb, kt, km, va, risk, evak, owner:{n,u,k,tel}, darurat:{n,tel}, mem:[[nama,hubungan,umur,catatan]],
          lvl, note, power, siren, lamp, fire, fld, door:'terkunci'|'tidak terkunci'|'dibuka otomatis'|..., kosong, sens:{key:{state,bat,loc,last}} }
```

**Metrik:** total insiden, ditahan otomatis, alarm palsu, butuh keputusan manusia, eskalasi, median waktu ke aksi pertama, notifikasi tertunda, tak terdeteksi, dan pemakaian AI. Diberi label "asumsi · hasil simulasi, bukan data lapangan".

## 16. Lapisan AI

**Mode**
- **Putar ulang** (default): hasil Astra yang direkam, diberi label "(putar ulang)". Mode ini aman untuk link publik dan tidak memakan kuota.
- **Langsung**: aktif setelah presenter memasukkan kode presenter (disimpan di sessionStorage). Browser memanggil `/api/ai`.

**Aturan klien**
- Satu panggilan berjalan sekaligus, dengan jeda ≥ 6 dtk (±10 per menit). Antrean maksimal 4 (yang tertua dibuang).
- Timeout 20 dtk. Kalau gagal, sistem memakai hasil rekaman dengan label "AI gagal (alasan) → hasil rekaman".
- Output AI = penjelasan saja. Skor tetap dari aturan.

**Kapan AI dipanggil**
- `cctv_rumah`: setiap sinyal kamera rumah (maling, kebakaran, alarm palsu kucing).
- `cctv_jalan`: setiap patok berganti ke kuning/merah.
- `cctv_scan` (F-33): satu frame panel Kamera tiap 30 dtk per kamera aktif (pertama 4 dtk setelah klip mulai). Label dipetakan ke skenario oleh tabel tetap di browser: `api`/`asap` → kebakaran, `banjir` → banjir, `hewan_liar` → hewan liar, `orang_jatuh` → darurat medis; `aman`/`lainnya` tidak memicu apa pun. Jeda 60 dtk per aturan per kamera.
- `cctv_rumah` juga dipanggil saat aturan YOLO di panel Kamera memicu, dengan frame asli 640×360 untuk penjelasan.
- Putar ulang: hasil `cctv_scan` direkam per klip (`CDREPLAY`), tanpa API.
- `ringkasan`: saat insiden ditutup (Langsung saja, dan internet tersambung).
- Perkiraan: kurang dari 20 panggilan per demo lengkap, ditambah ±2 per menit selama panel Kamera terbuka. Semua lewat antrean klien yang sama (≤ 10 per menit).

**Hasil rekaman (Putar ulang)**

| Kunci | Isi |
|---|---|
| orang | label orang_tak_dikenal, yakin 0,86. "Satu orang dewasa berpakaian gelap di halaman belakang, bergerak ke arah jendela. Bukan hewan. Tidak dikenali (sistem tidak memakai pengenalan wajah)." Saran: "Satpam cek lapangan, jangan menghadapi sendirian." |
| kucing | hewan, 0,81. "Objek kecil berkaki empat, kemungkinan kucing, bergerak dekat pagar. Tidak ada orang." |
| asap | asap, 0,74. "Asap abu-abu tebal keluar dari atap bagian belakang. Api terbuka tidak terlihat dari sudut kamera ini." |
| jalan_kuning | genangan, patok kuning, 0,78. "Jalan tergenang merata, air mencapai batas KUNING pada patok." |
| jalan_merah | genangan, patok merah, 0,80. "Air mencapai batas MERAH pada patok dan mulai masuk halaman rumah sisi barat." |

**Prompt sistem** (ada di server, persis seperti ini):

`cctv_rumah` (dengan gambar):
```
Kamu adalah modul visi untuk sistem keamanan perumahan RumahKita (simulasi, data fiktif).
Baca SATU foto kamera luar rumah. Jelaskan apa yang terlihat secara netral dan singkat.
Larangan: jangan mengenali wajah atau identitas, jangan menebak ras/etnis/agama, jangan menuduh. Jelaskan perilaku dan objek saja.
Balas HANYA JSON valid tanpa teks lain:
{"label":"orang_tak_dikenal|orang|hewan|kendaraan|asap|api|kosong|tidak_jelas","yakin":0.0-1.0,"ringkas":"maks 35 kata, bahasa Indonesia","saran":"maks 15 kata untuk satpam"}
```
`cctv_jalan` (dengan gambar):
```
Kamu adalah modul visi untuk pemantauan genangan di jalan perumahan (simulasi, data fiktif).
Di foto ada patok meteran berwarna: hijau (bawah), kuning (tengah), merah (atas). Tentukan warna TERTINGGI yang sudah tersentuh air.
Kamera hanya pendapat kedua; jangan menebak tinggi air dalam cm bila patok tidak terlihat.
Balas HANYA JSON valid tanpa teks lain:
{"label":"genangan|kering|tidak_jelas","patok":"hijau|kuning|merah|tidak_terlihat","yakin":0.0-1.0,"ringkas":"maks 30 kata, bahasa Indonesia","saran":"maks 15 kata untuk warga"}
```
`cctv_scan` (dengan gambar):
```
Kamu adalah modul visi untuk sistem keamanan perumahan RumahKita (simulasi, data fiktif).
Baca SATU frame kamera (kamera luar rumah atau kamera area umum). Pilih SATU label yang paling menggambarkan kejadian:
api = nyala api terlihat; asap = asap tebal tanpa api terlihat; banjir = jalan atau halaman tergenang air; hewan_liar = hewan liar atau berbahaya (ular, biawak, monyet, anjing liar, dll.); orang_jatuh = orang terbaring di lantai/tanah dan tampak tidak bergerak; aman = tidak ada kejadian penting (termasuk kucing atau hewan peliharaan); lainnya = ada hal lain yang perlu dilihat manusia.
Larangan: jangan mengenali wajah atau identitas, jangan menebak ras/etnis/agama, jangan menuduh, jangan menyebut penyakit. Jelaskan perilaku dan objek saja.
Balas HANYA JSON valid tanpa teks lain:
{"label":"api|asap|banjir|hewan_liar|orang_jatuh|aman|lainnya","yakin":0.0-1.0,"ringkas":"maks 30 kata, bahasa Indonesia","saran":"maks 15 kata untuk satpam"}
```
Server memaksa label di luar daftar menjadi `lainnya` dan menjepit `yakin` ke 0–1, supaya teks bebas dari model tidak pernah dipetakan ke aksi.

`ringkasan` (teks saja; konteks berisi jenis, rumah, durasi, skor, hasil, dan maks 14 baris log tanpa nama):
```
Kamu menulis ringkasan penutup insiden untuk pengurus perumahan (simulasi, data fiktif).
Gunakan bahasa Indonesia yang awam. Jangan menyebut nama orang atau penyakit. Jangan mengarang fakta di luar log.
Balas HANYA JSON valid: {"ringkas":"maks 60 kata","saran":"maks 20 kata, satu perbaikan untuk ke depan"}
```

**Lucif**
- Dokumentasi publik Lucif tidak ditemukan saat riset. Base URL, nama model, dan format API **harus dicek di dashboard Lucif**.
- Server mendukung dua format lewat `AI_API_STYLE`:
  - `chat`: `POST {base}/chat/completions` dengan pesan `system` dan pesan `user` berisi `[{type:'text'},{type:'image_url',image_url:{url:dataURL}}]`. `response_format` json_object hanya dikirim bila `AI_JSON_MODE=1`.
  - `responses`: `POST {base}/responses` dengan `instructions`, input `[{type:'input_text'},{type:'input_image',image_url}]`, dan `reasoning.effort = AI_REASONING || 'low'`.
- Parser balasan: ambil teks dari `choices[0].message.content` atau `output_text`, lalu cari objek `{…}` pertama (toleran terhadap pembungkus ```json). Balasan harus punya `ringkas`.

## 17. Kontrak API server

| Rute | Metode | Masukan | Keluaran |
|---|---|---|---|
| `/api/ai` | POST | Header `x-demo-pass`. Body `{task:'cctv_rumah'|'cctv_jalan'|'cctv_scan'|'ringkasan', ctx:{…}, image?:dataURL}` | `{ok:true,data:{…},model,ms}` atau `{ok:false,error}` |
| `/api/bmkg?src=gempa|cuaca` | GET | – | `{ok:true,source:'BMKG',url,fetchedAt,data}` dengan `Cache-Control: public, s-maxage=120, stale-while-revalidate=60` |
| `/api/notify` | POST | Header `x-demo-pass`. Body `{text}` (maks 400 karakter) | `{ok}`. Dikirim ke Telegram dengan awalan `[SIMULASI RumahKita] ` |
| `/api/health` | GET | – | `{functions:true,host:'vercel',ai,model,telegram,bmkgCuaca}`. Hanya boolean, tanpa rahasia |

**Validasi `/api/ai`**

| Kondisi | Status |
|---|---|
| `AI_API_KEY` atau `DEMO_PASSCODE` kosong | 503 |
| Kode presenter salah | 401 |
| Lebih dari 12 request/menit per IP (`x-forwarded-for`) | 429 |
| Task tidak dikenal, atau gambar bukan data URL jpeg/png/webp | 400 |
| `ctx` > 4000 karakter atau gambar > 1,5 MB | 413 |
| Galat penyedia | 502 |
| Timeout 25 dtk | 504 |

**Environment Variables:** `AI_API_KEY`, `AI_BASE_URL` (Lucif: `https://lucif.ai/v1`), `AI_MODEL` (isi dengan model yang benar-benar ada di paket; cek `GET {AI_BASE_URL}/models`. Default kode `gpt-6.2-astra` hanya cadangan dan akan 502 bila paket tidak membukanya), `AI_API_STYLE` (`chat` / `responses`), `AI_JSON_MODE`, `AI_REASONING`, `DEMO_PASSCODE`. Opsional: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `BMKG_ADM4`.

**`vercel.json`:**
```json
{ "framework": null, "outputDirectory": "public",
  "rewrites": [{ "source": "/api/:path*", "destination": "/api?path=:path*" }],
  "functions": { "api/index.js": { "maxDuration": 30 } },
  "headers": [{ "source": "/(.*)", "headers": [
    { "key": "Cross-Origin-Opener-Policy", "value": "same-origin" },
    { "key": "Cross-Origin-Embedder-Policy", "value": "credentialless" } ] }] }
```
Router di `api/index.js` (`export default { fetch(request) }`) mengambil nama rute dari `?path=` atau dari pathname, lalu memanggil handler dengan `process.env`. Rute yang tidak dikenal mengembalikan 404.

## 18. Adapter BMKG

| Data | Sumber (Langsung) | Catatan |
|---|---|---|
| Gempa terkini | `https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json` → `Infogempa.gempa` (Magnitude, Wilayah, Kedalaman, Tanggal, Jam, Dirasakan) | Tanpa kunci |
| Prakiraan cuaca | `https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=<BMKG_ADM4>` → `data[0].cuaca` diratakan, ambil 3 slot berikutnya (`local_datetime`, `weather_desc`, `t`, `tp`). Hujan: tp ≥ 10 tinggi, ≥ 2 sedang | `BMKG_ADM4` berformat `NN.NN.NN.NNNN` |
| Peringatan dini gempa | Tidak ada API publik | Slot abu-abu berlabel **SIMULASI** |

**Putar ulang (fiktif)**
- Gempa: M5,6, "78 km BaratDaya Kab. Fiktif", kedalaman 12 km, dirasakan "III Kota Fiktif".
- Cuaca:

| Jam | Cuaca | Suhu | Hujan |
|---|---|---|---|
| 22:00 | Hujan Lebat | 24°C | tinggi |
| 23:00 | Hujan Petir | 23°C | tinggi |
| 00:00 | Hujan Sedang | 23°C | sedang |

- Peringatan: "Waspada hujan lebat disertai petir & angin kencang 1–3 jam ke depan (contoh)."

**Label sumber**
- Setiap kartu diberi "Sumber: BMKG" bila datanya langsung, atau "DATA FIKTIF" bila putar ulang. Cuaca dan gempa diberi label masing-masing.
- Kalau mode Langsung gagal, panel kembali ke putar ulang disertai pesan.
- Pemakaian ulang data BMKG untuk produk komersial perlu **izin tertulis** (PTSP BMKG). Untuk lomba, default demo adalah Putar ulang.

**Kalimat slide:** "Peringatan dini gempa BMKG (InaEEWS) belum tersedia sebagai layanan publik, sehingga belum ada API yang bisa dihubungkan. RumahKita sudah menyiapkan jalurnya dan akan mengaktifkannya begitu BMKG membukanya."

## 19. Frame CCTV simulasi

- Digambar di canvas 640×360, lalu diubah ke JPEG kualitas 0,72.
- Isi gambar per adegan:
  - **orang:** halaman belakang malam (dinding, jendela, pintu, rumput, pagar, cahaya lampu) dengan siluet orang.
  - **kucing:** halaman yang sama dengan siluet kucing.
  - **asap:** atap dengan gumpalan asap abu-abu.
  - **jalan:** jalan tergenang, hujan, dan patok meteran hijau (0–0,35), kuning (0,35–0,65), merah (0,65–1). Tinggi air mengikuti `w`.
- Semua frame diberi derau dan stempel `CAM-<id> <jam> SIMULASI · DATA FIKTIF`.
- Foto pengganti opsional: `public/media/cctv/{orang,kucing,asap,jalan_kuning,jalan_merah}.jpg`, dimuat hanya bila terdaftar di `manifest.json`. Hanya rekaman sendiri yang fiktif dan disetujui semua orang di dalamnya.

### 19.1 Klip panel Kamera (F-33)

| Klip | Isi | Dikenali oleh |
|---|---|---|
| `maling.mp4` | Render peta 3D sendiri: kamera di sudut atas dinding depan A3, malam (inframerah), tokoh 3D masuk dari pintu pagar | YOLO `person` di zona halaman ≥ 3 dari 5 frame + rumah kosong |
| `kucing.mp4` | Kucing di pagar taman (stok Pixabay) | YOLO `cat`, tanpa orang → alarm palsu |
| `jatuh.mp4` | Render peta 3D: CCTV titik kumpul, manekin 3D berjalan, jatuh, lalu diam ±13 dtk | Pose: bahu→pinggul mendatar (< 40°) dan diam ≥ 5 dtk; pose berbaring didahulukan dari benda tegak |
| `kebakaran.mp4` | Foto stok rumah terbakar + animasi asap & api | Astra `api` |
| `banjir.mp4` | Jalan tergenang siang hari (stok Pexels) | Astra `banjir` |
| `hewan_liar.mp4` | Render peta 3D: ular menyeberang di zebra cross dekat simpang boulevard | Astra `hewan_liar` (ular tidak ada di kelas COCO) |

- Semua 640×360, 25 fps, tanpa suara, diputar berulang. Asal tiap klip di `public/media/cctv/KREDIT.md`.
- **Tidak ada orang sungguhan.** Tokoh di klip maling dan jatuh adalah tokoh 3D hasil render dari peta cluster ini sendiri, dengan sudut kamera CCTV (dipasang tinggi, lensa sedikit cembung). Klip pengganti harus rekaman sendiri yang fiktif dan disetujui semua orang di dalamnya.
- Zona halaman: titik kaki kotak orang di 30–100% tinggi frame.
- Mode presentasi Cerita 1 membuka panel Kamera A3 dengan klip maling; alur maling dimulai oleh aturan kamera. Kalau deteksi belum memicu dalam 10 dtk, tombol skenario Maling yang sama dipakai dan narasinya menyebut itu.

## 20. Deploy (gratis, Vercel)

1. Push repo ke GitLab.
2. Di Vercel, pilih Add New → Project dan import dari GitLab.
   - Framework Preset: *Other*
   - Build Command: kosong
3. Isi Environment Variables (Production & Preview), lalu **Redeploy**.
4. Telegram (opsional): buat bot lewat @BotFather, masukkan bot ke grup, lalu ambil `chat_id` lewat `getUpdates`.
5. Lokal:
   - `npm run static` (http://localhost:8080) menjalankan semua fitur dalam mode Putar ulang.
   - `npm run server` (`vercel dev`, http://localhost:3000) membutuhkan `.env.local`.
6. Cek: `/api/health` → `functions:true`, dan `/api/bmkg?src=gempa` → JSON.

## 21. Pengujian dan kriteria terima

**`tests/engine.test.cjs`** (Node `vm`, tanpa browser). Uji wajib:
- Setiap skenario (maling A3, kebakaran B5, banjir, gempa, cuaca, medis C1 dan A1, alarm palsu) berjalan 160 dtk simulasi dengan verifikasi otomatis satpam. Hasilnya insiden tertutup dan linimasa terisi.
- Kebakaran A3: kunci pintu menjadi "dibuka otomatis" dan gerbang terbuka.
- Maling A3: gerbang terkunci dan hanya satpam yang membuka (tidak lepas setelah 2 menit); rumah kosong **langsung** terkunci di Siaga 1, rumah berpenghuni **tidak** dikunci otomatis; semua rumah diberi pilihan dan seluruh warga menerima alert `pilihkunci`; pemilik di rumah → pintu target tidak dikunci; pemilik bisa "tetap kunci" / membuka, penghuni bisa mengunci / membiarkan.
- Kebakaran: kunci tetangga dilepas, satpam punya 2 menit, alarm palsu memulihkan kunci. Gempa: semua kunci dilepas dan maling tidak bisa mengunci. Banjir: pengurus memutuskan, satpam menerima peta, alert per rumah. Cuaca ekstrem: gerbang & kunci tidak berubah.
- Medis C1: penghuni bisa membatalkan dalam 30 dtk (hasil "palsu").
- Pemilik A3 tidak bisa mengunci pintu B4.
- Banjir: zona rendah mencapai level ≥ 2, dan zona tinggi tidak pernah ≥ 1.
- Cluster berisi 40 rumah.
- Gempa dikonfirmasi: ≥ 8 NPC berada di titik kumpul dalam 60 dtk.

**`tests/functions.test.mjs`** (fetch tiruan):
- Balasan chat yang dibungkus ```json terbaca.
- URL dan model benar, dan gambar terkirim sebagai `image_url`.
- Kode presenter salah → 401. Task tak dikenal → 400. Gambar bukan data URL → 400.
- Format `responses` mengirim `reasoning.effort`.
- Tanpa kunci → 503.
- Health tidak membocorkan rahasia.
- Router: `/api?path=health` dan `/api/health` → 200, rute tak dikenal → 404.

**`tests/present.test.cjs`** (vm + DOM tiruan): memutar kedua cerita F-24 dari awal sampai penutup dan memeriksa bahwa narasi tiap babak cocok dengan keadaan mesin saat itu (skor sudah naik, gerbang benar ditahan, saran kunci sudah terkirim, patok sudah kuning, gerbang dibuka saat banjir Siaga 2 meski maling minta ditahan, dan tidak ada pintu warga yang terkunci otomatis).

**`tests/cctv.test.cjs`** (vm, tanpa browser): aturan deteksi murni (orang ≥ 3 dari 5 frame + rumah kosong → maling; rumah berpenghuni → diabaikan; hanya kucing/anjing → alarm palsu; hewan liar di area umum → satpam; berbaring & diam ≥ 5 dtk → medis; jeda 60 dtk per aturan per kamera; label Astra → skenario), aksi memulai alur lama di rumah kamera yang benar, privasi video per peran, serta penjaga statis (CDN dipatok, YOLO di Worker, label DATA FIKTIF, klip & model ada). `tests/functions.test.mjs` juga menguji task `cctv_scan`: label di luar daftar → `lainnya`, tanpa gambar → 400, gambar > 1,5 MB → 413.

**`tests/view3d.test.cjs`** (pemeriksaan statis, karena WebGL tidak bisa dijalankan di Node): memastikan modul 3D tidak pernah menulis ke state simulasi `S` atau mengubah keadaan rumah, memakai data denah bersama dan tidak menyalinnya, menyediakan jalan keluar kembali ke peta 2D, serta memuat Three.js dengan versi yang dipatok dan menangkap kegagalannya.

**Kriteria terima demo**
- [x] Cerita 1 dan Cerita 2 (§4) berjalan sampai selesai tanpa galat konsol, dalam mode Putar ulang tanpa server. Diuji otomatis di `tests/present.test.cjs` + Chrome (satu-satunya galat konsol adalah 404 `/api/health`, wajar tanpa server).
- [x] Peran pemilik tidak melihat foto atau nama rumah lain.
- [x] Tampilan rapi di 1366×768 dan 1920×1080 (diperiksa di Chrome). **fps belum diukur** di laptop presentasi — perlu dicek sendiri sebelum lomba.
- [x] Mode Langsung dengan kunci Lucif asli: `cctv_rumah` 3,3 dtk dan `cctv_jalan` 8,4 dtk, keduanya JSON valid (diuji 26 Nov 2026 lewat `vercel dev` + Chrome). Pembacaan patok oleh AI cocok dengan sensor.
- [x] Panel Kamera (F-33), diuji 29 Nov 2026 di Chrome lokal: klip maling memicu alur maling dari deteksi YOLO, kucing → alarm palsu, jatuh → darurat medis, monyet → satpam diberi tahu; dengan Lucif asli Astra membaca kebakaran `api` 0,97 dan banjir `banjir` 0,97. YOLO: 74–81 ms/frame (WebGPU), 216 ms (WASM 4 thread), peta 3D tetap 60 fps.
- [ ] Panel Kamera di Vercel dan di laptop presentasi (cek WebGPU; `?wasm=1` untuk mencoba mode cadangan).
- [x] Mode Langsung BMKG di Vercel menampilkan gempa terkini dengan "Sumber: BMKG".

## 22. Urutan kerja

| # | Milestone | Selesai bila |
|---|---|---|
| M1 ✅ | Kerangka: `index.html`, CSS tema gelap, `00_util`, `01_data` (20 rumah, kontur, fasilitas), `package.json`, `vercel.json` | Halaman tampil, `npm run check` lulus |
| M2 ✅ | Mesin: state, penjadwal, insiden, skor, eskalasi, gerbang, akses, `step()` + skenario maling & kebakaran | Uji mesin maling/kebakaran/akses lulus |
| M3 ✅ | Peta: proyeksi isometrik, rumah modern, jalan, kontur, fasilitas, pohon, lampu, interaksi, hit-test | Klik rumah membuka panel, 60 fps |
| M4 ✅ | UI panel: insiden + verifikasi, tab, linimasa, alur, gerbang, panel rumah per peran | Cerita 1 bisa dimainkan penuh |
| M5 ✅ | Banjir + CCTV jalan + gempa + cuaca + medis + alarm palsu + sensor mati + internet putus + NPC | Semua uji mesin lulus, Cerita 2 berjalan |
| M6 ✅ | Lapisan AI klien (putar ulang dulu) + frame CCTV + adapter BMKG (putar ulang) | Demo lengkap tanpa server |
| M7 ✅ | Server Vercel: `lib/handlers.js`, `api/index.js`, uji functions, deploy, isi variabel | `/api/health` OK, mode Langsung diuji dengan kunci Lucif |
| M8 ✅ | Mode presentasi (F-24), tampilan HP (F-25), perapian 1366×768, rekam layar cadangan | Kriteria terima §21 terpenuhi (kecuali rekam layar cadangan — dibuat manual oleh presenter) |
| M9 ✅ | Tema terang enterprise + peta 3D (F-26) dengan mode Keliling | 60 fps di Chrome pada 1366×768, peta 2D tetap berfungsi sebagai cadangan |
| M10 ✅ | Kepadatan kavling nyata (40 rumah), kelengkapan cluster, siang/malam (F-30), lapisan pantau (F-31) | 362 draw call · 347 rb segitiga · 60 fps saat pantau + malam + kebakaran + banjir berjalan bersamaan |
| M11 ✅ | Gerbang sisi utara, bundaran bertugu, lingkungan pinggir kota, audit pergerakan | 386 draw call · 415 rb segitiga · 60 fps; 0 dari 432 sampel kendaraan keluar badan jalan |

## 23. Bisnis (bahan deck)

**Kaitan ke BTN**
- Rantainya: BTN membiayai KPR, developer membangun cluster, dan warga tinggal di dalamnya.
- **Developer** memasang RumahKita di **semua rumah** saat membangun. Biaya alat masuk ke biaya pembangunan, seperti pagar, gerbang, dan pos satpam, dan developer mendapat nilai jual tambah ("cluster siaga").
- **Warga** tidak membeli paket. Biaya operasional (perawatan, cloud, AI) masuk ke **IPL yang sama rata**, seperti iuran satpam dan lampu jalan.
- **BTN** mendapat produk KPR yang berbeda dari pesaing dan aset jaminan yang lebih terlindungi dari maling, kebakaran, dan banjir. BTN juga bisa menawarkan pembiayaan untuk developer atau cluster lama yang ingin memasang (retrofit).
- **Tidak ada paket bertingkat.** Rumah subsidi mendapat perlindungan yang sama, dan ini menjawab pilar *Access*.
- Jawaban bila juri bertanya "kenapa keselamatan harus bayar?": *"Warga tidak membeli keselamatan. Perlindungannya sama untuk semua rumah dan sudah terpasang sejak rumah dibangun. Yang dibayar bersama hanya perawatan, lewat IPL, sama seperti gaji satpam dan listrik lampu jalan."*

**Model bisnis.** Angka diisi setelah survei harga marketplace.

| Komponen | Isi | Rumus |
|---|---|---|
| Biaya awal per rumah | Satu set alat yang sama + pasang (ditanggung developer) | Σ harga sensor + jasa |
| Biaya awal per cluster | Hub, sirine, palang gerbang, CCTV jalan + patok | per cluster |
| Biaya bulanan | Cloud (gratis s.d. batas), AI per panggilan, notifikasi, perawatan | per rumah/bulan |
| Pendapatan | Kontrak pemasangan dengan developer + biaya operasional dari IPL (sama rata) | per proyek + per rumah/bulan |
| Kelayakan | Tambahan biaya per rumah vs harga rumah, komponen IPL per bulan | % harga rumah, Rp/bulan |

**Pembanding**

| | CCTV biasa | Smart home per rumah | **RumahKita** |
|---|---|---|---|
| Cakupan | 1 titik | 1 rumah | **1 cluster** |
| Tetangga & satpam ikut tahu | – | – | ✓ |
| Keputusan manusia berjenjang | – | – | ✓ |
| Banjir, gempa, cuaca (BMKG) | – | Sebagian | ✓ |
| Video keluar rumah | Sering | Ke cloud | **Tidak, hanya teks alert** |

**Sustainability.** Banjir dan cuaca ekstrem diposisikan sebagai *adaptasi perubahan iklim untuk perumahan*. Kontur zona rendah/tinggi menunjukkan perencanaan berbasis risiko.

**Bukti.** Tidak ada wawancara lapangan. Untuk deck, kutip data publik (misalnya statistik kriminalitas BPS dan data kejadian banjir BNPB) lengkap dengan sumbernya. Belum dikumpulkan.

## 24. Risiko dan catatan

- Izin BMKG untuk penggunaan komersial (PTSP).
- Vercel Hobby hanya untuk pemakaian non-komersial.
- Tanggung jawab: RumahKita **membantu, bukan menggantikan**, satpam, damkar, dan ambulans.
- Alarm palsu dan cakupan sensor. Biaya satu set alat harus cukup murah untuk rumah subsidi.
- Lucif belum terverifikasi. Kirim hanya data fiktif, dan siapkan fallback putar ulang.
- YOLO berlisensi AGPL-3.0 (F-33): repo harus publik selama model dipakai, atau model diganti / lisensi Enterprise sebelum dikomersialkan.
- Deteksi lokal bergantung pada perangkat pengunjung: tanpa WebGPU jauh lebih lambat. Unduhan pertama panel Kamera ±43 MB (model + mesin), disajikan dari situs sendiri.
- Kontur dan semua angka simulasi adalah rekaan dan asumsi.
- Pemilik proyek berstatus PNS, jadi perlu mengecek aturan instansi tentang keikutsertaan lomba dan usaha.

## 25. Sumber

- Vercel Hobby plan (gratis, pribadi non-komersial, durasi fungsi maks 300 dtk): https://vercel.com/docs/plans/hobby
- Vercel fair use guidelines (komersial butuh Pro/Enterprise): https://vercel.com/docs/limits/fair-use-guidelines
- Vercel Functions tanpa framework: https://vercel.com/docs/functions/quickstart?framework=other
- Supabase project pausing: https://supabase.com/docs/guides/platform/free-project-pausing
- BMKG data terbuka gempa: https://data.bmkg.go.id/ · prakiraan cuaca: https://api.bmkg.go.id/
