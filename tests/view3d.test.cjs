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

/* 8a. Efek peta 3D (16_efek3.js): sorotan rumah terpilih, api & asap, pin alert.
   Aturannya sama dengan lapisan pantau: hanya menggambar, warna status dari SC[]. */
{const ef=fs.readFileSync(path.join(__dirname,'..','public','js','16_efek3.js'),'utf8');
 const tulis=ef.match(/\bS\.[A-Za-z_$][\w$]*\s*(=[^=]|\+\+|--|\+=|-=)/g)||[];
 ok(tulis.length===0,'efek 3D tidak menulis ke state simulasi'+(tulis.length?' ('+tulis.join(', ')+')':''));
 ok(!/\b(H|HL)\[[^\]]+\]\.[A-Za-z_$]+\s*=[^=]/.test(ef),'efek 3D tidak menulis ke data rumah');
 ok(/SC\[h\.lvl\]/.test(ef),'warna pin & riak alert diambil dari SC[]');
 ok(!new RegExp('new THREE\\.').test(ef.split(/\nfunction /)[0]),'tidak ada konstruktor Three di tingkat berkas 16_efek3.js');
 ok(!/\.owner|\.mem\b|aiCam|frame/.test(ef),'efek tidak menyentuh data penghuni atau gambar kamera');
 ok(/h\.fire/.test(ef)&&/S\.drawer/.test(ef),'api mengikuti h.fire, sorotan mengikuti laci rumah yang terbuka');
 ok(/efek3Build\(V3\.scene\)/.test(src)&&/efek3Tick\(now,dt\)/.test(src),'12_three.js memanggil efek3Build & efek3Tick');
 ok(/OutlinePass/.test(html)&&/js\/16_efek3\.js/.test(html),'app.html memuat OutlinePass dan 16_efek3.js');}

/* 8b. Persimpangan: kanstin, trotoar, saluran, dan median tidak boleh menerus
   melintasi simpang jalan utama × boulevard (dulu terlihat seperti pagar melintang). */
{const st=src.slice(src.indexOf('function street3('),src.indexOf('function fac3('));
 ok(/xLuarSimpang\(0,120,y\)/.test(st)&&!/patch3\(0,y\+s\*5,120/.test(st),'trotoar & kanstin jalan utama dipotong di mulut boulevard');
 ok(/yLuarJalan\(bA,bB\)/.test(st)&&/yLuarJalan\(gy\(3\.4\),bJauh\)/.test(st),'kanstin & median boulevard berhenti sebelum jalan utama & bundaran');
 ok(!/const BUND=/.test(src)&&/function bundaran3[\s\S]{0,400}BUNDAR/.test(src),'bundaran kecil di pelataran gerbang sudah diganti bundaran besar BUNDAR');
 const gb=src.slice(src.indexOf('jalan umum di depan gerbang'),src.indexOf('jalan umum di depan gerbang')+1400);
 ok(/\[\[-24,50\.5\],\[69\.5,144\]\]/.test(gb),'trotoar & kanstin jalan umum terputus di mulut gerbang (tidak melintang)');
 const bk=src.slice(src.indexOf('bangku taman & lapangan'),src.indexOf('bangku taman & lapangan')+500);
 const bangku=(bk.match(/\[([0-9.]+),[^,\]]+,/g)||[]).map(t=>parseFloat(t.slice(1)));
 ok(bangku.length>4&&bangku.every(x=>x<=55||x>=65),'tidak ada bangku di aspal boulevard (x 55..65)');
 ok(/busurBundar\(/.test(src.slice(src.indexOf('function jalurGerbang'),src.indexOf('function gate3')))&&/bund\?/.test(src)||/if\(bund\)/.test(src),'mobil gerbang & kendaraan lewat memutari pulau bundaran');
 /* palang gerbang membuka ke ATAS: titik ujung lengan (arah·L, 0) diputar sudut arah·buka·0,48π harus naik (y > 0) */
 {const m=src.match(/L\.p\.grp\.rotation\.z=(.+?);/);let naik=false;
  if(m){naik=[1,-1].every(function(arah){const L={p:{arah:arah,buka:1}};const sud=Function('L','return '+m[1])(L);return arah*Math.sin(sud)>0;});}
  ok(naik,'palang gerbang membuka ke atas, bukan ke bawah');}
 ok(/function reklame3/.test(src)&&/btn-housingpreneur-batch3\.png/.test(src)&&fs.existsSync(path.join(__dirname,'..','public','media','logo','btn-housingpreneur-batch3.png')),'papan reklame memakai logo resmi BTN Housingpreneur Batch 3');
 ok(/zebraDi\(y\)\.forEach/.test(st),'zebra cross digambar di titik penyeberangan warga');
 ok(/V3\.bola/.test(src),'bola basket ikut tampil di peta 3D');
 const pot=src.slice(src.indexOf('pot besar berselang di trotoar boulevard'),src.indexOf('pot besar berselang di trotoar boulevard')+900);
 ok((pot.match(/ROADS\.some\(function\(r\)\{return Math\.abs\(y-r\)<lebarSimpang\(r\)/g)||[]).length>=1&&(src.match(/median berhenti di simpang/g)||[]).length>=1,'pot trotoar & median boulevard tidak berdiri di badan jalan utama');}

/* 9. Tidak ada rahasia yang bocor ke berkas publik ini. */
ok(!/(AI_API_KEY|DEMO_PASSCODE|lcf-)/.test(src),'tidak memuat rahasia');

console.log(fail?`\n${fail} uji GAGAL`:'\nSemua uji lulus');process.exit(fail?1:0);
