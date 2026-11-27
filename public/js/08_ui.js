/* ===================== UI PANEL =====================
   Semua panel dirender ulang hanya saat "dirty" (lihat mark()).
   Event ditangani lewat delegasi di 09_main.js (data-act="...").
   ===================================================== */
const $=function(id){return document.getElementById(id);};
const UI={tab:'ai'};
const SCLAB={maling:['user',lbl('Maling','Burglary')],kebakaran:['flame',lbl('Kebakaran','Fire')],banjir:['water',lbl('Banjir','Flood')],gempa:['vib',lbl('Gempa','Earthquake')],petir:['bolt',lbl('Cuaca ekstrem','Severe weather')],medis:['pulse',lbl('Darurat medis','Medical')],palsu:['shield',lbl('Alarm palsu','False alarm')]};
/* Status gerbang: kuncinya tetap bahasa Indonesia karena dipakai logika mesin,
   yang diterjemahkan hanya tampilannya. */
/* Status pintu rumah: kuncinya juga dipakai mesin, jadi hanya tampilannya diterjemahkan. */
const DOORLAB={'terkunci':['terkunci','locked'],'tidak terkunci':['tidak terkunci','unlocked'],
  'dibuka otomatis':['dibuka otomatis','opened automatically'],'manual':['kunci manual (tanpa kunci pintar)','manual lock, no smart lock']};
function doorLab(d){const t=DOORLAB[d];return t?lbl(t[0],t[1]):d;}
const GATELAB={terbuka:['Terbuka','Open'],ditahan:['Ditahan','Held'],terkunci:['Terkunci','Locked']};
function gateLab(g){const t=GATELAB[g]||[g,g];return lbl(t[0],t[1]);}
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
  $('btnSensor').innerHTML=ic('alert')+lbl('Sensor mati','Dead sensor');$('btnSensor').dataset.act='sensor';
  $('btnReset').innerHTML=ic('reset');$('btnReset').dataset.act='reset';
  $('btnPlay').dataset.act='play';
  $('btnMedOk').innerHTML=ic('check')+lbl('Penghuni: "Saya baik-baik saja"','Resident: "I am okay"');$('btnMedOk').dataset.act='medok';
  /* Label dibungkus <span> supaya bisa disembunyikan di layar sempit
     (ikonnya tetap, dan aria-label menjaga aksesibilitas). */
  [['vtop','top',lbl('Atas','Top')],['viso','cube',lbl('Isometrik','Isometric')],['vtour','orbit',lbl('Tur','Tour')]].forEach(function(v){
    const b=$(v[0]);b.innerHTML=ic(v[1])+'<span>'+v[2]+'</span>';b.setAttribute('aria-label',lbl('Sudut pandang ','View: ')+v[2]);b.title=v[2];
  });
  $('vrotl').innerHTML=ic('rotl');$('vrotr').innerHTML=ic('rotr');$('vzin').innerHTML=ic('plus');$('vzout').innerHTML=ic('minus');
  $('v3d').innerHTML=ic('view3d')+'<span>3D</span>';$('v3d').title=lbl('Peta 3D (bisa diputar 360°)','3D map, rotates a full 360 degrees');
  $('vwalk').innerHTML=ic('walk')+'<span>'+lbl('Keliling','Walk')+'</span>';$('vwalk').title=lbl('Berjalan dari ketinggian mata (WASD / panah, seret untuk melihat sekeliling)','Walk at eye level: WASD or arrows to move, drag to look around');
  $('vhq').innerHTML=ic('eye')+'<span>'+lbl('Grafis','Graphics')+'</span>';
  $('vnight').innerHTML=ic('moon')+'<span>'+lbl('Malam','Night')+'</span>';
  $('vhud').innerHTML=ic('scan')+'<span>'+lbl('Pantau','Overwatch')+'</span>';
  const ts=$('tgtSel');ts.innerHTML='<option value="acak">'+lbl('Acak','Random')+'</option>'+HL.map(function(h){return '<option value="'+h.id+'">'+esc(hl(h))+'</option>';}).join('');ts.value=S.target;
  $('ownerSel').innerHTML=HL.map(function(h){return '<option value="'+h.id+'">'+lbl('Rumah ','House ')+h.id+'</option>';}).join('');$('ownerSel').value=S.ownerHouse;
  [['dAi','ai'],['dVerif','verif'],['dTempuh','tempuh'],['dLepas','lepas'],['dGempa','gempa']].forEach(function(p){$(p[0]).value=S.delay[p[1]];});
}
function renderKpis(){
  const act=visibleIncs().filter(function(i){return !i.closed;});
  const cnt=[0,0,0,0];HL.forEach(function(h){cnt[h.lvl]++;});
  $('kpis').innerHTML='<span class="kpi clk">'+ic('clock',14)+clock()+'</span>'+
    '<span class="kpi">'+ic('bell',14)+'<span class="t">'+lbl('Insiden aktif','Active incidents')+'</span> <b>'+act.length+'</b></span>'+
    '<span class="kpi lv">'+SC.map(function(s,i){return '<span title="'+s.n+'"><i style="background:'+s.c+'"></i><b>'+cnt[i]+'</b></span>';}).join('')+'</span>'+
    '<span class="kpi ai" title="Mode lapisan AI'+(AI.avail&&AI.avail.model?' · model '+AI.avail.model:'')+'">'+ic('chip',14)+(AI.mode==='live'?'Astra <b style="color:var(--aman)">'+lbl('LANGSUNG','LIVE')+'</b>':'Astra <b style="color:var(--waspada)">'+lbl('PUTAR ULANG','REPLAY')+'</b>')+'</span>';
}
function renderRoles(){
  document.querySelectorAll('#roles button').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.r===S.role));b.dataset.act='role';});
  $('ownerSel').style.display=S.role==='pemilik'?'':'none';
}
function renderControls(){
  $('btnPlay').innerHTML=ic(S.running?'pause':'play')+(S.running?lbl('Jeda','Pause'):lbl('Lanjut','Resume'));
  document.querySelectorAll('#spd button').forEach(function(b){b.setAttribute('aria-pressed',String(+b.dataset.s===S.speed));b.dataset.act='speed';});
  $('btnNet').innerHTML=ic('wifioff')+(S.net?lbl('Putus internet','Cut internet'):lbl('Sambung lagi','Reconnect'));$('btnNet').dataset.act='net';$('btnNet').setAttribute('aria-pressed',String(!S.net));
  $('btnMedOk').style.display=(S.med&&S.med.ask)?'':'none';
  const dtk=lbl(' dtk',' s');
  $('vAi').textContent=S.delay.ai+dtk;$('vVerif').textContent=S.delay.verif+dtk;$('vTempuh').textContent=S.delay.tempuh+dtk;$('vLepas').textContent=S.delay.lepas+dtk;$('vGempa').textContent=S.delay.gempa+lbl(' titik',' points');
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
  b3.title=V3.ready?lbl('Peta 3D (bisa diputar 360°)','3D map, rotates a full 360 degrees'):(V3.failed?lbl('Peta 3D tidak tersedia: pustaka 3D gagal dimuat. Demo tetap jalan di peta isometrik.','3D map unavailable: the 3D library failed to load. The demo still runs on the isometric map.'):lbl('Menyiapkan peta 3D…','Preparing the 3D map…'));
  bw.style.display=V3.on?'':'none';
  bw.setAttribute('aria-pressed',String(V3.mode==='walk'));
  const bq=$('vhq');
  bq.style.display=V3.on?'':'none';
  bq.setAttribute('aria-pressed',String(V3.hq));
  /* Siang/malam hanya masuk akal di peta 3D: peta 2D tidak punya langit,
     dan tombolnya ikut hilang supaya bilah tampilan tidak makin padat. */
  const bh=$('vhud');
  if(bh){
    const siap=typeof HUD3!=='undefined'&&HUD3.ready;
    bh.style.display=(V3.on&&siap)?'':'none';
    bh.setAttribute('aria-pressed',String(siap&&HUD3.on));
    bh.title=(siap&&HUD3.on)
      ?lbl('Lapisan pantau menyala: kisi, sapuan radar, jangkauan kamera area umum, penanda rumah. Klik untuk mematikan.','Overwatch layer on: grid, radar sweep, public-camera coverage, house markers. Click to turn it off.')
      :lbl('Lapisan pantau: kisi tanah, sapuan radar, jangkauan kamera area umum, dan penanda rumah bermasalah.','Overwatch layer: ground grid, radar sweep, public-camera coverage, and markers on the houses that need attention.');
  }
  const bn=$('vnight');
  if(bn){
    bn.style.display=V3.on?'':'none';
    bn.setAttribute('aria-pressed',String(V3.night));
    bn.title=V3.night?lbl('Mode malam: lampu rumah dan lampu jalan menyala. Klik untuk siang.','Night mode: house and street lights are on. Click for daytime.')
                     :lbl('Ganti ke malam: lampu rumah dan lampu jalan menyala.','Switch to night: house and street lights come on.');
  }
  bq.title=V3.hq?lbl('Grafis tinggi (bayangan halus + efek). Klik untuk mode ringan kalau fps turun.','High graphics: soft shadows and effects. Click for light mode if the fps drops.')
                :lbl('Grafis ringan. Klik untuk menyalakan bayangan halus dan efeknya lagi.','Light graphics. Click to turn soft shadows and effects back on.');
  /* fps ditampilkan saat 3D aktif supaya presenter tahu kalau laptopnya berat */
  const f=$('fps3d');
  if(f){f.style.display=V3.on?'':'none';f.textContent=V3.fps.v+' fps';
    f.className='fps'+(V3.fps.v<30?' low':'');}
}

