/* Handler server Griya Aksa (Web standard Request → Response).
   Dipakai oleh api/index.js (Vercel Function). Rahasia dibaca dari env (process.env di Vercel).
   - /api/ai     (POST) proxy aman ke penyedia AI (Lucif / OpenAI-compatible), lapisan AI Astra
                 task: cctv_rumah, cctv_jalan, cctv_scan (panel Kamera), ringkasan
   - /api/bmkg   (GET)  data publik BMKG (gempa terkini, prakiraan cuaca), cache CDN 2 menit
   - /api/notify (POST) notifikasi demo ke Telegram
   - /api/health (GET)  fitur apa yang aktif, tanpa membocorkan rahasia */


const TASKS={
  cctv_rumah:{img:true,system:`Kamu adalah modul visi untuk sistem keamanan perumahan Griya Aksa (simulasi, data fiktif).
Baca SATU foto kamera luar rumah. Jelaskan apa yang terlihat secara netral dan singkat.
Larangan: jangan mengenali wajah atau identitas, jangan menebak ras/etnis/agama, jangan menuduh. Jelaskan perilaku dan objek saja.
Balas HANYA JSON valid tanpa teks lain:
{"label":"orang_tak_dikenal|orang|hewan|kendaraan|asap|api|kosong|tidak_jelas","yakin":0.0-1.0,"ringkas":"maks 35 kata, bahasa Indonesia","saran":"maks 15 kata untuk satpam"}`},
  cctv_jalan:{img:true,system:`Kamu adalah modul visi untuk pemantauan genangan di jalan perumahan (simulasi, data fiktif).
Di foto ada patok meteran berwarna: hijau (bawah), kuning (tengah), merah (atas). Tentukan warna TERTINGGI yang sudah tersentuh air.
Kamera hanya pendapat kedua; jangan menebak tinggi air dalam cm bila patok tidak terlihat.
Balas HANYA JSON valid tanpa teks lain:
{"label":"genangan|kering|tidak_jelas","patok":"hijau|kuning|merah|tidak_terlihat","yakin":0.0-1.0,"ringkas":"maks 30 kata, bahasa Indonesia","saran":"maks 15 kata untuk warga"}`},
  /* Pemindaian berkala panel Kamera: satu frame per kamera aktif tiap 30 dtk.
     Labelnya dipetakan ke skenario oleh ATURAN di browser (10_cctv_detect.js);
     di sini hanya dipastikan labelnya salah satu dari daftar. */
  cctv_scan:{img:true,labels:['api','asap','banjir','hewan_liar','orang_jatuh','aman','lainnya'],system:`Kamu adalah modul visi untuk sistem keamanan perumahan Griya Aksa (simulasi, data fiktif).
Baca SATU frame kamera (kamera luar rumah atau kamera area umum). Pilih SATU label yang paling menggambarkan kejadian:
api = nyala api terlihat; asap = asap tebal tanpa api terlihat; banjir = jalan atau halaman tergenang air; hewan_liar = hewan liar atau berbahaya (ular, biawak, monyet, anjing liar, dll.); orang_jatuh = orang terbaring di lantai/tanah dan tampak tidak bergerak; aman = tidak ada kejadian penting (termasuk kucing atau hewan peliharaan); lainnya = ada hal lain yang perlu dilihat manusia.
Larangan: jangan mengenali wajah atau identitas, jangan menebak ras/etnis/agama, jangan menuduh, jangan menyebut penyakit. Jelaskan perilaku dan objek saja.
Balas HANYA JSON valid tanpa teks lain:
{"label":"api|asap|banjir|hewan_liar|orang_jatuh|aman|lainnya","yakin":0.0-1.0,"ringkas":"maks 30 kata, bahasa Indonesia","saran":"maks 15 kata untuk satpam"}`},
  ringkasan:{img:false,system:`Kamu menulis ringkasan penutup insiden untuk pengurus perumahan (simulasi, data fiktif).
Gunakan bahasa Indonesia yang awam. Jangan menyebut nama orang atau penyakit. Jangan mengarang fakta di luar log.
Balas HANYA JSON valid: {"ringkas":"maks 60 kata","saran":"maks 20 kata, satu perbaikan untuk ke depan"}`}
};
const MAX_IMG=1_500_000, MAX_CTX=4000, RL_MAX=12, RL_WIN=60_000;
const hits=new Map(); // pembatas laju per isolate (sederhana)

