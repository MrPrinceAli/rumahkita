
const CL={nama:'Cluster Taman Fiktif Asri',W:120,H:132,cx:60,cy:66};
const ROLE={
  satpam:{label:lbl('Satpam','Guard'),short:lbl('Satpam','Guard')},
  pengurus:{label:lbl('Pengurus','Committee'),short:lbl('Pengurus','Committee')},
  pemilik:{label:lbl('Pemilik','Owner'),short:lbl('Pemilik','Owner')}
};
const SENS={
  panic:{n:'Tombol darurat',i:'siren'},
  pintu:{n:'Kontak pintu',i:'door'},
  asap:{n:'Detektor asap + suhu',i:'flame'},
  jendela:{n:'Sensor jendela',i:'window'},
  banjir:{n:'Sensor tinggi air',i:'water'},
  listrik:{n:'Pemantau listrik + relay',i:'power'},
  getar:{n:'Sensor getar (MEMS)',i:'vib'},
  pir:{n:'Sensor gerak dalam rumah',i:'motion'},
  cctv:{n:'Kamera luar + visi AI',i:'camera'},
  petir:{n:'Penangkal petir & SPD',i:'bolt'},
  kunci:{n:'Kunci pintu pintar',i:'lock'},
  jatuh:{n:'Sensor jatuh (radar, tanpa kamera)',i:'pulse'}
};
const SLOC={panic:'Kamar utama',pintu:'Pintu depan & belakang',asap:'Ruang tengah & dapur',jendela:'Jendela belakang & samping',banjir:'Halaman depan',listrik:'Panel MCB (tegangan, proteksi lonjakan, relay)',getar:'Lantai dasar',pir:'Ruang tamu (aktif hanya saat rumah kosong)',cctv:'Teras & halaman belakang (kamera luar)',petir:'Atap & panel listrik',kunci:'Pintu depan (bisa dibuka manual dari dalam, juga saat listrik padam)',jatuh:'Kamar & kamar mandi (radar, tidak merekam gambar)'};
/* Satu set perlindungan yang SAMA untuk semua rumah. Keselamatan tidak dijual bertingkat. */
const PAKET={
  cluster:{n:'Perlindungan cluster',s:['panic','pintu','asap','jendela','banjir','listrik','getar','pir','cctv','petir','kunci','jatuh'],d:'Sama untuk semua rumah: tombol darurat, pintu, jendela, asap + panas, air, listrik/relay, getar, gerak, kamera luar (Astra), kunci pintar, sensor jatuh.'}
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
  {t:'musala',x0:103,y0:15,x1:116,y1:31,label:'Musala'},
  {t:'basket',x0:102,y0:50,x1:117,y1:63,label:'Lapangan basket'},
  {t:'main',x0:102,y0:66,x1:117,y1:77,label:'Taman bermain'},
  {t:'balai',x0:103,y0:80,x1:116,y1:93,label:'Balai warga'},
  {t:'kolam',x0:102,y0:110,x1:117,y1:127,label:'Kolam renang'},
  {t:'taman',x0:44.5,y0:50,x1:53.5,y1:62,label:'Taman'},{t:'taman',x0:66.5,y0:80,x1:70,y1:92,label:''},{t:'taman',x0:44.5,y0:110,x1:53.5,y1:124,label:'Taman'}
];
const JOG=[[100.5,48.5],[118.5,48.5],[118.5,95],[100.5,95]]; /* jogging track mengelilingi fasilitas */
const ROADS=[42,102];
const SALURAN={x0:-5,x1:-1}; /* saluran air di luar tembok barat */

/* tinggi tanah (m, relatif muka air saluran awal). Dipakai peta, kontur, dan logika banjir. */
function elev(x,y){return 0.22+0.0165*x+0.0018*(132-y);}
function zona(h){const e=elev(h.cx,h.cy);return e<0.8?'rendah':(e<1.15?'sedang':'tinggi');}

