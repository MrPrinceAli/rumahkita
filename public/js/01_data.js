
const CL={nama:'Cluster Taman Fiktif Asri',W:120,H:132,cx:60,cy:66};
const ROLE={
  satpam:{label:lbl('Satpam','Guard'),short:lbl('Satpam','Guard')},
  pengurus:{label:lbl('Pengurus','Committee'),short:lbl('Pengurus','Committee')},
  pemilik:{label:lbl('Pemilik','Owner'),short:lbl('Pemilik','Owner')}
};
const SENS={
  panic:{n:lbl('Tombol darurat','Panic button'),i:'siren'},
  pintu:{n:lbl('Kontak pintu','Door contact'),i:'door'},
  asap:{n:lbl('Detektor asap + suhu','Smoke + heat detector'),i:'flame'},
  jendela:{n:lbl('Sensor jendela','Window sensor'),i:'window'},
  banjir:{n:lbl('Sensor tinggi air','Water level sensor'),i:'water'},
  listrik:{n:lbl('Pemantau listrik + relay','Power monitor + relay'),i:'power'},
  getar:{n:lbl('Sensor getar (MEMS)','Shake sensor (MEMS)'),i:'vib'},
  pir:{n:lbl('Sensor gerak dalam rumah','Indoor motion sensor'),i:'motion'},
  cctv:{n:lbl('Kamera luar + visi AI','Outdoor camera + AI vision'),i:'camera'},
  petir:{n:lbl('Penangkal petir & SPD','Lightning rod & surge protector'),i:'bolt'},
  kunci:{n:lbl('Kunci pintu pintar','Smart door lock'),i:'lock'},
  jatuh:{n:lbl('Sensor jatuh (radar, tanpa kamera)','Fall sensor (radar, no camera)'),i:'pulse'}
};
const SLOC={panic:lbl('Kamar utama','Main bedroom'),pintu:lbl('Pintu depan & belakang','Front & back doors'),asap:lbl('Ruang tengah & dapur','Living room & kitchen'),jendela:lbl('Jendela belakang & samping','Back & side windows'),banjir:lbl('Halaman depan','Front yard'),listrik:lbl('Panel MCB (tegangan, proteksi lonjakan, relay)','Breaker panel (voltage, surge protection, relay)'),getar:lbl('Lantai dasar','Ground floor'),pir:lbl('Ruang tamu (aktif hanya saat rumah kosong)','Living room (armed only when the house is empty)'),cctv:lbl('Teras & halaman belakang (kamera luar)','Porch & back yard (outdoor camera)'),petir:lbl('Atap & panel listrik','Roof & power panel'),kunci:lbl('Pintu depan (bisa dibuka manual dari dalam, juga saat listrik padam)','Front door (opens by hand from inside, including during a power cut)'),jatuh:lbl('Kamar & kamar mandi (radar, tidak merekam gambar)','Bedroom & bathroom (radar, records no images)')};
/* Satu set perlindungan yang SAMA untuk semua rumah. Keselamatan tidak dijual bertingkat. */
const PAKET={
  cluster:{n:lbl('Perlindungan cluster','Cluster protection'),s:['panic','pintu','asap','jendela','banjir','listrik','getar','pir','cctv','petir','kunci','jatuh'],d:lbl('Sama untuk semua rumah: tombol darurat, pintu, jendela, asap + panas, air, listrik dan relay, getar, gerak, kamera luar (Astra), kunci pintar, dan sensor jatuh.','Identical in every house: panic button, doors, windows, smoke + heat, water, power and relay, shake, motion, outdoor camera (Astra), smart lock and fall sensor.')}
};

/* 12 rumah fiktif. Hanya Pemilik (rumah sendiri) yang boleh melihat nama anggota keluarga. */
/* ===================== TATA LETAK CLUSTER =====================
   40 rumah fiktif: 4 blok x 10 rumah, 2 jalan utama (y=42 & y=102) + boulevard gerbang bermedian (x=55..65),
   taman & titik kumpul di timur. Rumah modern: atap limas, sebagian dua lantai, carport di halaman depan.

   KEPADATAN (diperbaiki 27 Nov 2026). Tata letak lama memakai 20 rumah
   dengan jarak antar kavling 14 m dan menyisakan lubang selebar 38 m di
   tengah. Lahan terbangunnya hanya 11% dari 15.840 m2 - angka yang tidak
   ada di perumahan mana pun, dan di peta 3D langsung terbaca sebagai maket.
   Sekarang kavlingnya 8,3 m (lebar rumah 6,8-7,3 m, jarak samping ~1,1 m,
   tembok batas dipakai bersama), enam kavling di barat boulevard dan empat
   di timur.

   Garis sempadan dibuat LURUS, bukan berundak seperti dulu: pada deret yang
   rapat, muka bangunan yang bergeser-geser justru memutus garis pagar.
   Variasinya sudah datang dari kedalaman bangunan yang berbeda per rumah
   (houseVars di 12_three.js), dan itu terbaca lebih halus.

   Lebar deret dibatasi tiga hal: tembok barat (x=0), tepi boulevard (x=55
   dan 65), dan jalur jogging di timur (x~100). Pagar rumah paling timur
   berhenti di x=99,6 supaya tidak menabrak jalur itu.
   KONTUR: tanah turun ke BARAT, ke arah saluran air di sisi barat (x≈0).
   - Zona RENDAH (rawan banjir lebih dulu): kolom barat, x < ±40.
   - Zona TINGGI (relatif aman): kolom timur, x > ±65.
   ============================================================== */
