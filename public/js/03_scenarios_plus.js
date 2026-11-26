/* ===================== SKENARIO TAMBAHAN =====================
   Darurat medis, kunci pintu milik pemilik, gelombang siaga.
   Bergantung pada 01_data.js + 02_engine.js (global).
   ============================================================= */

TYPE.medis={nama:'Darurat medis',ikon:'pulse',verifyAt:2,thr:null,
  opts:[['nyata','Datangi sekarang','danger'],['keluarga','Keluarga sudah menangani','ok']],
  check:['Hubungi ambulans (119) bila perlu','Kabari keluarga / kontak darurat','Catat kejadian untuk arsip (tanpa nama penyakit)'],
  close:'Selesai ditangani'};
STATE_LAB.konfirmasi_penghuni='Menunggu jawaban penghuni';

TYPE.medis.lv={
  1:function(i){const h=H[i.house];setAff(i,h,1,'Darurat medis: menunggu jawaban penghuni');},
  2:function(i){
    const h=H[i.house],lab=hl(h);
    setAff(i,h,2,'Darurat medis: butuh bantuan');
    i.state='menunggu';
    notify(i,'kontak darurat ('+h.darurat.n.split(' (')[0]+')',lab+' butuh bantuan medis. Satpam sedang diarahkan.',[i.house]);
    notify(i,'pos satpam',lab+' butuh bantuan medis');
    const ns=nearHouses(h,22).slice(0,2);
    ns.forEach(function(n){phonePush(i,'tetangga kontak darurat '+hl(n),lab+' butuh bantuan. Bila bisa, bantu satpam.',[n.id]);});
    if(ns.length)ev(i,'aksi','Aturan','Tetangga yang setuju jadi kontak darurat ('+ns.map(function(n){return n.id;}).join(', ')+') diberi tahu');
    ai(i,'dasar','Yang dikirim hanya "'+lab+' butuh bantuan medis", tanpa nama penyakit. Data kesehatan termasuk data pribadi spesifik (UU PDP), jadi tidak disimpan.');
    S.wave.push({x:h.cx,y:h.cy,t:S.t,c:'#B91C1C'});
  }
};

HANDLE.medis=function(inc,o,who,L){
  const h=H[inc.house],lab=hl(h);
  if(o==='keluarga'){ev(inc,'verifikasi',L,'Keluarga sudah menangani');closeInc(inc,'selesai',L);return;}
  ev(inc,'verifikasi',L,'Satpam menuju '+lab);inc.state='ditangani';
  dispatchSatpam(h,function(){
    if(inc.closed)return;
    ev(inc,'tindak','Satpam','Satpam tiba di '+lab);
    if(sensOn(h,'kunci')){h.door='dibuka (satpam di lokasi)';ev(inc,'aksi','Satpam','Kunci pintu '+lab+' dibuka SETELAH satpam tiba dan mengonfirmasi di lokasi');mark('houses','drawer');}
    else ev(inc,'tindak','Satpam','Rumah tanpa kunci pintar: satpam masuk dibantu keluarga/tetangga');
    ai(inc,'saran','Saran untuk satpam: hubungi ambulans (119) bila kondisi perlu. Menelepon tetap keputusan manusia.');
    raise(inc,3);setAff(inc,h,3,'Darurat medis: ditangani satpam');recompute();
  });
};

