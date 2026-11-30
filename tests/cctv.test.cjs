/* Uji aturan deteksi CCTV (public/js/10_cctv_detect.js): node tests/cctv.test.cjs
   Bagian 1: fungsi murni CCTVR (deteksi → picu / abaikan / alarm palsu / medis).
   Bagian 2: aksi memulai alur lama yang benar di mesin (tanpa browser, mode Putar ulang).
   Bagian 3: penjaga statis (CDN dipatok, worker, label DATA FIKTIF, privasi). */
const fs=require('fs'),path=require('path'),vm=require('vm');
const dir=path.join(__dirname,'..','public','js');
const ctx={console,Math,Date,JSON,Set,Map,Object,Array,String,Number,Promise,setTimeout,clearTimeout,performance:{now:()=>Date.now()}};
vm.createContext(ctx);
['i18n.js','00_util.js','01_data.js','02_engine.js','03_scenarios_plus.js','04_ai.js','05_bmkg.js','06_cctv.js','10_cctv_detect.js']
  .forEach(f=>vm.runInContext(fs.readFileSync(path.join(dir,f),'utf8'),ctx,{filename:f}));
const run=c=>vm.runInContext(c,ctx);
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.error('GAGAL:',m);}else console.log('ok  ',m);};
const R=run('CCTVR');

/* ---------- 1. aturan murni ---------- */
const P=(s,x,y,w,h)=>({c:'person',s,x:x??0.4,y:y??0.4,w:w??0.12,h:h??0.5});   // kaki di y=0.9 → di zona halaman
const A=(c,s,w,h)=>({c,s,x:0.4,y:0.6,w:w??0.1,h:h??0.1});
const Z={x0:0.02,y0:0.30,x1:0.98,y1:1.0};
const dec=(o)=>R.decide(Object.assign({cam:'H:A3',kind:'rumah',kosong:true,zone:Z,fall:null,t:100,cd:{}},o));
const rules=a=>a.map(x=>x.rule).sort().join(',');

ok(rules(dec({hist:[[P(.8)],[P(.82)],[P(.9)],[],[]]}))==='maling','orang di halaman 3 dari 5 frame + rumah kosong → maling');
ok(dec({hist:[[P(.8)],[P(.82)],[P(.9)],[],[]]})[0].skor===0.9,'skor YOLO tertinggi ikut dalam aksi (untuk teks sinyal)');
ok(rules(dec({hist:[[P(.8)],[P(.82)],[],[],[]]}))==='','orang hanya 2 dari 5 frame → belum memicu');
ok(rules(dec({hist:[[P(.8)],[P(.82)],[P(.9)],[],[]],kosong:false}))==='penghuni','orang di halaman tetapi rumah berpenghuni → diabaikan (penghuni)');
ok(rules(dec({hist:[[P(.8,.4,.0,.1,.2)],[P(.8,.4,.0,.1,.2)],[P(.8,.4,.0,.1,.2)],[],[]]}))==='','orang di luar zona halaman (kaki di y=0.2) → tidak memicu');
ok(rules(dec({hist:[[P(.8)],[P(.8)],[P(.8)]],kind:'umum',cam:'U:3'}))==='','orang di kamera area umum → bukan aturan maling');
ok(rules(dec({hist:[[P(.8)],[P(.8)],[P(.8)],[P(.8)],[],[],[],[]]}))==='','hanya 5 frame terakhir yang dihitung');
ok(rules(dec({hist:[[A('cat',.7)],[A('cat',.75)],[A('dog',.6)],[],[]]}))==='palsu','hanya kucing/anjing → alarm palsu hewan');
ok(dec({hist:[[A('cat',.7)],[A('cat',.75)],[A('cat',.6)]]})[0].jenis==='cat','alarm palsu menyebut jenis hewan');
ok(rules(dec({hist:[[A('cat',.7),P(.8)],[A('cat',.75),P(.8)],[A('cat',.6),P(.8)]]}))==='maling','kucing + orang → bukan alarm palsu, tetap maling');
ok(rules(dec({hist:[[A('cat',.7)],[A('cat',.75)],[A('cat',.6)]],kind:'umum',cam:'U:1'}))==='','kucing di area umum → tidak ada aksi');
ok(rules(dec({hist:[[A('bear',.7)],[A('bear',.7)],[A('bear',.7)]],kind:'umum',cam:'U:1'}))==='hewan','hewan liar (bear) di area umum → notifikasi satpam');
ok(rules(dec({hist:[[A('bird',.7)],[A('bird',.7)],[A('bird',.7)]],kind:'umum',cam:'U:1'}))==='','burung kecil → bukan hewan liar');
ok(rules(dec({hist:[[A('bird',.7,.3,.3)],[A('bird',.7,.3,.3)],[A('bird',.7,.3,.3)]],kind:'umum',cam:'U:1'}))==='hewan','burung besar → hewan liar');