/* Jarak deret ke jalan disetel supaya SEMUA pagar depan berada 6,6 m dari
   sumbu jalan: aspal berhenti di 5,0 m, trotoar berisi tutup saluran sampai
   6,4 m, lalu 0,2 m ke garis pagar. Angka lama (56 dan 116) membuat pagar
   blok A dan D berdiri 0,4 m DI DALAM aspal — tidak terlihat dari kamera
   atas, tapi langsung ketahuan begitu kamera turun ke ketinggian mata. */
/* ===================== LETAK GERBANG =====================
   Gerbang pindah ke tepi UTARA (28 Nov 2026). Seluruh tata letak dicerminkan
   terhadap y = 66, bukan digeser sebagian: pelataran gerbang butuh 16 m di
   belakang deret terdepan, dan ruang itu ada di satu sisi saja.

   Semua yang berhubungan dengan gerbang ditulis sebagai JARAK MASUK dari
   gerbang lalu diubah lewat gy(). Dengan begitu memindahkan gerbang lagi
   cukup mengubah satu konstanta, dan tidak ada koordinat yang tercecer di
   enam berkas seperti sebelumnya.
     gy(0)   = garis gerbang
     gy(8)   = 8 m di DALAM cluster
     gy(-18) = 18 m di LUAR cluster (jalan umum)
   ========================================================== */
const GATE={y:132,dir:-1};
function gy(d){return GATE.y+GATE.dir*d;}
/* rentang terurut (y0<y1), karena arah masuk bisa negatif */
function gyr(d0,d1){const a=gy(d0),b=gy(d1);return a<b?[a,b]:[b,a];}

const ROWS=[{blok:'B',cy:106,face:'S',road:90},{blok:'A',cy:74,face:'N',road:90},{blok:'C',cy:46,face:'S',road:30},{blok:'D',cy:14,face:'N',road:30}];
const LOTW=8.3;                   /* lebar kavling (m); tembok batas dipakai berdua */
const COLS=[5.2,13.5,21.8,30.1,38.4,46.7, 70.6,78.9,87.2,95.5];
const STAG=COLS.map(function(){return 0;});  /* garis sempadan lurus, lihat catatan di atas */
/* Fasilitas umum (zona timur yang lebih tinggi). */
const FAC=[
  {t:'musala',x0:103,y0:101,x1:116,y1:117,label:lbl('Musala','Prayer room')},
  {t:'basket',x0:102,y0:69,x1:117,y1:82,label:lbl('Lapangan basket','Basketball court')},
  {t:'main',x0:102,y0:55,x1:117,y1:66,label:lbl('Taman bermain','Playground')},
  {t:'balai',x0:103,y0:39,x1:116,y1:52,label:lbl('Balai warga','Community hall')},
  {t:'kolam',x0:102,y0:5,x1:117,y1:22,label:lbl('Kolam renang','Swimming pool')},
  /* Dua taman saku menempel tepi boulevard. Yang dulu di x=66,5..70 dihapus:
     kavling timur kini mulai di x=66,4 dan sisanya tinggal 3,5 m - itu ruang
     sisa, bukan taman. */
  {t:'taman',x0:51.3,y0:70,x1:54.0,y1:82,label:lbl('Taman','Garden')},{t:'taman',x0:51.3,y0:8,x1:54.0,y1:22,label:lbl('Taman','Garden')}
];
/* Urutannya dijaga supaya JOG[0].y < JOG[2].y: beberapa tempat memakai
   pasangan itu langsung sebagai rentang petak. */
