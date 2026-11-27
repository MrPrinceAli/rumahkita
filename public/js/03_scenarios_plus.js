/* ===================== SKENARIO TAMBAHAN =====================
   Darurat medis, kunci pintu milik pemilik, gelombang siaga.
   Bergantung pada 01_data.js + 02_engine.js (global).
   ============================================================= */

TYPE.medis={nama:lbl('Darurat medis','Medical emergency'),ikon:'pulse',verifyAt:2,thr:null,
  opts:[['nyata',lbl('Datangi sekarang','Go there now'),'danger'],['keluarga',lbl('Keluarga sudah menangani','Family is handling it'),'ok']],
  check:[lbl('Hubungi ambulans (119) bila perlu','Call an ambulance (119) if needed'),
         lbl('Kabari keluarga atau kontak darurat','Tell the family or the emergency contact'),
         lbl('Catat kejadian untuk arsip, tanpa nama penyakit','File the incident, without naming the condition')],
  close:lbl('Selesai ditangani','Handled')};
STATE_LAB.konfirmasi_penghuni=lbl('Menunggu jawaban penghuni','Waiting for the resident to answer');

TYPE.medis.lv={
  1:function(i){const h=H[i.house];setAff(i,h,1,lbl('Darurat medis: menunggu jawaban penghuni','Medical: waiting for the resident'));},
  2:function(i){
    const h=H[i.house],lab=hl(h);
    setAff(i,h,2,lbl('Darurat medis: butuh bantuan','Medical: needs help'));
    i.state='menunggu';
    notify(i,lbl('kontak darurat (','emergency contact (')+h.darurat.n.split(' (')[0]+')',lab+lbl(' butuh bantuan medis. Satpam sedang diarahkan.',' needs medical help. The guard is on the way.'),[i.house]);
    notify(i,lbl('pos satpam','the guard post'),lab+lbl(' butuh bantuan medis',' needs medical help'));
    const ns=nearHouses(h,22).slice(0,2);
    ns.forEach(function(n){phonePush(i,lbl('tetangga kontak darurat ','neighbour listed as emergency contact ')+hl(n),lab+lbl(' butuh bantuan. Kalau bisa, bantu satpam.',' needs help. If you can, assist the guard.'),[n.id]);});
    if(ns.length)ev(i,'aksi',RUL,lbl('Tetangga yang setuju jadi kontak darurat (','Neighbours who agreed to be emergency contacts (')+ns.map(function(n){return n.id;}).join(', ')+lbl(') diberi tahu',') have been told'));
    ai(i,'dasar',lbl('Yang dikirim hanya "'+lab+' butuh bantuan medis", tanpa nama penyakit. Data kesehatan termasuk data pribadi yang spesifik, jadi tidak disimpan.',
                     'All that goes out is "'+lab+' needs medical help", with no condition named. Health data is specific personal data, so it is not stored.'));
    S.wave.push({x:h.cx,y:h.cy,t:S.t,c:'#B91C1C'});
  }
};

HANDLE.medis=function(inc,o,who,L){
  const h=H[inc.house],lab=hl(h);
  if(o==='keluarga'){ev(inc,'verifikasi',L,lbl('Keluarga sudah menangani','The family is handling it'));closeInc(inc,'selesai',L);return;}
  ev(inc,'verifikasi',L,lbl('Satpam menuju '+lab,'The guard heads to '+lab));inc.state='ditangani';
  dispatchSatpam(h,function(){
    if(inc.closed)return;
    ev(inc,'tindak',SATPAM,lbl('Satpam tiba di '+lab,'Guard arrives at '+lab));
    if(sensOn(h,'kunci')){h.door='dibuka (satpam di lokasi)';ev(inc,'aksi',SATPAM,lbl('Kunci pintu '+lab+' dibuka SETELAH satpam tiba dan mengonfirmasi di lokasi','The door lock at '+lab+' opens ONLY AFTER the guard has arrived and confirmed on site'));mark('houses','drawer');}
    else ev(inc,'tindak',SATPAM,lbl('Rumah tanpa kunci pintar, jadi satpam masuk dibantu keluarga atau tetangga','The house has no smart lock, so the guard gets in with help from family or neighbours'));
    ai(inc,'saran',lbl('Saran untuk satpam: hubungi ambulans (119) kalau kondisinya perlu. Menelepon tetap keputusan manusia.','Advice for the guard: call an ambulance (119) if the condition warrants it. Making the call stays a human decision.'));
    raise(inc,3);setAff(inc,h,3,lbl('Darurat medis: ditangani satpam','Medical: guard is handling it'));recompute();
  });
};

