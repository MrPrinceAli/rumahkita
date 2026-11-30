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
/* Aturan respons insiden (revisi 30 Nov 2026) */
// maling: gerbang dikunci, hanya satpam yang membuka, tidak lepas sendiri
run("initState();S.target='A3';startMaling()");sim(14,null);
ok(run('S.gate')==='terkunci','maling: gerbang utama ditutup dan dikunci otomatis');
ok(run("H.A3.kosong&&H.A3.door==='dikunci otomatis'||H.A3.door==='terkunci'"),'maling: rumah target yang kosong terkunci');
ok(run("HL.some(function(h){return h.kosong&&h.id!=='A3';})"),'ada rumah lain yang sedang kosong (data awal)');
ok(run("HL.filter(function(h){return h.kosong;}).every(function(h){return h.door==='terkunci'||h.door==='dikunci otomatis';})"),'maling: semua rumah kosong terkunci');
ok(run("HL.filter(function(h){return !h.kosong;}).every(function(h){return h.door!=='dikunci otomatis';})"),'maling: rumah berpenghuni TIDAK dikunci otomatis');
ok(run("HL.filter(function(h){return h.sens.kunci;}).every(function(h){return S.lockSug[h.id]===S.incs[0].id;})"),'maling: semua rumah (kosong & berpenghuni) diberi pilihan kunci/buka');
ok(run("S.phone.some(function(p){return /seluruh warga|all residents/.test(p.who)&&p.act==='pilihkunci';})"),'maling: seluruh warga menerima alert berisi pilihan kunci');
run("S.role='pengurus';gateManualOpen()");ok(run('S.gate')==='terkunci','maling: pengurus TIDAK bisa membuka gerbang');
run("S.role='satpam'");sim(110,null);
ok(run("active().some(function(i){return i.type==='maling';})")&&run('S.gate')==='terkunci','maling: kunci gerbang tidak lepas sendiri setelah 2 menit');
run("S.role='satpam';gateManualOpen()");ok(run('S.gate')==='terbuka','maling: satpam membuka gerbang');
// kunci rumah kosong LANGSUNG pada sinyal pertama (Siaga 1), sebelum Siaga 2
run("initState();S.target='A3';H.A7.kosong=true;H.A7.door='tidak terkunci';startMaling()");
{let t=0;while(t<30&&!run("(S.incs[0]||{}).lvl>=1")){sim(0.5,null);t+=0.5;}}
ok(run("S.incs[0].lvl")===1,'maling: masih Siaga 1 saat diperiksa');
ok(run("H.A7.door")==='dikunci otomatis','maling: rumah kosong langsung dikunci otomatis di Siaga 1');
ok(run("S.phone.some(function(p){return p.act==='pilihkunci';})"),'maling: alert seluruh warga sudah terkirim di Siaga 1');
// rumah berpenghuni: kunci atau biarkan
{const o=run("(HL.find(function(h){return !h.kosong&&h.sens.kunci&&h.door==='tidak terkunci'&&S.lockSug[h.id];})||{}).id");
 ok(!!o,'ada rumah berpenghuni tak terkunci yang ditanya');
 if(o){run(`S.role='pemilik';S.ownerHouse='${o}';skipDoor('${o}')`);
   ok(run(`H['${o}'].door`)==='tidak terkunci'&&!run(`S.lockSug['${o}']`),'penghuni memilih tidak mengunci');}
 const o2=run("(HL.find(function(h){return !h.kosong&&h.sens.kunci&&h.door==='tidak terkunci'&&S.lockSug[h.id];})||{}).id");
 if(o2){run(`S.role='pemilik';S.ownerHouse='${o2}';toggleDoor('${o2}')`);
   ok(run(`H['${o2}'].door`)==='terkunci'&&!run(`S.lockSug['${o2}']`),'penghuni memilih mengunci');}
 run("S.role='satpam'");}
// pin alert 3D: simbol per jenis kejadian + lencana sumber/tetangga (16_efek3.js, fungsi murni)
vm.runInContext(fs.readFileSync(path.join(dir,'16_efek3.js'),'utf8'),ctx,{filename:'16_efek3.js'});
run("initState();S.target='A3';startMaling();S.target='C5';startKebakaran();startMedis({house:'D7'});startHewan({lokasi:'uji',titik:{x:CAMS[4].x,y:CAMS[4].y}})");sim(13,null);
{const pin=run("efekDaftarPin().map(function(p){return (p.h?p.h.id:'titik')+':'+p.jenis+':'+p.lencana;})");
 ok(pin.indexOf('A3:maling:sumber')>=0&&pin.indexOf('C5:kebakaran:sumber')>=0&&pin.indexOf('D7:medis:sumber')>=0,'pin: rumah sumber memakai simbol jenisnya + lencana "!"');
 ok(pin.indexOf('titik:hewan:null')>=0,'pin: hewan liar di area umum mendapat pin di letak kamera');
 ok(pin.some(function(p){return /^A[1-5]:maling:tetangga$/.test(p);}),'pin: tetangga maling memakai simbol maling + lencana lonceng');
 ok(pin.length<=12,'pin: paling banyak 12');}