// pose: badan horizontal + diam ≥ 5 dtk
const kpBerdiri=Array.from({length:17},(_,i)=>[0.5,0.2+i*0.04,0.9]);
const kpBaring=Array.from({length:17},(_,i)=>[0.2+i*0.03,0.8,0.9]);
const pose=(kp,x)=>({s:.8,x:x??0.2,y:0.7,w:0.5,h:0.2,kp});
ok(R.lying(pose(kpBaring))&&!R.lying(pose(kpBerdiri)),'pose: bahu→pinggul mendatar = berbaring, tegak = tidak');
ok(R.lying({s:.6,x:.1,y:.7,w:.6,h:.15,kp:[]}),'pose tanpa titik yakin: kotak melebar = berbaring');
let st=null;for(let t=0;t<=6;t+=0.2)st=R.fallStep(st,pose(kpBaring),t);
ok(st&&st.dur>=5,'berbaring diam 6 dtk → durasi ≥ 5');
ok(rules(dec({hist:[],fall:st}))==='medis','berbaring & diam ≥ 5 dtk → darurat medis');
let st2=null;for(let t=0;t<=6;t+=0.2)st2=R.fallStep(st2,pose(kpBaring,0.2+t*0.05),t);
ok(st2&&st2.dur<5,'berbaring tetapi bergeser (merangkak) → hitungan diam mulai ulang');
ok(R.fallStep(st,pose(kpBerdiri),7)===null,'berdiri lagi → hitungan dihapus');
const tiang={s:.9,x:.8,y:.1,w:.08,h:.8,kp:kpBerdiri},baring={s:.55,x:.3,y:.6,w:.3,h:.08,kp:kpBaring};
ok(R.pilihPose([tiang,baring])===baring,'pilihPose: pose berbaring didahulukan dari benda tegak berskor lebih tinggi');
ok(R.pilihPose([tiang])===tiang&&R.pilihPose([])===null,'pilihPose: tanpa yang berbaring → skor tertinggi; kosong → null');
let st4=null;for(let t=0;t<=6;t+=0.2)st4=R.fallStep(st4,(t>2&&t<3)?null:pose(kpBaring),t);
ok(st4&&st4.dur>=5,'orang berbaring hilang < 1,5 dtk dari detektor → hitungan diam berlanjut');
let st5=null;for(let t=0;t<=6;t+=0.2)st5=R.fallStep(st5,(t>1&&t<4)?null:pose(kpBaring),t);
ok(!st5||st5.dur<5,'hilang > 1,5 dtk → hitungan mulai ulang');
let st3=null;for(let t=0;t<=3;t+=0.2)st3=R.fallStep(st3,pose(kpBaring),t);
ok(rules(dec({hist:[],fall:st3}))==='','berbaring baru 3 dtk → belum medis');

// jeda 60 dtk per aturan per kamera
const cd={},h3=[[P(.8)],[P(.8)],[P(.8)]];
ok(rules(dec({hist:h3,cd,t:100}))==='maling','jeda: picu pertama lolos');
ok(rules(dec({hist:h3,cd,t:130}))==='','jeda: 30 dtk kemudian ditahan');
ok(rules(dec({hist:h3,cd,t:130,cam:'H:B2'}))==='maling','jeda dihitung per kamera');
ok(rules(dec({hist:h3,cd,t:161}))==='maling','jeda: setelah 60 dtk boleh lagi');