const JOG=[[100.5,37],[118.5,37],[118.5,83.5],[100.5,83.5]]; /* jogging track mengelilingi fasilitas */
const ROADS=[30,90];
/* jalan terdekat dari sebuah titik; dipakai rute satpam dan warga NPC */
function nearRoad(y){return Math.abs(y-ROADS[0])<Math.abs(y-ROADS[1])?ROADS[0]:ROADS[1];}
const SALURAN={x0:-5,x1:-1}; /* saluran air di luar tembok barat */

/* tinggi tanah (m, relatif muka air saluran awal). Dipakai peta, kontur, dan logika banjir. */
function elev(x,y){return 0.22+0.0165*x+0.0018*(132-y);}
function zona(h){const e=elev(h.cx,h.cy);return e<0.8?'rendah':(e<1.15?'sedang':'tinggi');}

/* Rumah dengan cerita khusus (sisanya dibuat otomatis, tetap fiktif). */
const SPECIAL={
 A1:{owner:{n:'Raka Pratama',u:41,k:lbl('Karyawan swasta','Office worker')},mem:[['Raka Pratama',lbl('Kepala keluarga','Head of household'),41,''],['Sinta Pratama',lbl('Istri','Wife'),38,''],['Aksa',lbl('Anak','Child'),9,lbl('Data anak: butuh persetujuan orang tua','Child data: parental consent required')],['Nala',lbl('Anak','Child'),3,lbl('Balita, perlu digendong saat evakuasi','Toddler, needs carrying during an evacuation')]],evak:true},
 A3:{lantai:2,tipe:'45/90',owner:{n:'Bagas Wibowo',u:44,k:lbl('Wiraswasta','Self-employed')},mem:[['Bagas Wibowo',lbl('Kepala keluarga','Head of household'),44,''],['Ratna Wibowo',lbl('Istri','Wife'),41,''],['Kirana',lbl('Anak','Child'),14,lbl('Data anak: butuh persetujuan orang tua','Child data: parental consent required')]]},
 B2:{owner:{n:'Hartono Wijaya',u:67,k:lbl('Pensiunan','Retired')},mem:[['Hartono Wijaya',lbl('Kepala keluarga','Head of household'),67,lbl('Lansia, jalan dibantu','Elderly, walks with help')],['Sri Wijaya',lbl('Istri','Wife'),64,'']],evak:true},
 C1:{owner:{n:'Eyang Marsih',u:81,k:lbl('Pensiunan','Retired')},mem:[['Eyang Marsih',lbl('Kepala keluarga','Head of household'),81,lbl('Lansia tinggal sendiri','Elderly, lives alone')]],evak:true,darurat:{n:'Dian Kusuma '+lbl('(cucu)','(granddaughter)')}},
 C3:{lantai:2,tipe:'54/108',owner:{n:'Dimas Saputra',u:46,k:lbl('Manajer proyek','Project manager')},mem:[['Dimas Saputra',lbl('Kepala keluarga','Head of household'),46,''],['Ayu Saputra',lbl('Istri','Wife'),43,''],['Reza',lbl('Anak','Child'),17,lbl('Penyandang disabilitas, butuh pendamping saat evakuasi','Has a disability, needs a companion during an evacuation')]],evak:true},
 D2:{owner:{n:'Maya Anggraini',u:38,k:lbl('Perawat','Nurse')},mem:[['Maya Anggraini',lbl('Kepala keluarga','Head of household'),38,''],['Teguh Anggraini',lbl('Suami','Husband'),40,''],['Arka',lbl('Anak','Child'),5,lbl('Balita','Toddler')]],evak:true},
 B5:{lantai:2,tipe:'54/108',owner:{n:'Rina Kusuma',u:52,k:lbl('Dosen','Lecturer')},mem:[['Rina Kusuma',lbl('Kepala keluarga','Head of household'),52,''],['Surya Kusuma',lbl('Suami','Husband'),55,'']]},
 D5:{owner:{n:'Wulan Sari',u:27,k:lbl('Desainer','Designer')},mem:[['Wulan Sari',lbl('Kepala keluarga','Head of household'),27,'']]}
};
const HD=(function(){
  const r=rng(77);
  const DEP=['Adi','Bayu','Citra','Dewi','Eka','Fajar','Gita','Hadi','Indah','Joko','Kartika','Lina','Made','Nia','Oki','Putri','Rudi','Sari','Tomi','Utami','Vino','Wati','Yoga','Zahra'];
  const BEL=['Santoso','Lestari','Nugroho','Hidayat','Saputra','Pratiwi','Wijaya','Kurniawan','Rahayu','Setiawan','Permana','Susanti'];
  const KER=LANG==='id'?['Karyawan swasta','Guru','Teknisi','Wiraswasta','Karyawan BUMN','Apoteker','Analis data','Pegawai bank','Dosen','Desainer']
    :['Office worker','Teacher','Technician','Self-employed','State enterprise staff','Pharmacist','Data analyst','Bank clerk','Lecturer','Designer'];
  const TIPE=[['36/72',72,36,2,1,1300],['45/90',90,45,3,1,1300],['54/108',108,72,4,3,3500]];
  const out=[];let tel=100;
  ROWS.forEach(function(R){
    COLS.forEach(function(cx,i){
      const id=R.blok+(i+1),sp=SPECIAL[id]||{};
      const tp=sp.tipe?TIPE.find(function(t){return t[0]===sp.tipe;}):TIPE[Math.floor(r()*2.6)];
      const fam=DEP[Math.floor(r()*DEP.length)]+' '+BEL[Math.floor(r()*BEL.length)];
      const u=26+Math.floor(r()*35);
      const owner=sp.owner||{n:fam,u:u,k:KER[Math.floor(r()*KER.length)]};
      owner.tel='0812-0000-'+String(++tel).padStart(4,'0');
      let mem=sp.mem;
      if(!mem){mem=[[owner.n,lbl('Kepala keluarga','Head of household'),owner.u,'']];const n=Math.floor(r()*4);if(n>0)mem.push([DEP[Math.floor(r()*DEP.length)]+' '+owner.n.split(' ')[1],lbl('Pasangan','Partner'),owner.u-2,'']);for(let k=1;k<n;k++){const a=2+Math.floor(r()*15);mem.push([DEP[Math.floor(r()*DEP.length)],lbl('Anak','Child'),a,a<18?lbl('Data anak: butuh persetujuan orang tua','Child data: parental consent required'):'']);}}
      const e=elev(cx,R.cy);
      out.push({id:id,blok:R.blok,no:i+1,cx:cx,cy:R.cy+STAG[i]*(R.face==='S'?1:-1),rowCy:R.cy,face:R.face,road:R.road,roof:(i+out.length)%3===0?'miring':'datar',w:3.4+((i*7+out.length)%3)*0.12,lantai:sp.lantai||(tp[0]==='54/108'?2:1),paket:'cluster',
        tipe:tp[0],lt:tp[1],lb:tp[2],kt:tp[3],km:tp[4],va:tp[5],thn:2024+Math.floor(r()*2),
        risk:+Math.max(0.05,Math.min(0.95,1-(e-0.3)/1.6)).toFixed(2),evak:!!sp.evak,owner:owner,
        darurat:{n:(sp.darurat&&sp.darurat.n)||(lbl('Keluarga ','The ')+owner.n.split(' ')[1]+lbl('',' family')),tel:'0812-0000-'+String(++tel).padStart(4,'0')},mem:mem});
    });
  });
  return out;
})();