run("initState();startPalsu()");sim(13,null);
ok(run("efekDaftarPin().filter(function(p){return p.lencana==='sumber';}).every(function(p){return p.jenis==='palsu';})"),'pin: alarm palsu memakai jenis palsu (digambar sama dengan maling)');
run("initState();startBanjir()");sim(60,null);
ok(run("efekDaftarPin().length>0&&efekDaftarPin().every(function(p){return p.jenis==='banjir'&&p.lencana===null;})"),'pin: banjir = simbol air tanpa lencana (kejadian tingkat cluster)');
// maling saat pemilik di rumah: pintu rumah target tidak dikunci
run("initState();H.B4.door='tidak terkunci';startMaling({house:'B4',kosong:false})");sim(14,null);
ok(run("H.B4.door")==='tidak terkunci','maling: pemilik di rumah → pintu target TIDAK dikunci otomatis');
// pemilik rumah kosong: tetap kunci / buka
run("initState();S.target='A3';startMaling()");sim(14,null);
{const k=run("(HL.find(function(h){return h.door==='dikunci otomatis'&&h.id!=='A3';})||{}).id");
 ok(!!k,'ada rumah kosong yang dikunci otomatis');
 if(k){run(`S.role='pemilik';S.ownerHouse='${k}';keepDoor('${k}')`);ok(run(`H['${k}'].door`)==='terkunci','pemilik memilih tetap kunci');
   run(`toggleDoor('${k}')`);ok(run(`H['${k}'].door`)==='tidak terkunci','pemilik bisa membuka kunci');}
 run("S.role='satpam'");}
// kebakaran: tetangga dibuka kuncinya, verifikasi 2 menit, alarm palsu memulihkan kunci
run("initState();S.target='A3';H.A2.door='terkunci';H.A4.door='terkunci';startKebakaran()");sim(15,null);
ok(run("H.A2.door")==='dibuka otomatis'&&run("H.A4.door")==='dibuka otomatis','kebakaran: kunci tetangga terdekat dilepas otomatis');
ok(Math.abs(run("S.incs[0].verify.deadline-S.incs[0].t.verifikasi")-120)<0.01,'kebakaran: satpam diberi waktu verifikasi 2 menit');
run("S.role='satpam';doVerify(S.incs[0].id,'palsu')");
ok(run("H.A2.door")==='terkunci'&&run("H.A4.door")==='terkunci','kebakaran palsu: kunci tetangga dikembalikan');
// gempa: semua kunci dilepas, kunci otomatis maling diblokir
run("initState();HL.forEach(function(h){h.door='terkunci';});startGempa()");sim(14,null);
ok(run("active().some(function(i){return i.type==='gempa'&&i.lvl>=2;})"),'gempa: siaga 2 tercapai');
ok(run("HL.every(function(h){return h.door!=='terkunci'&&h.door!=='dikunci otomatis';})"),'gempa: semua kunci pintar dilepas');
run("S.target='C5';startMaling()");sim(14,null);
ok(run("HL.every(function(h){return h.door!=='dikunci otomatis';})")&&run('S.gate')==='terbuka','gempa: maling tidak bisa mengunci pintu maupun gerbang');
// banjir: pengurus yang memutuskan evakuasi, satpam menerima peta, alert per rumah
run("initState();startBanjir()");sim(60,null);
{const b=run("S.incs.find(function(i){return i.type==='banjir';})");
 ok(b.verify&&b.verify.role==='pengurus','banjir: keputusan evakuasi diminta dari pengurus');
 ok(run("S.phone.some(function(p){return p.act==='peta';})"),'banjir: satpam menerima peta area terdampak');
 ok(run("S.phone.some(function(p){return p.houses&&p.houses.length===1&&/banjir|flood|air|water/i.test(p.text);})"),'banjir: alert berbasis risiko per rumah');}
