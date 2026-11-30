/* ===================== PETA 3D (F-26) =====================
   Tampilan 3D cluster yang bisa diputar 360° dan dijelajahi dari ketinggian
   mata ("Keliling"). Three.js dimuat sebagai ES module dari CDN oleh
   <script type="module"> di app.html, lalu memanggil three3DBoot().
   Tanpa langkah build, tanpa aset luar: semua tekstur digambar sendiri ke
   canvas saat runtime.

   Keputusan penting: peta 2D TIDAK diganti, hanya ditambah. Kalau Three.js
   gagal dimuat, WebGL tidak ada, atau fps turun di laptop presentasi, tombol
   3D nonaktif / bisa dimatikan dan seluruh demo tetap berjalan. Tidak ada
   logika simulasi di sini — modul ini hanya MENGGAMBAR keadaan S/H/HL.

   Anggaran gambar: detail boleh banyak, draw call tidak boleh. Karena itu
   geometri statis DIGABUNG per bahan (mergeGeos) dan benda berulang dibuat
   sebagai InstancedMesh. Yang tetap berdiri sendiri hanya yang berubah saat
   insiden: atap (warna status) dan kaca (nyala/padam) per rumah.
   ========================================================== */
const V3={on:false,ready:false,failed:false,userView:false,mode:'orbit',
  scene:null,cam:null,ren:null,raycaster:null,
  houses:{},aabb:{},npc:null,sp:null,intr:null,water:null,rain:null,fireLight:null,gate:null,
  /* th/ph/tx/ty/tz = nilai yang sedang digambar, *t = sasarannya. Menyeret
     mouse mengisi keduanya sekaligus supaya terasa 1:1, sedangkan perpindahan
     yang dipicu program (mengikuti insiden) hanya mengisi sasaran, jadi
     kameranya meluncur, bukan melompat. */
  /* Sudut pembuka menghadap gerbang. Kamera duduk di sisi gerbang (utara)
     dengan serong 22° supaya tetap terbaca tiga dimensi: gapura, bundaran
     bertugu, dan boulevard langsung tampak sebagai sumbu komposisi. Nilai
     lama 0,27π menaruh gerbang di sisi terjauh dari penonton. */
  orbit:{th:Math.PI*0.12,tht:Math.PI*0.12,ph:0.42,pht:0.42,r:132,rt:132,
         tx:0,txt:0,ty:0,tyt:0,tz:0,tzt:0},
  walk:{x:0,y:0,z:0,yaw:0,pitch:0,keys:{}},
  sun:null,sky:null,post:null,gtao:null,hq:true,night:false,
  hemi:null,fill:null,lampuPool:null,env:{},lightDir:[82,58,96],
  fps:{t:0,n:0,v:60}};

/* dunia simulasi (x:0..120, y:0..132, tinggi meter) → ruang Three (Y ke atas) */
function w3(x,y,h){return new THREE.Vector3(x-CL.cx,h||0,y-CL.cy);}
function elevAt(x,y){return elev(Math.max(-10,Math.min(130,x)),Math.max(-10,Math.min(142,y)));}

/* ============================================================
   0b. KEACAKAN YANG SELALU SAMA
   Variasi rumah, bercak tanah, dan jitter marka jalan diambil dari sini.
   Bibitnya dari id rumah atau dari koordinat, bukan Math.random(), supaya
   cluster tampil persis sama di setiap demo — kalau tidak, satu rumah bisa
   terlihat bagus saat gladi dan janggal saat dinilai.
   ============================================================ */
function hash3(str){
  let h=2166136261;
  for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619);}
  return h>>>0;
}
function rnd3(seed){                        /* xorshift32: cukup untuk hiasan */
  let x=seed||1;
  return function(){x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x/4294967296;};
}
/* Derau nilai 2D yang mulus. Dipakai untuk warna rumput per simpul: satu
   tekstur yang diulang 26 kali selalu terlihat berulang, dan mata menangkap
   pengulangan itu lebih cepat daripada kekurangan detail. */
function vnoise(x,y){
  const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi;
  /* Pencampurnya harus benar-benar mengaduk. Versi pertama memakai satu
     putaran saja dan seluruh keluarannya menumpuk di bawah 0,3 — petak
     rumputnya ada, tapi bedanya tidak sampai dua persen dan tidak terlihat
     sama sekali. Tiga putaran dengan geseran tak bertanda memberi sebaran
     penuh 0..1, dan itu baru terbaca di layar. */
  const h=function(a,b){
    let n=Math.imul(a|0,0x27d4eb2d)^Math.imul(b|0,0x165667b1);
    n=Math.imul(n^(n>>>15),0x2c1b3c6d);
    n=Math.imul(n^(n>>>12),0x297a2d39);
    n^=n>>>15;
    return (n>>>0)/4294967296;
  };
  const u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
  return (h(xi,yi)*(1-u)+h(xi+1,yi)*u)*(1-v)+(h(xi,yi+1)*(1-u)+h(xi+1,yi+1)*u)*v;
}

/* Varian per rumah. Dihitung sekali sebelum rumah dibangun, lalu dibaca oleh
   house3() DAN life3(): dua tempat yang harus sepakat soal ukuran bangunan,
   kalau tidak jemuran berdiri di dalam dinding.

   Yang divariasikan hanya bangunan dan isi halaman. Garis sempadan (pagar
   depan) justru dibuat SERAGAM di 9,4 m dari tengah, seperti cluster
   sungguhan: kavlingnya sama, rumahnya yang beda. Lebar rumah tidak ikut
   diacak karena jarak antar kavling cuma 14 m dan pagar samping sudah
   hampir bersentuhan. */
/* Rentang boulevard: dari garis gerbang sampai 5 m melewati jalan yang
   paling jauh darinya. Dipakai street3() dan extra3(), jadi dihitung di satu
   tempat — versi sebelumnya menghitungnya di dalam street3 dan extra3 ikut
   memakai variabelnya, yang langsung mematikan peta 3D. */
/* Persimpangan jalan utama × boulevard. Benda yang memanjang (kanstin,
   trotoar, saluran, median) dulu digambar menerus melewati persimpangan, jadi
   di mulut boulevard ada kanstin & trotoar melintang dan median rumput
   memotong badan jalan utama — terlihat seperti pagar di tengah simpang.
   potong(a,b,bands) membuang pita [c-w, c+w] dari rentang [a,b]. */
const SIMPANG_X=[55,65], SIMPANG_W=6.4;   /* mulut boulevard; jalan utama + trotoar */
function potong(a,b,bands){
  let seg=[[Math.min(a,b),Math.max(a,b)]];
  bands.forEach(function(q){
    const lo=q[0],hi=q[1],n=[];
    seg.forEach(function(s){
      if(hi<=s[0]||lo>=s[1]){n.push(s);return;}
      if(lo>s[0])n.push([s[0],lo]);
      if(hi<s[1])n.push([hi,s[1]]);
    });
    seg=n;
  });
  return seg.filter(function(s){return s[1]-s[0]>0.05;});
}
/* rentang x jalan utama di luar mulut boulevard, dan rentang y boulevard di luar jalan utama */
/* Jalan yang punya bundaran besar (BUNDAR di 01_data.js) dipotong lebih lebar:
   kanstin & trotoarnya diganti cincin trotoar mengelilingi bundaran. */
function mulutX(road){return road===BUNDAR.y?[BUNDAR.x-7.0,BUNDAR.x+7.0]:SIMPANG_X;}
function lebarSimpang(road){return road===BUNDAR.y?BUNDAR.rLuar+1.4:SIMPANG_W;}
function xLuarSimpang(a,b,road){return potong(a,b,[road==null?SIMPANG_X:mulutX(road)]);}
function yLuarJalan(a,b){return potong(a,b,ROADS.map(function(r){return [r-lebarSimpang(r),r+lebarSimpang(r)];}));}
/* deret balok sepanjang rentang, tiap balok maks `len` m */
function deretX(segs,len,fn){segs.forEach(function(s){for(let x=s[0];x<s[1]-0.01;x+=len){const l=Math.min(len,s[1]-x);fn(x+l/2,l);}});}
function boulRange(){
  const jauh=jalanTerjauh()-GATE.dir*5;
  return [Math.min(GATE.y,jauh),Math.max(GATE.y,jauh)];
}
const SEMPADAN=9.4;      /* pagar depan, diukur dari titik tengah bangunan */
const BELAKANG=10.0;     /* batas belakang kavling, sebelum jalur belakang */
let HV={};
function houseVars(){
  HV={};
  HL.forEach(function(h){
    const r=rnd3(hash3('rk3d-'+h.id)),dua=h.lantai===2;
    const v={};
    v.H1=3.35+r()*0.5;            /* tinggi lantai 1 (m) */
    v.H2=3.05+r()*0.4;            /* tinggi lantai 2 */
    v.d=8.6+r()*1.3;              /* kedalaman bangunan */
    v.pitch=0.23+r()*0.1;         /* kemiringan atap limas */
    v.ins=0.30+r()*0.09;          /* panjang punggungan */
    v.ov=0.42+r()*0.2;            /* tritisan */
    v.wall=Math.floor(r()*6);     /* warna plester */
    v.roof=Math.floor(r()*5);     /* warna genteng */
    v.kaca=Math.floor(r()*3);     /* suhu warna lampu dalam rumah */
    v.cpw=2.9+r()*0.5;            /* lebar carport (kavling 8,3 m: carport di depan) */
    v.teras=0.9+r()*0.5;          /* kedalaman teras */
    v.pagar=r();                  /* gaya pagar depan */
    v.menara=dua&&r()<0.45;
    v.pediment=r()<0.55;          /* sosoran berpelana di atas teras */
    v.tenda=r()<0.3;
    v.parabola=r()<0.3;
    v.antena=r()<0.45;
    v.mobil=r()<0.72;
    v.motor=r()<0.62;
    v.jemur=r()<0.72;
    v.tong=r()<0.5;
    v.kursi=r()<0.55;
    v.sepeda=r()<0.34;
    v.renov=r()<0.12;             /* tumpukan material: satu-dua rumah saja */
    v.tandon=r()<0.85;
    v.ac2=r()<0.4;                /* AC unit kedua */
    HV[h.id]=v;
    });
}
function hv(h){return HV[h.id]||HV[(h&&h.id)]||{};}

/* ============================================================
   1. TEKSTUR PROSEDURAL
   Digambar ke canvas saat runtime: tidak ada berkas gambar yang perlu
   diunduh, tapi permukaan berhenti terlihat seperti plastik polos.
   ============================================================ */
function cvs(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function noise(ctx,w,h,amt){
  const d=ctx.getImageData(0,0,w,h);
  for(let i=0;i<d.data.length;i+=4){
    const n=(Math.random()-0.5)*amt;
    d.data[i]=Math.max(0,Math.min(255,d.data[i]+n));
    d.data[i+1]=Math.max(0,Math.min(255,d.data[i+1]+n));
    d.data[i+2]=Math.max(0,Math.min(255,d.data[i+2]+n));
  }
  ctx.putImageData(d,0,0);
}
function tex(c,rx,ry){
  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx||1,ry||1);
  t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
  return t;
}
function texGrey(c,rx,ry){const t=tex(c,rx,ry);t.colorSpace=THREE.NoColorSpace;return t;}

function texPlester(){                       /* dinding plester halus */
  const c=cvs(256,256),x=c.getContext('2d');
  x.fillStyle='#ffffff';x.fillRect(0,0,256,256);noise(x,256,256,16);
  return c;
}
function texGenteng(){                       /* baris genteng + nat */
  const c=cvs(128,128),x=c.getContext('2d');
  x.fillStyle='#ffffff';x.fillRect(0,0,128,128);
  x.strokeStyle='rgba(0,0,0,.30)';x.lineWidth=2;
  for(let y=0;y<128;y+=16){x.beginPath();x.moveTo(0,y);x.lineTo(128,y);x.stroke();}
  x.strokeStyle='rgba(0,0,0,.14)';x.lineWidth=1;
  for(let y=8;y<128;y+=16){
    const off=((y/16)|0)%2?8:0;
    for(let i=0;i<128;i+=16){x.beginPath();x.moveTo(i+off,y-8);x.lineTo(i+off,y+8);x.stroke();}
  }
  noise(x,128,128,10);
  return c;
}
function texAspal(){
  const c=cvs(256,256),x=c.getContext('2d');
  x.fillStyle='#ffffff';x.fillRect(0,0,256,256);noise(x,256,256,34);
  return c;
}
function texPaving(){                        /* conblock halaman & carport */
  const c=cvs(128,128),x=c.getContext('2d');
  x.fillStyle='#ffffff';x.fillRect(0,0,128,128);
  x.strokeStyle='rgba(0,0,0,.22)';x.lineWidth=2;
  for(let y=0;y<128;y+=32){
    x.beginPath();x.moveTo(0,y);x.lineTo(128,y);x.stroke();
    const off=((y/32)|0)%2?16:0;
    for(let i=0;i<128;i+=32){x.beginPath();x.moveTo(i+off,y);x.lineTo(i+off,y+32);x.stroke();}
  }
  noise(x,128,128,12);
  return c;
}
/* Rumput. Tekstur ini diulang 26 kali, jadi yang boleh ada di dalamnya hanya
   detail kecil: helai, bercak tanah seukuran telapak, dan daun lebar yang
   sesekali muncul. Variasi besar (petak terang-gelap) TIDAK ditaruh di sini,
   melainkan jadi warna per simpul lewat patchVC() — kalau dipaksa masuk ke
   tekstur, polanya langsung terbaca berulang dari kamera atas. */
function texRumput(){
  const c=cvs(256,256),x=c.getContext('2d');
  x.fillStyle='#ffffff';x.fillRect(0,0,256,256);
  /* bercak tanah kecil: rumput perumahan tidak pernah rapat sempurna */
  for(let i=0;i<22;i++){
    const px=Math.random()*256,py=Math.random()*256,rr=5+Math.random()*13;
    const g=x.createRadialGradient(px,py,1,px,py,rr);
    g.addColorStop(0,'rgba(120,96,64,.26)');g.addColorStop(1,'rgba(120,96,64,0)');
    x.fillStyle=g;x.beginPath();x.arc(px,py,rr,0,Math.PI*2);x.fill();
  }
  for(let i=0;i<3000;i++){
    x.strokeStyle='rgba(0,0,0,'+(0.04+Math.random()*0.10)+')';x.lineWidth=1;
    const px=Math.random()*256,py=Math.random()*256;
    x.beginPath();x.moveTo(px,py);x.lineTo(px+(Math.random()-0.5)*3,py-2-Math.random()*3);x.stroke();
  }
  /* daun lebar: pecahan terang yang memutus keseragaman helai */
  for(let i=0;i<140;i++){
    x.fillStyle='rgba(255,255,255,'+(0.10+Math.random()*0.16)+')';
    const px=Math.random()*256,py=Math.random()*256;
    x.save();x.translate(px,py);x.rotate(Math.random()*Math.PI);
    x.beginPath();x.ellipse(0,0,1.6+Math.random()*2.2,0.7,0,0,Math.PI*2);x.fill();x.restore();
  }
  noise(x,256,256,16);
  return c;
}
/* Bercak aus: cakram cokelat bertepi kabur, ditempel rata di tanah sebagai
   decal. Dipasang di jalur yang sering dilewati orang (potong kompas menuju
   taman bermain), di bawah pohon, dan di tepi lapangan. Tanpa ini halaman
   rumput terlihat seperti karpet yang baru digelar. */
function texBercak(){
  const c=cvs(128,128),x=c.getContext('2d');
  for(let i=0;i<7;i++){
    const px=44+Math.random()*40,py=44+Math.random()*40,rr=22+Math.random()*34;
    const g=x.createRadialGradient(px,py,2,px,py,rr);
    g.addColorStop(0,'rgba(146,118,82,.82)');
    g.addColorStop(0.55,'rgba(150,124,90,.42)');
    g.addColorStop(1,'rgba(150,124,90,0)');
    x.fillStyle=g;x.beginPath();x.arc(px,py,rr,0,Math.PI*2);x.fill();
  }
  return c;
}
/* Tambalan aspal: bidang lebih gelap bertepi tidak rata. Jalan perumahan
   selalu punya bekas galian kabel atau pipa, dan justru ketidakrapian itu
   yang membuat aspal berhenti terlihat seperti bidang hasil render. */
function texTambal(){
  const c=cvs(128,128),x=c.getContext('2d');
  x.fillStyle='rgba(28,30,34,.55)';
  x.beginPath();
  for(let i=0;i<=14;i++){
    const a=i/14*Math.PI*2,rr=44+Math.random()*14;
    const px=64+Math.cos(a)*rr,py=64+Math.sin(a)*rr*0.74;
    i?x.lineTo(px,py):x.moveTo(px,py);
  }
  x.closePath();x.fill();
  x.strokeStyle='rgba(18,19,22,.5)';x.lineWidth=2.5;x.stroke();
  noise(x,128,128,22);
  return c;
}
/* Genangan cahaya lampu jalan. Ditempel di tanah dengan pencampuran aditif,
   jadi hanya terlihat saat mode malam. Jauh lebih murah daripada 40
   PointLight, dan hasilnya justru lebih rapi karena tidak ikut membuat
   bayangan ganda di dinding. */
function texCahaya(){
  const c=cvs(128,128),x=c.getContext('2d');
  const g=x.createRadialGradient(64,64,2,64,64,62);
  g.addColorStop(0,'rgba(255,214,140,.88)');
  g.addColorStop(0.38,'rgba(255,198,118,.34)');
  g.addColorStop(1,'rgba(255,190,110,0)');
  x.fillStyle=g;x.fillRect(0,0,128,128);
  return c;
}
function texBata(){                          /* pilar pagar bata ekspos */
  const c=cvs(128,128),x=c.getContext('2d');
  x.fillStyle='#ffffff';x.fillRect(0,0,128,128);
  x.strokeStyle='rgba(0,0,0,.28)';x.lineWidth=2;
  for(let y=0;y<128;y+=16){
    x.beginPath();x.moveTo(0,y);x.lineTo(128,y);x.stroke();
    const off=((y/16)|0)%2?16:0;
    for(let i=0;i<128;i+=32){x.beginPath();x.moveTo(i+off,y);x.lineTo(i+off,y+16);x.stroke();}
  }
  noise(x,128,128,14);
  return c;
}
/* Bayangan kontak: lingkaran gelap yang memudar, dipasang di bawah tiap
   bangunan. Trik murah pengganti ambient occlusion — tanpa ini bangunan
   terlihat melayang sedikit di atas tanah. */
function texAO(){
  const c=cvs(128,128),x=c.getContext('2d');
  const g=x.createRadialGradient(64,64,10,64,64,62);
  g.addColorStop(0,'rgba(0,0,0,.5)');g.addColorStop(0.5,'rgba(0,0,0,.2)');g.addColorStop(1,'rgba(0,0,0,0)');
  x.fillStyle=g;x.fillRect(0,0,128,128);
  return c;
}
/* Rumpun daun dengan alpha: pohon berhenti berupa bola di atas tongkat.
   Dipakai sebagai tiga bidang bersilang per pohon (billboard silang). */
function texDaun(){
  const c=cvs(256,256),x=c.getContext('2d');
  x.clearRect(0,0,256,256);
  for(let i=0;i<260;i++){
    const a=Math.random()*Math.PI*2,r=Math.pow(Math.random(),0.6)*112;
    const px=128+Math.cos(a)*r,py=128+Math.sin(a)*r*0.92;
    const sz=9+Math.random()*16, rot=Math.random()*Math.PI;
    const g=70+Math.random()*70, rr=40+Math.random()*40;
    x.save();x.translate(px,py);x.rotate(rot);
    x.fillStyle='rgba('+(rr|0)+','+(g|0)+','+((48+Math.random()*34)|0)+',1)';
    x.beginPath();x.ellipse(0,0,sz,sz*0.56,0,0,Math.PI*2);x.fill();
    x.restore();
  }
  return c;
}
function texPalang(){                        /* palang portal merah-putih */
  const c=cvs(128,32),x=c.getContext('2d');
  x.fillStyle='#ffffff';x.fillRect(0,0,128,32);
  x.fillStyle='#C8322B';
  for(let i=0;i<128;i+=32)x.fillRect(i,0,16,32);
  return c;
}
function texTenda(){                         /* kanopi/tenda bergaris */
  const c=cvs(64,64),x=c.getContext('2d');
  x.fillStyle='#ffffff';x.fillRect(0,0,64,64);
  x.fillStyle='rgba(0,0,0,.30)';
  for(let i=0;i<64;i+=16)x.fillRect(i,0,8,64);
  return c;
}
function skyCanvas(){
  const c=cvs(8,256),x=c.getContext('2d');
  const g=x.createLinearGradient(0,0,0,256);
  g.addColorStop(0,'#5E9BD6');g.addColorStop(0.38,'#9FC6E8');
  g.addColorStop(0.68,'#D6E6F3');g.addColorStop(1,'#EEF2F5');
  x.fillStyle=g;x.fillRect(0,0,8,256);
  return c;
}

/* ============================================================
   2. GEOMETRI: penggabung, atap limas, jendela melengkung
   ============================================================ */
/* Penggabung geometri sendiri (tanpa addon BufferGeometryUtils) supaya
   dependensi tetap satu berkas three saja. */
function mergeGeos(items){
  if(!items||!items.length)return null;
  const parts=items.map(function(it){
    let g=it.g.index?it.g.toNonIndexed():it.g.clone();
    if(!g.attributes.normal)g.computeVertexNormals();
    if(!g.attributes.uv){
      const n=g.attributes.position.count;
      g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*2),2));
    }
    g.applyMatrix4(it.m);
    return g;
  });
  let n=0;parts.forEach(function(g){n+=g.attributes.position.count;});
  const P=new Float32Array(n*3),N=new Float32Array(n*3),U=new Float32Array(n*2);
  let vi=0;
  parts.forEach(function(g){
    P.set(g.attributes.position.array,vi*3);
    N.set(g.attributes.normal.array,vi*3);
    U.set(g.attributes.uv.array,vi*2);
    vi+=g.attributes.position.count;
    g.dispose();
  });
  const out=new THREE.BufferGeometry();
  out.setAttribute('position',new THREE.BufferAttribute(P,3));
  out.setAttribute('normal',new THREE.BufferAttribute(N,3));
  out.setAttribute('uv',new THREE.BufferAttribute(U,2));
  out.computeBoundingSphere();
  return out;
}
function m4(){return new THREE.Matrix4();}
/* Tambah satu bagian ke kantong penggabungan, memakai koordinat dunia
   simulasi (x, y, tinggi) supaya kode pembentuk bangunan tetap enak dibaca. */
function add3(bag,geo,x,y,h,ry,sx,sy,sz){
  const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,ry||0,0));
  const v=new THREE.Vector3(x-CL.cx,h,y-CL.cy);
  const s=new THREE.Vector3(sx==null?1:sx,sy==null?1:sy,sz==null?1:sz);
  const it={g:geo,m:m4().compose(v,q,s)};
  bag.push(it);return it;
}
const GEOC={};
function boxG(w,h,d){const k='b'+w+'_'+h+'_'+d;return GEOC[k]||(GEOC[k]=new THREE.BoxGeometry(w,h,d));}
function cylG(rt,rb,h,s){const k='c'+rt+'_'+rb+'_'+h+'_'+(s||10);return GEOC[k]||(GEOC[k]=new THREE.CylinderGeometry(rt,rb,h,s||10));}

/* Atap limas. Kalau `inset` mencapai setengah sisi terpendek, punggungannya
   menyusut jadi satu titik → atap piramida (menara). Arah hadap tiap bidang
   dihitung, bukan ditebak: urutan simpul dibalik bila normalnya menghadap ke
   dalam, jadi tidak ada bidang atap yang gelap dari sudut tertentu. */
function hipRoofGeo(w,d,hh,inset){
  const hw=w/2,hd=d/2,alongX=w>=d;
  const ins=Math.min(inset,(alongX?hd:hw)*0.995);
  const r0=alongX?[-hw+ins,hh,0]:[0,hh,-hd+ins];
  const r1=alongX?[ hw-ins,hh,0]:[0,hh, hd-ins];
  const b=[[-hw,0,-hd],[hw,0,-hd],[hw,0,hd],[-hw,0,hd]];
  const tris=[];
  const quad=function(a,c,e,f){tris.push([a,c,e],[a,e,f]);};
  if(alongX){
    quad(b[0],b[1],r1,r0); quad(b[2],b[3],r0,r1);
    tris.push([b[3],b[0],r0]); tris.push([b[1],b[2],r1]);
  }else{
    quad(b[1],b[2],r1,r0); quad(b[3],b[0],r0,r1);
    tris.push([b[0],b[1],r0]); tris.push([b[2],b[3],r1]);
  }
  const C=[0,hh/3,0],pos=[],uv=[];
  tris.forEach(function(t){
    const u=[t[1][0]-t[0][0],t[1][1]-t[0][1],t[1][2]-t[0][2]];
    const v=[t[2][0]-t[0][0],t[2][1]-t[0][1],t[2][2]-t[0][2]];
    const nn=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const c=[(t[0][0]+t[1][0]+t[2][0])/3-C[0],(t[0][1]+t[1][1]+t[2][1])/3-C[1],(t[0][2]+t[1][2]+t[2][2])/3-C[2]];
    if(nn[0]*c[0]+nn[1]*c[1]+nn[2]*c[2]<0){const tmp=t[1];t[1]=t[2];t[2]=tmp;}
    t.forEach(function(p){
      pos.push(p[0],p[1],p[2]);
      /* UV planar: baris genteng mengikuti ketinggian → nat sejajar tepi atap */
      uv.push((p[0]+p[2])*0.45,p[1]*0.75);
    });
  });
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}
/* Bubungan: satu di punggungan, empat di jurai sudut. Detail kecil, tapi
   langsung membuat atap terbaca sebagai atap sungguhan. */
function ridgeBars(bag,cx,cy,zb,w,d,hh,inset){
  const hw=w/2,hd=d/2,alongX=w>=d,ins=Math.min(inset,(alongX?hd:hw)*0.995);
  const r0=alongX?[-hw+ins,hh,0]:[0,hh,-hd+ins];
  const r1=alongX?[ hw-ins,hh,0]:[0,hh, hd-ins];
  const put=function(a,b2){
    const dx=b2[0]-a[0],dy=b2[1]-a[1],dz=b2[2]-a[2];
    const len=Math.hypot(dx,dy,dz);if(len<0.25)return;
    const mx=(a[0]+b2[0])/2,my=(a[1]+b2[1])/2,mz=(a[2]+b2[2])/2;
    const ry=Math.atan2(dx,dz),pitch=Math.atan2(dy,Math.hypot(dx,dz));
    const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch,ry,0,'YXZ'));
    bag.push({g:boxG(0.2,0.16,Math.round(len*20)/20),
      m:m4().compose(new THREE.Vector3(cx-CL.cx+mx,zb+my,cy-CL.cy+mz),q,new THREE.Vector3(1,1,1))});
  };
  if(Math.hypot(r1[0]-r0[0],r1[2]-r0[2])>0.25)put(r0,r1);
  [[-hw,0,-hd],[hw,0,-hd],[hw,0,hd],[-hw,0,hd]].forEach(function(c){
    put(c,alongX?(c[0]<0?r0:r1):(c[2]<0?r0:r1));
  });
}
const ARCHG={};
function archGeo(w,hh,dep){
  const k=w+'x'+hh+'x'+dep;
  if(ARCHG[k])return ARCHG[k];
  const sh=new THREE.Shape(),hw=w/2,st=hh-hw;
  sh.moveTo(-hw,0);sh.lineTo(-hw,st);sh.absarc(0,st,hw,Math.PI,0,true);sh.lineTo(hw,0);sh.closePath();
  const g=new THREE.ExtrudeGeometry(sh,{depth:dep,bevelEnabled:false});
  g.translate(0,0,-dep/2);
  ARCHG[k]=g;return g;
}

/* ============================================================
   3. BAHAN
   ============================================================ */
