/* ===================== MESIN SIMULASI ===================== */
let S,H,HL;
const Q=[];
const dirty=new Set();
function mark(){for(let i=0;i<arguments.length;i++)dirty.add(arguments[i]);}
const clamp=function(v,a,b){return Math.max(a,Math.min(b,v));};
const pad=function(n){return String(n).padStart(2,'0');};
function clock(t){const s=(21*3600+47*60+Math.floor(t==null?S.t:t))%86400;return pad(Math.floor(s/3600))+':'+pad(Math.floor(s%3600/60))+':'+pad(s%60);}
function dur(sec){sec=Math.max(0,Math.round(sec));return Math.floor(sec/60)+':'+pad(sec%60);}
function pick(a){return a[Math.floor(Math.random()*a.length)];}

function bmkgSrc(k){return typeof BMKG!=='undefined'?BMKG.src(k||'cuaca'):'Data cuaca (contoh)';}
function bmkgTag(k){return typeof BMKG!=='undefined'?BMKG.tag(k||'cuaca'):'DATA FIKTIF';}
function bmkgQuake(){return typeof BMKG!=='undefined'?BMKG.quake():{mag:'5,4',wilayah:'contoh',dalam:'10 km'};}
/* Warna status untuk TEMA TERANG. `c` dipakai sebagai warna teks di atas
   latar putih, jadi semuanya dipilih dengan kontras >= 4.5:1 (WCAG AA).
   `rgb` dipakai di peta canvas (cincin & sirine, sering dengan alpha rendah),
   `roof` adalah warna atap rumah pada peta — sengaja pastel agar denah tetap
   terbaca dan statusnya tetap kelihatan. */
const SC=[
 {n:lbl('AMAN','SAFE'),c:'#0F766E',rgb:[15,118,110],roof:[153,214,205]},
 {n:lbl('WASPADA','WATCH'),c:'#B45309',rgb:[180,83,9],roof:[250,214,150]},
 {n:lbl('SIAGA','ALERT'),c:'#C2410C',rgb:[194,65,12],roof:[253,190,152]},
 {n:lbl('DARURAT','EMERGENCY'),c:'#B91C1C',rgb:[185,28,28],roof:[250,165,165]}
];

function defaultSOP(){return {
 1:{ambang:0.40,aksi:{pos:true,lampu:false,tahan:false,kunci:false,tetangga:false,pengurus:false,pemilik:true,saranPolisi:false}},
 2:{ambang:0.70,aksi:{pos:true,lampu:true,tahan:true,kunci:false,tetangga:true,pengurus:true,pemilik:true,saranPolisi:false}},
 3:{ambang:null,aksi:{pos:true,lampu:true,tahan:true,kunci:true,tetangga:true,pengurus:true,pemilik:true,saranPolisi:true}}
};}
const SOPLAB={pos:lbl('Alert ke pos satpam','Alert to the guard post'),lampu:lbl('Lampu halaman & sirine rumah target','Yard lights & siren at the target house'),tahan:lbl('Palang gerbang menahan kendaraan keluar','Gate barrier holds vehicles from leaving'),kunci:lbl('Kunci gerbang perimeter cluster','Lock the cluster perimeter gate'),tetangga:lbl('Tetangga terdekat → waspada','Nearest neighbours set to watch'),pengurus:lbl('Notifikasi ke pengurus','Notify the committee'),pemilik:lbl('Notifikasi ke pemilik','Notify the owner'),saranPolisi:lbl('Saran ke satpam: hubungi polisi','Suggest to the guard: call the police')};

function buildHouses(){
  const r=rng(2026);H={};
  HL=HD.map(function(d){
    const h=Object.assign({},d,{lvl:0,note:'',warn:false,power:true,siren:false,lamp:false,fire:false,fld:0,roll:null,kosong:false,camIn:false,sens:{},door:'tidak terkunci'});
    PAKET[h.paket].s.forEach(function(k){
      h.sens[k]={k:k,state:'online',bat:70+Math.floor(r()*29),loc:SLOC[k],last:'—',pasif:false};
    });
    if(h.sens.kunci)h.door=r()<0.5?'terkunci':'tidak terkunci';else h.door='manual';
    H[h.id]=h;return h;
  });
}
function mkSatpam(){return {x:68.2,y:6.5,path:null,idx:0,speed:2.4,cb:null};}
function initState(){
  const prev=S;
  Q.length=0;dirty.clear();
  buildHouses();
  S={t:0,speed:1,running:true,
     role:prev?prev.role:'satpam',ownerHouse:prev?prev.ownerHouse:'A3',
     net:true,pending:[],sop:defaultSOP(),
     delay:prev?prev.delay:{ai:3,verif:30,tempuh:25,lepas:120,gempa:3},
     incs:[],logs:[],access:[],seq:0,
     gate:'terbuka',gateWhy:'',gateSince:0,gateManual:null,safetyNoted:null,
     intr:null,sp:mkSatpam(),flood:null,quake:null,petir:null,rain:0,flash:0,bolt:null,shake:0,
     sel:null,rainP:0,logFilter:prev?prev.logFilter:'semua',
     drawer:{open:false,id:null,tab:'ringkas'},
     metrics:{total:0,fa:[],ditahan:0,palsu:0,butuh:0,eskalasi:0,tertunda:0,miss:0},
     phone:[],lockSug:{},med:null,wave:[],
     target:prev?prev.target:'A3',toast:null};
  if(typeof npcInit==='function')npcInit();
}

/* ---------- penjadwal ---------- */
function after(delay,fn,incId){Q.push({at:S.t+delay,fn:fn,inc:incId||null});Q.sort(function(a,b){return a.at-b.at;});}
function incAfter(inc,delay,fn){after(delay,function(){if(!inc.closed)fn();},inc.id);}
function toast(msg){S.toast={msg:msg,until:S.t+4,real:performance.now()+3500};mark('toast');}

