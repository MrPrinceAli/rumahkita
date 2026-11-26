/* ===================== UI PANEL =====================
   Semua panel dirender ulang hanya saat "dirty" (lihat mark()).
   Event ditangani lewat delegasi di 09_main.js (data-act="...").
   ===================================================== */
const $=function(id){return document.getElementById(id);};
const UI={tab:'ai'};
const SCLAB={maling:['user','Maling'],kebakaran:['flame','Kebakaran'],banjir:['water','Banjir'],gempa:['vib','Gempa'],petir:['bolt','Cuaca ekstrem'],medis:['pulse','Darurat medis'],palsu:['shield','Alarm palsu']};
const LVCOL=function(l){return SC[l].c;};
/* Ganti isi hanya bila berubah (agar klik tidak hilang), lalu isi angka hitung mundur di tempat. */
function setHTML(el,html){if(el._h!==html){el.innerHTML=html;el._h=html;}updateLive(el);}
function updateLive(root){
  (root||document).querySelectorAll('[data-dl]').forEach(function(x){x.textContent=dur(Math.max(0,+x.dataset.dl-S.t));});
  (root||document).querySelectorAll('[data-st]').forEach(function(x){x.textContent=dur(S.t-(+x.dataset.st));});
}

function renderStatic(){
  $('clName').textContent=CL.nama;
  document.querySelectorAll('#scBtns .sc').forEach(function(b){const k=b.dataset.sc;b.innerHTML=ic(SCLAB[k][0])+SCLAB[k][1];b.dataset.act='sc';});
  $('btnSensor').innerHTML=ic('alert')+'Sensor mati';$('btnSensor').dataset.act='sensor';
  $('btnReset').innerHTML=ic('reset');$('btnReset').dataset.act='reset';
  $('btnPlay').dataset.act='play';
  $('btnMedOk').innerHTML=ic('check')+'Penghuni: "Saya baik-baik saja"';$('btnMedOk').dataset.act='medok';
  /* Label dibungkus <span> supaya bisa disembunyikan di layar sempit
     (ikonnya tetap, dan aria-label menjaga aksesibilitas). */
  [['vtop','top','Atas'],['viso','cube','Isometrik'],['vtour','orbit','Tur']].forEach(function(v){
    const b=$(v[0]);b.innerHTML=ic(v[1])+'<span>'+v[2]+'</span>';b.setAttribute('aria-label','Sudut pandang '+v[2]);b.title=v[2];
  });
  $('vrotl').innerHTML=ic('rotl');$('vrotr').innerHTML=ic('rotr');$('vzin').innerHTML=ic('plus');$('vzout').innerHTML=ic('minus');
  $('v3d').innerHTML=ic('view3d')+'<span>3D</span>';$('v3d').title='Peta 3D (bisa diputar 360°)';
  $('vwalk').innerHTML=ic('walk')+'<span>Keliling</span>';$('vwalk').title='Berjalan dari ketinggian mata (WASD / panah, seret untuk melihat sekeliling)';
  $('vhq').innerHTML=ic('eye')+'<span>Grafis</span>';
  const ts=$('tgtSel');ts.innerHTML='<option value="acak">Acak</option>'+HL.map(function(h){return '<option value="'+h.id+'">'+esc(hl(h))+'</option>';}).join('');ts.value=S.target;
  $('ownerSel').innerHTML=HL.map(function(h){return '<option value="'+h.id+'">Rumah '+h.id+'</option>';}).join('');$('ownerSel').value=S.ownerHouse;
  [['dAi','ai'],['dVerif','verif'],['dTempuh','tempuh'],['dLepas','lepas'],['dGempa','gempa']].forEach(function(p){$(p[0]).value=S.delay[p[1]];});
}
function renderKpis(){
  const act=visibleIncs().filter(function(i){return !i.closed;});
  const cnt=[0,0,0,0];HL.forEach(function(h){cnt[h.lvl]++;});
  $('kpis').innerHTML='<span class="kpi clk">'+ic('clock',14)+clock()+'</span>'+
    '<span class="kpi">'+ic('bell',14)+'Insiden aktif <b>'+act.length+'</b></span>'+
    SC.map(function(s,i){return '<span class="kpi" title="'+s.n+'"><i style="background:'+s.c+'"></i><b>'+cnt[i]+'</b></span>';}).join('')+
    '<span class="kpi ai" title="Mode lapisan AI'+(AI.avail&&AI.avail.model?' · model '+AI.avail.model:'')+'">'+ic('chip',14)+(AI.mode==='live'?'Astra <b style="color:var(--aman)">LANGSUNG</b>':'Astra <b style="color:var(--waspada)">PUTAR ULANG</b>')+'</span>';
}
function renderRoles(){
  document.querySelectorAll('#roles button').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.r===S.role));b.dataset.act='role';});
  $('ownerSel').style.display=S.role==='pemilik'?'':'none';
}
function renderControls(){
  $('btnPlay').innerHTML=ic(S.running?'pause':'play')+(S.running?'Jeda':'Lanjut');
  document.querySelectorAll('#spd button').forEach(function(b){b.setAttribute('aria-pressed',String(+b.dataset.s===S.speed));b.dataset.act='speed';});
  $('btnNet').innerHTML=ic('wifioff')+(S.net?'Putus internet':'Sambung lagi');$('btnNet').dataset.act='net';$('btnNet').setAttribute('aria-pressed',String(!S.net));
  $('btnMedOk').style.display=(S.med&&S.med.ask)?'':'none';
  $('vAi').textContent=S.delay.ai+' dtk';$('vVerif').textContent=S.delay.verif+' dtk';$('vTempuh').textContent=S.delay.tempuh+' dtk';$('vLepas').textContent=S.delay.lepas+' dtk';$('vGempa').textContent=S.delay.gempa+' titik';
}
function renderViews(){
  const t3=typeof V3!=='undefined';
  document.querySelectorAll('#views button[data-v]').forEach(function(b){
    b.dataset.act='view';
    if(['top','iso','tour'].indexOf(b.dataset.v)>=0)b.setAttribute('aria-pressed',String(!(t3&&V3.on)&&CAM.view===b.dataset.v));
  });
  if(!t3)return;
  const b3=$('v3d'),bw=$('vwalk');
  b3.setAttribute('aria-pressed',String(V3.on));
  b3.disabled=!V3.ready;
  b3.title=V3.ready?'Peta 3D (bisa diputar 360°)':(V3.failed?'Peta 3D tidak tersedia: pustaka 3D gagal dimuat. Demo tetap jalan di peta isometrik.':'Menyiapkan peta 3D…');
  bw.style.display=V3.on?'':'none';
  bw.setAttribute('aria-pressed',String(V3.mode==='walk'));
  const bq=$('vhq');
  bq.style.display=V3.on?'':'none';
  bq.setAttribute('aria-pressed',String(V3.hq));
  bq.title=V3.hq?'Grafis tinggi (bayangan halus + efek). Klik untuk mode ringan bila fps turun.'
                :'Grafis ringan. Klik untuk menyalakan bayangan halus + efek.';
  /* fps ditampilkan saat 3D aktif supaya presenter tahu kalau laptopnya berat */
  const f=$('fps3d');
  if(f){f.style.display=V3.on?'':'none';f.textContent=V3.fps.v+' fps';
    f.className='fps'+(V3.fps.v<30?' low':'');}
}

