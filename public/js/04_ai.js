/* ===================== LAPISAN AI (klien) =====================
   Mode:
   - 'replay' (default): hasil contoh yang sudah direkam. Tanpa API, tanpa biaya.
   - 'live'  : memanggil /api/ai (Vercel Function) → penyedia AI (Lucif / OpenAI-compatible)
               lewat lapisan AI Astra. Kunci API hanya ada di server, tidak pernah di browser.
   Aturan:
   - Skor & aksi tetap dari aturan (deterministik). Output AI = penjelasan untuk manusia.
   - Throttle: 1 panggilan sekaligus, jeda minimal MIN_GAP_S detik (≈ ≤10 RPM). Antrean maks 4.
   - Gagal / timeout → otomatis pakai hasil rekaman, diberi label.
   - Foto kamera rumah hanya ke AI & ke pemilik rumah itu. Yang keluar ke orang lain hanya teks alert.
   =============================================================== */
const MIN_GAP_S=6, AI_TIMEOUT_MS=20000, AI_QMAX=4;
const AI={mode:'replay',pass:'',busy:false,last:-1e9,q:[],avail:null,tg:false,
  stat:{calls:0,ok:0,fail:0,ms:[]},lastErr:''};
try{AI.pass=sessionStorage.getItem('rk_pass')||'';AI.mode=AI.pass?'live':'replay';}catch(e){}

const REPLAY={
  orang:{label:'orang_tak_dikenal',yakin:0.86,
    ringkas:lbl('Satu orang dewasa berpakaian gelap di halaman belakang, bergerak ke arah jendela. Bukan hewan, dan tidak dikenali karena sistem tidak memakai pengenalan wajah.','One adult in dark clothing in the back yard, moving towards a window. Not an animal, and not identified, because the system uses no face recognition.'),
    saran:lbl('Satpam cek lapangan, jangan menghadapi sendirian.','Guard should check on site, and not confront alone.')},
  kucing:{label:'hewan',yakin:0.81,
    ringkas:lbl('Objek kecil berkaki empat, kemungkinan kucing, bergerak dekat pagar. Tidak ada orang.','A small four-legged object, probably a cat, moving near the fence. No person present.'),
    saran:lbl('Tidak perlu tindakan.','No action needed.')},
  asap:{label:'asap',yakin:0.74,
    ringkas:lbl('Asap abu-abu tebal keluar dari atap bagian belakang. Api terbuka tidak terlihat dari sudut kamera ini.','Thick grey smoke from the rear roof. No open flame is visible from this camera angle.'),
    saran:lbl('Pastikan penghuni keluar, dan hubungi damkar kalau sudah dikonfirmasi.','Make sure the residents are out, and call the fire brigade once confirmed.')},
  jalan_kuning:{label:'genangan',patok:'kuning',yakin:0.78,
    ringkas:lbl('Jalan tergenang merata, dan air mencapai batas KUNING pada patok.','The street is evenly flooded, and the water has reached the YELLOW mark on the gauge.'),
    saran:lbl('Pindahkan kendaraan dari jalan rendah.','Move vehicles off the low section of the street.')},
  jalan_merah:{label:'genangan',patok:'merah',yakin:0.80,
    ringkas:lbl('Air mencapai batas MERAH pada patok dan mulai masuk halaman rumah sisi barat.','The water has reached the RED mark on the gauge and is entering the yards on the west side.'),
    saran:lbl('Siapkan evakuasi rumah sisi barat.','Prepare to evacuate the houses on the west side.')}
};

function aiSetPass(p){
  AI.pass=(p||'').trim();AI.mode=AI.pass?'live':'replay';
  try{AI.pass?sessionStorage.setItem('rk_pass',AI.pass):sessionStorage.removeItem('rk_pass');}catch(e){}
  mark('aimode');
}
function aiHealth(){
  return fetch('/api/health',{cache:'no-store'}).then(function(r){return r.ok?r.json():null;})
    .then(function(j){AI.avail=j;mark('aimode','bmkg');return j;})
    .catch(function(){AI.avail=null;mark('aimode','bmkg');return null;});
}
function aiCall(task,ctx,image){
  return new Promise(function(resolve){
    if(AI.q.length>=AI_QMAX){const old=AI.q.shift();old.resolve({ok:false,err:lbl('antrean penuh','queue full')});}
    AI.q.push({task:task,ctx:ctx,image:image||null,resolve:resolve});aiPump();
  });
}
function aiPump(){
  if(AI.busy||!AI.q.length)return;
  const wait=AI.last+MIN_GAP_S*1000-performance.now();
  if(wait>0){setTimeout(aiPump,wait+20);return;}
  const j=AI.q.shift();AI.busy=true;AI.last=performance.now();AI.stat.calls++;mark('aimode');
  const t0=performance.now();
  const ctl=new AbortController();const to=setTimeout(function(){ctl.abort();},AI_TIMEOUT_MS);
  fetch('/api/ai',{method:'POST',signal:ctl.signal,headers:{'content-type':'application/json','x-demo-pass':AI.pass},
    body:JSON.stringify({task:j.task,ctx:j.ctx,image:j.image,lang:LANG})})
   .then(function(r){return r.json().then(function(b){return {r:r,b:b};});})
   .then(function(x){
     const ms=Math.round(performance.now()-t0);
     if(x.r.ok&&x.b&&x.b.ok&&x.b.data){AI.stat.ok++;AI.stat.ms.push(ms);if(AI.stat.ms.length>30)AI.stat.ms.shift();j.resolve({ok:true,data:x.b.data,ms:ms});}
     else{AI.stat.fail++;AI.lastErr=(x.b&&x.b.error)||('HTTP '+x.r.status);j.resolve({ok:false,err:AI.lastErr});}
   })
   .catch(function(e){AI.stat.fail++;AI.lastErr=e.name==='AbortError'?lbl('waktu habis','timeout'):String(e.message||e);j.resolve({ok:false,err:AI.lastErr});})
   .finally(function(){clearTimeout(to);AI.busy=false;mark('aimode');aiPump();});
}

