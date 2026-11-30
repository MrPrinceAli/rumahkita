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

function bmkgSrc(k){return typeof BMKG!=='undefined'?BMKG.src(k||'cuaca'):lbl('Data cuaca (contoh)','Weather data (example)');}
function bmkgTag(k){return typeof BMKG!=='undefined'?BMKG.tag(k||'cuaca'):lbl('DATA FIKTIF','FICTIONAL DATA');}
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
/* Aturan respons maling (revisi 30 Nov 2026):
   - rumah target dikunci otomatis HANYA kalau pemiliknya pergi (Siaga 1);
   - Siaga 2: gerbang utama ditutup & dikunci (hanya satpam yang bisa membuka),
     semua rumah KOSONG dikunci (pemilik boleh membuka), tetangga + seluruh warga
     menerima alert. Rumah berpenghuni tidak pernah dikunci otomatis. */
 1:{ambang:0.40,aksi:{pos:true,rumah:true,lampu:false,kunci:false,kosong:true,tetangga:false,warga:true,pengurus:false,pemilik:true,saranPolisi:false}},
 2:{ambang:0.70,aksi:{pos:true,rumah:true,lampu:true,kunci:true,kosong:true,tetangga:true,warga:true,pengurus:true,pemilik:true,saranPolisi:false}},
 3:{ambang:null,aksi:{pos:true,rumah:true,lampu:true,kunci:true,kosong:true,tetangga:true,warga:true,pengurus:true,pemilik:true,saranPolisi:true}}
};}
/* Pelaku yang muncul di linimasa. */
const SYS=lbl('Sistem','System'), RUL=lbl('Aturan','Rule'), SENSOR=lbl('Sensor','Sensor'),
      SATPAM=lbl('Satpam','Guard'), PEMILIK=lbl('Pemilik','Owner'), ASTRA='Astra';
const SOPLAB={pos:lbl('Alert ke pos satpam','Alert to the guard post'),rumah:lbl('Kunci pintu rumah target bila pemilik pergi','Lock the target house if the owner is away'),lampu:lbl('Lampu halaman & sirine rumah target','Yard lights & siren at the target house'),kunci:lbl('Tutup & kunci gerbang utama (hanya satpam yang membuka)','Close & lock the main gate (only the guard unlocks)'),kosong:lbl('Kunci semua rumah kosong; semua pemilik memilih tetap kunci atau buka','Lock every empty house; every owner chooses to keep it locked or unlock'),warga:lbl('Alert ke seluruh warga','Alert all residents'),tetangga:lbl('Tetangga terdekat → waspada','Nearest neighbours set to watch'),pengurus:lbl('Notifikasi ke pengurus','Notify the committee'),pemilik:lbl('Notifikasi ke pemilik','Notify the owner'),saranPolisi:lbl('Saran ke satpam: hubungi polisi','Suggest to the guard: call the police')};

/* Rumah yang sedang ditinggal penghuninya. Berbibit tetap dan memakai rng
   sendiri, supaya baterai dan kunci pintu tiap rumah tidak ikut bergeser.
   A3 selalu berpenghuni di awal: rumah demo, mode presentasi yang membuatnya kosong. */
function rumahKosongAwal(){const r=rng(3011),o={};HD.forEach(function(d){o[d.id]=d.id!=='A3'&&!d.evak&&r()<0.28;});return o;}
function buildHouses(){
  const r=rng(2026),kos=rumahKosongAwal();H={};
  HL=HD.map(function(d){
    const h=Object.assign({},d,{lvl:0,note:'',warn:false,power:true,siren:false,lamp:false,fire:false,fld:0,roll:null,kosong:false,camIn:false,sens:{},door:'tidak terkunci'});
    PAKET[h.paket].s.forEach(function(k){
      h.sens[k]={k:k,state:'online',bat:70+Math.floor(r()*29),loc:SLOC[k],last:'—',pasif:false};
    });
    if(h.sens.kunci)h.door=r()<0.5?'terkunci':'tidak terkunci';else h.door='manual';
    h.kosong=kos[h.id];
    H[h.id]=h;return h;
  });
}
/* Pos satpam: 6,5 m di dalam gerbang, di sisi jalur keluar. Ditulis sebagai
   jarak dari gerbang (gy) supaya ikut berpindah kalau gerbangnya pindah. */
