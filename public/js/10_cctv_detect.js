/* ===================== DETEKSI CCTV (panel Kamera) =====================
   Klip video (public/media/cctv/*.mp4) diputar berulang di panel Kamera.
   Ultralytics YOLO26 nano (objek) dan YOLO26 nano-pose (orang jatuh) dihitung
   di BROWSER pengunjung lewat onnxruntime-web di Web Worker (cctv_worker.js):
   WebGPU bila ada, WASM bila tidak. Tidak ada server tambahan.

   Pembagian kerja:
   - YOLO + ATURAN di file ini (fungsi murni CCTVR, diuji di tests/cctv.test.cjs)
     memutuskan kapan alur lama dimulai: maling, alarm palsu hewan, hewan liar,
     darurat medis.
   - Astra (lewat /api/ai) menilai api, asap, banjir, dan kejadian lain dari
     satu frame tiap 30 dtk per kamera aktif (task cctv_scan). Labelnya
     dipetakan ke skenario oleh tabel tetap CCTVR.scanAction, bukan oleh teks
     bebas dari model. Saat aturan YOLO memicu, satu frame dikirim ke Astra
     untuk penjelasan.
   - Mode Putar ulang: tanpa API, memakai hasil Astra yang direkam per klip.
   - Alur yang dimulai di sini adalah alur yang SAMA dengan tombol skenario
     (startMaling, startPalsu, startMedis, startKebakaran, startBanjir), jadi
     tindakan berisiko tetap lewat konfirmasi manusia.

   Privasi (PRD §11): video kamera rumah hanya tampil untuk pemilik rumah itu,
   video kamera area umum untuk satpam & pengurus. Peran lain hanya melihat
   kotak deteksi. Tanpa pengenalan wajah: YOLO hanya memberi kelas "person".
   ======================================================================= */

/* ---------- ATURAN (murni, tanpa DOM) ---------- */
const CCTVR=(function(){
  const COCO=['person','bicycle','car','motorcycle','airplane','bus','train','truck','boat','traffic light','fire hydrant','stop sign','parking meter','bench','bird','cat','dog','horse','sheep','cow','elephant','bear','zebra','giraffe','backpack','umbrella','handbag','tie','suitcase','frisbee','skis','snowboard','sports ball','kite','baseball bat','baseball glove','skateboard','surfboard','tennis racket','bottle','wine glass','cup','fork','knife','spoon','bowl','banana','apple','sandwich','orange','broccoli','carrot','hot dog','pizza','donut','cake','chair','couch','potted plant','bed','dining table','toilet','tv','laptop','mouse','remote','keyboard','cell phone','microwave','oven','toaster','sink','refrigerator','book','clock','vase','scissors','teddy bear','hair drier','toothbrush'];
  const PET={cat:1,dog:1};
  /* Hewan liar/lepas yang dikenal COCO. Ular, biawak, dan monyet TIDAK ada di
     COCO, jadi untuk itu sistem bergantung pada label Astra "hewan_liar". */
  const WILD={bird:1,horse:1,sheep:1,cow:1,elephant:1,bear:1,zebra:1,giraffe:1};
  const K={N:5,NEED:3,COOL:60,DIAM:5,BIRD_MIN:0.015,GESER:0.06,SUDUT:40,LUPA:1.5};

  /* Satu deteksi: {c:'person', s:0.87, x,y,w,h} dalam pecahan frame (0..1).
     hist: daftar frame terakhir, tiap frame = daftar deteksi. */
  function foot(d){return [d.x+d.w/2,d.y+d.h];}
  function inZone(d,z){if(!z)return true;const f=foot(d);return f[0]>=z.x0&&f[0]<=z.x1&&f[1]>=z.y0&&f[1]<=z.y1;}
  function lastN(hist){return (hist||[]).slice(-K.N);}
  function count(hist,f){return lastN(hist).filter(function(fr){return fr.some(f);}).length;}
  function best(hist,f){let b=null;lastN(hist).forEach(function(fr){fr.forEach(function(d){if(f(d)&&(!b||d.s>b.s))b=d;});});return b;}
  function isPerson(d){return d.c==='person';}
  function isPet(d){return PET[d.c]===1;}
  function isWild(d){return WILD[d.c]===1&&(d.c!=='bird'||d.w*d.h>=K.BIRD_MIN);}

  /* Badan horizontal: garis bahu→pinggul kurang dari SUDUT° dari mendatar.
     Kalau titik tubuhnya tidak yakin, dipakai bentuk kotak (lebih lebar dari tinggi). */
  function lying(p){
    if(!p)return false;
    const k=p.kp||[],ok=function(i){return k[i]&&k[i][2]>=0.4;};
    const sh=[5,6].filter(ok),hp=[11,12].filter(ok);
    if(sh.length&&hp.length){
      const avg=function(ix,j){return ix.reduce(function(a,i){return a+k[i][j];},0)/ix.length;};
      const dx=avg(hp,0)-avg(sh,0),dy=avg(hp,1)-avg(sh,1);
      /* koordinat pecahan frame 16:9 → samakan skala sumbu sebelum mengukur sudut */
      const ang=Math.atan2(Math.abs(dy)*9,Math.abs(dx)*16)*180/Math.PI;
      return ang<K.SUDUT;
    }
    return p.w*16>p.h*9*1.25;
  }
  /* Lacak "berbaring dan diam". st: {since,seen,cx,cy,dur} atau null. t dalam detik.
     Frame yang tidak menemukan orang sama sekali ditoleransi sampai LUPA detik
     (orang berbaring kadang hilang sesaat dari detektor); orang yang terlihat
     berdiri langsung menghapus hitungan. */
  function fallStep(st,p,t){
    if(!p){if(st&&t-st.seen<=K.LUPA)return {since:st.since,seen:st.seen,cx:st.cx,cy:st.cy,dur:t-st.since};return null;}
    if(!lying(p))return null;
    const cx=p.x+p.w/2,cy=p.y+p.h/2;
    if(!st||Math.hypot(cx-st.cx,cy-st.cy)>K.GESER)return {since:t,seen:t,cx:cx,cy:cy,dur:0};
    return {since:st.since,seen:t,cx:st.cx,cy:st.cy,dur:t-st.since};
  }
  /* Pose untuk aturan jatuh: yang berbaring didahulukan, baru skor tertinggi. */
  function pilihPose(poses){let p=null;(poses||[]).forEach(function(q){const lq=lying(q),lp=!!p&&lying(p);if(!p||(lq&&!lp)||(lq===lp&&q.s>p.s))p=q;});return p;}
  /* Satu aturan per kamera hanya boleh memicu sekali per COOL detik. */
  function coolOk(cd,key,t){if(cd[key]!=null&&t-cd[key]<K.COOL)return false;cd[key]=t;return true;}

  /* o: {cam, kind:'rumah'|'umum', kosong, hist, zone, fall, t, cd}
     Hasil: daftar aksi {rule, skor, n, jenis}. rule 'penghuni' = orang terlihat
     tetapi rumah berpenghuni, jadi sengaja TIDAK memicu apa pun. */
  function decide(o){
    const out=[];
    const nP=o.kind==='rumah'?count(o.hist,function(d){return isPerson(d)&&inZone(d,o.zone);}):0;
    const anyP=count(o.hist,isPerson);
    if(nP>=K.NEED){
      const b=best(o.hist,isPerson);
      out.push(o.kosong?{rule:'maling',skor:b.s,n:nP}:{rule:'penghuni',skor:b.s,n:nP});
    }
    const nPet=count(o.hist,isPet);
    /* Orang yang sedang dilacak berbaring kadang terbaca "dog"/"cat" oleh model objek:
       selama pelacak jatuh aktif, alarm palsu hewan tidak dipicu. */
    if(o.kind==='rumah'&&anyP===0&&!o.fall&&nPet>=K.NEED){const b=best(o.hist,isPet);out.push({rule:'palsu',skor:b.s,n:nPet,jenis:b.c});}
    const nW=count(o.hist,isWild);
    if(o.kind==='umum'&&nW>=K.NEED){const b=best(o.hist,isWild);out.push({rule:'hewan',skor:b.s,n:nW,jenis:b.c});}
    if(o.fall&&o.fall.dur>=K.DIAM)out.push({rule:'medis',dur:o.fall.dur});
    return out.filter(function(a){return coolOk(o.cd,o.cam+':'+a.rule,o.t);});
  }
  /* Label Astra (cctv_scan) → skenario. Tabel tetap; label lain tidak memicu. */
  const SCAN={api:'kebakaran',asap:'kebakaran',banjir:'banjir',hewan_liar:'hewan',orang_jatuh:'medis'};
  function scanAction(label){return SCAN[label]||null;}

  return {COCO:COCO,K:K,pilihPose:pilihPose,inZone:inZone,count:count,lying:lying,fallStep:fallStep,coolOk:coolOk,decide:decide,scanAction:scanAction,isWild:isWild,isPet:isPet};
})();

