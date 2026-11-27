# CLAUDE.md — RumahKita

Simulasi pusat komando keamanan tingkat cluster perumahan untuk lomba BTN Housingpreneur Batch 3. Spesifikasi lengkap ada di `PRD.md`.

**Status repo (26 Nov 2026):** milestone M1–M8 di PRD §22 selesai dan lulus uji. Situs sudah di-deploy ke Vercel dan Environment Variables sudah terisi.

Dua catatan yang masih terbuka:
- **Model AI.** `gpt-6.2-astra` yang ditulis di PRD **tidak ada** di paket Lucif yang dipegang (`LX-400-PLAN`). Yang dipakai sekarang `claude-lucif-flash`. Sebelum mengganti `AI_MODEL`, cek dulu `GET https://lucif.ai/v1/models`.
- **Belum diukur:** fps di laptop presentasi, dan bot Telegram (F-23) belum dibuat.

Baca §5 (prinsip) dan §7 (aturan) sebelum mengubah logika.

## Perintah
- `npm run static`: buka http://localhost:8080 (tanpa fungsi /api, AI & BMKG mode Putar ulang). Server kecil tanpa dependensi di `tools/static.cjs`, **bukan** `python3 -m http.server` lagi: aturan URL-nya harus sama dengan Vercel (lihat bawah), kalau tidak tautan landing page mati saat demo luring.
- `npm run server`: Vercel lokal (`vercel dev`) dengan fungsi /api di http://localhost:3000. Butuh `.env.local` (salin dari `.env.example`) dan login Vercel CLI. **Skripnya tidak boleh dinamai `dev`** — `vercel dev` akan membaca skrip itu dan memanggil dirinya sendiri (`DEV_RECURSIVE_INVOCATION`).
- `npm test`: uji mesin (vm) + uji mode presentasi + uji Functions (fetch tiruan). Wajib lulus sebelum commit.
- `npm run check`: cek sintaks semua file `public/js/*.js`

## Arsitektur singkat
- **URL tanpa `.html`.** `vercel.json` memakai `cleanUrls: true`, jadi dashboard tampil sebagai `/app` dan `/app.html` dialihkan 308 ke sana. `trailingSlash: false` **wajib** menyertainya: pada `/app/` semua tautan relatif (`css/…`, `js/…`) akan dicari di dalam `/app/` dan halaman gagal dimuat seluruhnya. Tulis tautan internal sebagai `/app`, bukan `app.html`. `tools/static.cjs` menirukan aturan yang sama supaya mode statis berperilaku persis seperti produksi.
- **Dua halaman:** `public/index.html` = landing page (statis, tanpa JS aplikasi), `public/app.html` = dashboard simulasi (disajikan di `/app`). Token warna bersama di `public/css/tokens.css` — dimuat **sebelum** `landing.css`/`app.css` di kedua halaman.
  Landing page punya gaya sendiri: kertas abu hangat, lembar putih di tengah, garis rambut, tipografi
  display (Instrument Sans), dan gambar penuh lebar. Permukaan dan teksnya memakai token `--l-*` yang
  didefinisikan di `landing.css`, jadi mengubahnya tidak menyentuh dashboard. Warna status tetap dari
  `tokens.css` dan di halaman ini hanya muncul sebagai titik kecil.
- Tanpa build, tanpa framework. `public/js/*.js` adalah **skrip klasik** yang dimuat berurutan (00 → 09) dan berbagi scope global. Jangan ubah ke ES module kecuali seluruh proyek dipindah sekaligus.
- State utama: `S` (02_engine.js). Rumah: `H[id]` dan `HL[]`. Penjadwal waktu simulasi: `after()` / `incAfter()`. Langkah waktu: `step(dt)`.
- UI digambar ulang lewat `mark('key')` lalu `flushUI()`. Peta (canvas) digambar setiap frame.
- **Tema terang, gaya editorial.** Dashboard dan landing page memakai satu bahasa visual:
  kertas abu hangat, panel putih, garis rambut, sudut 2–3 px, nyaris tanpa bayangan, dan
  tipografi display (`--disp`, Instrument Sans) untuk angka besar dan judul. **Aksi utama
  memakai hitam, bukan biru** (`--pri`), dan warna hanya dipakai untuk status, supaya satu
  warna hanya punya satu arti. Warna hanya lewat token: `:root` di `public/css/tokens.css`
  untuk permukaan dan teks, `MAPC` di `07_render.js` untuk peta 2D. Jangan tulis warna langsung di fungsi gambar. Warna status (`SC[]` di 02_engine.js) dipakai UI **dan** peta sekaligus — mengubahnya berdampak ke dua tempat, dan `SC[].c` harus tetap kontras ≥ 4.5:1 di atas putih.