function renderGate(){
  const g=S.gate,col=g==='terkunci'?'var(--darurat)':(g==='ditahan'?'var(--waspada)':'var(--aman)');
  const canAct=S.role!=='pemilik';
  setHTML($('gatebox'),'<div class="row sp"><span class="note">'+ic('gate',14)+' '+lbl('Gerbang cluster','Cluster gate')+'</span><span class="note mono" data-st="'+S.gateSince+'"></span></div>'+
    '<div class="gs" style="color:'+col+'">'+gateLab(g).toUpperCase()+'</div><div class="note">'+esc(S.gateWhy||lbl('Normal','Normal'))+'</div>'+
    (canAct&&g!=='terbuka'?'<div class="row" style="margin-top:6px"><button class="btn sm ok" data-act="gateopen">'+lbl('Buka manual','Open manually')+'</button></div>':'')+
    (canAct&&S.gateManual?'<div class="row" style="margin-top:6px"><button class="btn sm" data-act="gaterelock">'+lbl('Kunci ulang','Lock again')+'</button></div>':''));
}
function renderFlood(){
  const f=S.flood,el=$('floodmeter');
  if(!f){el.style.display='none';return;}
  el.style.display='block';
  const pc=f.patok||'hijau',pcol=pc==='merah'?'var(--darurat)':(pc==='kuning'?'var(--waspada)':'var(--aman)');
  el.innerHTML='<div class="row sp"><span class="note">'+ic('water',14)+' '+lbl('Potensi banjir','Flood risk')+'</span><b style="color:'+(f.cat==='TINGGI'?'var(--darurat)':f.cat==='SEDANG'?'var(--waspada)':'var(--aman)')+'">'+f.cat+'</b></div>'+
    '<div class="bar"><i style="width:'+Math.round(f.score*100)+'%"></i></div>'+
    '<div class="note">'+lbl('Skor ','Score ')+f.score.toFixed(2)+lbl(' · muka air saluran ',' · channel water level ')+f.w.toFixed(2)+' m</div>'+
    '<div class="note">'+lbl('Patok CCTV jalan: ','Street camera gauge: ')+'<b style="color:'+pcol+'">'+patokLab(pc).toUpperCase()+'</b>'+lbl(' · hujan ',' · rain ')+bmkgTag('cuaca')+'</div>';
}
function topInc(){let b=null;visibleIncs().forEach(function(i){if(!i.closed&&(!b||i.lvl>b.lvl))b=i;});return b;}
function renderBand(){
  const i=topInc(),el=$('band');
  if(!i||i.lvl===0){el.style.display='none';return;}
  el.style.display='block';el.style.borderColor=LVCOL(i.lvl);el.style.color=LVCOL(i.lvl);
  el.innerHTML=ic(TYPE[i.type].ikon,14)+' '+SC[i.lvl].n+' · '+esc(TYPE[i.type].nama)+(i.house?' · '+esc(hl(H[i.house])):lbl(' · seluruh cluster',' · whole cluster'));
  const nb=$('netband');nb.style.display=S.net?'none':'block';nb.innerHTML=ic('wifioff',14)+' '+lbl('Internet putus: mode lokal. Alarm & aturan tetap jalan, AI & notifikasi HP mengantre','Internet down: local mode. Alarms and rules keep running; AI and phone alerts are queued');
}
function renderToast(){const el=$('toast');if(S.toast&&performance.now()<S.toast.real){el.style.display='block';el.textContent=S.toast.msg;}else el.style.display='none';}