/* ---------- Label klasifikasi (tampilan) ----------
   Yang ditampilkan ke manusia hanya LABEL kelas, bukan angka keyakinan. Angka
   keyakinan tetap dipakai di belakang layar sebagai ambang (TH_DET di worker). */
const KELAS={person:['Orang','Person'],cat:['Kucing','Cat'],dog:['Anjing','Dog'],bird:['Hewan','Animal'],horse:['Hewan','Animal'],
  sheep:['Hewan','Animal'],cow:['Hewan','Animal'],elephant:['Hewan','Animal'],bear:['Hewan','Animal'],zebra:['Hewan','Animal'],giraffe:['Hewan','Animal'],
  car:['Mobil','Car'],truck:['Truk','Truck'],bus:['Bus','Bus'],motorcycle:['Motor','Motorbike'],bicycle:['Sepeda','Bicycle']};
function kelasLabel(c){const k=KELAS[c];return k?lbl(k[0],k[1]):lbl('Objek','Object');}
const LABEL_ASTRA={api:['Api','Fire'],asap:['Asap','Smoke'],banjir:['Banjir','Flood'],hewan_liar:['Hewan liar','Wild animal'],
  orang_jatuh:['Orang jatuh','Person down'],aman:['Aman','Clear'],lainnya:['Lainnya','Other']};
function labelAstra(l){const k=LABEL_ASTRA[l];return k?lbl(k[0],k[1]):String(l||'');}
/* ---------- Kamera & klip ----------
   Setiap rumah punya LIMA kamera (halaman depan + empat ruang dalam). Kamera area
   umum tetap dari CAMS. Tiap kamera punya klip "Normal" (tanpa kejadian) sebagai
   bawaan, lalu klip kejadian yang masuk akal untuk tempat itu. */
