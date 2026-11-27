/* Penjaga statis untuk peta 3D (public/js/12_three.js): node tests/view3d.test.cjs
   WebGL tidak bisa dijalankan di Node, jadi yang diuji di sini adalah
   batasan arsitekturnya — hal yang paling berbahaya kalau dilanggar:
   modul 3D hanya boleh MENGGAMBAR keadaan, tidak boleh mengubah simulasi,
   dan tidak boleh menduplikasi data denah. */
const fs=require('fs'),path=require('path');
const f=path.join(__dirname,'..','public','js','12_three.js');
const src=fs.readFileSync(f,'utf8');
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.error('GAGAL:',m);}else console.log('ok  ',m);};

/* 1. Tidak mengubah keadaan simulasi. */
const tulisS=src.match(/\bS\.[A-Za-z_$][\w$]*\s*(=[^=]|\+\+|--|\+=|-=)/g)||[];
ok(tulisS.length===0,'tidak menulis ke state simulasi S'+(tulisS.length?' (ditemukan: '+tulisS.join(', ')+')':''));
const tulisH=src.match(/\bh\.(lvl|door|power|siren|fire|fld|kosong)\s*=[^=]/g)||[];
ok(tulisH.length===0,'tidak mengubah keadaan rumah'+(tulisH.length?' (ditemukan: '+tulisH.join(', ')+')':''));

/* 2. Memakai data denah yang sama, bukan salinan.
   `HD` tidak dicek di sini karena modul 3D membaca `HL` (daftar rumah hidup
   yang dibangun dari HD di 02_engine.js), bukan definisi mentahnya. Larangan
   mendefinisikan ulang di bawah tetap mencakup HD. */
['HL','ROWS','FAC','TREES','LAMPS','elev(','CL.'].forEach(function(k){
  ok(src.includes(k),'memakai data bersama: '+k);
});
ok(!/const\s+(HD|ROWS|FAC|TREES|LAMPS|COLS)\s*=/.test(src),'tidak mendefinisikan ulang data denah');