function startMedis(){
  if(S.med){toast('Simulasi darurat medis sudah berjalan.');return;}
  const h=pickTarget();
  const viaJatuh=!!sensOn(h,'jatuh');
  const inc=openInc('medis',h.id);
  ai(inc,'dasar',hl(h)+'. '+(viaJatuh?'Ada sensor jatuh radar (tanpa kamera).':'Tanpa sensor jatuh: hanya tombol darurat.')+' Kamera dalam rumah tidak dipakai.');
  if(viaJatuh){
    const s=h.sens.jatuh;s.state='alert';s.last=clock();
    ev(inc,'deteksi','Sensor jatuh',hl(h)+': pola orang jatuh, lalu tidak bergerak 20 dtk (radar, tanpa gambar)');
    inc.score=0.6;
    S.med={inc:inc.id,house:h.id,deadline:S.t+30,ask:true};
    inc.state='konfirmasi_penghuni';
    raise(inc,1);
    ev(inc,'verifikasi','Sistem','Rumah bertanya lewat speaker hub & HP penghuni: "Anda baik-baik saja?" (batal dalam 30 dtk)');
    phonePush(inc,'penghuni '+hl(h),'Terdeteksi kemungkinan jatuh. Anda baik-baik saja? Tekan "Saya baik" dalam 30 detik.',[h.id],'baik');
    ai(inc,'korelasi','Sebelum mengganggu orang lain, sistem bertanya dulu ke penghuni. Ini mengurangi alarm palsu (mis. duduk di lantai).');
    incAfter(inc,30,function(){
      if(!S.med||S.med.inc!==inc.id||!S.med.ask)return;
      S.med.ask=false;
      ev(inc,'konfirmasi','Sistem','30 dtk tanpa jawaban penghuni → bantuan dipanggil');
      inc.score=0.85;raise(inc,2);
    });
  }else{
    const s=h.sens.panic;if(s){s.state='alert';s.last=clock();}
    ev(inc,'deteksi','Tombol darurat',hl(h)+': tombol darurat ditekan penghuni');
    ai(inc,'korelasi','Tombol ditekan sengaja → langsung panggil bantuan, tanpa hitung mundur.');
    S.med={inc:inc.id,house:h.id,deadline:S.t,ask:false};
    inc.score=0.9;raise(inc,1);raise(inc,2);
  }
  mark('houses','alerts');
}

/* Penghuni menyatakan aman (dari HP warga atau kontrol simulasi). */
function cancelMed(){
  const m=S.med;if(!m||!m.ask)return;
  const inc=byId(m.inc);if(!inc||inc.closed)return;
  m.ask=false;
  ev(inc,'verifikasi','Penghuni','Penghuni menekan "Saya baik-baik saja"');
  closeInc(inc,'palsu','Penghuni');
}

/* Pemilik mengunci/membuka pintunya sendiri dari HP. Sistem tidak pernah mengunci rumah otomatis. */
function toggleDoor(hid){
  const h=H[hid];if(!h||!h.sens.kunci)return;
  if(S.role!=='pemilik'||S.ownerHouse!==hid){toast('Hanya pemilik rumah yang bisa mengunci/membuka pintunya.');return;}
  const fireHere=active().some(function(i){return i.type==='kebakaran'&&i.house===hid&&i.lvl>=2;});
  const quake=active().some(function(i){return i.type==='gempa'&&i.lvl>=2;});
  if(h.door!=='terkunci'&&(fireHere||quake)){toast('Mengunci diblokir selama kebakaran/gempa (aturan keselamatan).');return;}
  const incId=S.lockSug[hid];const inc=incId?byId(incId):null;
  h.door=h.door==='terkunci'?'tidak terkunci':'terkunci';
  ev(inc,'aksi','Pemilik','Pemilik '+hl(h)+(h.door==='terkunci'?' mengunci':' membuka kunci')+' pintu dari HP');
  if(h.door==='terkunci')delete S.lockSug[hid];
  mark('houses','phone','drawer');
}

/* ===================== WARGA NPC (fiktif) =====================
   Pejalan kaki, pelari di jogging track, pemain basket, anak di taman bermain.
   Saat evakuasi (gempa/banjir Siaga 2+, kebakaran Siaga 3) semua berjalan ke titik kumpul.
   =============================================================== */