- **Tata letak pusat komando (≥ 1181 px).** Peta mengisi seluruh layar (`#center` dan `#mapwrap`
`position:fixed; inset:0`) dan panel mengambang di atasnya: kontrol di kiri, insiden di kanan,
linimasa di bawah tengah. Lebarnya ada di `--pL`/`--pR`, dan jalur overlay dihitung dari keduanya
lewat `--laneL`/`--laneR`, jadi mengubah lebar panel tidak perlu menyentuh tempat lain. Di bawah
1181 px tata letak lama (tiga kolom, lalu bertumpuk, lalu tampilan HP) tetap dipakai.

Peta 3D menjadi tampilan awal begitu Three.js siap (`three3DBoot` memanggil `three3DEnter()` kalau
`V3.userView` masih false), dan `three3DFit()` menghitung jarak kamera dari ukuran cluster dan rasio
layar. Kalau WebGL atau CDN gagal, peta 2D tetap yang tampil.

**Overlay peta punya jalur sendiri, dan jalurnya padat.** Bilah tampilan sendirian di baris atas
karena selebar ~540 px saat mode 3D aktif; pita status di bawahnya; legenda, keadaan gerbang, dan
meter banjir di baris bawah. Mode presentasi menaikkan kartu gerbang ke kanan atas dan
menyembunyikan bilah tampilan, karena saat itu tampilan diatur naskah. Tombol **Peta saja**
(`data-act="focus"`) menyembunyikan semua panel lewat kelas `body.focus`. Kalau menambah tombol di
bilah tampilan atau kartu baru di peta, ukur ulang pada 1181, 1280, 1366, dan 1512 px, mode 2D dan
3D, termasuk saat mode presentasi berjalan.

Selalu pakai `setHTML(el, html)` (08_ui.js) untuk panel yang punya tombol. Fungsi ini mencegah klik hilang karena DOM diganti setiap 250 ms. Angka berjalan memakai atribut `data-dl` / `data-st`, yang diisi `updateLive()`.
- Event memakai delegasi lewat atribut `data-act` di `09_main.js`.
- `10_present.js` (mode presentasi), `11_mobile.js` (tampilan HP < 900 px), `12_three.js` (peta 3D), dan `13_hud3.js` (lapisan pantau) dimuat setelah `09_main.js`. Keduanya mendaftarkan renderer-nya sendiri ke `RENDER` dan **tidak boleh** punya jalur khusus di mesin: mode presentasi hanya memanggil fungsi yang juga dipakai operator manusia (`startMaling`, `doVerify`, `setRole`, `setView`). Menambah babak? Tambahkan juga uji di `tests/present.test.cjs`.
- **Peta 3D (`12_three.js`).** Satu-satunya dependensi pihak ketiga: Three.js dari CDN, versi dipatok, dimuat sebagai ES module di akhir `index.html`. Aturannya keras: modul ini **hanya menggambar** `S`/`H`/`HL` — jangan pernah menulis ke state simulasi dari sini, dan jangan menyalin data denah (pakai `HD`/`ROWS`/`FAC`/`TREES`/`LAMPS`/`elev()` yang sudah ada). Peta 2D **tidak boleh dihapus**: ia jaring pengaman kalau WebGL/CDN gagal saat lomba. `tests/view3d.test.cjs` menjaga semua batasan ini.
  Rumah dibangun prosedural bergaya modern klasik (atap limas `hipRoofGeo()`, jendela melengkung `archGeo()`). Aturan performa: geometri statis **tidak dibuat sebagai mesh sendiri** — masukkan ke kantong `BAG.<bahan>` lewat `add3()` (digabung di `flushBags()`), dan benda berulang ke `DET.<jenis>` lewat `det()` (jadi `InstancedMesh` di `flushDet()`). Yang boleh berdiri sendiri hanya yang berubah saat insiden: atap dan kaca per rumah. Melanggar ini membuat draw call meledak — `tests/view3d.test.cjs` memasang pagar di 40 `new THREE.Mesh(`. Anggaran sekarang: **386 draw call, 415 rb segitiga, 60 fps** (40 rumah + lingkungan luar). Tekstur digambar ke canvas saat runtime (`texPlester()` dll.), jangan tambah berkas gambar.
  **Keacakan harus berbibit tetap.** Ukuran dan isi tiap rumah datang dari `houseVars()` → `HV[h.id]`, dibibit dari id rumah lewat `hash3()`/`rnd3()`. `house3()` dan `life3()` membaca `HV` yang **sama** — kalau salah satunya mengacak sendiri, jemuran berdiri di dalam dinding. Jangan pakai `Math.random()` di fungsi tata letak (`house3`, `life3`, `street3`, `lamps3`, `trees3`, `houseVars`); di tekstur, butiran hujan, dan jeda kendaraan gerbang masih boleh, karena tidak menentukan bentuk. Lebar rumah dan garis sempadan (`SEMPADAN`, 9,4 m) sengaja seragam: jarak antar kavling cuma 14 m.
  Rumput besar memakai warna per simpul (`patchVC()` + materi `rumputVC`/`tanahVC`). `vertexColors:true` pada geometri **tanpa** atribut `color` akan menggambar hitam, jadi materi berwarna-simpul dipisah dari materi biasa.
