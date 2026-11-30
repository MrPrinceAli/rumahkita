/* ===================== WORKER DETEKSI CCTV =====================
   Menjalankan YOLO26 nano (objek) dan YOLO26 nano-pose di luar thread utama,
   supaya peta tetap ≥ 50 fps. Dibuat oleh 10_cctv_detect.js.

   Pesan masuk:
     {type:'init', ort, wasm, det, pose}   daftar URL onnxruntime-web (lokal, lalu CDN; versi dipatok) & model
     {type:'frame', bmp, pose, t0}          ImageBitmap 640×360; pose=true → jalankan model pose juga
   Pesan keluar:
     {type:'ready', backend}                'WebGPU' atau 'WASM'
     {type:'error', msg}
     {type:'result', dets, poses, ms}       koordinat dalam pecahan frame (0..1)

   Keluaran model diterima dalam dua bentuk:
   - YOLO26 ujung-ke-ujung (tanpa NMS): [1, 300, 6] objek, [1, 300, 57] pose
   - bentuk lama YOLO (perlu NMS):      [1, 84, 8400] objek, [1, 56, 8400] pose
   ================================================================ */
'use strict';
var ort=null,det=null,pose=null,backend='',S=640;
var cvs=null,ctx=null;
/* Ambang pose sengaja rendah: orang berbaring skornya turun (±0,35). Pose
   hanya dipakai untuk aturan jatuh, yang masih butuh badan mendatar DAN
   diam ≥ 5 dtk. Orang dari model pose baru dihitung sebagai "person" di
   atas PERSON_POSE. */
var TH_DET=0.35,TH_POSE=0.25,PERSON_POSE=0.5,IOU=0.5;
var COCO_N=80;
var NAMES=null;

self.onmessage=function(e){
  var m=e.data||{};
  if(m.type==='init')init(m).catch(function(err){self.postMessage({type:'error',msg:String(err&&err.message||err)});});
  else if(m.type==='frame')run(m).catch(function(err){self.postMessage({type:'result',dets:[],poses:[],ms:0,err:String(err&&err.message||err)});});
};

async function init(m){
  /* m.ort & m.wasm: daftar sumber, salinan lokal dulu lalu CDN cadangan (versi sama). */
  var ortUrls=[].concat(m.ort),wasmUrls=[].concat(m.wasm),last=null,i0=0;
  for(var i=0;i<ortUrls.length&&!self.ort;i++){try{importScripts(ortUrls[i]);i0=i;}catch(err){last=err;}}
  if(!self.ort)throw last||new Error('onnxruntime-web tidak bisa dimuat');
  ort=self.ort;
  /* Thread WASM butuh isolasi lintas-origin (header COOP/COEP di vercel.json &
     tools/static.cjs). Tanpa itu SharedArrayBuffer tidak ada → satu thread. */
  var threads=self.crossOriginIsolated?Math.max(1,Math.min(4,((self.navigator&&navigator.hardwareConcurrency)||2)-1)):1;
  if(m.threads>0)threads=Math.min(threads,m.threads);
  ort.env.wasm.numThreads=threads;
  var buat=async function(ep){
    det=await ort.InferenceSession.create(m.det,{executionProviders:[ep],graphOptimizationLevel:'all'});
    pose=await ort.InferenceSession.create(m.pose,{executionProviders:[ep],graphOptimizationLevel:'all'});
  };
  for(var j=i0;j<wasmUrls.length&&!det;j++){
    ort.env.wasm.wasmPaths=wasmUrls[j];
    try{
      if(!m.wasmOnly&&self.navigator&&navigator.gpu){
        try{var ad=await navigator.gpu.requestAdapter();if(ad){await buat('webgpu');backend='WebGPU';}}catch(err){det=pose=null;}
      }
      if(!det){await buat('wasm');backend='WASM';}
    }catch(err){last=err;det=pose=null;}
  }
  if(!det)throw last||new Error('model gagal dimuat');
  cvs=new OffscreenCanvas(S,S);ctx=cvs.getContext('2d',{willReadFrequently:true});
  /* pemanasan: kompilasi shader/kernel sekali sebelum frame pertama */
  var z=new ort.Tensor('float32',new Float32Array(3*S*S),[1,3,S,S]);
  await det.run(feed(det,z));await pose.run(feed(pose,z));
  self.postMessage({type:'ready',backend:backend,threads:backend==='WASM'?threads:1,src:i0===0?'lokal':'cdn'});
}

function feed(sess,t){var o={};o[sess.inputNames[0]]=t;return o;}

/* Letterbox ke 640×640 (isi abu 114, seperti Ultralytics), lalu CHW float 0..1. */
function prep(bmp){
  var w=bmp.width,h=bmp.height,r=Math.min(S/w,S/h),nw=Math.round(w*r),nh=Math.round(h*r);
  var px=Math.floor((S-nw)/2),py=Math.floor((S-nh)/2);
  ctx.fillStyle='rgb(114,114,114)';ctx.fillRect(0,0,S,S);
  ctx.drawImage(bmp,px,py,nw,nh);
  var d=ctx.getImageData(0,0,S,S).data,n=S*S,f=new Float32Array(3*n);
  for(var i=0,j=0;i<n;i++,j+=4){f[i]=d[j]/255;f[n+i]=d[j+1]/255;f[2*n+i]=d[j+2]/255;}
  return {t:new ort.Tensor('float32',f,[1,3,S,S]),px:px,py:py,nw:nw,nh:nh};
}