let M3=null;
function mat3(color,rough,opts){
  return new THREE.MeshStandardMaterial(Object.assign({color:color,roughness:rough==null?0.92:rough,metalness:0},opts||{}));
}
function makeMats(){
  const plester=texPlester(),genteng=texGenteng(),aspal=texAspal(),
        paving=texPaving(),rumput=texRumput(),bata=texBata();
  const atapMat=function(col){
    return new THREE.MeshStandardMaterial({color:col,roughness:0.62,metalness:0.04,side:THREE.DoubleSide,
      map:tex(genteng,1,1),bumpMap:texGrey(genteng,1,1),bumpScale:1.0});
  };
  const dindingMat=function(col){
    return new THREE.MeshStandardMaterial({color:col,roughness:0.84,
      map:tex(plester,2,2),bumpMap:texGrey(plester,2,2),bumpScale:0.12});
  };
  M3={
    rumput:new THREE.MeshStandardMaterial({color:0x9FBE86,roughness:1,map:tex(rumput,26,28)}),
    /* Kembaran berwarna-simpul untuk bidang rumput besar: petak terang dan
       gelap seluas belasan meter yang mematahkan pengulangan tekstur. Materi
       terpisah karena vertexColors pada geometri tanpa atribut `color` akan
       menggambar hitam, dan materi `rumput` di atas masih dipakai petak kecil. */
    rumputVC:new THREE.MeshStandardMaterial({color:0x9FBE86,roughness:1,map:tex(rumput,26,28),vertexColors:true}),
    tanahLuar:new THREE.MeshStandardMaterial({color:0xAEBB99,roughness:1,map:tex(rumput,40,44)}),
    tanahVC:new THREE.MeshStandardMaterial({color:0xAEBB99,roughness:1,map:tex(rumput,40,44),vertexColors:true}),
    /* aspal dibuat agak basah: roughness rendah + sedikit metalness membuat
       jalan memantul langit, seperti pada render arsitektur sehabis hujan */
    aspal:new THREE.MeshStandardMaterial({color:0x5F666E,roughness:0.38,metalness:0.14,
      map:tex(aspal,16,18),roughnessMap:texGrey(aspal,16,18),bumpMap:texGrey(aspal,16,18),bumpScale:0.2}),
    trotoar:new THREE.MeshStandardMaterial({color:0xBFC5CC,roughness:0.68,map:tex(paving,10,2),roughnessMap:texGrey(paving,10,2)}),
    paving:new THREE.MeshStandardMaterial({color:0xD3CEC4,roughness:0.7,map:tex(paving,2.2,2.2),roughnessMap:texGrey(paving,2.2,2.2)}),
    /* Enam warna plester, semuanya terang: cluster ini bertema putih, jadi
       keragamannya bermain di suhu warna (krem, gading, abu hangat), bukan di
       gelap-terang. Dari kamera atas yang terbaca justru perbedaan halus itu. */
    dinding:[dindingMat(0xFFFDF8),dindingMat(0xFFFFFF),dindingMat(0xF9F5EE),
             dindingMat(0xF4F1EA),dindingMat(0xFBF6EC),dindingMat(0xEFEDE6)],
    lis:mat3(0xFFFFFF,0.78),
    atap:atapMat(0x2E3C5C),
    /* Lima warna genteng. Tiga biru tua (genteng beton), satu arang, satu
       cokelat tua (genteng tanah) — pilihan yang benar-benar ada di cluster
       Indonesia, dan semuanya tetap jauh lebih gelap daripada dindingnya
       supaya siluet atap tegas dari ketinggian. */
    atapV:[atapMat(0x2B3A5C),atapMat(0x33425F),atapMat(0x26334E),
           atapMat(0x3A3E46),atapMat(0x4A372C)],
    bubungan:mat3(0x1E2940,0.6),
    bingkai:mat3(0x1C2230,0.5,{metalness:0.25}),
    kolom:mat3(0xFBF9F5,0.82),
    bata:new THREE.MeshStandardMaterial({color:0xC0A089,roughness:0.95,map:tex(bata,1,1),bumpMap:texGrey(bata,1,1),bumpScale:0.3}),
    kaca:new THREE.MeshStandardMaterial({color:0x27313F,roughness:0.05,metalness:0.55}),
    kacaNyala:new THREE.MeshStandardMaterial({color:0xF6D79B,emissive:0xFFB347,emissiveIntensity:0.45,roughness:0.35}),
    /*/* Tiga suhu lampu dalam rumah. Satu nilai untuk semua rumah membuat malam
       terlihat seperti papan LED; rumah sungguhan memakai lampu yang beda. */
    kacaNyalaV:[
      new THREE.MeshStandardMaterial({color:0xF8DCA6,emissive:0xFFB347,emissiveIntensity:1.5,roughness:0.35}),
      new THREE.MeshStandardMaterial({color:0xFFF0D2,emissive:0xFFD089,emissiveIntensity:1.25,roughness:0.35}),
      new THREE.MeshStandardMaterial({color:0xEAF0FF,emissive:0xBFD4FF,emissiveIntensity:1.1,roughness:0.35})],
    tandon:mat3(0xD9742F,0.7),
    ac:mat3(0xE3E6EA,0.6,{metalness:0.3}),
    batang:mat3(0x8B6F5C,0.95),
    daun:mat3(0x6E9E79,0.95),
    daun2:mat3(0x5E8E6B,0.95),
    dedaunan:new THREE.MeshStandardMaterial({map:tex(texDaun(),1,1),alphaTest:0.45,
      side:THREE.DoubleSide,roughness:0.9,color:0xBFD9B4}),
    cemara:mat3(0x3F6B4A,0.95),
    semak:mat3(0x5F9168,0.95),
    air:new THREE.MeshStandardMaterial({color:0x4C8FD6,roughness:0.04,metalness:0.4,transparent:true,opacity:0.78}),
    banjir:new THREE.MeshStandardMaterial({color:0x3B7FC4,roughness:0.06,metalness:0.3,transparent:true,opacity:0.62}),
    tembok:mat3(0xDCE1E7,0.93),
    lapangan:mat3(0x6E93B8,0.93),
    bermain:mat3(0xD9C9A6,0.95),
    kubah:mat3(0x7FB3A8,0.5,{metalness:0.25}),
    jogging:mat3(0xC98A5E,0.95),
    logam:mat3(0x8E959E,0.45,{metalness:0.65}),
    lampuKepala:new THREE.MeshStandardMaterial({color:0xFFF3D0,emissive:0xFFD98A,emissiveIntensity:0.6,roughness:0.4}),
    ao:new THREE.MeshBasicMaterial({map:tex(texAO(),1,1),transparent:true,opacity:0.7,depthWrite:false}),
    tenda:new THREE.MeshStandardMaterial({color:0xD98C72,roughness:0.9,side:THREE.DoubleSide,map:tex(texTenda(),4,1)}),
    kain:mat3(0xffffff,0.95,{side:THREE.DoubleSide}),
    kabel:mat3(0x23262B,0.8),
    motor:mat3(0xffffff,0.35,{metalness:0.5}),
    karet:mat3(0x1A1C1F,0.85),
    papan:mat3(0xF3F1EC,0.8),
    palang:new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.45,metalness:0.2,map:tex(texPalang(),1,1)}),
    /* decal tanah: ditempel, tidak menulis kedalaman, supaya tidak berebut
       dengan bidang rumput/aspal di bawahnya */
    bercak:new THREE.MeshBasicMaterial({map:tex(texBercak(),1,1),transparent:true,opacity:0.8,depthWrite:false}),
    tambal:new THREE.MeshBasicMaterial({map:tex(texTambal(),1,1),transparent:true,opacity:0.72,depthWrite:false}),
    cahaya:new THREE.MeshBasicMaterial({map:tex(texCahaya(),1,1),transparent:true,opacity:0,
      depthWrite:false,blending:THREE.AdditiveBlending}),
    plastik:mat3(0xE8E4DA,0.55),
    plastikGelap:mat3(0x4C5560,0.55),
    besi:mat3(0x5A6068,0.5,{metalness:0.5}),
    merah:mat3(0xB5342C,0.6),
    rambu:mat3(0xF2F3F4,0.7),
    pasir:mat3(0xCBB58E,1),
    bendera:mat3(0xffffff,0.9,{side:THREE.DoubleSide}),
    /* Pita patok banjir memakai warna status yang sama dengan UI dan peta
       2D (SC[]), bukan hijau-kuning-merah karangan sendiri: yang dibaca AI
       lewat kamera harus warna yang sama dengan yang dibaca penonton. */
    patok:[mat3(SC[0].c,0.75),mat3(SC[1].c,0.75),mat3(SC[3].c,0.75)],
    /* bahan lingkungan luar: petak sawah dengan umur tanam berbeda */
    sawah:[mat3(0x8FA85E,1),mat3(0xA8B868,1),mat3(0x6E8C52,1),mat3(0xB9A86E,1)],
    kampung:mat3(0xE6E2D6,0.95),
    atapSeng:mat3(0x7E7468,0.8,{metalness:0.2})
  };
}
function sc(i){return new THREE.Color('rgb('+SC[i].rgb.join(',')+')');}

/* ============================================================
   4. KANTONG GEOMETRI & BENDA BERULANG
   ============================================================ */
let BAG=null,DET=null;
function resetBags(){
  PAV=[];
  BAG={w0:[],w1:[],w2:[],w3:[],w4:[],w5:[],lis:[],bingkai:[],kolom:[],bata:[],bubungan:[],
       logam:[],tembok:[],ao:[],tandon:[],ac:[],tenda:[],kabel:[],papan:[],batang:[],
       merah:[],pasir:[],plastik:[],patok0:[],patok1:[],patok2:[]};
  DET={balus:[],pagar:[],cemara:[],semak:[],mobil:[],bolder:[],manhole:[],
       lampuTiang:[],lampuLengan:[],lampuKepala:[],palmTrunk:[],palmDaun:[],tong:[],
       motorBadan:[],motorRoda:[],motorStang:[],pot:[],potDaun:[],bangku:[],bangkuKaki:[],
       parabola:[],kain:[],tiangPLN:[],wBaju:[],wKulit:[],wGelap:[],
       /* decal tanah & benda kecil berulang: masing-masing satu draw call */
       bercak:[],tambal:[],cahaya:[],kursi:[],sepeda:[],antena:[],cctv:[],rambu:[],
       hidran:[],meteran:[],potB:[],potBDaun:[],
       /* kelengkapan cluster: drainase, perabot taman, rambu blok */
       tutupGot:[],payung:[],lounge:[],cermin:[],papanBlok:[],jungkat:[],
       lampuTaman:[],lampuTamanKepala:[],pohonKecil:[],pohonKecilDaun:[]};
}
const WBAG=['w0','w1','w2','w3','w4','w5'];
/* Lantai carport mengikuti kontur, jadi tidak bisa jadi InstancedMesh — tapi
   dua puluh petak dengan bahan yang sama tidak perlu dua puluh draw call.
   Geometrinya dikumpulkan di sini lalu digabung sekali di build3(). */
let PAV=[];
function det(list,x,y,h,sx,sy,sz,ry){list.push([x-CL.cx,h,y-CL.cy,sx==null?1:sx,sy==null?1:sy,sz==null?1:sz,ry||0]);}
function flushBags(S3){
  [['w0',M3.dinding[0]],['w1',M3.dinding[1]],['w2',M3.dinding[2]],
   ['w3',M3.dinding[3]],['w4',M3.dinding[4]],['w5',M3.dinding[5]],
   ['merah',M3.merah],['pasir',M3.pasir],['plastik',M3.plastik],
   ['patok0',M3.patok[0]],['patok1',M3.patok[1]],['patok2',M3.patok[2]],
   ['lis',M3.lis],['bingkai',M3.bingkai],['kolom',M3.kolom],['bata',M3.bata],
   ['bubungan',M3.bubungan],['logam',M3.logam],['tembok',M3.tembok],
   ['tandon',M3.tandon],['ac',M3.ac],['tenda',M3.tenda],['kabel',M3.kabel],
   ['papan',M3.papan],['batang',M3.batang]].forEach(function(p){
    const g=mergeGeos(BAG[p[0]]);if(!g)return;
    const m=new THREE.Mesh(g,p[1]);m.castShadow=true;m.receiveShadow=true;S3.add(m);
  });
  const ao=mergeGeos(BAG.ao);
  if(ao){const m=new THREE.Mesh(ao,M3.ao);m.renderOrder=1;S3.add(m);}
}
/* Bidang mendatar 1x1 m untuk decal tanah. Dibuat sekali dan diputar di
   dalam geometrinya, karena det() hanya bisa memutar pada sumbu tegak. */
function flatG(){
  if(!GEOC._flat){const g=new THREE.PlaneGeometry(1,1);g.rotateX(-Math.PI/2);GEOC._flat=g;}
  return GEOC._flat;
}
/* Benda kecil yang berulang di seluruh cluster. Masing-masing dirakit dari
   beberapa balok lalu DIGABUNG jadi satu geometri, supaya satu jenis = satu
   InstancedMesh = satu draw call. Kalau dibuat sebagai Group per benda,
   dua puluh kursi teras saja sudah 120 draw call. */
function propGeo(key,build){
  const k='_p_'+key;
  if(!GEOC[k]){
    const arr=[];
    build(function(geo,x,y,z,rx,rz){
      const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(rx||0,0,rz||0));
      arr.push({g:geo,m:m4().compose(new THREE.Vector3(x,y,z),q,new THREE.Vector3(1,1,1))});
    });
    GEOC[k]=mergeGeos(arr);
  }
  return GEOC[k];
}
function kursiGeo(){                   /* kursi plastik teras */
  return propGeo('kursi',function(put){
    put(boxG(0.44,0.05,0.42),0,0.44,0);
    put(boxG(0.42,0.46,0.05),0,0.67,-0.19);
    [[-0.19,-0.18],[0.19,-0.18],[-0.19,0.18],[0.19,0.18]].forEach(function(q){
      put(boxG(0.04,0.44,0.04),q[0],0.22,q[1]);
    });
  });
}
function sepedaGeo(){                   /* sepeda, membujur pada sumbu X */
  return propGeo('sepeda',function(put){
    const wheel=new THREE.TorusGeometry(0.3,0.028,5,16);
    put(wheel,-0.5,0.3,0);put(wheel,0.5,0.3,0);
    put(boxG(0.96,0.04,0.04),0,0.46,0);
    put(boxG(0.04,0.04,0.04),0.5,0.46,0);
    put(boxG(0.05,0.34,0.05),-0.12,0.6,0, 0,0.18);   /* tiang sadel */
    put(boxG(0.05,0.3,0.05), 0.46,0.6,0, 0,-0.1);    /* tiang stang */
    put(boxG(0.22,0.04,0.1),-0.16,0.77,0);           /* sadel */
    put(boxG(0.04,0.04,0.42),0.47,0.76,0);           /* stang */
  });
}
function antenaGeo(){                   /* antena UHF di atas atap */
  return propGeo('antena',function(put){
    put(cylG(0.025,0.03,2.0,5),0,1.0,0);
    put(boxG(0.035,0.035,0.9),0,2.05,0.1);
    [-0.3,-0.06,0.18,0.42].forEach(function(z,i){
      put(boxG(0.52-i*0.05,0.02,0.02),0,2.05,z);
    });
  });
}
function cctvGeo(){                     /* kamera area umum, menghadap +Z */
  return propGeo('cctv',function(put){
    put(boxG(0.05,0.05,0.24),0,0,0.12);
    put(boxG(0.11,0.11,0.3),0,-0.02,0.34);
    put(cylG(0.052,0.052,0.05,10),0,-0.02,0.51,Math.PI/2);
    put(boxG(0.14,0.03,0.12),0,0.06,0.3);            /* pelindung hujan */
  });
}
function rambuGeo(){                    /* rambu lalu lintas kecil */
  return propGeo('rambu',function(put){
    put(cylG(0.032,0.038,2.1,6),0,1.05,0);
    put(boxG(0.44,0.44,0.022),0,1.95,0.03);
  });
}
function payungGeo(){                   /* payung kolam */
  return propGeo('payung',function(put){
    put(cylG(0.035,0.045,2.3,6),0,1.15,0);
    put(new THREE.ConeGeometry(1.3,0.5,8),0,2.42,0);
    put(new THREE.SphereGeometry(0.06,6,5),0,2.7,0);
  });
}
function loungeGeo(){                   /* kursi santai tepi kolam */
  return propGeo('lounge',function(put){
    put(boxG(0.62,0.07,1.45),0,0.4,0.1);
    put(boxG(0.62,0.07,0.62),0,0.62,-0.78,-0.85);
    [[-0.26,-0.55],[0.26,-0.55],[-0.26,0.72],[0.26,0.72]].forEach(function(q){
      put(boxG(0.05,0.36,0.05),q[0],0.19,q[1]);
    });
  });
}
function cerminGeo(){                   /* cermin tikungan, menghadap +Z */
  return propGeo('cermin',function(put){
    put(cylG(0.04,0.055,2.4,6),0,1.2,0);
    put(cylG(0.44,0.44,0.07,14),0,2.45,0,Math.PI/2);
    put(new THREE.SphereGeometry(0.42,12,8,0,Math.PI*2,0,Math.PI*0.42),0,2.45,0.06,Math.PI/2);
  });
}
function papanBlokGeo(){                /* papan penunjuk blok di mulut lorong */
  return propGeo('papanBlok',function(put){
    put(cylG(0.05,0.065,1.85,6),-0.58,0.92,0);
    put(cylG(0.05,0.065,1.85,6), 0.58,0.92,0);
    put(boxG(1.65,0.52,0.06),0,1.72,0);
    put(boxG(1.75,0.07,0.1),0,2.0,0);
  });
}
function jungkatGeo(){                  /* jungkat-jungkit taman bermain */
  return propGeo('jungkat',function(put){
    put(cylG(0.1,0.12,0.6,8),0,0.3,0);
    put(boxG(0.24,0.08,3.1),0,0.62,0,0.1);
    put(boxG(0.34,0.3,0.06),0,0.86,-1.4);
    put(boxG(0.34,0.3,0.06),0,0.55,1.4);
    put(boxG(0.1,0.1,0.5),0,0.78,-1.2);
    put(boxG(0.1,0.1,0.5),0,0.47,1.2);
  });
}
function hidranGeo(){                   /* hidran: tema kebakaran, bukan hiasan */
  return propGeo('hidran',function(put){
    put(cylG(0.1,0.12,0.72,10),0,0.36,0);
    put(new THREE.SphereGeometry(0.1,9,7),0,0.74,0);
    put(cylG(0.038,0.038,0.16,7),0.12,0.5,0,0,Math.PI/2);
    put(cylG(0.038,0.038,0.16,7),-0.12,0.5,0,0,Math.PI/2);
    put(cylG(0.16,0.17,0.08,10),0,0.04,0);
  });
}
function flushDet(S3){
  const o=new THREE.Object3D();
  const mk=function(geo,mat,arr,shadow){
    if(!arr.length)return null;
    const im=new THREE.InstancedMesh(geo,mat,arr.length);
    im.castShadow=!!shadow;im.receiveShadow=false;
    arr.forEach(function(a,i){
      o.position.set(a[0],a[1],a[2]);o.scale.set(a[3],a[4],a[5]);o.rotation.set(0,a[6],0);
      o.updateMatrix();im.setMatrixAt(i,o.matrix);
    });
    S3.add(im);return im;
  };
  mk(boxG(0.05,0.5,0.05),M3.bingkai,DET.balus,false);
  mk(boxG(0.26,1.05,0.26),M3.bata,DET.pagar,true);
  mk(new THREE.ConeGeometry(0.6,1,8),M3.cemara,DET.cemara,true);
  mk(boxG(1,0.75,1),M3.semak,DET.semak,true);
  mk(cylG(0.11,0.11,1,8),M3.logam,DET.bolder,false);
  mk(cylG(0.4,0.4,0.06,12),M3.logam,DET.manhole,false);
  mk(cylG(0.08,0.1,1,8),M3.logam,DET.lampuTiang,true);
  mk(boxG(1,0.09,0.09),M3.logam,DET.lampuLengan,false);
  mk(new THREE.SphereGeometry(0.26,10,8),M3.lampuKepala,DET.lampuKepala,false);
  mk(cylG(0.17,0.22,1,8),M3.batang,DET.palmTrunk,true);
  mk(new THREE.ConeGeometry(0.42,2.6,5),M3.daun2,DET.palmDaun,true);
  mk(cylG(0.3,0.26,0.8,10),M3.logam,DET.tong,false);
  mk(cylG(0.13,0.16,7.2,8),M3.batang,DET.tiangPLN,true);
  V3._motorIM=mk(boxG(0.34,0.46,1.5),M3.motor,DET.motorBadan,true);
  mk(cylG(0.26,0.26,0.1,12),M3.karet,DET.motorRoda,false);
  mk(boxG(0.62,0.05,0.05),M3.logam,DET.motorStang,false);
  mk(cylG(0.21,0.16,0.34,9),M3.bata,DET.pot,true);
  mk(new THREE.SphereGeometry(0.26,8,7),M3.semak,DET.potDaun,true);
  mk(boxG(1.5,0.08,0.42),M3.batang,DET.bangku,true);
  mk(boxG(0.09,0.42,0.38),M3.logam,DET.bangkuKaki,false);
  mk(new THREE.SphereGeometry(0.42,10,6,0,Math.PI*2,0,Math.PI/2),M3.lis,DET.parabola,true);
  /* --- benda kecil berulang & decal tanah --- */
  mk(kursiGeo(),M3.plastik,DET.kursi,true);
  mk(sepedaGeo(),M3.besi,DET.sepeda,true);
  mk(antenaGeo(),M3.besi,DET.antena,false);
  mk(cctvGeo(),M3.papan,DET.cctv,false);
  mk(rambuGeo(),M3.rambu,DET.rambu,true);
  mk(hidranGeo(),M3.merah,DET.hidran,true);
  mk(boxG(0.24,0.3,0.15),M3.plastikGelap,DET.meteran,false);
  mk(cylG(0.52,0.42,0.72,12),M3.bata,DET.potB,true);
  mk(new THREE.SphereGeometry(0.46,9,7),M3.semak,DET.potBDaun,true);
  mk(boxG(1.0,0.1,0.62),M3.trotoar,DET.tutupGot,false);
  mk(payungGeo(),M3.tenda,DET.payung,true);
  mk(loungeGeo(),M3.plastik,DET.lounge,true);
  mk(cerminGeo(),M3.rambu,DET.cermin,true);
  mk(papanBlokGeo(),M3.papan,DET.papanBlok,true);
  mk(jungkatGeo(),M3.logam,DET.jungkat,true);
  /* lampu taman rendah: batangnya satu instance, kepalanya instance lain
     karena hanya kepala yang boleh memancar saat mode malam */
  mk(cylG(0.075,0.095,0.95,8),M3.besi,DET.lampuTaman,true);
  mk(new THREE.SphereGeometry(0.11,8,7),M3.lampuKepala,DET.lampuTamanKepala,false);
  mk(cylG(0.08,0.12,1.6,6),M3.batang,DET.pohonKecil,true);
  mk(new THREE.SphereGeometry(0.95,9,7),M3.daun,DET.pohonKecilDaun,true);
  /* decal: tidak menerima bayangan dan tidak menulis kedalaman */
  const bc=mk(flatG(),M3.bercak,DET.bercak,false);if(bc)bc.renderOrder=2;
  const tb=mk(flatG(),M3.tambal,DET.tambal,false);if(tb)tb.renderOrder=2;
  /* genangan lampu jalan: ada sejak awal tapi opacity 0, dinyalakan oleh
     three3DNight(). Membuatnya di sini supaya tidak ada geometri baru yang
     dirakit saat tombol malam ditekan di tengah presentasi. */
  const ch=mk(flatG(),M3.cahaya,DET.cahaya,false);
  if(ch){ch.renderOrder=3;V3.lampuPool=ch;}
  /* warga latar: sosok diam di tempat-tempat wajar. Mereka BUKAN bagian
     simulasi (tidak ikut aturan evakuasi), jadi disembunyikan begitu ada
     insiden tingkat cluster — lihat sync3(). */
  const G=personGeos();
  V3.warga={
    baju:mk(G.baju,mat3(0xffffff,0.85),DET.wBaju,true),
    kulit:mk(G.kulit,mat3(KULIT,0.9),DET.wKulit,true),
    gelap:mk(G.gelap,mat3(0x2B2A28,0.85),DET.wGelap,true)
  };
  if(V3.warga.baju){
    const wc=[0x3E5C8A,0xB5503F,0x4A7A5C,0x8A6AA8,0xC9A14A,0x37474F,0xD7DCE2,0x7C5E4A,0x5B7FA6];
    DET.wBaju.forEach(function(a,i){V3.warga.baju.setColorAt(i,new THREE.Color(wc[i%wc.length]));});
    if(V3.warga.baju.instanceColor)V3.warga.baju.instanceColor.needsUpdate=true;
  }
  if(DET.kain.length){
    const km=mk(new THREE.PlaneGeometry(0.5,0.62),M3.kain,DET.kain,false);
    const kc=[0xE8E8EA,0x6FA8DC,0xE0A458,0xB5503F,0x8FBF88,0xF0E6D2];
    DET.kain.forEach(function(a,i){km.setColorAt(i,new THREE.Color(kc[i%kc.length]));});
    if(km.instanceColor)km.instanceColor.needsUpdate=true;
  }
  if(DET.motorBadan.length){
    const mc=[0x1F2430,0xB5342C,0x2F5AA8,0xE2E4E7,0x3A6B46];
    DET.motorBadan.forEach(function(a,i){
      if(V3._motorIM)V3._motorIM.setColorAt(i,new THREE.Color(mc[i%mc.length]));});
    if(V3._motorIM&&V3._motorIM.instanceColor)V3._motorIM.instanceColor.needsUpdate=true;
  }
  if(DET.mobil.length){
    const warna=[0xE9E9EB,0x1F2430,0xA8342F,0x2F4A7A,0x8A8F96,0x2B2B2B];
    const body=mk(boxG(1.85,0.66,4.3),mat3(0xffffff,0.3,{metalness:0.6}),DET.mobil,true);
    mk(boxG(1.6,0.56,2.0),mat3(0x1A1F29,0.12,{metalness:0.5}),
      DET.mobil.map(function(a){return [a[0],a[1]+0.58,a[2]-0.25,1,1,1,a[6]];}),true);
    DET.mobil.forEach(function(a,i){body.setColorAt(i,new THREE.Color(warna[i%warna.length]));});
    if(body.instanceColor)body.instanceColor.needsUpdate=true;
  }
}

/* ============================================================
   5. TANAH YANG MENGIKUTI KONTUR
   ============================================================ */
function patch3(x0,y0,x1,y1,mat,off,seg){
  seg=seg||1;
  const g=new THREE.PlaneGeometry(x1-x0,y1-y0,seg,seg);
  g.rotateX(-Math.PI/2);
  const p=g.attributes.position,cx=(x0+x1)/2,cy=(y0+y1)/2;
  for(let i=0;i<p.count;i++)p.setY(i,elevAt(cx+p.getX(i),cy+p.getZ(i))+(off||0));
  g.computeVertexNormals();
  const m=new THREE.Mesh(g,mat);
  m.position.set(cx-CL.cx,0,cy-CL.cy);m.receiveShadow=true;
  return m;
}
/* Warna per simpul untuk bidang rumput besar. Inilah yang mematahkan
   pengulangan tekstur: petak terang dan gelap seluas belasan meter, ditambah
   goyangan kecil, persis seperti rumput yang penyiramannya tidak merata.
   Bahannya harus yang vertexColors (M3.rumputVC / M3.tanahVC), dan petaknya
   perlu cukup banyak segmen supaya petaknya mulus, bukan kotak-kotak. */
function patchVC(m){
  const g=m.geometry,p=g.attributes.position,n=p.count;
  const cx=m.position.x+CL.cx,cy=m.position.z+CL.cy;
  const col=new Float32Array(n*3);
  for(let i=0;i<n;i++){
    const wx=cx+p.getX(i),wy=cy+p.getZ(i);
    /* tiga lapis: petak besar (penyiraman), petak sedang (naungan pohon),
       dan goyangan halus supaya batas antar petak tidak terlihat sebagai
       segitiga geometri */
    const a=vnoise(wx/21,wy/23),b=vnoise(wx/8+11,wy/8.6+7),c2=vnoise(wx/3.1+31,wy/3.4+19);
    const t=0.62+0.46*a+0.2*b+0.08*c2;
    /* yang kering condong ke kuning, yang subur ke hijau dingin */
    const k=(t-0.9)*0.1;
    col[i*3]=t*(1.03-k);col[i*3+1]=t;col[i*3+2]=t*(0.86+k*2);
  }
  g.setAttribute('color',new THREE.BufferAttribute(col,3));
  return m;
}

