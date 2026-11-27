/* Uji handler server (Vercel) dengan fetch tiruan: node tests/functions.test.mjs */
import {handleAi,handleHealth} from '../lib/handlers.js';
import api from '../api/index.js';
const ai=({request,env})=>handleAi(request,env);
const health=({env})=>handleHealth(new Request('https://x/api/health'),env);
let fail=0;const ok=(c,m)=>{console.log((c?'ok   ':'GAGAL ')+m);if(!c)fail++;};
const env={AI_API_KEY:'k',DEMO_PASSCODE:'rahasia',AI_BASE_URL:'https://contoh.invalid/v1',AI_MODEL:'gpt-6.2-astra'};
const req=(body,pass='rahasia')=>new Request('https://x/api/ai',{method:'POST',headers:{'content-type':'application/json','x-demo-pass':pass},body:JSON.stringify(body)});
const img='data:image/jpeg;base64,'+'A'.repeat(100);
let seen=null;
globalThis.fetch=async(url,init)=>{seen={url,body:JSON.parse(init.body)};return new Response(JSON.stringify({choices:[{message:{content:'```json\n{"label":"hewan","yakin":0.8,"ringkas":"Kucing di halaman.","saran":"Tidak perlu tindakan."}\n```'}}]}),{status:200});};
let r=await ai({request:req({task:'cctv_rumah',ctx:{jam:'21:00'},image:img}),env});let j=await r.json();
ok(r.status===200&&j.ok&&j.data.label==='hewan','chat: JSON dari model terbaca (termasuk dibungkus ```)');
ok(seen.url==='https://contoh.invalid/v1/chat/completions'&&seen.body.model==='gpt-6.2-astra','chat: URL & model benar');
ok(seen.body.messages[1].content[1].image_url.url===img,'chat: gambar dikirim sebagai image_url');
r=await ai({request:req({task:'cctv_rumah',image:img},'salah'),env});ok(r.status===401,'kode presenter salah ditolak');
r=await ai({request:req({task:'hapus_semua'}),env});ok(r.status===400,'task tak dikenal ditolak');
r=await ai({request:req({task:'cctv_rumah',image:'http://x'}),env});ok(r.status===400,'gambar bukan data URL ditolak');
globalThis.fetch=async(url,init)=>{seen={url,body:JSON.parse(init.body)};return new Response(JSON.stringify({output_text:'{"ringkas":"Selesai.","saran":"-"}'}),{status:200});};
r=await ai({request:req({task:'ringkasan',ctx:{}}),env:{...env,AI_API_STYLE:'responses'}});j=await r.json();
ok(j.ok&&seen.url.endsWith('/responses')&&seen.body.reasoning.effort==='low','responses API: format & reasoning');
r=await ai({request:req({task:'ringkasan'}),env:{DEMO_PASSCODE:'x'}});ok(r.status===503,'tanpa AI_API_KEY → 503');
const h=await (await health({env})).json();ok(h.ai===true&&!('AI_API_KEY' in h),'health tidak membocorkan rahasia');
// router Vercel: /api/health dan rute tak dikenal
process.env.AI_API_KEY='k';process.env.DEMO_PASSCODE='p';
let rr=await api.fetch(new Request('https://x/api?path=health'));ok(rr.status===200&&(await rr.json()).host==='vercel','router: /api/health (lewat rewrite ?path=)');
rr=await api.fetch(new Request('https://x/api/health'));ok(rr.status===200,'router: /api/health (path langsung)');
rr=await api.fetch(new Request('https://x/api?path=hapus'));ok(rr.status===404,'router: rute tak dikenal → 404');
// URL bersih: dashboard disajikan di /app, bukan /app.html
{
  const fs=await import('node:fs'), path=await import('node:path');
  const url=await import('node:url');
  const dir=path.dirname(url.fileURLToPath(import.meta.url));
  const vc=JSON.parse(fs.readFileSync(path.join(dir,'..','vercel.json'),'utf8'));
  ok(vc.cleanUrls===true,'vercel.json: cleanUrls menyala');
  /* trailingSlash harus false. Pada /app/ semua tautan relatif di halaman
     (css/…, js/…) dicari di dalam /app/ dan dashboard gagal dimuat total —
     kegagalan senyap yang hanya terlihat di produksi. */
  ok(vc.trailingSlash===false,'vercel.json: trailingSlash false (tautan relatif ikut rusak kalau true)');
  const land=fs.readFileSync(path.join(dir,'..','public','index.html'),'utf8');
  const lama=land.match(/href="[^"]*\.html"/g)||[];
  ok(lama.length===0,'landing page tidak menautkan berkas .html'+(lama.length?' ('+lama.join(', ')+')':''));
  ok(/href="\/app"/.test(land),'landing page menautkan /app');
  const ss=fs.readFileSync(path.join(dir,'..','tools','static.cjs'),'utf8');
  ok(/308/.test(ss)&&/endsWith\('\.html'\)/.test(ss),'server statis lokal ikut aturan cleanUrls');
}
console.log(fail?fail+' GAGAL':'Semua uji lulus');process.exit(fail?1:0);