function startMedis(){
  if(S.med){toast(lbl('Simulasi darurat medis sudah berjalan.','The medical emergency simulation is already running.'));return;}
  const h=pickTarget();
  const viaJatuh=!!sensOn(h,'jatuh');
  const inc=openInc('medis',h.id);
  ai(inc,'dasar',hl(h)+'. '+(viaJatuh?lbl('Ada sensor jatuh radar, tanpa kamera.','It has a radar fall sensor, with no camera.'):lbl('Tanpa sensor jatuh, jadi hanya tombol darurat.','No fall sensor, so only the panic button.'))+lbl(' Kamera dalam rumah tidak dipakai.',' No indoor camera is used.'));
  if(viaJatuh){
    const s=h.sens.jatuh;s.state='alert';s.last=clock();
    ev(inc,'deteksi',lbl('Sensor jatuh','Fall sensor'),hl(h)+lbl(': pola orang jatuh, lalu tidak bergerak 20 dtk (radar, tanpa gambar)',': a fall pattern, then no movement for 20 s (radar, no images)'));
    inc.score=0.6;
    S.med={inc:inc.id,house:h.id,deadline:S.t+30,ask:true};
    inc.state='konfirmasi_penghuni';
    raise(inc,1);
    ev(inc,'verifikasi',SYS,lbl('Rumah bertanya lewat speaker hub dan HP penghuni: "Anda baik-baik saja?" Bisa dibatalkan dalam 30 dtk','The house asks through the hub speaker and the resident\u2019s phone: "Are you okay?" It can be cancelled within 30 s'));
    phonePush(inc,lbl('penghuni ','resident of ')+hl(h),lbl('Terdeteksi kemungkinan jatuh. Anda baik-baik saja? Tekan "Saya baik" dalam 30 detik.','A possible fall was detected. Are you okay? Press "I am okay" within 30 seconds.'),[h.id],'baik');
    ai(inc,'korelasi',lbl('Sebelum mengganggu orang lain, sistem bertanya dulu ke penghuni. Ini mengurangi alarm palsu, misalnya orang yang sedang duduk di lantai.','Before disturbing anyone else, the system asks the resident first. That cuts false alarms, such as someone simply sitting on the floor.'));
    incAfter(inc,30,function(){
      if(!S.med||S.med.inc!==inc.id||!S.med.ask)return;
      S.med.ask=false;
      ev(inc,'konfirmasi',SYS,lbl('30 dtk tanpa jawaban penghuni, jadi bantuan dipanggil','30 s with no answer from the resident, so help is called'));
      inc.score=0.85;raise(inc,2);
    });
  }else{
    const s=h.sens.panic;if(s){s.state='alert';s.last=clock();}
    ev(inc,'deteksi',lbl('Tombol darurat','Panic button'),hl(h)+lbl(': tombol darurat ditekan penghuni',': the resident pressed the panic button'));
    ai(inc,'korelasi',lbl('Tombol ditekan sengaja, jadi bantuan langsung dipanggil tanpa hitung mundur.','The button was pressed deliberately, so help is called immediately with no countdown.'));
    S.med={inc:inc.id,house:h.id,deadline:S.t,ask:false};
    inc.score=0.9;raise(inc,1);raise(inc,2);
  }
  mark('houses','alerts');
}

/* Penghuni menyatakan aman, dari HP warga atau kontrol simulasi. */
function cancelMed(){
  const m=S.med;if(!m||!m.ask)return;
  const inc=byId(m.inc);if(!inc||inc.closed)return;
  m.ask=false;
  const P=lbl('Penghuni','Resident');
  ev(inc,'verifikasi',P,lbl('Penghuni menekan "Saya baik-baik saja"','The resident pressed "I am okay"'));
  closeInc(inc,'palsu',P);
}

/* Pemilik mengunci atau membuka pintunya sendiri dari HP. Sistem tidak pernah
   mengunci rumah otomatis. */