/* ============================================================
   6. RUMAH
   ============================================================ */
/* Satu rumah. Semua ukuran penting diambil dari HV[h.id] (lihat houseVars),
   jadi tidak ada dua rumah yang persis sama: tinggi lantai, kedalaman
   bangunan, kemiringan atap, warna plester dan genteng, lebar carport,
   kedalaman teras, gaya pagar, sampai ada-tidaknya menara.

   Yang TIDAK divariasikan: lebar rumah dan garis sempadan. Keduanya dibuat
   seragam seperti cluster sungguhan — kavlingnya sama, bangunannya beda. */
function house3(h){
  const g=new THREE.Group();
  const V=hv(h);
  const base=elevAt(h.cx,h.cy),w=h.w*2,d=V.d;
  const front=h.face==='S'?-1:1;
  const W=BAG[WBAG[V.wall]];
  const H1=V.H1,H2=V.H2,lantai2=h.lantai===2,topZ=lantai2?H1+H2:H1;
  const z0=base+0.45;

  /* bayangan kontak di tanah */
  const ao=add3(BAG.ao,new THREE.PlaneGeometry(w+14,d+14),h.cx,h.cy+front*2.4,base+0.03,0);
  ao.m.multiply(m4().makeRotationX(-Math.PI/2));

  /* plint + lantai 1 + lis pemisah + pilaster sudut */
  add3(BAG.lis,boxG(w+0.5,0.45,d+0.5),h.cx,h.cy,base+0.22,0);
  add3(W,boxG(w,H1,d),h.cx,h.cy,z0+H1/2,0);
  add3(BAG.lis,boxG(w+0.34,0.3,d+0.34),h.cx,h.cy,z0+H1,0);
  [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(function(q){
    add3(BAG.lis,boxG(0.34,H1,0.34),h.cx+q[0]*(w/2-0.1),h.cy+q[1]*(d/2-0.1),z0+H1/2,0);
  });

  let topW=w,topD=d,topCy=h.cy;
  if(lantai2){
    topD=d-1.6;topCy=h.cy-front*0.8;
    add3(W,boxG(topW,H2,topD),h.cx,topCy,z0+H1+H2/2,0);
    add3(BAG.lis,boxG(topW+0.34,0.28,topD+0.34),h.cx,topCy,z0+topZ,0);
    [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(function(q){
      add3(BAG.lis,boxG(0.3,H2,0.3),h.cx+q[0]*(topW/2-0.1),topCy+q[1]*(topD/2-0.1),z0+H1+H2/2,0);
    });
  }
  const zTop=z0+topZ+0.14;

  /* atap limas + lisplang + talang + bubungan. Kemiringan dan panjang
     punggungan per rumah: dua atap bersebelahan dengan sudut berbeda itu
     yang paling cepat menghapus kesan "satu model disalin dua puluh kali". */
  const ov=V.ov,rw=topW+ov*2,rd=topD+ov*2,rh=Math.min(rw,rd)*V.pitch,ins=rd*V.ins;
  add3(BAG.lis,boxG(rw,0.22,rd),h.cx,topCy,zTop+0.11,0);
  add3(BAG.logam,boxG(rw,0.14,0.14),h.cx,topCy+front*(rd/2-0.07),zTop+0.02,0);
  const roof=new THREE.Mesh(hipRoofGeo(rw,rd,rh,ins),M3.atap);
  roof.position.copy(w3(h.cx,topCy,zTop+0.22));roof.castShadow=roof.receiveShadow=true;g.add(roof);
  ridgeBars(BAG.bubungan,h.cx,topCy,zTop+0.26,rw,rd,rh,ins);
  g.userData.roof=roof;
  g.userData.atapAsli=M3.atapV[V.roof];
  roof.material=g.userData.atapAsli;

  /* menara piramida: sebagian rumah dua lantai saja */
  if(V.menara){
    const tw=Math.min(3.4,topW*0.42);
    add3(W,boxG(tw,1.5,tw),h.cx,topCy,zTop+0.9,0);
    const tr=new THREE.Mesh(hipRoofGeo(tw+0.45,tw+0.45,1.7,(tw+0.45)/2),g.userData.atapAsli);
    tr.position.copy(w3(h.cx,topCy,zTop+1.62));tr.castShadow=true;g.add(tr);
    g.userData.menara=tr;
  }

  /* tandon air, AC, antena: benda atap yang membuat rumah terasa dihuni.
     Tidak semua rumah memasang semuanya, dan justru itu bedanya. */
  if(V.tandon){
    add3(BAG.lis,boxG(1.5,0.6,1.5),h.cx+(w/2-1.4),topCy-front*(topD/2-1.3),zTop+0.5,0);
    add3(BAG.tandon,cylG(0.62,0.62,1.1,12),h.cx+(w/2-1.4),topCy-front*(topD/2-1.3),zTop+1.3,0);
  }
  add3(BAG.ac,boxG(0.85,0.6,0.32),h.cx-(w/2-0.9),h.cy+front*(d/2-2.2),z0+2.3,0);
  if(V.ac2)add3(BAG.ac,boxG(0.85,0.6,0.32),h.cx-(w/2-0.9),h.cy+front*(d/2-3.4),z0+2.3,0);
  if(V.antena)det(DET.antena,h.cx-w*0.3,topCy-front*0.6,zTop+rh*0.5,1,1,1,front<0?0.3:Math.PI+0.3);

  /* ---- fasad ---- */
  const glass=[];
  const fy1=h.cy+front*(d/2+0.07),rotY=front<0?0:Math.PI;
  /* Dua tata jendela: empat jendela sempit (rumah tipe kecil) atau dua
     jendela lebar berpanel (tipe besar). Pilihannya ikut varian rumah. */
  const lebar=V.teras>1.2;
  const jend=lebar?[[-0.27,1.55],[0.27,1.55]]:[[-0.34,0.95],[-0.20,0.95],[0.20,0.95],[0.34,0.95]];
  const gh=2.3;
  jend.forEach(function(j){
    const dx=j[0]*w,gw=j[1];
    add3(BAG.bingkai,boxG(gw+0.24,gh+0.24,0.1),h.cx+dx,fy1,z0+1.55,0);
    add3(BAG.lis,boxG(gw+0.5,0.14,0.26),h.cx+dx,fy1+front*0.08,z0+0.38,0);
    add3(BAG.lis,boxG(gw+0.5,0.16,0.3),h.cx+dx,fy1+front*0.1,z0+2.82,0);
    if(lebar)add3(BAG.bingkai,boxG(0.08,gh,0.12),h.cx+dx,fy1+front*0.02,z0+1.55,0);  /* kusen tengah */
    glass.push({g:boxG(gw,gh,0.13),m:m4().makeTranslation(h.cx+dx-CL.cx,z0+1.55,fy1+front*0.02-CL.cy)});
  });
  /* pintu, undakan, kanopi berkolom. Kedalaman teras ikut varian, jadi ada
     rumah berteras dalam dan ada yang pintunya nyaris rata dengan dinding. */
  const dw=1.25,tp=1.55+V.teras;
  add3(BAG.bingkai,boxG(dw,2.4,0.14),h.cx,fy1,z0+1.2,0);
  add3(BAG.lis,boxG(dw+1.6,0.18,0.9),h.cx,fy1+front*0.45,base+0.3,0);
  add3(BAG.lis,boxG(dw+2.2,0.18,0.6),h.cx,fy1+front*0.72,base+0.12,0);
  add3(BAG.lis,boxG(dw+2.9,0.26,tp+0.5),h.cx,fy1+front*(tp*0.55),z0+3.05,0);
  if(V.pediment)
    add3(BAG.lis,cylG(0.9,0.9,0.5,3),h.cx,fy1+front*0.9,z0+3.35,0,1.6,1,0.7);
  [-1.6,1.6].forEach(function(dx){
    add3(BAG.kolom,cylG(0.17,0.2,2.9,12),h.cx+dx,fy1+front*tp,z0+1.45,0);
    add3(BAG.lis,boxG(0.46,0.14,0.46),h.cx+dx,fy1+front*tp,z0+2.95,0);
    add3(BAG.lis,boxG(0.5,0.16,0.5),h.cx+dx,fy1+front*tp,z0+0.08,0);
  });
  /* lampu teras: kotak kecil di samping pintu. Ikut menyala di mode malam
     lewat bahan kaca rumah, jadi tidak perlu lampu tambahan. */
  [-1,1].forEach(function(sg){
    add3(BAG.bingkai,boxG(0.14,0.3,0.12),h.cx+sg*(dw/2+0.28),fy1+front*0.1,z0+2.25,0);
  });
  /* kursi teras pada sebagian rumah */
  if(V.kursi){
    det(DET.kursi,h.cx-1.05,fy1+front*(tp-0.5),base+0.4,1,1,1,front<0?0.25:Math.PI+0.25);
    det(DET.kursi,h.cx+1.05,fy1+front*(tp-0.5),base+0.4,1,1,1,front<0?-0.3:Math.PI-0.3);
  }

  if(lantai2){
    const aw=1.0,ah=2.3,fy2=topCy+front*(topD/2+0.07);
    const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,rotY,0));
    [-w*0.30,-w*0.10,w*0.10,w*0.30].forEach(function(dx){
      BAG.bingkai.push({g:archGeo(aw+0.26,ah+0.22,0.1),
        m:m4().compose(new THREE.Vector3(h.cx+dx-CL.cx,z0+H1+0.5,fy2-CL.cy),q,new THREE.Vector3(1,1,1))});
      add3(BAG.lis,boxG(aw+0.55,0.14,0.26),h.cx+dx,fy2+front*0.08,z0+H1+0.42,0);
      add3(BAG.lis,boxG(0.26,0.3,0.22),h.cx+dx,fy2+front*0.1,z0+H1+0.5+ah-0.05,0);  /* batu kunci */
      glass.push({g:archGeo(aw,ah,0.12),
        m:m4().compose(new THREE.Vector3(h.cx+dx-CL.cx,z0+H1+0.5,fy2+front*0.03-CL.cy),q,new THREE.Vector3(1,1,1))});
    });
    /* balkon */
    const by=h.cy+front*(d/2-0.8),bz=z0+H1+0.1;
    add3(BAG.lis,boxG(w+0.3,0.2,1.7),h.cx,by,bz,0);
    add3(BAG.bingkai,boxG(w+0.3,0.07,0.07),h.cx,by+front*0.8,bz+0.62,0);
    add3(BAG.bingkai,boxG(w+0.3,0.05,0.05),h.cx,by+front*0.8,bz+0.3,0);
    for(let x=-(w+0.3)/2+0.15;x<=(w+0.3)/2-0.14;x+=0.24)
      det(DET.balus,h.cx+x,by+front*0.8,bz+0.33,1,1.1,1,0);
  }

  /* ---- halaman depan ----
     Kavling cuma 8,3 m, jadi carport TIDAK muat di samping rumah seperti
     dulu: tempatnya memang di halaman depan, tegak lurus pagar, dengan
     jalan masuk ke pintu di sisi satunya. Itu juga yang dilakukan hampir
     semua cluster sungguhan dengan lebar kavling segini. */
  const sisi=h.no%2?-1:1;
  const cpw=V.cpw,cpd=4.4;
  const cpx=h.cx+sisi*(LOTW/2-cpw/2-0.45);
  const cpy=h.cy+front*(SEMPADAN-cpd/2-0.55);
  add3(BAG.lis,boxG(cpw+0.4,0.16,cpd+0.3),cpx,cpy,base+2.85,0);
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(function(q){
    add3(BAG.kolom,cylG(0.12,0.15,2.8,10),cpx+q[0]*(cpw/2),cpy+q[1]*(cpd/2),base+1.42,0);
  });
  const pav=patch3(cpx-cpw/2-0.2,cpy-cpd/2-0.15,cpx+cpw/2+0.2,cpy+cpd/2+0.15,M3.paving,0.05,2);
  PAV.push({g:pav.geometry,m:m4().makeTranslation(pav.position.x,0,pav.position.z)});
  if(V.mobil)det(DET.mobil,cpx,cpy,base+0.56,1,1,1,0);
  /* jalan setapak dari pintu pagar ke teras, di sisi berlawanan carport */
  const jx=h.cx-sisi*(LOTW/2-1.1);
  const jp=patch3(jx-0.7,Math.min(fy1,h.cy+front*SEMPADAN),jx+0.7,Math.max(fy1,h.cy+front*SEMPADAN),M3.paving,0.05,2);
  PAV.push({g:jp.geometry,m:m4().makeTranslation(jp.position.x,0,jp.position.z)});

  /* Pagar depan. Tiga gaya: tembok rendah, tembok rendah + balustrade besi,
     atau tembok agak tinggi berpucuk lis. Bidang temboknya dipecah per ruas
     dan tiap ruas membaca elevasi tanahnya sendiri, karena cluster ini
     miring ke barat: satu balok panjang akan melayang di salah satu ujung. */
  /* Pagar depan membentang selebar KAVLING, bukan selebar rumah, jadi garis
     pagar satu deret tersambung tanpa putus — itulah yang paling cepat
     membuat deretan terbaca sebagai kavling, bukan rumah yang mengambang
     di atas rumput. */
  const fx0=h.cx-LOTW/2,fx1=h.cx+LOTW/2,pyf=h.cy+front*SEMPADAN;
  const gaya=V.pagar<0.34?0:(V.pagar<0.68?1:2);
  const hTembok=gaya===2?0.78:(gaya===1?0.38:0.5);
  for(let x=fx0;x<fx1-0.01;x+=LOTW/3){
    const seg=Math.min(LOTW/3,fx1-x),mx=x+seg/2,mb=elevAt(mx,pyf);
    add3(BAG.lis,boxG(seg,hTembok,0.2),mx,pyf,mb+hTembok/2+0.03,0);
    if(gaya===2)add3(BAG.lis,boxG(seg,0.1,0.3),mx,pyf,mb+hTembok+0.08,0);
    if(gaya===1)
      for(let bx=x+0.16;bx<x+seg-0.1;bx+=0.2)
        det(DET.balus,bx,pyf,elevAt(bx,pyf)+0.42+0.3,1,1.25,1,0);
  }
  for(let x=fx0;x<=fx1+0.01;x+=LOTW/3)det(DET.pagar,x,pyf,elevAt(x,pyf)+0.58,1,gaya===2?1.35:1,1,0);
  [-1,1].forEach(function(sg){
    add3(BAG.logam,boxG(1.46,gaya===2?1.2:0.95,0.05),h.cx+sg*0.76,pyf,elevAt(h.cx,pyf)+0.58,0);
  });
  /* Tembok batas samping dan belakang. Tembok samping DIPAKAI BERDUA dengan
     tetangga, jadi hanya digambar di sisi kanan tiap kavling; rumah paling
     ujung mendapat sisi kirinya sendiri. Tanpa tembok ini seluruh deret
     tampak berdiri di satu hamparan rumput yang sama. */
  const yA=h.cy+front*SEMPADAN, yB=h.cy-front*BELAKANG;
  const yMid=(yA+yB)/2, pjg=SEMPADAN+BELAKANG;
  const sisiTembok=[LOTW/2];
  if(h.no===1)sisiTembok.push(-LOTW/2);
  sisiTembok.forEach(function(sx){
    const bx=h.cx+sx;
    add3(BAG.tembok,boxG(0.16,1.85,pjg),bx,yMid,elevAt(bx,yMid)+0.95,0);
    add3(BAG.lis,boxG(0.26,0.1,pjg),bx,yMid,elevAt(bx,yMid)+1.92,0);
  });
  add3(BAG.tembok,boxG(LOTW,1.95,0.16),h.cx,yB,elevAt(h.cx,yB)+1.0,0);
  add3(BAG.lis,boxG(LOTW+0.1,0.1,0.26),h.cx,yB,elevAt(h.cx,yB)+2.02,0);

  /* plat nomor rumah + kotak meteran air di pilar pagar: dua benda kecil
     yang selalu ada di depan rumah, dan yang membuat pagar terbaca sebagai
     pintu masuk alamat, bukan sekat. */
  add3(BAG.papan,boxG(0.36,0.24,0.05),h.cx-1.45,pyf+front*0.14,elevAt(h.cx-1.45,pyf)+1.0,0);
  det(DET.meteran,h.cx+1.6,pyf-front*0.2,elevAt(h.cx+1.6,pyf)+0.75,1,1,1,0);

  /* taman depan */
  /* Halaman depan tinggal ~4,9 m, jadi cemara 4,4 m dulu terlalu besar:
     sekarang 2,6 m dan menempel dinding, seperti tanaman pot teras. */
  [-1,1].forEach(function(sg){det(DET.cemara,h.cx+sg*(dw/2+1.25),fy1+front*1.0,base+1.3,0.72,2.6,0.72,0);});
  for(let x=fx0+0.8;x<fx1-0.6;x+=1.5)
    if(Math.abs(x-jx)>1.1&&Math.abs(x-cpx)>cpw/2+0.5)
      det(DET.semak,x,pyf-front*0.95,elevAt(x,pyf)+0.32,0.7,0.85,0.7,0);
  if(V.tong)det(DET.tong,jx+sisi*0.9,pyf-front*0.8,elevAt(jx,pyf)+0.4,1,1,1,0);
  if(V.sepeda)det(DET.sepeda,jx,fy1+front*1.9,base,1,1,1,front<0?1.4:1.4+Math.PI);

  /* ---- halaman belakang ----
     Dulu kosong sama sekali dan itu terlihat dari kamera atas: enam meter
     rumput polos di belakang tiap rumah. Sekarang ada perkerasan servis,
     tandon tanah, gudang kecil, dan bedeng tanaman. */
  const byd=h.cy-front*(d/2+0.2), bte=h.cy-front*(BELAKANG-1.3);
  const bp=patch3(h.cx-LOTW/2+0.3,Math.min(byd,bte),h.cx+LOTW/2-0.3,Math.max(byd,bte),M3.paving,0.05,2);
  PAV.push({g:bp.geometry,m:m4().makeTranslation(bp.position.x,0,bp.position.z)});
  const gz=h.cx+sisi*(LOTW/2-1.25), gy2=h.cy-front*(BELAKANG-1.5);
  add3(BAG.w5,boxG(2.1,2.15,1.9),gz,gy2,elevAt(gz,gy2)+1.08,0);      /* gudang/dapur belakang */
  add3(BAG.lis,boxG(2.35,0.14,2.15),gz,gy2,elevAt(gz,gy2)+2.22,0);
  add3(BAG.bingkai,boxG(0.75,1.6,0.07),gz,gy2+front*0.98,elevAt(gz,gy2)+0.9,0);
  det(DET.tong,gz-sisi*1.5,gy2,elevAt(gz,gy2)+0.4,1,1,1,0);
  if(!V.tandon){                                                      /* tandon tanah kalau tidak di atap */
    const tz=h.cx-sisi*(LOTW/2-1.0);
    add3(BAG.tandon,cylG(0.58,0.58,1.3,12),tz,gy2,elevAt(tz,gy2)+0.65,0);
  }
  /* bedeng tanaman menempel tembok belakang */
  const bdy=h.cy-front*(BELAKANG-0.55);
  add3(BAG.bata,boxG(LOTW-1.4,0.3,0.7),h.cx,bdy,elevAt(h.cx,bdy)+0.15,0);
  for(let x=h.cx-LOTW/2+1.2;x<h.cx+LOTW/2-1.0;x+=1.2)
    det(DET.semak,x,bdy,elevAt(x,bdy)+0.42,0.55,0.75,0.5,0);
  det(DET.bercak,h.cx,h.cy-front*(d/2+1.6),base+0.04,3.0,1,2.0,0);

  /* cincin status */
  const ring=new THREE.Mesh(new THREE.RingGeometry(h.w+2.6,h.w+3.4,40),
    new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.8,side:THREE.DoubleSide}));
  ring.rotation.x=-Math.PI/2;ring.position.copy(w3(h.cx,h.cy,base+0.07));ring.visible=false;
  g.add(ring);g.userData.ring=ring;

  /* kaca digabung per rumah supaya bisa dinyalakan sekaligus */
  const gg=mergeGeos(glass);
  if(gg){const gm=new THREE.Mesh(gg,M3.kaca);g.add(gm);g.userData.glass=gm;}
  /* suhu lampu dalam rumah dipilih per rumah; dipakai sync3() saat menyala */
  g.userData.nyala=M3.kacaNyalaV[V.kaca]||M3.kacaNyala;

  /* kotak pilih untuk klik (lihat pick3) */
  V3.aabb[h.id]=new THREE.Box3(
    new THREE.Vector3(h.cx-LOTW/2+0.2-CL.cx,base,h.cy-d/2-1.4-CL.cy),
    new THREE.Vector3(h.cx+LOTW/2-0.2-CL.cx,base+topZ+rh+1.2,h.cy+d/2+1.4-CL.cy));
  g.userData.id=h.id;
  return g;
}

/* ============================================================
   7. LINGKUNGAN
   ============================================================ */