function renderGate(){
  const g=S.gate,col=g==='terkunci'?'var(--darurat)':(g==='ditahan'?'var(--waspada)':'var(--aman)');
  const canAct=S.role!=='pemilik';
  setHTML($('gatebox'),'<div class="row sp"><span class="note">'+ic('gate',14)+' Gerbang cluster</span><span class="note mono" data-st="'+S.gateSince+'"></span></div>'+
    '<div class="gs" style="color:'+col+'">'+g.toUpperCase()+'</div><div class="note">'+esc(S.gateWhy||'Normal')+'</div>'+
    (canAct&&g!=='terbuka'?'<div class="row" style="margin-top:6px"><button class="btn sm ok" data-act="gateopen">Buka manual</button></div>':'')+
    (canAct&&S.gateManual?'<div class="row" style="margin-top:6px"><button class="btn sm" data-act="gaterelock">Kunci ulang</button></div>':''));
}
function renderFlood(){
  const f=S.flood,el=$('floodmeter');
  if(!f){el.style.display='none';return;}
  el.style.display='block';
  const pc=f.patok||'hijau',pcol=pc==='merah'?'var(--darurat)':(pc==='kuning'?'var(--waspada)':'var(--aman)');
  el.innerHTML='<div class="row sp"><span class="note">'+ic('water',14)+' Potensi banjir</span><b style="color:'+(f.cat==='TINGGI'?'var(--darurat)':f.cat==='SEDANG'?'var(--waspada)':'var(--aman)')+'">'+f.cat+'</b></div>'+
    '<div class="bar"><i style="width:'+Math.round(f.score*100)+'%"></i></div>'+
    '<div class="note">Skor '+f.score.toFixed(2)+' · muka air saluran '+f.w.toFixed(2)+' m</div>'+
    '<div class="note">Patok CCTV jalan: <b style="color:'+pcol+'">'+pc.toUpperCase()+'</b> · hujan '+bmkgTag('cuaca')+'</div>';
}
function topInc(){let b=null;visibleIncs().forEach(function(i){if(!i.closed&&(!b||i.lvl>b.lvl))b=i;});return b;}
function renderBand(){
  const i=topInc(),el=$('band');
  if(!i||i.lvl===0){el.style.display='none';return;}
  el.style.display='block';el.style.borderColor=LVCOL(i.lvl);el.style.color=LVCOL(i.lvl);
  el.innerHTML=ic(TYPE[i.type].ikon,14)+' '+SC[i.lvl].n+' · '+esc(TYPE[i.type].nama)+(i.house?' · '+esc(hl(H[i.house])):' · seluruh cluster');
  const nb=$('netband');nb.style.display=S.net?'none':'block';nb.innerHTML=ic('wifioff',14)+' Internet putus: mode lokal. Alarm & aturan tetap jalan, AI & notifikasi HP mengantre';
}
function renderToast(){const el=$('toast');if(S.toast&&performance.now()<S.toast.real){el.style.display='block';el.textContent=S.toast.msg;}else el.style.display='none';}