const CDCLIPS=[
  {id:'depan',      n:lbl('Normal','Normal'),normal:true},
  {id:'ular_halaman',n:lbl('Ular di halaman','Snake in the yard')},
  {id:'tamu',       n:lbl('Normal','Normal'),normal:true},
  {id:'penyusup',   n:lbl('Orang di ruang tamu (malam)','Person in the living room (night)')},
  {id:'keluarga',   n:lbl('Normal','Normal'),normal:true},
  {id:'maling',     n:lbl('Maling di ruang keluarga (malam)','Burglar in the family room (night)')},
  {id:'lewat',      n:lbl('Penghuni lewat (siang)','Resident walks past (day)')},
  {id:'dapur',      n:lbl('Normal','Normal'),normal:true},
  {id:'api_dapur',  n:lbl('Api di kompor','Fire on the stove')},
  {id:'jatuh_dapur',n:lbl('Orang jatuh di dapur','Person falls in the kitchen')},
  {id:'tidur',      n:lbl('Normal','Normal'),normal:true},
  {id:'jalan',      n:lbl('Normal','Normal'),normal:true},
  {id:'jatuh',      n:lbl('Orang jatuh (titik kumpul)','Person falls (assembly point)')},
  {id:'kebakaran',  n:lbl('Rumah terbakar','House on fire')},
  {id:'banjir',     n:lbl('Jalan banjir','Flooded street')},
  {id:'hewan_liar', n:lbl('Ular di jalan','Snake on the road')}
];
/* Lima kamera rumah. clips[0] = klip Normal. luar:true = kamera luar (pakai zona halaman). */
const CDRUANG=[
  {id:'depan',   n:lbl('Halaman depan','Front yard'),  luar:true,clips:['depan','ular_halaman']},
  {id:'tamu',    n:lbl('Ruang tamu','Living room'),    clips:['tamu','penyusup']},
  {id:'keluarga',n:lbl('Ruang keluarga','Family room'),clips:['keluarga','maling','lewat']},
  {id:'dapur',   n:lbl('Dapur','Kitchen'),             clips:['dapur','api_dapur','jatuh_dapur']},
  {id:'tidur',   n:lbl('Kamar tidur','Bedroom'),       clips:['tidur']}
];
const CDUMUM_CLIPS=['jalan','jatuh','kebakaran','banjir','hewan_liar'];
/* Zona halaman: bagian frame tempat orang dianggap "di halaman" (titik kaki). */
const CDZONE={x0:0.02,y0:0.30,x1:0.98,y1:1.0};
/* Hasil Astra yang direkam per klip, untuk mode Putar ulang (tanpa API). */
const CDREPLAY={
  depan:{label:'aman',yakin:0.9,ringkas:lbl('Halaman depan dan pintu pagar sepi pada siang hari.','The front yard and gate are quiet in daylight.'),saran:''},
  tamu:{label:'aman',yakin:0.9,ringkas:lbl('Ruang tamu kosong dan rapi. Tidak ada orang, api, atau asap.','The living room is empty and tidy. No person, fire or smoke.'),saran:''},
  keluarga:{label:'aman',yakin:0.9,ringkas:lbl('Ruang keluarga sepi, TV mati.','The family room is quiet, TV off.'),saran:''},
  dapur:{label:'aman',yakin:0.9,ringkas:lbl('Dapur kosong, kompor tidak menyala.','The kitchen is empty, the stove is off.'),saran:''},
  tidur:{label:'aman',yakin:0.9,ringkas:lbl('Kamar tidur kosong.','The bedroom is empty.'),saran:''},
  jalan:{label:'aman',yakin:0.9,ringkas:lbl('Jalan perumahan lengang pada pagi hari.','A quiet residential street in the morning.'),saran:''},
  penyusup:{label:'lainnya',yakin:0.8,ringkas:lbl('Satu orang berjalan di ruang tamu pada malam hari. Tidak ada api, asap, atau genangan.','One person walking through the living room at night. No fire, smoke or flooding.'),saran:lbl('Biarkan aturan kamera rumah yang menilai.','Leave it to the house camera rules.')},
  lewat:{label:'aman',yakin:0.85,ringkas:lbl('Satu orang berjalan dari lorong ke ruang keluarga pada siang hari.','One person walks from the hallway into the family room in daylight.'),saran:''},
  api_dapur:{label:'api',yakin:0.88,ringkas:lbl('Api menyala di atas kompor dan asap mulai memenuhi dapur.','Flames on the stove and smoke starting to fill the kitchen.'),saran:lbl('Matikan gas bila aman, keluarkan penghuni, siapkan APAR.','Turn off the gas if safe, get the residents out, ready the extinguisher.')},
  jatuh_dapur:{label:'orang_jatuh',yakin:0.8,ringkas:lbl('Satu orang terjatuh di lantai dapur dan tidak bergerak.','One person has fallen on the kitchen floor and is not moving.'),saran:lbl('Pastikan kondisinya, panggil bantuan bila perlu.','Check on them and call for help if needed.')},
  maling:{label:'lainnya',yakin:0.8,ringkas:lbl('Satu orang keluar dari lorong dan berdiri di ruang keluarga pada malam hari. Tidak ada api, asap, atau genangan.','One person comes out of the hallway and stands in the family room at night. No fire, smoke or flooding.'),saran:lbl('Biarkan aturan kamera rumah yang menilai.','Leave it to the house camera rules.')},
  ular_halaman:{label:'hewan_liar',yakin:0.82,ringkas:lbl('Seekor ular besar masuk dari bawah pagar dan merayap di halaman depan.','A large snake comes in under the fence and crawls across the front yard.'),saran:lbl('Penghuni jangan mendekat; satpam cek dari jarak aman, hubungi damkar (113) bila perlu.','Residents keep away; the guard checks from a safe distance and calls the fire brigade (113) if needed.')},
  jatuh:{label:'orang_jatuh',yakin:0.78,ringkas:lbl('Satu orang terjatuh di pelataran titik kumpul dan terbaring tidak bergerak.','One person has fallen on the assembly-point square and is lying still.'),saran:lbl('Pastikan kondisinya, panggil bantuan bila perlu.','Check on them and call for help if needed.')},
  kebakaran:{label:'api',yakin:0.9,ringkas:lbl('Api dan asap hitam tebal keluar dari atap sebuah rumah di deretan perumahan.','Flames and thick black smoke rising from the roof of a house in a row of homes.'),saran:lbl('Pastikan penghuni keluar, siapkan panggilan damkar.','Get the residents out, prepare to call the fire brigade.')},
  banjir:{label:'banjir',yakin:0.82,ringkas:lbl('Jalan di area perumahan tergenang air setinggi trotoar pada siang hari.','A street in the housing area is flooded up to the kerb in daylight.'),saran:lbl('Pindahkan kendaraan dari jalan rendah.','Move vehicles off the low road.')},
  hewan_liar:{label:'hewan_liar',yakin:0.84,ringkas:lbl('Seekor ular besar menyeberang jalan dekat simpang boulevard.','A large snake crossing the road near the boulevard junction.'),saran:lbl('Jauhkan warga, jangan didekati; hubungi damkar (113).','Keep residents away, do not approach; call the fire brigade (113).')}
};
function cdRuang(id){return CDRUANG.find(function(r){return r.id===id;})||null;}
/* 'H:<rumah>:<ruang>' atau 'U:<i>'. 'H:A3' (tanpa ruang) = kamera halaman depan, supaya
   pemanggil lama (mode presentasi) tetap jalan. */
function cdCam(id){
  const p=String(id||'').split(':');
  if(p[0]==='H'){
    const h=H[p[1]],r=cdRuang(p[2]||'depan');if(!h||!r||!h.sens.cctv)return null;
    return {id:'H:'+h.id+':'+r.id,kind:'rumah',house:h.id,ruang:r.id,luar:!!r.luar,zone:r.luar?CDZONE:null,clips:r.clips,label:r.n+' '+hl(h)};
  }
  if(p[0]==='U'){const i=+p[1],c=CAMS[i];if(!c)return null;
    return {id:'U:'+i,kind:'umum',idx:i,x:c.x,y:c.y,zone:null,clips:CDUMUM_CLIPS,label:c.label};}
  return null;
}
function cdCams(){
  const a=[];
  HL.forEach(function(h){if(h.sens.cctv)CDRUANG.forEach(function(r){a.push(cdCam('H:'+h.id+':'+r.id));});});
  CAMS.forEach(function(c,i){a.push(cdCam('U:'+i));});
  return a;
}
function cdNearest(cam){
  if(cam.house)return H[cam.house];
  let b=null,bd=1e9;HL.forEach(function(h){const d=Math.hypot(h.cx-cam.x,h.cy-cam.y);if(d<bd){bd=d;b=h;}});return b;
}
/* Siapa boleh melihat VIDEO kamera ini (PRD §11). Deteksinya tetap jalan untuk semua peran. */
function cdVideoOk(cam){
  if(!cam)return false;
  if(cam.kind==='rumah')return S.role==='pemilik'&&S.ownerHouse===cam.house;
  return S.role!=='pemilik';
}