/* Warna warga NPC: nada sedang-pekat agar terlihat di atas denah terang. */
const NPC_COL=[[51,65,85],[29,78,216],[15,118,110],[161,98,7],[136,19,55],[109,40,217]];
function npcRoadOf(y){return y>72?ROADS[1]:ROADS[0];}
function npcRoute(from,to){
  const pts=[],ra=npcRoadOf(from.y),rb=npcRoadOf(to.y);
  const sa=ra+(from.y<ra?-3.2:3.2);
  pts.push([from.x,sa]);
  if(ra!==rb){pts.push([58.5,sa],[58.5,rb-3.2]);}
  const sb=rb+(to.y<rb?-3.2:3.2);
  pts.push([to.x,sb],[to.x,to.y]);
  return pts;
}
function npcRoutePark(from,to){return [[to.x,to.y]];}
function npcRandRoad(){const y=pick(ROADS)+(Math.random()<0.5?-3.2:3.2);return {x:6+Math.random()*108,y:y};}
function rin(f){return {x:f.x0+1+Math.random()*(f.x1-f.x0-2),y:f.y0+1+Math.random()*(f.y1-f.y0-2)};}
function npcInit(){
  const n=[],fac=function(t){return FAC.find(function(f){return f.t===t;});};
  for(let i=0;i<4;i++){const p=npcRandRoad();n.push({kind:'jalan',x:p.x,y:p.y,path:null,speed:1.1+Math.random()*0.4});}
  for(let i=0;i<2;i++){const j=JOG[i*2];n.push({kind:'lari',x:j[0],y:j[1],path:null,speed:2.3,jog:i*2});}
  for(let i=0;i<3;i++){const p=rin(fac('basket'));n.push({kind:'basket',x:p.x,y:p.y,path:null,speed:2.6});}
  for(let i=0;i<2;i++){const p=rin(fac('main'));n.push({kind:'anak',x:p.x,y:p.y,path:null,speed:1.4,small:true});}
  n.forEach(function(p,i){p.id=i;p.c=NPC_COL[i%NPC_COL.length];p.mode='normal';p.wait=0;});
  S.npc=n;S.ball={x:110,y:56,z:0,t:0};
}
function npcEvac(){
  return active().some(function(i){return ((i.type==='gempa'||i.type==='banjir')&&i.lvl>=2)||(i.type==='kebakaran'&&i.lvl>=3);});
}
function tickNpc(dt){
  if(!S.npc)return;
  const ev=npcEvac();
  S.npc.forEach(function(p){
    if(ev&&p.mode!=='evac'){p.mode='evac';const to={x:TK.x0+2+Math.random()*(TK.x1-TK.x0-4),y:TK.y0+1.5+Math.random()*(TK.y1-TK.y0-3)};
      const r=npcRoadOf(p.y),side=r-3.2;p.path=[[p.x,side],[58.5,side],[58.5,8.5],[to.x,8.5],[to.x,to.y]];p.base=p.base||p.speed;p.speed=3.4;}
    if(!ev&&p.mode==='evac'){p.mode='normal';p.speed=p.base||p.speed;p.path=null;const back=npcRandRoad();p.path=[[p.x,8.5],[58.5,8.5],[58.5,back.y],[back.x,back.y]];}
    if(!p.path||!p.path.length){
      if(p.wait>0){p.wait-=dt;return;}
      if(p.mode==='evac')return;
      const fac=function(t){return FAC.find(function(f){return f.t===t;});};
      if(p.kind==='jalan'){p.path=npcRoute(p,npcRandRoad());p.wait=1+Math.random()*3;}
      else if(p.kind==='lari'){p.jog=(p.jog+1)%JOG.length;p.path=[JOG[p.jog].slice()];}
      else if(p.kind==='basket'){const q=rin(fac('basket'));p.path=[[q.x,q.y]];p.wait=0.4+Math.random()*1.2;}
      else{const q=rin(fac('main'));p.path=[[q.x,q.y]];p.wait=0.8+Math.random()*2;}
      return;
    }
    let rem=p.speed*dt;
    while(rem>0&&p.path.length){const t=p.path[0],dx=t[0]-p.x,dy=t[1]-p.y,d=Math.hypot(dx,dy);
      if(d<=rem){p.x=t[0];p.y=t[1];rem-=d;p.path.shift();}else{p.x+=dx/d*rem;p.y+=dy/d*rem;rem=0;}}
  });
  // bola basket mengikuti pemain terdekat dan memantul
  const b=S.ball;if(b){b.t+=dt;const pl=S.npc.filter(function(p){return p.kind==='basket'&&p.mode==='normal';});
    if(pl.length){const k=Math.floor(b.t/2.2)%pl.length,o=pl[k];b.x+=(o.x+0.6-b.x)*Math.min(1,dt*3);b.y+=(o.y-b.y)*Math.min(1,dt*3);b.z=Math.abs(Math.sin(b.t*5))*1.4;}else b.z=0;}
}
