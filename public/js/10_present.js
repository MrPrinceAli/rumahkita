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
/* 'ai' → Info (kanan); 'sop'/'metrik'/'log' → panel bawah yang dibentangkan. */
function ptab(t){
  if(t==='sop'||t==='metrik'||t==='log'){UI.btab=t;if(typeof liniBuka==='function')liniBuka(true);}
  else UI.tab=t==='ai'?'info':t;
  renderTab();
}
function pfollow(on){const f=$('follow');if(f)f.checked=!!on;}

const STORY=[
{
 key:'maling',
 label:lbl('Cerita 1 · Maling di Blok A No. 3','Story 1 · Burglary at Block A No. 3'),
 tail:10,
 beats:[
  {at:0,head:lbl('21:47 · Rumah A3 sedang kosong','21:47 · House A3 is empty'),
   cap:lbl('Pemilik A3 keluar kota, jadi rumah berstatus kosong. Panel Kamera memutar klip kamera ruang keluarga A3, dan YOLO membacanya langsung di browser ini. Satpam tidak melihat videonya sama sekali, hanya alert teks dari aturan.',
           'The owner of A3 is out of town, so the house is flagged empty. The camera panel plays the A3 family-room camera clip, and YOLO reads it right here in the browser. The guard never sees the video, only the rule\u2019s text alert.'),
   run:function(){
     resetSim();S.target='A3';const ts=$('tgtSel');if(ts)ts.value='A3';
     setRole('satpam');pfollow(true);setView('iso');S.speed=1;S.running=true;
     ptab('ai');focusHouse(H.A3);mark('ctl');
     /* Panel Kamera dibuka lewat fungsi yang sama dengan tombolnya. Alur maling
        dimulai oleh aturan deteksi (YOLO), bukan oleh mode presentasi. Kalau
        deteksi lokal tidak mungkin di browser ini, tombol skenario biasa dipakai. */
     H.A3.kosong=true;
     PRESENT.kamera=typeof camShow==='function'&&!!camShow('H:A3:keluarga','maling');
     if(!PRESENT.kamera)startMaling();
   }},
  /* Menunggu aturan kamera memicu alur maling; paling lama `grace` detik, lalu
     tombol skenario yang sama dipakai supaya panggung tidak macet. */
  {at:1,grace:10,head:lbl('Kamera melihat orang di dalam rumah','The camera sees a person inside the house'),
   when:function(){return !!pinc('maling');},
   run:function(){
     if(!pinc('maling')){startMaling();
       return lbl('Model kamera belum siap di perangkat ini, jadi alur dimulai dari tombol skenario Maling. Aturan dan aksinya tetap sama persis.',
                  'The camera model is not ready on this device, so the flow starts from the Burglary scenario button. The rules and actions are exactly the same.');}
     return PRESENT.kamera
       ?lbl('YOLO melihat orang di ruang keluarga pada 3 dari 5 frame berturut-turut, dan rumah sedang kosong. Aturan itulah yang memulai alur maling. Frame-nya tidak keluar dari browser sampai aturan memicu.',
            'YOLO sees a person in the family room in 3 of 5 consecutive frames, and the house is empty. That rule starts the burglary flow. No frame leaves the browser until a rule fires.')
       :lbl('Kamera A3 mengirim sinyal orang di dalam rumah saat rumah kosong. Aturan itu memulai alur maling.',
            'The A3 camera signals a person inside the house while the house is empty. That rule starts the burglary flow.');
   }},
  {at:4,head:lbl('Astra membaca foto kamera','Astra reads the camera photo'),
   cap:lbl('Astra menjelaskan apa yang terlihat: satu orang tak dikenal bergerak ke arah jendela. Tanpa pengenalan wajah dan tanpa menebak identitas, yang dilaporkan hanya perilaku dan objek. Skor dan aksi tetap dihitung aturan.',
           'Astra describes what is visible: one unknown person moving towards a window. No face recognition and no guessing at identity, so it reports behaviour and objects only. Scores and actions are still computed by rules.'),
   when:function(){const i=pinc('maling');return i&&i.score>0;},
   run:function(){ptab('ai');focusHouse(H.A3);}},
  {at:9,head:lbl('Tiga sinyal dari tiga arah','Three signals from three directions'),
   cap:lbl('Sensor jendela lalu kontak pintu belakang menyusul. Bukan satu alarm tunggal yang gampang salah, karena korelasi beberapa sinyal yang menaikkan skor melewati ambang Siaga 2.',
           'The window sensor fires, then the back door contact follows. This is not one lone alarm that is easy to get wrong: several correlated signals push the score past the level 2 threshold.'),
   when:function(){const i=pinc('maling');return i&&i.lvl>=2;}},
  {at:14,head:lbl('Satu kejadian, satu cluster siaga','One incident, one cluster on alert'),
   cap:lbl('Lampu dan sirine A3 menyala, gerbang utama DITUTUP dan DIKUNCI (hanya satpam yang bisa membukanya), dan tetangga terdekat berubah WASPADA. Gelombang siaganya terlihat di peta.',
           'The lights and siren at A3 come on, the main gate CLOSES and LOCKS (only the guard can unlock it), and the nearest neighbours switch to WATCH. The alert wave is visible on the map.'),
   run:function(){setView('top');}},
  {at:21,head:lbl('Rumah kosong dikunci, rumah berpenghuni tidak','Empty houses lock, occupied ones do not'),
   cap:lbl('Sejak sinyal pertama, A3 dan rumah lain yang sedang kosong langsung dikunci otomatis. Seluruh warga cluster menerima alert dengan pilihan di HP: rumah kosong tetap kunci atau buka, rumah berpenghuni kunci atau biarkan. Sistem tidak mengunci rumah berpenghuni, karena mengunci orang di dalam rumah berbahaya saat darurat.',
           'From the first signal, A3 and the other empty houses lock automatically right away. Every resident in the cluster gets an alert with a choice on their phone: empty houses keep locked or unlock, occupied houses lock or leave it. The system never locks occupied houses, because locking people inside is dangerous in an emergency.'),
   run:function(){ptab('hp');setView('iso');}},
  {at:28,head:lbl('Kalau manusia diam, kasusnya naik sendiri','If nobody answers, the case escalates by itself'),
   cap:lbl('Kartu insiden menampilkan hitung mundur verifikasi satpam. Begitu habis, kasus naik otomatis ke pengurus, lalu ke pemilik. Sistem tidak pernah menambah tindakan berisiko sendiri hanya karena tidak ada yang menjawab.',
           'The incident card shows the guard\u2019s verification countdown. When it runs out the case escalates automatically to the committee, then to the owner. The system never adds a risky action on its own just because nobody replied.'),
   run:function(){ptab('ai');}},
  {at:30,head:lbl('Manusia yang memutuskan','A person decides'),
   run:function(){
     const who=pverify('maling','nyata');focusHouse(H.A3);
     return lbl((who||'Petugas')+' memverifikasi: ancaman nyata. Satpam bergerak ke lokasi dan muncul saran "hubungi polisi (110)". Menelepon tetap keputusan manusia, bukan aksi otomatis.'+
                 (who&&who!=='Satpam'?' Perhatikan, satpam tadi tidak menjawab, jadi keputusannya memang sudah naik ke '+who.toLowerCase()+'.':''),
                (who||'An officer')+' verifies: real threat. The guard moves to the scene and the advice "call the police (110)" appears. Making that call stays a human decision, never an automatic action.'+
                 (who&&who!=='Guard'?' Notice that the guard did not answer, so the decision has already moved up to the '+who.toLowerCase()+'.':''));
   }},
  {at:44,head:lbl('Semuanya bisa dilacak','All of it is traceable'),
   cap:lbl('Tab SOP memperlihatkan aturan per kejadian dan daftar tindakan. Linimasa di bawah peta mencatat siapa melakukan apa dan pada detik berapa, jadi tidak ada kotak hitam.',
           'The SOP tab shows the rules per incident and the action list. The timeline under the map records who did what and at which second, so there is no black box.'),
   run:function(){ptab('sop');}}
 ]
},
{
 key:'banjir',
 label:lbl('Cerita 2 · Banjir','Story 2 · Flooding'),
 tail:12,
 beats:[
  {at:0,head:lbl('Cerita kedua: banjir','Second story: flooding'),
   cap:lbl('Kasus maling tadi sengaja dibiarkan terbuka. Sekarang tiga masukan dibaca bersama: prakiraan hujan BMKG, sensor tinggi air saluran, dan CCTV jalan dengan patok warna.',
           'The burglary case is deliberately left open. Three inputs are now read together: the BMKG rain forecast, the channel water level sensor, and the street camera with its colour-coded gauge.'),
   run:function(){
     setRole('pengurus');UIOPT.kontur=true;const kb=$('kontur');if(kb)kb.checked=true;
     if(typeof camHide==='function')camHide();
     setView('top');ptab('ai');startBanjir();mark('bmkg');
   }},
  {at:8,head:lbl('Kontur menentukan siapa kena lebih dulu','The contours decide who gets hit first'),
   cap:lbl('Tanah cluster turun ke barat, ke arah saluran. Zona rendah di barat tergenang lebih dulu sementara zona tinggi di timur tetap kering, dan itu sebabnya peringatan dikirim per rumah alih-alih seragam ke semua orang.',
           'The ground slopes west, towards the channel. The low zone in the west floods first while the high zone in the east stays dry, which is why warnings go out house by house rather than uniformly to everyone.'),
   when:function(){return !!(S.flood&&S.flood.score>=0.35);}},
  {at:20,head:lbl('Astra membaca patok warna','Astra reads the colour gauge'),
   cap:lbl('Air di jalan sudah menyentuh batas KUNING pada patok. Kamera hanya pendapat kedua, karena penentu utamanya tetap sensor air; patok bisa tidak terlihat saat gelap atau hujan deras.',
           'The water in the street has reached the YELLOW mark on the gauge. The camera is only a second opinion: the water sensor remains the primary source, because the gauge can be invisible in the dark or heavy rain.'),
   when:function(){return !!(S.flood&&S.flood.patok&&S.flood.patok!=='hijau');},
   run:function(){ptab('ai');}},
  {at:28,head:lbl('Keselamatan jiwa menang','Life safety wins'),
   cap:lbl('Banjir mencapai Siaga 2, jadi gerbang DIBUKA sebagai jalur evakuasi, padahal kasus maling tadi menguncinya. Aturannya tegas: keselamatan jiwa di atas keamanan properti, dan pembatalan itu dicatat di linimasa.',
           'The flood reaches level 2, so the gate OPENS as an evacuation route even though the burglary case had locked it. The rule is firm: life safety outranks property security, and the override is written to the timeline.'),
   when:function(){const i=pinc('banjir');return i&&i.lvl>=2;},
   run:function(){setView('iso');}},
  {at:36,head:lbl('Manusia memutuskan evakuasi','A person decides on evacuation'),
   run:function(){
     const who=pverify('banjir','kirim');
     return lbl((who||'Pengurus')+' menyetujui peringatan evakuasi. Rumah dengan penghuni yang butuh bantuan didahulukan, dan yang tampil ke petugas hanya penandanya, tanpa nama dan tanpa kondisi medis. Warga berjalan ke titik kumpul.',
                (who||'The committee')+' approves the evacuation warning. Houses with residents who need help are prioritised, and all the officer sees is the flag, with no names and no medical details. Residents walk to the assembly point.');
   }},
  {at:50,head:lbl('Penutup','Closing'),
   cap:lbl('Angka di tab Metrik adalah hasil simulasi, bukan data lapangan. Semua rumah mendapat perlindungan yang sama, dibiayai bersama lewat IPL seperti satpam dan lampu jalan. Satu kejadian, satu cluster siaga.',
           'The figures in the Metrics tab are simulation output, not field data. Every house gets the same protection, paid for together through the shared service fee, like the guard and the street lighting. One incident, one cluster on alert.'),
   run:function(){ptab('metrik');setView('tour');}}
 ]
}];