// cuaca ekstrem: gerbang dan kunci tidak berubah
run("initState()");{const before=run("HL.map(function(h){return h.door;}).join()");run('startPetir()');sim(20,null);
 ok(run('S.gate')==='terbuka'&&run("HL.map(function(h){return h.door;}).join()")===before,'cuaca ekstrem: gerbang dan kunci tidak berubah');
 ok(run("S.phone.some(function(p){return /satpam|guard/.test(p.who);})"),'cuaca ekstrem: peringatan dini juga ke satpam');}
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
  ok(dalam>=14,'pelataran gerbang cukup dalam untuk parkir tamu & antrean ('+dalam.toFixed(1)+' m)');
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
  ok(/function bundaran3\(/.test(td)&&/BUNDAR/.test(td),'ada bundaran besar di simpang boulevard (BUNDAR)');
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
// Persimpangan: tidak ada pohon atau tiang lampu di aspal jalan utama
const diAspal=(x,y)=>run('ROADS').some(r=>Math.abs(y-r)<5.0&&x>0&&x<120);
ok(run('TREES').every(t=>!diAspal(t[0],t[1])),'tidak ada pohon tumbuh di aspal jalan utama (termasuk simpang boulevard)');
ok(run('LAMPS').every(t=>!diAspal(t[0],t[1])),'tidak ada tiang lampu berdiri di aspal jalan utama');
// Warga pejalan kaki: di trotoar; aspal hanya di titik penyeberangan
run('initState()');let aspal=0,total=0,liar=[];
for(let t=0;t<400;t+=0.05){run('step(0.05)');if(Math.round(t*20)%10)continue;
  run("S.npc.filter(function(p){return p.kind==='jalan';})").forEach(p=>{total++;
    if(diAspal(p.x,p.y)){aspal++;const zebra=run('zebraDi(nearRoad('+p.y+'))').some(z=>Math.abs(p.x-z)<1.0);if(!zebra&&!(p.x>54&&p.x<66))liar.push([+p.x.toFixed(1),+p.y.toFixed(1)]);}});}
ok(liar.length===0,'warga hanya menyeberang jalan di zebra cross'+(liar.length?' ('+JSON.stringify(liar.slice(0,3))+')':''));
ok(aspal/total<0.15,'warga di aspal < 15% waktu (hanya saat menyeberang) ('+(aspal/total*100).toFixed(1)+'%), sisanya di trotoar');
// Bundaran besar: warga & satpam tidak masuk cincin; pohon & lampu tidak di dalamnya
{run('initState()');let masuk=0;
 for(let t=0;t<300;t+=0.05){run('step(0.05)');if(Math.round(t*20)%5)continue;
   run('S.npc').forEach(p=>{if(run('diBundar('+p.x+','+p.y+',0)'))masuk++;});}
 ok(masuk===0,'warga tidak berjalan di dalam cincin bundaran ('+masuk+' sampel)');
 run('initState();startGempa()');masuk=0;
 for(let t=0;t<260;t+=0.05){run('step(0.05)');if(Math.abs(t-120)<0.03)run("active().forEach(function(i){closeManual(i.id);})");if(Math.round(t*20)%5)continue;
   run('S.npc').forEach(p=>{if(run('diBundar('+p.x+','+p.y+',0)'))masuk++;});}
 ok(masuk===0,'evakuasi & kembali dari titik kumpul tidak memotong cincin bundaran');
 run("initState();S.target='C5';startMaling()");let pulau=0;
 for(let t=0;t<120;t+=0.05){run('step(0.05)');run("S.role='satpam';active().forEach(function(i){if(i.verify&&!i.verify.done&&canVerify(i,'satpam'))doVerify(i.id,'nyata');})");
   const sp=run('S.sp');if(Math.hypot(sp.x-run('BUNDAR.x'),sp.y-run('BUNDAR.y'))<run('BUNDAR.rPulau')+0.3)pulau++;}
 ok(pulau===0,'satpam memutari pulau tugu, tidak menembusnya');
 ok(run('TREES').every(t=>!run('diBundar('+t[0]+','+t[1]+',0.5)'))&&run('LAMPS').every(t=>!run('diBundar('+t[0]+','+t[1]+',0.5)')),'tidak ada pohon atau tiang lampu di dalam bundaran');
 ok(run('LAMPS').every(t=>!(t[0]>54.5&&t[0]<65.5&&run('ROADS').some(r=>Math.abs(t[1]-r)<7))),'tidak ada tiang lampu di aspal mulut boulevard');
 ok(run('zebraDi(BUNDAR.y)').every(z=>Math.abs(z-run('BUNDAR.x'))>run('BUNDAR.rLuar')+1),'zebra cross jalan berbundaran berada di luar cincin');}
/* Pemilik memverifikasi: pilihannya harus dihormati (dulu SELALU jadi alarm palsu) */
{run("initState();S.target='A3';S.ownerHouse='A3';startMaling()");
 for(let t=0;t<15;t+=0.05)run('step(0.05)');
 run("S.role='pemilik';var _i=active().filter(function(i){return i.type==='maling';})[0];doVerify(_i.id,'nyata')");
 ok(!run("S.incs.filter(function(i){return i.type==='maling';})[0].closed")&&run("S.incs.filter(function(i){return i.type==='maling';})[0].lvl")===3,'pemilik pilih "ancaman nyata" → insiden TIDAK ditutup, naik ke Siaga 3');
 run("initState();S.target='A3';S.ownerHouse='A3';startMaling()");
 for(let t=0;t<15;t+=0.05)run('step(0.05)');
 run("S.role='pemilik';var _j=active().filter(function(i){return i.type==='maling';})[0];doVerify(_j.id,'palsu')");
 ok(run("S.incs.filter(function(i){return i.type==='maling';})[0].result")==='palsu','pemilik pilih "itu kami" → ditutup sebagai alarm palsu');
 ok(run("TYPE.maling.optsPemilik.length")===2&&run("TYPE.kebakaran.optsPemilik.length")===2,'pemilik punya pilihan verifikasi sendiri');
 run("S.role='satpam'");}
console.log(fail?`\n${fail} uji GAGAL`:'\nSemua uji lulus');process.exit(fail?1:0);
