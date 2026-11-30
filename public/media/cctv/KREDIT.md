# Asal klip panel Kamera

Semua klip 640×360, 25 fps, tanpa suara, diputar berulang. Dipakai hanya untuk simulasi
(DATA FIKTIF). Tidak ada orang sungguhan di klip mana pun.

| Klip | Asal | Catatan |
|---|---|---|
| `jatuh.mp4` | Render peta 3D, kamera CCTV titik kumpul (CAMS[7]), siang | Manekin 3D "Xbot" (three.js) berbaju terang berjalan, jatuh, lalu diam ±13 dtk |
| `hewan_liar.mp4` | Render peta 3D, kamera CCTV simpang boulevard (CAMS[3]) | Ular 3D prosedural menyeberang di zebra cross. Tidak ada video stok ular di area perumahan yang gratis & mendatar |
| `maling.mp4` | Foto ruang keluarga (#35618212) + tokoh 3D "Soldier" (three.js), malam, inframerah | Maling keluar dari lorong, berhenti, lalu pergi. Bukan orang sungguhan |
| `ular_halaman.mp4` | Render peta 3D, kamera halaman depan A3 (sama dengan `depan.mp4`), sore | Ular 3D prosedural masuk dari bawah pagar dan merayap di halaman. Ular tidak ada di daftar kelas YOLO (COCO), jadi yang memicu adalah label Astra `hewan_liar` |
| `depan.mp4` | Render peta 3D, kamera di sudut teras rumah A3, siang, tanpa tokoh | Klip Normal kamera halaman depan |
| `jalan.mp4` | Render peta 3D, kamera CCTV simpang boulevard (CAMS[3]), pagi, tanpa kejadian | Klip Normal semua kamera area umum |
| `tamu.mp4`, `keluarga.mp4`, `dapur.mp4`, `tidur.mp4` | Foto Pexels #6980724 (ruang tamu), #35618212 (ruang keluarga), #8146322 (dapur), #6444972 (kamar tidur) | Klip Normal kamera dalam rumah: foto diam + derau & cap waktu CCTV. Tidak ada orang di foto |
| `penyusup.mp4` | Foto ruang tamu (#6980724) + tokoh 3D "Soldier" (three.js), malam, inframerah | Kaki tokoh diproyeksikan ke lantai foto. Bukan orang sungguhan |
| `lewat.mp4` | Foto ruang keluarga (#35618212) + manekin 3D "Xbot", siang | Penghuni lewat; dipakai untuk menunjukkan rumah berpenghuni tidak memicu maling |
| `jatuh_dapur.mp4` | Foto dapur (#8146322) + manekin 3D "Xbot" yang jatuh lalu diam | Baju biru: baju cokelat membuat tokoh berbaring terbaca "dog" |
| `api_dapur.mp4` | Foto dapur (#8146322) + animasi api & asap digambar di atas kompor | |
| `banjir.mp4` | Pexels, video #39669486 (https://www.pexels.com/video/flooded-street-with-overhanging-trees-and-power-lines-39669486/) | Jalan tergenang siang hari. Diperkecil, efek lensa CCTV ringan |
| `kebakaran.mp4` | Foto Pexels #28753209 (sama dengan `media/foto/kebakaran-cluster.jpg`) | Animasi asap & nyala api digambar di atas foto. Nomor rumah sudah dikaburkan, satu sosok jauh sudah dipotong |

Lisensi: Pexels License, keduanya bebas dipakai tanpa atribusi wajib;
atribusi tetap dicatat di sini. `manifest.json` di folder ini milik frame foto lama (06_cctv.js).