/* ---------- insiden ---------- */
const TYPE={
 maling:{nama:lbl('Dugaan pencurian','Suspected burglary'),ikon:'user',verifyAt:1,thr:null,
   opts:[['nyata',lbl('Ancaman nyata','Real threat'),'danger'],['cek',lbl('Cek lapangan dulu','Check on site first'),''],['palsu',lbl('Alarm palsu','False alarm'),'ok']],
   check:[lbl('Hubungi polisi (110). Keputusan menelepon tetap di tangan manusia','Call the police (110). The decision to call stays with a person'),lbl('Beri tahu pemilik rumah & pengurus','Tell the homeowner and the committee'),lbl('Catat laporan kejadian untuk arsip','File the incident report')],close:lbl('Selesai ditangani','Handled')},
 kebakaran:{nama:lbl('Dugaan kebakaran','Suspected fire'),ikon:'flame',verifyAt:1,thr:{1:0.40,2:0.70},
   opts:[['nyata',lbl('Api nyata → hubungi damkar','Real fire → call the fire brigade'),'danger'],['palsu',lbl('Alarm palsu (mis. asap masak)','False alarm, e.g. cooking smoke'),'ok']],
   check:[lbl('Hubungi damkar (113)','Call the fire brigade (113)'),lbl('Hubungi ambulans (118/119) bila ada korban','Call an ambulance (118/119) if anyone is hurt'),lbl('Arahkan penghuni sekitar ke titik kumpul','Direct nearby residents to the assembly point')],close:lbl('Api padam / selesai','Fire out / done')},
 banjir:{nama:lbl('Potensi banjir','Possible flooding'),ikon:'water',verifyAt:2,
   opts:[['kirim',lbl('Kirim peringatan evakuasi','Send the evacuation warning'),'danger'],['pantau',lbl('Tahan & pantau','Hold and monitor'),'']],
   check:[lbl('Arahkan warga ke lantai atas / titik kumpul','Move residents upstairs or to the assembly point'),lbl('Dahulukan rumah dengan penghuni butuh bantuan','Prioritise houses with residents who need help'),lbl('Hubungi BPBD / damkar bila air terus naik','Call the disaster agency or fire brigade if the water keeps rising')],close:lbl('Air surut / selesai','Water receded / done')},
 gempa:{nama:lbl('Guncangan terdeteksi','Shaking detected'),ikon:'vib',verifyAt:2,
   opts:[['nyata',lbl('Gempa nyata → titik kumpul','Real quake → assembly point'),'danger'],['palsu',lbl('Bukan gempa','Not a quake'),'ok']],
   check:[lbl('Arahkan warga ke titik kumpul','Direct residents to the assembly point'),lbl('Cek manual rumah yang belum menjawab','Check unanswered houses in person'),lbl('Periksa kerusakan sebelum warga masuk kembali','Inspect for damage before anyone goes back inside')],close:lbl('Selesai','Done')},
 petir:{nama:lbl('Cuaca ekstrem (badai petir)','Severe weather (thunderstorm)'),ikon:'bolt',verifyAt:99,check:[],close:lbl('Selesai','Done')},
 sensor:{nama:lbl('Perangkat offline','Device offline'),ikon:'alert',verifyAt:99,check:[lbl('Jadwalkan teknisi / cek baterai','Schedule a technician or check the battery'),lbl('Patroli manual di zona yang tidak terpantau','Patrol the unmonitored zone on foot')],close:lbl('Sensor sudah dipulihkan','Sensor restored')},
 palsu:{nama:lbl('Alarm palsu (ditahan sistem)','False alarm (held by the system)'),ikon:'shield',verifyAt:1,thr:null,check:[],close:lbl('Selesai','Done')}
};
const STATE_LAB={analisis:lbl('Dianalisis AI','Being analysed by AI'),menunggu:lbl('Menunggu verifikasi','Waiting for verification'),cek_lapangan:lbl('Satpam cek lapangan','Guard checking on site'),ditangani:lbl('Sedang ditangani','Being handled'),dipantau:lbl('Dipantau','Monitoring'),tanpa_respon:lbl('Tanpa respons manusia','No human response'),menunggu_teknisi:lbl('Menunggu teknisi','Waiting for a technician'),mereda:lbl('Mereda','Subsiding')};
const RES={selesai:lbl('Ditutup: selesai ditangani','Closed: handled'),palsu:lbl('Ditutup: alarm palsu','Closed: false alarm'),ditahan:lbl('Ditutup otomatis: skor di bawah ambang, manusia tidak perlu diganggu','Closed automatically: score below threshold, nobody needed to be disturbed'),dicatat:lbl('Ditutup: hanya dicatat (skor di bawah ambang)','Closed: logged only, score below threshold'),tanpa_respon:lbl('Ditutup: tidak ada respons manusia (status dipertahankan)','Closed: no human responded, status kept'),tidak_terdeteksi:lbl('Ditutup: kejadian TIDAK terdeteksi sistem (titik buta)','Closed: the system did NOT detect this event (blind spot)'),reda:lbl('Ditutup: kondisi mereda','Closed: conditions subsided')};

function byId(id){return S.incs.find(function(i){return i.id===id;});}
function active(){return S.incs.filter(function(i){return !i.closed;});}
function openInc(type,hid,o){
  const inc=Object.assign({id:'INC-'+String(++S.seq).padStart(3,'0'),type:type,house:hid||null,start:S.t,lvl:0,score:0,state:'analisis',closed:false,ai:[],aff:{},verify:null,round:0,
    t:{},chk:TYPE[type].check.map(function(t){return {t:t,done:false};}),forceOpen:false,gateWant:null,firstAction:null,did:{},needHuman:false,verifyAsked:false,cut:[]},o||{});
  S.incs.unshift(inc);S.sel=inc.id;S.metrics.total++;
  mark('alerts','timeline','ai','sop','metrics','houses');
  if(inc.house&&typeof focusHouse==='function')focusHouse(H[inc.house]);
  return inc;
}
function ev(inc,phase,who,text){
  S.logs.unshift({t:S.t,inc:inc?inc.id:null,phase:phase,who:who,text:text});
  if(S.logs.length>400)S.logs.length=400;
  if(inc){if(inc.t[phase]==null)inc.t[phase]=S.t;if(phase==='aksi'&&inc.firstAction==null)inc.firstAction=S.t-inc.start;}
  mark('timeline','alerts');
}
function ai(inc,kind,text){inc.ai.push({kind:kind,text:text,t:S.t,rule:!S.net});mark('ai');}
function phonePush(inc,who,text,houses,act){
  S.phone.unshift({t:S.t,inc:inc?inc.id:null,who:who,text:text,houses:houses||null,act:act||null,sent:S.net});
  if(S.phone.length>120)S.phone.length=120;mark('phone');
  if(S.net&&typeof liveNotify==='function')liveNotify(who,text);
}
function notify(inc,who,text,houses){
  phonePush(inc,who,text,houses||(inc&&inc.house&&/pemilik/.test(who)?[inc.house]:null));
  if(S.net){ev(inc,'aksi','Sistem','Notifikasi ke '+who+': '+text);}
  else{S.pending.push({inc:inc.id,who:who,text:text});S.metrics.tertunda++;
    ev(inc,'aksi','Sistem','Notifikasi ke '+who+' TERTUNDA (internet putus). Satpam diminta menelepon manual.');
    ai(inc,'dasar','Internet putus: notifikasi ke HP mengantre, terkirim saat tersambung. Aturan baku & alarm lokal tetap jalan.');}
}
function nearHouses(h,R){return HL.filter(function(n){return n!==h&&Math.hypot(n.cx-h.cx,n.cy-h.cy)<=(R||20);});}
function sensOn(h,k){const s=h.sens[k];return (s&&s.state!=='offline'&&!s.pasif)?s:null;}
function onlineList(h){return Object.keys(h.sens).filter(function(k){return sensOn(h,k);}).map(function(k){return SENS[k].n.toLowerCase();}).join(', ');}

function recompute(){
  HL.forEach(function(h){
    let l=0,note='';
    S.incs.forEach(function(inc){if(inc.closed)return;const a=inc.aff[h.id];if(a&&a.lvl>l){l=a.lvl;note=a.note||'';}});
    h.lvl=l;h.note=note;
  });
  mark('houses','alerts');
}
function setAff(inc,h,lvl,note,force){const a=inc.aff[h.id];if(force||!a||lvl>a.lvl)inc.aff[h.id]={lvl:lvl,note:note};}

/* skor & evaluasi */
function evidence(inc,w,text,kind){
  const h=inc.house?H[inc.house]:null;
  if(!inc.ctx&&h&&h.kosong){inc.ctx=true;w+=0.05;text+=' + konteks rumah ditinggal (+0.05)';ai(inc,'konteks','Penghuni sedang pergi (mode rumah kosong aktif): sinyal dianggap lebih mencurigakan.');}
  inc.score=Math.min(0.99,+(inc.score+w).toFixed(2));
  ai(inc,kind||'sinyal',text+' → skor '+inc.score.toFixed(2));
  ev(inc,'konfirmasi','AI','Skor risiko '+inc.score.toFixed(2)+': '+text);
  evaluate(inc);
}
function thr(inc){if(inc.type==='maling'||inc.type==='palsu')return {1:S.sop[1].ambang,2:S.sop[2].ambang};return TYPE[inc.type].thr;}
function evaluate(inc){
  const t=thr(inc);if(!t)return;
  const e=1e-9;
  if(inc.score+e>=t[2]&&inc.lvl<2){ai(inc,'skor','Skor '+inc.score.toFixed(2)+' ≥ ambang Siaga 2 ('+t[2].toFixed(2)+') → jalankan aturan Siaga 2.');raise(inc,2);}
  else if(inc.score+e>=t[1]&&inc.lvl<1){ai(inc,'skor','Skor '+inc.score.toFixed(2)+' ≥ ambang Waspada ('+t[1].toFixed(2)+') → kirim alert ke manusia.');raise(inc,1);}
  else if(inc.lvl===0){ai(inc,'skor','Skor '+inc.score.toFixed(2)+' < ambang Waspada ('+t[1].toFixed(2)+') → hanya dicatat, belum mengganggu manusia.');}
}
function raise(inc,lvl){
  if(lvl<=inc.lvl||inc.closed)return;
  const prev=inc.lvl;inc.lvl=lvl;
  const lv=TYPE[inc.type].lv||{};
  for(let l=prev+1;l<=lvl;l++){ev(inc,'konfirmasi','AI','Status insiden naik ke Siaga '+l);if(lv[l])lv[l](inc);}
  if(!inc.verifyAsked&&lvl>=TYPE[inc.type].verifyAt){inc.verifyAsked=true;requestVerify(inc,'satpam');}
  else if(inc.state==='dipantau'&&prev>0){requestVerify(inc,'satpam');}
  recompute();applyGate();mark('alerts','ai','sop');
}