const POSJAGA={x:68.2,y:gy(6.5)};
function mkSatpam(){return {x:POSJAGA.x,y:POSJAGA.y,path:null,idx:0,speed:2.4,cb:null};}
function initState(){
  const prev=S;
  Q.length=0;dirty.clear();
  buildHouses();
  S={t:0,speed:1,running:true,
     role:prev?prev.role:'satpam',ownerHouse:prev?prev.ownerHouse:'A3',
     net:true,pending:[],sop:defaultSOP(),
     delay:prev?prev.delay:{ai:3,verif:30,tempuh:25,lepas:120,gempa:3},
     incs:[],logs:[],access:[],seq:0,
     gate:'terbuka',gateWhy:'',gateSince:0,gateManual:null,safetyNoted:null,gateRemind:null,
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
 maling:{nama:lbl('Dugaan pencurian','Suspected burglary'),ikon:'maling',verifyAt:1,thr:null,
   opts:[['nyata',lbl('Ancaman nyata','Real threat'),'danger'],['cek',lbl('Cek lapangan dulu','Check on site first'),''],['palsu',lbl('Alarm palsu','False alarm'),'ok']],
   /* pemilik punya pilihan sendiri: dia tahu apakah itu dirinya/keluarganya */
   optsPemilik:[['nyata',lbl('Bukan kami: ancaman nyata','Not us: real threat'),'danger'],['palsu',lbl('Itu kami, aman','That is us, all fine'),'ok']],
   check:[lbl('Hubungi polisi (110). Keputusan menelepon tetap di tangan manusia','Call the police (110). The decision to call stays with a person'),lbl('Beri tahu pemilik rumah & pengurus','Tell the homeowner and the committee'),lbl('Catat laporan kejadian untuk arsip','File the incident report')],close:lbl('Selesai ditangani','Handled')},
 kebakaran:{nama:lbl('Dugaan kebakaran','Suspected fire'),ikon:'flame',verifyAt:1,thr:{1:0.40,2:0.70},verif:120,
   opts:[['nyata',lbl('Api nyata → hubungi damkar','Real fire → call the fire brigade'),'danger'],['palsu',lbl('Alarm palsu (mis. asap masak)','False alarm, e.g. cooking smoke'),'ok']],
   optsPemilik:[['nyata',lbl('Api nyata, minta bantuan','Real fire, send help'),'danger'],['palsu',lbl('Hanya asap masak, aman','Just cooking smoke, all fine'),'ok']],
   check:[lbl('Hubungi damkar (113)','Call the fire brigade (113)'),lbl('Hubungi ambulans (118/119) bila ada korban','Call an ambulance (118/119) if anyone is hurt'),lbl('Arahkan penghuni sekitar ke titik kumpul','Direct nearby residents to the assembly point')],close:lbl('Api padam / selesai','Fire out / done')},
 banjir:{nama:lbl('Potensi banjir','Possible flooding'),ikon:'water',verifyAt:2,verifBy:'pengurus',
   opts:[['kirim',lbl('Kirim peringatan evakuasi','Send the evacuation warning'),'danger'],['pantau',lbl('Tahan & pantau','Hold and monitor'),'']],
   check:[lbl('Arahkan warga ke lantai atas / titik kumpul','Move residents upstairs or to the assembly point'),lbl('Dahulukan rumah dengan penghuni butuh bantuan','Prioritise houses with residents who need help'),lbl('Hubungi BPBD / damkar bila air terus naik','Call the disaster agency or fire brigade if the water keeps rising')],close:lbl('Air surut / selesai','Water receded / done')},
 gempa:{nama:lbl('Guncangan terdeteksi','Shaking detected'),ikon:'gempa',verifyAt:2,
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
function notify(inc,who,text,houses,act){
  phonePush(inc,who,text,houses||(inc&&inc.house&&/pemilik/.test(who)?[inc.house]:null),act);
  if(S.net){ev(inc,'aksi',SYS,lbl('Notifikasi ke ','Notification to ')+who+': '+text);}
  else{S.pending.push({inc:inc.id,who:who,text:text});S.metrics.tertunda++;
    ev(inc,'aksi',SYS,lbl('Notifikasi ke ','Notification to ')+who+lbl(' TERTUNDA karena internet putus. Satpam diminta menelepon manual.',' QUEUED, internet is down. The guard is asked to phone manually.'));
    ai(inc,'dasar',lbl('Internet putus, jadi notifikasi ke HP mengantre dan terkirim saat tersambung. Aturan baku dan alarm lokal tetap jalan.','Internet is down, so phone notifications queue up and go out once it reconnects. The baseline rules and local alarms keep running.'));}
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
  if(!inc.ctx&&h&&h.kosong){inc.ctx=true;w+=0.05;text+=lbl(' + konteks rumah ditinggal (+0.05)',' + empty-house context (+0.05)');ai(inc,'konteks',lbl('Penghuni sedang pergi dan mode rumah kosong aktif, jadi sinyalnya dianggap lebih mencurigakan.','The residents are away and empty-house mode is on, so the signal counts as more suspicious.'));}
  inc.score=Math.min(0.99,+(inc.score+w).toFixed(2));
  ai(inc,kind||'sinyal',text+lbl(' → skor ',' → score ')+inc.score.toFixed(2));
  ev(inc,'konfirmasi','AI',lbl('Skor risiko ','Risk score ')+inc.score.toFixed(2)+': '+text);
  evaluate(inc);
}
function thr(inc){if(inc.type==='maling'||inc.type==='palsu')return {1:S.sop[1].ambang,2:S.sop[2].ambang};return TYPE[inc.type].thr;}
function evaluate(inc){
  const t=thr(inc);if(!t)return;
  const e=1e-9;
  const sk=lbl('Skor ','Score ');
  if(inc.score+e>=t[2]&&inc.lvl<2){ai(inc,'skor',sk+inc.score.toFixed(2)+lbl(' ≥ ambang Siaga 2 (',' ≥ level 2 threshold (')+t[2].toFixed(2)+lbl('), jadi aturan Siaga 2 dijalankan.','), so the level 2 rules run.'));raise(inc,2);}
  else if(inc.score+e>=t[1]&&inc.lvl<1){ai(inc,'skor',sk+inc.score.toFixed(2)+lbl(' ≥ ambang Waspada (',' ≥ watch threshold (')+t[1].toFixed(2)+lbl('), jadi alert dikirim ke manusia.','), so an alert goes to a person.'));raise(inc,1);}
  else if(inc.lvl===0){ai(inc,'skor',sk+inc.score.toFixed(2)+lbl(' < ambang Waspada (',' < watch threshold (')+t[1].toFixed(2)+lbl('), jadi hanya dicatat dan belum mengganggu manusia.','), so it is only logged and nobody is disturbed yet.'));}
}
function raise(inc,lvl){
  if(lvl<=inc.lvl||inc.closed)return;
  const prev=inc.lvl;inc.lvl=lvl;
  const lv=TYPE[inc.type].lv||{};
  for(let l=prev+1;l<=lvl;l++){ev(inc,'konfirmasi','AI',lbl('Status insiden naik ke Siaga ','Incident status rises to level ')+l);if(lv[l])lv[l](inc);}
  const vb=TYPE[inc.type].verifBy||'satpam';
  if(!inc.verifyAsked&&lvl>=TYPE[inc.type].verifyAt){inc.verifyAsked=true;requestVerify(inc,vb);}
  else if(inc.state==='dipantau'&&prev>0){requestVerify(inc,vb);}
  recompute();applyGate();mark('alerts','ai','sop');
}

/* ---------- kunci pintu otomatis ----------
   Satu-satunya tempat mesin mengubah h.door untuk banyak rumah sekaligus.
   - kunciOtomatis: hanya rumah KOSONG, langsung pada sinyal maling pertama.
     Rumah berpenghuni tidak pernah dikunci otomatis; penghuninya ditanya lewat
     HP (S.lockSug) mau mengunci atau tidak, sama seperti pemilik rumah kosong
     ditanya mau tetap kunci atau buka.
   - bukaOtomatis: kebakaran (rumah itu + tetangga) dan gempa (semua rumah).
     Kunci dilepas, pintunya TIDAK didorong terbuka.
   - pulihkanPintu: alarm palsu mengembalikan kunci seperti sebelum insiden.
   Selama gempa, atau kebakaran/banjir Siaga 2 di rumah itu, kunci otomatis diblokir. */
function pintuKunci(h){return h.door==='terkunci'||h.door==='dikunci otomatis';}
function kunciDiblokir(h){return active().some(function(i){
  if(i.lvl<2)return false;
  if(i.type==='gempa')return true;
  return (i.type==='kebakaran'||i.type==='banjir')&&(i.house===h.id||!!(i.aff[h.id]&&i.aff[h.id].lvl>=1));});}
function simpanPintu(inc,h){if(!inc.doorPrev)inc.doorPrev={};if(!(h.id in inc.doorPrev))inc.doorPrev[h.id]=h.door;}
function kunciOtomatis(inc,list){
  const out=[];
  list.forEach(function(h){if(!h.kosong||!sensOn(h,'kunci')||pintuKunci(h)||kunciDiblokir(h))return;simpanPintu(inc,h);h.door='dikunci otomatis';out.push(h);});
  if(out.length)mark('houses','drawer','phone');
  return out;
}
function bukaOtomatis(inc,list){
  const out=[];
  list.forEach(function(h){if(!sensOn(h,'kunci')||!pintuKunci(h))return;simpanPintu(inc,h);h.door='dibuka otomatis';delete S.lockSug[h.id];out.push(h);});
  if(out.length)mark('houses','drawer','phone');
  return out;
}
function pulihkanPintu(inc){
  const out=[],p=inc.doorPrev;inc.doorPrev=null;if(!p)return out;
  Object.keys(p).forEach(function(id){const h=H[id];if(!h)return;
    if((h.door==='dikunci otomatis'||h.door==='dibuka otomatis')&&h.door!==p[id]&&!(pintuKunci({door:p[id]})&&kunciDiblokir(h))){h.door=p[id];out.push(h);}});
  if(out.length)mark('houses','drawer','phone');
  return out;
}
function daftarId(list){return list.map(function(h){return h.id;}).join(', ');}

/* aksi SOP (maling) */
function did(inc,k){if(inc.did[k])return true;inc.did[k]=1;return false;}
function applyActions(inc,lvl){
  const a=S.sop[lvl].aksi,h=H[inc.house],lab=hl(h);
  if(a.pos&&!did(inc,'pos'))ev(inc,'aksi',RUL,lbl('Alert Siaga ','Level ')+lvl+lbl(' dikirim ke pos satpam (',' alert sent to the guard post (')+lab+')');
  if(a.rumah&&!did(inc,'rumah')){
    if(!h.kosong)ev(inc,'aksi',RUL,lbl('Pemilik '+lab+' sedang di rumah, jadi pintunya TIDAK dikunci otomatis','The owner of '+lab+' is at home, so the doors are NOT locked automatically'));
    else if(kunciOtomatis(inc,[h]).length)ev(inc,'aksi',RUL,lbl('Pemilik '+lab+' sedang pergi, jadi semua pintunya DIKUNCI otomatis','The owner of '+lab+' is away, so all of its doors are LOCKED automatically'));
    else if(kunciDiblokir(h))ev(inc,'aksi',RUL,lbl('Kunci otomatis '+lab+' diblokir aturan keselamatan','Automatic locking at '+lab+' is blocked by the safety rule'));
    else if(pintuKunci(h))ev(inc,'aksi',RUL,lbl('Pintu '+lab+' sudah terkunci sejak pemilik pergi','The doors at '+lab+' have been locked since the owner left'));}
  if(a.lampu&&!did(inc,'lampu')){h.siren=true;h.lamp=true;ev(inc,'aksi',RUL,lbl('Lampu halaman dan sirine '+lab+' menyala, sehingga kejadiannya tampak jelas bagi sekitar','Yard lights and siren at '+lab+' are on, so the incident is obvious to everyone nearby'));}
  if(a.kunci&&!did(inc,'kunci')){inc.gateWant='terkunci';S.gateManual=null;
    ev(inc,'aksi',RUL,lbl('Gerbang utama cluster DITUTUP dan DIKUNCI otomatis. Hanya satpam yang dapat membukanya','The main cluster gate CLOSES and LOCKS automatically. Only the guard can unlock it'));
    if(a.warga)notify(inc,lbl('seluruh warga','all residents'),lbl('Gerbang utama dikunci sementara karena dugaan pencurian. Hanya satpam yang dapat membukanya.','The main gate is temporarily locked because of a suspected burglary. Only the guard can unlock it.'));
    ai(inc,'dasar',lbl('Gerbang dikunci supaya terduga tidak keluar lewat jalan utama. Kunci ini tidak lepas sendiri: satpam membukanya setelah memeriksa. Kebakaran, banjir, atau gempa tetap membukanya otomatis.','The gate is locked so the suspect cannot leave by the main road. It does not release by itself: the guard opens it after checking. A fire, flood or earthquake still opens it automatically.'));}
  if(a.tetangga&&!did(inc,'tetangga')){
    const ns=nearHouses(h,20);
    ns.forEach(function(n){setAff(inc,n,1,lbl('Tetangga ('+lab+') ada kejadian, jadi waspada','Incident next door ('+lab+'), so on watch'));
      phonePush(inc,lbl('pemilik ','owner of ')+hl(n),lbl('Dugaan pencurian di '+lab+', dekat rumah Anda. Tetap waspada dan tunggu arahan satpam.','Suspected burglary at '+lab+', near your house. Stay alert and wait for the guard’s instructions.'),[n.id]);});
    ev(inc,'aksi',RUL,lbl('Tetangga terdekat (','Nearest neighbours (')+daftarId(ns)+lbl(') menerima alert dan diberi status WASPADA',') receive an alert and are set to WATCH'));
    nearHouses(h,32).forEach(function(n){if(n.lamp===false)n.lampN=true;});
    S.wave.push({x:h.cx,y:h.cy,t:S.t,c:'#B45309'});}
  /* Langsung pada sinyal pertama: semua rumah kosong dikunci, lalu SETIAP rumah
     (kosong maupun berpenghuni) diberi pilihan di HP lewat S.lockSug. */
  if(a.kosong&&!did(inc,'kosong')){
    const kos=HL.filter(function(n){return n!==h&&n.kosong;});
    const k=kunciOtomatis(inc,kos);
    ev(inc,'aksi',RUL,k.length?lbl(k.length+' rumah kosong lain LANGSUNG DIKUNCI otomatis ('+daftarId(k)+')',k.length+' other empty houses are LOCKED automatically right away ('+daftarId(k)+')')
                              :lbl('Rumah kosong lain sudah terkunci, jadi tidak ada yang perlu dikunci otomatis','The other empty houses are already locked, so nothing needed locking'));
    const pilih=HL.filter(function(n){return sensOn(n,'kunci')&&!kunciDiblokir(n);});
    pilih.forEach(function(n){S.lockSug[n.id]=inc.id;});
    const isi=pilih.filter(function(n){return !n.kosong;}).length;
    if(pilih.length)ev(inc,'aksi',SYS,lbl(pilih.length+' pemilik rumah diberi pilihan di HP: rumah kosong tetap kunci atau buka, rumah berpenghuni ('+isi+') kunci atau biarkan',pilih.length+' homeowners get a choice on their phones: empty houses keep locked or unlock, occupied houses ('+isi+') lock or leave it'));
    ai(inc,'dasar',lbl('Hanya rumah KOSONG yang dikunci otomatis, langsung saat sinyal pertama. Rumah berpenghuni tidak dikunci sistem: penghuninya memilih sendiri, karena mengunci orang di dalam rumah berbahaya saat darurat. Semua pemilik tetap bisa membuka kuncinya.','Only EMPTY houses are locked automatically, right at the first signal. Occupied houses are not locked by the system: residents choose for themselves, because locking people inside is dangerous in an emergency. Every owner can still unlock.'));}
  if(a.warga&&!did(inc,'warga'))notify(inc,lbl('seluruh warga','all residents'),lbl('Dugaan pencurian di '+lab+'. Rumah yang sedang kosong dikunci otomatis. Pilih di bawah: kunci atau buka pintu rumah Anda. Tetap waspada dan laporkan orang mencurigakan ke satpam.','Suspected burglary at '+lab+'. Empty houses were locked automatically. Choose below: lock or unlock your door. Stay alert and report anyone suspicious to the guard.'),null,'pilihkunci');
  if(a.pengurus&&!did(inc,'pengurus'))notify(inc,lbl('pengurus','the committee'),lab+lbl(' status Siaga ',' is at level ')+lvl);
  if(a.pemilik&&!did(inc,'pemilik'))notify(inc,lbl('pemilik ','owner of ')+lab,lbl('ada kejadian di rumah Anda, harap konfirmasi','something is happening at your house, please confirm'));
  if(a.saranPolisi&&!did(inc,'polisi')){
    ai(inc,'saran',lbl('Saran untuk satpam: hubungi polisi (110). Menelepon tetap keputusan manusia.','Advice for the guard: call the police (110). Making the call stays a human decision.'));
    ev(inc,'aksi',SYS,lbl('Saran ke satpam: hubungi polisi (110) setelah verifikasi','Advice to the guard: call the police (110) after verification'));}
}
TYPE.maling.lv={
  1:function(i){applyActions(i,1);setAff(i,H[i.house],1,lbl('Dugaan pencurian','Suspected burglary'));},
  2:function(i){applyActions(i,2);setAff(i,H[i.house],2,lbl('Siaga 2: dugaan pencurian','Level 2: suspected burglary'));},
  3:function(i){applyActions(i,3);setAff(i,H[i.house],3,lbl('DARURAT: ancaman dikonfirmasi','EMERGENCY: threat confirmed'));}};
TYPE.palsu.lv=TYPE.maling.lv;

/* verifikasi manusia + eskalasi */
/* Batas verifikasi. Kebakaran memberi satpam paling lama 2 menit (TYPE.verif);
   yang lain memakai pengaturan umum S.delay.verif. */
function verifLimit(inc,role){const v=TYPE[inc.type].verif;return (v&&role==='satpam')?v:S.delay.verif;}
function requestVerify(inc,role){
  inc.round++;const round=inc.round,lim=verifLimit(inc,role);
  inc.verify={role:role,round:round,deadline:S.t+lim,done:false};
  inc.state='menunggu';
  if(!inc.needHuman){inc.needHuman=true;S.metrics.butuh++;}
  ev(inc,'verifikasi',SYS,role==='pemilik'?lbl('Pemilik diminta konfirmasi, batas '+lim+' dtk','The owner is asked to confirm, limit '+lim+' s'):lbl('Menunggu verifikasi '+ROLE[role].short+', batas '+lim+' dtk'+(lim>=120?' (maks. 2 menit)':''),'Waiting for '+ROLE[role].short+' to verify, limit '+lim+' s'+(lim>=120?' (2 minutes max)':'')));
  incAfter(inc,lim,function(){if(inc.verify&&inc.verify.round===round&&!inc.verify.done)escalate(inc);});
  mark('alerts');
}
function escalate(inc){
  const cur=inc.verify.role;S.metrics.eskalasi++;
  if(cur==='satpam'){ev(inc,'verifikasi',SYS,lbl('Satpam belum merespons, kasus naik ke pengurus','The guard has not responded, so the case moves up to the committee'));ai(inc,'dasar',lbl('Tidak ada respons satpam dalam batas waktu, jadi kasusnya naik ke pengurus. Sistem tidak menambah aksi berisiko sendiri.','The guard did not respond within the limit, so the case moves up to the committee. The system adds no risky action of its own.'));requestVerify(inc,'pengurus');}
  else if(cur==='pengurus'&&!inc.cluster){ev(inc,'verifikasi',SYS,lbl('Pengurus belum merespons, pemilik rumah diberi tahu','The committee has not responded, so the homeowner is told'));notify(inc,lbl('pemilik ','owner of ')+(inc.house?hl(H[inc.house]):lbl('cluster','the cluster')),lbl('belum ada petugas yang merespons, mohon cek langsung','no officer has responded yet, please check in person'));requestVerify(inc,'pemilik');}
  else{inc.verify.done=true;inc.state='tanpa_respon';
    ev(inc,'verifikasi',SYS,lbl('Tidak ada respons manusia sama sekali. Status dipertahankan, dan satpam disarankan menelepon manual','Nobody responded at all. The status is kept, and the guard is advised to phone manually'));
    ai(inc,'tidak',lbl('Sistem TIDAK mengambil keputusan berisiko, seperti memanggil polisi atau damkar, tanpa manusia.','The system does NOT take a risky decision, such as calling the police or the fire brigade, without a person.'));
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
function routeTo(h){const f=frontPt(h),ry=h.road;const pts=[];
  /* titik di sumbu boulevard pada sebuah jalan; di jalan yang punya bundaran besar
     itu tepi cincin di sisi rumah tujuan, bukan pusat simpang (pulau tugu) */
  const jx=function(c){return (typeof BUNDAR!=='undefined'&&c===BUNDAR.y)?BUNDAR.x+(f[0]>=BUNDAR.x?1:-1)*(BUNDAR.rLuar+1):60;};
  /* kalau satpam sudah keluar dari pelataran gerbang, dia naik ke jalan
     terdekat dulu, baru menyusuri boulevard */
  if(Math.abs(S.sp.y-GATE.y)>8&&Math.abs(S.sp.y-ry)>3){const cy=nearRoad(S.sp.y);pts.push([S.sp.x,cy],[jx(cy),cy]);}
  pts.push([jx(ry),ry],[f[0],ry],f);
  /* jangan menembus pulau tugu di bundaran besar: memutar di jalur cincin */
  return typeof kelilingBundar==='function'?kelilingBundar(S.sp,pts):pts;}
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
   /* Pemilik: "palsu" menutup insiden; "nyata" (atau pilihan lain) = ancaman dikonfirmasi
      pemilik, lalu jalur yang sama dengan konfirmasi satpam. Dulu pilihan pemilik diabaikan
      dan SELALU menutup sebagai alarm palsu. */
   if(who==='pemilik'&&o==='palsu'){ev(inc,'verifikasi',PEMILIK,lbl('Pemilik menyatakan: "Itu kami, aman"','The owner says: "That is us, all fine"'));closeInc(inc,'palsu',PEMILIK);return;}
   if(who==='pemilik'){L=PEMILIK;o='nyata';}
   if(o==='palsu'){ev(inc,'verifikasi',L,lbl('Dinyatakan alarm palsu','Declared a false alarm'));closeInc(inc,'palsu',L);}
   else if(o==='cek'){ev(inc,'verifikasi',L,lbl('Cek lapangan dulu, satpam menuju '+lab,'Check on site first, the guard heads to '+lab));inc.state='cek_lapangan';
     dispatchSatpam(h,function(){if(inc.closed)return;
       ev(inc,'tindak',SATPAM,lbl('Satpam tiba di '+lab+': jendela belakang terbuka paksa dan ada jejak di halaman belakang (skrip simulasi)','Guard arrives at '+lab+': the back window has been forced and there are tracks in the back yard (scripted)'));
       ai(inc,'korelasi',lbl('Laporan lapangan cocok dengan sinyal sensor, jadi dugaannya makin kuat. Keputusan satpam diminta lagi.','The field report matches the sensor signals, so the case is stronger. The guard is asked to decide again.'));
       requestVerify(inc,'satpam');});}
   else{ev(inc,'verifikasi',L,lbl('Ancaman dikonfirmasi','Threat confirmed'));inc.state='ditangani';raise(inc,3);
     if(!nearSatpam(h))dispatchSatpam(h,function(){if(inc.closed)return;ev(inc,'tindak',SATPAM,lbl('Satpam tiba di '+lab+'. Area diamankan (skrip simulasi)','Guard arrives at '+lab+'. The area is secured (scripted)'));if(S.intr&&S.intr.inc===inc.id){S.intr.moving=false;S.intr.cornered=true;}});
     else ev(inc,'tindak',SATPAM,lbl('Satpam sudah berada di lokasi','The guard is already on site'));}
 },
 kebakaran:function(inc,o,who,L){
   const h=H[inc.house],lab=hl(h);
   if(who==='pemilik'&&o==='palsu'){ev(inc,'verifikasi',PEMILIK,lbl('Pemilik menyatakan: "Hanya asap masak, saya aman"','The owner says: "Just cooking smoke, I am fine"'));closeInc(inc,'palsu',PEMILIK);return;}
   if(who==='pemilik'){L=PEMILIK;o='nyata';}
   if(o==='palsu'){ev(inc,'verifikasi',L,lbl('Dinyatakan alarm palsu, bukan api','Declared a false alarm, not a fire'));closeInc(inc,'palsu',L);}
   else{ev(inc,'verifikasi',L,lbl('Api dikonfirmasi, satpam menghubungi damkar (113)','Fire confirmed, the guard calls the fire brigade (113)'));inc.state='ditangani';raise(inc,3);
     dispatchSatpam(h,function(){if(inc.closed)return;ev(inc,'tindak',SATPAM,lbl('Satpam tiba di '+lab+' dan memandu penghuni ke titik kumpul','Guard arrives at '+lab+' and guides the residents to the assembly point'));});}
 },
 banjir:function(inc,o,who,L){
   if(o==='kirim'){ev(inc,'verifikasi',L,lbl('Peringatan evakuasi disetujui','Evacuation warning approved'));inc.state='ditangani';inc.warned=true;
     const ns=HL.filter(function(h){return inc.aff[h.id]&&inc.aff[h.id].lvl>=1;});
     notify(inc,lbl('pemilik ','owners of ')+ns.map(function(h){return h.id;}).join(', '),lbl('air mendekat, siapkan evakuasi ke titik kumpul','water is coming, prepare to move to the assembly point'));
     const ev2=HL.filter(function(h){return h.evak;}).map(function(h){return h.id;});
     ai(inc,'saran',lbl('Rumah dengan penghuni yang butuh bantuan evakuasi: '+ev2.join(', ')+'. Info ini hanya tampil bagi satpam selama insiden aktif.','Houses with residents who need help evacuating: '+ev2.join(', ')+'. This is visible to the guard only while the incident is active.'));
     ev(inc,'tindak',SYS,lbl('Daftar rumah yang butuh bantuan evakuasi ditampilkan ke satpam','The list of houses needing evacuation help is shown to the guard'));}
   else{ev(inc,'verifikasi',L,lbl('Ditahan dulu dan dipantau','Held for now and monitored'));inc.state='dipantau';ai(inc,'dasar',lbl('Dipantau. Kalau levelnya naik, sistem meminta verifikasi lagi.','Monitoring. If the level rises, the system asks for verification again.'));}
 },
 gempa:function(inc,o,who,L){
   if(o==='palsu'){ev(inc,'verifikasi',L,lbl('Dinyatakan bukan gempa','Declared not an earthquake'));closeInc(inc,'palsu',L);}
   else{ev(inc,'verifikasi',L,lbl('Gempa dikonfirmasi, prosedur titik kumpul dimulai','Earthquake confirmed, the assembly point procedure starts'));inc.state='ditangani';raise(inc,3);}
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
  const summary=S.net
    ?lbl('Ringkasan AI: ','AI summary: ')+TYPE[inc.type].nama+(inc.house?lbl(' di ',' at ')+hl(H[inc.house]):lbl(' (tingkat cluster)',' (cluster level)'))+lbl(', durasi ',', duration ')+dur(S.t-inc.start)+lbl(', skor puncak ',', peak score ')+inc.score.toFixed(2)+'.'
    :lbl('Ringkasan AI tidak tersedia karena internet putus. Pakai linimasa.','No AI summary because the internet is down. Use the timeline.');
  ev(inc,'selesai',who||SYS,RES[result]||lbl('Ditutup','Closed'));
  ai(inc,'ringkas',summary);
  if(typeof aiSummary==='function')aiSummary(inc);
  if(inc.type==='medis')S.med=null;
  if(/^(palsu|ditahan|dicatat|tidak_terdeteksi)$/.test(result)){const pl=pulihkanPintu(inc);
    if(pl.length)ev(inc,'aksi',RUL,lbl('Bukan kejadian nyata, jadi kunci pintu '+daftarId(pl)+' dikembalikan seperti sebelum insiden','Not a real event, so the door locks at '+daftarId(pl)+' go back to how they were before the incident'));}
  else inc.doorPrev=null;
  Object.keys(S.lockSug).forEach(function(k){if(S.lockSug[k]===inc.id)delete S.lockSug[k];});
  if(inc.house){const h=H[inc.house];h.siren=false;h.lamp=false;h.fire=false;}
  if(inc.cluster)HL.forEach(function(h){h.siren=false;});
  inc.cut.forEach(function(h){if(!h.power){h.power=true;ev(inc,'aksi',SYS,lbl('Listrik '+hl(h)+' dipulihkan: relay ditutup setelah dikonfirmasi pengurus (simulasi)','Power restored at '+hl(h)+': the relay closes once the committee confirms (simulated)'));}});
  if(S.intr&&S.intr.inc===inc.id)S.intr=null;
  if(inc.type==='banjir')S.flood=null;
  if(inc.type==='gempa'){S.quake=null;S.shake=0;HL.forEach(function(h){h.roll=null;});}
  if(inc.type==='petir'){S.petir=null;}
  HL.forEach(function(h){Object.keys(h.sens).forEach(function(k){const s=h.sens[k];if(s.state==='alert'&&(!inc.house||h.id===inc.house||active().length===0||inc.cluster))s.state='online';});});
  for(let i=Q.length-1;i>=0;i--)if(Q[i].inc===inc.id)Q.splice(i,1);
  if(inc.house&&inc.type!=='sensor'&&!S.sp.path&&Math.hypot(S.sp.x-POSJAGA.x,S.sp.y-POSJAGA.y)>2){
    const cy=nearRoad(S.sp.y);moveTo(S.sp,[[S.sp.x,cy],[60,cy],[60,gy(6)],[POSJAGA.x,POSJAGA.y]],4,null);}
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
    if(S.safetyNoted!==fo.id){S.safetyNoted=fo.id;
      ev(fo,'aksi',RUL,lbl('Aturan keselamatan menang: gerbang TETAP DIBUKA karena '+TYPE[fo.type].nama.toLowerCase()+'. Permintaan kunci dari insiden lain ditunda','The safety rule wins: the gate STAYS OPEN because of '+TYPE[fo.type].nama.toLowerCase()+'. The lock requested by the other incident is postponed'));
      ai(fo,'dasar',lbl('Prioritasnya, keselamatan jiwa di atas keamanan properti. Kunci gerbang ditunda selama jalur evakuasi masih dibutuhkan.','The priority is life safety over property security. The gate lock waits for as long as the evacuation route is needed.'));}
    want='terbuka';why=lbl('Aturan keselamatan','Safety rule');
  }
  if(S.gateManual==='terbuka'&&want!=='terbuka'){want='terbuka';why=lbl('Dibuka manual atau batas waktu kunci habis','Opened manually, or the lock limit ran out');}
  if(want!==S.gate){S.gate=want;S.gateSince=S.t;S.gateWhy=why;mark('gate','houses');}
}
/* Kunci gerbang karena maling TIDAK lepas sendiri: hanya satpam yang membukanya.
   Setelah S.delay.lepas detik satpam diingatkan sekali. Kebakaran, banjir, dan
   gempa tetap membukanya lewat forceOpen di applyGate. */
function tickGate(){
  if(S.gate==='terkunci'&&S.t-S.gateSince>=S.delay.lepas&&S.gateRemind!==S.gateSince){
    S.gateRemind=S.gateSince;
    const inc=act1(function(i){return i.gateWant==='terkunci';});
    ev(inc||null,'aksi',SYS,lbl('Gerbang sudah terkunci '+S.delay.lepas+' dtk. Kunci ini tidak lepas sendiri, jadi satpam diingatkan untuk membukanya begitu aman','The gate has been locked for '+S.delay.lepas+' s. It does not release by itself, so the guard is reminded to open it once it is safe'));
    phonePush(inc||null,lbl('pos satpam','the guard post'),lbl('Gerbang utama masih terkunci. Buka dari dashboard begitu aman.','The main gate is still locked. Open it from the dashboard once it is safe.'));
  }
}
function act1(f){return active().find(f);}
function gateManualOpen(){
  if(S.role!=='satpam'){if(S.gate!=='terbuka')toast(lbl('Hanya satpam yang dapat membuka gerbang yang terkunci.','Only the guard can unlock the gate.'));return;}
  if(S.gate==='terbuka')return;
  S.gateManual='terbuka';const inc=act1(function(i){return i.gateWant;});
  ev(inc||null,'aksi',ROLE[S.role].short,ROLE[S.role].short+lbl(' membuka gerbang secara manual',' opened the gate manually'));applyGate();
}
function gateRelock(){
  if(S.role!=='satpam')return;
  const inc=act1(function(i){return i.gateWant==='terkunci'||i.gateWant==='ditahan';});
  if(!inc||!S.gateManual)return;
  S.gateManual=null;S.gateSince=S.t;ev(inc,'aksi',ROLE[S.role].short,ROLE[S.role].short+lbl(' mengunci ulang gerbang',' locked the gate again'));applyGate();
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
      incAfter(inc,2,function(){ev(inc,'konfirmasi','AI',lbl('Pergerakan berhenti di dekat tembok '+(it.dir>0?'timur':'barat')+': kemungkinan mencoba memanjat','Movement stopped near the '+(it.dir>0?'east':'west')+' wall: possibly trying to climb over'));ai(inc,'korelasi',lbl('Pergerakan berhenti di tembok perimeter. Gerbang utama tidak menjadi jalur keluar.','Movement stopped at the perimeter wall. The main gate is not the way out.'));});
      incAfter(inc,40,function(){if(inc.lvl===0)closeInc(inc,inc.score===0?'tidak_terdeteksi':'dicatat');});}
  }
}
function sight(inc,n){
  const cam=sensOn(n,'cctv');const dirn=S.intr.dir>0?lbl('timur','east'):lbl('barat','west');
  if(cam){
    cam.state='alert';cam.last=clock();
    ev(inc,'deteksi','CCTV AI '+n.id,lbl('Orang bergerak di jalur belakang '+hl(n)+' ','A person is moving along the back lane of '+hl(n)+''));
    incAfter(inc,S.delay.ai,function(){evidence(inc,0.10,lbl('Pergerakan berlanjut terlihat di '+hl(n)+', arah '+dirn,'Movement continues past '+hl(n)+', heading '+dirn),'korelasi');
      if(inc.lvl>=1)setAff(inc,n,1,lbl('Jalur pergerakan terduga, jadi waspada','On the suspect\u2019s likely path, so on watch'));recompute();});
  }else{
    ev(inc,'konfirmasi','AI',lbl('Tidak ada kamera aktif di '+hl(n)+', jadi titik buta. Posisinya hanya diperkirakan dari kecepatan gerak','No active camera at '+hl(n)+', so this is a blind spot. The position is only estimated from the movement speed'));
    ai(inc,'korelasi',lbl(hl(n)+' tanpa kamera, jadi pergerakannya tidak terkonfirmasi dan arahnya hanya perkiraan ke '+dirn+'.',hl(n)+' has no camera, so the movement is unconfirmed and the direction towards the '+dirn+' is only an estimate.'));
    if(inc.lvl>=1){setAff(inc,n,1,lbl('Jalur pergerakan terduga, jadi waspada','On the suspect\u2019s likely path, so on watch'));recompute();}
  }
}

/* ---------- skenario ---------- */
function trigger(inc,h,key,delay,text,w,kind){
  incAfter(inc,delay,function(){
    const s=h.sens[key];
    if(!s){if(!inc.noteMissing){inc.noteMissing={};}if(!inc.noteMissing[key]){inc.noteMissing[key]=1;ai(inc,'konteks',lbl(hl(h)+' tidak punya '+SENS[key].n.toLowerCase()+', jadi sinyal ini tidak ada.',hl(h)+' has no '+SENS[key].n.toLowerCase()+', so this signal does not exist.'));}return;}
    if(s.state==='offline'){ev(inc,'deteksi',SYS,SENS[key].n+' '+hl(h)+lbl(' OFFLINE, sinyalnya tidak diterima',' OFFLINE, the signal is not received'));ai(inc,'tidak',SENS[key].n+lbl(' offline, jadi sinyal ini hilang dan jadi titik buta.',' is offline, so this signal is lost and becomes a blind spot.'));return;}
    s.state='alert';s.last=clock();
    ev(inc,'deteksi',SENSOR,text);mark('houses');
    if(key==='cctv'&&typeof aiCam==='function')aiCam(inc,h,inc.type==='palsu'?'kucing':(inc.type==='kebakaran'?'asap':'orang'));
    incAfter(inc,S.delay.ai,function(){evidence(inc,w,text,kind||'sinyal');});
  });
}
/* o.house: rumah yang ditunjuk langsung (mis. oleh deteksi kamera). Tanpa o,
   dipakai rumah target dari kontrol simulasi seperti biasa. */
function pickTarget(o){if(o&&o.house&&H[o.house])return H[o.house];return (S.target&&S.target!=='acak')?H[S.target]:pick(HL);}

/* o (opsional): {house, cctvText, frame}. Dipakai deteksi kamera (10_cctv_detect.js)
   supaya alur maling yang sama dimulai dari rumah yang kameranya melihat orang,
   dengan teks sinyal yang memuat skor detektor dan foto aslinya untuk Astra. */
function startMaling(o){
  o=o||{};
  /* Skenario bawaan: rumah ditinggal pemiliknya. o.kosong===false = pemilik di
     rumah, jadi pintunya tidak dikunci otomatis. */
  const h=pickTarget(o);if(o.kosong===false)h.kosong=false;else h.kosong=true;
  const inc=openInc('maling',h.id,{real:true,camFrame:o.frame||null});
  ai(inc,'dasar',lbl(hl(h)+': sensor aktif '+onlineList(h)+'. Semua rumah punya perlindungan yang sama.',
                     hl(h)+': active sensors are '+onlineList(h)+'. Every house has identical protection.'));
  S.intr=makeIntruder(inc,h);
  if(h.sens.cctv){trigger(inc,h,'cctv',0,o.cctvText||lbl('Kamera luar '+hl(h)+': orang tak dikenal di halaman belakang','Outdoor camera at '+hl(h)+': unknown person in the back yard'),0.45);}
  trigger(inc,h,'jendela',2,lbl('Sensor jendela '+hl(h)+': getaran kuat dan kontak terbuka','Window sensor at '+hl(h)+': strong vibration and the contact is open'),0.25);
  trigger(inc,h,'pintu',5,lbl('Kontak pintu belakang '+hl(h)+': dibuka paksa','Back door contact at '+hl(h)+': forced open'),0.35);
  trigger(inc,h,'pir',7,lbl('Sensor gerak dalam rumah '+hl(h)+': ada gerakan saat rumah kosong','Indoor motion sensor at '+hl(h)+': movement while the house is empty'),0.15);
  incAfter(inc,8,function(){if(S.intr)S.intr.moving=true;});
  incAfter(inc,9,function(){if(inc.lvl===0&&inc.score===0)ai(inc,'tidak',lbl('Belum ada sinyal diterima dari '+hl(h)+' karena sensornya tidak ada atau offline. Sistem belum tahu ada kejadian.','No signal has arrived from '+hl(h)+' because its sensors are missing or offline. The system does not know anything is happening.'));});
  return inc;
}
function startKebakaran(o){
  o=o||{};
  const h=pickTarget(o);
  const inc=openInc('kebakaran',h.id,{camFrame:o.frame||null});
  ai(inc,'dasar',lbl(hl(h)+': sensor aktif '+onlineList(h)+'. Semua rumah punya perlindungan yang sama.',
                     hl(h)+': active sensors are '+onlineList(h)+'. Every house has identical protection.'));
  trigger(inc,h,'asap',0,lbl('Detektor asap '+hl(h)+': asap terdeteksi di ruang tengah atau dapur','Smoke detector at '+hl(h)+': smoke in the living room or kitchen'),0.40);
  trigger(inc,h,'asap',3,lbl('Detektor '+hl(h)+': suhu naik cepat, sekitar 18°C per menit (nilai contoh)','Detector at '+hl(h)+': temperature rising fast, about 18°C per minute (example value)'),0.30);
  trigger(inc,h,'cctv',5,o.cctvText||lbl('Kamera luar '+hl(h)+': asap tebal dari atap ','Outdoor camera at '+hl(h)+': thick smoke from the roof'),0.35);
  return inc;
}
TYPE.kebakaran.lv={
 1:function(i){const h=H[i.house];
   ev(i,'aksi',RUL,lbl('Alert kebakaran dikirim ke pos satpam ('+hl(h)+')','Fire alert sent to the guard post ('+hl(h)+')'));
   notify(i,lbl('pemilik ','owner of ')+hl(h),lbl('terdeteksi asap di rumah Anda','smoke detected at your house'));
   notify(i,lbl('pengurus','the committee'),hl(h)+lbl(' dugaan kebakaran',' suspected fire'));
   setAff(i,h,1,lbl('Dugaan kebakaran','Suspected fire'));},
 2:function(i){const h=H[i.house];h.siren=true;h.lamp=true;h.fire=true;i.forceOpen=true;
   setAff(i,h,2,lbl('Siaga 2: dugaan kebakaran','Level 2: suspected fire'));
   if(sensOn(h,'listrik')){h.power=false;i.cut.push(h);ev(i,'aksi',RUL,lbl('Listrik '+hl(h)+' diputus lewat relay. Aksi ini pelindung dan bisa dipulihkan','Power at '+hl(h)+' cut by relay. This is a protective action and can be undone'));}
   else ai(i,'saran',lbl('Rumah ini tanpa relay listrik, jadi minta penghuni mematikan MCB kalau aman.','This house has no power relay, so ask the residents to switch off the breaker if it is safe.'));
   const ns=nearHouses(h,20);
   ns.forEach(function(n){setAff(i,n,1,lbl('Tetangga ada kebakaran, jadi waspada','Fire next door, so on watch'));
     phonePush(i,lbl('pemilik ','owner of ')+hl(n),lbl('Dugaan kebakaran di '+hl(h)+', dekat rumah Anda. Bersiap keluar bila diminta.','Suspected fire at '+hl(h)+', near your house. Be ready to leave if asked.'),[n.id]);});
   ev(i,'aksi',RUL,lbl('Sirine rumah menyala, gerbang DIBUKA untuk akses damkar dan ambulans, dan tetangga terdekat menerima alert dan diberi WASPADA','The house siren sounds, the gate OPENS for the fire brigade and ambulance, and the nearest neighbours receive an alert and are set to WATCH'));
   const nb=bukaOtomatis(i,ns);
   if(nb.length)ev(i,'aksi',RUL,lbl('Kunci pintu tetangga terdekat ('+daftarId(nb)+') juga DILEPAS otomatis supaya mudah keluar. Pintunya tidak didorong terbuka','The door locks of the nearest neighbours ('+daftarId(nb)+') are also RELEASED automatically so leaving is easy. The doors are not pushed open'));
   if(sensOn(h,'kunci')){simpanPintu(i,h);h.door='dibuka otomatis';ev(i,'aksi',RUL,lbl('Asap dan panas terkonfirmasi, jadi kunci pintu '+hl(h)+' DIBUKA otomatis. Pintu tidak dibuka lebar supaya api tidak dapat udara, dan penghuni cukup mendorongnya','Smoke and heat are confirmed, so the door lock at '+hl(h)+' OPENS automatically. The door is not flung wide, which would feed the fire air; residents just push it'));}
   else ai(i,'saran',lbl(hl(h)+' tanpa kunci pintar, jadi pintu dibuka manual dari dalam.',hl(h)+' has no smart lock, so the door is opened by hand from inside.'));
   S.wave.push({x:h.cx,y:h.cy,t:S.t,c:'#C2410C'});
   i.gateWant=null;applyGate();},
 3:function(i){const h=H[i.house];
   setAff(i,h,3,lbl('DARURAT: api dikonfirmasi','EMERGENCY: fire confirmed'));
   nearHouses(h,20).forEach(function(n){setAff(i,n,2,lbl('Evakuasi pencegahan, tetangga kebakaran','Precautionary evacuation, fire next door'));});
   ev(i,'aksi',RUL,lbl('Tetangga terdekat diminta evakuasi pencegahan ke titik kumpul','The nearest neighbours are asked to move to the assembly point as a precaution'));
   ai(i,'saran',lbl('Saran untuk satpam: hubungi damkar (113). Menelepon tetap keputusan manusia.','Advice for the guard: call the fire brigade (113). Making the call stays a human decision.'));}
};

function startBanjir(){
  if(S.flood){toast(lbl('Simulasi banjir sudah berjalan.','The flood simulation is already running.'));return;}
  const inc=openInc('banjir',null,{cluster:true});
  S.flood={inc:inc.id,start:S.t,w:0.10,rain:0,score:0,cat:'RENDAH',nrm:0,seen:{}};
  const rendah=HL.filter(function(h){return zona(h)==='rendah';}).map(function(h){return h.id;}).join(', ');
  ev(inc,'deteksi',bmkgSrc(),lbl('Prakiraan hujan lebat 1 sampai 3 jam ke depan di wilayah cluster ('+bmkgTag()+'). Tinggi air saluran mulai naik','Heavy rain forecast for the next 1 to 3 hours over the cluster ('+bmkgTag()+'). The channel water level is rising'));
  ai(inc,'sinyal',lbl('Masukannya: prakiraan hujan BMKG ('+bmkgTag()+'), tinggi air saluran dari sensor, CCTV jalan dengan patok warna, dan elevasi tiap rumah.','The inputs are the BMKG rain forecast ('+bmkgTag()+'), the channel water level from a sensor, the street camera with its colour gauge, and each house\u2019s elevation.'));
  ai(inc,'konteks',lbl('Kontur cluster: tanah turun ke barat, ke arah saluran. Zona rendah ('+rendah+') terdampak lebih dulu, sedangkan zona timur relatif aman.','Cluster contours: the ground slopes west, towards the channel. The low zone ('+rendah+') is hit first, while the eastern zone stays relatively safe.'));
  ai(inc,'dasar',lbl('Indikator potensi banjir memakai aturan sederhana: 35% hujan, 45% muka air saluran, 20% risiko lokasi. Belum divalidasi data lapangan.','The flood indicator uses a simple rule: 35% rain, 45% channel level, 20% location risk. It has not been validated against field data.'));
  ai(inc,'tidak',lbl('Kalau sensor air sebuah rumah mati, statusnya hanya diperkirakan dari elevasi dan tetangga, jadi kurang andal.','If a house\u2019s water sensor is dead, its status is only estimated from elevation and its neighbours, which is less reliable.'));
  return inc;
}
TYPE.banjir.lv={
 1:function(i){ev(i,'aksi',RUL,lbl('Peringatan dini ke pos satpam dan pengurus, potensi banjir meningkat','Early warning to the guard post and the committee, flood risk is rising'));notify(i,lbl('pengurus','the committee'),lbl('potensi banjir '+S.flood.cat+' menurut aturan sederhana','flood risk '+S.flood.cat+' by the simple rule'));},
 2:function(i){i.forceOpen=true;ev(i,'aksi',RUL,lbl('Siaga banjir: gerbang DIBUKA sebagai jalur evakuasi, dan sirine ringan dibunyikan di area rendah','Flood alert: the gate OPENS as an evacuation route, and a soft siren sounds in the low area'));applyGate();petaBanjir(i);},
 3:function(i){ev(i,'aksi',RUL,lbl('Awas, ada rumah yang kemasukan air, jadi relay listrik rumah itu diputus. Aksi ini pelindung dan bisa dipulihkan','Warning: water has entered a house, so that house\u2019s power relay is cut. This is protective and can be undone'));petaBanjir(i);}
};
/* Peta area terdampak untuk satpam: rumah yang SUDAH kena air (Siaga 2+) dan
   yang BERPOTENSI kena (air mendekat), dari kontur + sensor + patok. Keputusan
   evakuasi tetap di pengurus. */
function petaBanjir(i){
  const kena=HL.filter(function(h){return i.aff[h.id]&&i.aff[h.id].lvl>=2;}),pot=HL.filter(function(h){return i.aff[h.id]&&i.aff[h.id].lvl===1;});
  const t=lbl('Terdampak: '+(daftarId(kena)||'-')+'. Berpotensi: '+(daftarId(pot)||'-')+'.','Affected: '+(daftarId(kena)||'-')+'. At risk: '+(daftarId(pot)||'-')+'.');
  phonePush(i,lbl('pos satpam','the guard post'),lbl('Peta area banjir. ','Flood area map. ')+t,null,'peta');
  ev(i,'aksi',SYS,lbl('Peta area terdampak dikirim ke satpam. ','The affected-area map was sent to the guard. ')+t);
}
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
  f.cat=f.score>=0.65?lbl('TINGGI','HIGH'):(f.score>=0.35?lbl('SEDANG','MEDIUM'):lbl('RENDAH','LOW'));
  /* Ambangnya sama dengan patok warna yang digambar di kedua peta, jadi
     apa yang dibaca AI lewat kamera dan apa yang terlihat penonton selalu
     cerita yang sama. */
  const pk=f.w<PATOK_AMBANG[0]?'hijau':(f.w<PATOK_AMBANG[1]?'kuning':'merah');
  if(pk!==f.patok){f.patok=pk;if(pk!=='hijau'&&typeof aiRoadCam==='function')aiRoadCam(inc,pk,f.w);}
  let maxL=0;
  HL.forEach(function(h){
    const d=f.w-elev(h.cx,h.cy);
    const l=d>=0.30?3:(d>=0?2:(d>=-0.20?1:0));
    const est=!sensOn(h,'banjir');
    if(l>0)setAff(inc,h,l,(l===3?lbl('Air masuk rumah','Water inside the house'):(l===2?lbl('Air di halaman','Water in the yard'):lbl('Air mendekat','Water approaching')))+(est?lbl(' (estimasi, tanpa sensor)',' (estimated, no sensor)'):''),true);
    else if(inc.aff[h.id])delete inc.aff[h.id];
    if(l>h.fld){
      const first=h.fld===0;h.fld=l;
      phonePush(inc,lbl('pemilik ','owner of ')+hl(h),l===3?lbl('Air sudah masuk rumah. Matikan listrik bila aman, naik ke lantai atas atau ke titik kumpul.','Water is inside the house. Switch off the power if it is safe, go upstairs or to the assembly point.')
        :(l===2?lbl('Air sudah di halaman rumah Anda. Pindahkan barang berharga dan bersiap evakuasi.','Water has reached your yard. Move valuables up and get ready to evacuate.')
               :lbl('Rumah Anda berisiko banjir: air mendekat menurut kontur dan sensor. Bersiap.','Your house is at flood risk: water is approaching by the contours and sensors. Be ready.')),[h.id]);
      if(!f.seen['alert'+l]){f.seen['alert'+l]=1;ev(inc,'aksi',RUL,lbl('Alert berbasis risiko dikirim ke HP rumah yang ','Risk-based alerts go to the phones of houses that are ')+(l===3?lbl('kemasukan air','taking in water'):(l===2?lbl('halamannya tergenang','flooded in the yard'):lbl('berpotensi terdampak','at risk'))));}
      if(l>=2){ev(inc,l===3?'aksi':'deteksi',est?'AI':lbl('Sensor air','Water sensor'),(est?lbl('Perkiraan tanpa sensor: ','Estimated, no sensor: '):'')+hl(h)+(l===3?lbl(': air melewati lantai rumah',': water is over the floor'):lbl(': air masuk halaman',': water has entered the yard')));}
      else if(!f.seen.first){f.seen.first=1;ev(inc,'deteksi',lbl('Sensor air','Water sensor'),lbl('Muka air mendekati batas halaman di '+hl(h),'The water level is nearing the yard boundary at '+hl(h)));}
      if(first&&est&&l>=1&&!f.seen['e'+h.id]){f.seen['e'+h.id]=1;ai(inc,'korelasi',lbl(hl(h)+' tanpa sensor air, jadi statusnya diperkirakan dari elevasi dan rumah sekitar.',hl(h)+' has no water sensor, so its status is estimated from elevation and nearby houses.'));}
      if(l===3&&h.power&&sensOn(h,'listrik')){h.power=false;inc.cut.push(h);ev(inc,'aksi',RUL,lbl('Relay memutus listrik '+hl(h)+' karena air sudah di dalam rumah','The relay cuts power at '+hl(h)+' because water is inside the house'));}
      else if(l===3&&!sensOn(h,'listrik')){ai(inc,'saran',lbl(hl(h)+' tanpa relay, jadi minta penghuni mematikan MCB kalau aman.',hl(h)+' has no relay, so ask the residents to switch off the breaker if it is safe.'));}
    }
    maxL=Math.max(maxL,l);
  });
  if(f.score>=0.35&&inc.lvl<1)raise(inc,1);
  if((f.score>=0.65||maxL>=2)&&inc.lvl<2)raise(inc,2);
  if(maxL>=3&&inc.lvl<3)raise(inc,3);
  recompute();mark('ai','floodmeter');
  if(tau>130&&!f.ended){f.ended=true;ev(inc,'tindak',SYS,lbl('Air surut. Menunggu satpam menutup insiden','The water has receded. Waiting for the guard to close the incident'));inc.state='mereda';inc.cut.forEach(function(h){});
    incAfter(inc,40,function(){closeInc(inc,'reda');});}
}