function street3(S3){
  ROADS.forEach(function(y){
    S3.add(patch3(0,y-5,120,y+5,M3.aspal,0.06,26));
    [-1,1].forEach(function(s){
      xLuarSimpang(0,120,y).forEach(function(q){S3.add(patch3(q[0],y+s*5,q[1],y+s*6.4,M3.trotoar,0.17,Math.max(2,Math.round((q[1]-q[0])/4.6))));});
      deretX(xLuarSimpang(0,120,y),10,function(cx,l){add3(BAG.lis,boxG(l,0.2,0.18),cx,y+s*5.05,elevAt(cx,y)+0.14,0);});
    });
    /* Marka tengah. Dulu panjang dan jaraknya persis sama, dan keseragaman
       itulah yang membuat jalan terbaca sebagai gambar vektor. Sekarang
       panjang, pergeseran, dan ketebalannya digoyang sedikit, sebagian
       dilewati seperti marka yang sudah terkikis — tetap dari bibit tetap,
       jadi bentuknya sama di setiap demo. */
    const r=rnd3(hash3('marka'+y));
    for(let x=2;x<120;x+=6){
      if(r()<0.08)continue;                       /* marka yang sudah hilang */
      const pj=1.9+r()*0.9, gs=(r()-0.5)*0.3, tb=0.13+r()*0.06;
      add3(BAG.lis,boxG(Math.round(pj*20)/20,0.03,Math.round(tb*100)/100),x,y+gs,elevAt(x,y)+0.12,(r()-0.5)*0.02);
    }
    for(let x=14;x<120;x+=34)det(DET.manhole,x,y-2.6,elevAt(x,y)+0.1,1,1,1,0);
    /* Tambalan galian & retak rambut. Aspal yang mulus sempurna sepanjang
       120 m tidak pernah ada, dan ketidakrataan inilah yang paling murah
       menaikkan kesan "ini tempat sungguhan". */
    for(let k=0;k<5;k++){
      const tx=8+r()*104, ty=y+(r()-0.5)*7;
      det(DET.tambal,tx,ty,elevAt(tx,ty)+0.08,2.2+r()*2.6,1,1.6+r()*1.8,r()*Math.PI);
    }
    for(let k=0;k<7;k++){
      const cxx=6+r()*108, cyy=y+(r()-0.5)*8.4, pj=1.4+r()*2.4;
      add3(BAG.kabel,boxG(pj,0.02,0.045),cxx,cyy,elevAt(cxx,cyy)+0.1,(r()-0.5)*2.2);
    }
    /* kanstin dicat hitam-putih berselang di dekat mulut gerbang */
    [-1,1].forEach(function(sg){
      for(let x=46;x<76;x+=1.6)
        if(((x*10)|0)%32<16&&(x+1.6<=mulutX(y)[0]||x>=mulutX(y)[1]))add3(BAG.kabel,boxG(1.6,0.21,0.19),x+0.8,y+sg*5.05,elevAt(x+0.8,y)+0.15,0);
    });
    /* zebra cross di titik penyeberangan warga (ZEBRA di 03_scenarios_plus.js) */
    if(typeof zebraDi==='function')zebraDi(y).forEach(function(zx){
      for(let k=-4;k<=4;k++){const yy=y+k*1.05;add3(BAG.lis,boxG(1.9,0.03,0.5),zx,yy,elevAt(zx,yy)+0.12,0);}
    });
  });
  /* Boulevard membentang dari garis gerbang sampai 5 m melewati jalan yang
     paling jauh dari gerbang. Dulu ditulis 0..ROADS[1]-5 dengan asumsi
     gerbang ada di y=0; sekarang dihitung dari GATE supaya ikut berpindah. */
  const BR=boulRange(), bA=BR[0], bB=BR[1], bJauh=GATE.dir>0?bB:bA;
  S3.add(patch3(55,bA,65,bB,M3.aspal,0.06,22));
  [55,65].forEach(function(x){
    yLuarJalan(bA,bB).forEach(function(q){
      for(let y=q[0];y<q[1]-0.01;y+=10){const l=Math.min(10,q[1]-y);add3(BAG.lis,boxG(0.18,0.2,l),x,y+l/2,elevAt(x,y)+0.14,0);}
    });
  });
  /* Lorong belakang. Dulu cuma pita trotoar 2 m yang kebetulan menimpa
     tembok belakang kavling. Sekarang dihitung dari batas belakang (10 m
     dari titik tengah bangunan) dan diberi lebar 2,4 m — jalan servis yang
     memang ada di tiap cluster: tempat gerobak sampah lewat dan tempat
     tukang masuk tanpa melalui halaman depan. */
  ROWS.forEach(function(R){
    const f=R.face==='S'?-1:1, blk=R.cy-f*BELAKANG;
    const y0=blk-f*0.2, y1=blk-f*2.6;
    /* lorong berhenti di tepi boulevard (bertemu aspalnya), tidak menyeberanginya */
    [[1,55],[65,108]].forEach(function(q){S3.add(patch3(q[0],Math.min(y0,y1),q[1],Math.max(y0,y1),M3.paving,0.05,Math.round((q[1]-q[0])/4)));});
    for(let x=2.2;x<107;x+=1.25){
      if(x>54.4&&x<65.6)continue;
      const yy=blk-f*1.4;
      if(((x*4)|0)%5===0)det(DET.tutupGot,x,yy,elevAt(x,yy)+0.13,1,1,1,0);
    }
  });
  /* Di antara lorong blok A dan C tersisa 2,8 m: dijadikan jalur hijau
     memanjang, bukan dibiarkan rumput kosong seperti sebelumnya. */
  /* Jalur hijau di antara dua lorong belakang blok tengah. Batasnya dihitung
     dari ROWS supaya ikut pindah saat denah dicerminkan. */
  /* tiga jalan: punggung kavling berpasangan (B–A dan C–D); jalur hijau di antara
     dua lorong belakang tiap pasangan. Pasangan = dua batas belakang yang terpaut ≤ 10 m. */
  const blk=ROWS.map(function(R){return R.cy-(R.face==='S'?-1:1)*BELAKANG;}).sort(function(a,b){return a-b;});
  const pasang=[];for(let i=0;i+1<blk.length;i++)if(blk[i+1]-blk[i]<=10){pasang.push([blk[i],blk[i+1]]);i++;}
  pasang.forEach(function(pp){
  const hA=pp[0]+2.6, hB=pp[1]-2.6, hM=(hA+hB)/2;
  /* terputus di boulevard: dulu jalur hijau menerus menyeberangi aspalnya */
  [[1,55],[65,108]].forEach(function(q){S3.add(patchVC(patch3(q[0],hA,q[1],hB,M3.rumputVC,0.05,Math.round((q[1]-q[0])/4))));});
  for(let x=4;x<106;x+=5.2){
    const yy=hM;
    if(x>53&&x<67)continue;
    if(((x/5.2)|0)%3===0){
      det(DET.pohonKecil,x,yy,elevAt(x,yy)+0.9,1.1,1.1,1.1,0);
      det(DET.pohonKecilDaun,x,yy,elevAt(x,yy)+2.3,1.1,1.1,1.1,0);
      det(DET.bercak,x,yy,elevAt(x,yy)+0.04,2.6,1,2.6,0);
    }else det(DET.semak,x,yy+((x|0)%2?0.7:-0.7),elevAt(x,yy)+0.35,0.85,0.9,0.85,0);
  }
  });
  if(typeof lenganZebra==='function')[1,-1].forEach(function(sg){
    const yz=BUNDAR.y+sg*lenganZebra();
    for(let x=55.6;x<64.6;x+=1.05)add3(BAG.lis,boxG(0.5,0.03,1.9),x,yz,elevAt(x,yz)+0.12,0);
  });
  /* median dari mulut gerbang sampai ujung boulevard; berhenti sebelum jalan utama
     dan sebelum bundaran besar (dulu menerus memotong badan jalan) */
  yLuarJalan(gy(3.4),bJauh).forEach(function(q){S3.add(patch3(59,q[0],61,q[1],M3.rumput,0.1,Math.max(2,Math.round((q[1]-q[0])/6))));});
  /* polisi tidur tepat setelah bundaran, bukan di mulut gerbang */
  add3(BAG.lis,cylG(0.18,0.18,9.6,10),60,gy(19),elevAt(60,gy(19))+0.1,Math.PI/2,1,1,0.35);
}
function fac3(S3,f){
  const cx=(f.x0+f.x1)/2,cy=(f.y0+f.y1)/2,b=elevAt(cx,cy);
  if(f.t==='basket'){
    S3.add(patch3(f.x0,f.y0,f.x1,f.y1,M3.lapangan,0.07,4));
    [f.x0+1.0,f.x1-1.0].forEach(function(x){
      const sg=x<cx?1:-1;
      add3(BAG.logam,cylG(0.1,0.12,3.4,8),x,cy,b+1.7,0);
      add3(BAG.lis,boxG(0.1,0.78,1.3),x+sg*0.3,cy,b+3.2,0);
      const ring=add3(BAG.logam,new THREE.TorusGeometry(0.33,0.035,6,14),x+sg*0.68,cy,b+2.95,0);
      ring.m.multiply(m4().makeRotationX(Math.PI/2));
    });
    for(let x=f.x0;x<=f.x1;x+=3.2){
      det(DET.bolder,x,f.y0-0.8,b+1.1,1,2.2,1,0);det(DET.bolder,x,f.y1+0.8,b+1.1,1,2.2,1,0);
    }
    /* Marka lapangan. Lapangan tanpa garis terbaca sebagai pelataran aspal
       berwarna, bukan lapangan basket. */
    const mk2=function(w,d,x,y){add3(BAG.lis,boxG(w,0.02,d),x,y,elevAt(x,y)+0.09,0);};
    mk2(f.x1-f.x0-0.8,0.1,cx,f.y0+0.4);mk2(f.x1-f.x0-0.8,0.1,cx,f.y1-0.4);
    mk2(0.1,f.y1-f.y0-0.8,f.x0+0.4,cy);mk2(0.1,f.y1-f.y0-0.8,f.x1-0.4,cy);
    mk2(0.1,f.y1-f.y0-0.8,cx,cy);                       /* garis tengah */
    for(let i=0;i<24;i++){                              /* lingkaran tengah */
      const a=i/24*Math.PI*2;
      add3(BAG.lis,boxG(0.4,0.02,0.1),cx+Math.cos(a)*1.8,cy+Math.sin(a)*1.8,b+0.09,-a);
    }
    [f.x0+1.0,f.x1-1.0].forEach(function(x){           /* kotak tembakan bebas */
      const sg=x<cx?1:-1;
      mk2(0.1,3.6,x+sg*4.9,cy);
      mk2(4.9,0.1,x+sg*2.45,cy-1.8);mk2(4.9,0.1,x+sg*2.45,cy+1.8);
    });
    [[f.x0+2.2,f.y1+1.9],[f.x1-2.2,f.y1+1.9]].forEach(function(q){
      det(DET.bangku,q[0],q[1],elevAt(q[0],q[1])+0.45,1,1,1,0);
      [-0.6,0.6].forEach(function(o){det(DET.bangkuKaki,q[0]+o,q[1],elevAt(q[0],q[1])+0.21,1,1,1,0);});
    });
  }else if(f.t==='main'){
    S3.add(patch3(f.x0,f.y0,f.x1,f.y1,M3.bermain,0.07,4));
    const sl=add3(BAG.lis,boxG(1.6,0.16,2.8),f.x0+3.4,f.y0+3.4,b+1.45,0);
    sl.m.multiply(m4().makeRotationX(0.55));
    add3(BAG.logam,boxG(1.7,1.5,0.1),f.x0+3.4,f.y0+2.1,b+0.9,0);
    [-1,1].forEach(function(s){add3(BAG.logam,cylG(0.08,0.08,2.6,8),f.x1-4+s*1.5,cy,b+1.3,0);});
    add3(BAG.logam,boxG(3.4,0.1,0.1),f.x1-4,cy,b+2.55,0);
    [-0.8,0.8].forEach(function(s){
      add3(BAG.logam,boxG(0.06,1.5,0.06),f.x1-4+s,cy,b+1.75,0);
      add3(BAG.bingkai,boxG(0.5,0.08,0.3),f.x1-4+s,cy,b+1.0,0);
    });
    det(DET.jungkat,f.x0+8.2,f.y1-2.6,elevAt(f.x0+8.2,f.y1-2.6),1,1,1,0.5);
    /* bak pasir bertepi kayu */
    const bp=[f.x0+2.4,f.y1-2.4];
    S3.add(patch3(bp[0]-1.8,bp[1]-1.8,bp[0]+1.8,bp[1]+1.8,M3.pasir,0.08,2));
    [[0,-1.9,3.8,0.25],[0,1.9,3.8,0.25],[-1.9,0,0.25,3.8],[1.9,0,0.25,3.8]].forEach(function(q){
      add3(BAG.batang,boxG(q[2],0.22,q[3]),bp[0]+q[0],bp[1]+q[1],elevAt(bp[0],bp[1])+0.15,0);
    });
    /* pagar rendah mengelilingi area bermain: ada di hampir semua cluster,
       dan di sini sekaligus menjelaskan batas area anak */
    for(let x=f.x0;x<=f.x1;x+=1.4){
      det(DET.bolder,x,f.y0-0.7,elevAt(x,f.y0)+0.45,0.7,0.9,0.7,0);
      det(DET.bolder,x,f.y1+0.7,elevAt(x,f.y1)+0.45,0.7,0.9,0.7,0);
    }
    add3(BAG.logam,boxG(f.x1-f.x0,0.05,0.05),cx,f.y0-0.7,b+0.85,0);
    add3(BAG.logam,boxG(f.x1-f.x0,0.05,0.05),cx,f.y1+0.7,b+0.85,0);
  }else if(f.t==='kolam'){
    S3.add(patch3(f.x0-1.4,f.y0-1.4,f.x1+1.4,f.y1+1.4,M3.trotoar,0.07,4));
    S3.add(patch3(f.x0+1,f.y0+1,f.x1-1,f.y1-1,M3.air,-0.25,4));
    add3(BAG.lis,boxG(f.x1-f.x0-1.7,0.2,0.15),cx,f.y0+1,b+0.12,0);
    add3(BAG.lis,boxG(f.x1-f.x0-1.7,0.2,0.15),cx,f.y1-1,b+0.12,0);
    [-1,1].forEach(function(s){add3(BAG.logam,cylG(0.05,0.05,1.2,6),cx+s*1.2,f.y0+1.3,b+0.6,0);});
    /* kursi santai berpasangan di bawah payung, dua sisi kolam */
    [[f.x0-0.4,1],[f.x1+0.4,-1]].forEach(function(q){
      for(let k=0;k<3;k++){
        const yy=f.y0+4+k*5.4;
        det(DET.lounge,q[0],yy,elevAt(q[0],yy),1,1,1,q[1]>0?Math.PI/2:-Math.PI/2);
        if(k!==1)det(DET.payung,q[0]+q[1]*0.9,yy+1.3,elevAt(q[0],yy),1,1,1,0);
      }
    });
    /* pagar keliling kolam: aturan keselamatan paling dasar di cluster */
    for(let x=f.x0-1.4;x<=f.x1+1.4;x+=1.5){
      det(DET.bolder,x,f.y0-1.4,elevAt(x,f.y0)+0.5,0.75,1,0.75,0);
      det(DET.bolder,x,f.y1+1.4,elevAt(x,f.y1)+0.5,0.75,1,0.75,0);
    }
    [f.y0-1.4,f.y1+1.4].forEach(function(yy){
      add3(BAG.logam,boxG(f.x1-f.x0+2.8,0.05,0.05),cx,yy,elevAt(cx,yy)+0.95,0);
      add3(BAG.logam,boxG(f.x1-f.x0+2.8,0.04,0.04),cx,yy,elevAt(cx,yy)+0.58,0);
    });
    det(DET.lampuTaman,f.x0-1.0,f.y0-1.0,elevAt(f.x0,f.y0),1,1,1,0);
    det(DET.lampuTamanKepala,f.x0-1.0,f.y0-1.0,elevAt(f.x0,f.y0)+1.02,1,1,1,0);
  }else if(f.t==='taman'){
    S3.add(patchVC(patch3(f.x0,f.y0,f.x1,f.y1,M3.rumputVC,0.06,10)));
    for(let x=f.x0+1.5;x<f.x1-1;x+=3)for(let y=f.y0+1.5;y<f.y1-1;y+=3.5)
      if((Math.round(x)+Math.round(y))%2===0)det(DET.semak,x,y,elevAt(x,y)+0.35,1,1,1,0);
    /* Jalur setapak conblock membelah taman, dengan lampu taman rendah di
       tepinya. Taman tanpa jalur terbaca sebagai petak rumput kosong. */
    S3.add(patch3(cx-0.9,f.y0,cx+0.9,f.y1,M3.paving,0.07,8));
    for(let y=f.y0+2.5;y<f.y1-1;y+=5.5){
      const sg=((y/5.5)|0)%2?1:-1;
      det(DET.lampuTaman,cx+sg*1.6,y,elevAt(cx,y),1,1,1,0);
      det(DET.lampuTamanKepala,cx+sg*1.6,y,elevAt(cx,y)+1.02,1,1,1,0);
      det(DET.bercak,cx,y,elevAt(cx,y)+0.05,2.2,1,2.0,0);
    }
    /* Gazebo di taman yang cukup lebar: titik kumpul warga yang paling
       sering muncul di cluster sungguhan, dan siluetnya memecah hamparan. */
    if(f.x1-f.x0>7&&f.y1-f.y0>9){
      const gx=f.x0+2.6,gy=(f.y0+f.y1)/2,gb=elevAt(gx,gy);
      S3.add(patch3(gx-1.9,gy-1.9,gx+1.9,gy+1.9,M3.paving,0.08,2));
      [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(function(q){
        add3(BAG.kolom,cylG(0.1,0.13,2.4,8),gx+q[0]*1.5,gy+q[1]*1.5,gb+1.2,0);
      });
      add3(BAG.lis,boxG(3.8,0.16,3.8),gx,gy,gb+2.48,0);
      const gr=new THREE.Mesh(hipRoofGeo(4.2,4.2,1.15,2.1),M3.atap);
      gr.position.copy(w3(gx,gy,gb+2.56));gr.castShadow=true;S3.add(gr);
      ridgeBars(BAG.bubungan,gx,gy,gb+2.6,4.2,4.2,1.15,2.1);
      add3(BAG.batang,boxG(3.0,0.1,0.42),gx,gy+1.3,gb+0.46,0);
      add3(BAG.batang,boxG(3.0,0.1,0.42),gx,gy-1.3,gb+0.46,0);
      orangAt(gx+0.6,gy-0.5,gb,Math.PI*0.4);
    }
    /* pohon kecil berselang di tepi taman */
    const rt=rnd3(hash3('taman'+f.x0+'_'+f.y0));
    for(let k=0;k<5;k++){
      const tx=f.x0+0.9+rt()*(f.x1-f.x0-1.8), ty=f.y0+1.4+rt()*(f.y1-f.y0-2.8);
      if(Math.abs(tx-cx)<2.2)continue;
      const tb=elevAt(tx,ty),sk=0.8+rt()*0.5;
      det(DET.pohonKecil,tx,ty,tb+0.8*sk,sk,sk,sk,0);
      det(DET.pohonKecilDaun,tx,ty,tb+2.0*sk,sk,sk,sk,0);
      det(DET.bercak,tx,ty,tb+0.04,2.4,1,2.4,0);
    }
  }else if(f.t==='balai'){
    const bw=f.x1-f.x0,bd=f.y1-f.y0,rhh=Math.min(bw,bd)*0.3,iin=(bd+1.1)*0.34;
    add3(BAG.w0,boxG(bw,4,bd),cx,cy,b+2,0);
    add3(BAG.lis,boxG(bw+1.1,0.24,bd+1.1),cx,cy,b+4.12,0);
    const r=new THREE.Mesh(hipRoofGeo(bw+1.1,bd+1.1,rhh,iin),M3.atap);
    r.position.copy(w3(cx,cy,b+4.34));r.castShadow=true;S3.add(r);
    ridgeBars(BAG.bubungan,cx,cy,b+4.38,bw+1.1,bd+1.1,rhh,iin);
    for(let x=-bw/2+1;x<=bw/2-0.9;x+=2.6)add3(BAG.kolom,cylG(0.2,0.23,4,12),cx+x,f.y0-0.5,b+2,0);
    /* teras balai: papan pengumuman RT dan deretan kursi plastik */
    S3.add(patch3(f.x0-2.6,f.y0,f.x1,f.y0+1.2,M3.paving,0.07,2));
    add3(BAG.logam,cylG(0.05,0.06,1.9,6),f.x0-1.9,f.y0-1.2,b+0.95,0);
    add3(BAG.logam,cylG(0.05,0.06,1.9,6),f.x0-0.3,f.y0-1.2,b+0.95,0);
    add3(BAG.papan,boxG(2.0,1.2,0.07),f.x0-1.1,f.y0-1.2,b+1.7,0);
    for(let x=f.x0+1.4;x<f.x1-1;x+=0.75)
      det(DET.kursi,x,f.y0-0.1,elevAt(x,f.y0)+0.4,1,1,1,Math.PI);
    det(DET.lampuTaman,f.x0-2.2,f.y0-2.0,elevAt(f.x0,f.y0),1,1,1,0);
    det(DET.lampuTamanKepala,f.x0-2.2,f.y0-2.0,elevAt(f.x0,f.y0)+1.02,1,1,1,0);
  }else if(f.t==='musala'){
    add3(BAG.w2,boxG(f.x1-f.x0-2,3.8,f.y1-f.y0-4),cx,cy,b+1.9,0);
    add3(BAG.lis,boxG(f.x1-f.x0-1.4,0.24,f.y1-f.y0-3.4),cx,cy,b+3.9,0);
    const dome=new THREE.Mesh(new THREE.SphereGeometry(2.4,24,14,0,Math.PI*2,0,Math.PI/2),M3.kubah);
    dome.position.copy(w3(cx,cy,b+4.0));dome.castShadow=true;S3.add(dome);
    add3(BAG.w2,cylG(0.6,0.7,6.5,12),f.x0+1.4,f.y0+1.6,b+3.25,0);
    const mk=new THREE.Mesh(new THREE.ConeGeometry(0.95,1.5,12),M3.kubah);
    mk.position.copy(w3(f.x0+1.4,f.y0+1.6,b+7.2));mk.castShadow=true;S3.add(mk);
    /* pengeras suara di menara: satu benda kecil yang langsung membuat
       bangunan ini terbaca sebagai musala, bukan paviliun berkubah */
    [0,Math.PI/2,Math.PI,-Math.PI/2].forEach(function(a){
      const sx=f.x0+1.4+Math.cos(a)*0.75, sy=f.y0+1.6+Math.sin(a)*0.75;
      const c3=add3(BAG.logam,new THREE.ConeGeometry(0.22,0.5,8),sx,sy,b+6.1,0);
      c3.m.multiply(m4().makeRotationZ(Math.PI/2));
    });
    /* tempat wudu: bak panjang berkeran, menghadap sisi timur */
    const wx2=f.x1-1.0,wy2=cy;
    S3.add(patch3(wx2-1.3,wy2-3.2,wx2+1.0,wy2+3.2,M3.paving,0.07,2));
    add3(BAG.w2,boxG(0.5,0.95,6.0),wx2,wy2,b+0.48,0);
    add3(BAG.lis,boxG(0.66,0.1,6.2),wx2,wy2,b+0.98,0);
    for(let k=-2;k<=2;k++){
      add3(BAG.logam,cylG(0.035,0.035,0.3,6),wx2,wy2+k*1.2,b+1.25,0);
      const kr=add3(BAG.logam,cylG(0.03,0.03,0.18,6),wx2-0.14,wy2+k*1.2,b+1.36,0);
      kr.m.multiply(m4().makeRotationZ(Math.PI/2));
      det(DET.bolder,wx2-0.95,wy2+k*1.2,b+0.22,1.6,0.44,1.6,0);  /* undakan injak */
    }
    /* rak sandal di depan pintu */
    add3(BAG.batang,boxG(2.2,0.08,0.5),cx,f.y0+1.6,b+0.5,0);
    add3(BAG.batang,boxG(2.2,0.08,0.5),cx,f.y0+1.6,b+0.22,0);
    [-1.05,1.05].forEach(function(o){add3(BAG.batang,boxG(0.08,0.6,0.5),cx+o,f.y0+1.6,b+0.3,0);});
    det(DET.lampuTaman,cx-2.6,f.y0+1.2,elevAt(cx,f.y0)+0.02,1,1,1,0);
    det(DET.lampuTamanKepala,cx-2.6,f.y0+1.2,elevAt(cx,f.y0)+1.04,1,1,1,0);
  }
}
function wall3(x0,y0,x1,y1,hh,t){
  const len=Math.hypot(x1-x0,y1-y0),cx=(x0+x1)/2,cy=(y0+y1)/2;
  const ry=-Math.atan2(y1-y0,x1-x0),b=elevAt(cx,cy);
  add3(BAG.tembok,boxG(len,hh,t),cx,cy,b+hh/2,ry);
  add3(BAG.lis,boxG(len,0.16,t+0.16),cx,cy,b+hh+0.08,ry);
  /* Pagar besi di atas tembok. Tembok polos setinggi 2,3 m terbaca sebagai
     tanggul; begitu ada tiang dan dua kawat mendatar di atasnya, barulah
     terbaca sebagai batas cluster berpagar. */
  const ux=(x1-x0)/len, uy=(y1-y0)/len;
  for(let d=0;d<=len;d+=3.2){
    const px=x0+ux*d, py=y0+uy*d;
    add3(BAG.logam,boxG(0.07,0.95,0.07),px,py,elevAt(px,py)+hh+0.6,ry);
  }
  [0.42,0.86].forEach(function(dz){
    add3(BAG.logam,boxG(len,0.045,0.045),cx,cy,b+hh+dz,ry);
  });
}
/* Papan keterangan patok: tiga keping warna yang sama dengan SC[], dengan
   angka ambangnya. Perlu ada karena pita HIJAU pada patok hampir selalu
   berada DI BAWAH permukaan jalan — hijau memang berarti "air masih di
   saluran, jalan kering", jadi secara fisik tidak pernah terlihat. Tanpa
   papan ini patok terbaca sebagai tiang merah biasa. Tanpa teks, jadi tidak
   perlu ikut berganti saat bahasa diganti. */
function texPapanPatok(){
  const c=cvs(160,220),x=c.getContext('2d');
  x.fillStyle='#F6F6F2';x.fillRect(0,0,160,220);
  x.strokeStyle='#2B2F36';x.lineWidth=5;x.strokeRect(3,3,154,214);
  x.fillStyle='#2B2F36';
  x.beginPath();x.moveTo(80,20);x.bezierCurveTo(104,46,114,60,114,72);
  x.bezierCurveTo(114,91,99,104,80,104);x.bezierCurveTo(61,104,46,91,46,72);
  x.bezierCurveTo(46,60,56,46,80,20);x.fill();
  const band=[[SC[3].c,'0,65'],[SC[1].c,'0,35'],[SC[0].c,'']];
  band.forEach(function(b,i){
    const y=118+i*32;
    x.fillStyle=b[0];x.fillRect(16,y,52,26);
    x.fillStyle='#2B2F36';x.font='600 19px system-ui,sans-serif';
    x.fillText(b[1],78,y+20);
  });
  return c;
}

/* ============================================================
   7c. LINGKUNGAN DI LUAR CLUSTER
   Tanpa ini cluster berdiri di atas hamparan hijau kosong sampai kabut, dan
   dari kamera atas itu yang paling cepat membongkar bahwa ini model, bukan
   tempat. Konsepnya: cluster baru di PINGGIR KOTA — jalan kabupaten di depan
   gerbang, deretan ruko kecil di seberangnya, kampung lama di baliknya, dan
   sawah yang belum terbangun di sisi barat, timur, dan belakang.

   Semuanya kasar dengan sengaja: benda di luar tembok berjarak 40-200 m,
   tertutup kabut, dan tidak pernah didekati karena mode Keliling dibatasi
   di dalam cluster. Detailnya ditaruh di tempat yang memang dilihat.
   Semua digabung atau di-instance; seluruh lingkungan luar hanya menambah
   segelintir draw call.
   ============================================================ */
function luar3(S3){
  const r=rnd3(hash3('luar-cluster'));
  const G=GATE.dir, L=function(d){return gy(d);};   /* d negatif = di luar */
  const atap=[],sawah=[[],[],[],[]];

  /* --- petak sawah: petak besar berbeda umur tanam, dipisah pematang --- */
  const petak=function(x0,y0,x1,y1){
    const w=x1-x0,h=y1-y0,nx=Math.max(1,Math.round(w/26)),ny=Math.max(1,Math.round(h/22));
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
      const a=x0+w*i/nx,b2=y0+h*j/ny,c=x0+w*(i+1)/nx,d2=y0+h*(j+1)/ny;
      const g=new THREE.PlaneGeometry(c-a-0.8,d2-b2-0.8);g.rotateX(-Math.PI/2);
      const k=Math.floor(r()*4), mx=(a+c)/2, my=(b2+d2)/2;
      (sawah[k]||(sawah[k]=[])).push({g:g,
        m:m4().makeTranslation(mx-CL.cx,elevAt(mx,my)-0.04,my-CL.cy)});
      /* pematang: garis tanah yang meninggikan sedikit */
      add3(BAG.batang,boxG(c-a,0.26,0.5),(a+c)/2,b2,0.1,0);
      add3(BAG.batang,boxG(0.5,0.26,d2-b2),a,(b2+d2)/2,0.1,0);
    }
  };
  petak(-150,-90,-8,250);                     /* barat */
  petak(128,-90,290,250);                     /* timur */
  petak(-8,-110,128,-14);                     /* belakang cluster */
  petak(-8,L(-150),128,L(-34));               /* seberang jalan umum, sisi jauh */
  /* Satu mesh per umur tanam, bukan satu mesh per petak. Versi pertama
     membuat ~200 mesh dan draw call langsung melonjak 130 — persis
     pelanggaran aturan yang dijaga tests/view3d.test.cjs. */
  sawah.forEach(function(arr,k){
    const g=mergeGeos(arr);if(!g)return;
    const m=new THREE.Mesh(g,M3.sawah[k]);m.receiveShadow=false;S3.add(m);
  });

  /* --- deretan ruko kecil di seberang jalan umum, menghadap gerbang --- */
  for(let i=0;i<9;i++){
    const x=18+i*8.4, y=L(-30), b=elevAt(x,y), dua=r()<0.5;
    const hgt=dua?6.4:4.0;
    add3(BAG.kampung?BAG.kampung:BAG.w4,boxG(7.6,hgt,9.0),x,y,b+hgt/2,0);
    add3(BAG.lis,boxG(8.2,0.5,9.6),x,y,b+hgt+0.2,0);
    add3(BAG.bingkai,boxG(5.4,2.4,0.14),x,y+G*4.6,b+1.3,0);       /* etalase */
    if(dua)add3(BAG.bingkai,boxG(5.0,1.5,0.12),x,y+G*4.6,b+4.4,0);
    add3(BAG.papan,boxG(6.4,0.9,0.16),x,y+G*4.7,b+hgt-0.4,0);     /* papan nama */
    const t=add3(BAG.tenda,new THREE.PlaneGeometry(7.0,2.2),x,y+G*5.6,b+2.9,0);
    t.m.multiply(m4().makeRotationX(G>0?1.25:-1.25));
  }
  /* parkir motor di depan ruko + beberapa orang */
  for(let i=0;i<14;i++)motorAt(16+i*5.6,L(-24.5),elevAt(16+i*5.6,L(-24.5)),0);
  [24,46,70,92].forEach(function(x){orangAt(x,L(-23.5),elevAt(x,L(-23.5)),G>0?0:Math.PI);});

  /* --- kampung lama di belakang ruko: rumah kecil beratap pelana,
         berorientasi acak tapi mengikuti dua lorong --- */
  for(let baris=0;baris<4;baris++){
    const y=L(-44-baris*17);
    for(let i=0;i<13;i++){
      if(r()<0.18)continue;                  /* beberapa kavling masih kosong */
      const x=6+i*9.4+(r()-0.5)*1.6, b=elevAt(x,y+(r()-0.5)*3), yy=y+(r()-0.5)*3;
      const w=5.4+r()*2.2, d=6.0+r()*2.4, h2=2.9+r()*0.6;
      add3(BAG.w4,boxG(w,h2,d),x,yy,b+h2/2,0);
      const g=hipRoofGeo(w+0.9,d+0.9,0.9+r()*0.5,(d+0.9)*0.48);
      atap.push({g:g,m:m4().compose(new THREE.Vector3(x-CL.cx,b+h2+0.1,yy-CL.cy),
        new THREE.Quaternion(),new THREE.Vector3(1,1,1))});
      if(r()<0.4)det(DET.pohonKecil,x+w*0.8,yy+2.5,b+1.0,1.2,1.2,1.2,0);
      if(r()<0.4)det(DET.pohonKecilDaun,x+w*0.8,yy+2.5,b+2.6,1.2,1.2,1.2,0);
    }
    /* lorong kampung */
    S3.add(patch3(2,Math.min(y+8.5,y+10.5),120,Math.max(y+8.5,y+10.5),M3.trotoar,0.04,12));
  }
  const atapG=mergeGeos(atap);
  if(atapG){const m=new THREE.Mesh(atapG,M3.atapSeng);m.castShadow=false;S3.add(m);}

  /* --- barisan pohon pembatas: menutup tepi sawah supaya tidak terlihat
         sebagai bidang yang berhenti begitu saja --- */
  const deret=function(x0,y0,x1,y1,n){
    for(let i=0;i<=n;i++){
      const f=i/n, x=x0+(x1-x0)*f+(r()-0.5)*4, y=y0+(y1-y0)*f+(r()-0.5)*4;
      const sk=1.6+r()*1.3;
      det(DET.pohonKecil,x,y,elevAt(x,y)+0.8*sk,sk,sk,sk,0);
      det(DET.pohonKecilDaun,x,y,elevAt(x,y)+2.1*sk,sk,sk,sk,0);
    }
  };
  deret(-30,-70,-30,230,26);
  deret(150,-70,150,230,26);
  deret(-30,-70,150,-70,22);
  deret(-30,L(-120),150,L(-120),22);
  /* rumpun palem di pematang */
  for(let i=0;i<26;i++){
    const x=(r()<0.5?-140+r()*110:140+r()*130), y=-80+r()*320, b=elevAt(x,y);
    det(DET.palmTrunk,x,y,b+3.0,1.2,6.0,1.2,0);
    for(let k=0;k<6;k++){
      const a=k/6*Math.PI*2;
      DET.palmDaun.push([x-CL.cx+Math.cos(a)*1.1,b+5.9,y-CL.cy+Math.sin(a)*1.1,1.2,1.2,1.2,a]);
    }
  }

  /* --- menara SUTET di kejauhan: penanda skala, dan alasan kenapa ada
         kabel listrik masuk ke cluster --- */
  [[-62,40],[-62,150],[196,70],[196,190]].forEach(function(q){
    const b=elevAt(q[0],q[1]);
    [[-2.6,-2.6],[2.6,-2.6],[2.6,2.6],[-2.6,2.6]].forEach(function(k){
      add3(BAG.logam,boxG(0.5,26,0.5),q[0]+k[0],q[1]+k[1],b+13,0);
    });
    [9,17,23].forEach(function(z,i){
      add3(BAG.logam,boxG(14-i*3,0.5,0.5),q[0],q[1],b+z,0);
      add3(BAG.logam,boxG(5.6,0.45,0.45),q[0],q[1],b+z+1.6,Math.PI/2);
    });
  });
}

