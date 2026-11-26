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
ok(run('HL.length')===20,'cluster berisi 20 rumah');
// NPC: evakuasi ke titik kumpul saat gempa
run("initState();startGempa()");sim(60,'nyata');
ok(run("S.npc.filter(function(p){return p.x>=TK.x0-1&&p.x<=TK.x1+1&&p.y<=TK.y1+1;}).length")>=8,'gempa: warga NPC berjalan ke titik kumpul');
console.log(fail?`\n${fail} uji GAGAL`:'\nSemua uji lulus');process.exit(fail?1:0);