/* Angka keyakinan Astra tidak ditampilkan (hanya label & penjelasan). */
function fmtVis(d){return d.ringkas+(d.saran?lbl(' Saran: ',' Advice: ')+d.saran:'');}

/* Kamera luar rumah (semua rumah). scene: 'orang' | 'kucing' | 'asap' */
function aiCam(inc,h,scene){
  /* Foto asli dari panel Kamera (deteksi lokal) bila ada; kalau tidak, frame fiktif digambar. */
  const frame=inc.camFrame||CCTV.frame(scene,{house:h});
  inc.frame=frame;inc.frameHouse=h.id;mark('drawer','ai');
  const lab=hl(h);
  if(AI.mode!=='live'){
    incAfter(inc,S.delay.ai,function(){
      const d=REPLAY[scene];ai(inc,'visi',lbl('Astra (putar ulang): ','Astra (replay): ')+fmtVis(d));
      ev(inc,'konfirmasi','Astra',lbl('Kamera ','Camera ')+lab+': '+d.ringkas);
    });return;
  }
  ai(inc,'visi',lbl('Foto kamera '+lab+' dikirim ke Astra untuk dibaca. Fotonya tidak dibagikan ke rumah lain.','The camera photo from '+lab+' goes to Astra to be read. It is not shared with any other house.'));
  aiCall('cctv_rumah',{lokasi:'halaman/teras '+lab,jam:clock(),catatan:'kamera luar rumah'},frame).then(function(r){
    if(inc.closed)return;
    if(r.ok){ai(inc,'visi','Astra ('+r.ms+' ms): '+fmtVis(r.data));ev(inc,'konfirmasi','Astra',lbl('Kamera ','Camera ')+lab+': '+r.data.ringkas);}
    else{const d=REPLAY[scene];ai(inc,'visi',lbl('AI gagal ('+r.err+'), jadi dipakai hasil rekaman: ','AI failed ('+r.err+'), so the recorded result is used: ')+fmtVis(d));}
  });
}

/* CCTV jalan (area umum) + patok warna. Penentu utama tetap sensor air. */
function aiRoadCam(inc,patok,w){
  const frame=CCTV.frame('jalan',{w:w});
  S.roadFrame={img:frame,t:S.t,patok:patok};mark('bmkg','ai');
  const key='jalan_'+patok;
  if(AI.mode!=='live'){
    incAfter(inc,S.delay.ai,function(){const d=REPLAY[key];ai(inc,'visi',lbl('Astra · CCTV jalan (putar ulang): ','Astra · street camera (replay): ')+fmtVis(d));ev(inc,'konfirmasi','Astra',lbl('CCTV jalan: ','Street camera: ')+d.ringkas);});
    return;
  }
  aiCall('cctv_jalan',{lokasi:ROADCAM.label,jam:clock(),catatan:'baca warna patok yang tersentuh air: hijau/kuning/merah'},frame).then(function(r){
    if(inc.closed)return;
    if(r.ok){ai(inc,'visi',lbl('Astra · CCTV jalan (','Astra · street camera (')+r.ms+' ms): '+fmtVis(r.data));ev(inc,'konfirmasi','Astra',lbl('CCTV jalan: ','Street camera: ')+r.data.ringkas);}
    else{ai(inc,'visi',lbl('AI gagal ('+r.err+'), jadi dipakai hasil rekaman: ','AI failed ('+r.err+'), so the recorded result is used: ')+fmtVis(REPLAY[key]));}
  });
}

/* Ringkasan penutup (teks saja, tanpa nama orang). Hanya di mode live. */
function aiSummary(inc){
  if(AI.mode!=='live'||!S.net)return;
  const logs=S.logs.filter(function(l){return l.inc===inc.id;}).slice(0,14).reverse().map(function(l){return clock(l.t)+' '+l.who+': '+l.text;});
  aiCall('ringkasan',{jenis:TYPE[inc.type].nama,rumah:inc.house||'cluster',durasi:dur(S.t-inc.start),skor:inc.score,hasil:inc.result,log:logs},null).then(function(r){
    if(r.ok&&r.data&&r.data.ringkas){ai(inc,'ringkas','Astra: '+r.data.ringkas);}
  });
}

/* Notifikasi ke Telegram (opsional, hanya mode live + sakelar aktif). */
let _tgLast=0;
function liveNotify(who,text){
  if(AI.mode!=='live'||!AI.tg)return;
  const now=performance.now();if(now-_tgLast<3000)return;_tgLast=now;
  fetch('/api/notify',{method:'POST',headers:{'content-type':'application/json','x-demo-pass':AI.pass},body:JSON.stringify({text:'['+who+'] '+text})}).catch(function(){});
}