/* aksi SOP (maling) */
function did(inc,k){if(inc.did[k])return true;inc.did[k]=1;return false;}
function applyActions(inc,lvl){
  const a=S.sop[lvl].aksi,h=H[inc.house],lab=hl(h);
  if(a.pos&&!did(inc,'pos'))ev(inc,'aksi','Aturan','Alert Siaga '+lvl+' dikirim ke pos satpam ('+lab+')');
  if(a.lampu&&!did(inc,'lampu')){h.siren=true;h.lamp=true;ev(inc,'aksi','Aturan','Lampu halaman & sirine '+lab+' menyala. Kejadian tampak jelas bagi sekitar');}
  if(a.tahan&&!did(inc,'tahan')){inc.gateWant='ditahan';ev(inc,'aksi','Aturan','Palang gerbang menahan kendaraan keluar sampai diperiksa satpam');}
  if(a.kunci&&!did(inc,'kunci')){inc.gateWant='terkunci';S.gateManual=null;ev(inc,'aksi','Aturan','Gerbang perimeter dikunci. Pintu rumah warga TIDAK dikunci otomatis');ai(inc,'dasar','Kunci hanya di perimeter (gerbang cluster), bukan pintu rumah. Lepas otomatis setelah '+S.delay.lepas+' dtk agar warga tidak terkurung.');}
  if(a.tetangga&&!did(inc,'tetangga')){const ns=nearHouses(h,20);ns.forEach(function(n){setAff(inc,n,1,'Tetangga ('+lab+') ada kejadian: waspada');});ev(inc,'aksi','Aturan','Tetangga terdekat ('+ns.map(function(n){return n.id;}).join(', ')+') diberi status WASPADA');
    const lk=ns.filter(function(n){return n.sens.kunci&&n.door!=='terkunci';});
    lk.forEach(function(n){S.lockSug[n.id]=inc.id;phonePush(inc,'pemilik '+hl(n),'Ada kejadian di sekitar rumah Anda. Kunci pintu sekarang?',[n.id],'kunci');});
    if(lk.length)ev(inc,'aksi','Sistem','Saran "kunci pintu?" dikirim ke HP pemilik '+lk.map(function(n){return n.id;}).join(', ')+'. Mengunci tetap keputusan pemilik');
    nearHouses(h,32).forEach(function(n){if(n.lamp===false)n.lampN=true;});
    S.wave.push({x:h.cx,y:h.cy,t:S.t,c:'#B45309'});}
  if(a.pengurus&&!did(inc,'pengurus'))notify(inc,'pengurus',lab+' status Siaga '+lvl);
  if(a.pemilik&&!did(inc,'pemilik'))notify(inc,'pemilik '+lab,'ada kejadian di rumah Anda, harap konfirmasi');
  if(a.saranPolisi&&!did(inc,'polisi')){ai(inc,'saran','Saran untuk satpam: hubungi polisi (110). Menelepon tetap keputusan manusia.');ev(inc,'aksi','Sistem','Saran ke satpam: hubungi polisi (110) setelah verifikasi');}
}
TYPE.maling.lv={1:function(i){applyActions(i,1);setAff(i,H[i.house],1,'Dugaan pencurian');},2:function(i){applyActions(i,2);setAff(i,H[i.house],2,'Siaga 2: dugaan pencurian');},3:function(i){applyActions(i,3);setAff(i,H[i.house],3,'DARURAT: ancaman dikonfirmasi');}};
TYPE.palsu.lv=TYPE.maling.lv;

/* verifikasi manusia + eskalasi */
function requestVerify(inc,role){
  inc.round++;const round=inc.round;
  inc.verify={role:role,round:round,deadline:S.t+S.delay.verif,done:false};
  inc.state='menunggu';
  if(!inc.needHuman){inc.needHuman=true;S.metrics.butuh++;}
  ev(inc,'verifikasi','Sistem',role==='pemilik'?'Pemilik diminta konfirmasi (batas '+S.delay.verif+' dtk)':'Menunggu verifikasi '+ROLE[role].short+' (batas '+S.delay.verif+' dtk)');
  incAfter(inc,S.delay.verif,function(){if(inc.verify&&inc.verify.round===round&&!inc.verify.done)escalate(inc);});
  mark('alerts');
}
function escalate(inc){
  const cur=inc.verify.role;S.metrics.eskalasi++;
  if(cur==='satpam'){ev(inc,'verifikasi','Sistem','Satpam belum merespons → eskalasi ke Pengurus');ai(inc,'dasar','Tidak ada respons satpam dalam batas waktu → naik ke pengurus. Sistem tidak menambah aksi berisiko sendiri.');requestVerify(inc,'pengurus');}
  else if(cur==='pengurus'){ev(inc,'verifikasi','Sistem','Pengurus belum merespons → pemilik rumah diberi tahu');notify(inc,'pemilik '+(inc.house?hl(H[inc.house]):'cluster'),'belum ada petugas yang merespons, mohon cek langsung');requestVerify(inc,'pemilik');}
  else{inc.verify.done=true;inc.state='tanpa_respon';
    ev(inc,'verifikasi','Sistem','Tidak ada respons manusia sama sekali. Status dipertahankan; saran: satpam telepon manual');
    ai(inc,'tidak','Sistem TIDAK mengambil keputusan berisiko (kunci penuh / panggil polisi) tanpa manusia.');
    incAfter(inc,60,function(){closeInc(inc,'tanpa_respon');});}
  mark('alerts','ai');
}
function canVerify(inc,role){
  if(!inc||inc.closed||!inc.verify||inc.verify.done)return false;
  if(role==='pengurus')return true;
  if(role==='satpam')return inc.verify.role==='satpam';
  if(role==='pemilik')return inc.house===S.ownerHouse&&(inc.type==='maling'||inc.type==='kebakaran');
  return false;
}
function doVerify(id,o){
  const inc=byId(id);if(!inc||!canVerify(inc,S.role))return;
  inc.verify.done=true;const L=ROLE[S.role].short;
  HANDLE[inc.type](inc,o,S.role,L);
  mark('alerts','ai','sop','timeline');
}
function nearSatpam(h){const f=frontPt(h);return Math.hypot(S.sp.x-f[0],S.sp.y-f[1])<6;}
function routeTo(h){const f=frontPt(h),ry=h.road;const pts=[];if(S.sp.y>8&&Math.abs(S.sp.y-ry)>3){const cy=S.sp.y>72?102:42;pts.push([S.sp.x,cy],[60,cy]);}pts.push([60,ry],[f[0],ry],f);return pts;}
function pathLen(p0,pts){let L=0,x=p0.x,y=p0.y;pts.forEach(function(p){L+=Math.hypot(p[0]-x,p[1]-y);x=p[0];y=p[1];});return L;}
function dispatchSatpam(h,cb){
  if(nearSatpam(h)){if(cb)after(1,cb);return;}
  const pts=routeTo(h);const L=pathLen(S.sp,pts);
  moveTo(S.sp,pts,Math.max(1.2,L/S.delay.tempuh),cb);
}
function moveTo(m,pts,speed,cb){m.path=pts.slice();m.idx=0;m.speed=speed;m.cb=cb||null;}
function stepMover(m,dt){
  if(!m||!m.path)return;
  let rem=m.speed*dt;
  while(rem>0&&m.path){
    const p=m.path[m.idx];const dx=p[0]-m.x,dy=p[1]-m.y,d=Math.hypot(dx,dy);
    if(d<=rem){m.x=p[0];m.y=p[1];rem-=d;m.idx++;if(m.idx>=m.path.length){m.path=null;const cb=m.cb;m.cb=null;if(cb)cb();}}
    else{m.x+=dx/d*rem;m.y+=dy/d*rem;rem=0;}
  }
}

