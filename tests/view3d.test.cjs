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

/* 5. Tidak ada rahasia yang bocor ke berkas publik ini. */
ok(!/(AI_API_KEY|DEMO_PASSCODE|lcf-)/.test(src),'tidak memuat rahasia');

console.log(fail?`\n${fail} uji GAGAL`:'\nSemua uji lulus');process.exit(fail?1:0);