/* ===================== KAMERA AREA UMUM =====================
   Tiang kamera dibangun dari daftar CAMS di 01_data.js, daftar yang sama
   yang dipakai peta 2D. Dengan begitu tidak ada kamera yang muncul di satu
   peta tapi hilang di peta lain, dan letaknya tidak perlu ditebak dua kali.

   Semua berdiri di ruang bersama — jalan, mulut gerbang, lorong belakang,
   area fasilitas. Tidak ada satu pun yang menghadap halaman atau jendela
   rumah, dan tinggi tiangnya (4,2–5,2 m) memang untuk melihat badan jalan.

   Di titik banjir dipasang PATOK WARNA: tiga pita pada ambang yang sama
   dengan mesin (PATOK_AMBANG). Patok ini berdiri pada datum elevasi yang
   sama dengan air, jadi bagian yang terendam benar-benar tertutup bidang
   air saat banjir berjalan — persis yang dibaca AI lewat kamera.
   ========================================================== */
function cams3(S3){
  V3.cams=[];
  CAMS.forEach(function(c){
    const b=elevAt(c.x,c.y), banjir=c.t==='banjir';
    const tg=banjir?5.2:4.3;
    const ux=Math.sin(c.ry), uy=Math.cos(c.ry);        /* arah hadap */
    /* tiang + pondasi */
    det(DET.lampuTiang,c.x,c.y,b+tg/2,1.15,tg,1.15,0);
    add3(BAG.lis,cylG(0.26,0.3,0.3,10),c.x,c.y,b+0.15,0);
    /* lengan menjulur ke arah pandang, kamera di ujungnya */
    const lx=c.x+ux*0.45, ly=c.y+uy*0.45;
    add3(BAG.logam,boxG(0.9,0.08,0.08),lx,ly,b+tg-0.12,c.ry+Math.PI/2);
    det(DET.cctv,c.x+ux*0.88,c.y+uy*0.88,b+tg-0.22,1.6,1.6,1.6,c.ry);
    /* kotak panel di batang tiang: tiap kamera jalan punya ini */
    add3(BAG.plastik,boxG(0.34,0.46,0.22),c.x-ux*0.24,c.y-uy*0.24,b+1.5,c.ry);
    /* papan penanda area berkamera — keterangan untuk warga, bukan hiasan */
    add3(BAG.papan,boxG(0.5,0.34,0.05),c.x+ux*0.02,c.y+uy*0.02,b+2.35,c.ry);
    /* jangkauan untuk lapisan pantau: kamera banjir melihat lebih jauh
       karena memang mengamati badan jalan, bukan satu simpang */
    V3.cams.push([c.x,c.y,c.ry,banjir?16:11]);

    if(!banjir)return;
    /* --- Patok warna. Dibuat setinggi 1,7 m dan selebar 32 cm dengan
           sengaja: ukuran patok sungguhan memang mencolok, dan di sini ia
           harus terbaca dari kamera pengawas MAUPUN dari layar juri.
           Pitanya berdiri pada datum elevasi yang sama dengan bidang air,
           jadi yang tenggelam benar-benar tertutup air. --- */
    const px=c.x-ux*0.4-uy*1.5, py=c.y-uy*0.4+ux*1.5;
    const pita=[[0,PATOK_AMBANG[0],'patok0'],[PATOK_AMBANG[0],PATOK_AMBANG[1],'patok1'],
                [PATOK_AMBANG[1],1.7,'patok2']];
    pita.forEach(function(q){
      const h2=q[1]-q[0];
      add3(BAG[q[2]],boxG(0.32,h2,0.32),px,py,q[0]+h2/2,0);
    });
    /* garis skala putih tiap 20 cm supaya tinggi air bisa dibaca, bukan
       cuma warnanya */
    for(let z=0.2;z<1.7;z+=0.2)
      add3(BAG.lis,boxG(0.345,0.03,0.345),px,py,z,0);
    add3(BAG.lis,boxG(0.5,0.1,0.5),px,py,1.76,0);
    add3(BAG.lis,cylG(0.38,0.44,0.26,8),px,py,elevAt(px,py)+0.13,0);
    /* papan keterangan menghadap kamera */
    if(!M3.papanPatok)M3.papanPatok=new THREE.MeshStandardMaterial({
      map:tex(texPapanPatok(),1,1),roughness:0.8,side:THREE.DoubleSide});
    const pp=new THREE.Mesh(new THREE.PlaneGeometry(0.62,0.86),M3.papanPatok);
    pp.position.copy(w3(px+ux*0.19,py+uy*0.19,2.26));
    pp.rotation.y=c.ry;pp.castShadow=true;S3.add(pp);
    add3(BAG.logam,cylG(0.03,0.03,0.6,6),px,py,2.0,0);
    /* bercak lumpur: titik terendah memang paling sering tergenang */
    det(DET.bercak,c.x,c.y,b+0.05,5.0,1,4.0,0);
  });

  /* --- sensor tinggi air di saluran barat. Penentu utama keputusan banjir
         tetap sensor ini; kamera hanya membantu menjelaskan. Wujudnya kotak
         ultrasonik yang menggantung di atas saluran. --- */
  [42,102].forEach(function(y){
    const sx=(SALURAN.x0+SALURAN.x1)/2, b=elevAt(SALURAN.x1+1,y);
    add3(BAG.logam,cylG(0.07,0.09,2.6,8),SALURAN.x1+0.6,y,b+1.3,0);
    add3(BAG.logam,boxG(2.0,0.08,0.08),(sx+SALURAN.x1+0.6)/2,y,b+2.5,0);
    add3(BAG.plastik,boxG(0.3,0.26,0.34),sx,y,b+2.3,0);
    add3(BAG.plastik,boxG(0.26,0.4,0.2),SALURAN.x1+0.6,y,b+1.1,0);
  });
}

/* ============================================================
   7b. KELENGKAPAN CLUSTER
   Hal-hal yang selalu ada di perumahan sungguhan dan paling cepat
   dirindukan mata kalau tidak ada: saluran air bertutup di tepi jalan,
   cermin tikungan, papan blok, gardu listrik, tempat sampah bersama,
   mobil parkir di pinggir jalan, dan penghijauan sepanjang trotoar.
   Semuanya hiasan — tidak satu pun membaca atau mengubah keadaan simulasi.
   ============================================================ */
function extra3(S3){
  const r=rnd3(hash3('kelengkapan'));
  const BR=boulRange(), bA=BR[0], bB=BR[1];

  /* --- saluran air bertutup di kedua sisi jalan + boulevard.
         Tutupnya instance, bibirnya geometri gabungan. --- */
  ROADS.forEach(function(y){
    [-1,1].forEach(function(sg){
      const gy=y+sg*5.7;
      for(let x=0.6;x<120;x+=1.25)if(x<mulutX(y)[0]-0.6||x>mulutX(y)[1]+0.6)det(DET.tutupGot,x,gy,elevAt(x,gy)+0.13,1,1,1,0);
      deretX(xLuarSimpang(0,120,y),10,function(cx,l){
        add3(BAG.lis,boxG(l,0.18,0.1),cx,gy-0.36,elevAt(cx,gy)+0.13,0);
        add3(BAG.lis,boxG(l,0.18,0.1),cx,gy+0.36,elevAt(cx,gy)+0.13,0);
      });
    });
  });
  [55.7,64.3].forEach(function(x){
    for(let y=Math.min(bA,bB)+2;y<Math.max(bA,bB)-2;y+=1.25){
      /* saluran tepi boulevard berhenti di bundaran: tutup got melintang di
         tengah jalur putar tidak masuk akal, dan terlihat jelas dari atas */
      if(ROADS.some(function(r){return Math.abs(y-r)<lebarSimpang(r);}))continue;   /* tidak melintasi jalan utama / bundaran */   /* tidak melintasi jalan utama */
      det(DET.tutupGot,x,y,elevAt(x,y)+0.13,1,1,1,Math.PI/2);
    }
  });

  /* --- cermin tikungan di empat mulut boulevard --- */
  ROADS.forEach(function(ry){
    [[53.2,-5.8],[66.8,-5.8],[53.2,5.8],[66.8,5.8]].forEach(function(q){
      const yy=ry+q[1];
      det(DET.cermin,q[0],yy,elevAt(q[0],yy),1,1,1,q[1]<0?0:Math.PI);
    });
  });

  /* --- papan penunjuk blok di mulut tiap deret --- */
  ROWS.forEach(function(R){
    const y=R.face==='S'?R.cy+10.5:R.cy-11;
    [[51.0,Math.PI/2],[69.0,-Math.PI/2]].forEach(function(q){
      det(DET.papanBlok,q[0],y,elevAt(q[0],y),1,1,1,q[1]);
    });
  });

  /* --- gardu listrik: kotak beton berpagar di pelataran gerbang.
         Dulu di tepi jalan pada x=46,5 — sekarang di situ ada kavling. --- */
  const gx=78,gy2=gy(11.6),gb=elevAt(gx,gy2);
  S3.add(patch3(gx-2.0,gy2-1.6,gx+2.0,gy2+1.6,M3.paving,0.07,2));
  add3(BAG.w5,boxG(2.4,2.5,1.8),gx,gy2,gb+1.3,0);
  add3(BAG.lis,boxG(2.9,0.2,2.3),gx,gy2,gb+2.65,0);
  add3(BAG.bingkai,boxG(1.1,1.5,0.08),gx,gy2-0.92,gb+1.1,0);
  add3(BAG.merah,boxG(0.4,0.5,0.04),gx+0.8,gy2-0.93,gb+2.0,0);   /* plakat bahaya */
  for(let x=-2.0;x<=2.0;x+=0.8)det(DET.bolder,gx+x,gy2+1.7,gb+0.5,0.7,1,0.7,0);
  add3(BAG.logam,boxG(4.0,0.05,0.05),gx,gy2+1.7,gb+0.95,0);

  /* --- tempat sampah bersama berkanopi, dekat gerbang --- */
  const tx=71.5,ty=gy(8.5),tb=elevAt(tx,ty);
  S3.add(patch3(tx-1.8,ty-1.5,tx+1.8,ty+1.5,M3.paving,0.07,2));
  [[-1.5,-1.1],[1.5,-1.1],[-1.5,1.1],[1.5,1.1]].forEach(function(q){
    add3(BAG.logam,cylG(0.06,0.07,2.1,6),tx+q[0],ty+q[1],tb+1.05,0);
  });
  const kan=add3(BAG.tenda,new THREE.PlaneGeometry(3.6,2.8),tx,ty,tb+2.2,0);
  kan.m.multiply(m4().makeRotationX(-Math.PI/2));
  [-1.0,0,1.0].forEach(function(o){det(DET.tong,tx+o,ty,tb+0.4,1.15,1.15,1.15,0);});
  add3(BAG.w1,boxG(3.4,0.9,0.15),tx,ty+1.35,tb+0.45,0);

  /* --- mobil parkir di pinggir jalan: jalan kosong melompong terbaca
         sebagai denah, bukan perumahan yang dihuni --- */
  [[18,ROADS[0]+3.4,Math.PI],[86,ROADS[0]+3.4,Math.PI],[30,ROADS[1]+3.4,Math.PI],
   [74,ROADS[1]-3.4,0],[97,ROADS[1]+3.4,Math.PI],[10,ROADS[1]-3.4,0],[44,ROADS[2]-3.4,0],[88,ROADS[2]-3.4,0]].forEach(function(q){
    det(DET.mobil,q[0],q[1],elevAt(q[0],q[1])+0.56,1,1,1,q[2]+Math.PI/2);
    det(DET.tambal,q[0],q[1],elevAt(q[0],q[1])+0.08,3.2,1,2.0,0);
  });
  /* (motor yang dulu diparkir di badan boulevard dihapus: itu jalur mobil) */

  /* --- Penghijauan trotoar. Pohon peneduhnya sekarang datang dari TREES
         (dipakai bersama peta 2D), jadi di sini tinggal semak rendah di
         sela-selanya supaya trotoar tidak jadi jalur beton telanjang. --- */
  ROADS.forEach(function(y){
    [-1,1].forEach(function(sg){
      const py=y+sg*6.1;
      for(let x=4;x<118;x+=4.15){
        if(x>50&&x<70)continue;                       /* mulut boulevard dibiarkan lapang */
        if(((x-9)%16.6+16.6)%16.6<2.6)continue;       /* sisakan tempat untuk pohon TREES */
        det(DET.semak,x,py,elevAt(x,py)+0.32,0.62+r()*0.3,0.8,0.62+r()*0.3,0);
      }
    });
  });

  /* --- Parkir tamu di pelataran gerbang. Pelataran y=0..16 adalah lahan di
         belakang blok B dan dulu kosong sama sekali; di cluster sungguhan
         justru di situ tamu memarkir kendaraan, karena di dalam deret tidak
         ada tempat. --- */
  /* Jalan masuk parkir. Tanpa ini petak parkirnya berdiri di tengah rumput
     tanpa satu pun jalan menuju ke sana — mobilnya sampai ke situ dengan
     cara apa? Jalurnya menyambung ke mulut barat bundaran, jadi parkir tamu
     memang jadi satu lengan dari bundaran. */
  S3.add(patch3(44,gy(11.0),56.5,gy(6.0),M3.aspal,0.06,6));
  for(let x=46;x<55;x+=3)
    add3(BAG.lis,boxG(1.6,0.03,0.14),x,gy(8.5),elevAt(x,gy(8.5))+0.1,0);
  S3.add(pgy(5,4.6,44,11.4,M3.aspal,0.06,16));
  for(let x=7.5;x<43;x+=2.6)
    add3(BAG.lis,boxG(0.12,0.03,5.4),x,gy(8),elevAt(x,gy(8))+0.1,0);     /* marka petak */
  add3(BAG.lis,boxG(39,0.03,0.14),24.5,gy(4.8),elevAt(24.5,gy(4.8))+0.1,0);
  [9,14.2,22,32.4,40].forEach(function(x,i){
    det(DET.mobil,x,gy(8.6),elevAt(x,gy(8.6))+0.56,1,1,1,0);
    if(i%2)det(DET.tambal,x,gy(8.6),elevAt(x,gy(8.6))+0.08,3.0,1,2.0,0);
  });
  for(let x=6;x<44;x+=5)motorAt(x,gy(12.6),elevAt(x,gy(12.6)),0);
  det(DET.rambu,4.4,gy(8),elevAt(4.4,gy(8)),1,1,1,Math.PI/2);
  det(DET.lampuTaman,24.5,gy(3.8),elevAt(24.5,gy(3.8)),1,1,1,0);
  det(DET.lampuTamanKepala,24.5,gy(3.8),elevAt(24.5,gy(3.8))+1.02,1,1,1,0);
  /* pot besar berselang di trotoar boulevard */
  for(let y=Math.min(bA,bB)+4;y<Math.max(bA,bB)-4;y+=9){
    if(ROADS.some(function(r){return Math.abs(y-r)<lebarSimpang(r)+0.8;}))continue;   /* bukan di badan jalan / zebra cross */
    [53.4,65.9].forEach(function(x){
      const b2=elevAt(x,y);
      det(DET.potB,x,y,b2+0.4,0.85,0.85,0.85,0);
      det(DET.potBDaun,x,y,b2+0.9,0.85,0.85,0.85,0);
    });
  }

  /* --- warga di jalur jogging & taman: cluster hidup, bukan maket --- */
  [[101.5,103.5],[101.5,87.1],[110,79.7],[117.4,92.5],[117.4,107.2],[106,79.7]].forEach(function(q){
    orangAt(q[0],q[1],elevAt(q[0],q[1]),Math.atan2(CL.cx-q[0],CL.cy-q[1]));
  });
  [[105,77.1],[113,119.3]].forEach(function(q){
    det(DET.sepeda,q[0],q[1],elevAt(q[0],q[1]),1,1,1,Math.PI/2);
  });
  /* lampu taman menyusuri jalur jogging */
  for(let y=JOG[0][1]+4;y<JOG[2][1];y+=10){
    [JOG[0][0]-1.2,JOG[1][0]+1.2].forEach(function(x){
      det(DET.lampuTaman,x,y,elevAt(x,y),1,1,1,0);
      det(DET.lampuTamanKepala,x,y,elevAt(x,y)+1.02,1,1,1,0);
    });
  }
}
function pgy(x0,d0,x1,d1,mat,off,seg){
  const r=gyr(d0,d1);
  return patch3(x0,r[0],x1,r[1],mat,off,seg);
}
/* ===================== BUNDARAN BESAR & TUGU =====================
   Di perempatan boulevard × jalan utama terdekat dari gerbang (BUNDAR di
   01_data.js), menggantikan bundaran kecil di pelataran gerbang. Cincin aspal
   berjari-jari 8,2 m, pulau rumput 4,0 m dengan tugu rumah di tengahnya, dan
   cincin trotoar di keempat sudut. Arah putar searah jarum jam (lalu lintas
   kiri). Pejalan kaki tidak masuk cincin: mereka menyeberang di zebra cross
   lengan boulevard & di luar cincin (03_scenarios_plus.js).
   ================================================================= */
/* mesh tunggal untuk bidang tanah melengkung (cincin trotoar, pulau, papan reklame) */
function mesh3(g,mat,bayangan){const m=new THREE.Mesh(g,mat);m.receiveShadow=true;if(bayangan)m.castShadow=true;return m;}
function bundaran3(S3){
  const B=BUNDAR,cx=B.x,cy=B.y,b=elevAt(cx,cy);
  /* cincin aspal */
  const jal=new THREE.CircleGeometry(B.rLuar,56);jal.rotateX(-Math.PI/2);
  const m=new THREE.Mesh(jal,M3.aspal);m.position.copy(w3(cx,cy,b+0.075));m.receiveShadow=true;S3.add(m);
  /* cincin trotoar di keempat sudut, di antara lengan jalan (lengan selebar 10 m) */
  const lengan=Math.asin(5.0/B.rLuar),sudut=[];
  for(let k=0;k<4;k++){
    const a0=k*Math.PI/2+lengan,len=Math.PI/2-2*lengan;
    const g=new THREE.RingGeometry(B.rLuar,B.rLuar+1.35,10,1,a0,len);g.rotateX(-Math.PI/2);
    /* RingGeometry di bidang XY; setelah rotateX(-90°) sudutnya terbalik terhadap sumbu z */
    g.scale(1,1,-1);g.translate(cx-CL.cx,b+0.17,cy-CL.cy);sudut.push({g:g,m:m4()});
    for(let t=0;t<=6;t++){const a=a0+len*t/6;
      add3(BAG.lis,boxG(0.5,0.2,0.18),cx+Math.cos(a)*(B.rLuar+0.05),cy+Math.sin(a)*(B.rLuar+0.05),b+0.14,-a+Math.PI/2);}
  }
  const gs=mergeGeos(sudut);if(gs)S3.add(mesh3(gs,M3.trotoar));
  /* pulau: rumput + kanstin */
  const pul=new THREE.CircleGeometry(B.rPulau,48);pul.rotateX(-Math.PI/2);pul.translate(cx-CL.cx,b+0.24,cy-CL.cy);
  S3.add(mesh3(pul,M3.rumput));
  for(let i=0;i<44;i++){
    const a=i/44*Math.PI*2,px=cx+Math.cos(a)*B.rPulau,py=cy+Math.sin(a)*B.rPulau;
    add3(BAG.lis,boxG(0.6,0.32,0.26),px,py,elevAt(px,py)+0.16,-a);
  }
  /* kolam dangkal mengelilingi alas tugu */
  const kolam=new THREE.Mesh(new THREE.CylinderGeometry(2.4,2.4,0.34,32),M3.air);
  kolam.position.copy(w3(cx,cy,b+0.38));S3.add(kolam);
  for(let i=0;i<28;i++){
    const a=i/28*Math.PI*2,px=cx+Math.cos(a)*2.52,py=cy+Math.sin(a)*2.52;
    add3(BAG.lis,boxG(0.6,0.46,0.22),px,py,b+0.42,-a);
  }
  /* Tugu: bentuk rumah abstrak (bukan patung orang: data produk ini fiktif). */
  add3(BAG.lis,boxG(3.0,0.5,3.0),cx,cy,b+0.72,Math.PI/4);
  add3(BAG.lis,boxG(2.2,0.42,2.2),cx,cy,b+1.18,Math.PI/4);
  add3(BAG.bata,boxG(1.5,0.5,1.5),cx,cy,b+1.6,Math.PI/4);
  add3(BAG.lis,cylG(0.52,0.66,4.6,6),cx,cy,b+4.15,0);
  add3(BAG.lis,boxG(1.25,0.3,1.25),cx,cy,b+6.6,Math.PI/4);
  const puncak=new THREE.Mesh(hipRoofGeo(1.9,1.9,1.5,0.95),M3.kubah);
  puncak.position.copy(w3(cx,cy,b+6.75));puncak.castShadow=true;S3.add(puncak);
  add3(BAG.logam,cylG(0.07,0.07,0.9,6),cx,cy,b+8.6,0);
  add3(BAG.lis,new THREE.SphereGeometry(0.22,10,8),cx,cy,b+9.1,0);
  /* semak & lampu sorot di pulau */
  [0,Math.PI/2,Math.PI,-Math.PI/2].forEach(function(a){
    const px=cx+Math.cos(a+Math.PI/4)*3.2,py=cy+Math.sin(a+Math.PI/4)*3.2;
    det(DET.lampuTaman,px,py,b+0.3,0.8,0.8,0.8,0);
    det(DET.lampuTamanKepala,px,py,b+1.2,0.9,0.9,0.9,0);
  });
  for(let i=0;i<18;i++){
    const a=i/18*Math.PI*2,px=cx+Math.cos(a)*3.35,py=cy+Math.sin(a)*3.35;
    if(i%4===2)continue;
    det(DET.semak,px,py,elevAt(px,py)+0.55,0.6,0.7,0.6,0);
  }
  /* marka lajur melingkar putus-putus + rambu wajib memutar menghadap tiap lengan */
  const rM=(B.rPulau+B.rLuar)/2;
  for(let i=0;i<56;i++){
    if(i%2)continue;
    const a=i/56*Math.PI*2,px=cx+Math.cos(a)*rM,py=cy+Math.sin(a)*rM;
    add3(BAG.lis,boxG(0.62,0.03,0.12),px,py,elevAt(px,py)+0.12,-a+Math.PI/2);
  }
  [0,Math.PI/2,Math.PI,-Math.PI/2].forEach(function(a){
    const px=cx+Math.cos(a)*(B.rPulau-0.35),py=cy+Math.sin(a)*(B.rPulau-0.35);
    det(DET.rambu,px,py,elevAt(px,py)+0.2,1,1,1,Math.PI/2-a);
  });
}
/* ===================== PAPAN REKLAME =====================
   Di tepi belakang titik kumpul (antara TK dan tembok utara), menghadap jalan
   umum dan juga ke dalam (dua muka). Isinya logo resmi BTN Housingpreneur
   Batch 3 (media/logo/btn-housingpreneur-batch3.png, dari pemilik proyek) —
   satu-satunya berkas gambar yang dipakai peta 3D; tekstur lain tetap digambar
   ke kanvas saat runtime.
   ======================================================== */
function reklame3(S3){
  /* rasio papan = rasio logo resmi (1200 × 630) supaya logo tidak terpotong / gepeng */
  const x=(TK.x0+TK.x1)/2, y=TK.y1+1.6, b=elevAt(x,y), W=11.4, Hp=6.0, tiang=4.4;
  const kv=document.createElement('canvas');kv.width=1200;kv.height=630;const g=kv.getContext('2d');
  /* latar biru logo, terlihat sebentar selama berkas logo dimuat */
  g.fillStyle='rgb(11,63,191)';g.fillRect(0,0,1200,630);
  const tex=new THREE.CanvasTexture(kv);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
  const logo=new Image();
  logo.onload=function(){
    g.drawImage(logo,0,0,1200,630);
    g.fillStyle='rgba(255,255,255,.6)';g.font='500 22px Inter, system-ui, sans-serif';g.textAlign='right';
    g.fillText('Griya Aksa · simulasi',1170,606);
    tex.needsUpdate=true;
  };
  logo.src='media/logo/btn-housingpreneur-batch3.png';
  const muka=new THREE.MeshStandardMaterial({map:tex,roughness:0.55,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:0.22});
  const bingkai=M3.logam;
  const papan=mesh3(new THREE.BoxGeometry(W,Hp,0.28),[bingkai,bingkai,bingkai,bingkai,muka,muka],true);
  papan.position.copy(w3(x,y,b+tiang+Hp/2));S3.add(papan);
  /* rangka: dua tiang baja, balok bawah, lampu sorot di atas */
  [-W*0.3,W*0.3].forEach(function(dx){
    add3(BAG.logam,cylG(0.2,0.26,tiang+0.4,10),x+dx,y,b+(tiang+0.4)/2,0);
    add3(BAG.lis,boxG(1.2,0.5,1.2),x+dx,y,b+0.25,0);
  });
  add3(BAG.logam,boxG(W+0.3,0.22,0.6),x,y,b+tiang-0.05,0);
  for(let k=-2;k<=2;k++)[-1,1].forEach(function(sg){
    add3(BAG.logam,boxG(0.08,0.55,0.08),x+k*2.4,y+sg*0.55,b+tiang+Hp+0.2,0);
    add3(BAG.logam,boxG(0.42,0.16,0.22),x+k*2.4,y+sg*0.75,b+tiang+Hp+0.45,0);
  });
}
/* ===================== PAPAN REKLAME BELAKANG =====================
   Papan besar di sawah di luar SUDUT BARAT DAYA cluster, diputar serong
   menghadap posisi kamera peta bawaan (orbit dari utara-timur), jadi
   terbaca dari pandangan pertama tanpa tertutup rumah. Isinya identitas Griya Aksa: tanda &
   nama, tagline, dan deretan logo teknologi yang benar-benar dipakai (SVG Simple
   Icons yang sama dengan landing page, diwarnai putih saat digambar).
   ================================================================= */