function startGempa(){
  if(S.quake){toast(lbl('Simulasi gempa sudah berjalan.','The earthquake simulation is already running.'));return;}
  const inc=openInc('gempa',null,{cluster:true,hits:[]});
  const epi={x:-48,y:78};
  S.quake={inc:inc.id,start:S.t,epi:epi,confirmed:false,n:0};
  ai(inc,'dasar',lbl('Ini RESPONS CEPAT setelah guncangan, dari sensor getar dan info gempa BMKG, bukan prediksi. Integrasi dengan peringatan dini gempa resmi BMKG (InaEEWS) masih rencana, tergantung ketersediaan dan izin akses.','This is a FAST RESPONSE after shaking, from the shake sensors and BMKG quake data, not a prediction. Integration with BMKG\u2019s official earthquake early warning (InaEEWS) is still planned, subject to availability and authorised access.'));
  incAfter(inc,9,function(){const g=bmkgQuake();
    ev(inc,'konfirmasi',bmkgSrc('gempa'),lbl('Info gempa: M'+g.mag+', '+g.wilayah+', kedalaman '+g.dalam+' ('+bmkgTag('gempa')+')','Quake data: M'+g.mag+', '+g.wilayah+', depth '+g.dalam+' ('+bmkgTag('gempa')+')'));
    ai(inc,'korelasi',lbl('Info gempa BMKG cocok dengan getaran sensor lokal, jadi konfirmasinya makin kuat.','The BMKG quake data matches the local shake sensors, which strengthens the confirmation.'));});
  ai(inc,'korelasi',lbl('Aturannya, satu sensor saja tidak cukup. Butuh minimal '+S.delay.gempa+' titik aktif dalam 5 detik untuk membedakan gempa dari truk lewat.','The rule is that one sensor is not enough. At least '+S.delay.gempa+' points must fire within 5 seconds to tell a quake from a passing truck.'));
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
  const SG=lbl('Sensor getar','Shake sensor');
  if(n<=3)ev(inc,'deteksi',SG,lbl('Getaran terdeteksi di '+hl(h)+' (puncak '+(0.05+Math.random()*0.07).toFixed(2)+' g, nilai contoh)','Shaking detected at '+hl(h)+' (peak '+(0.05+Math.random()*0.07).toFixed(2)+' g, example value)'));
  else if(n===5||n===8)ev(inc,'deteksi',SG,n+lbl(' titik getar aktif',' shake points active'));
  setAff(inc,h,1,lbl('Getaran terdeteksi','Shaking detected'));
  const win=inc.hits.filter(function(x){return S.t-x.t<=5;}).length;
  if(!S.quake.confirmed&&win>=S.delay.gempa){
    S.quake.confirmed=true;
    ai(inc,'korelasi',lbl(win+' titik aktif dalam 5 dtk, dan syaratnya '+S.delay.gempa+', jadi guncangannya terkonfirmasi dan bukan getaran lokal.',win+' points fired within 5 s against a requirement of '+S.delay.gempa+', so the shaking is confirmed and not just local vibration.'));
    const mmi=win>=7?lbl('sedang sampai kuat','moderate to strong'):(win>=5?lbl('sedang','moderate'):lbl('ringan','light'));
    ai(inc,'sinyal',lbl('Perkiraan guncangan lokal: '+mmi+', dari sensor MEMS dan bukan data resmi.','Estimated local shaking: '+mmi+', from MEMS sensors rather than official data.'));
    raise(inc,2);
  }
  recompute();
}
TYPE.gempa.lv={
 1:function(i){ev(i,'konfirmasi','AI',lbl('Getaran terdeteksi di beberapa titik. Menunggu konfirmasi multi-titik','Shaking detected at several points. Waiting for multi-point confirmation'));},
 2:function(i){
   i.forceOpen=true;HL.forEach(function(h){setAff(i,h,2,lbl('Siaga gempa, keluar ke titik kumpul','Quake alert, move to the assembly point'));h.siren=true;});
   ev(i,'aksi',RUL,lbl('Guncangan terkonfirmasi di '+i.hits.length+' titik, jadi siaga gempa','Shaking confirmed at '+i.hits.length+' points, so the quake alert begins'));
   ev(i,'aksi',RUL,lbl('Gerbang dan palang DIBUKA sebagai jalur evakuasi. Kunci otomatis pintu dan gerbang DIBLOKIR selama gempa','The gate and barrier OPEN as an evacuation route. Automatic locking of doors and gates is BLOCKED during the quake'));
   const ub=bukaOtomatis(i,HL);
   if(ub.length)ev(i,'aksi',RUL,lbl('Kunci pintar '+ub.length+' rumah yang sedang terkunci DILEPAS supaya evakuasi tidak terhalang','The smart locks of '+ub.length+' locked houses are RELEASED so nothing blocks the evacuation'));
   ev(i,'aksi',RUL,lbl('Sirine evakuasi dan lampu jalur ke titik kumpul dinyalakan','The evacuation siren and the lights along the route to the assembly point come on'));
   notify(i,lbl('seluruh warga dan pengurus','all residents and the committee'),lbl('Gempa. Keluar rumah dengan aman, menuju titik kumpul','Earthquake. Leave the house safely and head for the assembly point'));
   ai(i,'dasar',lbl('Aturan keselamatannya tetap: pintu tidak pernah dikunci otomatis saat gempa.','The safety rule holds: doors are never locked automatically during an earthquake.'));
   applyGate();},
 3:function(i){
   ev(i,'tindak',SYS,lbl('Pendataan "aman atau butuh bantuan" dimulai ke seluruh rumah','A roll call of "safe or needs help" starts across every house'));
   const silent=pick(HL);i.roll={};i.silent=silent.id;
   HL.forEach(function(h){
     if(h===silent)return;
     const need=h.evak&&Math.random()<0.6;
     incAfter(i,4+Math.random()*28,function(){
       h.roll=need?'bantuan':'aman';i.roll[h.id]=h.roll;
       setAff(i,h,need?3:0,need?lbl('Butuh bantuan evakuasi','Needs help evacuating'):lbl('Menyatakan aman','Reported safe'),true);
       recompute();mark('alerts');
       const n=Object.keys(i.roll).length;
       if(n===HL.length-1)rollDone(i);
     });
   });
   incAfter(i,40,function(){const sh=H[i.silent];ev(i,'tindak',SYS,lbl('40 dtk tanpa jawaban dari '+hl(sh)+', jadi satpam diminta cek manual','40 s with no answer from '+hl(sh)+', so the guard is asked to check in person'));setAff(i,sh,2,lbl('Belum menjawab, perlu cek manual','No answer yet, needs a manual check'),true);recompute();
     dispatchSatpam(sh,function(){if(i.closed)return;ev(i,'tindak',SATPAM,lbl('Satpam tiba di '+hl(sh)+' dan memeriksa penghuninya (skrip simulasi)','Guard arrives at '+hl(sh)+' and checks on the residents (scripted)'));});});
 }
};
function rollDone(i){
  const v=Object.values(i.roll),a=v.filter(function(x){return x==='aman';}).length,b=v.length-a;
  ev(i,'tindak',SYS,lbl('Pendataan selesai: '+a+' aman, '+b+' butuh bantuan, 1 belum menjawab ('+i.silent+')','Roll call done: '+a+' safe, '+b+' need help, 1 has not answered ('+i.silent+')'));
  ai(i,'saran',lbl('Prioritas satpam: rumah yang butuh bantuan dulu, lalu '+i.silent+' yang belum menjawab.','Guard priority: the houses that need help first, then '+i.silent+', which has not answered.'));
}
function tickQuake(){
  const q=S.quake;if(!q){S.shake=0;return;}
  const inc=byId(q.inc);if(!inc||inc.closed){S.quake=null;S.shake=0;return;}
  const tau=S.t-q.start;
  S.shake=tau<3?0:(tau<5?(tau-3)/2:(tau<32?Math.exp(-(tau-5)/9):0));
  if(tau>14&&!q.confirmed&&!q.noted){q.noted=true;
    ev(inc,'konfirmasi','AI',lbl('Hanya '+inc.hits.length+' titik aktif padahal syaratnya '+S.delay.gempa+', jadi TIDAK terkonfirmasi sebagai gempa','Only '+inc.hits.length+' points fired against a requirement of '+S.delay.gempa+', so this is NOT confirmed as an earthquake'));
    ai(inc,'skor',lbl('Tidak memenuhi syarat multi-titik, jadi hanya dicatat.','The multi-point requirement is not met, so it is only logged.'));
    closeInc(inc,'ditahan');}
}

