/* Uji mesin simulasi tanpa browser: node tests/engine.test.cjs
   Memuat skrip klasik ke satu konteks vm, menjalankan tiap skenario,
   memverifikasi sebagai satpam, dan memastikan tidak ada galat & insiden tertutup. */
const fs=require('fs'),path=require('path'),vm=require('vm');
const dir=path.join(__dirname,'..','public','js');
const ctx={console,Math,Date,JSON,Set,Object,Array,String,Number,Promise,setTimeout,clearTimeout,performance:{now:()=>Date.now()}};
vm.createContext(ctx);
['i18n.js','00_util.js','01_data.js','02_engine.js','03_scenarios_plus.js','05_bmkg.js'].forEach(f=>vm.runInContext(fs.readFileSync(path.join(dir,f),'utf8'),ctx,{filename:f}));
const run=(code)=>vm.runInContext(code,ctx);
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.error('GAGAL:',m);}else console.log('ok  ',m);};
function sim(sec,verifyOpt){
  for(let t=0;t<sec;t+=0.05){
    run('step(0.05)');
    if(verifyOpt)run(`S.role='satpam';active().forEach(function(i){if(i.verify&&!i.verify.done&&canVerify(i,'satpam'))doVerify(i.id,${JSON.stringify(verifyOpt)});})`);
  }
}
const cases=[
  ['maling','A3','nyata'],['kebakaran','B5','nyata'],['banjir',null,'kirim'],['gempa',null,'nyata'],
  ['petir',null,null],['medis','C1','nyata'],['medis','A1','nyata'],['palsu',null,null],
];
for(const [sc,tgt,opt] of cases){
  run('initState()');if(tgt)run(`S.target='${tgt}'`);
  const fn={maling:'startMaling',kebakaran:'startKebakaran',banjir:'startBanjir',gempa:'startGempa',petir:'startPetir',medis:'startMedis',palsu:'startPalsu'}[sc];
  run(fn+'()');
  sim(160,opt);
  run("active().forEach(function(i){if(i.type!=='sensor')closeManual(i.id);})");
  const inc=run('S.incs[S.incs.length-1]');
  ok(inc&&inc.closed,`${sc}${tgt?' '+tgt:''}: insiden tertutup (${inc&&inc.result})`);
  ok(run('S.logs.length')>=2,`${sc}: linimasa terisi`);
}
// aturan kebakaran: pintu dibuka otomatis bila ada kunci pintar
run("initState();S.target='A3';startKebakaran()");sim(15,null);
ok(run('H.A3.door')==='dibuka otomatis','kebakaran A3 (Plus): kunci pintu dibuka otomatis');
ok(run('S.gate')==='terbuka','kebakaran: gerbang terbuka');
// aturan maling: gerbang ditahan, pintu tetangga hanya disarankan
run("initState();S.target='A3';startMaling()");sim(14,null);
ok(['ditahan','terkunci'].includes(run('S.gate')),'maling: gerbang ditahan');
ok(run("Object.keys(S.lockSug).every(function(k){return H[k].door!=='terkunci';})"),'maling: pintu tetangga TIDAK dikunci otomatis');
// medis: penghuni membatalkan
run("initState();S.target='C1';startMedis()");sim(5,null);run('cancelMed()');
ok(run("S.incs[0].result")==='palsu','medis: penghuni bisa membatalkan dalam 30 dtk');
// pemilik tidak bisa mengunci rumah orang lain
run("initState();S.role='pemilik';S.ownerHouse='A3';var before=H.B4.door;toggleDoor('B4')");
ok(run('H.B4.door===before'),'pemilik tidak bisa mengunci rumah lain');
// kontur: zona rendah kebanjiran lebih dulu, zona tinggi tetap kering
run("initState();startBanjir()");
let firstLow=null,highHit=false;
for(let t=0;t<130;t+=0.05){run('step(0.05)');
  if(firstLow===null&&run("HL.some(function(h){return zona(h)==='rendah'&&h.fld>=2;})"))firstLow=t;
  if(run("HL.some(function(h){return zona(h)==='tinggi'&&h.fld>=1;})"))highHit=true;}