/* ---------- daftar insiden + verifikasi ---------- */
function renderAlerts(){
  const list=visibleIncs();const act=list.filter(function(i){return !i.closed;}),done=list.filter(function(i){return i.closed;}).slice(0,4);
  let h='<div class="panelh"><span>Insiden ('+act.length+' aktif)</span><span class="note">Peran: '+ROLE[S.role].label+(S.role==='pemilik'?' '+S.ownerHouse:'')+'</span></div>';
  if(!list.length)h+='<div class="empty">Belum ada kejadian. Pilih skenario di panel kiri untuk memulai.</div>';
  act.concat(done).forEach(function(i){
    const T=TYPE[i.type],sel=S.sel===i.id;
    h+='<div class="inc'+(sel?' sel':'')+'" style="border-left-color:'+(i.closed?'var(--line2)':LVCOL(i.lvl))+'" data-act="selinc" data-id="'+i.id+'">'+
      '<div class="hd">'+ic(T.ikon,15)+'<span>'+esc(T.nama)+'</span><span class="chip" style="margin-left:auto;color:'+(i.closed?'var(--mute)':LVCOL(i.lvl))+'">'+(i.closed?'SELESAI':SC[i.lvl].n)+'</span></div>'+
      '<div class="sub mono">'+i.id+' · '+(i.house?esc(hl(H[i.house])):'Seluruh cluster')+' · '+(i.closed?dur(i.end-i.start):'<span data-st="'+i.start+'"></span>')+'</div>';
    if(!i.closed){
      h+='<div class="note">'+esc(STATE_LAB[i.state]||i.state)+'</div>';
      if(i.score)h+='<div class="bar"><i style="width:'+Math.round(i.score*100)+'%"></i></div>';
      if(i.verify&&!i.verify.done){
        h+='<div class="vb"><div class="q">Menunggu <b>'+ROLE[i.verify.role].label+'</b> · sisa <span class="cd" data-dl="'+i.verify.deadline+'"></span></div>';
        if(canVerify(i,S.role)&&T.opts){h+='<div class="acts">'+T.opts.map(function(o){return '<button class="btn sm '+o[2]+'" data-act="verify" data-id="'+i.id+'" data-o="'+o[0]+'">'+esc(o[1])+'</button>';}).join('')+'</div>';}
        else h+='<div class="lock">'+ic('lock',12)+' Keputusan ada di '+ROLE[i.verify.role].label+'. Ganti peran di kanan atas untuk mencoba.</div>';
        h+='</div>';
      }
      if(i.type==='medis'&&S.med&&S.med.ask)h+='<div class="vb"><div class="q">Rumah bertanya ke penghuni: sisa <span class="cd" data-dl="'+S.med.deadline+'"></span></div></div>';
    }else h+='<div class="note">'+esc(RES[i.result]||i.result)+'</div>';
    h+='</div>';
  });
  setHTML($('alerts'),h);
}