// label Astra → skenario (tabel tetap)
ok(R.scanAction('api')==='kebakaran'&&R.scanAction('asap')==='kebakaran'&&R.scanAction('banjir')==='banjir'&&R.scanAction('hewan_liar')==='hewan'&&R.scanAction('orang_jatuh')==='medis','label Astra dipetakan ke skenario');
ok(R.scanAction('aman')===null&&R.scanAction('lainnya')===null&&R.scanAction('kunci_gerbang')===null,'label aman/lainnya/asing → tidak memicu apa pun');

/* ---------- 2. aksi → alur lama ---------- */
function sim(sec){for(let t=0;t<sec;t+=0.05)run('step(0.05)');}
const cam=id=>run(`cdCam('${id}')`);
run("initState();H.B4.kosong=true");
run(`cdAct({rule:'maling',skor:0.91,n:4},cdCam('H:B4'),null)`);
let inc=run('S.incs[0]');
ok(inc&&inc.type==='maling'&&inc.house==='B4','aksi maling → insiden maling di rumah kamera (B4), bukan rumah target');
sim(1);
ok(run("S.logs.some(function(l){return /YOLO: (orang|person)/.test(l.text);})"),'teks sinyal kamera memuat label kelas YOLO');
ok(run("!S.logs.some(function(l){return /0\\.9\\d|kepercayaan|confidence|yakin/.test(l.text);})"),'angka keyakinan tidak ditampilkan di linimasa');
sim(14);
ok(run('S.incs[0].score')>=0.45,'sinyal kamera masuk dengan bobot 0.45 (skor ≥ 0.45)');
ok(['ditahan','terkunci'].includes(run('S.gate')),'alur maling berjalan otomatis sampai gerbang ditahan');
run(`cdAct({rule:'maling',skor:0.9,n:3},cdCam('H:B4'),null)`);
ok(run("S.incs.filter(function(i){return i.type==='maling';}).length")===1,'maling yang sama tidak dibuka dua kali selama insiden aktif');

run("initState();H.C4.kosong=true");
run(`cdAct({rule:'maling',skor:0.88,n:3},cdCam('H:C4:tamu'),null)`);
ok(run('S.incs[0]&&S.incs[0].type')==='maling'&&run('S.incs[0].house')==='C4','orang di ruang tamu saat rumah kosong → maling di rumah itu');
sim(1);ok(run("S.logs.some(function(l){return /di dalam rumah|inside the house/.test(l.text);})"),'teks sinyal menyebut "di dalam rumah"');
{const P0={c:'person',s:.8,x:.4,y:.05,w:.1,h:.2},o=R.decide({cam:'H:C4:tamu',kind:'rumah',kosong:true,zone:null,fall:null,t:5,cd:{},hist:[[P0],[P0],[P0]]});
ok(o.length>0&&o[0].rule==='maling','kamera dalam: orang di bagian atas frame tetap dihitung (tanpa zona)');}
run("initState()");
run(`cdAct({rule:'kebakaran',label:'api',astra:true},cdCam('H:B2:dapur'),null)`);
ok(run('S.incs[0]&&S.incs[0].type')==='kebakaran'&&run('S.incs[0].house')==='B2','api di kamera dapur → kebakaran di rumah itu');
run("initState()");
ok(run(`cdAct({rule:'penghuni',skor:0.9,n:3},cdCam('H:A3'),null)`)===null&&run('S.incs.length')===0,'rumah berpenghuni → tidak ada insiden');