/* 3. Peta 2D tetap ada sebagai jaring pengaman. */
ok(/function three3DExit\(/.test(src),'ada jalan keluar kembali ke peta 2D');
ok(/V3\.failed=true/.test(src),'menandai kegagalan agar tombol 3D bisa dinonaktifkan');
ok(/if\(!V3\.ready(\|\||\))/.test(src),'menolak aktif sebelum siap');

/* 4. Three.js dipatok versinya & dimuat terpisah dari aplikasi. */
const html=fs.readFileSync(path.join(__dirname,'..','public','app.html'),'utf8');
const m=html.match(/three@(\d+\.\d+\.\d+)\/build\/three\.module(\.min)?\.js/);
ok(!!m,'Three.js dimuat dari CDN dengan versi dipatok'+(m?' ('+m[1]+')':''));
/* Pemuatan bertahap: inti three dan addon kualitas gambar harus ditangkap
   TERPISAH. Kalau digabung, satu addon yang gagal diunduh ikut mematikan
   peta 3D-nya — padahal addon hanya memperindah, bukan menjalankan. */
ok(/V3\.failed=true/.test(html),'kegagalan memuat inti Three.js ditangkap → tombol 3D dinonaktifkan');
ok((html.match(/catch\s*\(/g)||[]).length>=2,'kegagalan addon ditangkap terpisah dari inti');
ok(/three\/addons\//.test(html)&&/importmap/.test(html),'addon dipetakan lewat importmap ke versi yang sama');
ok(html.indexOf('three3DBoot()')>html.indexOf('addons/postprocessing'),
   'three3DBoot dipanggil setelah addon selesai dicoba');
ok(!/three@latest|three@\^|three@~/.test(html),'versi Three.js tidak memakai rentang yang bisa berubah sendiri');

/* 5. Anggaran gambar. Detail boleh bertambah, draw call tidak.
   Benda yang berulang WAJIB lewat det() → InstancedMesh, dan geometri statis
   lewat add3() → kantong gabungan. Yang boleh berdiri sendiri hanya yang
   berubah saat insiden (atap, kaca, cincin status) dan beberapa benda
   tunggal. Batas 40 di bawah bukan angka keramat, melainkan pagar: kalau
   tersenggol, artinya ada benda berulang yang dibuat sebagai mesh sendiri. */
const meshSendiri=(src.match(/new THREE\.Mesh\(/g)||[]).length;
ok(meshSendiri<=40,'mesh berdiri sendiri masih di bawah pagar anggaran ('+meshSendiri+' ≤ 40)');
ok(/function flushDet\(/.test(src)&&/InstancedMesh/.test(src),'benda berulang dibuat sebagai InstancedMesh');
['kursi','sepeda','antena','cctv','rambu','hidran','bercak','tambal','cahaya'].forEach(function(k){
  ok(new RegExp('DET\\.'+k+'\\b').test(src),'benda berulang lewat kantong instance: '+k);
});

/* 6. Variasi rumah harus deterministik dan dipakai bersama.
   Kalau house3() dan life3() masing-masing mengacak sendiri, jemuran bisa
   berdiri di dalam dinding; kalau pakai Math.random(), cluster tampil beda
   tiap kali halaman dibuka dan gladi bersih jadi tidak ada artinya. */
ok(/function houseVars\(/.test(src),'ada pembangkit varian rumah');
ok(/rnd3\(hash3\('rk3d-'\+h\.id\)\)/.test(src),'varian dibibit dari id rumah, bukan dari waktu');
/* Math.random() boleh dipakai untuk tekstur, butiran hujan, dan jeda
   kendaraan di gerbang — semuanya tidak menentukan BENTUK cluster. Yang
   tidak boleh adalah tata letak: begitu letak benda diacak saat memuat,
   dua kali membuka halaman memberi dua cluster yang berbeda. */
function badan(nama){
  const i=src.indexOf('function '+nama+'(');
  if(i<0)return null;
  const j=src.indexOf('\n}',i);
  return src.slice(i,j<0?src.length:j);
}
['house3','life3','street3','lamps3','houseVars','trees3'].forEach(function(f){
  const b=badan(f);
  ok(b!==null&&!/Math\.random\(\)/.test(b),'tata letak '+f+'() tidak diacak saat memuat');
});
ok(/const V=hv\(h\)/.test(src),'life3 membaca varian yang sama dengan house3');

/* 7. Mode malam hanya menyentuh gambar.
   Jam simulasi, skor, dan aturan tidak boleh ikut berubah hanya karena
   operator menekan tombol bulan. Larangan menulis ke S di bagian 1 sudah
   mencakupnya; di sini dipastikan sakelarnya memang ada dan memakai
   penanda milik modul 3D sendiri. */
ok(/function three3DNight\(/.test(src),'ada sakelar siang/malam');
ok(/V3\.night=/.test(src),'status malam disimpan di modul 3D, bukan di state simulasi');
ok(/SKY3\s*=\s*\{[\s\S]*siang:[\s\S]*malam:/.test(src),'parameter siang & malam di satu tempat');
ok(!/S\.night|S\.malam|S\.jam3d/.test(src),'tidak menambah keadaan waktu ke mesin simulasi');

/* 8. Lapisan pengawasan (13_hud3.js) terikat aturan yang sama.
   Modul ini menggambar penanda di atas rumah, jadi dua hal harus dijaga:
   ia tidak boleh mengubah simulasi, dan tidak boleh menampilkan apa pun
   yang tidak sudah terlihat di peta 2D — tidak ada nama penghuni, tidak ada
   gambar kamera rumah. */
const hud=fs.readFileSync(path.join(__dirname,'..','public','js','13_hud3.js'),'utf8');
const hudTulis=hud.match(/\bS\.[A-Za-z_$][\w$]*\s*(=[^=]|\+\+|--|\+=|-=)/g)||[];
ok(hudTulis.length===0,'lapisan pengawasan tidak menulis ke state simulasi'+
  (hudTulis.length?' ('+hudTulis.join(', ')+')':''));
ok(!/\.owner|\.mem\b|\bdarurat\.n\b|aiCam|cctv[A-Z]/.test(hud),
   'penanda tidak menyentuh data penghuni atau gambar kamera');
ok(/SC\[h\.lvl\]/.test(hud),'warna penanda diambil dari SC[], bukan warna sendiri');
ok(/function hud3Toggle\(/.test(hud),'lapisan pengawasan bisa dimatikan');
/* Mode presentasi tidak boleh punya jalur khusus: ia harus memanggil
   fungsi yang sama dengan tombol operator. */
const pres=fs.readFileSync(path.join(__dirname,'..','public','js','10_present.js'),'utf8');
ok(!/HUD3\.(on|grp)\s*=/.test(pres),'mode presentasi tidak mengutak-atik isi HUD3 langsung');
ok(/hud3Toggle\(/.test(pres),'mode presentasi memakai fungsi yang sama dengan tombolnya');
/* Seperti 12_three.js, modul ini dimuat sebagai skrip klasik sebelum
   window.THREE terisi, jadi tidak boleh ada konstruktor Three di tingkat
   berkas. Pelanggarannya senyap: deklarasi fungsi tetap terangkat, jadi
   halaman berjalan tapi lapisannya mati tanpa pesan. */
const hudAtas=hud.split(/\nfunction /)[0];
ok(!/new THREE\./.test(hudAtas),'tidak ada konstruktor Three di tingkat berkas 13_hud3.js');

/* 9. Tidak ada rahasia yang bocor ke berkas publik ini. */
ok(!/(AI_API_KEY|DEMO_PASSCODE|lcf-)/.test(src),'tidak memuat rahasia');

console.log(fail?`\n${fail} uji GAGAL`:'\nSemua uji lulus');process.exit(fail?1:0);