const HANDLE={
 maling:function(inc,o,who,L){
   const h=H[inc.house],lab=hl(h);
   if(who==='pemilik'){ev(inc,'verifikasi','Pemilik','Pemilik menyatakan: "Saya aman, itu bukan ancaman"');closeInc(inc,'palsu','Pemilik');return;}
   if(o==='palsu'){ev(inc,'verifikasi',L,'Dinyatakan alarm palsu');closeInc(inc,'palsu',L);}
   else if(o==='cek'){ev(inc,'verifikasi',L,'Cek lapangan dulu: satpam menuju '+lab);inc.state='cek_lapangan';
     dispatchSatpam(h,function(){if(inc.closed)return;
       ev(inc,'tindak','Satpam','Satpam tiba di '+lab+': jendela belakang terbuka paksa, ada jejak di halaman belakang (skrip simulasi)');
       ai(inc,'korelasi','Laporan lapangan cocok dengan sinyal sensor → dugaan makin kuat. Meminta keputusan satpam lagi.');
       requestVerify(inc,'satpam');});}
   else{ev(inc,'verifikasi',L,'Ancaman dikonfirmasi');inc.state='ditangani';raise(inc,3);
     if(!nearSatpam(h))dispatchSatpam(h,function(){if(inc.closed)return;ev(inc,'tindak','Satpam','Satpam tiba di '+lab+'. Area diamankan (skrip simulasi)');if(S.intr&&S.intr.inc===inc.id){S.intr.moving=false;S.intr.cornered=true;}});
     else ev(inc,'tindak','Satpam','Satpam sudah berada di lokasi');}
 },
 kebakaran:function(inc,o,who,L){
   const h=H[inc.house],lab=hl(h);
   if(who==='pemilik'){ev(inc,'verifikasi','Pemilik','Pemilik menyatakan: "Hanya asap masak, saya aman"');closeInc(inc,'palsu','Pemilik');return;}
   if(o==='palsu'){ev(inc,'verifikasi',L,'Dinyatakan alarm palsu (bukan api)');closeInc(inc,'palsu',L);}
   else{ev(inc,'verifikasi',L,'Api dikonfirmasi: satpam menghubungi damkar (113)');inc.state='ditangani';raise(inc,3);
     dispatchSatpam(h,function(){if(inc.closed)return;ev(inc,'tindak','Satpam','Satpam tiba di '+lab+', memandu penghuni ke titik kumpul');});}
 },
 banjir:function(inc,o,who,L){
   if(o==='kirim'){ev(inc,'verifikasi',L,'Peringatan evakuasi disetujui');inc.state='ditangani';inc.warned=true;
     const ns=HL.filter(function(h){return inc.aff[h.id]&&inc.aff[h.id].lvl>=1;});
     notify(inc,'pemilik '+ns.map(function(h){return h.id;}).join(', '),'air mendekat, siapkan evakuasi ke titik kumpul');
     const ev2=HL.filter(function(h){return h.evak;}).map(function(h){return h.id;});
     ai(inc,'saran','Rumah dengan penghuni butuh bantuan evakuasi: '+ev2.join(', ')+' (info ini hanya tampil bagi satpam selama insiden aktif).');
     ev(inc,'tindak','Sistem','Daftar rumah butuh bantuan evakuasi ditampilkan ke satpam');}
   else{ev(inc,'verifikasi',L,'Ditahan: dipantau dulu');inc.state='dipantau';ai(inc,'dasar','Dipantau. Jika level naik, sistem meminta verifikasi lagi.');}
 },
 gempa:function(inc,o,who,L){
   if(o==='palsu'){ev(inc,'verifikasi',L,'Dinyatakan bukan gempa');closeInc(inc,'palsu',L);}
   else{ev(inc,'verifikasi',L,'Gempa dikonfirmasi: prosedur titik kumpul dimulai');inc.state='ditangani';raise(inc,3);}
 },
 petir:function(){},sensor:function(){},palsu:function(){}
};

function closeInc(inc,result,who){
  if(inc.closed)return;
  inc.closed=true;inc.result=result;inc.end=S.t;inc.state=result;
  if(inc.firstAction!=null)S.metrics.fa.push(inc.firstAction);
  if(result==='ditahan'||result==='dicatat')S.metrics.ditahan++;
  if(result==='palsu')S.metrics.palsu++;
  if(result==='tidak_terdeteksi')S.metrics.miss++;
  const summary=S.net?('Ringkasan AI: '+TYPE[inc.type].nama+(inc.house?' di '+hl(H[inc.house]):' (tingkat cluster)')+', durasi '+dur(S.t-inc.start)+', skor puncak '+inc.score.toFixed(2)+'.'):'Ringkasan AI tidak tersedia (internet putus). Gunakan linimasa.';
  ev(inc,'selesai',who||'Sistem',RES[result]||'Ditutup');
  ai(inc,'ringkas',summary);
  if(typeof aiSummary==='function')aiSummary(inc);
  if(inc.type==='medis')S.med=null;
  Object.keys(S.lockSug).forEach(function(k){if(S.lockSug[k]===inc.id)delete S.lockSug[k];});
  if(inc.house){const h=H[inc.house];h.siren=false;h.lamp=false;h.fire=false;}
  if(inc.cluster)HL.forEach(function(h){h.siren=false;});
  inc.cut.forEach(function(h){if(!h.power){h.power=true;ev(inc,'aksi','Sistem','Listrik '+hl(h)+' dipulihkan (relay ditutup, dikonfirmasi pengurus: simulasi)');}});
  if(S.intr&&S.intr.inc===inc.id)S.intr=null;
  if(inc.type==='banjir')S.flood=null;
  if(inc.type==='gempa'){S.quake=null;S.shake=0;HL.forEach(function(h){h.roll=null;});}
  if(inc.type==='petir'){S.petir=null;}
  HL.forEach(function(h){Object.keys(h.sens).forEach(function(k){const s=h.sens[k];if(s.state==='alert'&&(!inc.house||h.id===inc.house||active().length===0||inc.cluster))s.state='online';});});
  for(let i=Q.length-1;i>=0;i--)if(Q[i].inc===inc.id)Q.splice(i,1);
  if(inc.house&&inc.type!=='sensor'&&!S.sp.path&&Math.hypot(S.sp.x-68.2,S.sp.y-6.5)>2){const cy=S.sp.y>72?102:42;moveTo(S.sp,[[S.sp.x,cy],[60,cy],[60,6],[68.2,6.5]],4,null);}
  recompute();applyGate();mark('alerts','timeline','ai','sop','metrics','houses');
}

/* ---------- gerbang ---------- */
function applyGate(){
  const act=active(),rk={terbuka:0,ditahan:1,terkunci:2};
  if(!act.some(function(i){return i.gateWant;}))S.gateManual=null;
  let want='terbuka',why='';
  act.forEach(function(i){if(i.gateWant&&rk[i.gateWant]>rk[want]){want=i.gateWant;why=TYPE[i.type].nama+' '+(i.house?i.house:'cluster');}});
  const fo=act.find(function(i){return i.forceOpen;});
  if(fo&&want!=='terbuka'){
    if(S.safetyNoted!==fo.id){S.safetyNoted=fo.id;ev(fo,'aksi','Aturan','Aturan keselamatan menang: gerbang TETAP DIBUKA karena '+TYPE[fo.type].nama.toLowerCase()+'. Kunci dari insiden lain ditunda');ai(fo,'dasar','Prioritas: keselamatan jiwa > keamanan properti. Kunci gerbang ditunda selama jalur evakuasi dibutuhkan.');}
    want='terbuka';why='Aturan keselamatan';
  }
  if(S.gateManual==='terbuka'&&want!=='terbuka'){want='terbuka';why='Dibuka manual / batas waktu kunci habis';}
  if(want!==S.gate){S.gate=want;S.gateSince=S.t;S.gateWhy=why;mark('gate','houses');}
}
function tickGate(){
  if(S.gate==='terkunci'&&S.t-S.gateSince>=S.delay.lepas){
    const inc=act1(function(i){return i.gateWant==='terkunci';});
    S.gateManual='terbuka';
    ev(inc||null,'aksi','Aturan','Batas waktu kunci ('+S.delay.lepas+' dtk) habis → gerbang dilepas otomatis agar warga tidak terkurung. Satpam dapat mengunci ulang.');
    applyGate();
  }
}
function act1(f){return active().find(f);}
function gateManualOpen(){
  if(S.role==='pemilik'||S.gate==='terbuka')return;
  S.gateManual='terbuka';const inc=act1(function(i){return i.gateWant;});
  ev(inc||null,'aksi',ROLE[S.role].short,ROLE[S.role].short+' membuka gerbang secara manual');applyGate();
}
function gateRelock(){
  if(S.role==='pemilik')return;
  const inc=act1(function(i){return i.gateWant==='terkunci'||i.gateWant==='ditahan';});
  if(!inc||!S.gateManual)return;
  S.gateManual=null;S.gateSince=S.t;ev(inc,'aksi',ROLE[S.role].short,ROLE[S.role].short+' mengunci ulang gerbang');applyGate();
}