ok(firstLow!==null,'banjir: zona rendah tergenang (pada detik '+Math.round(firstLow)+')');
ok(!highHit,'banjir: zona tinggi tidak tergenang');
ok(run('HL.length')===40,'cluster berisi 40 rumah');
/* Kepadatan kavling. Angka ini yang membuat peta terbaca sebagai perumahan,
   bukan maket: kavling 8,3 m dengan rumah 6,8-7,3 m menyisakan celah samping
   sekitar 1 m, dan tembok batas dipakai berdua dengan tetangga. */
ok(run('COLS.every(function(c,i){return i===0||COLS[i]-COLS[i-1]>=LOTW-0.01||COLS[i]-COLS[i-1]>12;})'),
   'kavling bersebelahan berjarak tepat selebar kavling');
ok(run('HL.every(function(h){return h.w*2<LOTW-0.8;})'),'rumah muat di kavling dengan celah samping');
ok(run('COLS[0]-LOTW/2>0.5&&COLS[COLS.length-1]+LOTW/2<100'),
   'deret tidak menabrak tembok barat maupun jalur jogging timur');
/* Semua pagar depan harus berjarak sama dari sumbu jalan. Kalau tidak,
   ada deret yang pagarnya berdiri di dalam aspal — pernah terjadi, dan
   hanya ketahuan setelah kamera diturunkan ke ketinggian mata. */
ok(run('ROWS.every(function(R){var f=R.face==="S"?-1:1;return Math.abs(Math.abs(R.cy+f*9.4-R.road)-6.6)<0.05;})'),
   'semua pagar depan 6,6 m dari sumbu jalan');

/* ===================== KAMERA AREA UMUM =====================
   Dua hal yang dijaga di sini. Pertama privasi: tidak boleh ada kamera yang
   berdiri di dalam kavling rumah — kamera rumah urusan pemiliknya, dan peta
   tidak pernah menampilkan gambarnya. Kedua konsistensi: ambang patok yang
   dibaca AI lewat kamera harus sama dengan ambang yang dipakai mesin dan
   yang digambar kedua peta. */
ok(run('CAMS.length>=6'),'ada beberapa kamera area umum, bukan satu');
ok(run('ROADCAM===CAMS[0]&&ROADCAM.t==="banjir"'),'kamera banjir utama tetap ROADCAM');
ok(run('CAMS.filter(function(c){return c.t==="banjir";}).length>=2'),'ada kamera pantau genangan di zona rendah');
ok(run(`CAMS.every(function(c){
  return HL.every(function(h){
    var f=h.face==="S"?-1:1, a=h.cy+f*9.4, b=h.cy-f*10.0;
    var dlm=(c.y-Math.min(a,b))*(Math.max(a,b)-c.y)>0;
    return !(Math.abs(c.x-h.cx)<LOTW/2 && dlm);
  });
})`),'tidak ada kamera yang berdiri di dalam kavling rumah');
ok(run('PATOK_AMBANG[0]===0.35&&PATOK_AMBANG[1]===0.65'),'ambang patok warna sesuai mesin banjir');

/* ===================== LETAK GERBANG =====================
   Gerbang boleh dipindah, tapi hanya lewat konstanta GATE. Yang dijaga:
   gerbang benar-benar di tepi kawasan, pelatarannya cukup dalam untuk
   bundaran dan parkir tamu, dan tidak ada koordinat gerbang yang masih
   ditulis tetap di berkas lain. */
ok(run('GATE.y===0||GATE.y===CL.H'),'gerbang berada di tepi kawasan');
ok(run('GATE.dir===1||GATE.dir===-1'),'arah masuk gerbang jelas');
ok(run('Math.abs(gy(10)-GATE.y)===10'),'gy() mengukur jarak masuk dari gerbang');
{ /* pelataran: jarak gerbang ke batas belakang deret terdepan */
  const dalam=run('Math.min.apply(null,ROWS.map(function(R){var f=R.face==="S"?-1:1;return Math.abs(R.cy-f*10.0-GATE.y);}))');
  ok(dalam>=14,'pelataran gerbang cukup dalam untuk bundaran & parkir tamu ('+dalam.toFixed(1)+' m)');
}
ok(run('Math.abs(TK.y0-GATE.y)<20||Math.abs(TK.y1-GATE.y)<20'),'titik kumpul tetap dekat gerbang');

/* Bukaan tembok keliling HARUS di sisi gerbang. Pernah tidak: daftar tembok
   ditulis dua kali dengan bukaan tetap di y=0, jadi setelah gerbang pindah
   ke utara mobil menembus tembok utara dan tembok selatan menganga tanpa
   gerbang. Dijaga dari datanya, bukan dari gambarnya. */