/* ---------- Aksi: memulai alur yang sudah ada ---------- */
function cdLog(msg){if(typeof CDET!=='undefined'){CDET.lastRule=msg;CDET.lastRuleT=performance.now();}}
function cdRun(){if(!S.running){S.running=true;mark('ctl');}}
/* a: {rule, skor, n, jenis, dur, astra}. cam: dari cdCams(). frame: data URL JPEG (boleh null). */
function cdAct(a,cam,frame){
  const lok=lbl('deteksi lokal','local detection');
  let inc=null;
  if(a.rule==='maling'){
    const h=H[cam.house];
    if(active().some(function(i){return i.type==='maling'&&i.house===h.id;}))return null;
    const dlm=cam.luar?lbl('di halaman','in the yard'):lbl('di dalam rumah','inside the house');
    inc=startMaling({house:h.id,frame:frame,cctvText:lbl('Kamera '+cam.label+': orang '+dlm+' saat rumah kosong (YOLO: orang, '+a.n+' dari 5 frame, '+lok+')','Camera '+cam.label+': person '+dlm+' while the house is empty (YOLO: person, '+a.n+' of 5 frames, '+lok+')')});
    cdLog(lbl('Maling dipicu di ','Burglary triggered at ')+hl(h));
  }else if(a.rule==='penghuni'){
    cdLog(lbl('Orang terlihat, tetapi rumah berpenghuni: tidak dipicu','Person seen, but the house is occupied: not triggered'));
    return null;
  }else if(a.rule==='palsu'){
    const h=H[cam.house];
    inc=startPalsu({variant:'kucing',house:h.id,frame:frame,cctvText:lbl('Kamera '+cam.label+': hanya hewan peliharaan ('+kelasLabel(a.jenis).toLowerCase()+'), tidak ada orang ('+lok+')','Camera '+cam.label+': pet only ('+kelasLabel(a.jenis).toLowerCase()+'), no person ('+lok+')')});
    cdLog(lbl('Alarm palsu hewan di ','Animal false alarm at ')+hl(h));
  }else if(a.rule==='hewan'){
    if(active().some(function(i){return i.type==='hewan'&&i.lokasi===cam.label;}))return null;
    /* YOLO hanya kenal 80 kelas COCO; monyet, ular, dan biawak tidak ada di
       daftar itu, jadi kelas yang ia pilih (mis. "bird") hanya yang paling mirip.
       Teksnya menyebut "hewan" dulu, kelas YOLO hanya sebagai keterangan. */
    const apa=a.astra?lbl('label Astra "hewan_liar"','Astra label "hewan_liar"'):lbl('hewan terdeteksi ('+lok+'); jenisnya dipastikan Astra','animal detected ('+lok+'); Astra confirms the species');
    const ch=cam.kind==='rumah'?H[cam.house]:null;
    inc=startHewan({lokasi:cam.label,frame:frame,titik:ch?{x:ch.cx,y:ch.cy}:{x:cam.x,y:cam.y},dekat:ch?ch.id:null,text:lbl('Hewan liar di '+cam.label+': '+apa,'Wild animal at '+cam.label+': '+apa)});
    cdLog(lbl('Satpam diberi tahu: hewan liar','Guard notified: wild animal'));
  }else if(a.rule==='medis'){
    const h=cdNearest(cam);
    const apa=a.astra?lbl('label Astra "orang_jatuh"','Astra label "orang_jatuh"'):lbl('pose berbaring dan diam '+Math.round(a.dur||0)+' dtk ('+lok+')','pose lying still for '+Math.round(a.dur||0)+' s ('+lok+')');
    inc=startMedis({house:h.id,src:cam.kind==='rumah'?'kamera':'kamera_umum',frame:frame,
      text:cam.label+': '+lbl('orang jatuh, ','person down, ')+apa});
    if(inc)cdLog(lbl('Darurat medis dipicu di ','Medical emergency triggered at ')+hl(h));
  }else if(a.rule==='kebakaran'){
    const h=cdNearest(cam);
    if(active().some(function(i){return i.type==='kebakaran'&&i.house===h.id;}))return null;
    inc=startKebakaran({house:h.id,frame:frame,cctvText:lbl(cam.label+': Astra membaca "'+labelAstra(a.label)+'", dekat '+hl(h),cam.label+': Astra reads "'+labelAstra(a.label)+'", near '+hl(h))});
    cdLog(lbl('Kebakaran dipicu di ','Fire triggered at ')+hl(h));
  }else if(a.rule==='banjir'){
    if(S.flood)return null;
    inc=startBanjir();
    if(inc)ev(inc,'deteksi','Astra',lbl(cam.label+': Astra membaca "Banjir"',cam.label+': Astra reads "Flood"'));
    cdLog(lbl('Skenario banjir dimulai','Flood scenario started'));
  }
  if(inc){cdRun();if(frame&&(a.rule==='hewan'||a.rule==='medis'))cdExplain(inc,cam,frame);}
  return inc;
}
/* Penjelasan Astra untuk aturan yang tidak lewat sinyal kamera rumah (hewan, medis). */
function cdExplain(inc,cam,frame){
  const scene=inc.type==='medis'?(CDREPLAY[CDET.clip]&&CDREPLAY[CDET.clip].label==='orang_jatuh'?CDET.clip:'jatuh'):'hewan_liar';
  if(typeof AI==='undefined'||AI.mode!=='live'){
    incAfter(inc,S.delay.ai,function(){const d=CDREPLAY[scene];ai(inc,'visi',lbl('Astra (putar ulang): ','Astra (replay): ')+fmtVis(d));});
    return;
  }
  aiCall('cctv_rumah',{lokasi:cam.label,jam:clock(),catatan:'frame panel Kamera, dipicu aturan deteksi lokal'},frame).then(function(r){
    if(inc.closed)return;
    if(r.ok)ai(inc,'visi','Astra ('+r.ms+' ms): '+fmtVis(r.data));
    else ai(inc,'visi',lbl('AI gagal ('+r.err+'), jadi dipakai hasil rekaman: ','AI failed ('+r.err+'), so the recorded result is used: ')+fmtVis(CDREPLAY[scene]));
  });
}