/* ---------- pergerakan pelaku & satpam ---------- */
function makeIntruder(inc,h){
  const ly=laneY(h);
  const dir=h.cx<60?1:-1;
  const sx=h.cx,ex=clamp(h.cx+dir*40,5,115);
  const wallX=dir>0?119:1;
  return {inc:inc.id,x:sx,y:ly,pts:[[sx,ly],[ex,ly],[wallX,ly]],idx:1,speed:2.2,trail:[[sx,ly]],moving:false,cornered:false,dir:dir,sx:sx,ex:ex,laneY:ly,sighted:{}};
}
function tickIntruder(dt){
  const it=S.intr;if(!it)return;
  const inc=byId(it.inc);if(!inc||inc.closed){S.intr=null;return;}
  if(it.moving){
    let rem=it.speed*dt;
    while(rem>0&&it.idx<it.pts.length){
      const p=it.pts[it.idx],dx=p[0]-it.x,dy=p[1]-it.y,d=Math.hypot(dx,dy);
      if(d<=rem){it.x=p[0];it.y=p[1];rem-=d;it.idx++;}else{it.x+=dx/d*rem;it.y+=dy/d*rem;rem=0;}
    }
    const lt=it.trail[it.trail.length-1];if(Math.hypot(it.x-lt[0],it.y-lt[1])>0.8)it.trail.push([it.x,it.y]);
    if(it.trail.length>60)it.trail.shift();
    HL.forEach(function(n){
      if(n.id===inc.house||it.sighted[n.id])return;
      if(Math.abs(laneY(n)-it.laneY)>0.5)return;
      const passed=it.dir>0?(it.x>=n.cx):(it.x<=n.cx);
      const inRange=it.dir>0?(n.cx>it.sx):(n.cx<it.sx);
      if(passed&&inRange&&Math.abs(n.cx-it.sx)<=45){it.sighted[n.id]=1;sight(inc,n);}
    });
    if(it.idx>=it.pts.length){it.moving=false;it.atWall=true;
      incAfter(inc,2,function(){ev(inc,'konfirmasi','AI','Pergerakan berhenti di dekat tembok '+(it.dir>0?'timur':'barat')+': kemungkinan mencoba memanjat');ai(inc,'korelasi','Pergerakan berhenti di tembok perimeter. Gerbang utama tidak menjadi jalur keluar.');});
      incAfter(inc,40,function(){if(inc.lvl===0)closeInc(inc,inc.score===0?'tidak_terdeteksi':'dicatat');});}
  }
}
function sight(inc,n){
  const cam=sensOn(n,'cctv');const dirn=S.intr.dir>0?'timur':'barat';
  if(cam){
    cam.state='alert';cam.last=clock();
    ev(inc,'deteksi','CCTV AI '+n.id,'Orang bergerak di jalur belakang '+hl(n)+' (kepercayaan 0.8)');
    incAfter(inc,S.delay.ai,function(){evidence(inc,0.10,'Pergerakan berlanjut terlihat di '+hl(n)+', arah '+dirn,'korelasi');
      if(inc.lvl>=1)setAff(inc,n,1,'Jalur pergerakan terduga: waspada');recompute();});
  }else{
    ev(inc,'konfirmasi','AI','Tidak ada kamera aktif di '+hl(n)+' (titik buta): posisi hanya diperkirakan dari kecepatan gerak');
    ai(inc,'korelasi',hl(n)+' tanpa kamera: pergerakan tidak terkonfirmasi, hanya perkiraan arah '+dirn+'.');
    if(inc.lvl>=1){setAff(inc,n,1,'Jalur pergerakan terduga: waspada');recompute();}
  }
}

/* ---------- skenario ---------- */
function trigger(inc,h,key,delay,text,w,kind){
  incAfter(inc,delay,function(){
    const s=h.sens[key];
    if(!s){if(!inc.noteMissing){inc.noteMissing={};}if(!inc.noteMissing[key]){inc.noteMissing[key]=1;ai(inc,'konteks',hl(h)+' tidak punya '+SENS[key].n.toLowerCase()+': sinyal ini tidak ada.');}return;}
    if(s.state==='offline'){ev(inc,'deteksi','Sistem',SENS[key].n+' '+hl(h)+' OFFLINE: sinyal tidak diterima');ai(inc,'tidak',SENS[key].n+' offline: sinyal ini hilang (titik buta).');return;}
    s.state='alert';s.last=clock();
    ev(inc,'deteksi','Sensor',text);mark('houses');
    if(key==='cctv'&&typeof aiCam==='function')aiCam(inc,h,inc.type==='palsu'?'kucing':(inc.type==='kebakaran'?'asap':'orang'));
    incAfter(inc,S.delay.ai,function(){evidence(inc,w,text,kind||'sinyal');});
  });
}
function pickTarget(){return (S.target&&S.target!=='acak')?H[S.target]:pick(HL);}

function startMaling(){
  const h=pickTarget();h.kosong=true;
  const inc=openInc('maling',h.id,{real:true});
  ai(inc,'dasar',hl(h)+': sensor aktif '+onlineList(h)+'. Semua rumah punya perlindungan yang sama.');
  S.intr=makeIntruder(inc,h);
  if(h.sens.cctv){trigger(inc,h,'cctv',0,'Kamera luar '+hl(h)+': orang tak dikenal di halaman belakang (kepercayaan 0.87)',0.45);}
  trigger(inc,h,'jendela',2,'Sensor jendela '+hl(h)+': getaran kuat & kontak terbuka',0.25);
  trigger(inc,h,'pintu',5,'Kontak pintu belakang '+hl(h)+': dibuka paksa',0.35);
  trigger(inc,h,'pir',7,'Sensor gerak dalam rumah '+hl(h)+': ada gerakan saat rumah kosong',0.15);
  incAfter(inc,8,function(){if(S.intr)S.intr.moving=true;});
  incAfter(inc,9,function(){if(inc.lvl===0&&inc.score===0)ai(inc,'tidak','Belum ada sinyal diterima dari '+hl(h)+' (sensor tidak ada/offline). Sistem belum tahu ada kejadian.');});
}
function startKebakaran(){
  const h=pickTarget();
  const inc=openInc('kebakaran',h.id);
  ai(inc,'dasar',hl(h)+': sensor aktif '+onlineList(h)+'. Semua rumah punya perlindungan yang sama.');
  trigger(inc,h,'asap',0,'Detektor asap '+hl(h)+': asap terdeteksi di ruang tengah/dapur',0.40);
  trigger(inc,h,'asap',3,'Detektor '+hl(h)+': suhu naik cepat (±18°C/menit, nilai contoh)',0.30);
  trigger(inc,h,'cctv',5,'Kamera luar '+hl(h)+': asap tebal dari atap (kepercayaan 0.8)',0.35);
}
TYPE.kebakaran.lv={
 1:function(i){const h=H[i.house];ev(i,'aksi','Aturan','Alert kebakaran dikirim ke pos satpam ('+hl(h)+')');notify(i,'pemilik '+hl(h),'terdeteksi asap di rumah Anda');notify(i,'pengurus',hl(h)+' dugaan kebakaran');setAff(i,h,1,'Dugaan kebakaran');},
 2:function(i){const h=H[i.house];h.siren=true;h.lamp=true;h.fire=true;i.forceOpen=true;setAff(i,h,2,'Siaga 2: dugaan kebakaran');
   if(sensOn(h,'listrik')){h.power=false;i.cut.push(h);ev(i,'aksi','Aturan','Listrik '+hl(h)+' diputus lewat relay (aksi pelindung, bisa dipulihkan)');}
   else ai(i,'saran','Rumah ini tanpa relay listrik: minta penghuni mematikan MCB bila aman.');
   nearHouses(h,20).forEach(function(n){setAff(i,n,1,'Tetangga ada kebakaran: waspada');});
   ev(i,'aksi','Aturan','Sirine rumah menyala; gerbang DIBUKA untuk akses damkar & ambulans; tetangga terdekat diberi WASPADA');
   if(sensOn(h,'kunci')){h.door='dibuka otomatis';ev(i,'aksi','Aturan','Asap + panas terkonfirmasi → kunci pintu '+hl(h)+' DIBUKA otomatis. Pintu tidak dibuka lebar (agar api tidak dapat udara); penghuni cukup mendorong');}
   else ai(i,'saran',hl(h)+' tanpa kunci pintar: pintu dibuka manual dari dalam.');
   S.wave.push({x:h.cx,y:h.cy,t:S.t,c:'#C2410C'});
   i.gateWant=null;applyGate();},
 3:function(i){const h=H[i.house];setAff(i,h,3,'DARURAT: api dikonfirmasi');nearHouses(h,20).forEach(function(n){setAff(i,n,2,'Evakuasi pencegahan (tetangga kebakaran)');});ev(i,'aksi','Aturan','Tetangga terdekat diminta evakuasi pencegahan ke titik kumpul');ai(i,'saran','Saran untuk satpam: hubungi damkar (113). Menelepon tetap keputusan manusia.');}
};