const json=(o,s=200,cc='no-store')=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json; charset=utf-8','cache-control':cc}});
function parseJSON(text){
  if(!text)return null;
  try{return JSON.parse(text);}catch(e){}
  const m=String(text).match(/\{[\s\S]*\}/);if(!m)return null;
  try{return JSON.parse(m[0]);}catch(e){return null;}
}

export async function handleAi(request,env){
  if(request.method!=='POST')return json({ok:false,error:'Gunakan POST'},405);
  if(!env.AI_API_KEY)return json({ok:false,error:'AI_API_KEY belum diatur di server'},503);
  if(!env.DEMO_PASSCODE)return json({ok:false,error:'DEMO_PASSCODE belum diatur di server'},503);
  if(request.headers.get('x-demo-pass')!==env.DEMO_PASSCODE)return json({ok:false,error:'Kode presenter salah'},401);

  const ip=(request.headers.get('x-forwarded-for')||'x').split(',')[0].trim(),now=Date.now();
  const arr=(hits.get(ip)||[]).filter(t=>now-t<RL_WIN);
  if(arr.length>=RL_MAX)return json({ok:false,error:'Terlalu sering, coba sebentar lagi'},429);
  arr.push(now);hits.set(ip,arr);

  let body;try{body=await request.json();}catch(e){return json({ok:false,error:'Body bukan JSON'},400);}
  const T=TASKS[body&&body.task];if(!T)return json({ok:false,error:'task tidak dikenal'},400);
  const ctx=JSON.stringify(body.ctx||{});if(ctx.length>MAX_CTX)return json({ok:false,error:'ctx terlalu besar'},413);
  let image=null;
  if(T.img){
    image=body.image;
    if(typeof image!=='string'||!/^data:image\/(jpeg|png|webp);base64,/.test(image))return json({ok:false,error:'image harus data URL jpeg/png/webp'},400);
    if(image.length>MAX_IMG)return json({ok:false,error:'image terlalu besar'},413);
  }

  /* Bahasa jawaban mengikuti bahasa yang sedang dipakai pengunjung. Nilai lain diabaikan. */
  const lang=body&&body.lang==='id'?'id':'en';
  const sys=T.system+(lang==='id'
    ?'\nTulis isi "ringkas" dan "saran" dalam Bahasa Indonesia yang awam.'
    :'\nWrite the "ringkas" and "saran" values in plain English. Keep the JSON keys and the label values exactly as specified.');

  const base=(env.AI_BASE_URL||'https://api.openai.com/v1').replace(/\/+$/,'');
  const model=env.AI_MODEL||'gpt-6.2-astra';
  const style=(env.AI_API_STYLE||'chat').toLowerCase();
  const userText='Konteks (JSON): '+ctx;
  let url,payload;
  if(style==='responses'){
    url=base+'/responses';
    const content=[{type:'input_text',text:userText}];if(image)content.push({type:'input_image',image_url:image});
    payload={model,instructions:sys,input:[{role:'user',content}],reasoning:{effort:env.AI_REASONING||'low'}};
  }else{
    url=base+'/chat/completions';
    const content=[{type:'text',text:userText}];if(image)content.push({type:'image_url',image_url:{url:image}});
    payload={model,messages:[{role:'system',content:sys},{role:'user',content}]};
    if(env.AI_JSON_MODE==='1')payload.response_format={type:'json_object'};
  }

  const t0=Date.now();const ctl=new AbortController();const to=setTimeout(()=>ctl.abort(),25_000);
  try{
    const r=await fetch(url,{method:'POST',signal:ctl.signal,headers:{'content-type':'application/json','authorization':'Bearer '+env.AI_API_KEY},body:JSON.stringify(payload)});
    const raw=await r.text();
    if(!r.ok)return json({ok:false,error:'Penyedia AI '+r.status+': '+raw.slice(0,200)},502);
    const j=parseJSON(raw)||{};
    let text='';
    if(style==='responses'){
      text=j.output_text||((j.output||[]).flatMap(o=>o.content||[]).map(c=>c.text||'').join(''));
    }else{
      const m=j.choices&&j.choices[0]&&j.choices[0].message;text=m?(typeof m.content==='string'?m.content:(m.content||[]).map(c=>c.text||'').join('')):'';
    }
    const data=parseJSON(text);
    if(!data||typeof data.ringkas!=='string')return json({ok:false,error:'Balasan model bukan JSON yang diharapkan'},502);
    /* Task berlabel tetap: label di luar daftar dianggap 'lainnya', supaya
       browser tidak pernah memetakan teks bebas dari model ke sebuah aksi. */
    if(T.labels){const lab=String(data.label||'').toLowerCase().trim();data.label=T.labels.includes(lab)?lab:'lainnya';
      const y=Number(data.yakin);data.yakin=Number.isFinite(y)?Math.max(0,Math.min(1,y)):null;}
    return json({ok:true,data,model,ms:Date.now()-t0});
  }catch(e){
    return json({ok:false,error:e.name==='AbortError'?'timeout ke penyedia AI':'gagal menghubungi penyedia AI'},504);
  }finally{clearTimeout(to);}
}