/* ---------- daftar insiden + verifikasi ---------- */
function renderAlerts(){
  const list=visibleIncs();const act=list.filter(function(i){return !i.closed;}),done=list.filter(function(i){return i.closed;}).slice(0,4);
  let h='<div class="panelh"><span>'+lbl('Insiden','Incidents')+' ('+act.length+' '+lbl('aktif','active')+')</span><span class="note">'+lbl('Peran: ','Role: ')+ROLE[S.role].label+(S.role==='pemilik'?' '+S.ownerHouse:'')+'</span></div>';
  if(!list.length)h+='<div class="empty">'+lbl('Belum ada kejadian. Pilih skenario di panel kiri untuk memulai.','Nothing has happened yet. Pick a scenario in the left panel to start.')+'</div>';
  act.concat(done).forEach(function(i){
    const T=TYPE[i.type],sel=S.sel===i.id;
    h+='<div class="inc'+(sel?' sel':'')+'" style="border-left-color:'+(i.closed?'var(--line2)':LVCOL(i.lvl))+'" data-act="selinc" data-id="'+i.id+'">'+
      '<div class="hd">'+ic(T.ikon,15)+'<span>'+esc(T.nama)+'</span><span class="chip" style="margin-left:auto;color:'+(i.closed?'var(--mute)':LVCOL(i.lvl))+'">'+(i.closed?lbl('SELESAI','CLOSED'):SC[i.lvl].n)+'</span></div>'+
      '<div class="sub mono">'+i.id+' · '+(i.house?esc(hl(H[i.house])):lbl('Seluruh cluster','Whole cluster'))+' · '+(i.closed?dur(i.end-i.start):'<span data-st="'+i.start+'"></span>')+'</div>';
    if(!i.closed){
      h+='<div class="note">'+esc(STATE_LAB[i.state]||i.state)+'</div>';
      if(i.score)h+='<div class="bar"><i style="width:'+Math.round(i.score*100)+'%"></i></div>';
      if(i.verify&&!i.verify.done){
        h+='<div class="vb"><div class="q">'+lbl('Menunggu','Waiting for')+' <b>'+ROLE[i.verify.role].label+'</b>'+lbl(' · sisa ',' · left ')+'<span class="cd" data-dl="'+i.verify.deadline+'"></span></div>';
        if(canVerify(i,S.role)&&T.opts){h+='<div class="acts">'+T.opts.map(function(o){return '<button class="btn sm '+o[2]+'" data-act="verify" data-id="'+i.id+'" data-o="'+o[0]+'">'+esc(o[1])+'</button>';}).join('')+'</div>';}
        else h+='<div class="lock">'+ic('lock',12)+' '+lbl('Keputusan ada di ','This decision belongs to the ')+ROLE[i.verify.role].label+'. '+lbl('Ganti peran di kanan atas untuk mencoba.','Switch role at the top right to try it.')+'</div>';
        h+='</div>';
      }
      if(i.type==='medis'&&S.med&&S.med.ask)h+='<div class="vb"><div class="q">'+lbl('Rumah bertanya ke penghuni, sisa ','The house is asking the resident, left ')+'<span class="cd" data-dl="'+S.med.deadline+'"></span></div></div>';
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
const KLAB={sinyal:lbl('Sinyal','Signal'),korelasi:lbl('Korelasi','Correlation'),skor:lbl('Skor','Score'),dasar:lbl('Aturan','Rule'),tidak:lbl('Batasan','Limit'),saran:lbl('Saran','Advice'),konteks:lbl('Konteks','Context'),ringkas:lbl('Ringkasan','Summary'),visi:'Astra'};
function tabAI(i){
  if(!i)return '<div class="empty">'+lbl('Pilih insiden untuk melihat alasan AI dan aturan yang dipakai.','Select an incident to see the AI reasoning and the rules applied.')+'</div>';
  if(S.role==='pemilik'&&visibleIncs().indexOf(i)<0)return '<div class="empty">'+lbl('Insiden ini bukan untuk rumah Anda.','This incident is not about your house.')+'</div>';
  let h='';
  if(i.frame){
    const own=S.role==='pemilik'&&S.ownerHouse===i.frameHouse;
    h+=own?'<div class="box"><h5>'+ic('camera',13)+' '+lbl('Foto kamera rumah Anda (hanya Anda yang melihat)','Your house camera photo, visible only to you')+'</h5><img class="shot" alt="Simulated camera photo" src="'+i.frame+'"></div>'
          :'<div class="box"><h5>'+ic('eyeoff',13)+' '+lbl('Privasi','Privacy')+'</h5><div class="note">'+lbl('Foto kamera hanya dibaca Astra dan hanya bisa dilihat pemilik ','The camera photo is read by Astra and visible only to the owner of ')+esc(i.frameHouse)+lbl('. Anda menerima teks penjelasannya saja.','. You receive the written explanation only.')+'</div></div>';
  }
  if(i.type==='banjir'&&S.roadFrame&&S.role!=='pemilik')h+='<div class="box"><h5>'+ic('camera',13)+' '+lbl('CCTV jalan (area umum) · patok ','Street camera (public area) · gauge ')+patokLab(S.roadFrame.patok).toUpperCase()+'</h5><img class="shot" alt="Simulated street camera" src="'+S.roadFrame.img+'"></div>';
  h+=i.ai.map(function(a){return '<div class="ai-l"><span class="ai-k k-'+a.kind+'">'+(KLAB[a.kind]||a.kind)+'</span><span>'+esc(a.text)+(a.rule?' <span class="tag">'+lbl('mode lokal','local mode')+'</span>':'')+'</span></div>';}).join('');
  return h;
}
function phoneVisible(p){
  if(S.role!=='pemilik')return true;
  const own=S.ownerHouse;
  return (p.houses&&p.houses.indexOf(own)>=0)||/seluruh warga/.test(p.who);
}
function tabHP(){
  const own=S.ownerHouse,list=S.phone.filter(phoneVisible).slice(0,40);
  let h='<div class="phone"><div class="ph-h"><span>'+(S.role==='pemilik'?lbl('HP pemilik ','Phone of owner ')+own:lbl('Semua notifikasi terkirim (tampilan petugas)','All notifications sent (officer view)'))+'</span><span class="mono">'+lbl('HP','PHONE')+'</span></div>';
  if(!list.length)h+='<div class="note" style="padding:8px">'+lbl('Belum ada notifikasi.','No notifications yet.')+'</div>';
  list.forEach(function(p){
    h+='<div class="ntf'+(p.sent?'':' pending')+'"><small>'+esc(clock(p.t))+lbl(' · ke ',' · to ')+esc(p.who)+(p.sent?'':lbl(' · TERTUNDA',' · QUEUED'))+'</small>'+esc(p.text);
    if(S.role==='pemilik'&&p.houses&&p.houses.indexOf(own)>=0){
      if(p.act==='kunci'&&S.lockSug[own]&&H[own].door!=='terkunci')h+='<div style="margin-top:6px"><button class="btn sm warn" data-act="door" data-id="'+own+'">'+ic('lock',13)+' '+lbl('Kunci pintu saya','Lock my door')+'</button></div>';
      if(p.act==='baik'&&S.med&&S.med.ask&&S.med.house===own)h+='<div style="margin-top:6px"><button class="btn sm ok" data-act="medok">'+lbl('Saya baik-baik saja','I am okay')+'</button></div>';
    }
    h+='</div>';
  });
  h+='</div>';
  if(S.role==='pemilik'&&H[own].sens.kunci)h+='<div class="box" style="margin-top:10px"><h5>'+ic('lock',13)+' '+lbl('Pintu rumah ','Door of house ')+own+'</h5><div class="row sp"><span>'+esc(doorLab(H[own].door))+'</span><button class="btn sm" data-act="door" data-id="'+own+'">'+(H[own].door==='terkunci'?lbl('Buka kunci','Unlock'):lbl('Kunci','Lock'))+'</button></div><div class="note" style="margin-top:4px">'+lbl('Sistem tidak pernah mengunci rumah otomatis. Saat kebakaran, kunci dibuka otomatis.','The system never locks a house by itself. During a fire the lock opens automatically.')+'</div></div>';
  h+='<div class="note" style="margin-top:8px">'+(AI.mode==='live'&&AI.tg?lbl('Notifikasi juga dikirim ke grup Telegram demo.','Notifications also go to the demo Telegram group.'):lbl('Telegram demo nonaktif. Aktifkan di panel AI pada mode langsung.','Demo Telegram is off. Turn it on in the AI panel in live mode.'))+'</div>';
  return h;
}
const RULES=[
 [lbl('Maling','Burglary'),
  lbl('Gerbang ditahan, lepas otomatis','Gate held, releases by itself'),
  lbl('Kunci pintu hanya disarankan ke HP pemilik','Door locking is only suggested to the owner\u2019s phone'),
  lbl('Satpam, lalu pengurus, lalu pemilik','Guard, then committee, then owner')],
 [lbl('Kebakaran','Fire'),
  lbl('Pintu rumah itu dan gerbang DIBUKA otomatis (asap + panas)','That house\u2019s door and the gate OPEN automatically (smoke + heat)'),
  lbl('Pintu tidak dibuka lebar, dan buka manual tetap bisa','The door is not flung wide, and opening it by hand still works'),
  lbl('Satpam memanggil damkar','Guard calls the fire brigade')],
 [lbl('Banjir','Flood'),
  lbl('Gerbang dibuka saat siaga','Gate opens at alert level'),
  lbl('Hujan BMKG, sensor air, dan CCTV jalan berpatok','BMKG rain, water sensor and the street camera gauge'),
  lbl('Pengurus memutuskan evakuasi','Committee decides on evacuation')],
 [lbl('Gempa','Earthquake'),
  lbl('Gerbang dibuka, kunci otomatis diblokir','Gate opens, automatic locking is blocked'),
  lbl('Info gempa BMKG dan sensor getar, jadi respons dan bukan prediksi','BMKG quake data and shake sensors, so response rather than prediction'),
  lbl('Satpam cek rumah yang diam','Guard checks houses that stay silent')],
 [lbl('Cuaca ekstrem','Severe weather'),
  lbl('Tidak berubah','Unchanged'),
  lbl('Peringatan dini cuaca BMKG, lalu siaga dini','BMKG weather warning, then an early alert'),'\u2014'],
 [lbl('Darurat medis','Medical emergency'),
  lbl('Pintu dibuka setelah satpam tiba','Door opens once the guard arrives'),
  lbl('Penghuni ditanya dulu 30 dtk, tanpa menyebut nama penyakit','The resident is asked first for 30 s, with no condition named'),
  lbl('Satpam, lalu panggil ambulans kalau perlu','Guard, then call an ambulance if needed')],
 [lbl('Peringatan dini gempa','Earthquake early warning'),'\u2014',
  lbl('Menunggu layanan resmi BMKG (roadmap)','Waiting for an official BMKG service (roadmap)'),'\u2014']
];
function tabSOP(i){
  let h='<div class="box"><h5>'+ic('shield',13)+' '+lbl('Aturan per kejadian','Rules per incident')+'</h5><table class="rules"><tr><th>'+lbl('Kejadian','Incident')+'</th><th>'+lbl('Gerbang/kunci','Gate / lock')+'</th><th>'+lbl('Catatan','Notes')+'</th><th>'+lbl('Manusia','Human')+'</th></tr>'+
    RULES.map(function(r){return '<tr><td><b>'+r[0]+'</b></td><td>'+r[1]+'</td><td>'+r[2]+'</td><td>'+r[3]+'</td></tr>';}).join('')+'</table>'+
    '<div class="note" style="margin-top:6px">'+lbl('Prinsipnya, keselamatan jiwa (buka) menang atas keamanan properti (tahan). AI hanya menyarankan, dan tindakan berisiko diputuskan manusia.','The principle is that life safety (open) beats property security (hold). The AI only advises, and risky actions are decided by people.')+'</div></div>';
  const ed=S.role==='pengurus';
  h+='<div class="box"><h5>'+lbl('Ambang skor maling (asumsi)','Burglary score thresholds (assumed)')+'</h5><div class="row sp"><span>'+lbl('Waspada (Siaga 1)','Watch (level 1)')+'</span>'+(ed?'<input type="number" step="0.05" min="0.1" max="0.9" value="'+S.sop[1].ambang+'" data-act="thr" data-l="1">':'<b class="mono">'+S.sop[1].ambang.toFixed(2)+'</b>')+'</div>'+
    '<div class="row sp" style="margin-top:4px"><span>'+lbl('Siaga 2','Level 2')+'</span>'+(ed?'<input type="number" step="0.05" min="0.2" max="0.95" value="'+S.sop[2].ambang+'" data-act="thr" data-l="2">':'<b class="mono">'+S.sop[2].ambang.toFixed(2)+'</b>')+'</div>'+
    '<div class="note" style="margin-top:4px">'+(ed?lbl('Pengurus dapat mengubah ambang.','The committee can change the thresholds.'):lbl('Hanya pengurus yang dapat mengubah.','Only the committee can change these.'))+' '+lbl('Siaga 3 selalu butuh konfirmasi manusia.','Level 3 always needs a human confirmation.')+'</div></div>';
  if(i&&!i.closed&&i.chk.length){
    h+='<div class="box"><h5>'+lbl('Daftar tindakan · ','Action list · ')+i.id+'</h5>'+i.chk.map(function(c,k){return '<label class="chk"><input type="checkbox" '+(c.done?'checked':'')+(S.role==='pemilik'?' disabled':'')+' data-act="chk" data-id="'+i.id+'" data-k="'+k+'"><span>'+esc(c.t)+'</span></label>';}).join('')+
      (S.role!=='pemilik'?'<button class="btn sm" style="margin-top:6px" data-act="closeinc" data-id="'+i.id+'">'+ic('check',13)+esc(TYPE[i.type].close)+'</button>':'')+'</div>';
  }
  return h;
}
function median(a){if(!a.length)return null;const b=a.slice().sort(function(x,y){return x-y;});return b[b.length>>1];}
function tabMetrik(){
  const m=S.metrics,fa=median(m.fa),ms=median(AI.stat.ms);
  const st=function(v,l){return '<div class="stat"><b>'+v+'</b><span>'+l+'</span></div>';};
  return '<div class="stats">'+st(m.total,lbl('Total insiden','Total incidents'))+st(m.ditahan,lbl('Ditahan otomatis, tanpa mengganggu manusia','Held automatically, nobody disturbed'))+st(m.palsu,lbl('Dinyatakan alarm palsu','Declared false alarms'))+st(m.butuh,lbl('Butuh keputusan manusia','Needed a human decision'))+
    st(m.eskalasi,lbl('Eskalasi karena tak ada respons','Escalated for lack of response'))+st(fa==null?'\u2014':dur(fa),lbl('Median waktu ke aksi pertama','Median time to first action'))+st(m.tertunda,lbl('Notifikasi tertunda karena internet','Notifications queued, internet down'))+st(m.miss,lbl('Tak terdeteksi karena titik buta','Missed because of a blind spot'))+'</div>'+
    '<div class="box" style="margin-top:10px"><h5>'+ic('chip',13)+' '+lbl('Pemakaian AI','AI usage')+'</h5><div class="note">'+lbl('Mode: ','Mode: ')+'<b>'+(AI.mode==='live'?lbl('langsung','live'):lbl('putar ulang','replay'))+'</b>'+lbl(' · panggilan ',' · calls ')+AI.stat.calls+lbl(' · berhasil ',' · ok ')+AI.stat.ok+lbl(' · gagal ',' · failed ')+AI.stat.fail+(ms!=null?' · median '+ms+' ms':'')+(AI.lastErr?'<br>'+lbl('Galat terakhir: ','Last error: ')+esc(AI.lastErr):'')+'</div></div>'+
    '<div class="note" style="margin-top:8px"><span class="tag asumsi">'+lbl('asumsi','assumed')+'</span> '+lbl('Angka di atas hasil simulasi, bukan data lapangan.','The figures above are simulation output, not field data.')+'</div>';
}
function tabLog(){
  if(S.role==='satpam')return '<div class="empty">'+lbl('Log akses hanya untuk pengurus dan pemilik, masing-masing untuk rumahnya sendiri.','The access log is for the committee and owners, each for their own house.')+'</div>';
  const rows=S.access.filter(function(a){return S.role==='pengurus'||a.house===S.ownerHouse;}).slice(0,60);
  if(!rows.length)return '<div class="empty">'+lbl('Belum ada akses data rumah tercatat.','No access to house data has been recorded yet.')+'</div>';
  const RESLAB={penuh:['penuh','full'],terbatas:['terbatas','limited'],ditolak:['ditolak','denied']};
  return '<div class="note" style="margin-bottom:6px">'+lbl('Setiap pembukaan data rumah tercatat: siapa, kapan, dan bagian mana.','Every time house data is opened it is logged: who, when, and which section.')+'</div>'+rows.map(function(a){const r=RESLAB[a.res]||[a.res,a.res];return '<div class="lg"><span class="tm">'+a.c+'</span><span class="ph '+(a.res==='ditolak'?'tindak':'konfirmasi')+'">'+lbl(r[0],r[1])+'</span><span class="tx">'+esc(a.who)+lbl(' membuka ',' opened ')+esc(a.house)+' · '+esc(tabLabel(a.tab))+'</span></div>';}).join('');
}

/* ---------- linimasa + langkah ---------- */
function renderLogs(){
  const f=S.logFilter;let L=S.logs;
  if(S.role==='pemilik'){const ids=visibleIncs().map(function(i){return i.id;});L=L.filter(function(l){return !l.inc||ids.indexOf(l.inc)>=0;});}
  if(f==='terpilih'&&S.sel)L=L.filter(function(l){return l.inc===S.sel;});
  document.querySelectorAll('#logf button').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.f===f));b.dataset.act='logf';});
  $('logs').innerHTML=L.slice(0,120).map(function(l){return '<div class="lg"><span class="tm">'+clock(l.t)+'</span><span class="ph '+l.phase+'">'+phLab(l.phase)+'</span><span class="tx">'+esc(l.text)+' <em>· '+esc(l.who)+(l.inc?' · '+l.inc:'')+'</em></span></div>';}).join('')||'<div class="note">'+lbl('Linimasa kosong.','The timeline is empty.')+'</div>';
}
const STEPS=[['deteksi',lbl('Deteksi','Detection')],['konfirmasi',lbl('Skor & korelasi','Score & correlation')],['aksi',lbl('Aksi otomatis','Automatic action')],['verifikasi',lbl('Verifikasi manusia','Human verification')],['tindak',lbl('Tindakan lapangan','Action on site')],['selesai',lbl('Selesai','Closed')]];
/* Nama fase pada linimasa. Kuncinya dipakai mesin dan CSS, jadi yang
   diterjemahkan hanya tampilannya. */