function startBanjir(){
  if(S.flood){toast('Simulasi banjir sudah berjalan.');return;}
  const inc=openInc('banjir',null,{cluster:true});
  S.flood={inc:inc.id,start:S.t,w:0.10,rain:0,score:0,cat:'RENDAH',nrm:0,seen:{}};
  ev(inc,'deteksi',bmkgSrc(),'Prakiraan: hujan lebat 1–3 jam ke depan di wilayah cluster ('+bmkgTag()+'). Tinggi air saluran mulai naik');
  ai(inc,'sinyal','Masukan: prakiraan hujan BMKG ('+bmkgTag()+'), tinggi air saluran (sensor), CCTV jalan + patok warna, elevasi tiap rumah.');
  ai(inc,'konteks','Kontur cluster: tanah turun ke barat (ke saluran). Zona rendah ('+HL.filter(function(h){return zona(h)==='rendah';}).map(function(h){return h.id;}).join(', ')+') terdampak lebih dulu; zona timur relatif aman.');
  ai(inc,'dasar','Indikator potensi banjir = aturan sederhana: 35% hujan + 45% muka air saluran + 20% risiko lokasi. Belum divalidasi data lapangan.');
  ai(inc,'tidak','Bila sensor air sebuah rumah mati, statusnya hanya diperkirakan dari elevasi & tetangga: kurang andal.');
}
TYPE.banjir.lv={
 1:function(i){ev(i,'aksi','Aturan','Peringatan dini ke pos & pengurus: potensi banjir meningkat');notify(i,'pengurus','potensi banjir '+S.flood.cat+' (aturan sederhana)');},
 2:function(i){i.forceOpen=true;ev(i,'aksi','Aturan','Siaga banjir: gerbang DIBUKA sebagai jalur evakuasi; sirine ringan di area rendah');applyGate();},
 3:function(i){ev(i,'aksi','Aturan','Awas: ada rumah yang kemasukan air → relay listrik rumah itu diputus (aksi pelindung, bisa dipulihkan)');}
};
function tickFlood(){
  const f=S.flood;if(!f)return;
  const inc=byId(f.inc);if(!inc||inc.closed){S.flood=null;return;}
  const tau=S.t-f.start;
  const sm=function(x){x=clamp(x,0,1);return x*x*(3-2*x);};
  f.rain=tau<8?tau/8:(tau<60?1:(tau<85?1-(tau-60)/25:0));
  f.w=tau<55?0.10+0.80*sm(tau/55):(tau<70?0.90:(tau<125?0.90-0.70*sm((tau-70)/55):0.20));
  f.nrm=clamp((f.w-0.10)/0.80,0,1);
  const avgRisk=HL.reduce(function(a,h){return a+h.risk;},0)/HL.length;
  f.score=+(0.35*f.rain+0.45*f.nrm+0.20*avgRisk).toFixed(2);
  f.cat=f.score>=0.65?'TINGGI':(f.score>=0.35?'SEDANG':'RENDAH');
  const pk=f.w<0.35?'hijau':(f.w<0.65?'kuning':'merah');
  if(pk!==f.patok){f.patok=pk;if(pk!=='hijau'&&typeof aiRoadCam==='function')aiRoadCam(inc,pk,f.w);}
  let maxL=0;
  HL.forEach(function(h){
    const d=f.w-elev(h.cx,h.cy);
    const l=d>=0.30?3:(d>=0?2:(d>=-0.20?1:0));
    const est=!sensOn(h,'banjir');
    if(l>0)setAff(inc,h,l,(l===3?'Air masuk rumah':(l===2?'Air di halaman':'Air mendekat'))+(est?' (estimasi, tanpa sensor)':''),true);
    else if(inc.aff[h.id])delete inc.aff[h.id];
    if(l>h.fld){
      const first=h.fld===0;h.fld=l;
      if(l>=2){ev(inc,l===3?'aksi':'deteksi',est?'AI':'Sensor air',(est?'Perkiraan (tanpa sensor): ':'')+hl(h)+(l===3?': air melewati lantai rumah':': air masuk halaman'));}
      else if(!f.seen.first){f.seen.first=1;ev(inc,'deteksi','Sensor air','Muka air mendekati batas halaman di '+hl(h));}
      if(first&&est&&l>=1&&!f.seen['e'+h.id]){f.seen['e'+h.id]=1;ai(inc,'korelasi',hl(h)+' tanpa sensor air: status diperkirakan dari elevasi & rumah sekitar.');}
      if(l===3&&h.power&&sensOn(h,'listrik')){h.power=false;inc.cut.push(h);ev(inc,'aksi','Aturan','Relay memutus listrik '+hl(h)+' (air di dalam rumah)');}
      else if(l===3&&!sensOn(h,'listrik')){ai(inc,'saran',hl(h)+' tanpa relay: minta penghuni mematikan MCB bila aman.');}
    }
    maxL=Math.max(maxL,l);
  });
  if(f.score>=0.35&&inc.lvl<1)raise(inc,1);
  if((f.score>=0.65||maxL>=2)&&inc.lvl<2)raise(inc,2);
  if(maxL>=3&&inc.lvl<3)raise(inc,3);
  recompute();mark('ai','floodmeter');
  if(tau>130&&!f.ended){f.ended=true;ev(inc,'tindak','Sistem','Air surut. Menunggu satpam menutup insiden');inc.state='mereda';inc.cut.forEach(function(h){});
    incAfter(inc,40,function(){closeInc(inc,'reda');});}
}