run("initState()");
run(`cdAct({rule:'palsu',skor:0.77,n:3,jenis:'cat'},cdCam('H:C2'),null)`);
inc=run('S.incs[0]');
ok(inc&&inc.type==='palsu'&&inc.house==='C2'&&inc.variant==='kucing','aksi palsu → alarm palsu kucing di rumah kamera');
sim(25);
ok(run('S.incs[0].closed')&&run('S.incs[0].result')==='ditahan','alarm palsu kucing ditutup sistem tanpa mengganggu manusia');

run("initState()");
run(`cdAct({rule:'medis',dur:5.4},cdCam('H:D3'),null)`);
inc=run('S.incs[0]');
ok(inc&&inc.type==='medis'&&inc.house==='D3'&&run('S.med&&S.med.ask'),'pose jatuh di kamera rumah → darurat medis + tanya penghuni');
ok(run("S.phone.some(function(p){return /30/.test(p.text)&&p.act==='baik';})"),'penghuni ditanya lewat HP (alur 30 dtk yang sudah ada)');
sim(31);
ok(run('S.incs[0].lvl')>=2,'30 dtk tanpa jawaban → Siaga 2, bantuan dipanggil');
ok(run("!S.logs.some(function(l){return /diabetes|jantung|stroke|epilepsi/i.test(l.text);})"),'darurat medis tanpa nama penyakit');

run("initState()");
run(`cdAct({rule:'medis',astra:true},cdCam('U:7'),null)`);
inc=run('S.incs[0]');
ok(inc&&inc.type==='medis'&&inc.lvl>=2&&!run('S.med.ask'),'orang jatuh di area umum → langsung ke satpam (tidak ada penghuni untuk ditanya)');

run("initState()");
run(`cdAct({rule:'hewan',skor:0.7,n:3,jenis:'bear'},cdCam('U:1'),null)`);
inc=run('S.incs[0]');
ok(inc&&inc.type==='hewan'&&inc.house===null&&inc.lokasi,'hewan liar di area umum → insiden hewan berlokasi kamera');
ok(run("S.phone.some(function(p){return /satpam|guard/.test(p.who);})"),'hewan liar → notifikasi ke pos satpam');
ok(run("S.gate")==='terbuka'&&run("HL.every(function(h){return h.door!=='terkunci'||true;})"),'hewan liar → tidak ada aksi otomatis pada gerbang');
run("closeManual(S.incs[0].id)");ok(run('S.incs[0].closed'),'insiden hewan bisa ditutup manual');

run("initState()");
run(`cdAct({rule:'kebakaran',label:'api',yakin:0.9,astra:true},cdCam('U:4'),null)`);
inc=run('S.incs[0]');
ok(inc&&inc.type==='kebakaran'&&inc.house===run(`cdNearest(cdCam('U:4')).id`),'label Astra api di kamera umum → kebakaran di rumah terdekat');
sim(15);
ok(run('S.gate')==='terbuka'&&run(`H['${inc.house}'].door`)!=='terkunci','kebakaran dari kamera: aturan keselamatan sama (gerbang & pintu dibuka)');

run("initState()");
run(`cdAct({rule:'banjir',label:'banjir',yakin:0.8,astra:true},cdCam('U:0'),null)`);
ok(run('!!S.flood')&&run("S.incs[0].type")==='banjir','label Astra banjir → skenario banjir');
run(`cdAct({rule:'banjir',label:'banjir',astra:true},cdCam('U:1'),null)`);
ok(run("S.incs.filter(function(i){return i.type==='banjir';}).length")===1,'banjir tidak dimulai dua kali');

// tombol lama tetap sama (tanpa argumen)
run("initState();S.target='A3';startMaling()");ok(run('S.incs[0].house')==='A3','startMaling() tanpa argumen tetap memakai rumah target');
run("initState();S.target='C1';startMedis()");ok(run('S.incs[0].house')==='C1'&&run('S.med.ask'),'startMedis() tanpa argumen tetap memakai sensor jatuh radar');