ok(run('PAGAR.filter(function(w){return w[1]===GATE.y&&w[3]===GATE.y;}).length===2'),
   'tembok sisi gerbang terpecah dua, ada bukaannya');
ok(run('PAGAR.some(function(w){return w[1]===GATE.y&&w[2]===55;})&&PAGAR.some(function(w){return w[1]===GATE.y&&w[0]===65;})'),
   'bukaan tembok selebar boulevard (x=55..65)');
ok(run('PAGAR.some(function(w){var s=(GATE.y===0?CL.H:0);return w[1]===s&&w[3]===s&&w[0]===0&&w[2]===120;})'),
   'tembok di seberang gerbang utuh tanpa lubang');
{ const r2d=fs.readFileSync(path.join(dir,'07_render.js'),'utf8');
  const r3d=fs.readFileSync(path.join(dir,'12_three.js'),'utf8');
  ok(/PAGAR\.forEach/.test(r2d)&&/PAGAR\.forEach/.test(r3d),
     'kedua peta menggambar tembok dari daftar yang sama');
  ok(!/\[\[0,0,55,0\]/.test(r2d)&&!/\[\[0,0,55,0\]/.test(r3d),
     'tidak ada lagi daftar tembok yang ditulis tetap');
  /* jalan masuk parkir tamu: petak parkir tanpa jalan menuju ke sana adalah
     kejanggalan yang terlihat jelas dari kamera atas */
  ok(/Jalan masuk parkir/.test(r3d),'parkir tamu punya jalan masuk');
}
ok(run('HL.every(function(h){return (h.cy-GATE.y)*GATE.dir>0;})'),'semua rumah berada di dalam, bukan di luar gerbang');
{ const sc=fs.readFileSync(path.join(dir,'03_scenarios_plus.js'),'utf8');
  const en=fs.readFileSync(path.join(dir,'02_engine.js'),'utf8');
  const td=fs.readFileSync(path.join(dir,'12_three.js'),'utf8');
  ok(!/58\.5/.test(sc)&&/gy\(/.test(sc),'rute warga memakai gy(), bukan koordinat gerbang tetap');
  ok(/gy\(/.test(en)&&/nearRoad\(/.test(en),'rute satpam memakai gy() dan nearRoad()');
  ok(/function bundaran3\(/.test(td),'ada bundaran di pelataran gerbang');
  /* kendaraan harus mengikuti lintasan, bukan menaikkan x lalu membungkus:
     cara lama membuat mobil menembus tembok timur dan barat */
  ok(/titikJalur\(/.test(td)&&!/\(\(v\.t%span\)/.test(td),'kendaraan lewat mengikuti lintasan tertutup di atas aspal');
  ok(/TROTOAR/.test(sc),'pejalan kaki berjalan di trotoar, bukan di badan jalan');
}
{ /* ambang yang dipakai mesin benar-benar PATOK_AMBANG, bukan angka tertulis */
  const src=fs.readFileSync(path.join(dir,'02_engine.js'),'utf8');
  ok(/PATOK_AMBANG\[0\]/.test(src)&&/PATOK_AMBANG\[1\]/.test(src),
     'mesin banjir membaca ambang dari satu tempat');
  const r2d=fs.readFileSync(path.join(dir,'07_render.js'),'utf8');
  const r3d=fs.readFileSync(path.join(dir,'12_three.js'),'utf8');
  ok(/CAMS\.forEach/.test(r2d),'peta 2D menggambar seluruh daftar kamera');
  ok(/CAMS\.forEach/.test(r3d),'peta 3D memakai daftar kamera yang sama');
  ok(/PATOK_AMBANG/.test(r2d)&&/PATOK_AMBANG/.test(r3d),'patok di kedua peta memakai ambang yang sama');
}
// NPC: evakuasi ke titik kumpul saat gempa
run("initState();startGempa()");sim(60,'nyata');
ok(run("S.npc.filter(function(p){return p.x>=TK.x0-1&&p.x<=TK.x1+1&&p.y<=TK.y1+1;}).length")>=8,'gempa: warga NPC berjalan ke titik kumpul');
console.log(fail?`\n${fail} uji GAGAL`:'\nSemua uji lulus');process.exit(fail?1:0);