/* ---------- tab kanan ---------- */
function selInc(){return S.sel?byId(S.sel):null;}
function renderTabs(){document.querySelectorAll('#tabs button').forEach(function(b){b.setAttribute('aria-selected',String(b.dataset.t===UI.tab));b.dataset.act='tab';});}
function renderTab(){
  renderTabs();const el=$('tabbody'),i=selInc();
  if(document.activeElement&&document.activeElement.dataset&&document.activeElement.dataset.act==='thr')return;
  setHTML(el,UI.tab==='ai'?tabAI(i):UI.tab==='hp'?tabHP():UI.tab==='sop'?tabSOP(i):UI.tab==='metrik'?tabMetrik():tabLog());
}
const KLAB={sinyal:'Sinyal',korelasi:'Korelasi',skor:'Skor',dasar:'Aturan',tidak:'Batasan',saran:'Saran',konteks:'Konteks',ringkas:'Ringkasan',visi:'Astra'};
function tabAI(i){
  if(!i)return '<div class="empty">Pilih insiden untuk melihat alasan AI dan aturan yang dipakai.</div>';
  if(S.role==='pemilik'&&visibleIncs().indexOf(i)<0)return '<div class="empty">Insiden ini bukan untuk rumah Anda.</div>';
  let h='';
  if(i.frame){
    const own=S.role==='pemilik'&&S.ownerHouse===i.frameHouse;
    h+=own?'<div class="box"><h5>'+ic('camera',13)+' Foto kamera rumah Anda (hanya Anda yang melihat)</h5><img class="shot" alt="Foto kamera simulasi" src="'+i.frame+'"></div>'
          :'<div class="box"><h5>'+ic('eyeoff',13)+' Privasi</h5><div class="note">Foto kamera hanya dibaca Astra dan hanya bisa dilihat pemilik '+esc(i.frameHouse)+'. Anda menerima teks penjelasannya saja.</div></div>';
  }
  if(i.type==='banjir'&&S.roadFrame&&S.role!=='pemilik')h+='<div class="box"><h5>'+ic('camera',13)+' CCTV jalan (area umum) · patok '+S.roadFrame.patok.toUpperCase()+'</h5><img class="shot" alt="CCTV jalan simulasi" src="'+S.roadFrame.img+'"></div>';
  h+=i.ai.map(function(a){return '<div class="ai-l"><span class="ai-k k-'+a.kind+'">'+(KLAB[a.kind]||a.kind)+'</span><span>'+esc(a.text)+(a.rule?' <span class="tag">mode lokal</span>':'')+'</span></div>';}).join('');
  return h;
}
function phoneVisible(p){
  if(S.role!=='pemilik')return true;
  const own=S.ownerHouse;
  return (p.houses&&p.houses.indexOf(own)>=0)||/seluruh warga/.test(p.who);
}
function tabHP(){
  const own=S.ownerHouse,list=S.phone.filter(phoneVisible).slice(0,40);
  let h='<div class="phone"><div class="ph-h"><span>'+(S.role==='pemilik'?'HP pemilik '+own:'Semua notifikasi terkirim (tampilan petugas)')+'</span><span class="mono">HP</span></div>';
  if(!list.length)h+='<div class="note" style="padding:8px">Belum ada notifikasi.</div>';
  list.forEach(function(p){
    h+='<div class="ntf'+(p.sent?'':' pending')+'"><small>'+esc(clock(p.t))+' · ke '+esc(p.who)+(p.sent?'':' · TERTUNDA')+'</small>'+esc(p.text);
    if(S.role==='pemilik'&&p.houses&&p.houses.indexOf(own)>=0){
      if(p.act==='kunci'&&S.lockSug[own]&&H[own].door!=='terkunci')h+='<div style="margin-top:6px"><button class="btn sm warn" data-act="door" data-id="'+own+'">'+ic('lock',13)+' Kunci pintu saya</button></div>';
      if(p.act==='baik'&&S.med&&S.med.ask&&S.med.house===own)h+='<div style="margin-top:6px"><button class="btn sm ok" data-act="medok">Saya baik-baik saja</button></div>';
    }
    h+='</div>';
  });
  h+='</div>';
  if(S.role==='pemilik'&&H[own].sens.kunci)h+='<div class="box" style="margin-top:10px"><h5>'+ic('lock',13)+' Pintu rumah '+own+'</h5><div class="row sp"><span>'+esc(H[own].door)+'</span><button class="btn sm" data-act="door" data-id="'+own+'">'+(H[own].door==='terkunci'?'Buka kunci':'Kunci')+'</button></div><div class="note" style="margin-top:4px">Sistem tidak pernah mengunci rumah otomatis. Saat kebakaran, kunci dibuka otomatis.</div></div>';
  h+='<div class="note" style="margin-top:8px">'+(AI.mode==='live'&&AI.tg?'Notifikasi juga dikirim ke grup Telegram demo.':'Telegram demo nonaktif (aktifkan di panel AI, mode langsung).')+'</div>';
  return h;
}
const RULES=[
 ['Maling','Gerbang ditahan, lepas otomatis','Kunci pintu: hanya disarankan ke HP pemilik','Satpam → pengurus → pemilik'],
 ['Kebakaran','Pintu rumah itu & gerbang DIBUKA otomatis (asap + panas)','Pintu tidak dibuka lebar; buka manual tetap bisa','Satpam memanggil damkar'],
 ['Banjir','Gerbang dibuka saat siaga','Hujan BMKG + sensor air + CCTV jalan (patok)','Pengurus memutuskan evakuasi'],
 ['Gempa','Gerbang dibuka; kunci otomatis diblokir','Info gempa BMKG + sensor getar (respons, bukan prediksi)','Satpam cek rumah yang diam'],
 ['Cuaca ekstrem','Tidak berubah','Peringatan dini cuaca BMKG → siaga dini','—'],
 ['Darurat medis','Pintu dibuka setelah satpam tiba','Tanya penghuni 30 dtk dulu; tanpa nama penyakit','Satpam, panggil ambulans bila perlu'],
 ['Peringatan dini gempa','—','Menunggu layanan resmi BMKG (roadmap)','—']
];
function tabSOP(i){
  let h='<div class="box"><h5>'+ic('shield',13)+' Aturan per kejadian</h5><table class="rules"><tr><th>Kejadian</th><th>Gerbang/kunci</th><th>Catatan</th><th>Manusia</th></tr>'+
    RULES.map(function(r){return '<tr><td><b>'+r[0]+'</b></td><td>'+r[1]+'</td><td>'+r[2]+'</td><td>'+r[3]+'</td></tr>';}).join('')+'</table>'+
    '<div class="note" style="margin-top:6px">Prinsip: keselamatan jiwa (buka) &gt; keamanan properti (tahan). AI hanya menyarankan; tindakan berisiko diputuskan manusia.</div></div>';
  const ed=S.role==='pengurus';
  h+='<div class="box"><h5>Ambang skor maling (asumsi)</h5><div class="row sp"><span>Waspada (Siaga 1)</span>'+(ed?'<input type="number" step="0.05" min="0.1" max="0.9" value="'+S.sop[1].ambang+'" data-act="thr" data-l="1">':'<b class="mono">'+S.sop[1].ambang.toFixed(2)+'</b>')+'</div>'+
    '<div class="row sp" style="margin-top:4px"><span>Siaga 2</span>'+(ed?'<input type="number" step="0.05" min="0.2" max="0.95" value="'+S.sop[2].ambang+'" data-act="thr" data-l="2">':'<b class="mono">'+S.sop[2].ambang.toFixed(2)+'</b>')+'</div>'+
    '<div class="note" style="margin-top:4px">'+(ed?'Pengurus dapat mengubah ambang.':'Hanya pengurus yang dapat mengubah.')+' Siaga 3 selalu butuh konfirmasi manusia.</div></div>';
  if(i&&!i.closed&&i.chk.length){
    h+='<div class="box"><h5>Daftar tindakan · '+i.id+'</h5>'+i.chk.map(function(c,k){return '<label class="chk"><input type="checkbox" '+(c.done?'checked':'')+(S.role==='pemilik'?' disabled':'')+' data-act="chk" data-id="'+i.id+'" data-k="'+k+'"><span>'+esc(c.t)+'</span></label>';}).join('')+
      (S.role!=='pemilik'?'<button class="btn sm" style="margin-top:6px" data-act="closeinc" data-id="'+i.id+'">'+ic('check',13)+esc(TYPE[i.type].close)+'</button>':'')+'</div>';
  }
  return h;
}
function median(a){if(!a.length)return null;const b=a.slice().sort(function(x,y){return x-y;});return b[b.length>>1];}
function tabMetrik(){
  const m=S.metrics,fa=median(m.fa),ms=median(AI.stat.ms);
  const st=function(v,l){return '<div class="stat"><b>'+v+'</b><span>'+l+'</span></div>';};
  return '<div class="stats">'+st(m.total,'Total insiden')+st(m.ditahan,'Ditahan otomatis (tak ganggu manusia)')+st(m.palsu,'Dinyatakan alarm palsu')+st(m.butuh,'Butuh keputusan manusia')+
    st(m.eskalasi,'Eskalasi karena tak ada respons')+st(fa==null?'—':dur(fa),'Median waktu ke aksi pertama')+st(m.tertunda,'Notifikasi tertunda (internet)')+st(m.miss,'Tak terdeteksi (titik buta)')+'</div>'+
    '<div class="box" style="margin-top:10px"><h5>'+ic('chip',13)+' Pemakaian AI</h5><div class="note">Mode: <b>'+(AI.mode==='live'?'langsung':'putar ulang')+'</b> · panggilan '+AI.stat.calls+' · berhasil '+AI.stat.ok+' · gagal '+AI.stat.fail+(ms!=null?' · median '+ms+' ms':'')+(AI.lastErr?'<br>Galat terakhir: '+esc(AI.lastErr):'')+'</div></div>'+
    '<div class="note" style="margin-top:8px"><span class="tag asumsi">asumsi</span> Angka di atas hasil simulasi, bukan data lapangan.</div>';
}
function tabLog(){
  if(S.role==='satpam')return '<div class="empty">Log akses hanya untuk pengurus dan pemilik (rumahnya sendiri).</div>';
  const rows=S.access.filter(function(a){return S.role==='pengurus'||a.house===S.ownerHouse;}).slice(0,60);
  if(!rows.length)return '<div class="empty">Belum ada akses data rumah tercatat.</div>';
  return '<div class="note" style="margin-bottom:6px">Setiap pembukaan data rumah tercatat: siapa, kapan, bagian apa.</div>'+rows.map(function(a){return '<div class="lg"><span class="tm">'+a.c+'</span><span class="ph '+(a.res==='ditolak'?'tindak':'konfirmasi')+'">'+a.res+'</span><span class="tx">'+esc(a.who)+' membuka '+esc(a.house)+' · '+esc(a.tab)+'</span></div>';}).join('');
}