/* Pohon peneduh. Dulu berdiri di dalam halaman rumah; dengan kavling serapat
   sekarang tempatnya memang di trotoar, di jalur belakang, dan di taman —
   persis seperti perumahan sungguhan. Daftar ini dipakai peta 2D DAN 3D,
   jadi keduanya selalu menunjukkan pohon yang sama. */
const TREES=(function(){const t=[];
  ROADS.forEach(function(y){                                        /* peneduh tepi jalan */
    [-1,1].forEach(function(sg){
      /* di trotoar, di antara tutup saluran (5,7 m) dan garis pagar (6,6 m) */
      for(let x=9;x<116;x+=16.6){if(x>50&&x<70)continue;t.push([x,y+sg*6.1]);}
    });
  });
  ROWS.forEach(function(R){                                         /* jalur belakang */
    const y=R.face==='S'?R.cy+10.4:R.cy-10.9;
    for(let x=9.3;x<116;x+=24.9){if(x>50&&x<70)continue;t.push([x,y]);}
  });
  /* median boulevard; dilewati di sekitar bundaran supaya tidak ada pohon
     yang tumbuh di tengah jalur putar */
  for(let y=28;y<128;y+=9)if(Math.abs(y-gy(9.5))>9)t.push([60,y]);
  [[52.6,79],[52.6,73],[52.6,19],[52.6,11],[119,92],[119,32],[101,32],[119,26]].forEach(function(p){t.push(p);});
  /* (66,123) dipindah: tajuknya menjuntai ke jalur putar bundaran */
  [[76,125],[86,125],[68,116],[4,62],[4,56],[52,62],[66,62]].forEach(function(p){t.push(p);});
  return t;})();
