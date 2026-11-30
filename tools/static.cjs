#!/usr/bin/env node
/* Server statis lokal untuk `npm run static`.
   Menggantikan `python3 -m http.server` karena satu alasan: Vercel memakai
   cleanUrls, jadi di produksi dashboard ada di /app tanpa akhiran .html.
   Kalau server lokal tidak ikut aturan itu, tautan di landing page mati saat
   demo luring — dan demo luring adalah jaring pengaman kalau internet lomba
   bermasalah. Jadi aturan URL-nya dibuat sama persis dengan Vercel:
     /app      -> public/app.html
     /app.html -> dialihkan (308) ke /app
     /         -> public/index.html
   Tetap tanpa dependensi: hanya modul bawaan Node. Fungsi /api TIDAK ada di
   sini (itu memang bedanya dengan `npm run server`), jadi AI dan BMKG
   otomatis jatuh ke mode Putar ulang. */
const http=require('http'),fs=require('fs'),path=require('path');

const ROOT=path.join(__dirname,'..','public');
const PORT=+(process.env.PORT||8080);
const TYPE={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json; charset=utf-8','.map':'application/json; charset=utf-8',
  '.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg',
  '.webp':'image/webp','.avif':'image/avif','.gif':'image/gif','.ico':'image/x-icon',
  '.woff':'font/woff','.woff2':'font/woff2','.mp4':'video/mp4','.webm':'video/webm',
  '.txt':'text/plain; charset=utf-8','.webmanifest':'application/manifest+json',
  '.wasm':'application/wasm','.onnx':'application/octet-stream'};
/* Sama dengan header di vercel.json: isolasi lintas-origin supaya deteksi CCTV
   (onnxruntime-web, mode WASM) boleh memakai beberapa thread. 'credentialless'
   tetap mengizinkan Google Fonts dan Three.js dari CDN tanpa header khusus. */
const ISOLASI={'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'credentialless'};

/* Hanya berkas di dalam public/ yang boleh keluar. Tanpa pemeriksaan ini,
   permintaan berisi ../ bisa membaca berkas mana pun di laptop — termasuk
   .env.local. Server ini memang hanya untuk localhost, tapi .env.local
   memegang kunci API sungguhan dan itu bukan hal yang dipertaruhkan. */
function dalamRoot(p){
  const r=path.resolve(p);
  return (r===ROOT||r.startsWith(ROOT+path.sep))?r:null;
}
function berkas(p){
  const r=dalamRoot(p);
  if(!r)return null;
  try{return fs.statSync(r).isFile()?r:null;}catch(e){return null;}
}
function kirim(res,file,kode){
  const ext=path.extname(file).toLowerCase();
  res.writeHead(kode||200,Object.assign({'Content-Type':TYPE[ext]||'application/octet-stream',
    'Cache-Control':'no-cache'},ISOLASI));
  fs.createReadStream(file).pipe(res);
}
function tidakAda(res,pesan){
  res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});
  res.end(pesan||'404');
}

http.createServer(function(req,res){
  let jalur;
  try{jalur=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}
  catch(e){return tidakAda(res,'400');}

  /* Mode statis memang tanpa Vercel Function. Dijawab terang-terangan supaya
     404 di konsol tidak terlihat seperti kerusakan. */
  if(jalur==='/api'||jalur.startsWith('/api/')){
    res.writeHead(404,{'Content-Type':'application/json; charset=utf-8'});
    return res.end(JSON.stringify({error:'mode statis: fungsi /api tidak dijalankan. Pakai `npm run server`.'}));
  }
  /* cleanUrls: .html dan / di ujung dialihkan, sama seperti Vercel */
  if(jalur.endsWith('.html')){
    const bersih=jalur.slice(0,-5).replace(/\/index$/,'/')||'/';
    res.writeHead(308,{Location:bersih});return res.end();
  }
  if(jalur.length>1&&jalur.endsWith('/')){
    res.writeHead(308,{Location:jalur.slice(0,-1)});return res.end();
  }

  const dasar=path.join(ROOT,jalur);
  const f=berkas(dasar)||berkas(dasar+'.html')||berkas(path.join(dasar,'index.html'));
  if(f)return kirim(res,f);
  /* Halaman yang tidak ada dikembalikan ke landing page, bukan ke layar
     kosong: saat demo, salah ketik URL tidak boleh berakhir di halaman mati. */
  const home=berkas(path.join(ROOT,'index.html'));
  if(home)return kirim(res,home,404);
  tidakAda(res);
}).listen(PORT,function(){
  console.log('Griya Aksa (mode statis, tanpa /api) → http://localhost:'+PORT);
  console.log('Dashboard → http://localhost:'+PORT+'/app');
});