function reklameBelakang3(S3){
  const x=-32, y=-28, b=elevAt(Math.max(0,x),Math.max(0,y)), W=66, Hp=26.4, tiang=11, CW=2200, CH=880;
  /* arah hadap: ke posisi datar kamera orbit bawaan (th = 0,12π dari pusat cluster) */
  const th=V3.orbit.tht, kx=CL.cx+150*Math.sin(th), ky=CL.cy+150*Math.cos(th);
  const al=Math.atan2(kx-x,ky-y), ux=Math.cos(al), uy=-Math.sin(al);   /* u = arah lebar papan */
  const kv=document.createElement('canvas');kv.width=CW;kv.height=CH;const g=kv.getContext('2d');
  const tex=new THREE.CanvasTexture(kv);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
  const STACK=[['YOLO26',null],['ONNX Runtime','onnx'],['WebGPU','webgpu'],['WebAssembly','webassembly'],['JavaScript','javascript'],
               ['Node.js','nodedotjs'],['Three.js','threedotjs'],['Astra','openai'],['Vercel','vercel'],['GitLab','gitlab']];
  const img={};
  const DISP='"Instrument Sans", Inter, system-ui, sans-serif', SANS='Inter, system-ui, sans-serif';
  /* logo hitam Simple Icons → putih: gambar ke kanvas kecil lalu isi putih "source-in" */
  const putih=function(im,s){const c=document.createElement('canvas');c.width=c.height=s;const x2=c.getContext('2d');
    x2.drawImage(im,0,0,s,s);x2.globalCompositeOperation='source-in';x2.fillStyle='#F2F2EE';x2.fillRect(0,0,s,s);return c;};
  function gambar(){
    const gr=g.createLinearGradient(0,0,CW,CH);gr.addColorStop(0,'#111113');gr.addColorStop(1,'#23232A');
    g.fillStyle=gr;g.fillRect(0,0,CW,CH);
    g.strokeStyle='rgba(255,255,255,.16)';g.lineWidth=4;g.strokeRect(30,30,CW-60,CH-60);
    /* tanda Griya Aksa: kotak putih berujung tumpul + rumah bergaris */
    const mx=120,my=110,ms=250;
    g.fillStyle='#F2F2EE';g.beginPath();g.roundRect(mx,my,ms,ms,30);g.fill();
    g.strokeStyle='#111113';g.lineWidth=17;g.lineCap='round';g.lineJoin='round';
    g.beginPath();g.moveTo(mx+ms*0.25,my+ms*0.52);g.lineTo(mx+ms*0.5,my+ms*0.29);g.lineTo(mx+ms*0.75,my+ms*0.5);g.stroke();
    g.beginPath();g.moveTo(mx+ms*0.32,my+ms*0.48);g.lineTo(mx+ms*0.32,my+ms*0.74);g.lineTo(mx+ms*0.68,my+ms*0.74);g.lineTo(mx+ms*0.68,my+ms*0.48);g.stroke();
    g.fillStyle='#111113';g.beginPath();g.arc(mx+ms*0.5,my+ms*0.61,ms*0.06,0,Math.PI*2);g.fill();
    g.textAlign='left';g.textBaseline='alphabetic';
    g.fillStyle='#F2F2EE';g.font='600 196px '+DISP;g.fillText('Griya Aksa',mx+ms+60,my+175);
    g.fillStyle='rgba(242,242,238,.55)';g.font='600 44px '+SANS;
    if(g.letterSpacing!==undefined)g.letterSpacing='10px';g.fillText('CLUSTER COMMAND CENTRE',mx+ms+66,my+246);if(g.letterSpacing!==undefined)g.letterSpacing='0px';
    /* tagline */
    g.fillStyle='#E9B872';g.font='500 92px '+DISP;g.fillText('Security • AI • Smart Neighborhood',120,540);
    g.fillStyle='rgba(255,255,255,.16)';g.fillRect(120,600,CW-240,3);
    /* deretan teknologi */
    g.fillStyle='rgba(242,242,238,.5)';g.font='600 30px '+SANS;
    if(g.letterSpacing!==undefined)g.letterSpacing='6px';g.fillText('BUILT WITH',120,660);if(g.letterSpacing!==undefined)g.letterSpacing='0px';
    const step=(CW-240)/STACK.length;
    STACK.forEach(function(t,k){
      const cx=120+step*k+step/2,ly=690,ls=88;
      if(t[1]&&img[t[1]])g.drawImage(img[t[1]],cx-ls/2,ly,ls,ls);
      else{g.strokeStyle='rgba(242,242,238,.8)';g.lineWidth=3;g.beginPath();g.roundRect(cx-ls/2-12,ly+8,ls+24,ls-16,10);g.stroke();
        g.fillStyle='#F2F2EE';g.font='700 26px '+SANS;g.textAlign='center';g.fillText(t[0]==='YOLO26'?'YOLO':'AI',cx,ly+ls/2+9);}
      g.fillStyle='rgba(242,242,238,.85)';g.font='500 30px '+SANS;g.textAlign='center';g.fillText(t[0],cx,ly+ls+46);
    });
    g.textAlign='right';g.fillStyle='rgba(242,242,238,.4)';g.font='500 26px '+SANS;g.fillText('SIMULASI · DATA FIKTIF',CW-70,92);
    tex.needsUpdate=true;
  }
  gambar();
  STACK.forEach(function(t){if(!t[1])return;const im=new Image();im.onload=function(){img[t[1]]=putih(im,176);gambar();};im.src='media/logo/'+t[1]+'.svg';});
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(gambar);
  const muka=new THREE.MeshStandardMaterial({map:tex,roughness:0.6,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:0.2});
  const papan=mesh3(new THREE.BoxGeometry(W,Hp,0.4),[M3.logam,M3.logam,M3.logam,M3.logam,muka,muka],true);
  papan.position.copy(w3(x,y,b+tiang+Hp/2));papan.rotation.y=al;S3.add(papan);
  /* rangka: empat kaki baja berpondasi, balok bawah, lampu sorot — ikut diputar */
  const di=function(d,n){return [x+ux*d+Math.sin(al)*(n||0),y+uy*d+Math.cos(al)*(n||0)];};
  [-W*0.38,-W*0.13,W*0.13,W*0.38].forEach(function(dx){
    const p=di(dx);
    add3(BAG.logam,cylG(0.75,0.9,tiang+0.6,10),p[0],p[1],b+(tiang+0.6)/2,al);
    add3(BAG.lis,boxG(2.6,0.9,2.6),p[0],p[1],b+0.45,al);
  });
  {const p=di(0);add3(BAG.logam,boxG(W+0.5,0.34,1.0),p[0],p[1],b+tiang-0.05,al);}
  for(let k=-9;k<=9;k++)[-1,1].forEach(function(sg){
    const p1=di(k*3.5,sg*0.8),p2=di(k*3.5,sg*1.1);
    add3(BAG.logam,boxG(0.12,0.8,0.12),p1[0],p1[1],b+tiang+Hp+0.3,al);
    add3(BAG.logam,boxG(0.6,0.2,0.3),p2[0],p2[1],b+tiang+Hp+0.65,al);
  });
}
/* Titik-titik busur di cincin bundaran, dari sudut a0 ke a1 (radian; searah
   jarum jam = sudut menurun). Dipakai mobil gerbang & kendaraan lewat. */
function busurBundar(a0,a1,r){
  const R=r||BUNDAR.rJalur,n=Math.max(3,Math.ceil(Math.abs(a1-a0)/(Math.PI/18))),p=[];
  for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n;p.push([BUNDAR.x+Math.cos(a)*R,BUNDAR.y+Math.sin(a)*R]);}
  return p;
}
/* ===================== GERBANG CLUSTER =====================
   Gerbang adalah pusat cerita produk ini: palang MENAHAN kendaraan keluar
   saat Siaga 2, dan menahan keduanya saat terkunci. Karena itu animasinya
   dibuat membaca S.gate, bukan berjalan sendiri — yang terlihat di panggung
   memang aturan yang sedang berlaku.
     terbuka  → kedua palang melayani kendaraan seperti biasa
     ditahan  → palang KELUAR tetap turun, mobil mengantre; masuk tetap boleh
     terkunci → kedua palang turun, tidak ada yang lewat

   Semua koordinat di sini adalah JARAK MASUK dari garis gerbang, diubah ke
   koordinat dunia oleh gy(). Gerbang pindah = satu konstanta berubah.
   ========================================================== */
function mobil3(warna){
  const g=new THREE.Group();
  const b=new THREE.Mesh(boxG(1.85,0.66,4.3),mat3(warna,0.3,{metalness:0.6}));
  b.position.y=0.55;b.castShadow=true;g.add(b);
  const c=new THREE.Mesh(boxG(1.6,0.56,2.0),mat3(0x1A1F29,0.12,{metalness:0.5}));
  c.position.set(0,1.1,-0.2);g.add(c);
  [[-0.85,1.5],[0.85,1.5],[-0.85,-1.5],[0.85,-1.5]].forEach(function(q){
    const w=new THREE.Mesh(cylG(0.3,0.3,0.18,12),M3.karet);
    w.position.set(q[0],0.3,q[1]);w.rotation.z=Math.PI/2;g.add(w);
  });
  return g;
}
function palang3(px,b,arah){
  /* Group diputar pada porosnya; lengan digeser setengah panjang supaya
     ujungnya yang terangkat, bukan tengahnya. */
  const g=new THREE.Group();
  g.position.copy(w3(px,gy(0),b+1.05));
  const L=4.6;
  const arm=new THREE.Mesh(boxG(L,0.16,0.16),M3.palang);
  arm.position.x=arah*L/2;arm.castShadow=true;g.add(arm);
  const tiang=new THREE.Mesh(cylG(0.13,0.15,1.1,10),M3.logam);
  tiang.position.y=-0.5;g.add(tiang);
  const box=new THREE.Mesh(boxG(0.42,0.6,0.42),mat3(0xD9D9DC,0.5,{metalness:0.3}));
  box.position.y=-0.15;box.castShadow=true;g.add(box);
  return {grp:g,arm:arm,arah:arah,buka:0};
}
/* Jalur kendaraan sebagai POLILINE, bukan satu sumbu y yang naik-turun.
   Versi lama memindahkan mobil hanya pada sumbu y, jadi begitu ada bundaran
   mobilnya menembus tugu. Sekarang tiap jalur punya titik-titiknya sendiri,
   termasuk busur mengelilingi bundaran, dan mobil berjalan menurut panjang
   lintasan. Arah putarnya searah jarum jam, mengikuti lalu lintas kiri. */
function jalurGerbang(masuk){
  /* Mobil masuk turun di lajur timur boulevard (x = 60 + 2,76), memutari bundaran
     besar searah jarum jam, lalu keluar ke jalan utama arah timur. Mobil keluar
     datang dari barat di lajur utara jalan utama, memutar, lalu naik di lajur
     barat boulevard (x = 60 − 2,76) ke gerbang. */
  const R=BUNDAR.rJalur,lb=2.76,lj=2.6,cy=BUNDAR.y;
  const pts=[];let henti=0;
  const tambah=function(arr){arr.forEach(function(q){pts.push(q);});};
  if(masuk){
    const xl=BUNDAR.x+lb,ya=cy+Math.sqrt(R*R-lb*lb);
    tambah([[xl,gy(-30)],[xl,gy(-3.9)]]);henti=1;
    tambah(busurBundar(Math.atan2(ya-cy,lb),Math.asin(lj/R)));
    tambah([[96,cy+lj]]);
  }else{
    const xl=BUNDAR.x-lb,ya=cy+Math.sqrt(R*R-lb*lb);
    tambah([[22,cy+lj]]);
    tambah(busurBundar(Math.PI-Math.asin(lj/R),Math.atan2(ya-cy,-lb)));
    tambah([[xl,gy(3.9)]]);henti=pts.length-1;
    tambah([[xl,gy(-30)]]);
  }
  const cum=[0];
  for(let i=1;i<pts.length;i++)
    cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  return {pts:pts,cum:cum,total:cum[cum.length-1],henti:cum[henti]};
}
function gate3(S3){
  const b=elevAt(60,gy(0));
  /* --- gapura: dua pilar besar + balok lintang + papan nama --- */
  [53.6,66.4].forEach(function(x){
    add3(BAG.bata,boxG(2.1,5.8,2.1),x,gy(0),b+2.9,0);
    add3(BAG.lis,boxG(2.7,0.32,2.7),x,gy(0),b+5.96,0);
    add3(BAG.lis,boxG(1.6,0.55,1.6),x,gy(0),b+6.4,0);
    add3(BAG.bata,boxG(0.75,0.75,0.75),x,gy(0),b+6.9,0);
  });
  add3(BAG.lis,boxG(15.0,1.15,1.2),60,gy(0),b+5.55,0);
  add3(BAG.papan,boxG(9.4,1.45,0.3),60,gy(0),b+5.56,0.0);
  add3(BAG.lis,boxG(15.0,0.34,1.6),60,gy(0),b+6.25,0);

  /* --- pulau pemisah jalur masuk & keluar, dari gerbang sampai bundaran --- */
  S3.add(pgy(59.2,-3.2,60.8,3.6,M3.trotoar,0.18,4));
  for(let d=-3.0;d<3.4;d+=1.6)
    add3(BAG.lis,boxG(1.7,0.2,1.6),60,gy(d+0.8),elevAt(60,gy(d+0.8))+0.2,0);
  det(DET.semak,60,gy(2.4),b+0.42,0.65,0.8,0.65,0);
  det(DET.semak,60,gy(0.8),b+0.42,0.65,0.8,0.65,0);

  /* --- jalan umum di depan gerbang: tanpa ini gapura berdiri di tengah
         rumput dan tidak terbaca sebagai pintu masuk perumahan --- */
  S3.add(pgy(-24,-23,144,-13,M3.aspal,0.06,30));
  /* Trotoar & kanstin sisi cluster TERPUTUS di mulut gerbang (x 50,5..69,5):
     dulu menerus, jadi ada trotoar melintang di tengah jalan masuk. */
  [-13,-23].forEach(function(d){
    const segs=d<-20?[[-24,144]]:[[-24,50.5],[69.5,144]];
    segs.forEach(function(q){
      deretX([q],12,function(cx,l){add3(BAG.lis,boxG(l,0.2,0.18),cx,gy(d+(d<-20?-0.05:0.05)),elevAt(cx,gy(d))+0.14,0);});
      S3.add(pgy(q[0],d<-20?d-1.4:d,q[1],d<-20?d:d+1.4,M3.trotoar,0.17,Math.max(2,Math.round((q[1]-q[0])/5.6))));
    });
  });
  for(let x=-20;x<144;x+=6)
    if(x<50||x>70)add3(BAG.lis,boxG(2.4,0.03,0.16),x,gy(-18),elevAt(x,gy(-18))+0.12,0);
  /* Mulut gerbang menyambung ke jalan umum, dengan pelebaran di
     pertemuannya: belokan dari jalan kabupaten ke mulut selebar 11 m tidak
     bisa diambil mobil kalau sudutnya siku. */
  S3.add(pgy(54.4,-13,65.6,0,M3.aspal,0.06,10));
  S3.add(pgy(50.5,-15.5,69.5,-12.5,M3.aspal,0.06,8));
  S3.add(pgy(52.5,-13.5,67.5,-11.0,M3.aspal,0.06,8));
  [54.4,65.6].forEach(function(x){
    for(let d=-13;d<0;d+=6.5)
      add3(BAG.lis,boxG(0.18,0.2,6.5),x,gy(d+3.25),elevAt(x,gy(d+3.25))+0.14,0);
  });
  for(let i=0;i<5;i++){const d=-12+i*2.4;                      /* zebra cross */
    add3(BAG.lis,boxG(0.55,0.03,1.4),57.3,gy(d),elevAt(57.3,gy(d))+0.12,Math.PI/2);}

  /* --- garis berhenti: masuk di luar palang, keluar di dalam --- */
  add3(BAG.lis,boxG(3.6,0.03,0.3),62.76,gy(-3.9),b+0.12,0);
  add3(BAG.lis,boxG(3.6,0.03,0.3),57.24,gy(3.9),b+0.12,0);

  /* --- pos satpam: menghadap jalur keluar, 6,5 m di dalam gerbang --- */
  const px=67.6,py=gy(4.6),pb=elevAt(px,py);
  S3.add(patch3(px-2.4,py-2.8,px+2.4,py+2.8,M3.paving,0.06,2));
  add3(BAG.lis,boxG(4.0,0.35,4.6),px,py,pb+0.17,0);
  add3(BAG.w1,boxG(3.4,2.7,4.0),px,py,pb+1.7,0);
  add3(BAG.bingkai,boxG(0.1,1.15,2.4),px-1.75,py,pb+2.05,0);     /* jendela loket */
  add3(BAG.lis,boxG(0.5,0.12,2.6),px-2.0,py,pb+1.42,0);          /* meja loket */
  add3(BAG.bingkai,boxG(0.95,2.0,0.1),px+0.6,py+GATE.dir*2.05,pb+1.35,0); /* pintu, menghadap ke dalam */
  add3(BAG.lis,boxG(4.6,0.22,5.2),px,py,pb+3.16,0);
  const atapPos=new THREE.Mesh(hipRoofGeo(4.6,5.2,1.4,1.8),M3.atap);
  atapPos.position.copy(w3(px,py,pb+3.27));atapPos.castShadow=true;S3.add(atapPos);
  ridgeBars(BAG.bubungan,px,py,pb+3.31,4.6,5.2,1.4,1.8);
  add3(BAG.papan,boxG(1.6,0.4,0.08),px-1.76,py,pb+2.95,0);       /* papan "POS SATPAM" */
  const loket=new THREE.Mesh(new THREE.PlaneGeometry(2.3,1.1),M3.kacaNyalaV[1]);
  loket.position.copy(w3(px-1.78,py,pb+2.05));
  loket.rotation.y=-Math.PI/2;loket.visible=false;S3.add(loket);

  /* --- bolder & lampu gerbang --- */
  [56.0,58.4,61.6,64.0].forEach(function(x){det(DET.bolder,x,gy(-6.4),b+0.5,1,1,1,0);});

  /* --- palang portal: masuk (timur) & keluar (barat).
         Sisi lajurnya mengikuti lalu lintas kiri: yang MASUK bergerak ke
         arah dalam, jadi kirinya ada di sisi timur. Sebelum gerbang pindah,
         arah dalam berlawanan dan lajurnya memang bertukar — ini salah satu
         kejanggalan yang ikut diperbaiki. --- */
  const pMasuk=palang3(65.0,b,-1), pKeluar=palang3(55.0,b,1);
  S3.add(pMasuk.grp);S3.add(pKeluar.grp);

  /* --- kendaraan yang keluar-masuk + satpam penjaga --- */
  const mIn=mobil3(0xE3E5E9), mOut=mobil3(0x2F4A7A);
  S3.add(mIn);S3.add(mOut);
  const guard=person3(S3,0x1D4ED8,true);

  return {
    palang:{masuk:pMasuk,keluar:pKeluar},
    jalur:[
      {p:pMasuk, mobil:mIn,  rute:jalurGerbang(true),  s:0,  spd:6.5, fase:'jalan', jeda:0},
      {p:pKeluar,mobil:mOut, rute:jalurGerbang(false), s:0,  spd:6.0, fase:'jalan', jeda:4}
    ],
    satpam:guard, sx:px-2.6, sy:py, gerak:0, b:b, loket:loket
  };
}
/* Posisi & arah pada panjang lintasan s. */
function titikJalur(R,s){
  s=Math.max(0,Math.min(R.total,s));
  let k=1;while(k<R.cum.length-1&&R.cum[k]<s)k++;
  const f=(s-R.cum[k-1])/Math.max(0.0001,R.cum[k]-R.cum[k-1]);
  const a=R.pts[k-1],c=R.pts[k];
  return {x:a[0]+(c[0]-a[0])*f, y:a[1]+(c[1]-a[1])*f,
          yaw:Math.atan2(c[0]-a[0],c[1]-a[1])};
}
/* Satu langkah animasi gerbang. Dipanggil dari sync3(). */
function gateTick(dt){
  const G=V3.gate;if(!G||!G.jalur)return;
  const izin={1:S.gate!=='terkunci', '-1':S.gate==='terbuka'};
  let adaAntre=false;
  G.jalur.forEach(function(L,i){
    const masuk=i===0, boleh=masuk?izin[1]:izin['-1'], R=L.rute;
    const sisa=R.henti-L.s;                   /* >0 = belum sampai garis henti */
    if(L.fase==='jalan'){
      if(sisa>0.1)L.s+=L.spd*dt;
      else {L.s=R.henti;L.fase='tunggu';}
    }else if(L.fase==='tunggu'){
      if(!boleh)adaAntre=true;
      if(boleh&&L.p.buka>0.88)L.fase='lewat';
    }else if(L.fase==='lewat'){
      L.s+=L.spd*dt;
      if(L.s-R.henti>14)L.fase='pergi';
    }else{
      L.s+=L.spd*dt;
      if(L.s>=R.total){L.jeda-=dt;
        if(L.jeda<=0){L.s=0;L.fase='jalan';L.jeda=5+Math.random()*7;}}
    }
    /* palang naik hanya saat ada kendaraan dekat DAN aturan mengizinkan */
    const dekat=Math.abs(L.s-R.henti)<9&&L.fase!=='pergi';
    const target=(dekat&&boleh)?1:0;
    L.p.buka+=(target-L.p.buka)*Math.min(1,dt*3.2);
    /* Ujung lengan harus NAIK: lengan menjulur ke arah +x·arah dari poros, jadi
       putarannya searah tanda arah (dulu bertanda minus → palang membuka ke bawah). */
    L.p.grp.rotation.z=L.p.arah*L.p.buka*Math.PI*0.48;
    const t=titikJalur(R,L.s);
    L.mobil.position.copy(w3(t.x,t.y,elevAt(t.x,t.y)));
    L.mobil.rotation.y=t.yaw;
  });
  /* satpam: keluar dari pos menghampiri palang saat ada yang tertahan */
  const t2=(adaAntre?1:0);
  G.gerak+=(t2-G.gerak)*Math.min(1,dt*1.6);
  const gx=G.sx+(56.4-G.sx)*G.gerak, gy2=G.sy+(gy(2.2)-G.sy)*G.gerak;
  G.satpam.position.copy(w3(gx,gy2,elevAt(gx,gy2)));
  G.satpam.rotation.y=Math.atan2(56.4-G.sx,gy(2.2)-G.sy)*(G.gerak>0.5?1:0)+(G.gerak>0.5?0:Math.PI*0.75);
}
function trees3(S3){
  const bulat=[],palem=[];
  TREES.forEach(function(t,i){(i%4===3?palem:bulat).push(t);});
  const o=new THREE.Object3D();
  const trunk=new THREE.InstancedMesh(cylG(0.16,0.26,2.6,7),M3.batang,bulat.length);
  trunk.castShadow=true;
  /* Kanopi: tiga bidang bersilang bertekstur daun ber-alpha. Jauh lebih
     meyakinkan daripada bola hijau, dan tetap satu draw call. */
  const cross=mergeGeos([0,1,2].map(function(k){
    const pg=new THREE.PlaneGeometry(3.4,3.0);
    return {g:pg,m:m4().compose(new THREE.Vector3(0,0,0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(k===2?Math.PI/2:0,k*Math.PI/3,0)),
      new THREE.Vector3(1,1,1))};
  }));
  const kanopi=new THREE.InstancedMesh(cross,M3.dedaunan,bulat.length);
  kanopi.castShadow=true;kanopi.receiveShadow=true;
  bulat.forEach(function(t,i){
    const b=elevAt(t[0],t[1]),s=0.85+((i*37)%7)/14;
    o.rotation.set(0,i*1.7,0);
    o.position.copy(w3(t[0],t[1],b+1.3*s));o.scale.set(1,s,1);o.updateMatrix();trunk.setMatrixAt(i,o.matrix);
    o.position.copy(w3(t[0],t[1],b+2.6*s+1.0));o.scale.setScalar(s*1.05);o.updateMatrix();kanopi.setMatrixAt(i,o.matrix);
  });
  S3.add(trunk);S3.add(kanopi);
  palem.forEach(function(t){
    const b=elevAt(t[0],t[1]);
    det(DET.palmTrunk,t[0],t[1],b+2.6,1,5.2,1,0);
    for(let k=0;k<6;k++){
      const a=k/6*Math.PI*2;
      DET.palmDaun.push([t[0]-CL.cx+Math.cos(a)*1.0,b+5.1,t[1]-CL.cy+Math.sin(a)*1.0,1,1,1,a]);
    }
  });
}
function lamps3(){
  LAMPS.forEach(function(l){
    const b=elevAt(l[0],l[1]);
    det(DET.lampuTiang,l[0],l[1],b+2.4,1,4.8,1,0);
    det(DET.lampuLengan,l[0]+0.5,l[1],b+4.7,1,1,1,0);
    det(DET.lampuKepala,l[0]+1.0,l[1],b+4.62,1,1,1,0);
    /* genangan cahaya di aspal, tak terlihat sampai mode malam dinyalakan */
    det(DET.cahaya,l[0]+1.0,l[1],b+0.09,13,1,13,0);

  });
}
/* Sosok orang. Kapsul berkepala bola terlihat seperti mainan di tengah scene
   sedetail ini, jadi tubuhnya dipecah: kaki, badan, lengan, leher, kepala.
   Dibagi dua geometri — "pakaian" dan "kulit" — supaya warnanya bisa beda,
   dan masing-masing digabung jadi satu buffer agar tetap murah. */
function personGeos(){
  if(GEOC._pBaju)return {baju:GEOC._pBaju,kulit:GEOC._pKulit,gelap:GEOC._pGelap};
  const put=function(arr,geo,x,y,z,rz){
    const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,0,rz||0));
    arr.push({g:geo,m:m4().compose(new THREE.Vector3(x,y,z),q,new THREE.Vector3(1,1,1))});
  };
  const baju=[],kulit=[];
  /* kaki */
  put(baju,cylG(0.085,0.075,0.82,7),-0.105,0.41,0);
  put(baju,cylG(0.085,0.075,0.82,7), 0.105,0.41,0);
  /* badan: sedikit mengerucut ke pinggang */
  put(baju,cylG(0.175,0.145,0.62,9),0,1.13,0);
  put(baju,new THREE.SphereGeometry(0.175,9,7),0,1.44,0);   /* bahu */
  /* lengan: bagian atas berlengan baju, bawahnya kulit. Kalau seluruhnya
     warna kulit, lengan terlihat seperti tongkat melayang di samping badan. */
  put(baju,cylG(0.062,0.057,0.32,6),-0.212,1.28,0, 0.1);
  put(baju,cylG(0.062,0.057,0.32,6), 0.212,1.28,0,-0.1);
  put(kulit,cylG(0.052,0.048,0.3,6),-0.235,0.98,0, 0.1);
  put(kulit,cylG(0.052,0.048,0.3,6), 0.235,0.98,0,-0.1);
  put(kulit,new THREE.SphereGeometry(0.052,7,6),-0.244,0.83,0);
  put(kulit,new THREE.SphereGeometry(0.052,7,6), 0.244,0.83,0);
  /* leher + kepala */
  put(kulit,cylG(0.055,0.055,0.09,6),0,1.52,0);
  put(kulit,new THREE.SphereGeometry(0.105,11,9),0,1.655,0);
  /* rambut & sepatu: warna gelap yang sama untuk semua, jadi satu geometri
     terpisah. Tanpa keduanya, kepala jadi bola polos dan kaki menggantung. */
  const gelap=[];
  const hair=new THREE.SphereGeometry(0.112,11,8,0,Math.PI*2,0,Math.PI*0.62);
  put(gelap,hair,0,1.66,0);
  put(gelap,boxG(0.11,0.055,0.23),-0.105,0.028,0.03);
  put(gelap,boxG(0.11,0.055,0.23), 0.105,0.028,0.03);
  GEOC._pBaju=mergeGeos(baju);GEOC._pKulit=mergeGeos(kulit);GEOC._pGelap=mergeGeos(gelap);
  return {baju:GEOC._pBaju,kulit:GEOC._pKulit,gelap:GEOC._pGelap};
}
const KULIT=0xC89A74;
/* ============================================================
   KEHIDUPAN LINGKUNGAN
   Tanpa ini cluster terasa seperti maket kosong. Semua di sini murni
   hiasan: tidak ada yang membaca atau mengubah keadaan simulasi.
   ============================================================ */