const PHLAB={deteksi:['deteksi','detect'],konfirmasi:['konfirmasi','confirm'],aksi:['aksi','action'],
  verifikasi:['verifikasi','verify'],tindak:['tindak','on site'],selesai:['selesai','closed'],sistem:['sistem','system']};
function phLab(f){const t=PHLAB[f];return t?lbl(t[0],t[1]):f;}
const TABLAB={ringkas:['Ringkas','Summary'],penghuni:['Penghuni','Residents'],sensor:['Sensor','Sensors'],kamera:['Kamera','Camera']};
const ZONALAB={rendah:['rendah','low'],sedang:['sedang','mid'],tinggi:['tinggi','high']};
const PATOKLAB={hijau:['hijau','green'],kuning:['kuning','yellow'],merah:['merah','red']};
function patokLab(x){const t=PATOKLAB[x]||[x,x];return lbl(t[0],t[1]);}
const RAINLAB={tinggi:['tinggi','high'],sedang:['sedang','medium'],rendah:['rendah','low']};
function rainLab(r){const t=RAINLAB[r]||[r,r];return lbl(t[0],t[1]);}
function zonaLab(z){const t=ZONALAB[z];return t?lbl(t[0],t[1]):z;}
function tabLabel(t){const x=TABLAB[t];return x?lbl(x[0],x[1]):t;}
function renderStepper(){
  const i=selInc();
  let h='<h4>'+ic('list',13)+' '+lbl('Alur ','Flow ')+(i?i.id:'')+'</h4>';
  if(!i){$('stepper').innerHTML=h+'<div class="note">'+lbl('Pilih insiden.','Select an incident.')+'</div>';return;}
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
  let h='<div class="seg" style="margin-bottom:8px;width:100%"><button style="flex:1" data-act="bmkgmode" data-m="replay" aria-pressed="'+(!live)+'">'+lbl('Putar ulang','Replay')+'</button><button style="flex:1" data-act="bmkgmode" data-m="live" aria-pressed="'+live+'"'+(can?'':' disabled title="'+lbl('Butuh server (Vercel)','Needs the server (Vercel)')+'"')+'>'+lbl('Langsung','Live')+'</button></div>';
  h+='<div class="bm"><h6><span>'+ic('rain',12)+' '+lbl('Prakiraan 3 jam','Next 3 hours')+'</span><span class="src '+(cl?'live':'rep')+'">'+(cl?lbl('Sumber: BMKG','Source: BMKG'):lbl('DATA FIKTIF','FICTIONAL'))+'</span></h6>'+
     cw.map(function(c){return '<div class="cw"><b>'+esc(c.jam)+'</b><span>'+esc(c.desc)+(c.t!=null?' · '+c.t+'°C':'')+'</span><span class="hjn '+c.hujan+'">'+rainLab(c.hujan)+'</span></div>';}).join('')+
     '<div class="note" style="margin-top:4px">'+esc(BMKG.peringatan())+'</div></div>';
  h+='<div class="bm"><h6><span>'+ic('vib',12)+' '+lbl('Gempa terkini','Latest earthquake')+'</span><span class="src '+(ql?'live':'rep')+'">'+(ql?lbl('Sumber: BMKG','Source: BMKG'):lbl('DATA FIKTIF','FICTIONAL'))+'</span></h6>'+
     '<div><b>M'+esc(q.mag)+'</b> · '+esc(q.wilayah)+'</div><div class="note">'+lbl('Kedalaman ','Depth ')+esc(q.dalam)+' · '+esc(q.waktu)+(q.dirasakan?lbl(' · dirasakan ',' · felt ')+esc(q.dirasakan):'')+'</div></div>';
  h+='<div class="bm eew"><h6><span>'+ic('alert',12)+' '+lbl('Peringatan dini gempa','Earthquake early warning')+'</span><span class="src sim">'+lbl('SIMULASI','SIMULATED')+'</span></h6><div class="note">'+lbl('Menunggu layanan resmi BMKG. InaEEWS belum tersedia untuk publik, jadi belum ada API yang bisa dihubungkan (roadmap).','Waiting on an official BMKG service. InaEEWS is not public yet, so there is no API to connect to (roadmap).')+'</div></div>';
  if(BMKG.err)h+='<div class="note">'+esc(BMKG.err)+'</div>';
  if(!can)h+='<div class="note">'+lbl('Mode langsung aktif setelah situs di-deploy ke Vercel, karena butuh /api/bmkg.','Live mode works once the site is deployed to Vercel, because it needs /api/bmkg.')+'</div>';
  setHTML($('bmkgBox'),h);
}
function renderAI(){
  if(document.activeElement&&document.activeElement.id==='aiPass')return;
  const av=AI.avail,cfg=av&&av.ai;
  let h='<div class="note" style="margin-bottom:6px">'+lbl('Mode ','Mode ')+'<b>'+(AI.mode==='live'?lbl('LANGSUNG','LIVE'):lbl('PUTAR ULANG','REPLAY'))+'</b>. '+(AI.mode==='live'?lbl('Foto dan ringkasan dikirim ke Astra lewat server.','Photos and summaries go to Astra through the server.'):lbl('Memakai hasil Astra yang sudah direkam, jadi aman untuk link publik.','Uses pre-recorded Astra results, so it is safe for a public link.'))+'</div>';
  if(!av)h+='<div class="note" style="margin-bottom:6px">'+lbl('Server tidak terdeteksi. Buka lewat situs Vercel atau jalankan <span class="mono">npm run server</span>.','No server detected. Open the Vercel site, or run <span class="mono">npm run server</span>.')+'</div>';
  else if(!cfg)h+='<div class="note" style="margin-bottom:6px">'+lbl('Server aktif, tetapi AI_API_KEY belum diatur.','The server is up, but AI_API_KEY has not been set.')+'</div>';
  if(av&&av.model)h+='<div class="note" style="margin-bottom:6px">'+lbl('Model di server: ','Model on the server: ')+'<b class="mono">'+esc(av.model)+'</b>'+lbl(' (lewat Lucif, format OpenAI-compatible). Astra adalah nama lapisan AI RumahKita, bukan nama model.',' (via Lucif, OpenAI-compatible). Astra is the name of RumahKita\u2019s AI layer, not a model name.')+'</div>';
  h+='<input type="password" id="aiPass" placeholder="'+lbl('Kode presenter','Presenter code')+'" value="'+esc(AI.pass)+'" autocomplete="off">'+
     '<div class="row" style="margin-top:6px"><button class="btn sm on" data-act="aipass">'+(AI.pass?lbl('Perbarui','Update'):lbl('Aktifkan langsung','Turn on live mode'))+'</button>'+(AI.pass?'<button class="btn sm" data-act="aioff">'+lbl('Kembali ke putar ulang','Back to replay')+'</button>':'')+'</div>'+
     '<label class="sw"><span>'+lbl('Kirim notifikasi ke Telegram demo','Send notifications to the demo Telegram')+'</span><input type="checkbox" data-act="tg" '+(AI.tg?'checked':'')+(av&&av.telegram?'':' disabled')+'></label>'+
     '<div class="note">'+lbl('Panggilan ','Calls ')+AI.stat.calls+lbl(' · antrean ',' · queued ')+AI.q.length+(AI.busy?lbl(' · memproses…',' · working…'):'')+lbl(' · batas sekitar 10 per menit',' · limit about 10 per minute')+'</div>';
  setHTML($('aiBox'),h);
}

