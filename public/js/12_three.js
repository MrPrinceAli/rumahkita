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
  orbit:{th:Math.PI*0.27,tht:Math.PI*0.27,ph:0.42,pht:0.42,r:132,rt:132,
         tx:0,txt:0,ty:0,tyt:0,tz:0,tzt:0},
  walk:{x:0,y:0,z:0,yaw:0,pitch:0,keys:{}},
  sun:null,sky:null,post:null,gtao:null,hq:true,fps:{t:0,n:0,v:60}};

/* dunia simulasi (x:0..120, y:0..132, tinggi meter) → ruang Three (Y ke atas) */
function w3(x,y,h){return new THREE.Vector3(x-CL.cx,h||0,y-CL.cy);}
function elevAt(x,y){return elev(Math.max(-10,Math.min(130,x)),Math.max(-10,Math.min(142,y)));}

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
function texRumput(){
  const c=cvs(256,256),x=c.getContext('2d');
  x.fillStyle='#ffffff';x.fillRect(0,0,256,256);
  for(let i=0;i<2600;i++){
    x.strokeStyle='rgba(0,0,0,'+(0.04+Math.random()*0.10)+')';x.lineWidth=1;
    const px=Math.random()*256,py=Math.random()*256;
    x.beginPath();x.moveTo(px,py);x.lineTo(px+(Math.random()-0.5)*3,py-2-Math.random()*3);x.stroke();
  }
  noise(x,256,256,14);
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
    tanahLuar:new THREE.MeshStandardMaterial({color:0xAEBB99,roughness:1,map:tex(rumput,40,44)}),
    /* aspal dibuat agak basah: roughness rendah + sedikit metalness membuat
       jalan memantul langit, seperti pada render arsitektur sehabis hujan */
    aspal:new THREE.MeshStandardMaterial({color:0x5F666E,roughness:0.38,metalness:0.14,
      map:tex(aspal,16,18),roughnessMap:texGrey(aspal,16,18),bumpMap:texGrey(aspal,16,18),bumpScale:0.2}),
    trotoar:new THREE.MeshStandardMaterial({color:0xBFC5CC,roughness:0.68,map:tex(paving,10,2),roughnessMap:texGrey(paving,10,2)}),
    paving:new THREE.MeshStandardMaterial({color:0xD3CEC4,roughness:0.7,map:tex(paving,2.2,2.2),roughnessMap:texGrey(paving,2.2,2.2)}),
    dinding:[dindingMat(0xFFFDF8),dindingMat(0xFFFFFF),dindingMat(0xF9F5EE)],
    lis:mat3(0xFFFFFF,0.78),
    atap:atapMat(0x2E3C5C),
    atapV:[atapMat(0x2B3A5C),atapMat(0x33425F),atapMat(0x26334E)],
    bubungan:mat3(0x1E2940,0.6),
    bingkai:mat3(0x1C2230,0.5,{metalness:0.25}),
    kolom:mat3(0xFBF9F5,0.82),
    bata:new THREE.MeshStandardMaterial({color:0xC0A089,roughness:0.95,map:tex(bata,1,1),bumpMap:texGrey(bata,1,1),bumpScale:0.3}),
    kaca:new THREE.MeshStandardMaterial({color:0x27313F,roughness:0.05,metalness:0.55}),
    kacaNyala:new THREE.MeshStandardMaterial({color:0xF6D79B,emissive:0xFFB347,emissiveIntensity:0.45,roughness:0.35}),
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
    palang:new THREE.MeshStandardMaterial({color:0xffffff,roughness:0.45,metalness:0.2,map:tex(texPalang(),1,1)})
  };
}
function sc(i){return new THREE.Color('rgb('+SC[i].rgb.join(',')+')');}

/* ============================================================
   4. KANTONG GEOMETRI & BENDA BERULANG
   ============================================================ */
