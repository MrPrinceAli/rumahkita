/* ===================== MODE PRESENTASI (F-24) =====================
   Memutar Cerita 1 (maling Blok A No. 3) lalu Cerita 2 (banjir) dari PRD §4,
   lengkap dengan sorotan otomatis: fokus kamera peta, ganti sudut pandang,
   ganti peran, ganti tab kanan, dan verifikasi manusia yang diperankan.

   Aturan yang tetap dipatuhi:
   - Tidak ada jalur khusus di mesin simulasi. Mode ini hanya menekan tombol
     yang juga bisa ditekan manusia (startMaling, doVerify, setRole, setView).
     Jadi apa yang terlihat di panggung = perilaku aturan yang sebenarnya.
   - Narasi tiap babak boleh menunggu kondisi nyata (`when`) supaya teks tidak
     pernah mengklaim sesuatu yang belum terjadi di mesin. `grace` = batas sabar
     (detik simulasi); setelah itu babak dijalankan apa adanya agar demo tidak macet.
   ================================================================== */
const PRESENT={on:false,story:-1,ix:0,base:0,shown:0,head:'',cap:'',fin:false};
const PRESENT_GRACE=30;

function pinc(type){return S.incs.filter(function(i){return i.type===type&&!i.closed;})[0]||null;}
/* Memerankan manusia yang SEDANG memegang keputusan. Kalau batas waktu
   verifikasi sudah lewat, kasusnya memang sudah naik ke pengurus/pemilik —
   mode presentasi mengikuti itu dan narasinya menyesuaikan, bukan memaksa. */
function pverify(type,opt){
  const i=pinc(type);
  if(!i||!i.verify||i.verify.done)return null;
  const role=i.verify.role;
  setRole(role);
  if(!canVerify(i,role))return null;
  doVerify(i.id,opt);
  return ROLE[role].label;
}
function ptab(t){UI.tab=t;renderTab();}
function pfollow(on){const f=$('follow');if(f)f.checked=!!on;}