function startPetir(){
  if(S.petir){toast(lbl('Mode petir sudah berjalan.','Storm mode is already running.'));return;}
  const inc=openInc('petir',null,{cluster:true});
  S.petir={inc:inc.id,start:S.t,next:S.t+1.5,rain:0};
  ev(inc,'deteksi',bmkgSrc(),lbl('Peringatan dini cuaca: hujan lebat disertai petir dan angin kencang, sekitar 20 menit lagi ('+bmkgTag()+')','Weather warning: heavy rain with lightning and strong wind, in about 20 minutes ('+bmkgTag()+')'));
  ai(inc,'sinyal',lbl('Sumbernya peringatan dini cuaca BMKG ('+bmkgTag()+'). Pemakaian komersial data BMKG perlu izin tertulis lewat PTSP.','The source is the BMKG weather warning ('+bmkgTag()+'). Commercial use of BMKG data needs written permission through PTSP.'));
  ai(inc,'saran',lbl('Saran ke warga: amankan barang di luar, parkir jauh dari pohon, dan cabut alat elektronik yang sensitif.','Advice to residents: secure loose items outside, park away from trees, and unplug sensitive electronics.'));
  notify(inc,lbl('seluruh warga','all residents'),lbl('Peringatan dini cuaca: badai petir sekitar 20 menit lagi. Amankan barang di luar dan cabut alat elektronik sensitif','Weather warning: a thunderstorm in about 20 minutes. Secure loose items outside and unplug sensitive electronics'));
  notify(inc,lbl('pos satpam','the guard post'),lbl('Peringatan dini cuaca: badai petir. Periksa pohon rawan tumbang dan saluran air di patroli berikutnya','Weather warning: thunderstorm. Check trees at risk of falling and the drains on the next patrol'));
  ev(inc,'aksi',RUL,lbl('Cuaca ekstrem tidak mengubah gerbang maupun kunci pintu rumah','Severe weather does not change the gate or any house lock'));
  ai(inc,'dasar',lbl('Semua aksi mode petir bisa dibalik, karena hanya relay listrik, jadi tidak perlu verifikasi manusia.','Every action in storm mode is reversible, since it is only the power relay, so no human verification is needed.'));
  raise(inc,1);
  const cands=HL.slice().sort(function(){return Math.random()-0.5;}).slice(0,4);
  cands.forEach(function(h,idx){incAfter(inc,9+idx*7,function(){surge(inc,h);});});
  incAfter(inc,48,function(){ev(inc,'tindak',SYS,lbl('Petir menjauh. Listrik dipulihkan otomatis','The storm moves away. Power is restored automatically'));closeInc(inc,'selesai');});
}
TYPE.petir.lv={1:function(i){ev(i,'aksi',RUL,lbl('Mode petir aktif: perangkat sensitif dialihkan ke baterai hub, dan relay listrik siap memutus kalau ada lonjakan','Storm mode on: sensitive devices switch to the hub battery, and the power relay is ready to cut on a surge'));notify(i,lbl('pengurus','the committee'),lbl('mode petir aktif di cluster','storm mode is active in the cluster'));}};
function surge(inc,h){
  S.flash=1;
  const mon=sensOn(h,'listrik');
  if(mon){
    mon.state='alert';mon.last=clock();
    ev(inc,'deteksi',lbl('Sensor listrik','Power sensor'),lbl('Lonjakan tegangan di '+hl(h)+', sekitar 1,9 kV (nilai contoh), dan SPD menahannya','Voltage surge at '+hl(h)+', about 1.9 kV (example value), held by the surge protector'));
    setAff(inc,h,1,lbl('Lonjakan tegangan, mode petir','Voltage surge, storm mode'));
    h.power=false;inc.cut.push(h);
    ev(inc,'aksi',RUL,lbl('Relay memutus listrik '+hl(h)+' sementara, dan sensor keamanan tetap hidup lewat baterai hub','The relay cuts power at '+hl(h)+' temporarily, while the security sensors stay alive on the hub battery'));
  }else{
    ev(inc,'konfirmasi','AI',lbl(hl(h)+' pemantau listrik dan relaynya offline, jadi lonjakan tidak terdeteksi dan hanya bisa dikirim peringatan umum',hl(h)+' has its power monitor and relay offline, so the surge is not detected and only a general warning can go out'));
    setAff(inc,h,1,lbl('Tanpa proteksi aktif, cabut peralatan','No active protection, unplug devices'));
    notify(inc,lbl('pemilik ','owner of ')+hl(h),lbl('ada petir dekat, cabut peralatan elektronik sensitif','lightning nearby, unplug sensitive electronics'));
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

function startPalsu(o){
  o=o||{};
  const v=o.variant||(Math.random()<0.5?'kucing':'truk');
  if(v==='kucing'){
    const c=HL.filter(function(h){return sensOn(h,'cctv');});const h=(o.house&&H[o.house])||(c.length?pick(c):pick(HL));
    const inc=openInc('palsu',h.id,{variant:v,camFrame:o.frame||null});
    ai(inc,'dasar',lbl('Jenis kejadian: gerakan di halaman. Sensor aktif: '+onlineList(h)+'.','Event type: movement in the yard. Active sensors: '+onlineList(h)+'.'));
    if(sensOn(h,'cctv')){trigger(inc,h,'cctv',0,o.cctvText||lbl('Kamera luar '+hl(h)+': objek kecil bergerak di halaman','Outdoor camera at '+hl(h)+': a small object moving in the yard'),0.08);}
    else{trigger(inc,h,'jendela',0,lbl('Sensor jendela '+hl(h)+': getaran ringan, kemungkinan angin atau hewan','Window sensor at '+hl(h)+': light vibration, probably wind or an animal'),0.10);}
    incAfter(inc,S.delay.ai+4,function(){ai(inc,'korelasi',lbl('Objeknya kecil dan tanpa pola membobol, jadi kemungkinan kucing. Tidak ada sinyal pendukung dari sensor lain.','The object is small and shows no break-in pattern, so most likely a cat. No other sensor backs it up.'));});
    incAfter(inc,S.delay.ai+9,function(){closeInc(inc,'ditahan');});
    return inc;
  }else{
    const c=HL.filter(function(h){return sensOn(h,'getar');});const h=pick(c);
    const inc=openInc('palsu',h.id,{variant:v});
    ai(inc,'dasar',lbl('Jenis kejadian: getaran di satu rumah. Sensor getar aktif di cluster: '+c.length+'.','Event type: vibration at one house. Active shake sensors in the cluster: '+c.length+'.'));
    trigger(inc,h,'getar',0,lbl('Sensor getar '+hl(h)+': getaran singkat 0,3 dtk, mirip kendaraan berat lewat','Shake sensor at '+hl(h)+': a brief 0.3 s vibration, like a heavy vehicle passing'),0.0);
    incAfter(inc,S.delay.ai+1,function(){ai(inc,'korelasi',lbl('Hanya 1 dari '+c.length+' titik getar yang aktif, padahal syaratnya minimal '+S.delay.gempa+', jadi ini bukan gempa.','Only 1 of '+c.length+' shake points fired, against a requirement of at least '+S.delay.gempa+', so this is not an earthquake.'));});
    incAfter(inc,S.delay.ai+9,function(){closeInc(inc,'ditahan');});
  }
}

function startSensorMati(){
  const h=pickTarget();
  const order=['cctv','jendela','pintu','getar','banjir','listrik','asap'];
  const key=order.find(function(k){return h.sens[k]&&h.sens[k].state==='online';});
  if(!key){toast(lbl(hl(h)+': semua sensor yang bisa dimatikan sudah offline.',hl(h)+': every sensor that can be killed is already offline.'));return;}
  killSensor(h,key);
}
function killSensor(h,key){
  const s=h.sens[key];if(!s||s.pasif||s.state==='offline')return;
  s.state='offline';h.warn=true;
  const inc=openInc('sensor',h.id,{key:key});inc.state='menunggu_teknisi';
  ev(inc,'deteksi',SYS,SENS[key].n+' '+hl(h)+lbl(': heartbeat hilang 30 dtk, jadi OFFLINE',': heartbeat lost for 30 s, so OFFLINE'));
  ai(inc,'sinyal',lbl('Perangkat berhenti mengirim detak. Dugaan penyebabnya baterai, jaringan, atau kerusakan.','The device stopped sending its heartbeat. Likely causes are the battery, the network, or a fault.'));
  ai(inc,'dasar',lbl('Ini bukan tanda pencurian, tetapi jadi TITIK BUTA, karena kejadian di zona ini bisa tidak terdeteksi.','This is not a sign of burglary, but it creates a BLIND SPOT, because events in this zone may go undetected.'));
  ai(inc,'saran',lbl('Saran: jadwalkan teknisi dan patroli manual sementara di zona ini.','Advice: schedule a technician and patrol this zone on foot in the meantime.'));
  inc.lvl=1;notify(inc,lbl('pengurus','the committee'),SENS[key].n+' '+hl(h)+lbl(' offline, jadwalkan teknisi',' is offline, schedule a technician'));
  mark('houses');recompute();
}
function restoreSensor(h,key){
  const s=h.sens[key];if(!s||s.state!=='offline')return;
  s.state='online';
  active().filter(function(i){return i.type==='sensor'&&i.house===h.id&&i.key===key;}).forEach(function(i){ev(i,'tindak',lbl('Teknisi','Technician'),lbl('Sensor dipulihkan (simulasi)','Sensor restored (simulated)'));closeInc(i,'selesai',lbl('Pengurus','Committee'));});
  h.warn=Object.keys(h.sens).some(function(k){return h.sens[k].state==='offline';});
  mark('houses');
}
function toggleSensor(hid,key){const h=H[hid],s=h.sens[key];if(!s||s.pasif)return;if(s.state==='offline')restoreSensor(h,key);else killSensor(h,key);mark('houses');}
function setNet(on){
  if(S.net===on)return;S.net=on;
  const anyInc=active()[0]||null;
  if(!on){ev(anyInc,'sistem',SYS,lbl('INTERNET PUTUS: hub cluster pindah ke mode lokal. AI cloud dan notifikasi HP tidak tersedia, sedangkan aturan baku, sirine, dan alert ke pos tetap jalan','INTERNET DOWN: the cluster hub switches to local mode. Cloud AI and phone notifications are unavailable, while the baseline rules, sirens and alerts to the guard post keep running'));
    active().forEach(function(i){ai(i,'dasar',lbl('Internet putus, jadi mode aturan baku. Ringkasan AI dimatikan, sedangkan SOP dan alarm lokal tetap berjalan.','The internet is down, so baseline rule mode applies. AI summaries are off, while the SOP and local alarms keep running.'));});}
  else{ev(anyInc,'sistem',SYS,lbl('Internet tersambung kembali. '+S.pending.length+' notifikasi tertunda dikirim','Internet is back. '+S.pending.length+' queued notifications sent'));
    S.pending.forEach(function(p){const inc=byId(p.inc);if(inc)ev(inc,'aksi',SYS,lbl('Notifikasi tertunda terkirim ke ','Queued notification delivered to ')+p.who+': '+p.text);});S.pending=[];}
  mark('alerts','ai','netband','timeline');
}
function toggleChk(id,i){
  const inc=byId(id);if(!inc)return;const c=inc.chk[i];if(!c||S.role==='pemilik')return;
  c.done=!c.done;if(c.done){ev(inc,'tindak',ROLE[S.role].short,lbl('Dikerjakan: ','Done: ')+c.t);}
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
  const who=S.role==='pemilik'?(lbl('Pemilik ','Owner of ')+hl(H[S.ownerHouse])):ROLE[S.role].label;
  S.access.unshift({c:clock(),role:S.role,who:who,house:hid,tab:tab,res:res,owner:S.ownerHouse});
  if(S.access.length>200)S.access.length=200;mark('log');
}
function visibleIncs(){
  if(S.role!=='pemilik')return S.incs;
  const own=S.ownerHouse;
  /* Pemilik juga melihat maling yang sudah disiarkan ke seluruh warga, dan
     insiden yang mengunci/membuka pintu rumahnya. */
  return S.incs.filter(function(i){return i.house===own||i.cluster||(i.aff&&i.aff[own])||(i.did&&i.did.warga)||(i.doorPrev&&(own in i.doorPrev));});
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