function startGempa(){
  if(S.quake){toast('Simulasi gempa sudah berjalan.');return;}
  const inc=openInc('gempa',null,{cluster:true,hits:[]});
  const epi={x:-48,y:78};
  S.quake={inc:inc.id,start:S.t,epi:epi,confirmed:false,n:0};
  ai(inc,'dasar','Ini RESPONS CEPAT setelah guncangan (sensor getar + info gempa BMKG), bukan prediksi. Peringatan dini gempa resmi BMKG belum tersedia untuk publik (roadmap).');
  incAfter(inc,9,function(){const g=bmkgQuake();ev(inc,'konfirmasi',bmkgSrc('gempa'),'Info gempa: M'+g.mag+', '+g.wilayah+', kedalaman '+g.dalam+' ('+bmkgTag('gempa')+')');ai(inc,'korelasi','Info gempa BMKG cocok dengan getaran sensor lokal → memperkuat konfirmasi.');});
  ai(inc,'korelasi','Aturan: satu sensor saja tidak cukup. Butuh ≥ '+S.delay.gempa+' titik aktif dalam 5 detik untuk membedakan gempa dari truk lewat.');
  const vp=22;
  HL.forEach(function(h){
    const d=Math.hypot(h.cx-epi.x,h.cy-epi.y);
    after(3+d/vp+Math.random()*0.8,function(){quakeHit(inc,h);},inc.id);
  });
}
function quakeHit(inc,h){
  if(inc.closed)return;
  const s=sensOn(h,'getar');if(!s)return;
  s.state='alert';s.last=clock();
  inc.hits.push({id:h.id,t:S.t});
  const n=inc.hits.length;
  if(n<=3)ev(inc,'deteksi','Sensor getar','Getaran terdeteksi di '+hl(h)+' (puncak '+(0.05+Math.random()*0.07).toFixed(2)+' g, nilai contoh)');
  else if(n===5||n===8)ev(inc,'deteksi','Sensor getar',n+' titik getar aktif');
  setAff(inc,h,1,'Getaran terdeteksi');
  const win=inc.hits.filter(function(x){return S.t-x.t<=5;}).length;
  if(!S.quake.confirmed&&win>=S.delay.gempa){
    S.quake.confirmed=true;
    ai(inc,'korelasi',win+' titik aktif dalam 5 dtk (butuh '+S.delay.gempa+') → guncangan terkonfirmasi, bukan getaran lokal.');
    const mmi=win>=7?'sedang–kuat':(win>=5?'sedang':'ringan');
    ai(inc,'sinyal','Perkiraan guncangan lokal: '+mmi+' (dari sensor MEMS, bukan data resmi).');
    raise(inc,2);
  }
  recompute();
}
TYPE.gempa.lv={
 1:function(i){ev(i,'konfirmasi','AI','Getaran terdeteksi di beberapa titik. Menunggu konfirmasi multi-titik');},
 2:function(i){
   i.forceOpen=true;HL.forEach(function(h){setAff(i,h,2,'Siaga gempa: keluar ke titik kumpul');h.siren=true;});
   ev(i,'aksi','Aturan','Guncangan terkonfirmasi di '+i.hits.length+' titik → siaga gempa');
   ev(i,'aksi','Aturan','Gerbang & palang DIBUKA (jalur evakuasi). Kunci otomatis pintu/gerbang DIBLOKIR selama gempa');
   ev(i,'aksi','Aturan','Sirine evakuasi & lampu jalur ke titik kumpul dinyalakan');
   notify(i,'seluruh warga + pengurus','Gempa: keluar rumah dengan aman, menuju titik kumpul');
   ai(i,'dasar','Aturan keselamatan tetap: pintu tidak pernah dikunci otomatis saat gempa.');
   applyGate();},
 3:function(i){
   ev(i,'tindak','Sistem','Pendataan "aman / butuh bantuan" dimulai ke seluruh rumah');
   const silent=pick(HL);i.roll={};i.silent=silent.id;
   HL.forEach(function(h){
     if(h===silent)return;
     const need=h.evak&&Math.random()<0.6;
     incAfter(i,4+Math.random()*28,function(){
       h.roll=need?'bantuan':'aman';i.roll[h.id]=h.roll;
       setAff(i,h,need?3:0,need?'Butuh bantuan evakuasi':'Menyatakan aman',true);
       recompute();mark('alerts');
       const n=Object.keys(i.roll).length;
       if(n===HL.length-1)rollDone(i);
     });
   });
   incAfter(i,40,function(){ev(i,'tindak','Sistem','40 dtk tanpa jawaban dari '+hl(H[i.silent])+': satpam diminta cek manual');setAff(i,H[i.silent],2,'Belum menjawab: cek manual',true);recompute();});
 }
};
function rollDone(i){
  const v=Object.values(i.roll),a=v.filter(function(x){return x==='aman';}).length,b=v.length-a;
  ev(i,'tindak','Sistem','Pendataan selesai: '+a+' aman, '+b+' butuh bantuan, 1 belum menjawab ('+i.silent+')');
  ai(i,'saran','Prioritas satpam: rumah "butuh bantuan", lalu '+i.silent+' (belum menjawab).');
}
function tickQuake(){
  const q=S.quake;if(!q){S.shake=0;return;}
  const inc=byId(q.inc);if(!inc||inc.closed){S.quake=null;S.shake=0;return;}
  const tau=S.t-q.start;
  S.shake=tau<3?0:(tau<5?(tau-3)/2:(tau<32?Math.exp(-(tau-5)/9):0));
  if(tau>14&&!q.confirmed&&!q.noted){q.noted=true;
    ev(inc,'konfirmasi','AI','Hanya '+inc.hits.length+' titik aktif (butuh '+S.delay.gempa+'): TIDAK terkonfirmasi sebagai gempa');
    ai(inc,'skor','Tidak memenuhi syarat multi-titik → dicatat saja.');
    closeInc(inc,'ditahan');}
}

function startPetir(){
  if(S.petir){toast('Mode petir sudah berjalan.');return;}
  const inc=openInc('petir',null,{cluster:true});
  S.petir={inc:inc.id,start:S.t,next:S.t+1.5,rain:0};
  ev(inc,'deteksi',bmkgSrc(),'Peringatan dini cuaca: hujan lebat disertai petir & angin kencang, ±20 menit lagi ('+bmkgTag()+')');
  ai(inc,'sinyal','Sumber: peringatan dini cuaca BMKG ('+bmkgTag()+'). Pemakaian komersial data BMKG perlu izin tertulis (PTSP).');
  ai(inc,'saran','Saran ke warga: amankan barang di luar, parkir jauh dari pohon, cabut alat elektronik sensitif.');
  notify(inc,'seluruh warga','Peringatan dini cuaca: badai petir ±20 menit lagi. Amankan barang di luar & cabut alat elektronik sensitif');
  ai(inc,'dasar','Semua aksi mode petir bersifat bisa dibalik (relay listrik), jadi tidak perlu verifikasi manusia.');
  raise(inc,1);
  const cands=HL.slice().sort(function(){return Math.random()-0.5;}).slice(0,4);
  cands.forEach(function(h,idx){incAfter(inc,9+idx*7,function(){surge(inc,h);});});
  incAfter(inc,48,function(){ev(inc,'tindak','Sistem','Petir menjauh. Listrik dipulihkan otomatis');closeInc(inc,'selesai');});
}
TYPE.petir.lv={1:function(i){ev(i,'aksi','Aturan','Mode petir aktif: perangkat sensitif dialihkan ke baterai hub; relay listrik siap memutus bila ada lonjakan');notify(i,'pengurus','mode petir aktif di cluster');}};
function surge(inc,h){
  S.flash=1;
  const mon=sensOn(h,'listrik');
  if(mon){
    mon.state='alert';mon.last=clock();
    ev(inc,'deteksi','Sensor listrik','Lonjakan tegangan di '+hl(h)+' (±1.9 kV, nilai contoh); SPD menahan');
    setAff(inc,h,1,'Lonjakan tegangan (mode petir)');
    h.power=false;inc.cut.push(h);
    ev(inc,'aksi','Aturan','Relay memutus listrik '+hl(h)+' sementara; sensor keamanan tetap hidup lewat baterai hub');
  }else{
    ev(inc,'konfirmasi','AI',hl(h)+' pemantau listrik/relay offline: lonjakan tidak terdeteksi. Hanya bisa kirim peringatan umum');
    setAff(inc,h,1,'Tanpa proteksi aktif: cabut peralatan');
    notify(inc,'pemilik '+hl(h),'ada petir dekat, cabut peralatan elektronik sensitif');
  }
  recompute();
}
function tickPetir(dt){
  const p=S.petir;
  if(S.flash>0)S.flash=Math.max(0,S.flash-dt*2.6);
  if(!p){S.rainP=0;return;}
  const tau=S.t-p.start;
  S.rainP=tau<6?tau/12:(tau<40?0.5:Math.max(0,0.5-(tau-40)/16));
  if(S.t>=p.next&&tau<42){S.flash=Math.max(S.flash,0.9);S.bolt={x:20+Math.random()*80,y:6+Math.random()*120,t:S.t};p.next=S.t+1.5+Math.random()*3.5;}
}