function toggleDoor(hid){
  const h=H[hid];if(!h||!h.sens.kunci)return;
  if(S.role!=='pemilik'||S.ownerHouse!==hid){toast(lbl('Hanya pemilik rumah yang bisa mengunci atau membuka pintunya.','Only the homeowner can lock or unlock their own door.'));return;}
  const fireHere=active().some(function(i){return i.type==='kebakaran'&&i.house===hid&&i.lvl>=2;});
  const quake=active().some(function(i){return i.type==='gempa'&&i.lvl>=2;});
  if(h.door!=='terkunci'&&(fireHere||quake)){toast(lbl('Mengunci diblokir selama kebakaran atau gempa, sesuai aturan keselamatan.','Locking is blocked during a fire or an earthquake, under the safety rule.'));return;}
  const incId=S.lockSug[hid];const inc=incId?byId(incId):null;
  h.door=h.door==='terkunci'?'tidak terkunci':'terkunci';
  ev(inc,'aksi',PEMILIK,lbl('Pemilik '+hl(h)+(h.door==='terkunci'?' mengunci':' membuka kunci')+' pintu dari HP','The owner of '+hl(h)+(h.door==='terkunci'?' locked':' unlocked')+' the door from their phone'));
  if(h.door==='terkunci')delete S.lockSug[hid];
  mark('houses','phone','drawer');
}

/* ===================== WARGA NPC (fiktif) =====================
   Pejalan kaki, pelari di jogging track, pemain basket, anak di taman bermain.
   Saat evakuasi (gempa/banjir Siaga 2+, kebakaran Siaga 3) semua berjalan ke titik kumpul.
   =============================================================== */
/* Warna warga NPC: nada sedang-pekat agar terlihat di atas denah terang. */
const NPC_COL=[[51,65,85],[29,78,216],[15,118,110],[161,98,7],[136,19,55],[109,40,217]];
function npcRoadOf(y){return nearRoad(y);}
/* Pejalan kaki berjalan di TROTOAR (6,1 m dari sumbu jalan), bukan di tengah
   aspal seperti sebelumnya (3,2 m). Aspal berhenti di 5,0 m, jadi angka lama
   membuat warga berjalan di jalur mobil — kejanggalan yang langsung terlihat
   begitu kamera turun ke ketinggian mata. */
const TROTOAR=6.1;
/* Trotoar boulevard: aspalnya x=55..65, jadi pejalan kaki ada di 53,6 (barat)
   atau 66,0 (timur) — bukan di 56,4/63,6 yang masih badan jalan. */
function bvX(x){return x<60?53.6:66.0;}
function npcRoute(from,to){
  const pts=[],ra=npcRoadOf(from.y),rb=npcRoadOf(to.y);
  const sa=ra+(from.y<ra?-TROTOAR:TROTOAR);
  pts.push([from.x,sa]);
  /* pindah jalan lewat trotoar boulevard, bukan memotong median */
  if(ra!==rb){const bx=bvX(from.x);pts.push([bx,sa],[bx,rb+(rb>ra?-TROTOAR:TROTOAR)]);}
  const sb=rb+(to.y<rb?-TROTOAR:TROTOAR);
  /* Menyusuri trotoar DULU sampai di bawah tujuan, baru menyeberang tegak
     lurus. Tanpa titik perantara ini, satu ruas lurus dari sisi utara ke
     sisi selatan membuat warga berjalan menyerong sepanjang badan jalan —
     37% sampel posisi mereka ada di atas aspal saat diukur. */
  const sa2=rb+(from.y<rb?-TROTOAR:TROTOAR);
  pts.push([to.x,sa2]);
  if(Math.abs(sa2-sb)>0.1)pts.push([to.x,sb]);
  pts.push([to.x,to.y]);
  return pts;
}
function npcRoutePark(from,to){return [[to.x,to.y]];}
function npcRandRoad(){const y=pick(ROADS)+(Math.random()<0.5?-TROTOAR:TROTOAR);return {x:6+Math.random()*108,y:y};}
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
      const r=npcRoadOf(p.y),side=r+(p.y<r?-TROTOAR:TROTOAR),bx=bvX(p.x);
      p.path=[[p.x,side],[bx,side],[bx,gy(9)],[to.x,gy(9)],[to.x,to.y]];p.base=p.base||p.speed;p.speed=3.4;}
    if(!ev&&p.mode==='evac'){p.mode='normal';p.speed=p.base||p.speed;p.path=null;const back=npcRandRoad();
      const bx=bvX(back.x);p.path=[[p.x,gy(9)],[bx,gy(9)],[bx,back.y],[back.x,back.y]];}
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