/* ---------- laci rumah ---------- */
function openDrawer(id){S.drawer={open:true,id:id,tab:'ringkas'};const h=H[id],p=perm(h);logAccess(id,'ringkas',p.denied?'ditolak':(p.full?'penuh':'terbatas'));mark('drawer','houses');}
function renderDrawer(){
  const d=$('drawer');
  if(!S.drawer.open){d.classList.remove('open');d.setAttribute('aria-hidden','true');return;}
  const h=H[S.drawer.id],p=perm(h),T=S.drawer.tab;
  d.classList.add('open');d.setAttribute('aria-hidden','false');
  const tabs=[['ringkas',lbl('Ringkas','Summary')],['penghuni',lbl('Penghuni','Residents')],['sensor',lbl('Sensor','Sensors')],['kamera',lbl('Kamera','Camera')]];
  let b='';
  if(p.denied&&T!=='ringkas')b='<div class="box redb"><h5>'+ic('lock',13)+' '+lbl('Akses ditolak','Access denied')+'</h5><div class="note">'+lbl('Pemilik hanya boleh melihat data rumahnya sendiri. Untuk rumah lain yang tampil hanya statusnya.','An owner may only see their own house data. For other houses, only the status is shown.')+'</div></div>';
  else if(T==='ringkas'){
    b='<dl class="kv"><dt>'+lbl('Status','Status')+'</dt><dd style="color:'+SC[h.lvl].c+'">'+SC[h.lvl].n+(h.note?' · '+esc(h.note):'')+'</dd>'+
      '<dt>'+lbl('Perlindungan','Protection')+'</dt><dd>'+lbl('Sama untuk semua rumah','Identical in every house')+' <span class="note">'+lbl('(dibiayai bersama, bukan dijual per paket)','(paid for together, not sold as packages)')+'</span></dd>';
    if(!p.denied){
      b+='<dt>'+lbl('Tipe','Type')+'</dt><dd>'+h.tipe+' · '+h.lantai+lbl(' lantai',' floor(s)')+' · '+lbl('LT','land')+' '+h.lt+' m² · '+lbl('LB','built')+' '+h.lb+' m²</dd><dt>'+lbl('Kamar','Rooms')+'</dt><dd>'+h.kt+lbl(' KT',' bed')+' · '+h.km+lbl(' KM',' bath')+'</dd><dt>'+lbl('Listrik','Power')+'</dt><dd>'+h.va+' VA · '+(h.power?lbl('menyala','on'):'<b style="color:var(--waspada)">'+lbl('diputus relay','cut by relay')+'</b>')+'</dd>'+
         '<dt>'+lbl('Pintu','Door')+'</dt><dd>'+esc(doorLab(h.door))+'</dd><dt>'+lbl('Elevasi','Elevation')+'</dt><dd>'+elev(h.cx,h.cy).toFixed(2)+lbl(' m · zona ',' m · zone ')+'<b>'+zonaLab(zona(h))+'</b>'+(zona(h)==='rendah'?lbl(' (kebanjiran lebih dulu)',' (floods first)'):'')+'</dd>';
      b+='<dt>'+lbl('Pemilik','Owner')+'</dt><dd>'+(p.full||S.role==='satpam'?esc(h.owner.n)+' · '+esc(h.owner.k):'<span class="hid">'+lbl('disembunyikan','hidden')+'</span>')+'</dd>';
      b+='<dt>'+lbl('Telepon','Phone')+'</dt><dd>'+(p.full||S.role==='satpam'?'<span class="mono">'+esc(h.owner.tel)+'</span>':'<span class="hid">'+lbl('disembunyikan','hidden')+'</span>')+'</dd>';
      b+='<dt>'+lbl('Kontak darurat','Emergency contact')+'</dt><dd>'+(p.full?esc(h.darurat.n)+' · <span class="mono">'+esc(h.darurat.tel)+'</span>':'<span class="hid">'+lbl('pengurus dan pemilik saja','committee and owner only')+'</span>')+'</dd>';
    }
    b+='</dl>';
    if(p.own&&h.sens.kunci)b+='<div style="margin-top:10px"><button class="btn sm" data-act="door" data-id="'+h.id+'">'+ic('lock',13)+(h.door==='terkunci'?lbl('Buka kunci pintu','Unlock the door'):lbl('Kunci pintu','Lock the door'))+'</button></div>';
    b+='<div class="note" style="margin-top:10px">'+lbl('Semua data rumah ini fiktif.','Everything about this house is invented.')+'</div>';
  }else if(T==='penghuni'){
    if(p.names)b=h.mem.map(function(m){return '<div class="mem"><b>'+esc(m[0])+'</b><span class="note">'+esc(m[1])+' · '+m[2]+lbl(' th',' yrs')+'</span>'+(m[3]?'<small>'+esc(m[3])+'</small>':'')+'</div>';}).join('');
    else{
      b='<div class="note" style="margin-bottom:8px">'+h.mem.length+lbl(' penghuni. Nama hanya terlihat oleh pemilik rumah.',' residents. Names are visible to the owner only.')+'</div>';
      if(p.evakFlag)b+='<div class="box warnb"><h5>'+ic('users',13)+' '+lbl('Butuh bantuan evakuasi','Needs help evacuating')+'</h5><div class="note">'+lbl('Ditampilkan karena ada insiden aktif. Rincian kondisinya tidak ditampilkan.','Shown because an incident is active. No details of the condition are shown.')+'</div></div>';
      else if(h.evak)b+='<div class="note">'+lbl('Info kebutuhan evakuasi hanya muncul saat ada insiden.','Evacuation-need info appears only during an incident.')+'</div>';
    }
  }else if(T==='sensor'){
    b=Object.keys(h.sens).map(function(k){const s=h.sens[k],st=s.pasif?'pasif':s.state;const stL={online:['online','online'],alert:['alert','alert'],offline:['offline','offline'],pasif:['pasif','passive']}[st]||[st,st];
      return '<div class="srow">'+ic(SENS[k].i,16)+'<div>'+esc(SENS[k].n)+'<small>'+esc(s.loc)+lbl(' · baterai ',' · battery ')+s.bat+'%'+lbl(' · terakhir ',' · last ')+s.last+'</small></div><span class="st '+st+'">'+lbl(stL[0],stL[1])+'</span></div>';}).join('');
    if(S.role==='pengurus')b+='<div class="note" style="margin-top:8px">'+lbl('Simulasi: klik nama sensor di bawah untuk mematikan atau memulihkannya.','Simulation: click a sensor name below to kill or restore it.')+'</div><div class="row" style="flex-wrap:wrap;gap:5px;margin-top:5px">'+Object.keys(h.sens).filter(function(k){return !h.sens[k].pasif;}).map(function(k){return '<button class="btn sm" data-act="togsens" data-id="'+h.id+'" data-k="'+k+'">'+esc(SENS[k].n.split(' ')[0])+' '+(h.sens[k].state==='offline'?'↺':'×')+'</button>';}).join('')+'</div>';
  }else{
    if(!h.sens.cctv)b='<div class="note">'+lbl('Rumah ini tidak punya kamera.','This house has no camera.')+'</div>';
    else if(!p.video)b='<div class="box"><h5>'+ic('eyeoff',13)+' '+lbl('Privasi sejak rancangan','Privacy by design')+'</h5><div class="note">'+lbl('Video dan foto kamera tidak pernah keluar ke satpam, pengurus, atau tetangga. Yang keluar hanya teks alert dari Astra.','Camera video and photos never reach the guard, the committee or the neighbours. Only Astra\u2019s written alert leaves the house.')+'</div></div>';
    else{const inc=S.incs.find(function(i){return i.frameHouse===h.id&&i.frame;});b=inc?'<div class="note">'+lbl('Foto terakhir yang dibaca Astra (','Last photo Astra read (')+inc.id+'):</div><img class="shot" alt="Simulated camera photo" src="'+inc.frame+'">':'<div class="note">'+lbl('Belum ada foto. Kamera memotret hanya ketika ada sinyal mencurigakan.','No photo yet. The camera only shoots when a signal looks suspicious.')+'</div>';}
  }
  setHTML(d,'<div class="dh"><div class="dt"><h3>'+esc(hl(h))+'</h3><button class="btn sm" data-act="closedrawer" aria-label="Tutup">'+ic('x',14)+'</button></div><div class="note">'+lbl('Dilihat sebagai ','Viewing as ')+ROLE[S.role].label+(p.own?lbl(' (rumah sendiri)',' (your own house)'):'')+'</div></div>'+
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