const STORY=[
{
 key:'maling',
 label:'Cerita 1 · Maling di Blok A No. 3',
 tail:10,
 beats:[
  {at:0,head:'21:47 · Rumah A3 sedang kosong',
   cap:'Pemilik A3 keluar kota, jadi rumah berstatus kosong. Kamera luar menangkap gerakan di halaman belakang. Yang dikirim ke sistem bukan siaran video, hanya satu foto saat ada sinyal mencurigakan.',
   run:function(){
     resetSim();S.target='A3';const ts=$('tgtSel');if(ts)ts.value='A3';
     setRole('satpam');pfollow(true);setView('iso');S.speed=1;S.running=true;
     ptab('ai');startMaling();focusHouse(H.A3);mark('ctl');
   }},
  {at:4,head:'Astra membaca foto kamera',
   cap:'Astra menjelaskan apa yang terlihat: satu orang tak dikenal bergerak ke arah jendela. Tanpa pengenalan wajah dan tanpa menebak identitas — hanya perilaku dan objek. Skor dan aksi tetap dihitung aturan, bukan AI.',
   when:function(){const i=pinc('maling');return i&&i.score>0;},
   run:function(){ptab('ai');focusHouse(H.A3);}},
  {at:9,head:'Tiga sinyal dari tiga arah',
   cap:'Sensor jendela lalu kontak pintu belakang menyusul. Bukan satu alarm tunggal yang gampang salah: korelasi beberapa sinyal menaikkan skor melewati ambang Siaga 2.',
   when:function(){const i=pinc('maling');return i&&i.lvl>=2;}},
  {at:14,head:'Satu kejadian, satu cluster siaga',
   cap:'Lampu halaman dan sirine rumah target menyala, palang gerbang menahan kendaraan keluar sampai diperiksa, dan tetangga terdekat berubah WASPADA — lihat gelombang siaga di peta.',
   run:function(){setView('top');}},
  {at:21,head:'Saran, bukan perintah',
   cap:'HP tetangga menerima SARAN "kunci pintu sekarang?". Sistem tidak pernah mengunci rumah warga otomatis — tombolnya ada di tangan pemilik. Yang dikunci hanya gerbang cluster, dan itu lepas sendiri agar warga tidak terkurung.',
   run:function(){ptab('hp');setView('iso');}},
  {at:28,head:'Kalau manusia diam, kasusnya naik sendiri',
   cap:'Kartu insiden menampilkan hitung mundur verifikasi satpam. Bila habis, kasus naik otomatis ke pengurus, lalu ke pemilik. Sistem tidak pernah menambah tindakan berisiko sendiri hanya karena tidak ada yang menjawab.',
   run:function(){ptab('ai');}},
  {at:30,head:'Manusia yang memutuskan',
   run:function(){
     const who=pverify('maling','nyata');focusHouse(H.A3);
     return (who||'Petugas')+' memverifikasi: ancaman nyata. Satpam bergerak ke lokasi dan muncul saran "hubungi polisi (110)" — menelepon tetap keputusan manusia, bukan aksi otomatis.'+
       (who&&who!=='Satpam'?' Perhatikan: satpam tadi tidak menjawab, jadi keputusannya memang sudah naik ke '+who.toLowerCase()+'.':'');
   }},
  {at:44,head:'Semuanya bisa dilacak',
   cap:'Tab SOP memperlihatkan aturan per kejadian dan daftar tindakan; linimasa di bawah peta mencatat siapa melakukan apa dan pada detik berapa. Tidak ada kotak hitam.',
   run:function(){ptab('sop');}}
 ]
},
{
 key:'banjir',
 label:'Cerita 2 · Banjir',
 tail:12,
 beats:[
  {at:0,head:'Cerita kedua: banjir',
   cap:'Kasus maling tadi sengaja dibiarkan terbuka. Sekarang tiga masukan dibaca bersama: prakiraan hujan BMKG, sensor tinggi air saluran, dan CCTV jalan dengan patok warna.',
   run:function(){
     setRole('pengurus');UIOPT.kontur=true;const kb=$('kontur');if(kb)kb.checked=true;
     setView('top');ptab('ai');startBanjir();mark('bmkg');
   }},
  {at:8,head:'Kontur menentukan siapa kena lebih dulu',
   cap:'Tanah cluster turun ke barat, ke arah saluran. Zona rendah di barat tergenang lebih dulu sementara zona tinggi di timur tetap kering — itu sebabnya peringatan dikirim per rumah, bukan seragam ke semua orang.',
   when:function(){return !!(S.flood&&S.flood.score>=0.35);}},
  {at:20,head:'Astra membaca patok warna',
   cap:'Air di jalan sudah menyentuh batas KUNING pada patok. Kamera hanya pendapat kedua: penentu utamanya tetap sensor air, karena patok bisa tidak terlihat saat gelap atau hujan deras.',
   when:function(){return !!(S.flood&&S.flood.patok&&S.flood.patok!=='hijau');},
   run:function(){ptab('ai');}},
  {at:28,head:'Keselamatan jiwa menang',
   cap:'Banjir mencapai Siaga 2, jadi gerbang DIBUKA sebagai jalur evakuasi — padahal kasus maling tadi memintanya ditahan. Aturannya tegas: keselamatan jiwa di atas keamanan properti, dan pembatalan itu dicatat di linimasa.',
   when:function(){const i=pinc('banjir');return i&&i.lvl>=2;},
   run:function(){setView('iso');}},
  {at:36,head:'Manusia memutuskan evakuasi',
   run:function(){
     const who=pverify('banjir','kirim');
     return (who||'Pengurus')+' menyetujui peringatan evakuasi. Rumah dengan penghuni yang butuh bantuan didahulukan — yang tampil ke petugas hanya penandanya, tanpa nama dan tanpa kondisi medis. Warga berjalan ke titik kumpul.';
   }},
  {at:50,head:'Penutup',
   cap:'Angka di tab Metrik adalah hasil simulasi, bukan data lapangan. Semua rumah mendapat perlindungan yang sama, dibiayai bersama lewat IPL seperti satpam dan lampu jalan. Satu kejadian, satu cluster siaga.',
   run:function(){ptab('metrik');setView('tour');}}
 ]
}];