const LAMPS=(function(){const l=[];ROADS.forEach(function(y){[8,32,52,72,96].forEach(function(x){l.push([x,y-5.6]);l.push([x+12,y+5.6]);});});[[54.4,16],[65.6,30],[54.4,60],[65.6,74],[54.4,88]].forEach(function(p){l.push(p);});return l;})();
/* Tembok keliling. Bukaannya SELALU di sisi gerbang, selebar boulevard
   (x = 55..65). Daftar ini dipakai peta 2D DAN peta 3D. Sebelumnya ditulis
   dua kali dengan bukaan tetap di y=0; begitu gerbang pindah ke utara,
   tembok utara jadi rapat — mobil menembusnya — dan tembok selatan
   menganga tanpa gerbang. */
const PAGAR=(function(){
  const g=GATE.y, s=(GATE.y===0?CL.H:0);
  return [[0,g,55,g],[65,g,120,g],[0,s,120,s],[0,0,0,CL.H],[120,0,120,CL.H]];
})();
const TK={x0:84,y0:122,x1:114,y1:129}; /* titik kumpul (zona tinggi, dekat gerbang) */
/* ===================== KAMERA AREA UMUM =====================
   Semua kamera di daftar ini berdiri di RUANG BERSAMA: jalan, mulut gerbang,
   lorong belakang, dan area fasilitas. Tidak ada satu pun yang diarahkan ke
   halaman, teras, atau jendela rumah — kamera rumah adalah urusan pemilik
   rumah itu sendiri, dan gambarnya tidak pernah masuk ke peta (PRD §7).

   Daftar ini dipakai bersama oleh peta 2D (07_render.js), peta 3D
   (12_three.js), dan lapisan pantau (13_hud3.js), jadi tidak ada kamera yang
   muncul di satu peta tapi hilang di peta lain.

   t:'banjir' = titik pantau genangan. Di situ ada patok warna yang dibaca
   AI lewat kamera (lihat aiRoadCam di 04_ai.js); ambangnya sama dengan
   mesin: hijau < 0,35 m, kuning 0,35–0,65 m, merah ≥ 0,65 m.
   ry = arah hadap dalam radian; 0 menghadap +y, π/2 menghadap +x.
   ============================================================== */
/* Dicerminkan bersama denah. Arah hadap ikut dicerminkan: ry' = pi - ry,
   karena yang dibalik adalah sumbu y. CAMS[0] tetap titik TERENDAH — setelah
   pencerminan yang terendah adalah jalan y=90, bukan y=30 lagi. */
const CAMS=[
  {x:5.0, y:90,   ry:Math.PI/2,  t:'banjir',    label:lbl('CCTV jalan titik terendah (sisi barat)','Street camera at the lowest point (west side)')},
  {x:5.0, y:30,   ry:Math.PI/2,  t:'banjir',    label:lbl('CCTV jalan barat ujung dalam (zona rendah)','Street camera at the far west end (low zone)')},
  {x:65.6,y:129,  ry:0,          t:'gerbang',   label:lbl('CCTV mulut gerbang','Camera at the gate mouth')},
  {x:53.4,y:95.8, ry:Math.PI*0.75,t:'jalan',    label:lbl('CCTV simpang boulevard dekat gerbang','Camera at the boulevard junction near the gate')},
  {x:66.6,y:24.2, ry:-Math.PI*0.25,t:'jalan',   label:lbl('CCTV simpang boulevard ujung dalam','Camera at the far boulevard junction')},
  {x:54.0,y:60,   ry:-Math.PI/2, t:'jalan',     label:lbl('CCTV lorong belakang','Camera on the back service lane')},
  {x:100.8,y:62,  ry:Math.PI/2,  t:'fasilitas', label:lbl('CCTV area fasilitas','Camera at the shared facilities')},
  {x:84.0,y:120.5,ry:Math.PI/2,  t:'fasilitas', label:lbl('CCTV titik kumpul','Camera at the assembly point')}
];
/* Kamera banjir utama. Dipakai aiRoadCam() dan panel BMKG; tetap bernama
   ROADCAM supaya kode lama tidak perlu ikut berubah. */
const ROADCAM=CAMS[0];
const PATOK_AMBANG=[0.35,0.65];   /* batas hijau→kuning dan kuning→merah (m) */

function frontPt(h){return h.face==='S'?[h.cx,h.cy-4.5-2.6]:[h.cx,h.cy+4.5+2.6];}
function laneY(h){return h.face==='S'?h.rowCy+10.5:h.rowCy-11;}
function hl(h){return lbl('Blok ','Block ')+h.blok+lbl(' No. ',' No. ')+h.no;}