/* ---------- Panel Kamera (browser saja) ---------- */
const CDET={open:false,cam:'H:A3:depan',clip:'depan',worker:null,ready:false,loading:false,busy:false,backend:'',fps:0,err:'',
  hist:[],fall:null,cd:{},res:null,scanAt:0,scan:null,lastRule:'',lastRuleT:0,timer:null,tLast:0,clipErr:''};
const CDCFG={
  /* Salinan lokal dulu (public/vendor/ort/, ikut repo) supaya jalan tanpa internet
     dan tidak menunggu CDN di Wi-Fi lomba; CDN jsDelivr (versi sama) hanya cadangan. */
  ort:'vendor/ort/ort.min.js',wasm:'vendor/ort/',
  ortCdn:'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.min.js',
  wasmCdn:'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/',
  det:'models/yolo26n.onnx',pose:'models/yolo26n-pose.onnx',worker:'js/cctv_worker.js',
  W:640,H:360,TICK:200,SCAN:30,SCAN_FIRST:4
};
/* Diisi oleh blok browser di bawah; null di Node (uji) dan bila panel tidak ada. */
var camShow=null,camHide=null;
/* Warna khusus panel kamera (bukan warna status). */
const MAPC_CAM={gelap:'#15161A',zona:'rgba(255,255,255,.55)',teks:'#FFFFFF',tulang:'rgba(255,255,255,.85)'};
/* Pasangan titik tubuh COCO-17 untuk kerangka pose. */
const CD_TULANG=[[5,6],[5,7],[7,9],[6,8],[8,10],[5,11],[6,12],[11,12],[11,13],[13,15],[12,14],[14,16]];
/* Warna kotak: warna status yang sama dengan peta & UI (SC[]). */
function cdColor(d){
  if(d.c==='person')return SC[2].c;
  if(CCTVR.isPet(d))return SC[1].c;
  if(CCTVR.isWild(d))return SC[3].c;
  return SC[0].c;
}