/* ---------- linimasa + langkah ---------- */
function renderLogs(){
  const f=S.logFilter;let L=S.logs;
  if(S.role==='pemilik'){const ids=visibleIncs().map(function(i){return i.id;});L=L.filter(function(l){return !l.inc||ids.indexOf(l.inc)>=0;});}
  if(f==='terpilih'&&S.sel)L=L.filter(function(l){return l.inc===S.sel;});
  document.querySelectorAll('#logf button').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.f===f));b.dataset.act='logf';});
  $('logs').innerHTML=L.slice(0,120).map(function(l){return '<div class="lg"><span class="tm">'+clock(l.t)+'</span><span class="ph '+l.phase+'">'+l.phase+'</span><span class="tx">'+esc(l.text)+' <em>· '+esc(l.who)+(l.inc?' · '+l.inc:'')+'</em></span></div>';}).join('')||'<div class="note">Linimasa kosong.</div>';
}
const STEPS=[['deteksi','Deteksi'],['konfirmasi','Skor & korelasi'],['aksi','Aksi otomatis'],['verifikasi','Verifikasi manusia'],['tindak','Tindakan lapangan'],['selesai','Selesai']];
function renderStepper(){
  const i=selInc();
  let h='<h4>'+ic('list',13)+' Alur '+(i?i.id:'')+'</h4>';
  if(!i){$('stepper').innerHTML=h+'<div class="note">Pilih insiden.</div>';return;}
  let nowSet=false;
  STEPS.forEach(function(s){const t=i.t[s[0]],done=t!=null;let cls=done?'done':'';if(!done&&!nowSet&&!i.closed){cls='now';nowSet=true;}
    h+='<div class="stp '+cls+'"><span class="dot">'+(done?ic('check',11):'')+'</span><div>'+s[1]+(done?'<small>+'+dur(t-i.start)+'</small>':'')+'</div></div>';});
  $('stepper').innerHTML=h;
}