function motorAt(x,y,b,ry){
  det(DET.motorBadan,x,y,b+0.62,1,1,1,ry);
  det(DET.motorStang,x+Math.sin(ry)*0.6,y+Math.cos(ry)*0.6,b+0.95,1,1,1,ry);
  [-0.62,0.62].forEach(function(o){
    det(DET.motorRoda,x+Math.sin(ry)*o,y+Math.cos(ry)*o,b+0.26,1,1,1,ry+Math.PI/2);
  });
}
function orangAt(x,y,b,ry,sc2){
  det(DET.wBaju,x,y,b,sc2||1,sc2||1,sc2||1,ry);
  det(DET.wKulit,x,y,b,sc2||1,sc2||1,sc2||1,ry);
  det(DET.wGelap,x,y,b,sc2||1,sc2||1,sc2||1,ry);
}
function life3(){
  const BR=boulRange(), bA=BR[0], bB=BR[1];
  /* --- tiang listrik + kabel membentang: ciri jalan perumahan Indonesia --- */
  ROADS.forEach(function(y){
    const yy=y-6.0;let prev=null;
    for(let x=6;x<=114;x+=18){
      const b=elevAt(x,yy);
      det(DET.tiangPLN,x,yy,b+3.6,1,1,1,0);
      add3(BAG.logam,boxG(1.5,0.07,0.07),x,yy,b+6.6,0);      /* palang */
      if(prev!==null){
        const mx=(prev+x)/2,len=x-prev;
        [6.25,6.05,5.85].forEach(function(h,k){
          /* kabel didekati dua ruas melengkung, bukan garis lurus kaku */
          add3(BAG.kabel,boxG(len/2,0.045,0.045),prev+len*0.25,yy+(k-1)*0.33,elevAt(mx,yy)+h-0.12,0);
          add3(BAG.kabel,boxG(len/2,0.045,0.045),prev+len*0.75,yy+(k-1)*0.33,elevAt(mx,yy)+h-0.12,0);
        });
      }
      prev=x;
    }
  });

  /* --- per rumah: motor, pot, jemuran, parabola, tenda teras, material
         bangunan. Semuanya membaca HV[h.id] yang sama dengan house3(), jadi
         ukuran bangunan dan letak barang tidak pernah berselisih. --- */
  HL.forEach(function(h){
    const V=hv(h),base=elevAt(h.cx,h.cy),front=h.face==='S'?-1:1,d=V.d;
    const fy=h.cy+front*(d/2+0.07);
    const sisi=h.no%2?-1:1, jx=h.cx-sisi*(LOTW/2-1.1);
    /* motor diparkir di jalan setapak sisi pintu, bukan di tengah halaman:
       halaman depan tinggal 4,9 m dan carport sudah mengisi separuhnya */
    if(V.motor)motorAt(jx,fy+front*2.3,base,front<0?0.1:Math.PI+0.1);
    /* pot tanaman mengapit teras */
    [-1,1].forEach(function(sg){
      const px=h.cx+sg*1.95,py=fy+front*1.2;
      det(DET.pot,px,py,base+0.62,1,1,1,0);
      det(DET.potDaun,px,py,base+0.95,1,1,1,0);
    });
    /* Jemuran di halaman belakang, di sisi berlawanan gudang. Lebarnya
       3,2 m mengikuti kavling baru; yang 4,4 m dulu menembus tembok batas. */
    if(V.jemur){
      const by=h.cy-front*(d/2+1.9), jcx=h.cx-sisi*(LOTW/2-2.1);
      [-1.6,1.6].forEach(function(o){add3(BAG.logam,cylG(0.05,0.06,2.1,6),jcx+o,by,base+1.05,0);});
      add3(BAG.kabel,boxG(3.2,0.035,0.035),jcx,by,base+2.0,0);
      for(let k=-1;k<=1;k++)det(DET.kain,jcx+k*0.95,by,base+1.65,1,1,1,0);
    }
    /* parabola & tenda teras pada sebagian rumah */
    if(V.parabola)det(DET.parabola,h.cx+h.w*0.55,h.cy-front*1.6,base+(h.lantai===2?7.6:4.3),1,1,1,0);
    if(V.tenda){
      const t=add3(BAG.tenda,new THREE.PlaneGeometry(3.6,1.5),h.cx,fy+front*0.9,base+3.0,0);
      t.m.multiply(m4().makeRotationX(front<0?-1.32:1.32));
    }
    /* Satu-dua rumah sedang direnovasi: timbunan pasir dan tumpukan bata di
       halaman. Detail kecil yang paling cepat meyakinkan mata, karena tidak
       ada cluster sungguhan yang seluruh rumahnya selesai pada hari yang sama. */
    if(V.renov){
      const rx=h.cx-sisi*(LOTW/2-1.6),ry=h.cy-front*(BELAKANG-3.4),rb=elevAt(rx,ry);
      add3(BAG.pasir,new THREE.ConeGeometry(0.95,0.62,11),rx,ry,rb+0.31,0);
      det(DET.bercak,rx,ry,rb+0.05,2.6,1,2.4,0);
      for(let k=0;k<3;k++)
        add3(BAG.bata,boxG(1.05,0.22,0.5),rx+sisi*1.9,ry,rb+0.11+k*0.22,0.12);
    }
  });

  /* --- bangku taman & lapangan --- */
  [[52.7,86,Math.PI/2],[52.7,82,Math.PI/2],[52.7,26,Math.PI/2],[108,105.2,0],[112,118.6,0],
   [53.0,110,Math.PI/2],[65.8,100,Math.PI/2],[26,gy(14),0],[90,gy(14),0]].forEach(function(q){
    const b=elevAt(q[0],q[1]);
    det(DET.bangku,q[0],q[1],b+0.45,1,1,1,q[2]);
    [-0.6,0.6].forEach(function(o){
      det(DET.bangkuKaki,q[0]+Math.cos(q[2])*o,q[1]+Math.sin(q[2])*o,b+0.21,1,1,1,q[2]);
    });
  });

  /* --- rambu, hidran, pot median: perabot jalan yang membuat aspal
         berhenti terlihat seperti bidang kosong --- */
  [[50,36.6,0],[70,47.4,Math.PI],[50,96.6,0],[70,107.4,Math.PI],[60.6,20,Math.PI/2],[60.6,78,Math.PI/2]]
    .forEach(function(q){det(DET.rambu,q[0],q[1],elevAt(q[0],q[1]),1,1,1,q[2]);});
  /* Hidran ditaruh di empat titik: dekat gerbang, di dua ujung jalan, dan di
     sisi barat yang paling rendah. Letaknya memang mengikuti cerita produk —
     kebakaran dan banjir adalah dua skenario utamanya. */
  [[47.6,ROADS[0]+6.4],[47.6,ROADS[1]-6.4],[113,ROADS[0]+6.4],[6.4,ROADS[1]-6.4]]
    .forEach(function(q){det(DET.hidran,q[0],q[1],elevAt(q[0],q[1])+0.02,1,1,1,0);});
  for(let y=Math.min(bA,bB)+6;y<Math.max(bA,bB)-6;y+=12.5){
    if(ROADS.some(function(r){return Math.abs(y-r)<lebarSimpang(r)+0.8;}))continue;   /* median berhenti di simpang */
    const pb=elevAt(60,y);
    det(DET.potB,60,y,pb+0.4,1,1,1,0);
    det(DET.potBDaun,60,y,pb+0.95,1,1,1,0);
  }

  /* --- jalur potong kompas: bercak aus di rumput. Orang tidak pernah
         berjalan memutar kalau ada jalan lurus, dan rumput di jalur itu
         selalu mati. Letaknya mengikuti arah fasilitas. --- */
  [[100.2,110.8,2.6],[100.2,98.9,2.6],[100.4,85.2,2.4],[100.4,76,2.4],
   [52.7,84,2.2],[52.7,80,2.2],[52.7,28,2.2],[101,34,2.4],
   [60,gy(16),3.0],[60,40,3.0]]
    .forEach(function(q){det(DET.bercak,q[0],q[1],elevAt(q[0],q[1])+0.04,q[2],1,q[2]*0.8,0);});
  /* bercak di bawah pohon: rumput kalah oleh naungan */
  TREES.forEach(function(t,i){
    if(i%3)return;
    det(DET.bercak,t[0],t[1],elevAt(t[0],t[1])+0.04,3.2,1,3.2,0);
  });

  /* --- gerobak jualan di tepi taman: satu benda, tapi yang paling sering
         ditanyakan penonton karena membuat cluster terasa hidup --- */
  const wx=52.8,wy=66.5,wb=elevAt(wx,wy);
  add3(BAG.papan,boxG(1.9,0.75,0.95),wx,wy,wb+0.95,0);
  add3(BAG.plastik,boxG(1.7,0.5,0.8),wx,wy,wb+1.6,0);   /* kotak kaca gerobak */
  add3(BAG.logam,boxG(0.06,0.9,0.06),wx-0.8,wy,wb+2.2,0);
  add3(BAG.logam,boxG(0.06,0.9,0.06),wx+0.8,wy,wb+2.2,0);
  const kanopi=add3(BAG.tenda,new THREE.PlaneGeometry(2.4,1.6),wx,wy,wb+2.62,0);
  kanopi.m.multiply(m4().makeRotationX(-Math.PI/2));
  [-0.75,0.75].forEach(function(o){det(DET.motorRoda,wx+o,wy-0.5,wb+0.26,1,1.6,1,0);});
  orangAt(wx,wy-1.1,wb,Math.PI);
  det(DET.kursi,wx-1.4,wy-1.5,wb+0.4,1,1,1,1.3);
  det(DET.bercak,wx,wy-0.6,wb+0.05,4.4,1,3.4,0);

  /* --- tiang bendera di balai warga --- */
  const bx=104.6,by2=49.6,bb=elevAt(bx,by2);
  add3(BAG.logam,cylG(0.055,0.07,7.4,8),bx,by2,bb+3.7,0);
  add3(BAG.merah,boxG(0.02,0.42,0.64),bx+0.33,by2,bb+7.05,0);
  add3(BAG.lis,boxG(0.02,0.42,0.64),bx+0.33,by2,bb+6.63,0);
  add3(BAG.lis,cylG(0.28,0.3,0.22,10),bx,by2,bb+0.11,0);

  /* --- pos ronda + papan nama cluster di gerbang --- */
  const gb=elevAt(52,gy(8));
  [[50.4,6.6],[53.6,6.6],[50.4,9.8],[53.6,9.8]].forEach(function(q){
    add3(BAG.kolom,cylG(0.12,0.14,2.3,8),q[0],gy(q[1]),gb+1.15,0);
  });
  add3(BAG.lis,boxG(4.0,0.18,4.0),52,gy(8.2),gb+2.4,0);
  const atapRonda=new THREE.Mesh(hipRoofGeo(4.2,4.2,1.1,2.1),M3.atap);
  atapRonda.position.copy(w3(52,gy(8.2),gb+2.5));atapRonda.castShadow=true;
  add3(BAG.batang,boxG(3.2,0.1,0.45),52,gy(8.2),gb+0.5,0);
  orangAt(52.8,gy(7.4),gb,Math.PI*0.9);
  /* papan nama */
  add3(BAG.bata,boxG(0.5,2.0,0.5),70.5,gy(2),elevAt(70.5,gy(2))+1.0,0);
  add3(BAG.bata,boxG(0.5,2.0,0.5),76.5,gy(2),elevAt(76.5,gy(2))+1.0,0);
  add3(BAG.papan,boxG(6.6,1.5,0.22),73.5,gy(2),elevAt(73.5,gy(2))+2.1,0);

  /* --- warga latar: kelompok kecil di tempat-tempat wajar --- */
  const b1=elevAt(109,81);
  orangAt(107.5,82.5,b1,Math.PI*0.3);orangAt(108.8,81.2,b1,Math.PI*1.25);
  const b2=elevAt(109,116.5);
  orangAt(108,117.5,b2,Math.PI*0.1);orangAt(109.4,116.1,b2,Math.PI*1.1);orangAt(110.6,117.3,b2,Math.PI*0.7);
  orangAt(52.7,83.6,elevAt(52.7,83.6),Math.PI*0.5);
  orangAt(112,118.7,elevAt(112,118.7),Math.PI*1.6);
  /* Warga di lorong belakang dan di trotoar depan rumah. Yang lama berdiri
     4 m di depan muka bangunan — di kavling baru itu tepat di atas carport. */
  HL.forEach(function(h,i){
    const front=h.face==='S'?-1:1;
    if(i%5===0){
      const y=h.cy+front*(SEMPADAN+1.4);
      orangAt(h.cx,y,elevAt(h.cx,y),front<0?Math.PI*0.2:Math.PI*1.2);
    }else if(i%7===3){
      const y=h.cy-front*(BELAKANG+1.4);
      orangAt(h.cx,y,elevAt(h.cx,y),front<0?Math.PI*1.1:Math.PI*0.1);
    }
  });
  /* anak-anak di taman bermain */
  orangAt(106.5,100.5,elevAt(106.5,100.5),Math.PI*0.2,0.72);
  orangAt(108.2,102.6,elevAt(108.2,102.6),Math.PI*1.4,0.7);

  /* --- motor & mobil yang bergerak di jalan utama --- */
  const grpM=new THREE.Group(),grpC=new THREE.Group();
  const mb=new THREE.Mesh(boxG(0.34,0.46,1.5),mat3(0x1F2430,0.35,{metalness:0.5}));mb.position.y=0.62;mb.castShadow=true;
  const st=new THREE.Mesh(boxG(0.62,0.05,0.05),M3.logam);st.position.set(0,0.95,0.6);
  [-0.62,0.62].forEach(function(o){
    const wmesh=new THREE.Mesh(cylG(0.26,0.26,0.1,12),M3.karet);
    wmesh.position.set(0,0.26,o);wmesh.rotation.z=Math.PI/2;grpM.add(wmesh);
  });
  grpM.add(mb);grpM.add(st);
  const cb=new THREE.Mesh(boxG(1.85,0.66,4.3),mat3(0xD8DADF,0.3,{metalness:0.6}));cb.position.y=0.55;cb.castShadow=true;
  const cc=new THREE.Mesh(boxG(1.6,0.56,2.0),mat3(0x1A1F29,0.12,{metalness:0.5}));cc.position.set(0,1.1,-0.25);
  grpC.add(cb);grpC.add(cc);
  /* Lintasan kendaraan lewat. Versi lama hanya menaikkan x lalu membungkus
     dari 120 kembali ke 0 — artinya mobil menembus tembok timur, muncul
     lagi menembus tembok barat, dan sempat melintas di luar cluster. Jalan
     di cluster ini memang buntu, jadi yang masuk akal adalah berputar balik
     di ujung jalan. Lintasannya tertutup dan seluruhnya di atas aspal
     (jalan selebar 10 m, lajur di ±2,6 m, putar balik di x=6,5 dan 113,5).
     Arah lajur mengikuti lalu lintas kiri: yang ke timur di sisi utara. */
  const putar=function(road){
    /* di jalan berbundaran, kedua lajur memutari pulau (searah jarum jam) */
    const bund=road===BUNDAR.y,R=BUNDAR.rJalur,al=Math.asin(2.6/R),dx=Math.sqrt(R*R-2.6*2.6);
    const p=[[8,road+2.6]];
    if(bund){p.push([BUNDAR.x-dx,road+2.6]);busurBundar(Math.PI-al,al).forEach(function(q){p.push(q);});}
    p.push([111,road+2.6]);
    for(let i=1;i<=5;i++){const a=i/6*Math.PI;
      p.push([111+Math.sin(a)*2.6, road+Math.cos(a)*2.6]);}
    p.push([111,road-2.6]);
    if(bund){p.push([BUNDAR.x+dx,road-2.6]);busurBundar(-al,-(Math.PI-al)).forEach(function(q){p.push(q);});}
    p.push([8,road-2.6]);
    for(let i=1;i<=5;i++){const a=i/6*Math.PI;
      p.push([8-Math.sin(a)*2.6, road-Math.cos(a)*2.6]);}
    p.push(p[0].slice());
    const cum=[0];
    for(let i=1;i<p.length;i++)cum.push(cum[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));
    return {pts:p,cum:cum,total:cum[cum.length-1],henti:0};
  };
  V3.lalu=[{g:grpM,rute:putar(ROADS[1]),spd:7.5,s:10},
           {g:grpC,rute:putar(BUNDAR.y),spd:5.5,s:70}];
  return [grpM,grpC,atapRonda];
}
function person3(S3,color,topi){
  const g=new THREE.Group(),G=personGeos();
  const b=new THREE.Mesh(G.baju,mat3(color,0.85));b.castShadow=true;
  const k=new THREE.Mesh(G.kulit,mat3(KULIT,0.9));k.castShadow=true;
  const d=new THREE.Mesh(G.gelap,mat3(0x2B2A28,0.85));d.castShadow=true;
  g.add(b);g.add(k);g.add(d);
  if(topi){ /* satpam: topi pet, biar kebaca siapa dia dari jauh */
    const t=new THREE.Mesh(cylG(0.125,0.125,0.07,10),mat3(color,0.8));t.position.y=1.75;g.add(t);
    const v=new THREE.Mesh(boxG(0.22,0.025,0.12),mat3(color,0.8));v.position.set(0,1.73,0.14);g.add(v);
  }
  S3.add(g);return g;
}
function people3(S3,n){
  const G=personGeos();
  const baju=new THREE.InstancedMesh(G.baju,mat3(0xffffff,0.85),n);
  const kulit=new THREE.InstancedMesh(G.kulit,mat3(KULIT,0.9),n);
  const gelap=new THREE.InstancedMesh(G.gelap,mat3(0x2B2A28,0.85),n);
  baju.castShadow=kulit.castShadow=gelap.castShadow=true;
  baju.count=kulit.count=gelap.count=0;
  /* warna baju berbeda-beda supaya warga tidak terlihat seperti kloningan */
  const warna=[0x3E5C8A,0xB5503F,0x4A7A5C,0x8A6AA8,0xC9A14A,0x37474F,0xD7DCE2,0x7C5E4A];
  for(let i=0;i<n;i++)baju.setColorAt(i,new THREE.Color(warna[i%warna.length]));
  if(baju.instanceColor)baju.instanceColor.needsUpdate=true;
  S3.add(baju);S3.add(kulit);S3.add(gelap);
  return {baju:baju,kulit:kulit,gelap:gelap,o:new THREE.Object3D(),count:0,
    instanceMatrix:baju.instanceMatrix,userData:{o:new THREE.Object3D()}};
}
/* Bintang. Satu Points dengan 700 titik pada kubah jauh: satu draw call,
   tak terlihat sampai mode malam dinyalakan. Tanpa ini langit malam adalah
   bidang warna rata, dan bidang warna rata terbaca sebagai layar mati. */