if(typeof document!=='undefined'&&document.getElementById('app'))(function(){
  const $c=function(id){return document.getElementById(id);};
  /* ---- kerangka DOM (dibuat sekali; video tidak pernah diganti) ---- */
  const left=$c('left');
  const sec=document.createElement('details');sec.className='sec';sec.id='camSec';sec.open=true;
  sec.innerHTML='<summary><span>'+lbl('Deteksi CCTV','CCTV detection')+'</span> <span class="tag">YOLO + Astra</span></summary>'+
    '<div class="note" style="margin-bottom:8px">'+lbl('Klip video diputar berulang. Orang, hewan, dan orang jatuh dibaca di browser Anda; api, asap, dan banjir dinilai Astra.','Video clips play on a loop. People, animals and falls are read in your browser; fire, smoke and floods are judged by Astra.')+'</div>'+
    '<button class="btn full" data-act="camopen" id="camOpenBtn">'+ic('eye',14)+' <span>'+lbl('Buka panel Kamera','Open the camera panel')+'</span></button>';
  const firstSec=left&&left.querySelector('details.sec');
  if(left){if(firstSec&&firstSec.nextSibling)left.insertBefore(sec,firstSec.nextSibling);else left.appendChild(sec);}

  const win=document.createElement('div');win.id='camwin';win.className='ov';win.setAttribute('role','region');win.setAttribute('aria-label',lbl('Panel kamera','Camera panel'));
  const opt=function(v,t){return '<option value="'+v+'">'+esc(t)+'</option>';};
  win.innerHTML=
    '<div class="cw-h"><b>'+lbl('Kamera','Camera')+'</b><span class="cw-lok" id="cwLok">'+lbl('deteksi lokal','local detection')+'</span>'+
      '<button class="btn sm ico" data-act="camclose" aria-label="'+lbl('Tutup','Close')+'">'+ic('x',14)+'</button></div>'+
    '<div class="cw-sel"><label><span>'+lbl('Lokasi','Location')+'</span><select id="cwWhere"></select></label><label><span>'+lbl('Kamera','Camera')+'</span><select id="cwCam"></select></label>'+
      '<label><span>'+lbl('Kejadian','Event')+'</span><select id="cwClip"></select></label></div>'+
    '<label class="cw-kos" id="cwKosW"><input type="checkbox" id="cwKos"> <span>'+lbl('Simulasi: penghuni sedang pergi (rumah kosong)','Simulation: residents are away (house empty)')+'</span></label>'+
    '<div class="cw-v"><video id="cwVid" muted loop playsinline preload="auto"></video><canvas id="cwCv" width="640" height="360"></canvas>'+
      '<div class="cw-priv" id="cwPriv"></div><div class="cw-msg" id="cwMsg"></div></div>'+
    '<div class="cw-tag">'+lbl('Klip stok/rekaman tim · DATA FIKTIF','Stock/team clip · FICTIONAL DATA')+'</div>'+
    '<div class="cw-st" id="cwSt"></div><div class="cw-st" id="cwScan"></div><div class="cw-st" id="cwRule"></div>';
  $c('mapwrap').appendChild(win);

  const vid=$c('cwVid'),cv=$c('cwCv'),g=cv.getContext('2d');
  const grab=document.createElement('canvas');grab.width=CDCFG.W;grab.height=CDCFG.H;const gg=grab.getContext('2d');

  /* Tiga pilihan berurutan: lokasi (rumah / area umum) → kamera → kejadian. */
  function fillWhere(){
    const sel=$c('cwWhere'),c=cdCam(CDET.cam);
    if(!sel._isi){sel.innerHTML='<optgroup label="'+lbl('Rumah','Houses')+'">'+HL.filter(function(h){return h.sens.cctv;}).map(function(h){return opt('H:'+h.id,lbl('Rumah ','House ')+h.id);}).join('')+'</optgroup>'+
      '<optgroup label="'+lbl('Bersama','Shared')+'">'+opt('U',lbl('Area umum','Public areas'))+'</optgroup>';sel._isi=1;}
    sel.value=c&&c.kind==='rumah'?'H:'+c.house:'U';
  }
  function fillCams(){
    fillWhere();
    const c=cdCam(CDET.cam),sel=$c('cwCam');
    sel.innerHTML=c&&c.kind==='rumah'?CDRUANG.map(function(r){return opt('H:'+c.house+':'+r.id,r.n);}).join(''):CAMS.map(function(k,i){return opt('U:'+i,k.label);}).join('');
    sel.value=CDET.cam;fillClips();
  }
  function fillClips(){
    const c=cdCam(CDET.cam),sel=$c('cwClip');if(!c)return;
    sel.innerHTML=c.clips.map(function(id){const k=CDCLIPS.find(function(x){return x.id===id;});return opt(id,k?k.n:id);}).join('');
    if(c.clips.indexOf(CDET.clip)<0)CDET.clip=c.clips[0];
    sel.value=CDET.clip;
  }
  /* ganti kamera → klip kembali ke Normal milik kamera itu */
  function pilihKamera(id,clip){
    const c=cdCam(id);if(!c)return false;
    CDET.cam=c.id;resetDet();
    const k=clip&&c.clips.indexOf(clip)>=0?clip:c.clips[0];
    const ganti=k!==CDET.clip;CDET.clip=k;fillCams();
    if(ganti||!vid.getAttribute('src'))loadClip();
    return true;
  }
  function cam(){return cdCam(CDET.cam);}
  function resetDet(){CDET.lastRule='';CDET.hist=[];CDET.fall=null;CDET.res=null;CDET.scanAt=performance.now()/1000+CDCFG.SCAN_FIRST;CDET.scan=null;}

  /* ---- worker & model: dimuat sekali, saat panel pertama kali dibuka ---- */
  function loadModels(){
    if(CDET.worker||CDET.loading)return;
    if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined'||typeof createImageBitmap==='undefined'){
      CDET.err=lbl('Browser ini tidak mendukung deteksi lokal (butuh Web Worker + OffscreenCanvas). Tombol skenario tetap bisa dipakai.','This browser cannot run local detection (it needs Web Worker + OffscreenCanvas). The scenario buttons still work.');paint();return;}
    CDET.loading=true;paint();
    let w;
    try{w=new Worker(CDCFG.worker);}catch(e){CDET.loading=false;CDET.err=lbl('Worker deteksi gagal dibuat: ','The detection worker could not start: ')+(e.message||e);paint();return;}
    CDET.worker=w;
    w.onmessage=function(e){
      const m=e.data||{};
      if(m.type==='ready'){CDET.ready=true;CDET.loading=false;CDET.backend=m.backend;CDET.threads=m.threads||1;CDET.src=m.src;paint();}
      else if(m.type==='error'){CDET.loading=false;CDET.ready=false;CDET.busy=false;CDET.err=lbl('Model deteksi gagal dimuat (','The detection model failed to load (')+m.msg+lbl('). Klip tetap diputar, Astra dan tombol skenario tetap berfungsi.','). The clip still plays; Astra and the scenario buttons still work.');paint();}
      else if(m.type==='result')onResult(m);
    };
    w.onerror=function(e){CDET.loading=false;CDET.ready=false;CDET.busy=false;CDET.err=lbl('Worker deteksi berhenti: ','The detection worker stopped: ')+(e.message||'error');paint();};
    const abs=function(u){return new URL(u,location.href).href;};
    /* ?wasm=1 memaksa mode tanpa WebGPU dan ?threads=N membatasi thread, untuk
       mencoba di laptop presentasi seberapa lambat cadangannya. */
    const q=new URLSearchParams(location.search);
    w.postMessage({type:'init',ort:[abs(CDCFG.ort),CDCFG.ortCdn],wasm:[abs(CDCFG.wasm),CDCFG.wasmCdn],det:abs(CDCFG.det),pose:abs(CDCFG.pose),
      wasmOnly:q.get('wasm')==='1',threads:+q.get('threads')||0});
  }

  /* ---- klip ---- */
  function loadClip(){
    CDET.clipErr='';resetDet();
    vid.src='media/cctv/'+CDET.clip+'.mp4';
    const p=vid.play();if(p&&p.catch)p.catch(function(){});
    paint();
  }
  vid.addEventListener('error',function(){CDET.clipErr=lbl('Klip "'+CDET.clip+'.mp4" gagal dimuat dari media/cctv/. Tombol skenario di panel kiri tetap berfungsi.','The clip "'+CDET.clip+'.mp4" could not be loaded from media/cctv/. The scenario buttons on the left still work.');paint();});
  vid.addEventListener('playing',function(){CDET.clipErr='';paint();});

  /* ---- detak ±5 fps: kirim satu frame ke worker bila worker sedang menganggur ---- */
  function tick(){
    if(!CDET.open||document.hidden||vid.paused||vid.readyState<2)return;
    const now=performance.now()/1000;
    if(now>=CDET.scanAt){CDET.scanAt=now+CDCFG.SCAN;scan();}
    if(!CDET.ready||CDET.busy)return;
    CDET.busy=true;
    const last=CDET.hist[CDET.hist.length-1]||[];
    const pose=last.some(function(d){return d.c==='person';})||!!CDET.fall;
    createImageBitmap(vid,{resizeWidth:CDCFG.W,resizeHeight:CDCFG.H}).then(function(bmp){
      CDET.worker.postMessage({type:'frame',bmp:bmp,pose:pose,t0:performance.now()},[bmp]);
    }).catch(function(){CDET.busy=false;});
  }
  function onResult(m){
    CDET.busy=false;
    const now=performance.now();
    if(CDET.tLast){const f=1000/Math.max(1,now-CDET.tLast);CDET.fps=CDET.fps?CDET.fps*0.8+f*0.2:f;}
    CDET.tLast=now;CDET.ms=m.ms;
    CDET.res=m;CDET.hist.push(m.dets);if(CDET.hist.length>CCTVR.K.N)CDET.hist.shift();
    /* Untuk aturan jatuh, pose yang BERBARING didahulukan: benda tegak (tiang,
       batang pohon) kadang terbaca "orang" dengan skor lebih tinggi. */
    let p=CCTVR.pilihPose(m.poses);
    /* Model pose kadang melewatkan orang yang berbaring; pakai kotak "person"
       dari model objek (tanpa titik tubuh → dinilai dari bentuk kotak). */
    if(!p)m.dets.forEach(function(d){if(d.c==='person'&&(!p||d.s>p.s))p={s:d.s,x:d.x,y:d.y,w:d.w,h:d.h,kp:[]};});
    CDET.fall=CCTVR.fallStep(CDET.fall,p,now/1000);
    const c=cam();if(!c)return;
    const acts=CCTVR.decide({cam:c.id,kind:c.kind,kosong:c.house?!!H[c.house].kosong:false,hist:CDET.hist,zone:c.zone,fall:CDET.fall,t:now/1000,cd:CDET.cd});
    if(acts.length){const fr=snap();acts.forEach(function(a){cdAct(a,c,fr);});}
    draw();paint();
  }
  /* Frame JPEG 640×360 apa adanya (tanpa kotak) untuk Astra. */
  function snap(){try{gg.drawImage(vid,0,0,CDCFG.W,CDCFG.H);return grab.toDataURL('image/jpeg',0.72);}catch(e){return null;}}

  /* ---- pemindaian berkala Astra: 1 frame / 30 dtk / kamera aktif ---- */
  function scan(){
    const c=cam();if(!c)return;
    const clip=CDET.clip;
    const done=function(d,src){
      CDET.scan={label:d.label,yakin:d.yakin,ringkas:d.ringkas,src:src,t:performance.now()};paint();
      const r=CCTVR.scanAction(d.label);
      if(r&&CCTVR.coolOk(CDET.cd,c.id+':'+r,performance.now()/1000))cdAct({rule:r,label:d.label,yakin:d.yakin,astra:true},c,fr);
    };
    const fr=snap();if(!fr)return;
    if(typeof AI==='undefined'||AI.mode!=='live'){done(CDREPLAY[clip]||{label:'aman',ringkas:''},'replay');return;}
    CDET.scan={pending:true,t:performance.now()};paint();
    aiCall('cctv_scan',{kamera:c.label,jenis:c.kind==='rumah'?(c.luar?'kamera luar rumah (halaman depan)':'kamera dalam rumah ('+c.label+')'):'kamera area umum',jam:clock()},fr).then(function(r){
      if(clip!==CDET.clip)return;
      if(r.ok)done(r.data,'live');
      else{CDET.scan={err:r.err,t:performance.now()};paint();}
    });
  }

  /* ---- gambar kotak ---- */
  function draw(){
    const W=cv.width,Hh=cv.height;g.clearRect(0,0,W,Hh);
    const c=cam(),ok=cdVideoOk(c);
    /* Peran tanpa hak lihat: layar hitam polos. Tidak ada kotak, kerangka, atau
       zona, karena bentuk tubuh pun termasuk isi video. Deteksi tetap jalan. */
    if(!ok){g.fillStyle=MAPC_CAM.gelap;g.fillRect(0,0,W,Hh);return;}
    if(c&&c.zone){const z=c.zone;g.setLineDash([6,5]);g.strokeStyle=MAPC_CAM.zona;g.lineWidth=1.5;g.strokeRect(z.x0*W,z.y0*Hh,(z.x1-z.x0)*W,(z.y1-z.y0)*Hh);g.setLineDash([]);}
    const r=CDET.res;if(!r)return;
    g.font='600 13px '+getComputedStyle(document.body).fontFamily;g.textBaseline='top';
    /* Perabot (sofa, TV, kasur…) tidak digambar: hanya kelas yang dipakai aturan. */
    r.dets.forEach(function(d){
      if(!KELAS[d.c])return;
      const col=cdColor(d);g.strokeStyle=col;g.lineWidth=2.5;g.strokeRect(d.x*W,d.y*Hh,d.w*W,d.h*Hh);
      const t=kelasLabel(d.c),tw=g.measureText(t).width+8;
      g.fillStyle=col;g.fillRect(d.x*W,Math.max(0,d.y*Hh-18),tw,18);g.fillStyle=MAPC_CAM.teks;g.fillText(t,d.x*W+4,Math.max(0,d.y*Hh-18)+3);
    });
    (r.poses||[]).forEach(function(p){
      const lie=CCTVR.lying(p);g.strokeStyle=lie?SC[3].c:MAPC_CAM.tulang;g.lineWidth=2;
      CD_TULANG.forEach(function(b){const a=p.kp[b[0]],z=p.kp[b[1]];if(a[2]<0.4||z[2]<0.4)return;g.beginPath();g.moveTo(a[0]*W,a[1]*Hh);g.lineTo(z[0]*W,z[1]*Hh);g.stroke();});
      if(lie){const t=lbl('berbaring','lying')+(CDET.fall?' '+CDET.fall.dur.toFixed(1)+lbl(' dtk',' s'):'');g.fillStyle=SC[3].c;const tw=g.measureText(t).width+8;g.fillRect(p.x*W,(p.y+p.h)*Hh,tw,18);g.fillStyle=MAPC_CAM.teks;g.fillText(t,p.x*W+4,(p.y+p.h)*Hh+3);}
    });
  }

  /* ---- teks status ---- */
  function paint(){
    const c=cam();
    $c('cwKosW').style.display=c&&c.kind==='rumah'?'':'none';
    if(c&&c.house)$c('cwKos').checked=!!H[c.house].kosong;
    const ok=cdVideoOk(c);
    vid.style.opacity=ok?'1':'0';
    const priv=$c('cwPriv');
    if(ok)priv.style.display='none';
    else{priv.style.display='flex';
      /* Status "akses dibatasi" ala aplikasi enterprise: alasan, kebijakan, dan
         bahwa deteksi tetap jalan. Tombolnya hanya pintasan demo ke setRole()
         (sama dengan tombol peran di atas); hak lihat tetap dihitung cdVideoOk(). */
      const rumah=c&&c.kind==='rumah',siapa=ROLE[S.role].label+(S.role==='pemilik'?' '+S.ownerHouse:'');
      const pemilik=rumah?lbl('pemilik '+hl(H[c.house])+' (semua kamera rumah ini)','the owner of '+hl(H[c.house])+' (all cameras of this house)'):lbl('satpam dan pengurus','the guard and the committee');
      const h='<div class="lk-top"><span>'+esc(rumah?'CAM-'+c.house+'-'+c.ruang.toUpperCase():'CAM-U'+(c.idx+1))+'</span><span class="lk-tag">'+ic('lock',11)+' '+esc(lbl('DIBATASI','RESTRICTED'))+'</span></div>'+
        '<div class="lk-ic">'+ic('eyeoff',22)+'</div>'+
        '<b class="lk-t">'+esc(lbl('Video tidak tersedia untuk peran '+siapa,'Video is not available to the '+siapa+' role'))+'</b>'+
        '<p class="lk-d">'+esc(lbl('Kamera ini hanya dapat dilihat oleh '+pemilik+'. Deteksi tetap berjalan, dan Anda menerima alert dalam bentuk teks.','This camera can only be viewed by '+pemilik+'. Detection keeps running, and you receive alerts as text.'))+'</p>'+
        '<span class="lk-m">'+esc(rumah?lbl('AKSES DITOLAK · TERCATAT DI LOG AKSES','ACCESS DENIED · RECORDED IN ACCESS LOG'):lbl('AKSES DITOLAK · KEBIJAKAN PRIVASI','ACCESS DENIED · PRIVACY POLICY'))+'</span>'+
        (rumah&&c.house!=='A3'?'':'<a class="btn sm lk-b" data-act="keluar" data-ke="'+(rumah?'pemilik':'satpam')+'" href="/masuk?akun='+(rumah?'pemilik':'satpam')+'">'+esc(rumah?lbl('Masuk sebagai Pemilik A3','Sign in as Owner of A3'):lbl('Masuk sebagai Satpam','Sign in as Guard'))+'</a>');
      if(priv._h!==h){priv.innerHTML=h;priv._h=h;}
      /* Seperti tab Kamera di laci rumah: setiap percobaan yang ditolak dicatat sekali per kamera & peran. */
      const kunci=c.id+'|'+S.role+'|'+S.ownerHouse;
      if(rumah&&CDET.logged!==kunci&&CDET.open){CDET.logged=kunci;logAccess(c.house,'kamera','ditolak');}
    }
    const msg=$c('cwMsg');const err=CDET.clipErr||CDET.err;
    msg.style.display=err?'block':'none';msg.textContent=err;
    let st;
    if(CDET.ready){st=lbl('Deteksi lokal · ','Local detection · ')+CDET.backend+(CDET.threads>1?' ×'+CDET.threads:'')+' · '+(CDET.fps?CDET.fps.toFixed(1):'–')+' fps'+(CDET.ms?' · '+Math.round(CDET.ms)+' ms':'')+lbl(' · frame tidak keluar dari browser',' · frames stay in the browser');
      /* Perangkat tanpa WebGPU tetap jalan, hanya lebih lambat: beri tahu presenter. */
      if(CDET.backend!=='WebGPU'&&CDET.ms>600)st+=lbl(' · MODE LAMBAT: browser ini tanpa WebGPU, reaksi kamera bisa beberapa detik. Pakai Chrome/Edge terbaru.',' · SLOW MODE: no WebGPU in this browser, the camera may take a few seconds to react. Use a recent Chrome/Edge.');}
    else if(CDET.loading)st=lbl('Memuat model YOLO26 (sekali saja)…','Loading the YOLO26 models (once)…');
    else st=CDET.err?lbl('Deteksi lokal nonaktif','Local detection off'):'';
    $c('cwSt').textContent=st;
    const s=CDET.scan;let sc='';
    if(s&&s.pending)sc=lbl('Astra sedang membaca frame…','Astra is reading the frame…');
    else if(s&&s.err)sc=lbl('Astra gagal: ','Astra failed: ')+s.err;
    else if(s)sc='Astra'+(s.src==='replay'?lbl(' (putar ulang)',' (replay)'):'')+': '+labelAstra(s.label)+' · '+(s.ringkas||'');
    const left=Math.max(0,Math.round(CDET.scanAt-performance.now()/1000));
    $c('cwScan').textContent=(sc?sc+' · ':'')+lbl('pindai berikutnya ','next scan in ')+left+lbl(' dtk',' s');
    $c('cwRule').textContent=CDET.lastRule&&performance.now()-CDET.lastRuleT<20000?lbl('Aturan: ','Rule: ')+CDET.lastRule:'';
  }

  function open(on){
    /* Membuka panel TIDAK mengubah keadaan rumah: rumah dianggap berpenghuni,
       jadi orang di halaman hanya dicatat. Untuk memeragakan maling, operator
       mencentang "rumah kosong" sendiri (mode presentasi melakukannya juga). */
    CDET.open=on;win.classList.toggle('on',on);document.body.classList.toggle('cam-on',on);
    $c('camOpenBtn').querySelector('span').textContent=on?lbl('Tutup panel Kamera','Close the camera panel'):lbl('Buka panel Kamera','Open the camera panel');
    if(on){fillCams();loadModels();if(!vid.getAttribute('src'))loadClip();else{const p=vid.play();if(p&&p.catch)p.catch(function(){});}
      if(!CDET.timer)CDET.timer=setInterval(function(){tick();if(CDET.open)paint();},CDCFG.TICK);}
    else{vid.pause();clearInterval(CDET.timer);CDET.timer=null;}
    draw();paint();
  }

  /* Dipakai tombol panel DAN mode presentasi (10_present.js): satu jalur yang sama.
     camShow mengembalikan false bila deteksi lokal tidak mungkin jalan di browser ini,
     supaya pemanggil bisa memakai tombol skenario biasa. */
  camShow=function(camId,clipId){
    const c=cdCam(camId||CDET.cam);
    if(c){const k=clipId&&c.clips.indexOf(clipId)>=0?clipId:(c.id===CDET.cam?CDET.clip:c.clips[0]);
      if(c.id!==CDET.cam||k!==CDET.clip){CDET.cam=c.id;CDET.clip=k;resetDet();vid.removeAttribute('src');}}
    open(true);
    return !CDET.err&&typeof Worker!=='undefined';
  };
  camHide=function(){if(CDET.open)open(false);};
  document.addEventListener('click',function(e){
    const el=e.target.closest('[data-act]');if(!el)return;
    if(el.dataset.act==='camopen')open(!CDET.open);
    else if(el.dataset.act==='camclose')open(false);

  });
  document.addEventListener('change',function(e){
    const t=e.target;
    if(t.id==='cwWhere'){pilihKamera(t.value==='U'?'U:0':t.value+':depan');draw();paint();}
    else if(t.id==='cwCam'){pilihKamera(t.value);draw();paint();}
    else if(t.id==='cwClip'){CDET.clip=t.value;loadClip();}
    else if(t.id==='cwKos'){const c=cam();if(c&&c.house){H[c.house].kosong=t.checked;mark('houses');}}
  });
  /* Peran berganti → hak lihat video berganti. Reset simulasi → jeda aturan dihapus. */
  if(typeof RENDER!=='undefined'){RENDER.roles.push(function(){draw();paint();});}
  const _reset=resetSim;
  resetSim=function(){_reset();CDET.cd={};resetDet();paint();};
})();

