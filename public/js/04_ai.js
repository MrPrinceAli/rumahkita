/* ===================== LAPISAN AI (klien) =====================
   Mode:
   - 'replay' (default): hasil contoh yang sudah direkam. Tanpa API, tanpa biaya.
   - 'live'  : memanggil /api/ai (Vercel Function) → penyedia AI (Lucif / OpenAI-compatible)
               dengan model Astra 6.2. Kunci API hanya ada di server, tidak pernah di browser.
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
  orang:{label:'orang_tak_dikenal',yakin:0.86,ringkas:'Satu orang dewasa berpakaian gelap di halaman belakang, bergerak ke arah jendela. Bukan hewan. Tidak dikenali (sistem tidak memakai pengenalan wajah).',saran:'Satpam cek lapangan, jangan menghadapi sendirian.'},
  kucing:{label:'hewan',yakin:0.81,ringkas:'Objek kecil berkaki empat, kemungkinan kucing, bergerak dekat pagar. Tidak ada orang.',saran:'Tidak perlu tindakan.'},
  asap:{label:'asap',yakin:0.74,ringkas:'Asap abu-abu tebal keluar dari atap bagian belakang. Api terbuka tidak terlihat dari sudut kamera ini.',saran:'Pastikan penghuni keluar; hubungi damkar bila dikonfirmasi.'},
  jalan_kuning:{label:'genangan',patok:'kuning',yakin:0.78,ringkas:'Jalan tergenang merata, air mencapai batas KUNING pada patok.',saran:'Pindahkan kendaraan dari jalan rendah.'},
  jalan_merah:{label:'genangan',patok:'merah',yakin:0.80,ringkas:'Air mencapai batas MERAH pada patok dan mulai masuk halaman rumah sisi barat.',saran:'Siapkan evakuasi rumah sisi barat.'}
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
    if(AI.q.length>=AI_QMAX){const old=AI.q.shift();old.resolve({ok:false,err:'antrean penuh'});}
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
    body:JSON.stringify({task:j.task,ctx:j.ctx,image:j.image})})
   .then(function(r){return r.json().then(function(b){return {r:r,b:b};});})
   .then(function(x){
     const ms=Math.round(performance.now()-t0);
     if(x.r.ok&&x.b&&x.b.ok&&x.b.data){AI.stat.ok++;AI.stat.ms.push(ms);if(AI.stat.ms.length>30)AI.stat.ms.shift();j.resolve({ok:true,data:x.b.data,ms:ms});}
     else{AI.stat.fail++;AI.lastErr=(x.b&&x.b.error)||('HTTP '+x.r.status);j.resolve({ok:false,err:AI.lastErr});}
   })
   .catch(function(e){AI.stat.fail++;AI.lastErr=e.name==='AbortError'?'timeout':String(e.message||e);j.resolve({ok:false,err:AI.lastErr});})
   .finally(function(){clearTimeout(to);AI.busy=false;mark('aimode');aiPump();});
}

function fmtVis(d){return d.ringkas+(d.yakin!=null?' (yakin '+Number(d.yakin).toFixed(2)+')':'')+(d.saran?' Saran: '+d.saran:'');}

/* Kamera luar rumah (semua rumah). scene: 'orang' | 'kucing' | 'asap' */
function aiCam(inc,h,scene){
  const frame=CCTV.frame(scene,{house:h});
  inc.frame=frame;inc.frameHouse=h.id;mark('drawer','ai');
  const lab=hl(h);
  if(AI.mode!=='live'){
    incAfter(inc,S.delay.ai,function(){
      const d=REPLAY[scene];ai(inc,'visi','Astra (putar ulang): '+fmtVis(d));
      ev(inc,'konfirmasi','Astra','Kamera '+lab+': '+d.ringkas);
    });return;
  }
  ai(inc,'visi','Foto kamera '+lab+' dikirim ke Astra untuk dibaca (foto tidak dibagikan ke rumah lain)…');
  aiCall('cctv_rumah',{lokasi:'halaman/teras '+lab,jam:clock(),catatan:'kamera luar rumah'},frame).then(function(r){
    if(inc.closed)return;
    if(r.ok){ai(inc,'visi','Astra ('+r.ms+' ms): '+fmtVis(r.data));ev(inc,'konfirmasi','Astra','Kamera '+lab+': '+r.data.ringkas);}
    else{const d=REPLAY[scene];ai(inc,'visi','AI gagal ('+r.err+') → hasil rekaman: '+fmtVis(d));}
  });
}

/* CCTV jalan (area umum) + patok warna. Penentu utama tetap sensor air. */
function aiRoadCam(inc,patok,w){
  const frame=CCTV.frame('jalan',{w:w});
  S.roadFrame={img:frame,t:S.t,patok:patok};mark('bmkg','ai');
  const key='jalan_'+patok;
  if(AI.mode!=='live'){
    incAfter(inc,S.delay.ai,function(){const d=REPLAY[key];ai(inc,'visi','Astra · CCTV jalan (putar ulang): '+fmtVis(d));ev(inc,'konfirmasi','Astra','CCTV jalan: '+d.ringkas);});
    return;
  }
  aiCall('cctv_jalan',{lokasi:ROADCAM.label,jam:clock(),catatan:'baca warna patok yang tersentuh air: hijau/kuning/merah'},frame).then(function(r){
    if(inc.closed)return;
    if(r.ok){ai(inc,'visi','Astra · CCTV jalan ('+r.ms+' ms): '+fmtVis(r.data));ev(inc,'konfirmasi','Astra','CCTV jalan: '+r.data.ringkas);}
    else{ai(inc,'visi','AI gagal ('+r.err+') → hasil rekaman: '+fmtVis(REPLAY[key]));}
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
