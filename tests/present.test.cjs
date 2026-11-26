/* Uji mode presentasi (F-24) tanpa browser: node tests/present.test.cjs
   Memuat mesin + 10_present.js ke vm dengan DOM tiruan, lalu MEMUTAR kedua
   cerita dari awal sampai selesai. Yang diuji bukan cuma strukturnya, tapi
   apakah narasi tiap babak benar-benar cocok dengan keadaan mesin saat itu —
   supaya teks di panggung tidak pernah mengklaim hal yang belum terjadi. */
const fs=require('fs'),path=require('path'),vm=require('vm');
const dir=path.join(__dirname,'..','public','js');
const ctx={console,Math,Date,JSON,Set,Object,Array,String,Number,Promise,setTimeout,clearTimeout,performance:{now:()=>Date.now()}};
vm.createContext(ctx);
['i18n.js','00_util.js','01_data.js','02_engine.js','03_scenarios_plus.js','05_bmkg.js']
  .forEach(f=>vm.runInContext(fs.readFileSync(path.join(dir,f),'utf8'),ctx,{filename:f}));

/* DOM & UI tiruan secukupnya: 10_present.js hanya boleh menyentuh ini. */
vm.runInContext(`
  var UI={tab:'ai'};
  var UIOPT={kontur:true};
  var RENDER={ctl:[],present:[]};
  var CALLS={views:[],tabs:[],focus:[]};
  var document={body:{classList:{add:function(){},remove:function(){},toggle:function(){}}}};
  function $(id){return null;}
  function renderTab(){CALLS.tabs.push(UI.tab);}
  function setView(v){CALLS.views.push(v);}
  function focusHouse(h){CALLS.focus.push(h&&h.id);}
  function setHTML(){}
  function ic(){return '';}
`,ctx);
vm.runInContext(fs.readFileSync(path.join(dir,'10_present.js'),'utf8'),ctx,{filename:'10_present.js'});

const run=c=>vm.runInContext(c,ctx);
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.error('GAGAL:',m);}else console.log('ok  ',m);};

/* ---------- struktur skrip ---------- */
const nStory=run('STORY.length');
ok(nStory===2,'ada 2 cerita (PRD §4): '+run('STORY.map(function(s){return s.key;}).join(" + ")'));
ok(run('STORY[0].key')==='maling'&&run('STORY[1].key')==='banjir','urutan: maling dulu, lalu banjir');
ok(run('STORY.every(function(s){return s.beats.length>=5;})'),'tiap cerita punya minimal 5 babak');
ok(run('STORY.every(function(s){return s.beats.every(function(b){return (typeof b.cap==="string"&&b.cap.length>30)||typeof b.run==="function";});})'),
   'tiap babak punya narasi (tetap atau dari run())');
ok(run('STORY.every(function(s){return s.beats.every(function(b,i,a){return i===0||b.at>a[i-1].at;});})'),
   'waktu babak urut naik');

/* ---------- putar sungguhan ---------- */
const SEEN=[];
function play(maxSec){
  for(let t=0;t<maxSec&&!run('PRESENT.fin');t+=0.05){
    run('step(0.05)');run('presentTick()');
    const key=run('PRESENT.story+":"+PRESENT.ix');
    if(SEEN[SEEN.length-1]!==key){
      SEEN.push(key);
      probe();
    }
  }
}
/* Pemeriksaan dijalankan tepat setelah tiap babak berganti. */
const claims=[];
function probe(){
  const st=run('PRESENT.story'),ix=run('PRESENT.ix');
  claims.push({st,ix,
    lvl:run('(S.incs.filter(function(i){return i.type==="maling";})[0]||{}).lvl'),
    gate:run('S.gate'),
    state:run('(S.incs.filter(function(i){return i.type==="maling";})[0]||{}).state'),
    lockSug:run('Object.keys(S.lockSug).length'),
    patok:run('S.flood?S.flood.patok:null'),
    flvl:run('(S.incs.filter(function(i){return i.type==="banjir";})[0]||{}).lvl'),
    warned:run('!!(S.incs.filter(function(i){return i.type==="banjir";})[0]||{}).warned'),
    role:run('S.role'),tab:run('UI.tab'),cap:run('PRESENT.cap'),head:run('PRESENT.head')});
}
run('initState()');
run('presentStart()');
play(400);

const at=(st,ix)=>claims.filter(c=>c.st===st&&c.ix>=ix)[0]||{};

ok(run('PRESENT.fin')===true,'kedua cerita selesai diputar sampai penutup');
ok(SEEN.length>=14,'semua babak dijalankan ('+SEEN.length+' pergantian babak)');
ok(claims.slice(1).every(c=>typeof c.cap==='string'&&c.cap.length>30&&c.head),
   'setiap babak yang tampil punya judul + narasi terisi saat diputar');

/* Cerita 1 — klaim narasi harus benar saat babaknya tampil */
ok(at(0,2).lvl>=1,'babak "Astra membaca foto kamera": skor sudah naik (Siaga '+at(0,2).lvl+')');
ok(at(0,3).lvl>=2,'babak "tiga sinyal": insiden benar sudah Siaga 2');
ok(['ditahan','terkunci'].includes(at(0,4).gate),'babak "satu cluster siaga": gerbang benar ditahan ('+at(0,4).gate+')');
ok(at(0,5).lockSug>=1,'babak "saran, bukan perintah": saran kunci pintu benar sudah terkirim');
ok(run('Object.keys(S.lockSug).every(function(k){return H[k].door!=="terkunci";})')||run('Object.keys(S.lockSug).length')===0,
   'tidak ada pintu warga yang dikunci otomatis sepanjang presentasi');
ok(at(0,7).state==='ditangani','babak "satpam memutuskan": verifikasi benar terjadi (state '+at(0,7).state+')');

/* Cerita 2 — kontur, patok, dan prioritas gerbang */
ok(at(1,1).role==='pengurus','cerita 2 dibuka sebagai pengurus');
ok(at(1,2).flvl>=1,'babak "kontur": banjir benar sudah terdeteksi');
ok(at(1,3).patok&&at(1,3).patok!=='hijau','babak "patok warna": patok benar sudah '+at(1,3).patok);
ok(at(1,4).flvl>=2,'babak "keselamatan jiwa menang": banjir benar sudah Siaga 2');
ok(at(1,4).gate==='terbuka','gerbang benar DIBUKA meski maling minta ditahan (prioritas keselamatan)');
ok(at(1,5).warned===true,'babak "pengurus memutuskan": peringatan evakuasi benar dikirim');
ok(run('UI.tab')==='metrik','babak penutup membuka tab Metrik');

/* Tidak ada rumah yang terkunci otomatis & gerbang tidak tertinggal terkunci */
ok(run('HL.every(function(h){return h.door!=="dibuka otomatis"||h.fire;})'),'tidak ada pintu dibuka otomatis tanpa kebakaran');

/* Keluar dari mode presentasi harus bersih */
run('presentStop()');
ok(run('PRESENT.on')===false&&run('PRESENT.cap')==='','presentStop() membersihkan keadaan');

console.log(fail?`\n${fail} uji GAGAL`:'\nSemua uji lulus');process.exit(fail?1:0);