- **Kamera area umum: satu daftar, dua peta.** `CAMS` di 01_data.js adalah satu-satunya tempat letak kamera ditulis; peta 2D (`07_render.js`), peta 3D (`cams3()` di 12_three.js), dan lapisan pantau membacanya. Jangan menaruh kamera langsung di salah satu peta — hasilnya kamera yang ada di satu peta dan hilang di peta lain. `ROADCAM` tetap ada sebagai alias `CAMS[0]` untuk `aiRoadCam()`.
  Semua kamera wajib berdiri di **ruang bersama**; `tests/engine.test.cjs` menolak kamera yang jatuh di dalam kavling rumah. Ambang patok banjir ada di `PATOK_AMBANG` dan dibaca mesin banjir, patok 3D, dan patok 2D sekaligus — mengubah angkanya di satu tempat saja akan membuat yang dibaca AI berbeda dengan yang dilihat penonton.
  Catatan yang gampang mengecoh: pita **hijau** patok hampir selalu berada di bawah permukaan jalan, karena hijau memang berarti "air masih di saluran, jalan kering". Itu sebabnya ada papan keterangan berisi tiga keping warna di samping patok.
- **Lapisan pantau (`13_hud3.js`).** Kisi tanah, sapuan radar, jangkauan kamera area umum, penanda rumah bermasalah, denyut sonar, jalur tanggapan gerbang→rumah, dan putaran kamera otomatis saat layar tidak disentuh. Aturannya sama kerasnya dengan modul 3D: **hanya menggambar**, warna penanda wajib dari `SC[]`, dan isinya tidak boleh melebihi apa yang sudah tampil di peta 2D — tidak ada nama penghuni, tidak ada gambar kamera rumah. Kerucut yang digambar adalah kamera **area umum** di tiang lampu (daftarnya dicatat `lamps3()` ke `V3.cams`), bukan kamera rumah.
  Dua hal yang gampang salah di sini. (1) Kisi dan sapuan harus **mengikuti kontur** lewat `patch3()`: cakram datar akan terkubur di sisi timur yang 2,2 m lebih tinggi. Sapuan radar diputar lewat `material.map.rotation`, bukan lewat memutar meshnya. (2) Pelat penanda adalah `Sprite`, dan skalanya **dikunci ke layar** dari jarak kamera — sprite berukuran dunia tidak terbaca dari jauh dan menutupi setengah peta dari dekat.
  Mode presentasi menyalakannya lewat `hud3Toggle()`, fungsi yang sama dengan tombolnya. Jangan menambahkan jalur khusus.
  **Mode malam (`three3DNight`)** hanya mengganti parameter di `SKY3.siang` / `SKY3.malam` — satu scene, bukan dua. Kubah langit fisik disembunyikan saat malam karena shader-nya menghasilkan cokelat keruh ketika matahari di bawah cakrawala; penggantinya latar gelap + bintang. Lampu jalan malam memakai decal cahaya aditif di aspal, **bukan** PointLight per tiang. Peta lingkungan siang & malam dibuat sekali lalu disimpan di `V3.env`, supaya tombolnya tidak membangun PMREM di tengah presentasi.
  Gerbang 3D (`gate3()` + `gateTick()`) **membaca `S.gate`** untuk menentukan palang mana yang boleh naik — kalau menambah status gerbang baru di mesin, perbarui juga pemetaan izinnya di sana, jangan biarkan animasinya berjalan sendiri.
  Pencahayaan punya dua jebakan yang sudah pernah menghabiskan waktu: (1) `scene.environmentIntensity` harus kecil (0,075) karena langit fisik memancarkan radiansi jauh di atas 1 — nilai besar membuat bayangan terisi penuh sampai hilang sama sekali; (2) matahari harus **rendah** (±26°), karena pada sudut tinggi bayangan jatuh di balik bangunannya sendiri dan peta terlihat seperti tanpa bayangan padahal peta bayangannya benar.