/* ---------- BMKG & AI ---------- */
function renderBMKG(){
  const live=BMKG.mode==='live',cl=BMKG.isLive('cuaca'),ql=BMKG.isLive('gempa');
  const can=!!(AI.avail&&AI.avail.functions);
  const q=BMKG.quake(),cw=BMKG.cuaca();
  let h='<div class="seg" style="margin-bottom:8px;width:100%"><button style="flex:1" data-act="bmkgmode" data-m="replay" aria-pressed="'+(!live)+'">Putar ulang</button><button style="flex:1" data-act="bmkgmode" data-m="live" aria-pressed="'+live+'"'+(can?'':' disabled title="Butuh server (Vercel)"')+'>Langsung</button></div>';
  h+='<div class="bm"><h6><span>'+ic('rain',12)+' Prakiraan 3 jam</span><span class="src '+(cl?'live':'rep')+'">'+(cl?'Sumber: BMKG':'DATA FIKTIF')+'</span></h6>'+
     cw.map(function(c){return '<div class="cw"><b>'+esc(c.jam)+'</b><span>'+esc(c.desc)+(c.t!=null?' · '+c.t+'°C':'')+'</span><span class="hjn '+c.hujan+'">'+c.hujan+'</span></div>';}).join('')+
     '<div class="note" style="margin-top:4px">'+esc(BMKG.peringatan())+'</div></div>';
  h+='<div class="bm"><h6><span>'+ic('vib',12)+' Gempa terkini</span><span class="src '+(ql?'live':'rep')+'">'+(ql?'Sumber: BMKG':'DATA FIKTIF')+'</span></h6>'+
     '<div><b>M'+esc(q.mag)+'</b> · '+esc(q.wilayah)+'</div><div class="note">Kedalaman '+esc(q.dalam)+' · '+esc(q.waktu)+(q.dirasakan?' · dirasakan '+esc(q.dirasakan):'')+'</div></div>';
  h+='<div class="bm eew"><h6><span>'+ic('alert',12)+' Peringatan dini gempa</span><span class="src sim">SIMULASI</span></h6><div class="note">Menunggu layanan resmi BMKG. InaEEWS belum tersedia untuk publik, jadi belum ada API yang bisa dihubungkan (roadmap).</div></div>';
  if(BMKG.err)h+='<div class="note">'+esc(BMKG.err)+'</div>';
  if(!can)h+='<div class="note">Mode langsung aktif setelah situs di-deploy ke Vercel (butuh /api/bmkg).</div>';
  setHTML($('bmkgBox'),h);
}
function renderAI(){
  if(document.activeElement&&document.activeElement.id==='aiPass')return;
  const av=AI.avail,cfg=av&&av.ai;
  let h='<div class="note" style="margin-bottom:6px">Mode <b>'+(AI.mode==='live'?'LANGSUNG':'PUTAR ULANG')+'</b>. '+(AI.mode==='live'?'Foto & ringkasan dikirim ke Astra lewat server.':'Memakai hasil Astra yang direkam. Aman untuk link publik.')+'</div>';
  if(!av)h+='<div class="note" style="margin-bottom:6px">Server tidak terdeteksi (buka lewat situs Vercel atau <span class="mono">npm run dev</span>).</div>';
  else if(!cfg)h+='<div class="note" style="margin-bottom:6px">Server aktif, tetapi AI_API_KEY belum diatur.</div>';
  if(av&&av.model)h+='<div class="note" style="margin-bottom:6px">Model di server: <b class="mono">'+esc(av.model)+'</b> (lewat Lucif, format OpenAI-compatible). Astra = nama lapisan AI RumahKita, bukan nama model.</div>';
  h+='<input type="password" id="aiPass" placeholder="Kode presenter" value="'+esc(AI.pass)+'" autocomplete="off">'+
     '<div class="row" style="margin-top:6px"><button class="btn sm on" data-act="aipass">'+(AI.pass?'Perbarui':'Aktifkan langsung')+'</button>'+(AI.pass?'<button class="btn sm" data-act="aioff">Kembali ke putar ulang</button>':'')+'</div>'+
     '<label class="sw"><span>Kirim notifikasi ke Telegram demo</span><input type="checkbox" data-act="tg" '+(AI.tg?'checked':'')+(av&&av.telegram?'':' disabled')+'></label>'+
     '<div class="note">Panggilan '+AI.stat.calls+' · antrean '+AI.q.length+(AI.busy?' · memproses…':'')+' · batas ±10/menit</div>';
  setHTML($('aiBox'),h);
}