/* ---------- BMKG ---------- */
export async function handleBmkg(request,env){
  const src=new URL(request.url).searchParams.get('src');
  let url;
  if(src==='gempa')url='https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json';
  else if(src==='cuaca'){
    const adm4=env.BMKG_ADM4||'';
    if(!/^\d{2}\.\d{2}\.\d{2}\.\d{4}$/.test(adm4))return json({ok:false,error:'BMKG_ADM4 belum diatur (format 31.74.xx.xxxx)'},503);
    url='https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4='+encodeURIComponent(adm4);
  }else return json({ok:false,error:'src harus gempa atau cuaca'},400);
  try{
    const r=await fetch(url,{headers:{'accept':'application/json','user-agent':'GriyaAksa-demo'}});
    if(!r.ok)return json({ok:false,error:'BMKG '+r.status},502);
    const data=await r.json();
    return json({ok:true,source:'BMKG',url,fetchedAt:new Date().toISOString(),data},200,'public, s-maxage=120, stale-while-revalidate=60');
  }catch(e){return json({ok:false,error:'gagal mengambil data BMKG'},502);}
}

/* ---------- Telegram ---------- */
export async function handleNotify(request,env){
  if(request.method!=='POST')return json({ok:false,error:'Gunakan POST'},405);
  if(!env.TELEGRAM_BOT_TOKEN||!env.TELEGRAM_CHAT_ID)return json({ok:false,error:'Telegram belum diatur'},503);
  if(!env.DEMO_PASSCODE||request.headers.get('x-demo-pass')!==env.DEMO_PASSCODE)return json({ok:false,error:'Kode presenter salah'},401);
  let b;try{b=await request.json();}catch(e){return json({ok:false,error:'Body bukan JSON'},400);}
  const text=String(b&&b.text||'').slice(0,400);if(!text)return json({ok:false,error:'text kosong'},400);
  const r=await fetch('https://api.telegram.org/bot'+env.TELEGRAM_BOT_TOKEN+'/sendMessage',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({chat_id:env.TELEGRAM_CHAT_ID,text:'[SIMULASI Griya Aksa] '+text})});
  return json({ok:r.ok},r.ok?200:502);
}

/* ---------- health ---------- */
export function handleHealth(request,env){
  const body={functions:true,host:'vercel',ai:!!(env.AI_API_KEY&&env.DEMO_PASSCODE),model:env.AI_MODEL||'gpt-6.2-astra',
    telegram:!!(env.TELEGRAM_BOT_TOKEN&&env.TELEGRAM_CHAT_ID),bmkgCuaca:!!env.BMKG_ADM4};
  return new Response(JSON.stringify(body),{headers:{'content-type':'application/json','cache-control':'no-store'}});
}