- Peta: **40 rumah** (4 blok × 10), kontur `elev()`/`zona()`, fasilitas `FAC`, NPC di 03_scenarios_plus.js. Jaga performa (≥ 50 fps); jangan menambah rumah/NPC jauh di atas jumlah sekarang.
- **Tembok keliling ada di `PAGAR` (01_data.js), bukan di masing-masing peta.** Bukaannya dihitung dari `GATE`. Dulu daftarnya ditulis dua kali dengan bukaan tetap di y=0: begitu gerbang pindah ke utara, mobil menembus tembok utara dan tembok selatan menganga tanpa gerbang. Uji di `tests/engine.test.cjs` menolak daftar tembok yang ditulis tetap.
- **Letak gerbang ada di satu konstanta.** `GATE={y,dir}` di 01_data.js, dan semua koordinat sisi gerbang ditulis sebagai **jarak masuk** lalu diubah dengan `gy(d)` (`gyr(d0,d1)` untuk rentang terurut, `pgy()` untuk petak). Jangan pernah menulis y gerbang apa adanya di 02_engine, 03_scenarios, 07_render, atau 12_three — uji di `tests/engine.test.cjs` menolaknya. Pelataran gerbang harus ≥ 14 m dalamnya karena menampung bundaran dan parkir tamu; kalau gerbang dipindah, seluruh denah harus dicerminkan, bukan digeser sebagian.
  Satu kejanggalan yang muncul saat gerbang dipindah dan gampang terlewat: **sisi lajur masuk dan keluar ikut bertukar**, karena lalu lintas kiri menentukan lajur dari arah jalan, bukan dari peta.