/* Rumah dengan cerita khusus (sisanya dibuat otomatis, tetap fiktif). */
const SPECIAL={
 A1:{owner:{n:'Raka Pratama',u:41,k:'Karyawan swasta'},mem:[['Raka Pratama','Kepala keluarga',41,''],['Sinta Pratama','Istri',38,''],['Aksa','Anak',9,'Data anak: butuh persetujuan orang tua'],['Nala','Anak',3,'Balita, perlu digendong saat evakuasi']],evak:true},
 A3:{lantai:2,tipe:'45/90',owner:{n:'Bagas Wibowo',u:44,k:'Wiraswasta'},mem:[['Bagas Wibowo','Kepala keluarga',44,''],['Ratna Wibowo','Istri',41,''],['Kirana','Anak',14,'Data anak: butuh persetujuan orang tua']]},
 B2:{owner:{n:'Hartono Wijaya',u:67,k:'Pensiunan'},mem:[['Hartono Wijaya','Kepala keluarga',67,'Lansia, jalan dibantu'],['Sri Wijaya','Istri',64,'']],evak:true},
 C1:{owner:{n:'Eyang Marsih',u:81,k:'Pensiunan'},mem:[['Eyang Marsih','Kepala keluarga',81,'Lansia tinggal sendiri']],evak:true,darurat:{n:'Dian Kusuma (cucu)'}},
 C3:{lantai:2,tipe:'54/108',owner:{n:'Dimas Saputra',u:46,k:'Manajer proyek'},mem:[['Dimas Saputra','Kepala keluarga',46,''],['Ayu Saputra','Istri',43,''],['Reza','Anak',17,'Penyandang disabilitas, butuh pendamping saat evakuasi']],evak:true},
 D2:{owner:{n:'Maya Anggraini',u:38,k:'Perawat'},mem:[['Maya Anggraini','Kepala keluarga',38,''],['Teguh Anggraini','Suami',40,''],['Arka','Anak',5,'Balita']],evak:true},
 B5:{lantai:2,tipe:'54/108',owner:{n:'Rina Kusuma',u:52,k:'Dosen'},mem:[['Rina Kusuma','Kepala keluarga',52,''],['Surya Kusuma','Suami',55,'']]},
 D5:{owner:{n:'Wulan Sari',u:27,k:'Desainer'},mem:[['Wulan Sari','Kepala keluarga',27,'']]}
};
const HD=(function(){
  const r=rng(77);
  const DEP=['Adi','Bayu','Citra','Dewi','Eka','Fajar','Gita','Hadi','Indah','Joko','Kartika','Lina','Made','Nia','Oki','Putri','Rudi','Sari','Tomi','Utami','Vino','Wati','Yoga','Zahra'];
  const BEL=['Santoso','Lestari','Nugroho','Hidayat','Saputra','Pratiwi','Wijaya','Kurniawan','Rahayu','Setiawan','Permana','Susanti'];
  const KER=['Karyawan swasta','Guru','Teknisi','Wiraswasta','Karyawan BUMN','Apoteker','Analis data','Pegawai bank','Dosen','Desainer'];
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
      if(!mem){mem=[[owner.n,'Kepala keluarga',owner.u,'']];const n=Math.floor(r()*4);if(n>0)mem.push([DEP[Math.floor(r()*DEP.length)]+' '+owner.n.split(' ')[1],'Pasangan',owner.u-2,'']);for(let k=1;k<n;k++){const a=2+Math.floor(r()*15);mem.push([DEP[Math.floor(r()*DEP.length)],'Anak',a,a<18?'Data anak: butuh persetujuan orang tua':'']);}}
      const e=elev(cx,R.cy);
      out.push({id:id,blok:R.blok,no:i+1,cx:cx,cy:R.cy+STAG[i]*(R.face==='S'?1:-1),rowCy:R.cy,face:R.face,road:R.road,roof:(i+out.length)%3===0?'miring':'datar',w:5.2+((i*7+out.length)%3)*0.35,lantai:sp.lantai||(tp[0]==='54/108'?2:1),paket:'cluster',
        tipe:tp[0],lt:tp[1],lb:tp[2],kt:tp[3],km:tp[4],va:tp[5],thn:2024+Math.floor(r()*2),
        risk:+Math.max(0.05,Math.min(0.95,1-(e-0.3)/1.6)).toFixed(2),evak:!!sp.evak,owner:owner,
        darurat:{n:(sp.darurat&&sp.darurat.n)||('Keluarga '+owner.n.split(' ')[1]),tel:'0812-0000-'+String(++tel).padStart(4,'0')},mem:mem});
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
const ROADCAM={x:5,y:102,label:'CCTV jalan titik terendah (barat daya)'}; /* kamera area umum + patok warna */

function frontPt(h){return h.face==='S'?[h.cx,h.cy-4.5-2.6]:[h.cx,h.cy+4.5+2.6];}
function laneY(h){return h.face==='S'?h.rowCy+10.5:h.rowCy-11;}
function hl(h){return 'Blok '+h.blok+' No. '+h.no;}
