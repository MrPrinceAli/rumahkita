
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
   20 rumah fiktif: 4 blok × 5 rumah, 2 jalan utama (y=42 & y=102) + boulevard gerbang bermedian (x=55..65),
   taman & titik kumpul di timur. Rumah modern: atap datar/miring, dua lantai berundak, carport. Garis sempadan dibuat berundak.
   KONTUR: tanah turun ke BARAT, ke arah saluran air di sisi barat (x≈0).
   - Zona RENDAH (rawan banjir lebih dulu): kolom barat, x < ±40.
   - Zona TINGGI (relatif aman): kolom timur, x > ±65.
   ============================================================== */
const ROWS=[{blok:'B',cy:26,face:'N',road:42},{blok:'A',cy:56,face:'S',road:42},{blok:'C',cy:86,face:'N',road:102},{blok:'D',cy:116,face:'S',road:102}];
const COLS=[10,24,38,76,92];
const STAG=[0,1.6,-1.1,0.9,-1.4]; /* sempadan berundak agar tidak kaku */
/* Fasilitas umum (zona timur yang lebih tinggi). */
const FAC=[
  {t:'musala',x0:103,y0:15,x1:116,y1:31,label:lbl('Musala','Prayer room')},
  {t:'basket',x0:102,y0:50,x1:117,y1:63,label:lbl('Lapangan basket','Basketball court')},
  {t:'main',x0:102,y0:66,x1:117,y1:77,label:lbl('Taman bermain','Playground')},
  {t:'balai',x0:103,y0:80,x1:116,y1:93,label:lbl('Balai warga','Community hall')},
  {t:'kolam',x0:102,y0:110,x1:117,y1:127,label:lbl('Kolam renang','Swimming pool')},
  {t:'taman',x0:44.5,y0:50,x1:53.5,y1:62,label:lbl('Taman','Garden')},{t:'taman',x0:66.5,y0:80,x1:70,y1:92,label:''},{t:'taman',x0:44.5,y0:110,x1:53.5,y1:124,label:lbl('Taman','Garden')}
];
const JOG=[[100.5,48.5],[118.5,48.5],[118.5,95],[100.5,95]]; /* jogging track mengelilingi fasilitas */
const ROADS=[42,102];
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
      out.push({id:id,blok:R.blok,no:i+1,cx:cx,cy:R.cy+STAG[i]*(R.face==='S'?1:-1),rowCy:R.cy,face:R.face,road:R.road,roof:(i+out.length)%3===0?'miring':'datar',w:5.2+((i*7+out.length)%3)*0.35,lantai:sp.lantai||(tp[0]==='54/108'?2:1),paket:'cluster',
        tipe:tp[0],lt:tp[1],lb:tp[2],kt:tp[3],km:tp[4],va:tp[5],thn:2024+Math.floor(r()*2),
        risk:+Math.max(0.05,Math.min(0.95,1-(e-0.3)/1.6)).toFixed(2),evak:!!sp.evak,owner:owner,
        darurat:{n:(sp.darurat&&sp.darurat.n)||(lbl('Keluarga ','The ')+owner.n.split(' ')[1]+lbl('',' family')),tel:'0812-0000-'+String(++tel).padStart(4,'0')},mem:mem});
    });
  });
  return out;
})();

const TREES=(function(){const t=[];ROWS.forEach(function(R){[17,31,84].forEach(function(x){t.push([x,R.cy+(R.face==='S'?-6.5:6.5)]);});[48,70].forEach(function(x){t.push([x,R.cy]);});});
  for(let y=8;y<98;y+=9)t.push([60,y]);                                   /* pohon di median boulevard */
  [[46,52],[52,60],[47,116],[52,122],[68,84],[119,40],[119,100],[101,100],[119,106]].forEach(function(p){t.push(p);}); /* taman */
  [[30,7],[18,9],[8,7],[44,10],[4,70],[4,76],[30,70],[82,70]].forEach(function(p){t.push(p);});return t;})();
const LAMPS=(function(){const l=[];ROADS.forEach(function(y){[8,32,52,72,96].forEach(function(x){l.push([x,y-5.6]);l.push([x+12,y+5.6]);});});[[54.4,16],[65.6,30],[54.4,60],[65.6,74],[54.4,88]].forEach(function(p){l.push(p);});return l;})();
const TK={x0:84,y0:3,x1:114,y1:10}; /* titik kumpul (zona tinggi, dekat gerbang) */
const ROADCAM={x:5,y:102,label:lbl('CCTV jalan titik terendah (barat daya)','Street camera at the lowest point (south-west)')}; /* kamera area umum + patok warna */

function frontPt(h){return h.face==='S'?[h.cx,h.cy-4.5-2.6]:[h.cx,h.cy+4.5+2.6];}
function laneY(h){return h.face==='S'?h.rowCy+10.5:h.rowCy-11;}
function hl(h){return lbl('Blok ','Block ')+h.blok+lbl(' No. ',' No. ')+h.no;}