- **Lintasan kendaraan, bukan sumbu tunggal.** Mobil gerbang dan kendaraan lewat memakai poliline + `titikJalur()`. Versi lama hanya menaikkan satu sumbu lalu membungkus dari 120 ke 0, jadi mobil menembus tembok timur dan muncul lagi dari tembok barat. Jalan di cluster ini buntu, jadi lintasan yang benar adalah putar balik di ujung jalan. Mobil gerbang mengitari bundaran lewat busur berjari-jari `BUND.rJalur` yang sengaja dipilih 4,3 m supaya menyambung mulus dengan lajur di x = 60 ± 2,76.
- **Pejalan kaki di trotoar.** `TROTOAR` (6,1 m dari sumbu jalan) di 03_scenarios_plus.js. Aspal berhenti di 5,0 m; angka lama 3,2 m membuat warga berjalan di jalur mobil. Rutenya juga menyusuri trotoar dulu baru menyeberang tegak lurus — satu ruas serong membuat 37% posisi mereka berada di atas aspal.
- **Lingkungan luar (`luar3()`).** Sawah berpematang, deretan ruko di seberang jalan umum, kampung lama, barisan pohon, dan menara SUTET. Semuanya kasar dengan sengaja dan WAJIB digabung: versi pertama membuat satu mesh per petak sawah dan menambah 130 draw call sekaligus. Bidang tanah dasar harus lebih luas daripada lingkungan luar, kalau tidak petak sawahnya melayang.
- **Kavling, bukan rumah mengambang.** `LOTW` (8,3 m) di 01_data.js adalah lebar kavling, dan tiga angka ini harus dibaca bersama sebelum menggeser apa pun: pagar depan di `SEMPADAN` (9,4 m) dari titik tengah bangunan, batas belakang di `BELAKANG` (10,0 m), lorong servis 2,4 m di luarnya. Pagar depan membentang selebar **kavling**, bukan selebar rumah, dan tembok batas samping **dipakai berdua** dengan tetangga — hanya digambar di sisi kanan tiap kavling, kecuali rumah nomor 1. Lebar rumah (`h.w*2`) harus tetap di bawah `LOTW-0.8`.
  `ROWS[].cy` disetel supaya **semua** pagar depan berjarak 6,6 m dari sumbu jalan (aspal berhenti 5,0 m, trotoar berisi tutup saluran sampai 6,4 m). Angka lama membuat pagar blok A dan D berdiri 0,4 m di dalam aspal — tidak terlihat dari kamera atas, langsung ketahuan dari ketinggian mata. `tests/engine.test.cjs` menjaga keempat angka ini.
- Server: satu Vercel Function `api/index.js` (router) → logika di `lib/handlers.js` (Request/Response standar). `vercel.json` mengarahkan `/api/:path*` ke fungsi itu. Rahasia hanya ada di Environment Variables Vercel atau `.env.local`.

## Aturan keras
- **Jangan** taruh API key, token, atau URL rahasia di `public/`.
- **Semua data fiktif.** Tanpa nama, alamat, telepon, atau foto orang sungguhan. Label "DATA FIKTIF" harus tetap terlihat.
- AI hanya menjelaskan. Skor dan aksi tetap dari aturan. Tindakan berisiko (Siaga 3, kunci gerbang, panggil polisi/damkar) harus lewat konfirmasi manusia.
- Semua rumah punya perlindungan yang sama. Jangan menambah paket berbayar atau fitur keselamatan yang hanya untuk sebagian rumah.
- Sistem tidak pernah mengunci pintu rumah otomatis. Saat kebakaran, gempa, atau banjir, kunci dan gerbang dibuka.
- Privasi:
  - Foto kamera rumah hanya untuk AI dan pemilik rumah itu.
  - Tanpa pengenalan wajah.
  - Darurat medis tanpa nama penyakit.
- Jangan menulis klaim akurasi atau "patuh UU PDP". Gempa = respons, bukan prediksi.
- Teks UI dua bahasa, bawaan Inggris. Semua teks yang dilihat pengguna lewat
  `lbl('Indonesia','English')` dari `public/js/i18n.js` (dimuat paling awal), atau lewat
  atribut `data-id` untuk HTML statis. **Kunci internal tetap Bahasa Indonesia**
  (status gerbang, status pintu, fase linimasa, nama zona, warna patok) karena dipakai
  logika mesin, kelas CSS, dan uji. Terjemahkan hanya saat ditampilkan, lewat peta label
  di `08_ui.js`. Mengganti bahasa di dashboard memuat ulang halaman, dan itu disengaja.
  Rinciannya di PRD §10.1.
- Jangan menambah layanan berbayar. Kalau butuh layanan baru, harus gratis dan ditulis di PRD §10.

## Menambah skenario
Lihat PRD §11 ("Skenario baru"). Selalu tambahkan uji di `tests/engine.test.js`.

## Definisi selesai
`npm test` lulus, tidak ada galat konsol di Chrome, kedua cerita utama (PRD §4) berjalan dari awal sampai selesai, dan status fitur di PRD §6 diperbarui.