// privasi video per peran (PRD §11)
run("initState();S.role='satpam'");
ok(!run("cdVideoOk(cdCam('H:A3'))")&&run("cdVideoOk(cdCam('U:0'))"),'satpam: video kamera rumah TIDAK, kamera umum boleh');
run("S.role='pemilik';S.ownerHouse='A3'");
ok(run("cdVideoOk(cdCam('H:A3'))")&&!run("cdVideoOk(cdCam('H:A4'))")&&!run("cdVideoOk(cdCam('U:0'))"),'pemilik: hanya video kamera rumahnya sendiri');
ok(['depan','tamu','keluarga','dapur','tidur'].every(r=>run(`cdVideoOk(cdCam('H:A3:${r}'))`)&&!run(`cdVideoOk(cdCam('H:A4:${r}'))`)),'pemilik: kelima kamera rumahnya sendiri, tidak satu pun milik tetangga');
run("S.role='pengurus'");ok(!['depan','tamu','keluarga','dapur','tidur'].some(r=>run(`cdVideoOk(cdCam('H:A3:${r}'))`)),'pengurus: tidak satu pun video kamera dalam rumah');

/* ---------- 3. penjaga statis ---------- */
const src=fs.readFileSync(path.join(dir,'10_cctv_detect.js'),'utf8');
const wk=fs.readFileSync(path.join(dir,'cctv_worker.js'),'utf8');
const app=fs.readFileSync(path.join(__dirname,'..','public','app.html'),'utf8');
ok(/onnxruntime-web@\d+\.\d+\.\d+\//.test(src),'onnxruntime-web dimuat dengan versi dipatok');
ok(/DATA FIKTIF/.test(src)&&/Klip stok\/rekaman tim/.test(src),'panel kamera berlabel "Klip stok/rekaman tim · DATA FIKTIF"');
ok(/kelasLabel\(d\.c\)/.test(src)&&!/d\.s\.toFixed/.test(src),'kotak deteksi hanya berlabel kelas, tanpa skor');
ok(/new Worker\(/.test(src)&&/InferenceSession\.create/.test(wk)&&!/InferenceSession/.test(src),'YOLO dihitung di Web Worker, bukan di thread utama');
ok(/webgpu/.test(wk)&&/'wasm'/.test(wk),'worker: WebGPU dengan cadangan WASM');
/* Di Worker, nama global menimpa properti `self`. onnxruntime membaca self.name;
   fungsi bernama `name` membuatnya gagal dimuat ("startsWith is not a function"). */
ok(!/^(function|var|let|const)\s+(name|self|postMessage|onmessage|location|navigator)\b/m.test(wk),'worker tidak menimpa properti global self (name, navigator, …)');
ok(/js\/10_cctv_detect\.js/.test(app),'app.html memuat modul deteksi');
ok(!/x-demo-pass|AI_API_KEY|sk-[A-Za-z0-9]/.test(src+wk),'tidak ada rahasia di modul kamera');
ok(!/face|wajah/i.test(wk),'worker tidak memuat pengenalan wajah');
const klip=run('CDCLIPS.map(function(c){return c.id;})');
ok(['maling','jatuh','kebakaran','banjir','hewan_liar','ular_halaman'].every(id=>klip.includes(id)),'klip kejadian utama terdaftar (termasuk ular di halaman)');
ok(!klip.includes('kucing'),'klip kucing sungguhan tidak dipakai lagi');
const vdir=path.join(__dirname,'..','public','media','cctv');
const ada=klip.filter(id=>fs.existsSync(path.join(vdir,id+'.mp4')));
ok(ada.length===klip.length,'semua klip ada di public/media/cctv/ ('+ada.length+'/'+klip.length+')');
{const D={c:'dog',s:.6,x:.3,y:.6,w:.3,h:.15},o=R.decide({cam:'H:A3:dapur',kind:'rumah',kosong:false,zone:null,fall:{dur:2,since:1,seen:3,cx:.4,cy:.7},t:9,cd:{},hist:[[D],[D],[D]]});
ok(!o.some(a=>a.rule==='palsu'),'orang berbaring yang terbaca "dog" tidak memicu alarm palsu hewan');}
/* lima kamera per rumah; tiap kamera punya klip Normal sebagai bawaan */
ok(run("CDRUANG.map(function(r){return r.id;}).join()")==='depan,tamu,keluarga,dapur,tidur','lima kamera rumah: halaman depan, ruang tamu, ruang keluarga, dapur, kamar tidur');
ok(run("cdCams().filter(function(c){return c.kind==='rumah'&&c.house==='A3';}).length")===5,'rumah A3 punya 5 kamera');
ok(run("HL.every(function(h){return cdCams().filter(function(c){return c.house===h.id;}).length===5;})"),'semua rumah punya 5 kamera (perlindungan sama)');
ok(run("cdCams().every(function(c){var k=CDCLIPS.find(function(x){return x.id===c.clips[0];});return k&&k.normal;})"),'klip pertama tiap kamera = Normal');
ok(run("cdCams().every(function(c){return c.clips.every(function(id){return CDCLIPS.some(function(x){return x.id===id;});});})"),'semua klip kamera terdaftar di CDCLIPS');
ok(run("cdCam('H:A3').id")==='H:A3:depan','\'H:A3\' tanpa ruang = kamera halaman depan A3');
ok(run("cdCam('H:A3:keluarga').clips").includes('maling')&&!run("cdCam('H:A3').clips").includes('maling'),'klip maling ada di kamera ruang keluarga, bukan di halaman');
ok(run("cdCam('H:A3:depan').zone")!==null&&run("cdCam('H:A3:tamu').zone")===null,'zona halaman hanya untuk kamera depan; kamera dalam memakai seluruh frame');
ok(run("CDRUANG.every(function(r){return r.clips.every(function(id){return !!CDREPLAY[id];});})")&&run("!!CDREPLAY.jalan"),'semua klip punya hasil Astra rekaman (mode Putar ulang)');
const mdir=path.join(__dirname,'..','public','models');
ok(['yolo26n.onnx','yolo26n-pose.onnx'].every(f=>fs.existsSync(path.join(mdir,f))),'model ONNX ada di public/models/ (jalankan scripts/export-models.sh)');

const pub=path.join(__dirname,'..','public');
ok(['ort.min.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm'].every(f=>fs.existsSync(path.join(pub,'vendor','ort',f))),'salinan onnxruntime-web ada di public/vendor/ort/ (jalan tanpa internet)');
ok(run('CDCFG.ort').startsWith('vendor/')&&/onnxruntime-web@1\.22\.0/.test(run('CDCFG.ortCdn')),'mesin lokal dipakai dulu, CDN versi sama sebagai cadangan');
const vc=JSON.parse(fs.readFileSync(path.join(__dirname,'..','vercel.json'),'utf8'));
const hd=(vc.headers||[]).flatMap(h=>h.headers).reduce((o,h)=>(o[h.key]=h.value,o),{});
ok(hd['Cross-Origin-Opener-Policy']==='same-origin'&&hd['Cross-Origin-Embedder-Policy']==='credentialless','vercel.json: header isolasi untuk thread WASM');
const stat=fs.readFileSync(path.join(__dirname,'..','tools','static.cjs'),'utf8');
ok(/Cross-Origin-Embedder-Policy':'credentialless'/.test(stat)&&/'\.wasm':'application\/wasm'/.test(stat),'tools/static.cjs meniru header Vercel + tipe .wasm');
run("initState()");run(`cdAct({rule:'hewan',skor:0.6,n:3,jenis:'bird'},cdCam('U:6'),null)`);
ok(run("S.logs.some(function(l){return /hewan terdeteksi|animal detected/.test(l.text)&&!/bird/.test(l.text);})"),'hewan liar: teks menyebut "hewan", tanpa kelas COCO mentah');
ok(fs.existsSync(path.join(__dirname,'..','LICENSE'))&&/AFFERO/.test(fs.readFileSync(path.join(__dirname,'..','LICENSE'),'utf8')),'LICENSE AGPL-3.0 ada (model YOLO)');

console.log(fail?fail+' GAGAL':'Semua uji kamera lulus');process.exit(fail?1:0);