async function run(m){
  var t0=performance.now();
  var p=prep(m.bmp);m.bmp.close&&m.bmp.close();
  var o=await det.run(feed(det,p.t));
  var dets=parse(o[det.outputNames[0]],false,p);
  /* Model pose dijalankan di setiap frame: model objek kadang menamai tokoh
     berjalan "dog", dan melewatkan orang yang berbaring. */
  var q=await pose.run(feed(pose,p.t));
  var poses=parse(q[pose.outputNames[0]],true,p);
  self.postMessage({type:'result',dets:gabung(dets,poses),poses:poses,ms:performance.now()-t0});
}

function norm(x1,y1,x2,y2,L){
  var cl=function(v){return v<0?0:v>1?1:v;};
  var a=cl((x1-L.px)/L.nw),b=cl((y1-L.py)/L.nh),c=cl((x2-L.px)/L.nw),d=cl((y2-L.py)/L.nh);
  return {x:a,y:b,w:c-a,h:d-b};
}
function kp(arr,off,L){
  var k=[];
  for(var i=0;i<17;i++)k.push([(arr[off+i*3]-L.px)/L.nw,(arr[off+i*3+1]-L.py)/L.nh,arr[off+i*3+2]]);
  return k;
}
function kelas(c){return NAMES[c]||("kelas "+c);}

function parse(t,isPose,L){
  var d=t.dims,a=t.data,out=[],i,r;
  var th=isPose?TH_POSE:TH_DET;
  if(d.length===3&&d[2]<d[1]){
    /* [1, N, K]: ujung-ke-ujung, baris = x1 y1 x2 y2 skor kelas (+ 17×3 titik tubuh) */
    var N=d[1],K=d[2];
    for(i=0;i<N;i++){
      r=i*K;var s=a[r+4];if(!(s>=th))continue;
      var b=norm(a[r],a[r+1],a[r+2],a[r+3],L);if(b.w<=0||b.h<=0)continue;
      if(isPose){b.s=s;b.c='person';b.kp=kp(a,r+6,L);}
      else{b.s=s;b.c=kelas(Math.round(a[r+5]));}
      out.push(b);
    }
    return out;
  }
  /* [1, C, N]: bentuk lama, kotak cx cy w h; perlu NMS */
  var C=d[1],M=d[2],cand=[];
  for(i=0;i<M;i++){
    var best=0,bc=0;
    if(isPose){best=a[4*M+i];}
    else for(var c=4;c<C;c++){var v=a[c*M+i];if(v>best){best=v;bc=c-4;}}
    if(!(best>=th))continue;
    var cx=a[i],cy=a[M+i],w=a[2*M+i],h=a[3*M+i];
    var e={x1:cx-w/2,y1:cy-h/2,x2:cx+w/2,y2:cy+h/2,s:best,cls:bc,i:i};
    cand.push(e);
  }
  cand.sort(function(p,q){return q.s-p.s;});
  var keep=[];
  cand.forEach(function(e){if(keep.every(function(k){return k.cls!==e.cls||iou(k,e)<IOU;}))keep.push(e);});
  keep.slice(0,100).forEach(function(e){
    var b=norm(e.x1,e.y1,e.x2,e.y2,L);b.s=e.s;
    if(isPose){b.c='person';var k=[];for(var j=0;j<17;j++)k.push([(a[(5+j*3)*M+e.i]-L.px)/L.nw,(a[(6+j*3)*M+e.i]-L.py)/L.nh,a[(7+j*3)*M+e.i]]);b.kp=k;}
    else b.c=kelas(e.cls);
    out.push(b);
  });
  return out;
}
/* Orang yang yakin dari model pose menjadi "person" bila model objek belum
   punya kotak orang di tempat itu; kotak kucing/anjing yang menumpuk di atas
   orang itu dibuang (itu orangnya, bukan hewan). */
function gabung(dets,poses){
  var B=function(d){return {x1:d.x,y1:d.y,x2:d.x+d.w,y2:d.y+d.h};};
  var org=poses.filter(function(p){return p.s>=PERSON_POSE;});
  var out=dets.filter(function(d){
    if(d.c!=='cat'&&d.c!=='dog')return true;
    return !org.some(function(p){return iou(B(p),B(d))>0.4;});
  });
  org.forEach(function(p){
    if(!out.some(function(d){return d.c==='person'&&iou(B(p),B(d))>0.4;}))out.push({c:'person',s:p.s,x:p.x,y:p.y,w:p.w,h:p.h,pose:true});
  });
  return out;
}
function iou(p,q){
  var x1=Math.max(p.x1,q.x1),y1=Math.max(p.y1,q.y1),x2=Math.min(p.x2,q.x2),y2=Math.min(p.y2,q.y2);
  var i=Math.max(0,x2-x1)*Math.max(0,y2-y1);
  return i/((p.x2-p.x1)*(p.y2-p.y1)+(q.x2-q.x1)*(q.y2-q.y1)-i+1e-9);
}

NAMES=['person','bicycle','car','motorcycle','airplane','bus','train','truck','boat','traffic light','fire hydrant','stop sign','parking meter','bench','bird','cat','dog','horse','sheep','cow','elephant','bear','zebra','giraffe','backpack','umbrella','handbag','tie','suitcase','frisbee','skis','snowboard','sports ball','kite','baseball bat','baseball glove','skateboard','surfboard','tennis racket','bottle','wine glass','cup','fork','knife','spoon','bowl','banana','apple','sandwich','orange','broccoli','carrot','hot dog','pizza','donut','cake','chair','couch','potted plant','bed','dining table','toilet','tv','laptop','mouse','remote','keyboard','cell phone','microwave','oven','toaster','sink','refrigerator','book','clock','vase','scissors','teddy bear','hair drier','toothbrush'];
COCO_N=NAMES.length;