function startPalsu(){
  const v=Math.random()<0.5?'kucing':'truk';
  if(v==='kucing'){
    const c=HL.filter(function(h){return sensOn(h,'cctv');});const h=c.length?pick(c):pick(HL);
    const inc=openInc('palsu',h.id,{variant:v});
    ai(inc,'dasar','Jenis kejadian: gerakan di halaman. Sensor aktif: '+onlineList(h)+'.');
    if(sensOn(h,'cctv')){trigger(inc,h,'cctv',0,'Kamera luar '+hl(h)+': objek kecil bergerak di halaman (kepercayaan "hewan" 0.66)',0.08);}
    else{trigger(inc,h,'jendela',0,'Sensor jendela '+hl(h)+': getaran ringan (kemungkinan angin/hewan)',0.10);}
    incAfter(inc,S.delay.ai+4,function(){ai(inc,'korelasi','Objek kecil, tanpa pola membobol → kemungkinan kucing. Tidak ada sinyal pendukung dari sensor lain.');});
    incAfter(inc,S.delay.ai+9,function(){closeInc(inc,'ditahan');});
  }else{
    const c=HL.filter(function(h){return sensOn(h,'getar');});const h=pick(c);
    const inc=openInc('palsu',h.id,{variant:v});
    ai(inc,'dasar','Jenis kejadian: getaran di satu rumah. Sensor getar aktif di cluster: '+c.length+'.');
    trigger(inc,h,'getar',0,'Sensor getar '+hl(h)+': getaran singkat 0.3 dtk (mirip kendaraan berat lewat)',0.0);
    incAfter(inc,S.delay.ai+1,function(){ai(inc,'korelasi','Hanya 1 dari '+c.length+' titik getar yang aktif (butuh ≥ '+S.delay.gempa+') → bukan gempa.');});
    incAfter(inc,S.delay.ai+9,function(){closeInc(inc,'ditahan');});
  }
}

function startSensorMati(){
  const h=pickTarget();
  const order=['cctv','jendela','pintu','getar','banjir','listrik','asap'];
  const key=order.find(function(k){return h.sens[k]&&h.sens[k].state==='online';});
  if(!key){toast(hl(h)+': semua sensor yang bisa dimatikan sudah offline.');return;}
  killSensor(h,key);
}
function killSensor(h,key){
  const s=h.sens[key];if(!s||s.pasif||s.state==='offline')return;
  s.state='offline';h.warn=true;
  const inc=openInc('sensor',h.id,{key:key});inc.state='menunggu_teknisi';
  ev(inc,'deteksi','Sistem',SENS[key].n+' '+hl(h)+': heartbeat hilang 30 dtk → OFFLINE');
  ai(inc,'sinyal','Perangkat berhenti mengirim detak (heartbeat). Penyebab dugaan: baterai/jaringan/rusak.');
  ai(inc,'dasar','Bukan tanda pencurian, tetapi menjadi TITIK BUTA: kejadian di zona ini bisa tak terdeteksi.');
  ai(inc,'saran','Saran: jadwalkan teknisi dan patroli manual sementara di zona ini.');
  inc.lvl=1;notify(inc,'pengurus',SENS[key].n+' '+hl(h)+' offline, jadwalkan teknisi');
  mark('houses');recompute();
}
function restoreSensor(h,key){
  const s=h.sens[key];if(!s||s.state!=='offline')return;
  s.state='online';
  active().filter(function(i){return i.type==='sensor'&&i.house===h.id&&i.key===key;}).forEach(function(i){ev(i,'tindak','Teknisi','Sensor dipulihkan (simulasi)');closeInc(i,'selesai','Pengurus');});
  h.warn=Object.keys(h.sens).some(function(k){return h.sens[k].state==='offline';});
  mark('houses');
}
function toggleSensor(hid,key){const h=H[hid],s=h.sens[key];if(!s||s.pasif)return;if(s.state==='offline')restoreSensor(h,key);else killSensor(h,key);mark('houses');}
function setNet(on){
  if(S.net===on)return;S.net=on;
  const anyInc=active()[0]||null;
  if(!on){ev(anyInc,'sistem','Sistem','INTERNET PUTUS: hub cluster pindah ke mode lokal. AI cloud & notifikasi HP tidak tersedia; aturan baku, sirine & alert ke pos tetap jalan');
    active().forEach(function(i){ai(i,'dasar','Internet putus: mode aturan baku. Ringkasan AI dimatikan; SOP dan alarm lokal tetap berjalan.');});}
  else{ev(anyInc,'sistem','Sistem','Internet tersambung kembali. '+S.pending.length+' notifikasi tertunda dikirim');
    S.pending.forEach(function(p){const inc=byId(p.inc);if(inc)ev(inc,'aksi','Sistem','Notifikasi tertunda terkirim ke '+p.who+': '+p.text);});S.pending=[];}
  mark('alerts','ai','netband','timeline');
}
function toggleChk(id,i){
  const inc=byId(id);if(!inc)return;const c=inc.chk[i];if(!c||S.role==='pemilik')return;
  c.done=!c.done;if(c.done){ev(inc,'tindak',ROLE[S.role].short,'Dikerjakan: '+c.t);}
  mark('sop','timeline','alerts');
}
function closeManual(id){
  const inc=byId(id);if(!inc||inc.closed||S.role==='pemilik')return;
  if(inc.type==='sensor'){restoreSensor(H[inc.house],inc.key);return;}
  closeInc(inc,'selesai',ROLE[S.role].short);
}

/* ---------- akses ---------- */
function perm(h){
  const r=S.role,own=(r==='pemilik'&&S.ownerHouse===h.id);
  return {r:r,own:own,denied:(r==='pemilik'&&!own),full:(r==='pengurus'||own),names:own,video:own,edit:own,
          logs:(r==='pengurus'||own),evakFlag:own||evakVisible(h)};
}
function evakVisible(h){
  if(S.role==='pemilik')return false;
  return h.evak&&active().some(function(i){return i.type==='banjir'||i.type==='gempa'||i.type==='kebakaran'||i.house===h.id;});
}
function logAccess(hid,tab,res){
  const who=S.role==='pemilik'?('Pemilik '+hl(H[S.ownerHouse])):ROLE[S.role].label;
  S.access.unshift({c:clock(),role:S.role,who:who,house:hid,tab:tab,res:res,owner:S.ownerHouse});
  if(S.access.length>200)S.access.length=200;mark('log');
}
function visibleIncs(){
  if(S.role!=='pemilik')return S.incs;
  const own=S.ownerHouse;
  return S.incs.filter(function(i){return i.house===own||i.cluster||(i.aff&&i.aff[own]);});
}
function setRole(r){
  S.role=r;
  if(S.drawer.open){const h=H[S.drawer.id];if(h)logAccess(h.id,S.drawer.tab,perm(h).denied?'ditolak':(perm(h).full?'penuh':'terbatas'));}
  mark('alerts','ai','sop','timeline','log','houses','roles','gate','metrics');
}
function resetSim(){
  initState();
  if(typeof camReset==='function')camReset();
  mark('alerts','ai','sop','timeline','log','houses','roles','gate','metrics','netband','floodmeter','toast','drawer','delay','phone','ctl');
}

/* ---------- langkah waktu ---------- */
function step(dt){
  S.t+=dt;
  while(Q.length&&Q[0].at<=S.t){const q=Q.shift();try{q.fn();}catch(e){console.error(e);}}
  stepMover(S.sp,dt);tickIntruder(dt);if(typeof tickNpc==='function')tickNpc(dt);tickFlood();tickQuake();tickPetir(dt);tickGate();
  S.rain=Math.max(S.flood?S.flood.rain:0,S.rainP||0);
}