function stars3(S3){
  const n=700,pos=new Float32Array(n*3),r=rnd3(99173);
  for(let i=0;i<n;i++){
    const u=r()*Math.PI*2, v=Math.acos(1-r()*0.92), R=620;
    pos[i*3]=Math.sin(v)*Math.cos(u)*R;
    pos[i*3+1]=Math.cos(v)*R;
    pos[i*3+2]=Math.sin(v)*Math.sin(u)*R;
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const p=new THREE.Points(g,new THREE.PointsMaterial({color:0xDCE6FF,size:2.1,
    sizeAttenuation:false,transparent:true,opacity:0.85,fog:false,depthWrite:false}));
  p.visible=false;S3.add(p);return p;
}
function rain3(S3){
  const n=2200,pos=new Float32Array(n*3);
  for(let i=0;i<n;i++){pos[i*3]=(Math.random()-0.5)*220;pos[i*3+1]=Math.random()*60;pos[i*3+2]=(Math.random()-0.5)*240;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const p=new THREE.Points(g,new THREE.PointsMaterial({color:0x6FA8E8,size:0.28,transparent:true,opacity:0.6}));
  p.visible=false;S3.add(p);return p;
}

/* ============================================================
   8. SCENE
   ============================================================ */
/* ===================== SIANG & MALAM =====================
   Dua set parameter pencahayaan, bukan dua scene. Peta malam memakai
   geometri, bahan, dan bayangan yang sama; yang berubah hanya arah dan warna
   cahaya, kepekatan kabut, pajanan kamera, serta satu hal yang membuat
   seluruh gambar berubah watak: lampu rumah dan lampu jalan menyala.

   Dua jebakan yang sudah tercatat di CLAUDE.md tetap berlaku di sini.
   (1) environmentIntensity harus kecil saat siang, karena langit fisik
   memancarkan radiansi jauh di atas 1 dan nilai besar mengisi bayangan
   sampai hilang. Saat malam radiansi langit justru runtuh, jadi angkanya
   boleh jauh lebih besar tanpa membuat bayangan hilang.
   (2) matahari harus RENDAH (±25°) supaya bayangan jatuh memanjang, bukan
   bersembunyi di balik bangunannya sendiri. Bulan boleh lebih tinggi karena
   bayangannya memang tipis dan tidak jadi tumpuan bentuk.

   `dir` = arah matahari untuk shader langit (malam: di BAWAH cakrawala, itu
   yang membuat langit gelap). `lightDir` = arah lampu berarah yang membuat
   bayangan — malam hari keduanya memang berbeda, karena yang menerangi
   adalah bulan, bukan matahari yang sudah terbenam.
   ========================================================== */
const SKY3={
  siang:{dir:[82,58,96],lightDir:[82,58,96],turb:4.0,ray:1.5,mie:0.004,env:0.075,
         kabut:0xCFE0F0,kDekat:280,kJauh:650,bg:0x9FC6E8,
         warna:0xFFE9C4,kuat:3.4,isi:0.22,langit:0.12,pajan:0.78,
         lampu:0.6,genangan:0,titik:0},
  /* Angka malam ini hasil dua putaran penyetelan, bukan tebakan. Yang
     pertama (env 0,62 · kuat 0,5 · pajan 1,22) menghasilkan senja, bukan
     malam: rumput masih hijau terang dan dinding masih krem. Matahari
     diturunkan lebih dalam ke bawah cakrawala dan ketiga angka itu
     dipangkas, sampai yang menerangi gambar benar-benar lampu jalan dan
     jendela rumah — bukan sisa cahaya langit. */
  malam:{dir:[-64,-34,-52],lightDir:[-58,66,-46],turb:1.4,ray:0.4,mie:0.002,env:0.34,
         kabut:0x0A111C,kDekat:140,kJauh:520,bg:0x080E17,
         warna:0xA6BEE4,kuat:0.34,isi:0.04,langit:0.045,pajan:1.08,
         lampu:3.2,genangan:0.95,titik:1}
};
function skyUni(sky,P){
  const u=sky.material.uniforms;
  u.turbidity.value=P.turb;u.rayleigh.value=P.ray;
  u.mieCoefficient.value=P.mie;u.mieDirectionalG.value=0.8;
  u.sunPosition.value.set(P.dir[0],P.dir[1],P.dir[2]).normalize();
}
/* Peta lingkungan dibuat dari langit yang sama, lalu DISIMPAN. Membuatnya
   memakan puluhan milidetik, dan itu tidak boleh terjadi saat tombol malam
   ditekan di tengah presentasi — jadi yang siang dibuat saat boot, yang
   malam sekali saja pada penekanan pertama lalu dipakai ulang. */
function env3(nama){
  if(V3.env[nama])return V3.env[nama];
  if(!(window.THREEX&&THREEX.Sky))return null;
  const P=SKY3[nama],pm=new THREE.PMREMGenerator(V3.ren);
  const sc2=new THREE.Scene(),sk=new THREEX.Sky();
  sk.scale.setScalar(20000);skyUni(sk,P);sc2.add(sk);
  V3.env[nama]=pm.fromScene(sc2).texture;
  pm.dispose();
  return V3.env[nama];
}
function build3(){
  const S3=new THREE.Scene();
  const P=SKY3.siang;
  if(THREEX&&THREEX.Sky){
    /* Langit fisik (hamburan Rayleigh + Mie) dengan piringan matahari. Inilah
       sumber cahaya lingkungan sebenarnya: pantulan di kaca, mobil, dan aspal
       basah berasal dari sini, bukan dari warna tebakan. */
    const sky=new THREEX.Sky();sky.scale.setScalar(20000);
    skyUni(sky,P);S3.add(sky);V3.sky=sky;
    S3.environment=env3('siang');
    S3.environmentIntensity=P.env;
  }else{
    const pm=new THREE.PMREMGenerator(V3.ren);
    const skyT=tex(skyCanvas(),1,1);
    skyT.mapping=THREE.EquirectangularReflectionMapping;
    S3.background=skyT;
    S3.environment=pm.fromEquirectangular(skyT).texture;
    pm.dispose();
  }
  S3.fog=new THREE.Fog(P.kabut,P.kDekat,P.kJauh);

  /* langit sudah menyumbang cahaya ambient lewat environment, jadi lampu
     hemisfer tinggal jadi pengisi tipis saja */
  V3.hemi=new THREE.HemisphereLight(0xD8EAFF,0xC9CDB8,P.langit);S3.add(V3.hemi);
  const sun=new THREE.DirectionalLight(P.warna,P.kuat);
  sun.position.set(82,58,96);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  const dd=102;Object.assign(sun.shadow.camera,{left:-dd,right:dd,top:dd,bottom:-dd,near:1,far:360});
  sun.shadow.camera.updateProjectionMatrix();
  /* normalBias besar menghapus bayangan kontak benda tipis (pagar, tiang) */
  sun.shadow.bias=-0.0002;sun.shadow.normalBias=0.03;
  S3.add(sun);S3.add(sun.target);V3.sun=sun;
  /* cahaya isi tanpa bayangan: blok A/C menghadap utara, B/D ke selatan */
  const fill=new THREE.DirectionalLight(0xDCE8FF,0.22);fill.position.set(-60,45,70);S3.add(fill);
  V3.fill=fill;
  /* Dua lampu titik saja untuk malam: mulut gerbang dan balai warga — dua
     tempat yang memang terang di cluster sungguhan. Sisanya ditangani
     genangan cahaya di aspal, yang tidak menambah perhitungan cahaya
     sama sekali. Empat puluh PointLight bercahaya akan menghabiskan fps
     tanpa menambah apa pun yang terlihat dari kamera atas. */
  const lampGerbang=new THREE.PointLight(0xFFD79A,0,46,2);
  lampGerbang.position.copy(w3(60,-2,elevAt(60,0)+7.5));S3.add(lampGerbang);
  const lampBalai=new THREE.PointLight(0xFFE2B4,0,38,2);
  lampBalai.position.copy(w3(109,86,elevAt(109,86)+6.5));S3.add(lampBalai);
  V3.titik=[lampGerbang,lampBalai];

  resetBags();houseVars();V3.aabb={};V3.houses={};

  /* Bidang tanah dasar harus lebih luas daripada sawah dan kampung di
     luar cluster, kalau tidak petak-petak itu melayang di atas kekosongan
     dan terlihat sebagai pelat yang berhenti begitu saja. */
  S3.add(patchVC(patch3(-210,-170,350,310,M3.tanahVC,-0.02,46)));
  S3.add(patchVC(patch3(0,0,120,CL.H,M3.rumputVC,0.01,52)));
  street3(S3);
  S3.add(patch3(SALURAN.x0,-4,SALURAN.x1,CL.H+4,M3.air,-0.55,26));
  const tkMat=new THREE.MeshStandardMaterial({color:0x2DBFA8,roughness:.9,transparent:true,opacity:.42});
  S3.add(patch3(TK.x0,TK.y0,TK.x1,TK.y1,tkMat,0.08,6));

  PAGAR.forEach(function(q){wall3(q[0],q[1],q[2],q[3],2.3,0.45);});
  FAC.forEach(function(f){fac3(S3,f);});
  extra3(S3);cams3(S3);luar3(S3);
  S3.add(patch3(JOG[0][0],JOG[0][1]-0.7,JOG[1][0],JOG[1][1]+0.7,M3.jogging,0.07,10));
  S3.add(patch3(JOG[3][0]-0.7,JOG[0][1],JOG[3][0]+0.7,JOG[2][1],M3.jogging,0.07,10));

  HL.forEach(function(h){const g=house3(h);S3.add(g);V3.houses[h.id]=g;});
  const pavAll=mergeGeos(PAV);
  if(pavAll){const pm2=new THREE.Mesh(pavAll,M3.paving);pm2.receiveShadow=true;S3.add(pm2);}

  bundaran3(S3);reklame3(S3);reklameBelakang3(S3);V3.gate=gate3(S3);
  trees3(S3);lamps3();
  life3().forEach(function(o){S3.add(o);});

  /* Setiap lampu taman mendapat genangan cahayanya sendiri. Dikerjakan di
     sini, bukan di tiap tempat pemasangan, supaya menambah lampu di mana pun
     otomatis ikut menyala saat mode malam dan tidak ada yang terlupa. */
  DET.lampuTaman.forEach(function(a){
    DET.cahaya.push([a[0],a[1]+0.06,a[2],4.6,1,4.6,0]);
  });

  flushBags(S3);flushDet(S3);

  const wg=new THREE.PlaneGeometry(190,210,1,1);wg.rotateX(-Math.PI/2);
  const water=new THREE.Mesh(wg,M3.banjir);water.position.set(0,0,6);water.visible=false;
  S3.add(water);V3.water=water;
  V3.rain=rain3(S3);
  V3.stars=stars3(S3);
  V3.npc=people3(S3,24);
  V3.sp=person3(S3,0x1D4ED8,true);
  V3.intr=person3(S3,0x3A3F4A);V3.intr.visible=false;
  /* Bola basket: posisinya dari S.ball (mesin NPC), warnanya sama dengan peta 2D
     (MAPC.bola). Dulu hanya ada di 2D, jadi pemain di lapangan 3D main tanpa bola. */
  const bola=new THREE.Mesh(new THREE.SphereGeometry(0.12,14,10),mat3(new THREE.Color(MAPC.bola).getHex(),0.6));
  bola.castShadow=true;bola.visible=false;S3.add(bola);V3.bola=bola;
  const fl=new THREE.PointLight(0xFF7A2A,0,38,2);fl.visible=false;S3.add(fl);V3.fireLight=fl;
  return S3;
}

/* ============================================================
   9. SINKRONISASI KEADAAN
   ============================================================ */
const ROOFM={};
function roofMat(l){
  /* side ganda: geometri atap limas bukan benda tertutup */
  if(!ROOFM[l])ROOFM[l]=new THREE.MeshStandardMaterial({color:sc(l),roughness:0.7,side:THREE.DoubleSide});
  return ROOFM[l];
}
/* Arahkan sosok mengikuti perpindahannya antar-frame. Tanpa ini orang
   berjalan menyamping atau mundur, dan itu yang paling cepat terlihat aneh. */
const _prevXY=new WeakMap();
function faceMove(obj,src){
  const b=elevAt(src.x,src.y);
  obj.position.copy(w3(src.x,src.y,b));
  const pv=_prevXY.get(src);
  if(pv){
    const dx=src.x-pv.x,dy=src.y-pv.y;
    if(dx*dx+dy*dy>1e-5)obj.rotation.y=Math.atan2(dx,dy);
  }
  _prevXY.set(src,{x:src.x,y:src.y});
}
function sync3(now,dt3){
  const t=now/1000;dt3=dt3||0.016;
  HL.forEach(function(h){
    const g=V3.houses[h.id];if(!g)return;
    const pulse=h.lvl?0.5+0.5*Math.sin(now/220):0;
    const rm=h.lvl?roofMat(h.lvl):g.userData.atapAsli;
    g.userData.roof.material=rm;
    if(g.userData.menara)g.userData.menara.material=rm;
    const ring=g.userData.ring;
    ring.visible=h.lvl>0;
    if(h.lvl>0){ring.material.color.copy(sc(h.lvl));ring.material.opacity=0.35+0.45*pulse;}
    if(g.userData.glass){
      /* Siang kaca tetap kaca: gelap dan memantul langit. Malam, rumah yang
         berlistrik dan berpenghuni menyala dengan suhu warnanya sendiri
         (kacaNyalaV) — satu nilai untuk dua puluh rumah membuat cluster
         terlihat seperti papan LED. Kebakaran selalu menyala, kapan pun. */
      const lit=h.fire||(h.power&&(h.lamp||h.lampN||(V3.night&&!h.kosong)));
      g.userData.glass.material=lit?(g.userData.nyala||M3.kacaNyala):M3.kaca;
    }
  });
  const fire=HL.find(function(h){return h.fire;});
  if(fire){V3.fireLight.visible=true;
    V3.fireLight.position.copy(w3(fire.cx,fire.cy,elevAt(fire.cx,fire.cy)+6));
    V3.fireLight.intensity=320+180*Math.sin(now/90);}
  else V3.fireLight.visible=false;

  gateTick(dt3);

  if(S.flood){V3.water.visible=true;V3.water.position.y=S.flood.w;}
  else V3.water.visible=false;

  if(S.rain>0.02){V3.rain.visible=true;
    const p=V3.rain.geometry.attributes.position;
    for(let i=0;i<p.count;i++){let y=p.getY(i)-(0.9+1.6*S.rain);if(y<0)y+=60;p.setY(i,y);}
    p.needsUpdate=true;V3.rain.material.opacity=0.25+0.45*S.rain;}
  else V3.rain.visible=false;

  /* satpam & terduga ikut menghadap arah geraknya */
  faceMove(V3.sp,S.sp);
  if(S.intr){V3.intr.visible=true;faceMove(V3.intr,S.intr);}
  else V3.intr.visible=false;
  /* warga: menghadap arah jalannya, dengan sedikit ayunan langkah */
  const np=S.npc||[],im=V3.npc,o=im.o;
  if(V3.bola){const main=S.ball&&np.some(function(p){return p.kind==='basket'&&p.mode==='normal';});
    V3.bola.visible=!!main;if(main)V3.bola.position.copy(w3(S.ball.x,S.ball.y,elevAt(S.ball.x,S.ball.y)+0.12+S.ball.z));}
  const n=Math.min(np.length,im.baju.count||im.baju.instanceMatrix.count);
  im.baju.count=im.kulit.count=im.gelap.count=Math.min(np.length,im.baju.instanceMatrix.count);
  for(let i=0;i<im.baju.count;i++){
    const p=np[i],sc2=p.small?0.74:1;
    const jalan=p.path&&p.path.length;
    let yaw=p.yaw3||0;
    if(jalan){const t2=p.path[p.idx||0];if(t2)yaw=Math.atan2(t2[0]-p.x,t2[1]-p.y);p.yaw3=yaw;}
    const bob=jalan?Math.abs(Math.sin(now/150+i))*0.035:0;
    o.position.copy(w3(p.x,p.y,elevAt(p.x,p.y)+bob));
    o.scale.setScalar(sc2);o.rotation.set(0,yaw,0);o.updateMatrix();
    im.baju.setMatrixAt(i,o.matrix);im.kulit.setMatrixAt(i,o.matrix);im.gelap.setMatrixAt(i,o.matrix);
  }
  im.baju.instanceMatrix.needsUpdate=true;im.kulit.instanceMatrix.needsUpdate=true;im.gelap.instanceMatrix.needsUpdate=true;
  /* Hiasan (warga latar & kendaraan lewat) disembunyikan saat ada insiden
     tingkat cluster. Mereka tidak ikut aturan evakuasi, jadi membiarkannya
     berdiri santai saat gempa atau banjir justru merusak ceritanya. */
  const darurat=S.incs.some(function(i){return !i.closed&&i.cluster;});
  if(V3.warga&&V3.warga.baju){
    const tampak=!darurat;
    V3.warga.baju.visible=V3.warga.kulit.visible=V3.warga.gelap.visible=tampak;
  }
  (V3.lalu||[]).forEach(function(v){
    v.g.visible=!darurat;
    if(darurat)return;
    v.s=(v.s+dt3*v.spd)%v.rute.total;
    const t3=titikJalur(v.rute,v.s);
    v.g.position.copy(w3(t3.x,t3.y,elevAt(t3.x,t3.y)));
    v.g.rotation.y=t3.yaw;
  });
  /* Arah cahaya ikut siang/malam, dengan hanyutan halus supaya bayangan
     tidak terlihat seperti dipaku. */
  const L=V3.lightDir;
  V3.sun.position.set(L[0]+Math.sin(t*0.05)*5,L[1],L[2]);
}
/* Sakelar siang/malam. Hanya menyentuh pencahayaan dan bahan — tidak ada
   keadaan simulasi yang berubah, jadi jam di linimasa, skor, dan aturan
   tetap apa adanya. Yang berpindah: langit, peta lingkungan, kabut, pajanan
   kamera, lampu jalan, lampu rumah, dan kaca loket pos satpam. */
function three3DNight(on){
  V3.night=!!on;
  if(!V3.ready)return;
  const P=V3.night?SKY3.malam:SKY3.siang;
  /* Shader langit fisik tidak dirancang untuk matahari di bawah cakrawala:
     yang keluar bukan biru malam melainkan cokelat keabuan, dan setelah
     tone mapping warnanya makin keruh. Jadi malam hari kubahnya
     disembunyikan dan diganti latar gelap rata plus bintang — lebih
     terkendali, dan satu draw call lebih murah. */
  if(V3.sky){
    skyUni(V3.sky,P);
    V3.sky.visible=!V3.night;
    V3.scene.background=V3.night?new THREE.Color(P.bg):null;
  }
  if(V3.stars)V3.stars.visible=V3.night;
  const e=env3(V3.night?'malam':'siang');
  if(e){V3.scene.environment=e;V3.scene.environmentIntensity=P.env;}
  if(V3.scene.fog){V3.scene.fog.color.setHex(P.kabut);
    V3.scene.fog.near=P.kDekat;V3.scene.fog.far=P.kJauh;}
  if(V3.hemi)V3.hemi.intensity=P.langit;
  if(V3.sun){V3.sun.color.setHex(P.warna);V3.sun.intensity=P.kuat;}
  if(V3.fill)V3.fill.intensity=P.isi;
  V3.lightDir=P.lightDir;
  V3.ren.toneMappingExposure=P.pajan;
  M3.lampuKepala.emissiveIntensity=P.lampu;
  M3.cahaya.opacity=P.genangan;
  (V3.titik||[]).forEach(function(l){l.intensity=P.titik*280;});
  if(V3.gate&&V3.gate.loket)V3.gate.loket.visible=V3.night;
  if(typeof hud3Skin==='function')hud3Skin(V3.night);
  mark('views');
}

/* ============================================================
   10. KAMERA, SIKLUS HIDUP, INTERAKSI
   ============================================================ */
function applyCam(){
  const c=V3.cam;
  if(V3.mode==='walk'){
    const W=V3.walk,gy=elevAt(W.x+CL.cx,W.z+CL.cy);
    c.position.set(W.x,gy+1.68,W.z);
    const dir=new THREE.Vector3(Math.sin(W.yaw)*Math.cos(W.pitch),Math.sin(W.pitch),Math.cos(W.yaw)*Math.cos(W.pitch));
    c.lookAt(c.position.clone().add(dir));
  }else{
    const O=V3.orbit,dt=Math.min(0.05,V3._dt||0.016);
    O.pht=Math.max(0.12,Math.min(Math.PI/2-0.04,O.pht));
    O.ph=Math.max(0.12,Math.min(Math.PI/2-0.04,O.ph));
    O.rt=Math.max(18,Math.min(380,O.rt));
    /* Dua kecepatan. Zoom dan putaran mengejar sasaran dalam 0,16 dtk supaya
       terasa langsung, sedangkan titik pusat kamera 0,42 dtk supaya saat
       mengikuti insiden kameranya meluncur dan penonton sempat mengikuti. */
    const kz=1-Math.exp(-dt/0.16), kp=1-Math.exp(-dt/0.42);
    O.r+=(O.rt-O.r)*kz;  if(Math.abs(O.rt-O.r)<0.01)O.r=O.rt;
    O.th+=(O.tht-O.th)*kz;O.ph+=(O.pht-O.ph)*kz;
    O.tx+=(O.txt-O.tx)*kp;O.ty+=(O.tyt-O.ty)*kp;O.tz+=(O.tzt-O.tz)*kp;
    if(Math.abs(O.txt-O.tx)<0.01)O.tx=O.txt;
    if(Math.abs(O.tyt-O.ty)<0.01)O.ty=O.tyt;
    if(Math.abs(O.tzt-O.tz)<0.01)O.tz=O.tzt;
    c.position.set(O.tx+O.r*Math.cos(O.ph)*Math.sin(O.th),O.ty+O.r*Math.sin(O.ph),O.tz+O.r*Math.cos(O.ph)*Math.cos(O.th));
    c.lookAt(O.tx,O.ty+2,O.tz);
  }
}
function walkStep(dt){
  const W=V3.walk,k=W.keys;
  let f=0,s=0;
  if(k.w||k.arrowup)f+=1; if(k.s||k.arrowdown)f-=1;
  if(k.a||k.arrowleft)s-=1; if(k.d||k.arrowright)s+=1;
  if(!f&&!s)return;
  const sp=(k.shift?14:6)*dt,fx=Math.sin(W.yaw),fz=Math.cos(W.yaw);
  W.x+=(fx*f+fz*s)*sp;W.z+=(fz*f-fx*s)*sp;
  W.x=Math.max(-CL.cx-8,Math.min(CL.W-CL.cx+8,W.x));
  W.z=Math.max(-CL.cy-8,Math.min(CL.H-CL.cy+8,W.z));
}
/* Mode Keliling dimulai di pelataran, menghadap gerbang. Arahnya dihitung
   dari GATE, bukan ditulis tetap: setelah gerbang pindah, yaw lama membuat
   pejalan menghadap tembok belakang blok terdepan. */
function walkFromGate(){
  V3.walk.x=60-CL.cx;V3.walk.z=gy(20)-CL.cy;
  V3.walk.yaw=GATE.dir>0?Math.PI:0;V3.walk.pitch=-0.04;
}
function focusHouse3(h){
  if(!h)return;
  const f=document.getElementById('follow');
  if(f&&!f.checked)return;
  if(V3.mode==='walk')return;
  V3.orbit.txt=h.cx-CL.cx;V3.orbit.tzt=h.cy-CL.cy;V3.orbit.tyt=elevAt(h.cx,h.cy);
  V3.orbit.rt=Math.min(V3.orbit.rt,72);
}
/* Rantai pasca-proses. Tiga lapis, berurutan dari yang paling berpengaruh:
   GTAO  — bayangan halus di sudut & sela antarbenda. Inilah yang paling
           membedakan "model 3D" dari "render": tanpa ini semua permukaan
           terang merata dan benda terlihat tidak saling menempel.
   Bloom — kilau tipis pada jendela yang menyala dan pantulan matahari.
   SMAA  — penghalus tepi; MSAA bawaan mati begitu memakai EffectComposer.
   Kalau addon gagal dimuat, V3.post tetap null dan render jalan biasa. */
function buildPost(){
  if(!window.THREEX||!THREEX.EffectComposer)return null;
  try{
    const r=V3.ren,sz=new THREE.Vector2();r.getSize(sz);
    const w=Math.max(2,sz.x),hh=Math.max(2,sz.y);
    const comp=new THREEX.EffectComposer(r);
    comp.addPass(new THREEX.RenderPass(V3.scene,V3.cam));
    const gtao=new THREEX.GTAOPass(V3.scene,V3.cam,w,hh);
    gtao.output=THREEX.GTAOPass.OUTPUT.Default;
    gtao.updateGtaoMaterial({radius:0.9,distanceExponent:1.4,thickness:1.2,
      scale:1.1,samples:12,distanceFallOff:1,screenSpaceRadius:false});
    gtao.blendIntensity=0.85;
    comp.addPass(gtao);V3.gtao=gtao;
    /* Garis tepi rumah yang diklik (16_efek3.js memilih objeknya). Mati bila
       tidak ada yang dipilih, jadi tidak menambah beban saat diam. */
    if(THREEX.OutlinePass){
      const ol=new THREEX.OutlinePass(new THREE.Vector2(w,hh),V3.scene,V3.cam);
      ol.edgeStrength=5;ol.edgeGlow=0.5;ol.edgeThickness=1.8;ol.pulsePeriod=2.4;
      ol.visibleEdgeColor.set(0xFFFFFF);ol.hiddenEdgeColor.set(0x4A4F57);ol.enabled=false;
      comp.addPass(ol);V3.outline=ol;
    }
    const bloom=new THREEX.UnrealBloomPass(new THREE.Vector2(w,hh),0.16,0.75,1.05);
    comp.addPass(bloom);
    comp.addPass(new THREEX.OutputPass());
    comp.addPass(new THREEX.SMAAPass(w,hh));
    return comp;
  }catch(e){console.warn('pasca-proses dilewati',e);return null;}
}
/* Sakelar kualitas. "Ringan" mematikan pasca-proses, memperkecil peta
   bayangan, dan menurunkan resolusi render — jaring pengaman kalau laptop
   presentasi tidak kuat, tanpa harus keluar dari 3D sama sekali. */
function three3DQuality(hq){
  V3.hq=!!hq;
  if(!V3.ready)return;
  V3.ren.setPixelRatio(hq?Math.min(2,window.devicePixelRatio||1):1);
  V3.sun.shadow.mapSize.set(hq?2048:1024,hq?2048:1024);
  if(V3.sun.shadow.map){V3.sun.shadow.map.dispose();V3.sun.shadow.map=null;}
  V3.post=hq?(V3.post||buildPost()):V3.post;
  three3DResize();mark('views');
}
function three3DBoot(){
  if(V3.ready||typeof THREE==='undefined')return;
  try{
    const cv=document.getElementById('map3d');
    const ren=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'});
    ren.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
    ren.shadowMap.enabled=true;ren.shadowMap.type=THREE.PCFSoftShadowMap;
    ren.toneMapping=THREE.ACESFilmicToneMapping;ren.toneMappingExposure=0.78;
    V3.ren=ren;
    makeMats();
    V3.scene=build3();
    V3.cam=new THREE.PerspectiveCamera(55,1,0.5,900);
    V3.raycaster=new THREE.Raycaster();
    bindCanvas3();
    V3.post=buildPost();
    if(typeof hud3Build==='function')hud3Build(V3.scene);
    if(typeof efek3Build==='function')efek3Build(V3.scene);
    V3.ready=true;mark('views');
    /* Tampilan awal pusat komando adalah peta 3D penuh layar. Dipasang di sini,
       bukan di awal, karena sebelum Three.js selesai dimuat belum ada yang bisa
       digambar. Kalau operator sudah menekan tombol tampilan lain lebih dulu,
       pilihannya dihormati, dan kalau 3D gagal disiapkan peta 2D tetap jalan. */
    if(!V3.userView)three3DEnter();
  }catch(e){V3.failed=true;console.error('3D gagal disiapkan',e);mark('views');}
}
/* Jarak kamera supaya seluruh cluster masuk bingkai. Dihitung dari ukuran
   cluster dan rasio layar, karena peta sekarang selebar jendela: di layar
   lebar jarak tetap akan memotong sisi utara dan selatan. */
function three3DFit(){
  if(!V3.ready||!V3.cam)return;
  const r=document.getElementById('mapwrap').getBoundingClientRect();
  const asp=Math.max(0.4,(r.width||1)/Math.max(1,r.height));
  const fovV=V3.cam.fov*Math.PI/180, fovH=2*Math.atan(Math.tan(fovV/2)*asp);
  const rad=Math.hypot(CL.W,CL.H)/2;                 /* jari-jari cluster */
  /* 0,82 karena rad adalah jari-jari lingkaran luar persegi panjang cluster:
     memakainya apa adanya menyisakan ruang kosong dan tepi bidang tanah ikut terlihat. */
  const d=Math.max(rad/Math.tan(fovV/2), rad/Math.tan(fovH/2))*0.82;
  V3.orbit.rt=V3.orbit.r=Math.max(60,Math.min(360,d));
  V3.orbit.tx=V3.orbit.txt=V3.orbit.ty=V3.orbit.tyt=V3.orbit.tz=V3.orbit.tzt=0;
}
function three3DEnter(){
  if(!V3.ready)return;
  V3.on=true;document.body.classList.add('v3d');
  document.getElementById('map').style.display='none';
  document.getElementById('map3d').style.display='block';
  three3DResize();three3DFit();mark('views');
}
function three3DExit(){
  V3.on=false;document.body.classList.remove('v3d');
  document.getElementById('map3d').style.display='none';
  document.getElementById('map').style.display='block';
  if(typeof mapResize==='function')setTimeout(mapResize,20);
  mark('views');
}
function three3DMode(m){V3.mode=m;if(m==='walk')walkFromGate();mark('views');}
function three3DResize(){
  if(!V3.ready||!V3.on)return;
  const r=document.getElementById('mapwrap').getBoundingClientRect();
  if(r.width<2||r.height<2)return;
  V3.ren.setSize(r.width,r.height,false);
  V3.cam.aspect=r.width/Math.max(1,r.height);V3.cam.updateProjectionMatrix();
  if(V3.post)V3.post.setSize(r.width,r.height);
}
let _last3=0;
function render3D(now){
  if(!V3.ready||!V3.on)return;
  const dt=Math.min(0.1,(now-_last3)/1000)||0.016;_last3=now;V3._dt=dt;
  three3DResize();
  if(V3.mode==='walk')walkStep(dt);
  sync3(now,dt);
  if(typeof hud3Tick==='function')hud3Tick(now,dt);
  if(typeof efek3Tick==='function')efek3Tick(now,dt);
  applyCam();
  if(V3.hq&&V3.post)V3.post.render();
  else V3.ren.render(V3.scene,V3.cam);
  V3.fps.n++;V3.fps.t+=dt;
  if(V3.fps.t>1){V3.fps.v=Math.round(V3.fps.n/V3.fps.t);V3.fps.n=0;V3.fps.t=0;mark('views');}
}
/* Besar putaran dan geseran dihitung dari TINGGI kanvas, bukan dari jumlah
   piksel. Dulu nilainya tetap per piksel (0,006 rad), jadi begitu peta menjadi
   selebar jendela, satu seretan yang sama memutar hampir dua kali lebih jauh
   dan sumbu tegaknya langsung mentok. Pembaginya tinggi kanvas untuk kedua
   sumbu, seperti OrbitControls, supaya rasanya sama di layar mana pun. */
function canvasH(){const e=document.getElementById('map3d');return Math.max(240,e?e.clientHeight:700);}
function rotBy(dx,dy){
  /* Arahnya mengikuti jari, bukan kamera: seret ke kanan memutar cluster ke
     kanan, seret ke bawah mengembalikan pandangan ke arah atas. Sama seperti
     Ctrl+seret di Google Maps, dan sejalan dengan geseran yang menarik tanah. */
  const O=V3.orbit,H=canvasH();
  O.tht+=(dx/H)*3.2; O.pht+=(dy/H)*2.6;
  O.pht=Math.max(0.12,Math.min(Math.PI/2-0.04,O.pht));
  O.th=O.tht;O.ph=O.pht;          /* seretan terasa 1:1, tanpa jeda */
}
/* Titik di tanah yang tertembus sinar dari kursor. Dipakai untuk menggeser
   persis seperti peta: yang ditarik adalah tanahnya, bukan kameranya. */
/* Dibuat saat dipakai, bukan di tingkat berkas: 12_three.js adalah skrip
   klasik yang dimuat sebelum modul mengisi window.THREE, jadi memanggil
   konstruktor Three di sini akan melempar saat berkas dievaluasi. */
let _ray=null,_pl=null,_hit=null;
function groundAt(px,py){
  const cv=document.getElementById('map3d');if(!cv||!V3.cam)return null;
  if(!_ray){_ray=new THREE.Raycaster();_pl=new THREE.Plane(new THREE.Vector3(0,1,0),0);_hit=new THREE.Vector3();}
  const r=cv.getBoundingClientRect();if(r.width<2)return null;
  V3.cam.updateMatrixWorld();
  _pl.constant=-V3.orbit.ty;
  _ray.setFromCamera({x:((px-r.left)/r.width)*2-1,y:-(((py-r.top)/r.height)*2-1)},V3.cam);
  return _ray.ray.intersectPlane(_pl,_hit)?_hit.clone():null;
}
/* Cadangan kalau sinar tidak kena tanah (kamera nyaris sejajar cakrawala):
   satu piksel diubah menjadi meter pada jarak kamera saat ini. Arah tegaknya
   mengikuti arah pandang, jadi menyeret ke bawah menarik tanah ke bawah. */
function panBy(dx,dy){
  const O=V3.orbit,H=canvasH();
  const m=2*O.r*Math.tan((V3.cam?V3.cam.fov:55)*Math.PI/360)/H;
  const c=Math.cos(O.th),s=Math.sin(O.th);
  O.txt-=(dx*c+dy*s)*m; O.tzt+=(dx*s-dy*c)*m;
  O.tx=O.txt;O.tz=O.tzt;
}
/* Geseran sebenarnya: kunci titik tanah di bawah kursor. Dua sinar dihitung
   dari matriks kamera yang sama (sebelum dan sesudah kursor pindah), lalu
   selisihnya dipakai menggeser titik pusat. Karena geserannya mendatar,
   titik itu mendarat tepat di bawah kursor lagi. */
function panPointer(px0,py0,px1,py1,dx,dy){
  const a=groundAt(px0,py0), c=groundAt(px1,py1);
  if(a&&c){
    const wx=a.x-c.x, wz=a.z-c.z, O=V3.orbit;
    if(Math.hypot(wx,wz)<=O.r*0.9){         /* tolak lonjakan saat sinar nyaris sejajar */
      O.txt+=wx;O.tzt+=wz;O.tx=O.txt;O.tz=O.tzt;return;
    }
  }
  panBy(dx,dy);
}
function bindCanvas3(){
  const cv=document.getElementById('map3d');
  let drag=null;
  cv.addEventListener('contextmenu',function(e){e.preventDefault();});
  cv.addEventListener('pointerdown',function(e){
    cv.setPointerCapture(e.pointerId);
    /* Kebiasaan peta, bukan kebiasaan aplikasi 3D: seret biasa menggeser dan
       tanah tetap menempel di bawah kursor, memutar perlu klik kanan, Ctrl,
       atau Shift. Juri lebih terbiasa dengan cara Google Maps. */
    V3.lastInput=performance.now();
    drag={x:e.clientX,y:e.clientY,moved:0,rot:e.shiftKey||e.ctrlKey||e.button===2};
  });
  cv.addEventListener('pointermove',function(e){
    if(!drag)return;
    V3.lastInput=performance.now();
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    drag.moved+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY;
    if(drag.moved>4)cv.style.cursor=drag.rot?'move':'grabbing';
    /* Mode Keliling memakai aturan yang sama dengan Street View: yang ditarik
       pemandangannya, jadi seret ke kanan memutar pandangan ke kiri dan seret
       ke bawah mengangkat pandangan. */
    if(V3.mode==='walk'){V3.walk.yaw+=dx*0.004;V3.walk.pitch=Math.max(-1.2,Math.min(1.2,V3.walk.pitch+dy*0.004));}
    else if(drag.rot)rotBy(dx,dy);
    else panPointer(e.clientX-dx,e.clientY-dy,e.clientX,e.clientY,dx,dy);
  });
  cv.addEventListener('pointerup',function(e){if(drag&&drag.moved<5)pick3(e);drag=null;cv.style.cursor='';});
  cv.addEventListener('pointerleave',function(){drag=null;});
  /* Zoom roda & cubit trackpad.
     Versi lama hanya membaca ARAH deltaY lalu melompat 10% tiap kejadian.
     Trackpad mengirim puluhan kejadian kecil per gerakan, jadi satu cubitan
     langsung melesat. Sekarang besar delta dipakai apa adanya, dinormalkan
     dulu karena satuannya beda-beda (piksel / baris / halaman), dibatasi
     supaya satu lonjakan tidak meloncat, lalu dilicinkan di applyCam(). */
  cv.addEventListener('wheel',function(e){
    e.preventDefault();
    V3.lastInput=performance.now();
    let d=e.deltaY;
    if(e.deltaMode===1)d*=16; else if(e.deltaMode===2)d*=100;
    d=Math.max(-90,Math.min(90,d));
    /* geser mendatar dua jari = geser peta, bukan zoom */
    if(!e.ctrlKey&&Math.abs(e.deltaX)>Math.abs(e.deltaY)*1.6){
      let dx=e.deltaX;if(e.deltaMode===1)dx*=16;else if(e.deltaMode===2)dx*=100;
      panBy(Math.max(-90,Math.min(90,dx)),0);
      return;
    }
    if(V3.mode==='walk'){
      const W=V3.walk,step=-d*0.022;
      W.x+=Math.sin(W.yaw)*step;W.z+=Math.cos(W.yaw)*step;
      W.x=Math.max(-CL.cx-8,Math.min(CL.W-CL.cx+8,W.x));
      W.z=Math.max(-CL.cy-8,Math.min(CL.H-CL.cy+8,W.z));
      return;
    }
    /* cubit (ctrlKey di macOS/Windows) mengirim delta kecil tapi sangat sering */
    const O=V3.orbit;
    /* roda mouse: satu klik ~15%. Dulu 0,0022 yang berarti ~25% sekali klik,
       dan itu terasa meloncat. Cubitan trackpad tetap 0,0034 karena deltanya
       kecil-kecil tapi datang puluhan kali per gerakan. */
    O.rt*=Math.exp(d*(e.ctrlKey?0.0034:0.0014));
    /* dibatasi di sini juga, bukan hanya saat menggambar: tanpa ini satu
       gerakan cepat bisa menembus batas sebelum frame berikutnya jalan */
    O.rt=Math.max(18,Math.min(380,O.rt));
  },{passive:false});
  window.addEventListener('keydown',function(e){
    if(!V3.on||V3.mode!=='walk')return;
    const t=e.target;if(t&&/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName))return;
    const k=e.key.toLowerCase();
    if(/^(w|a|s|d|arrowup|arrowdown|arrowleft|arrowright|shift)$/.test(k)){V3.walk.keys[k]=true;e.preventDefault();}
  });
  window.addEventListener('keyup',function(e){V3.walk.keys[e.key.toLowerCase()]=false;});
}
/* Klik rumah diuji terhadap kotak batas per rumah, bukan ke seluruh mesh:
   geometri rumah sudah digabung jadi beberapa mesh besar, jadi sinar yang
   mengenai mesh tidak bisa lagi memberi tahu rumah mana yang kena. */
function pick3(e){
  const cv=document.getElementById('map3d'),r=cv.getBoundingClientRect();
  const m=new THREE.Vector2(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1);
  V3.raycaster.setFromCamera(m,V3.cam);
  const hit=new THREE.Vector3();let best=null,bd=1e9;
  Object.keys(V3.aabb).forEach(function(id){
    if(!V3.raycaster.ray.intersectBox(V3.aabb[id],hit))return;
    const dd=V3.raycaster.ray.origin.distanceToSquared(hit);
    if(dd<bd){bd=dd;best=id;}
  });
  if(best)openDrawer(best);
}