function presentStart(){
  PRESENT.on=true;PRESENT.fin=false;PRESENT.story=-1;
  document.body.classList.add('present');
  /* Lapisan pantau dinyalakan lewat fungsi yang sama dengan tombolnya, bukan
     lewat jalur khusus: naskah presentasi tidak boleh bisa melakukan apa pun
     yang tidak bisa dilakukan operator manusia. Dimatikan lagi saat keluar. */
  if(typeof hud3Toggle==='function'&&typeof HUD3!=='undefined'&&HUD3.ready&&!HUD3.on){
    PRESENT.hudSendiri=true;hud3Toggle(true);
  }
  presentAdvance();
}
function presentAdvance(){
  const P=PRESENT;
  if(P.story+1>=STORY.length){
    P.fin=true;P.head=lbl('Selesai','Finished');
    P.cap=lbl('Dua cerita utama sudah lengkap. Kejadian lain seperti kebakaran, gempa, cuaca ekstrem, darurat medis, alarm palsu, sensor mati, dan internet putus bisa dimainkan manual dari panel kiri.','Both main stories are done. The other incidents, such as fire, earthquake, severe weather, medical emergencies, false alarms, dead sensors and internet outages, can be run by hand from the left panel.');
    mark('present');return;
  }
  const prev=P.story;
  P.story++;P.ix=0;P.base=S.t;P.shown=S.t;
  /* Jembatan antarcerita: panel narasi tidak pernah dibiarkan kosong. */
  P.head=STORY[P.story].label;
  P.cap=prev<0
    ? lbl('Dua cerita akan diputar berurutan. Semua yang terjadi dihitung oleh aturan yang sama seperti pemakaian manual, dan mode ini hanya menekan tombolnya untuk Anda.','Two stories will play in sequence. Everything that happens is computed by the same rules as manual use; this mode only presses the buttons for you.')
    : lbl('Cerita sebelumnya sengaja dibiarkan terbuka, supaya terlihat apa yang terjadi ketika dua kejadian meminta hal yang bertentangan pada gerbang yang sama.','The previous story is deliberately left open, so you can see what happens when two incidents ask for opposite things from the same gate.');
  mark('present');
}
function presentStop(){
  PRESENT.on=false;PRESENT.fin=false;PRESENT.head='';PRESENT.cap='';
  document.body.classList.remove('present');
  /* hanya dimatikan kalau memang presentasi yang menyalakannya; kalau
     operator sudah menyalakannya sendiri sebelum presentasi, dibiarkan */
  if(PRESENT.hudSendiri&&typeof hud3Toggle==='function'){
    PRESENT.hudSendiri=false;hud3Toggle(false);
  }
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
    if(b.when&&!b.when()&&!P.force&&el<b.at+(b.grace!=null?b.grace:PRESENT_GRACE))break;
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
      (st&&!P.fin?'<span class="pz-n mono">'+lbl('babak ','beat ')+at+'/'+n+'</span>':'')+
      '<span class="pz-a">'+
        '<button class="btn sm" data-act="pplay">'+ic(S.running?'pause':'play',13)+(S.running?lbl('Jeda','Pause'):lbl('Lanjut','Resume'))+'</button>'+
        '<button class="btn sm" data-act="pskip">'+(P.fin?lbl('Tutup','Close'):lbl('Lewati','Skip'))+ic('rotr',13)+'</button>'+
        '<button class="btn sm" data-act="pstop">'+ic('x',13)+lbl('Keluar','Exit')+'</button>'+
      '</span></div>'+
    (P.head?'<div class="pz-k">'+esc(P.head)+'</div>':'')+
    '<div class="pz-c">'+esc(P.cap)+'</div>'+
    '<div class="pz-f"><span class="badge fiktif">'+lbl('DATA FIKTIF · SIMULASI','FICTIONAL DATA · SIMULATION')+'</span>'+
      '<span class="note">'+lbl('Mode presentasi hanya menekan tombol yang sama seperti operator manusia. Tidak ada jalur khusus di mesin aturan.','Presentation mode only presses the same buttons a human operator would. There is no special path through the rules engine.')+'</span></div>');
}

/* Daftarkan ke papan render 08_ui.js (tanpa mengubah objek aslinya). */
RENDER.present=[renderPresent];
RENDER.ctl.push(renderPresent);