let BAG=null,DET=null;
function resetBags(){
  BAG={w0:[],w1:[],w2:[],lis:[],bingkai:[],kolom:[],bata:[],bubungan:[],
       logam:[],tembok:[],ao:[],tandon:[],ac:[],tenda:[],kabel:[],papan:[],batang:[]};
  DET={balus:[],pagar:[],cemara:[],semak:[],mobil:[],bolder:[],manhole:[],
       lampuTiang:[],lampuLengan:[],lampuKepala:[],palmTrunk:[],palmDaun:[],tong:[],
       motorBadan:[],motorRoda:[],motorStang:[],pot:[],potDaun:[],bangku:[],bangkuKaki:[],
       parabola:[],kain:[],tiangPLN:[],wBaju:[],wKulit:[],wGelap:[]};
}
function det(list,x,y,h,sx,sy,sz,ry){list.push([x-CL.cx,h,y-CL.cy,sx==null?1:sx,sy==null?1:sy,sz==null?1:sz,ry||0]);}
function flushBags(S3){
  [['w0',M3.dinding[0]],['w1',M3.dinding[1]],['w2',M3.dinding[2]],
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

/* ============================================================
   6. RUMAH
   ============================================================ */
function house3(h){
  const g=new THREE.Group();
  const base=elevAt(h.cx,h.cy),w=h.w*2,d=9.6;
  const front=h.face==='S'?-1:1;
  const W=BAG[['w0','w1','w2'][(h.no+h.blok.charCodeAt(0))%3]];
  const H1=3.6,H2=3.3,lantai2=h.lantai===2,topZ=lantai2?H1+H2:H1;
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

  /* atap limas + lisplang + talang + bubungan */
  const ov=0.5,rw=topW+ov*2,rd=topD+ov*2,rh=Math.min(rw,rd)*0.27,ins=rd*0.34;
  add3(BAG.lis,boxG(rw,0.22,rd),h.cx,topCy,zTop+0.11,0);
  add3(BAG.logam,boxG(rw,0.14,0.14),h.cx,topCy+front*(rd/2-0.07),zTop+0.02,0);
  const roof=new THREE.Mesh(hipRoofGeo(rw,rd,rh,ins),M3.atap);
  roof.position.copy(w3(h.cx,topCy,zTop+0.22));roof.castShadow=roof.receiveShadow=true;g.add(roof);
  ridgeBars(BAG.bubungan,h.cx,topCy,zTop+0.26,rw,rd,rh,ins);
  g.userData.roof=roof;
  g.userData.atapAsli=M3.atapV[(h.no*2+h.blok.charCodeAt(0))%3];
  roof.material=g.userData.atapAsli;

  /* menara piramida di rumah 2 lantai bernomor genap */
  if(lantai2&&h.no%2===0){
    const tw=Math.min(3.4,topW*0.42);
    add3(W,boxG(tw,1.5,tw),h.cx,topCy,zTop+0.9,0);
    const tr=new THREE.Mesh(hipRoofGeo(tw+0.45,tw+0.45,1.7,(tw+0.45)/2),g.userData.atapAsli);
    tr.position.copy(w3(h.cx,topCy,zTop+1.62));tr.castShadow=true;g.add(tr);
    g.userData.menara=tr;
  }

  /* tandon air + AC: dua benda yang membuat atap terasa Indonesia */
  add3(BAG.lis,boxG(1.5,0.6,1.5),h.cx+(w/2-1.4),topCy-front*(topD/2-1.3),zTop+0.5,0);
  add3(BAG.tandon,cylG(0.62,0.62,1.1,12),h.cx+(w/2-1.4),topCy-front*(topD/2-1.3),zTop+1.3,0);
  add3(BAG.ac,boxG(0.85,0.6,0.32),h.cx-(w/2-0.9),h.cy+front*(d/2-2.2),z0+2.3,0);

  /* ---- fasad ---- */
  const glass=[];
  const fy1=h.cy+front*(d/2+0.07),rotY=front<0?0:Math.PI;
  const gw=0.95,gh=2.3;
  [-0.34,-0.20,0.20,0.34].forEach(function(f){
    const dx=f*w;
    add3(BAG.bingkai,boxG(gw+0.24,gh+0.24,0.1),h.cx+dx,fy1,z0+1.55,0);
    add3(BAG.lis,boxG(gw+0.5,0.14,0.26),h.cx+dx,fy1+front*0.08,z0+0.38,0);
    add3(BAG.lis,boxG(gw+0.5,0.16,0.3),h.cx+dx,fy1+front*0.1,z0+2.82,0);
    glass.push({g:boxG(gw,gh,0.13),m:m4().makeTranslation(h.cx+dx-CL.cx,z0+1.55,fy1+front*0.02-CL.cy)});
  });
  /* pintu, undakan, kanopi berkolom + pediment */
  const dw=1.25;
  add3(BAG.bingkai,boxG(dw,2.4,0.14),h.cx,fy1,z0+1.2,0);
  add3(BAG.lis,boxG(dw+1.6,0.18,0.9),h.cx,fy1+front*0.45,base+0.3,0);
  add3(BAG.lis,boxG(dw+2.2,0.18,0.6),h.cx,fy1+front*0.72,base+0.12,0);
  add3(BAG.lis,boxG(dw+2.9,0.26,2.4),h.cx,fy1+front*1.05,z0+3.05,0);
  add3(BAG.lis,cylG(0.9,0.9,0.5,3),h.cx,fy1+front*0.9,z0+3.35,0,1.6,1,0.7);
  [-1.6,1.6].forEach(function(dx){
    add3(BAG.kolom,cylG(0.17,0.2,2.9,12),h.cx+dx,fy1+front*1.9,z0+1.45,0);
    add3(BAG.lis,boxG(0.46,0.14,0.46),h.cx+dx,fy1+front*1.9,z0+2.95,0);
    add3(BAG.lis,boxG(0.5,0.16,0.5),h.cx+dx,fy1+front*1.9,z0+0.08,0);
  });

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

  /* ---- halaman ---- */
  const sisi=h.no%2?-1:1;
  const cpx=h.cx+sisi*(h.w-2.2),cpy=h.cy+front*(d/2+2.2);
  add3(BAG.lis,boxG(4.4,0.18,4.6),cpx,cpy,base+3.0,0);
  [[-2.0,-2.1],[2.0,-2.1],[-2.0,2.1],[2.0,2.1]].forEach(function(q){
    add3(BAG.kolom,cylG(0.14,0.17,2.95,10),cpx+q[0],cpy+q[1],base+1.5,0);
  });
  g.add(patch3(cpx-2.3,cpy-2.4,cpx+2.3,cpy+2.4,M3.paving,0.05,2));
  if(h.no%3!==0)det(DET.mobil,cpx,cpy,base+0.56,1,1,1,Math.PI/2);

  /* pagar: pilar bata + bidang rendah + daun gerbang besi */
  const fx0=h.cx-h.w-0.8,fx1=h.cx+h.w+0.8,pyf=h.cy+front*(d/2+4.6);
  add3(BAG.lis,boxG(fx1-fx0,0.5,0.2),(fx0+fx1)/2,pyf,base+0.28,0);
  for(let x=fx0;x<=fx1+0.01;x+=2.3)det(DET.pagar,x,pyf,base+0.58,1,1,1,0);
  [-1,1].forEach(function(sg){add3(BAG.logam,boxG(1.46,0.95,0.05),h.cx+sg*0.76,pyf,base+0.58,0);});

  /* taman depan */
  [-1,1].forEach(function(sg){det(DET.cemara,h.cx+sg*(dw/2+1.7),fy1+front*2.7,base+2.2,1,4.4,1,0);});
  for(let x=fx0+1.4;x<fx1-1;x+=2.3)
    if(Math.abs(x-h.cx)>2.2&&Math.abs(x-cpx)>2.6)det(DET.semak,x,pyf-front*1.1,base+0.35,0.9,1,0.9,0);
  if(h.no%4===1)det(DET.tong,h.cx+h.w+0.3,pyf-front*0.9,base+0.4,1,1,1,0);

  /* cincin status */
  const ring=new THREE.Mesh(new THREE.RingGeometry(h.w+2.6,h.w+3.4,40),
    new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.8,side:THREE.DoubleSide}));
  ring.rotation.x=-Math.PI/2;ring.position.copy(w3(h.cx,h.cy,base+0.07));ring.visible=false;
  g.add(ring);g.userData.ring=ring;

  /* kaca digabung per rumah supaya bisa dinyalakan sekaligus */
  const gg=mergeGeos(glass);
  if(gg){const gm=new THREE.Mesh(gg,M3.kaca);g.add(gm);g.userData.glass=gm;}

  /* kotak pilih untuk klik (lihat pick3) */
  V3.aabb[h.id]=new THREE.Box3(
    new THREE.Vector3(h.cx-h.w-1-CL.cx,base,h.cy-d/2-1-CL.cy),
    new THREE.Vector3(h.cx+h.w+1-CL.cx,base+topZ+rh+1.2,h.cy+d/2+1-CL.cy));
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
      S3.add(patch3(0,y+s*5,120,y+s*6.4,M3.trotoar,0.17,26));
      for(let x=0;x<120;x+=10)add3(BAG.lis,boxG(10,0.2,0.18),x+5,y+s*5.05,elevAt(x+5,y)+0.14,0);
    });
    for(let x=2;x<120;x+=6)add3(BAG.lis,boxG(2.4,0.03,0.16),x,y,elevAt(x,y)+0.12,0);
    for(let x=14;x<120;x+=34)det(DET.manhole,x,y-2.6,elevAt(x,y)+0.1,1,1,1,0);
  });
  S3.add(patch3(55,0,65,ROADS[ROADS.length-1]-5,M3.aspal,0.06,22));
  [55,65].forEach(function(x){
    for(let y=0;y<ROADS[1];y+=10)add3(BAG.lis,boxG(0.18,0.2,10),x,y+5,elevAt(x,y+5)+0.14,0);
  });
  ROWS.forEach(function(R){
    const y=R.face==='S'?R.cy+10.5:R.cy-11;
    S3.add(patch3(0,y-1.0,120,y+1.0,M3.trotoar,0.05,22));
  });
  S3.add(patch3(59,4,61,ROADS[1]-5,M3.rumput,0.1,10));
  add3(BAG.lis,cylG(0.18,0.18,9.6,10),60,14,elevAt(60,14)+0.1,Math.PI/2,1,1,0.35);  /* polisi tidur */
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
  }else if(f.t==='kolam'){
    S3.add(patch3(f.x0-1.4,f.y0-1.4,f.x1+1.4,f.y1+1.4,M3.trotoar,0.07,4));
    S3.add(patch3(f.x0+1,f.y0+1,f.x1-1,f.y1-1,M3.air,-0.25,4));
    add3(BAG.lis,boxG(f.x1-f.x0-1.7,0.2,0.15),cx,f.y0+1,b+0.12,0);
    add3(BAG.lis,boxG(f.x1-f.x0-1.7,0.2,0.15),cx,f.y1-1,b+0.12,0);
    [-1,1].forEach(function(s){add3(BAG.logam,cylG(0.05,0.05,1.2,6),cx+s*1.2,f.y0+1.3,b+0.6,0);});
  }else if(f.t==='taman'){
    S3.add(patch3(f.x0,f.y0,f.x1,f.y1,M3.rumput,0.06,6));
    for(let x=f.x0+1.5;x<f.x1-1;x+=3)for(let y=f.y0+1.5;y<f.y1-1;y+=3.5)
      if((Math.round(x)+Math.round(y))%2===0)det(DET.semak,x,y,b+0.35,1,1,1,0);
  }else if(f.t==='balai'){
    const bw=f.x1-f.x0,bd=f.y1-f.y0,rhh=Math.min(bw,bd)*0.3,iin=(bd+1.1)*0.34;
    add3(BAG.w0,boxG(bw,4,bd),cx,cy,b+2,0);
    add3(BAG.lis,boxG(bw+1.1,0.24,bd+1.1),cx,cy,b+4.12,0);
    const r=new THREE.Mesh(hipRoofGeo(bw+1.1,bd+1.1,rhh,iin),M3.atap);
    r.position.copy(w3(cx,cy,b+4.34));r.castShadow=true;S3.add(r);
    ridgeBars(BAG.bubungan,cx,cy,b+4.38,bw+1.1,bd+1.1,rhh,iin);
    for(let x=-bw/2+1;x<=bw/2-0.9;x+=2.6)add3(BAG.kolom,cylG(0.2,0.23,4,12),cx+x,f.y0-0.5,b+2,0);
  }else if(f.t==='musala'){
    add3(BAG.w2,boxG(f.x1-f.x0-2,3.8,f.y1-f.y0-4),cx,cy,b+1.9,0);
    add3(BAG.lis,boxG(f.x1-f.x0-1.4,0.24,f.y1-f.y0-3.4),cx,cy,b+3.9,0);
    const dome=new THREE.Mesh(new THREE.SphereGeometry(2.4,24,14,0,Math.PI*2,0,Math.PI/2),M3.kubah);
    dome.position.copy(w3(cx,cy,b+4.0));dome.castShadow=true;S3.add(dome);
    add3(BAG.w2,cylG(0.6,0.7,6.5,12),f.x0+1.4,f.y0+1.6,b+3.25,0);
    const mk=new THREE.Mesh(new THREE.ConeGeometry(0.95,1.5,12),M3.kubah);
    mk.position.copy(w3(f.x0+1.4,f.y0+1.6,b+7.2));mk.castShadow=true;S3.add(mk);
  }
}
function wall3(x0,y0,x1,y1,hh,t){
  const len=Math.hypot(x1-x0,y1-y0),cx=(x0+x1)/2,cy=(y0+y1)/2;
  const ry=-Math.atan2(y1-y0,x1-x0),b=elevAt(cx,cy);
  add3(BAG.tembok,boxG(len,hh,t),cx,cy,b+hh/2,ry);
  add3(BAG.lis,boxG(len,0.16,t+0.16),cx,cy,b+hh+0.08,ry);
}
/* ===================== GERBANG CLUSTER =====================
   Gerbang adalah pusat cerita produk ini: palang MENAHAN kendaraan keluar
   saat Siaga 2, dan menahan keduanya saat terkunci. Karena itu animasinya
   dibuat membaca S.gate, bukan berjalan sendiri — yang terlihat di panggung
   memang aturan yang sedang berlaku.
     terbuka  → kedua palang melayani kendaraan seperti biasa
     ditahan  → palang KELUAR tetap turun, mobil mengantre; masuk tetap boleh
     terkunci → kedua palang turun, tidak ada yang lewat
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
  g.position.copy(w3(px,0,b+1.05));
  const L=4.6;
  const arm=new THREE.Mesh(boxG(L,0.16,0.16),M3.palang);
  arm.position.x=arah*L/2;arm.castShadow=true;g.add(arm);
  const tiang=new THREE.Mesh(cylG(0.13,0.15,1.1,10),M3.logam);
  tiang.position.y=-0.5;g.add(tiang);
  const box=new THREE.Mesh(boxG(0.42,0.6,0.42),mat3(0xD9D9DC,0.5,{metalness:0.3}));
  box.position.y=-0.15;box.castShadow=true;g.add(box);
  return {grp:g,arm:arm,arah:arah,buka:0};
}
function gate3(S3){
  const b=elevAt(60,0);
  /* --- gapura: dua pilar besar + balok lintang + papan nama --- */
  [53.6,66.4].forEach(function(x){
    add3(BAG.bata,boxG(2.1,5.8,2.1),x,0,b+2.9,0);
    add3(BAG.lis,boxG(2.7,0.32,2.7),x,0,b+5.96,0);
    add3(BAG.lis,boxG(1.6,0.55,1.6),x,0,b+6.4,0);
    add3(BAG.bata,boxG(0.75,0.75,0.75),x,0,b+6.9,0);
  });
  add3(BAG.lis,boxG(15.0,1.15,1.2),60,0,b+5.55,0);
  add3(BAG.papan,boxG(9.4,1.45,0.3),60,0,b+5.56,0.0);
  add3(BAG.lis,boxG(15.0,0.34,1.6),60,0,b+6.25,0);

  /* --- pulau pemisah jalur masuk & keluar --- */
  S3.add(patch3(59.2,-3.2,60.8,6.2,M3.trotoar,0.18,4));
  /* kanstin dipecah per ruas: satu balok panjang akan melayang di satu ujung
     karena tanah cluster miring ke barat */
  for(let yy=-3.0;yy<6.0;yy+=1.6)
    add3(BAG.lis,boxG(1.7,0.2,1.6),60,yy+0.8,elevAt(60,yy+0.8)+0.2,0);
  det(DET.semak,60,4.4,b+0.42,0.65,0.8,0.65,0);
  det(DET.semak,60,1.2,b+0.42,0.65,0.8,0.65,0);

  /* --- jalan umum di depan gerbang: tanpa ini gapura berdiri di tengah
         rumput dan tidak terbaca sebagai pintu masuk perumahan --- */
  S3.add(patch3(-24,-23,144,-13,M3.aspal,0.06,30));
  [-13,-23].forEach(function(yy){
    for(let x=-24;x<144;x+=12)add3(BAG.lis,boxG(12,0.2,0.18),x+6,yy+(yy<-20?-0.05:0.05),elevAt(x+6,yy)+0.14,0);
    S3.add(patch3(-24,yy<-20?yy-1.4:yy,144,yy<-20?yy:yy+1.4,M3.trotoar,0.17,30));
  });
  for(let x=-20;x<144;x+=6)
    if(x<50||x>70)add3(BAG.lis,boxG(2.4,0.03,0.16),x,-18,elevAt(x,-18)+0.12,0);
  /* mulut gerbang menyambung ke jalan umum */
  S3.add(patch3(54.4,-13,65.6,0,M3.aspal,0.06,10));
  [54.4,65.6].forEach(function(x){
    for(let yy=-13;yy<0;yy+=6.5)add3(BAG.lis,boxG(0.18,0.2,6.5),x,yy+3.25,elevAt(x,yy+3.25)+0.14,0);
  });
  for(let i=0;i<5;i++){const yy=-12+i*2.4;                       /* zebra cross */
    add3(BAG.lis,boxG(0.55,0.03,1.4),57.3,yy,elevAt(57.3,yy)+0.12,Math.PI/2);}

  /* --- garis berhenti --- */
  add3(BAG.lis,boxG(3.6,0.03,0.3),57.3,-3.9,b+0.12,0);
  add3(BAG.lis,boxG(3.6,0.03,0.3),62.7,3.9,b+0.12,0);

  /* --- pos satpam: bangunan kecil beratap limas, menghadap jalur keluar --- */
  const px=67.6,py=4.6,pb=elevAt(px,py);
  S3.add(patch3(px-2.4,py-2.8,px+2.4,py+2.8,M3.paving,0.06,2));
  add3(BAG.lis,boxG(4.0,0.35,4.6),px,py,pb+0.17,0);
  add3(BAG.w1,boxG(3.4,2.7,4.0),px,py,pb+1.7,0);
  add3(BAG.bingkai,boxG(0.1,1.15,2.4),px-1.75,py,pb+2.05,0);     /* jendela loket */
  add3(BAG.lis,boxG(0.5,0.12,2.6),px-2.0,py,pb+1.42,0);          /* meja loket */
  add3(BAG.bingkai,boxG(0.95,2.0,0.1),px+0.6,py+2.05,pb+1.35,0); /* pintu */
  add3(BAG.lis,boxG(4.6,0.22,5.2),px,py,pb+3.16,0);
  const atapPos=new THREE.Mesh(hipRoofGeo(4.6,5.2,1.4,1.8),M3.atap);
  atapPos.position.copy(w3(px,py,pb+3.27));atapPos.castShadow=true;S3.add(atapPos);
  ridgeBars(BAG.bubungan,px,py,pb+3.31,4.6,5.2,1.4,1.8);
  add3(BAG.papan,boxG(1.6,0.4,0.08),px-1.76,py,pb+2.95,0);       /* papan "POS SATPAM" */

  /* --- bolder & lampu gerbang --- */
  [56.0,58.4,61.6,64.0].forEach(function(x){det(DET.bolder,x,-6.4,b+0.5,1,1,1,0);});

  /* --- palang portal: masuk (kiri) & keluar (kanan) --- */
  const pMasuk=palang3(55.0,b,1), pKeluar=palang3(65.0,b,-1);
  S3.add(pMasuk.grp);S3.add(pKeluar.grp);

  /* --- kendaraan yang keluar-masuk + satpam penjaga --- */
  const mIn=mobil3(0xE3E5E9), mOut=mobil3(0x2F4A7A);
  S3.add(mIn);S3.add(mOut);
  const guard=person3(S3,0x1D4ED8,true);

  return {
    palang:{masuk:pMasuk,keluar:pKeluar},
    jalur:[
      {p:pMasuk,mobil:mIn, x:57.3, dir: 1, stop:-3.9, y:-26, spd:6.5, fase:'jalan', jeda:0},
      {p:pKeluar,mobil:mOut,x:62.7, dir:-1, stop: 3.9, y: 30, spd:6.0, fase:'jalan', jeda:4}
    ],
    satpam:guard, sx:px-2.6, sy:py, gerak:0, b:b
  };
}
/* Satu langkah animasi gerbang. Dipanggil dari sync3(). */
function gateTick(dt){
  const G=V3.gate;if(!G||!G.jalur)return;
  const izin={1:S.gate!=='terkunci', '-1':S.gate==='terbuka'};
  let adaAntre=false;
  G.jalur.forEach(function(L){
    const boleh=L.dir>0?izin[1]:izin['-1'];
    const jarak=(L.stop-L.y)*L.dir;          /* >0 = belum sampai garis henti */
    if(L.fase==='jalan'){
      if(jarak>0.1)L.y+=L.dir*L.spd*dt;
      else {L.y=L.stop;L.fase='tunggu';}
    }else if(L.fase==='tunggu'){
      if(!boleh)adaAntre=true;
      if(boleh&&L.p.buka>0.88)L.fase='lewat';
    }else if(L.fase==='lewat'){
      L.y+=L.dir*L.spd*dt;
      if((L.stop-L.y)*L.dir<-14)L.fase='pergi';
    }else{
      L.y+=L.dir*L.spd*dt;
      if(Math.abs(L.y-L.stop)>34){L.jeda-=dt;
        if(L.jeda<=0){L.y=L.stop-L.dir*26;L.fase='jalan';L.jeda=5+Math.random()*7;}}
    }
    /* palang naik hanya saat ada kendaraan dekat DAN aturan mengizinkan */
    const dekat=Math.abs(L.y-L.stop)<9&&L.fase!=='pergi';
    const target=(dekat&&boleh)?1:0;
    L.p.buka+=(target-L.p.buka)*Math.min(1,dt*3.2);
    L.p.grp.rotation.z=L.p.arah*-L.p.buka*Math.PI*0.48;
    const yy=L.y,b=elevAt(L.x,yy);
    L.mobil.position.copy(w3(L.x,yy,b));
    L.mobil.rotation.y=L.dir>0?0:Math.PI;
  });
  /* satpam: keluar dari pos menghampiri palang saat ada yang tertahan */
  const t=(adaAntre?1:0);
  G.gerak+=(t-G.gerak)*Math.min(1,dt*1.6);
  const gx=G.sx+(64.6-G.sx)*G.gerak, gy=G.sy+(2.2-G.sy)*G.gerak;
  G.satpam.position.copy(w3(gx,gy,elevAt(gx,gy)));
  G.satpam.rotation.y=Math.PI*(G.gerak>0.5?1.35:0.75);
}function trees3(S3){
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

  /* --- per rumah: motor, pot, jemuran, parabola, tenda teras --- */
  HL.forEach(function(h,i){
    const base=elevAt(h.cx,h.cy),front=h.face==='S'?-1:1,d=9.6;
    const fy=h.cy+front*(d/2+0.07);
    /* motor parkir di halaman */
    if(i%2===0)motorAt(h.cx-h.w*0.55,fy+front*2.9,base,front<0?0.25:Math.PI+0.25);
    /* pot tanaman mengapit teras */
    [-1,1].forEach(function(sg){
      const px=h.cx+sg*2.35,py=fy+front*1.5;
      det(DET.pot,px,py,base+0.62,1,1,1,0);
      det(DET.potDaun,px,py,base+0.95,1,1,1,0);
    });
    /* jemuran di halaman belakang */
    if(i%3!==2){
      const by=h.cy-front*(d/2+2.6);
      [-2.2,2.2].forEach(function(o){add3(BAG.logam,cylG(0.05,0.06,2.1,6),h.cx+o,by,base+1.05,0);});
      add3(BAG.kabel,boxG(4.4,0.035,0.035),h.cx,by,base+2.0,0);
      for(let k=-1;k<=1;k++)det(DET.kain,h.cx+k*1.25,by,base+1.65,1,1,1,0);
    }
    /* parabola & tenda teras pada sebagian rumah */
    if(i%4===1)det(DET.parabola,h.cx+h.w*0.6,h.cy-front*2.0,base+(h.lantai===2?7.6:4.3),1,1,1,0);
    if(i%5===3){
      const t=add3(BAG.tenda,new THREE.PlaneGeometry(4.4,1.7),h.cx,fy+front*1.0,base+3.0,0);
      t.m.multiply(m4().makeRotationX(front<0?-1.32:1.32));
    }
  });

  /* --- bangku taman & lapangan --- */
  [[46,56,0],[52,58,Math.PI/2],[108,66,0],[112,80,Math.PI/2],[100,58,0],[48,116,0]].forEach(function(q){
    const b=elevAt(q[0],q[1]);
    det(DET.bangku,q[0],q[1],b+0.45,1,1,1,q[2]);
    [-0.6,0.6].forEach(function(o){
      det(DET.bangkuKaki,q[0]+Math.cos(q[2])*o,q[1]+Math.sin(q[2])*o,b+0.21,1,1,1,q[2]);
    });
  });

  /* --- pos ronda + papan nama cluster di gerbang --- */
  const gb=elevAt(52,8);
  add3(BAG.kolom,cylG(0.12,0.14,2.3,8),50.4,6.6,gb+1.15,0);
  add3(BAG.kolom,cylG(0.12,0.14,2.3,8),53.6,6.6,gb+1.15,0);
  add3(BAG.kolom,cylG(0.12,0.14,2.3,8),50.4,9.8,gb+1.15,0);
  add3(BAG.kolom,cylG(0.12,0.14,2.3,8),53.6,9.8,gb+1.15,0);
  add3(BAG.lis,boxG(4.0,0.18,4.0),52,8.2,gb+2.4,0);
  const atapRonda=new THREE.Mesh(hipRoofGeo(4.2,4.2,1.1,2.1),M3.atap);
  atapRonda.position.copy(w3(52,8.2,gb+2.5));atapRonda.castShadow=true;
  add3(BAG.batang,boxG(3.2,0.1,0.45),52,8.2,gb+0.5,0);
  orangAt(52.8,7.4,gb,Math.PI*0.9);
  /* papan nama */
  add3(BAG.bata,boxG(0.5,2.0,0.5),70.5,2.0,elevAt(70.5,2)+1.0,0);
  add3(BAG.bata,boxG(0.5,2.0,0.5),76.5,2.0,elevAt(76.5,2)+1.0,0);
  add3(BAG.papan,boxG(6.6,1.5,0.22),73.5,2.0,elevAt(73.5,2)+2.1,0);

  /* --- warga latar: kelompok kecil di tempat-tempat wajar --- */
  const b1=elevAt(109,62);
  orangAt(107.5,60.5,b1,Math.PI*0.3);orangAt(108.8,61.8,b1,Math.PI*1.25);
  const b2=elevAt(109,84);
  orangAt(108,83,b2,Math.PI*0.1);orangAt(109.4,84.4,b2,Math.PI*1.1);orangAt(110.6,83.2,b2,Math.PI*0.7);
  orangAt(46.6,56.6,elevAt(46.6,56.6),Math.PI*0.5);
  orangAt(112,80.8,elevAt(112,80.8),Math.PI*1.6);
  HL.forEach(function(h,i){
    if(i%4!==0)return;
    const front=h.face==='S'?-1:1,base=elevAt(h.cx,h.cy);
    orangAt(h.cx+1.9,h.cy+front*(9.6/2+4.0),base,front<0?0.4:Math.PI+0.4);
  });
  /* anak-anak di taman bermain */
  orangAt(106.5,70.5,elevAt(106.5,70.5),Math.PI*0.2,0.72);
  orangAt(108.2,72.6,elevAt(108.2,72.6),Math.PI*1.4,0.7);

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
  V3.lalu=[{g:grpM,road:ROADS[0],spd:7.5,off:-2.4,t:10},{g:grpC,road:ROADS[1],spd:5.5,off:2.4,t:70}];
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
function build3(){
  const S3=new THREE.Scene();
  const sunDir=new THREE.Vector3(82,58,96).normalize();
  const pm=new THREE.PMREMGenerator(V3.ren);
  if(THREEX&&THREEX.Sky){
    /* Langit fisik (hamburan Rayleigh + Mie) dengan piringan matahari. Inilah
       sumber cahaya lingkungan sebenarnya: pantulan di kaca, mobil, dan aspal
       basah berasal dari sini, bukan dari warna tebakan. */
    const sky=new THREEX.Sky();sky.scale.setScalar(20000);
    const u=sky.material.uniforms;
    u.turbidity.value=4.0;u.rayleigh.value=1.5;
    u.mieCoefficient.value=0.004;u.mieDirectionalG.value=0.8;
    u.sunPosition.value.copy(sunDir);
    S3.add(sky);V3.sky=sky;
    const envScene=new THREE.Scene();
    const sky2=new THREEX.Sky();sky2.scale.setScalar(20000);
    sky2.material.uniforms.turbidity.value=4.0;
    sky2.material.uniforms.rayleigh.value=1.5;
    sky2.material.uniforms.mieCoefficient.value=0.004;
    sky2.material.uniforms.mieDirectionalG.value=0.8;
    sky2.material.uniforms.sunPosition.value.copy(sunDir);
    envScene.add(sky2);
    S3.environment=pm.fromScene(envScene).texture;
    /* Langit fisik memancarkan nilai radiansi jauh di atas 1. Pada 0.26,
       cahaya lingkungannya setara matahari dan setiap bayangan langsung
       terisi penuh sampai tak terlihat. Nilai kecil ini yang benar. */
    S3.environmentIntensity=0.075;
  }else{
    const skyT=tex(skyCanvas(),1,1);
    skyT.mapping=THREE.EquirectangularReflectionMapping;
    S3.background=skyT;
    S3.environment=pm.fromEquirectangular(skyT).texture;
  }
  pm.dispose();
  S3.fog=new THREE.Fog(0xCFE0F0,280,650);

  /* langit sudah menyumbang cahaya ambient lewat environment, jadi lampu
     hemisfer tinggal jadi pengisi tipis saja */
  S3.add(new THREE.HemisphereLight(0xD8EAFF,0xC9CDB8,0.12));
  const sun=new THREE.DirectionalLight(0xFFE9C4,3.4);
  sun.position.set(82,58,96);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  const dd=102;Object.assign(sun.shadow.camera,{left:-dd,right:dd,top:dd,bottom:-dd,near:1,far:360});
  sun.shadow.camera.updateProjectionMatrix();
  /* normalBias besar menghapus bayangan kontak benda tipis (pagar, tiang) */
  sun.shadow.bias=-0.0002;sun.shadow.normalBias=0.03;
  S3.add(sun);S3.add(sun.target);V3.sun=sun;
  /* cahaya isi tanpa bayangan: blok A/C menghadap utara, B/D ke selatan */
  const fill=new THREE.DirectionalLight(0xDCE8FF,0.22);fill.position.set(-60,45,70);S3.add(fill);

  resetBags();V3.aabb={};V3.houses={};

  S3.add(patch3(-60,-60,180,200,M3.tanahLuar,-0.02,26));
  S3.add(patch3(0,0,120,CL.H,M3.rumput,0.01,44));
  street3(S3);
  S3.add(patch3(SALURAN.x0,-4,SALURAN.x1,CL.H+4,M3.air,-0.55,26));
  const tkMat=new THREE.MeshStandardMaterial({color:0x2DBFA8,roughness:.9,transparent:true,opacity:.42});
  S3.add(patch3(TK.x0,TK.y0,TK.x1,TK.y1,tkMat,0.08,6));

  [[0,0,55,0],[65,0,120,0],[120,0,120,CL.H],[0,CL.H,120,CL.H],[0,0,0,CL.H]]
    .forEach(function(q){wall3(q[0],q[1],q[2],q[3],2.3,0.45);});
  FAC.forEach(function(f){fac3(S3,f);});
  S3.add(patch3(JOG[0][0],JOG[0][1]-0.7,JOG[1][0],JOG[1][1]+0.7,M3.jogging,0.07,10));
  S3.add(patch3(JOG[3][0]-0.7,JOG[0][1],JOG[3][0]+0.7,JOG[2][1],M3.jogging,0.07,10));

  HL.forEach(function(h){const g=house3(h);S3.add(g);V3.houses[h.id]=g;});

  V3.gate=gate3(S3);
  trees3(S3);lamps3();
  life3().forEach(function(o){S3.add(o);});

  flushBags(S3);flushDet(S3);

  const wg=new THREE.PlaneGeometry(190,210,1,1);wg.rotateX(-Math.PI/2);
  const water=new THREE.Mesh(wg,M3.banjir);water.position.set(0,0,6);water.visible=false;
  S3.add(water);V3.water=water;
  V3.rain=rain3(S3);
  V3.npc=people3(S3,24);
  V3.sp=person3(S3,0x1D4ED8,true);
  V3.intr=person3(S3,0x3A3F4A);V3.intr.visible=false;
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
      const lit=h.fire||(h.power&&(h.lamp||h.lampN||!h.kosong));
      g.userData.glass.material=lit?M3.kacaNyala:M3.kaca;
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
    v.t+=dt3*v.spd;
    const span=132;
    let x=((v.t%span)+span)%span;
    const maju=v.spd>6;                       /* motor ke timur, mobil ke barat */
    const wx=maju?x:(120-x*0.92);
    const wy=v.road+v.off;
    v.g.position.copy(w3(wx,wy,elevAt(wx,wy)));
    v.g.rotation.y=maju?Math.PI/2:-Math.PI/2;
  });
  V3.sun.position.set(82+Math.sin(t*0.05)*5,58,96);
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
function walkFromGate(){V3.walk.x=60-CL.cx;V3.walk.z=12-CL.cy;V3.walk.yaw=Math.PI;V3.walk.pitch=-0.04;}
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
  sync3(now,dt);applyCam();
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
    drag={x:e.clientX,y:e.clientY,moved:0,rot:e.shiftKey||e.ctrlKey||e.button===2};
  });
  cv.addEventListener('pointermove',function(e){
    if(!drag)return;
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