/* ---------- laci rumah ---------- */
function openDrawer(id){S.drawer={open:true,id:id,tab:'ringkas'};const h=H[id],p=perm(h);logAccess(id,'ringkas',p.denied?'ditolak':(p.full?'penuh':'terbatas'));mark('drawer','houses');}
function renderDrawer(){
  const d=$('drawer');
  if(!S.drawer.open){d.classList.remove('open');d.setAttribute('aria-hidden','true');return;}
  const h=H[S.drawer.id],p=perm(h),T=S.drawer.tab;
  d.classList.add('open');d.setAttribute('aria-hidden','false');
  const tabs=[['ringkas','Ringkas'],['penghuni','Penghuni'],['sensor','Sensor'],['kamera','Kamera']];
  let b='';
  if(p.denied&&T!=='ringkas')b='<div class="box redb"><h5>'+ic('lock',13)+' Akses ditolak</h5><div class="note">Pemilik hanya boleh melihat data rumahnya sendiri. Rumah lain: status saja.</div></div>';
  else if(T==='ringkas'){
    b='<dl class="kv"><dt>Status</dt><dd style="color:'+SC[h.lvl].c+'">'+SC[h.lvl].n+(h.note?' · '+esc(h.note):'')+'</dd>'+
      '<dt>Perlindungan</dt><dd>Sama untuk semua rumah <span class="note">(dibiayai bersama, bukan per paket)</span></dd>';
    if(!p.denied){
      b+='<dt>Tipe</dt><dd>'+h.tipe+' · '+h.lantai+' lantai · LT '+h.lt+' m² · LB '+h.lb+' m²</dd><dt>Kamar</dt><dd>'+h.kt+' KT · '+h.km+' KM</dd><dt>Listrik</dt><dd>'+h.va+' VA · '+(h.power?'menyala':'<b style="color:var(--waspada)">diputus relay</b>')+'</dd>'+
         '<dt>Pintu</dt><dd>'+esc(h.door==='manual'?'kunci manual (tanpa kunci pintar)':h.door)+'</dd><dt>Elevasi</dt><dd>'+elev(h.cx,h.cy).toFixed(2)+' m · zona <b>'+zona(h)+'</b>'+(zona(h)==='rendah'?' (rawan banjir lebih dulu)':'')+'</dd>';
      b+='<dt>Pemilik</dt><dd>'+(p.full||S.role==='satpam'?esc(h.owner.n)+' · '+esc(h.owner.k):'<span class="hid">disembunyikan</span>')+'</dd>';
      b+='<dt>Telepon</dt><dd>'+(p.full||S.role==='satpam'?'<span class="mono">'+esc(h.owner.tel)+'</span>':'<span class="hid">disembunyikan</span>')+'</dd>';
      b+='<dt>Kontak darurat</dt><dd>'+(p.full?esc(h.darurat.n)+' · <span class="mono">'+esc(h.darurat.tel)+'</span>':'<span class="hid">pengurus / pemilik saja</span>')+'</dd>';
    }
    b+='</dl>';
    if(p.own&&h.sens.kunci)b+='<div style="margin-top:10px"><button class="btn sm" data-act="door" data-id="'+h.id+'">'+ic('lock',13)+(h.door==='terkunci'?'Buka kunci pintu':'Kunci pintu')+'</button></div>';
    b+='<div class="note" style="margin-top:10px">Semua data rumah ini fiktif.</div>';
  }else if(T==='penghuni'){
    if(p.names)b=h.mem.map(function(m){return '<div class="mem"><b>'+esc(m[0])+'</b><span class="note">'+esc(m[1])+' · '+m[2]+' th</span>'+(m[3]?'<small>'+esc(m[3])+'</small>':'')+'</div>';}).join('');
    else{
      b='<div class="note" style="margin-bottom:8px">'+h.mem.length+' penghuni. Nama hanya terlihat oleh pemilik rumah.</div>';
      if(p.evakFlag)b+='<div class="box warnb"><h5>'+ic('users',13)+' Butuh bantuan evakuasi</h5><div class="note">Ditampilkan karena ada insiden aktif. Rincian kondisi tidak ditampilkan.</div></div>';
      else if(h.evak)b+='<div class="note">Info kebutuhan evakuasi hanya muncul saat ada insiden.</div>';
    }
  }else if(T==='sensor'){
    b=Object.keys(h.sens).map(function(k){const s=h.sens[k],st=s.pasif?'pasif':s.state;return '<div class="srow">'+ic(SENS[k].i,16)+'<div>'+esc(SENS[k].n)+'<small>'+esc(s.loc)+' · baterai '+s.bat+'% · terakhir '+s.last+'</small></div><span class="st '+st+'">'+st+'</span></div>';}).join('');
    if(S.role==='pengurus')b+='<div class="note" style="margin-top:8px">Simulasi: klik nama sensor di bawah untuk mematikan/memulihkan.</div><div class="row" style="flex-wrap:wrap;gap:5px;margin-top:5px">'+Object.keys(h.sens).filter(function(k){return !h.sens[k].pasif;}).map(function(k){return '<button class="btn sm" data-act="togsens" data-id="'+h.id+'" data-k="'+k+'">'+esc(SENS[k].n.split(' ')[0])+' '+(h.sens[k].state==='offline'?'↺':'×')+'</button>';}).join('')+'</div>';
  }else{
    if(!h.sens.cctv)b='<div class="note">Rumah ini tidak punya kamera.</div>';
    else if(!p.video)b='<div class="box"><h5>'+ic('eyeoff',13)+' Privasi sejak rancangan</h5><div class="note">Video dan foto kamera tidak pernah keluar ke satpam, pengurus, atau tetangga. Yang keluar hanya teks alert dari Astra.</div></div>';
    else{const inc=S.incs.find(function(i){return i.frameHouse===h.id&&i.frame;});b=inc?'<div class="note">Foto terakhir yang dibaca Astra ('+inc.id+'):</div><img class="shot" alt="Foto kamera simulasi" src="'+inc.frame+'">':'<div class="note">Belum ada foto. Kamera mengambil foto hanya saat ada sinyal mencurigakan.</div>';}
  }
  setHTML(d,'<div class="dh"><div class="dt"><h3>'+esc(hl(h))+'</h3><button class="btn sm" data-act="closedrawer" aria-label="Tutup">'+ic('x',14)+'</button></div><div class="note">Dilihat sebagai '+ROLE[S.role].label+(p.own?' (rumah sendiri)':'')+'</div></div>'+
    '<nav id="dtabs">'+tabs.map(function(t){return '<button data-act="dtab" data-t="'+t[0]+'" aria-selected="'+(T===t[0])+'">'+t[1]+'</button>';}).join('')+'</nav><div id="dbody">'+b+'</div>');
}

const RENDER={alerts:[renderAlerts,renderBand,renderKpis],timeline:[renderLogs,renderStepper],ai:[renderTab],sop:[renderTab],metrics:[renderTab,renderKpis],log:[renderTab],
  houses:[renderKpis,renderBand,renderDrawer],roles:[renderRoles,renderAlerts,renderTab,renderDrawer,renderLogs],gate:[renderGate],netband:[renderBand,renderControls],floodmeter:[renderFlood],
  toast:[renderToast],drawer:[renderDrawer],delay:[renderControls],phone:[renderTab],aimode:[renderAI,renderKpis,renderTab],bmkg:[renderBMKG,renderFlood],views:[renderViews],ctl:[renderControls]};
function flushUI(){
  if(!dirty.size)return;
  const fns=new Set();dirty.forEach(function(k){(RENDER[k]||[]).forEach(function(f){fns.add(f);});});dirty.clear();
  fns.forEach(function(f){try{f();}catch(e){console.error(f.name,e);}});
}