function presentStart(){
  PRESENT.on=true;PRESENT.fin=false;PRESENT.story=-1;
  document.body.classList.add('present');
  presentAdvance();
}
function presentAdvance(){
  const P=PRESENT;
  if(P.story+1>=STORY.length){
    P.fin=true;P.head='Selesai';
    P.cap='Dua cerita utama sudah lengkap. Kejadian lain — kebakaran, gempa, cuaca ekstrem, darurat medis, alarm palsu, sensor mati, internet putus — bisa dimainkan manual dari panel kiri.';
    mark('present');return;
  }
  const prev=P.story;
  P.story++;P.ix=0;P.base=S.t;P.shown=S.t;
  /* Jembatan antarcerita: panel narasi tidak pernah dibiarkan kosong. */
  P.head=STORY[P.story].label;
  P.cap=prev<0
    ? 'Dua cerita akan diputar berurutan. Semua yang terjadi dihitung oleh aturan yang sama seperti pemakaian manual — mode ini hanya menekan tombolnya untuk Anda.'
    : 'Cerita sebelumnya sengaja dibiarkan terbuka, supaya terlihat apa yang terjadi ketika dua kejadian meminta hal yang bertentangan pada gerbang yang sama.';
  mark('present');
}
function presentStop(){
  PRESENT.on=false;PRESENT.fin=false;PRESENT.head='';PRESENT.cap='';
  document.body.classList.remove('present');
  mark('present');
}
/* Lompat ke babak berikutnya tanpa menunggu waktu simulasi. */
function presentSkip(){
  const P=PRESENT,st=STORY[P.story];
  if(!P.on)return;
  if(P.fin){presentStop();return;}
  if(!st||P.ix>=st.beats.length){presentAdvance();return;}
  P.base=S.t-st.beats[P.ix].at;
  PRESENT.force=true;
  presentTick();
  PRESENT.force=false;
}
function presentTick(){
  const P=PRESENT;
  if(!P.on||P.fin)return;
  const st=STORY[P.story];if(!st)return;
  const el=S.t-P.base;
  while(P.ix<st.beats.length){
    const b=st.beats[P.ix];
    if(el<b.at&&!P.force)break;
    if(b.when&&!b.when()&&!P.force&&el<b.at+PRESENT_GRACE)break;
    P.ix++;P.shown=S.t;
    if(b.head)P.head=b.head;
    if(b.cap!=null)P.cap=b.cap;
    /* run() boleh mengembalikan teks narasi, dipakai bila babaknya perlu
       menyebut siapa yang benar-benar mengambil keputusan. */
    try{if(b.run){const r=b.run();if(typeof r==='string'&&r)P.cap=r;}}catch(e){console.error('present beat',e);}
    mark('present');
    if(P.force)break;
  }
  if(P.ix>=st.beats.length&&S.t-P.shown>(st.tail||10))presentAdvance();
}
function renderPresent(){
  const el=$('present');if(!el)return;
  const P=PRESENT;
  if(!P.on){el.style.display='none';return;}
  el.style.display='block';
  const st=STORY[P.story];
  const n=st?st.beats.length:0,at=Math.min(P.ix,n);
  setHTML(el,
    '<div class="pz-h"><span class="pz-t">'+esc(P.fin?'Mode presentasi':(st?st.label:''))+'</span>'+
      (st&&!P.fin?'<span class="pz-n mono">babak '+at+'/'+n+'</span>':'')+
      '<span class="pz-a">'+
        '<button class="btn sm" data-act="pplay">'+ic(S.running?'pause':'play',13)+(S.running?'Jeda':'Lanjut')+'</button>'+
        '<button class="btn sm" data-act="pskip">'+(P.fin?'Tutup':'Lewati')+ic('rotr',13)+'</button>'+
        '<button class="btn sm" data-act="pstop">'+ic('x',13)+'Keluar</button>'+
      '</span></div>'+
    (P.head?'<div class="pz-k">'+esc(P.head)+'</div>':'')+
    '<div class="pz-c">'+esc(P.cap)+'</div>'+
    '<div class="pz-f"><span class="badge fiktif">DATA FIKTIF · SIMULASI</span>'+
      '<span class="note">Mode presentasi hanya menekan tombol yang sama seperti operator manusia. Tidak ada jalur khusus di mesin aturan.</span></div>');
}

/* Daftarkan ke papan render 08_ui.js (tanpa mengubah objek aslinya). */
RENDER.present=[renderPresent];
RENDER.ctl.push(renderPresent);
