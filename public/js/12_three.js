/* ===================== PETA 3D (F-26) =====================
   Tampilan 3D cluster yang bisa diputar 360° dan dijelajahi dari
   ketinggian mata ("Keliling"). Three.js dimuat sebagai ES module dari
   CDN oleh <script type="module"> di index.html, lalu memanggil
   three3DBoot(). Tanpa langkah build.

   Keputusan penting: peta 2D TIDAK diganti, hanya ditambah. Kalau
   Three.js gagal dimuat, kartu grafis lemah, atau fps turun di laptop
   presentasi, tombol 3D nonaktif / bisa dimatikan dan seluruh demo
   tetap berjalan di peta isometrik. Tidak ada logika simulasi yang
   pindah ke sini — modul ini hanya MENGGAMBAR keadaan S/H/HL.

   Sumber geometri sama persis dengan peta 2D (HD, ROWS, FAC, TREES,
   LAMPS, elev()), jadi tidak ada data denah yang diduplikasi.
   ========================================================== */
const V3={on:false,ready:false,failed:false,mode:'orbit',
  scene:null,cam:null,ren:null,raycaster:null,clock:0,
  houses:{},npc:null,sp:null,intr:null,water:null,rain:null,fireLight:null,
  orbit:{th:Math.PI*0.27,ph:0.42,r:132,tx:0,ty:0,tz:0},
  walk:{x:0,y:0,z:0,yaw:0,pitch:0,keys:{}},
  sun:null,hemi:null,fps:{t:0,n:0,v:60}};

/* dunia simulasi (x:0..120, y:0..132, tinggi meter) → ruang Three (Y ke atas) */
function w3(x,y,h){return new THREE.Vector3(x-CL.cx,h||0,y-CL.cy);}
function elevAt(x,y){return elev(Math.max(-10,Math.min(130,x)),Math.max(-10,Math.min(142,y)));}

/* Bidang tanah yang MENGIKUTI kontur. Dipakai untuk rumput, jalan, lapangan —
   supaya kemiringan ke barat terlihat nyata dan genangan banjir masuk akal. */
function patch3(x0,y0,x1,y1,mat,off,seg){
  seg=seg||1;
  const g=new THREE.PlaneGeometry(x1-x0,y1-y0,seg,seg);
  g.rotateX(-Math.PI/2);
  const p=g.attributes.position,cx=(x0+x1)/2,cy=(y0+y1)/2;
  for(let i=0;i<p.count;i++){
    const wx=cx+p.getX(i),wy=cy+p.getZ(i);
    p.setY(i,elevAt(wx,wy)+(off||0));
  }
  g.computeVertexNormals();
  const m=new THREE.Mesh(g,mat);
  m.position.set(cx-CL.cx,0,cy-CL.cy);
  m.receiveShadow=true;
  return m;
}
function mat3(color,rough,opts){
  return new THREE.MeshStandardMaterial(Object.assign({color:color,roughness:rough==null?0.92:rough,metalness:0},opts||{}));
}

/* ---------- bahan (dibuat sekali, dipakai ulang) ---------- */
let M3=null;
function makeMats(){
  M3={
    rumput:mat3(0xC6D8B8),
    tanahLuar:mat3(0xCFD8C8),
    aspal:mat3(0x9AA3AD,0.98),
    beton:mat3(0xCBD2D9,0.95),
    trotoar:mat3(0xDCE1E6,0.95),
    /* Gaya modern klasik: dinding plester putih hangat, atap limas biru tua. */
    dinding:[mat3(0xFFFDF8,0.82),mat3(0xFFFFFF,0.82),mat3(0xFAF7F1,0.82)],
    lis:mat3(0xFFFFFF,0.8),                 /* lis/cornice horizontal */
    atap:mat3(0x2E3C5C,0.62,{side:2}),
    atapV:[mat3(0x2B3A5C,0.6,{side:2}),mat3(0x33425F,0.62,{side:2}),mat3(0x27344F,0.58,{side:2})],
    atapTepi:mat3(0xFFFFFF,0.8),            /* lisplang putih di bawah atap */
    bingkai:mat3(0x1C2230,0.55),            /* kusen & railing besi hitam */
    kolom:mat3(0xFBF9F5,0.85),
    cemara:mat3(0x3F6B4A,0.95),
    paving:mat3(0xD7D2C8,0.95),
    kaca:new THREE.MeshStandardMaterial({color:0x2C3747,roughness:0.08,metalness:0.35}),
    kacaNyala:new THREE.MeshStandardMaterial({color:0xF6D79B,emissive:0xFFB347,emissiveIntensity:0.42,roughness:0.35}),
    pintu:mat3(0x8A6A4A,0.8),
    pagar:mat3(0xE4E7EB,0.9),
    tiang:mat3(0x9BA3AC,0.7,{metalness:0.3}),
    batang:mat3(0x8B6F5C,0.95),
    daun:mat3(0x6E9E79,0.95),
    air:new THREE.MeshStandardMaterial({color:0x4C8FD6,roughness:0.12,metalness:0.2,transparent:true,opacity:0.72}),
    banjir:new THREE.MeshStandardMaterial({color:0x3B7FC4,roughness:0.1,metalness:0.15,transparent:true,opacity:0.6}),
    tembok:mat3(0xD8DEE6,0.95),
    lapangan:mat3(0x6E93B8,0.95),
    bermain:mat3(0xD9C9A6,0.95),
    kubah:mat3(0x7FB3A8,0.6,{metalness:0.2}),
    jogging:mat3(0xC98A5E,0.95),
    lampuKepala:new THREE.MeshStandardMaterial({color:0xFFF3D0,emissive:0xFFD98A,emissiveIntensity:0.7,roughness:0.4})
  };
}
function sc(i){return new THREE.Color('rgb('+SC[i].rgb.join(',')+')');}

/* Langit bergradasi dari satu canvas kecil. Di mode Keliling, latar warna
   rata langsung terasa palsu; gradasi biru→putih sudah cukup meyakinkan. */
function skyTex(){
  const c=document.createElement('canvas');c.width=4;c.height=256;
  const g=c.getContext('2d').createLinearGradient(0,0,0,256);
  g.addColorStop(0,'#6FA8DC');g.addColorStop(0.45,'#AFCFEA');g.addColorStop(0.72,'#DCE9F5');g.addColorStop(1,'#EFF3F6');
  const x=c.getContext('2d');x.fillStyle=g;x.fillRect(0,0,4,256);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;
  t.mapping=THREE.EquirectangularReflectionMapping;
  return t;
}

/* ---------- bangun scene ---------- */
function build3(){
  const S3=new THREE.Scene();
  S3.background=skyTex();
  S3.fog=new THREE.Fog(0xD6E4F2,230,520);

  const hemi=new THREE.HemisphereLight(0xD8EAFF,0xC9CDB8,0.95);S3.add(hemi);V3.hemi=hemi;
  const sun=new THREE.DirectionalLight(0xFFF4DE,2.7);
  sun.position.set(46,92,62);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  const d=95;Object.assign(sun.shadow.camera,{left:-d,right:d,top:d,bottom:-d,near:10,far:260});
  sun.shadow.bias=-0.0006;sun.shadow.normalBias=0.6;
  S3.add(sun);S3.add(sun.target);V3.sun=sun;
  /* Cahaya isi dari arah berlawanan, tanpa bayangan. Rumah menghadap dua arah
     (blok A/C ke utara, B/D ke selatan), jadi separuhnya selalu membelakangi
     matahari — tanpa ini fasad mereka terbaca kelabu kotor, bukan putih. */
  const fill=new THREE.DirectionalLight(0xDCE8FF,0.55);
  fill.position.set(-60,45,70);S3.add(fill);

  /* tanah luar + rumput cluster */
  S3.add(patch3(-60,-60,180,200,M3.tanahLuar,-0.02,24));
  S3.add(patch3(0,0,120,CL.H,M3.rumput,0.01,40));

  /* jalan utama, boulevard gerbang, jalur belakang */
  ROADS.forEach(function(y){S3.add(patch3(0,y-5,120,y+5,M3.aspal,0.06,24));
    S3.add(patch3(0,y-6.2,120,y-5,M3.trotoar,0.14,24));
    S3.add(patch3(0,y+5,120,y+6.2,M3.trotoar,0.14,24));});
  S3.add(patch3(55,0,65,ROADS[ROADS.length-1]-5,M3.aspal,0.06,20));
  ROWS.forEach(function(R){const y=R.face==='S'?R.cy+10.5:R.cy-11;S3.add(patch3(0,y-1.6,120,y+1.6,M3.beton,0.05,20));});
  S3.add(patch3(59,4,61,ROADS[1]-5,M3.rumput,0.1,8));   /* median boulevard */

  /* saluran air barat + titik kumpul */
  const sal=patch3(SALURAN.x0,-4,SALURAN.x1,CL.H+4,M3.air,-0.55,24);S3.add(sal);
  const tkMat=new THREE.MeshStandardMaterial({color:0x2DBFA8,roughness:.9,transparent:true,opacity:.45});
  S3.add(patch3(TK.x0,TK.y0,TK.x1,TK.y1,tkMat,0.08,6));

  /* tembok perimeter */
  [[0,0,55,0],[65,0,120,0],[120,0,120,CL.H],[0,CL.H,120,CL.H],[0,0,0,CL.H]].forEach(function(w){
    wall3(S3,w[0],w[1],w[2],w[3],2.3,0.45,M3.tembok);
  });

  /* fasilitas umum */
  FAC.forEach(function(f){fac3(S3,f);});
  S3.add(patch3(JOG[0][0],JOG[0][1]-0.6,JOG[1][0],JOG[1][1]+0.6,M3.jogging,0.07,10));
  S3.add(patch3(JOG[3][0]-0.6,JOG[0][1],JOG[3][0]+0.6,JOG[2][1],M3.jogging,0.07,10));

  /* 20 rumah. Detail yang berulang (balkon, kolom, pagar, cemara, mobil)
     dikumpulkan dulu lalu dibuat sekali sebagai InstancedMesh di buildDet(),
     supaya jumlah draw call tidak meledak walau detailnya bertambah banyak. */
  Object.keys(DET).forEach(function(k){DET[k].length=0;});
  HL.forEach(function(h){const g=house3(h);S3.add(g);V3.houses[h.id]=g;});
  buildDet(S3);

  /* pos satpam & gerbang */
  const pos=box3m(68.25,6.5,3.5,4,2.8,M3.beton);S3.add(pos);
  V3.gate=gate3(S3);

  /* pohon & lampu (instanced agar ringan) */
  trees3(S3);lamps3(S3);

  /* air banjir: satu bidang datar yang naik-turun. Karena tanahnya miring,
     sisi barat otomatis terendam lebih dulu — itu inti Cerita 2. */
  const wg=new THREE.PlaneGeometry(190,210,1,1);wg.rotateX(-Math.PI/2);
  const water=new THREE.Mesh(wg,M3.banjir);water.position.set(0,0,6);water.visible=false;
  S3.add(water);V3.water=water;

  /* hujan */
  V3.rain=rain3(S3);

  /* orang: warga, satpam, terduga */
  V3.npc=people3(S3,24,0x334155);
  V3.sp=person3(S3,0x1D4ED8);
  V3.intr=person3(S3,0xB91C1C);V3.intr.visible=false;

  /* satu lampu titik dipakai ulang untuk efek api */
  const fl=new THREE.PointLight(0xFF7A2A,0,38,2);fl.visible=false;S3.add(fl);V3.fireLight=fl;

  return S3;
}
function wall3(S3,x0,y0,x1,y1,h,t,m){
  const len=Math.hypot(x1-x0,y1-y0),cx=(x0+x1)/2,cy=(y0+y1)/2;
  const g=new THREE.BoxGeometry(len,h,t);
  const mesh=new THREE.Mesh(g,m);
  mesh.position.copy(w3(cx,cy,elevAt(cx,cy)+h/2));
  mesh.rotation.y=-Math.atan2(y1-y0,x1-x0);
  mesh.castShadow=true;mesh.receiveShadow=true;S3.add(mesh);
  return mesh;
}
function box3m(cx,cy,w,d,h,m,yoff){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);
  mesh.position.copy(w3(cx,cy,elevAt(cx,cy)+h/2+(yoff||0)));
  mesh.castShadow=true;mesh.receiveShadow=true;
  return mesh;
}

/* Atap limas (hip roof). Kalau `inset` mencapai setengah sisi terpendek,
   punggungannya menyusut jadi satu titik → atap piramida, persis menara-menara
   kecil di rumah bergaya modern klasik.
   Arah hadap tiap sisi dihitung, bukan ditebak: urutan simpul dibalik bila
   normalnya menghadap ke dalam, jadi tidak ada bidang atap yang gelap. */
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
  const C=[0,hh/3,0],pos=[];
  tris.forEach(function(t){
    const u=[t[1][0]-t[0][0],t[1][1]-t[0][1],t[1][2]-t[0][2]];
    const v=[t[2][0]-t[0][0],t[2][1]-t[0][1],t[2][2]-t[0][2]];
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const c=[(t[0][0]+t[1][0]+t[2][0])/3-C[0],(t[0][1]+t[1][1]+t[2][1])/3-C[1],(t[0][2]+t[1][2]+t[2][2])/3-C[2]];
    if(n[0]*c[0]+n[1]*c[1]+n[2]*c[2]<0){const tmp=t[1];t[1]=t[2];t[2]=tmp;}
    t.forEach(function(q){pos.push(q[0],q[1],q[2]);});
  });
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.computeVertexNormals();
  return g;
}
/* Jendela melengkung (arch). Geometri di-cache per ukuran supaya 20 rumah
   berbagi buffer yang sama. */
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
/* Kumpulan detail yang berulang di semua rumah. Dibuat sekali sebagai
   InstancedMesh di akhir supaya jumlah draw call tetap rendah. */
const DET={balus:[],pagarTiang:[],kolom:[],cemara:[],mobil:[]};
function det(list,x,y,z,sx,sy,sz,ry){list.push([x,y,z,sx||1,sy||1,sz||1,ry||0]);}
function buildDet(S3){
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
  mk(new THREE.BoxGeometry(0.055,0.5,0.055),M3.bingkai,DET.balus,false);
  mk(new THREE.BoxGeometry(0.12,1.1,0.12),M3.lis,DET.pagarTiang,false);
  mk(new THREE.CylinderGeometry(0.17,0.19,1,12),M3.kolom,DET.kolom,true);
  mk(new THREE.ConeGeometry(0.62,1,8),M3.cemara,DET.cemara,true);
  /* mobil sederhana: badan + kabin, warna acak per instance */
  if(DET.mobil.length){
    const body=mk(new THREE.BoxGeometry(1.85,0.62,4.3),mat3(0xffffff,0.35,{metalness:0.5}),DET.mobil,true);
    const cab=mk(new THREE.BoxGeometry(1.62,0.52,2.1),mat3(0x222833,0.25,{metalness:0.3}),
      DET.mobil.map(function(a){return [a[0],a[1]+0.56,a[2]-0.2,1,1,1,a[6]];}),true);
    const warna=[0xE8E8EA,0x1F2430,0xB23A3A,0x2F4A7A,0x8A8F96];
    DET.mobil.forEach(function(a,i){body.setColorAt(i,new THREE.Color(warna[i%warna.length]));});
    body.instanceColor.needsUpdate=true;
  }
}

/* ---------- rumah ---------- */
function house3(h){
  const g=new THREE.Group();
  const base=elevAt(h.cx,h.cy),w=h.w*2,d=9.6;
  const front=h.face==='S'?-1:1;        /* +1/-1: arah fasad menghadap jalan */
  const wall=M3.dinding[(h.no+h.blok.charCodeAt(0))%3];
  const H1=3.6,H2=3.3;                  /* tinggi lantai */
  const lantai2=h.lantai===2;
  const topZ=lantai2?H1+H2:H1;

  /* alas/plint sedikit lebih lebar: rumah tidak terlihat "menancap" di tanah */
  const pl=new THREE.Mesh(new THREE.BoxGeometry(w+0.5,0.45,d+0.5),M3.lis);
  pl.position.copy(w3(h.cx,h.cy,base+0.22));pl.receiveShadow=true;g.add(pl);

  /* lantai 1 */
  const f1=new THREE.Mesh(new THREE.BoxGeometry(w,H1,d),wall);
  f1.position.copy(w3(h.cx,h.cy,base+0.45+H1/2));f1.castShadow=f1.receiveShadow=true;g.add(f1);

  /* lis horizontal pemisah lantai — ciri khas gaya klasik */
  const lis1=new THREE.Mesh(new THREE.BoxGeometry(w+0.34,0.3,d+0.34),M3.lis);
  lis1.position.copy(w3(h.cx,h.cy,base+0.45+H1));lis1.castShadow=true;g.add(lis1);

  let topW=w,topD=d,topCx=h.cx,topCy=h.cy;
  if(lantai2){
    topW=w;topD=d-1.6;topCy=h.cy-front*0.8;   /* lantai 2 mundur dari fasad → ada balkon */
    const f2=new THREE.Mesh(new THREE.BoxGeometry(topW,H2,topD),wall);
    f2.position.copy(w3(topCx,topCy,base+0.45+H1+H2/2));f2.castShadow=f2.receiveShadow=true;g.add(f2);
    const lis2=new THREE.Mesh(new THREE.BoxGeometry(topW+0.34,0.28,topD+0.34),M3.lis);
    lis2.position.copy(w3(topCx,topCy,base+0.45+topZ));lis2.castShadow=true;g.add(lis2);
  }
  const zTop=base+0.45+topZ+0.14;

  /* ---- atap limas biru tua: ciri paling kuat gaya ini ---- */
  const ov=0.5;                                    /* overstek atap */
  const eave=new THREE.Mesh(new THREE.BoxGeometry(topW+ov*2,0.22,topD+ov*2),M3.atapTepi);
  eave.position.copy(w3(topCx,topCy,zTop+0.11));eave.castShadow=true;g.add(eave);
  const rh=Math.min(topD+ov*2,topW+ov*2)*0.27;     /* cukup tegas, tapi tidak menelan fasad */
  const roof=new THREE.Mesh(hipRoofGeo(topW+ov*2,topD+ov*2,rh,(topD+ov*2)*0.34),M3.atap);
  roof.position.copy(w3(topCx,topCy,zTop+0.22));roof.castShadow=roof.receiveShadow=true;g.add(roof);
  g.userData.roof=roof;
  g.userData.atapAsli=M3.atapV[(h.no*2+h.blok.charCodeAt(0))%3];
  roof.material=g.userData.atapAsli;

  /* menara piramida kecil di atas entrance — hanya rumah 2 lantai, supaya
     siluet deretan rumah bervariasi seperti pada cluster sungguhan */
  if(lantai2&&h.no%2===0){
    const tw=Math.min(3.4,topW*0.42);
    const tb=new THREE.Mesh(new THREE.BoxGeometry(tw,1.5,tw),wall);
    tb.position.copy(w3(topCx,topCy,zTop+0.9));tb.castShadow=true;g.add(tb);
    const tr=new THREE.Mesh(hipRoofGeo(tw+0.45,tw+0.45,1.7,(tw+0.45)/2),g.userData.atapAsli);
    tr.position.copy(w3(topCx,topCy,zTop+1.62));tr.castShadow=true;g.add(tr);
    g.userData.menara=tr;
  }

  /* ---- bukaan fasad ---- */
  const fy1=h.cy+front*(d/2+0.07);
  const win=[],rotY=front<0?0:Math.PI;
  /* jendela tinggi berbingkai hitam di lantai 1 */
  const gw=0.95,gh=2.3;
  [-0.34,-0.20,0.20,0.34].forEach(function(f){
    const dx=f*w;
    const fr=new THREE.Mesh(new THREE.BoxGeometry(gw+0.24,gh+0.24,0.1),M3.bingkai);
    fr.position.copy(w3(h.cx+dx,fy1,base+0.45+1.55));g.add(fr);
    const gl=new THREE.Mesh(new THREE.BoxGeometry(gw,gh,0.13),M3.kaca);
    gl.position.copy(w3(h.cx+dx,fy1+front*0.02,base+0.45+1.55));win.push(gl);g.add(gl);
  });
  /* pintu utama + kanopi berkolom */
  const dw=1.25;
  const door=new THREE.Mesh(new THREE.BoxGeometry(dw,2.4,0.14),M3.bingkai);
  door.position.copy(w3(h.cx,fy1,base+0.45+1.2));g.add(door);
  const kan=new THREE.Mesh(new THREE.BoxGeometry(dw+2.6,0.26,2.3),M3.lis);
  kan.position.copy(w3(h.cx,fy1+front*1.0,base+0.45+3.1));kan.castShadow=true;g.add(kan);
  [-1.5,1.5].forEach(function(dx){
    det(DET.kolom,h.cx+dx-CL.cx,base+0.45+1.5,fy1+front*1.85-CL.cy,1,3.0,1,0);
  });

  if(lantai2){
    /* jendela melengkung di lantai 2 */
    const aw=1.0,ah=2.3;
    const fy2=topCy+front*(topD/2+0.07);
    [-w*0.30,-w*0.10,w*0.10,w*0.30].forEach(function(dx){
      const fr=new THREE.Mesh(archGeo(aw+0.26,ah+0.22,0.1),M3.bingkai);
      fr.position.copy(w3(h.cx+dx,fy2,base+0.45+H1+0.5));fr.rotation.y=rotY;g.add(fr);
      const gl=new THREE.Mesh(archGeo(aw,ah,0.12),M3.kaca);
      gl.position.copy(w3(h.cx+dx,fy2+front*0.03,base+0.45+H1+0.5));gl.rotation.y=rotY;win.push(gl);g.add(gl);
    });
    /* balkon di atap lantai 1 yang mundur */
    const by=h.cy+front*(d/2-0.8),bz=base+0.45+H1+0.1;
    const bs=new THREE.Mesh(new THREE.BoxGeometry(w+0.3,0.2,1.7),M3.lis);
    bs.position.copy(w3(h.cx,by,bz));bs.castShadow=true;g.add(bs);
    const brail=new THREE.Mesh(new THREE.BoxGeometry(w+0.3,0.07,0.07),M3.bingkai);
    brail.position.copy(w3(h.cx,by+front*0.8,bz+0.62));g.add(brail);
    for(let x=-(w+0.3)/2+0.15;x<=(w+0.3)/2-0.14;x+=0.26){
      det(DET.balus,h.cx+x-CL.cx,bz+0.33,by+front*0.8-CL.cy,1,1.1,1,0);
    }
  }

  /* ---- carport, paving, pagar, cemara ---- */
  const sisi=h.no%2?-1:1;
  const cpx=h.cx+sisi*(h.w-2.2),cpy=h.cy+front*(d/2+2.2);
  const slab=new THREE.Mesh(new THREE.BoxGeometry(4.4,0.18,4.6),M3.lis);
  slab.position.copy(w3(cpx,cpy,base+3.0));slab.castShadow=true;g.add(slab);
  [[-2.0,-2.1],[2.0,-2.1],[-2.0,2.1],[2.0,2.1]].forEach(function(q){
    det(DET.kolom,cpx+q[0]-CL.cx,base+1.5,cpy+q[1]-CL.cy,0.85,3.0,0.85,0);
  });
  g.add(patch3(cpx-2.3,cpy-2.4,cpx+2.3,cpy+2.4,M3.paving,0.05,2));
  if(h.no%3!==0)det(DET.mobil,cpx-CL.cx,base+0.55,cpy-CL.cy,1,1,1,Math.PI/2);

  /* pagar depan rendah + tiang */
  const fx0=h.cx-h.w-0.8,fx1=h.cx+h.w+0.8,pyf=h.cy+front*(d/2+4.6);
  const prail=new THREE.Mesh(new THREE.BoxGeometry(fx1-fx0,0.55,0.22),M3.lis);
  prail.position.copy(w3((fx0+fx1)/2,pyf,base+0.3));prail.castShadow=true;g.add(prail);
  for(let x=fx0;x<=fx1+0.01;x+=2.2)det(DET.pagarTiang,x-CL.cx,base+0.55,pyf-CL.cy,1,1,1,0);
  /* cemara lilin mengapit pintu masuk */
  [-1,1].forEach(function(sgn){
    det(DET.cemara,h.cx+sgn*(dw/2+1.5)-CL.cx,base+2.2,fy1+front*2.6-CL.cy,1,4.4,1,0);
  });

  /* cincin status di tanah */
  const ring=new THREE.Mesh(new THREE.RingGeometry(h.w+2.6,h.w+3.4,40),
    new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.8,side:THREE.DoubleSide}));
  ring.rotation.x=-Math.PI/2;ring.position.copy(w3(h.cx,h.cy,base+0.07));ring.visible=false;
  g.add(ring);g.userData.ring=ring;

  g.userData.win=win;
  g.userData.id=h.id;
  return g;
}

/* ---------- fasilitas ---------- */
function fac3(S3,f){
  const cx=(f.x0+f.x1)/2,cy=(f.y0+f.y1)/2,b=elevAt(cx,cy);
  if(f.t==='basket'){
    S3.add(patch3(f.x0,f.y0,f.x1,f.y1,M3.lapangan,0.07,4));
    [f.x0+0.9,f.x1-0.9].forEach(function(x){
      const p=new THREE.Mesh(new THREE.BoxGeometry(0.14,3.2,0.14),M3.tiang);
      p.position.copy(w3(x,cy,b+1.6));p.castShadow=true;S3.add(p);
      const bd=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.75,1.2),M3.pagar);
      bd.position.copy(w3(x,cy,b+3.1));S3.add(bd);
    });
  }else if(f.t==='main'){
    S3.add(patch3(f.x0,f.y0,f.x1,f.y1,M3.bermain,0.07,4));
    const sl=new THREE.Mesh(new THREE.BoxGeometry(3,0.2,2.6),mat3(0xE07A4A,0.9));
    sl.position.copy(w3(f.x0+3.5,f.y0+3.2,b+1.5));sl.rotation.z=0.5;sl.castShadow=true;S3.add(sl);
  }else if(f.t==='kolam'){
    S3.add(patch3(f.x0-1,f.y0-1,f.x1+1,f.y1+1,M3.trotoar,0.07,4));
    S3.add(patch3(f.x0+1,f.y0+1,f.x1-1,f.y1-1,M3.air,-0.25,4));
  }else if(f.t==='taman'){
    S3.add(patch3(f.x0,f.y0,f.x1,f.y1,M3.rumput,0.06,4));
  }else if(f.t==='balai'){
    const bw=f.x1-f.x0,bd=f.y1-f.y0;
    const m=box3m(cx,cy,bw,bd,4,M3.dinding[0]);S3.add(m);
    const e=box3m(cx,cy,bw+1.1,bd+1.1,0.22,M3.atapTepi,4.1);S3.add(e);
    const r=new THREE.Mesh(hipRoofGeo(bw+1.1,bd+1.1,Math.min(bw,bd)*0.3,(bd+1.1)*0.34),M3.atap);
    r.position.copy(w3(cx,cy,b+4.32));r.castShadow=true;S3.add(r);
  }else if(f.t==='musala'){
    const m=box3m(cx,cy,f.x1-f.x0-2,f.y1-f.y0-4,3.8,M3.dinding[2]);S3.add(m);
    const dome=new THREE.Mesh(new THREE.SphereGeometry(2.6,24,14,0,Math.PI*2,0,Math.PI/2),M3.kubah);
    dome.position.copy(w3(cx,cy,b+3.8));dome.castShadow=true;S3.add(dome);
  }
}
function gate3(S3){
  const b=elevAt(60,0);
  const g=new THREE.Group();
  [55.4,64.6].forEach(function(x){
    const p=new THREE.Mesh(new THREE.BoxGeometry(0.8,3.4,0.8),M3.tembok);
    p.position.copy(w3(x,0,b+1.7));p.castShadow=true;g.add(p);
  });
  const bar=new THREE.Mesh(new THREE.BoxGeometry(8.4,0.35,0.35),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.6}));
  bar.position.copy(w3(60,0,b+1.5));g.add(bar);
  S3.add(g);
  return {grp:g,bar:bar};
}
function trees3(S3){
  const n=TREES.length;
  const trunk=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16,0.24,2.6,6),M3.batang,n);
  const leaf=new THREE.InstancedMesh(new THREE.SphereGeometry(1.3,12,9),M3.daun,n);
  trunk.castShadow=leaf.castShadow=true;leaf.receiveShadow=true;
  const o=new THREE.Object3D();
  TREES.forEach(function(t,i){
    const b=elevAt(t[0],t[1]),s=0.85+((i*37)%7)/14;
    o.position.copy(w3(t[0],t[1],b+1.3*s));o.scale.set(1,s,1);o.updateMatrix();trunk.setMatrixAt(i,o.matrix);
    o.position.copy(w3(t[0],t[1],b+2.6*s+0.85));o.scale.set(s,s*1.15,s);o.updateMatrix();leaf.setMatrixAt(i,o.matrix);
  });
  S3.add(trunk);S3.add(leaf);
}
function lamps3(S3){
  const n=LAMPS.length,o=new THREE.Object3D();
  const post=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08,0.11,4.2,6),M3.tiang,n);
  const head=new THREE.InstancedMesh(new THREE.SphereGeometry(0.3,10,8),M3.lampuKepala,n);
  post.castShadow=true;
  LAMPS.forEach(function(l,i){
    const b=elevAt(l[0],l[1]);
    o.position.copy(w3(l[0],l[1],b+2.1));o.scale.setScalar(1);o.updateMatrix();post.setMatrixAt(i,o.matrix);
    o.position.copy(w3(l[0],l[1],b+4.3));o.updateMatrix();head.setMatrixAt(i,o.matrix);
  });
  S3.add(post);S3.add(head);
}
function person3(S3,color){
  const g=new THREE.Group();
  const m=mat3(color,0.85);
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(0.26,0.85,4,8),m);body.position.y=0.85;body.castShadow=true;
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.22,10,8),m);head.position.y=1.62;head.castShadow=true;
  g.add(body);g.add(head);S3.add(g);
  return g;
}
function people3(S3,n,color){
  const o=new THREE.Object3D();
  const im=new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.26,0.95,4,8),mat3(color,0.85),n);
  im.castShadow=true;im.count=0;S3.add(im);
  im.userData.o=o;
  return im;
}
function rain3(S3){
  const n=2200,pos=new Float32Array(n*3);
  for(let i=0;i<n;i++){pos[i*3]=(Math.random()-0.5)*220;pos[i*3+1]=Math.random()*60;pos[i*3+2]=(Math.random()-0.5)*240;}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const p=new THREE.Points(g,new THREE.PointsMaterial({color:0x6FA8E8,size:0.28,transparent:true,opacity:0.6}));
  p.visible=false;S3.add(p);return p;
}

/* ---------- perbarui keadaan tiap frame ---------- */
function sync3(now){
  const t=now/1000;
  HL.forEach(function(h){
    const g=V3.houses[h.id];if(!g)return;
    const pulse=h.lvl?0.5+0.5*Math.sin(now/220):0;
    const rm=h.lvl?roofMat(h.lvl):g.userData.atapAsli;
    g.userData.roof.material=rm;
    if(g.userData.menara)g.userData.menara.material=rm;
    const ring=g.userData.ring;
    ring.visible=h.lvl>0;
    if(h.lvl>0){ring.material.color.copy(sc(h.lvl));ring.material.opacity=0.35+0.45*pulse;}
    const lit=h.fire||(h.power&&(h.lamp||h.lampN||!h.kosong));
    g.userData.win.forEach(function(w){w.material=lit?M3.kacaNyala:M3.kaca;});
  });
  /* api: satu lampu titik dipindah ke rumah yang terbakar */
  const fire=HL.find(function(h){return h.fire;});
  if(fire){const b=elevAt(fire.cx,fire.cy);V3.fireLight.visible=true;
    V3.fireLight.position.copy(w3(fire.cx,fire.cy,b+6));
    V3.fireLight.intensity=320+180*Math.sin(now/90);}
  else V3.fireLight.visible=false;

  /* gerbang */
  if(V3.gate){const gi=S.gate==='terkunci'?3:(S.gate==='ditahan'?1:0);
    V3.gate.bar.material.color.copy(S.gate==='terbuka'?new THREE.Color(0xE2E8F0):sc(gi));
    V3.gate.bar.visible=S.gate!=='terbuka';}

  /* banjir: bidang air naik mengikuti muka air saluran */
  if(S.flood){V3.water.visible=true;V3.water.position.y=S.flood.w;}
  else V3.water.visible=false;

  /* hujan */
  if(S.rain>0.02){V3.rain.visible=true;
    const p=V3.rain.geometry.attributes.position;
    for(let i=0;i<p.count;i++){let y=p.getY(i)-(0.9+1.6*S.rain);if(y<0)y+=60;p.setY(i,y);}
    p.needsUpdate=true;V3.rain.material.opacity=0.25+0.45*S.rain;}
  else V3.rain.visible=false;

  /* orang */
  const sb=elevAt(S.sp.x,S.sp.y);V3.sp.position.copy(w3(S.sp.x,S.sp.y,sb));
  if(S.intr){V3.intr.visible=true;const ib=elevAt(S.intr.x,S.intr.y);V3.intr.position.copy(w3(S.intr.x,S.intr.y,ib));}
  else V3.intr.visible=false;
  const np=S.npc||[],im=V3.npc,o=im.userData.o;
  im.count=Math.min(np.length,im.instanceMatrix.count);
  for(let i=0;i<im.count;i++){
    const p=np[i],b=elevAt(p.x,p.y);
    o.position.copy(w3(p.x,p.y,b+0.95));o.scale.setScalar(p.small?0.75:1);o.updateMatrix();
    im.setMatrixAt(i,o.matrix);
  }
  im.instanceMatrix.needsUpdate=true;

  /* kiblat matahari ikut bergoyang halus supaya scene tidak terasa beku */
  V3.sun.position.set(46+Math.sin(t*0.05)*6,92,62);
}
const ROOFM={};
function roofMat(l){
  /* side ganda: geometri atap limas bukan benda tertutup, jadi tanpa ini
     ada bidang yang hilang saat dilihat dari sudut tertentu. */
  if(!ROOFM[l])ROOFM[l]=new THREE.MeshStandardMaterial({color:sc(l),roughness:0.7,side:THREE.DoubleSide});
  return ROOFM[l];
}

/* ---------- kamera ---------- */
function applyCam(){
  const c=V3.cam;
  if(V3.mode==='walk'){
    const W=V3.walk;
    const g=elevAt(W.x+CL.cx,W.z+CL.cy);
    c.position.set(W.x,g+1.68,W.z);
    const dir=new THREE.Vector3(Math.sin(W.yaw)*Math.cos(W.pitch),Math.sin(W.pitch),Math.cos(W.yaw)*Math.cos(W.pitch));
    c.lookAt(c.position.clone().add(dir));
  }else{
    const O=V3.orbit;
    O.ph=Math.max(0.12,Math.min(Math.PI/2-0.04,O.ph));
    O.r=Math.max(28,Math.min(360,O.r));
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
  const sp=(k.shift?14:6)*dt;
  const fx=Math.sin(W.yaw),fz=Math.cos(W.yaw);
  W.x+=(fx*f+fz*s)*sp;W.z+=(fz*f-fx*s)*sp;
  W.x=Math.max(-CL.cx-8,Math.min(CL.W-CL.cx+8,W.x));
  W.z=Math.max(-CL.cy-8,Math.min(CL.H-CL.cy+8,W.z));
}
/* Mulai berjalan dari depan gerbang supaya orientasinya jelas. */
function walkFromGate(){
  V3.walk.x=60-CL.cx;V3.walk.z=10-CL.cy;V3.walk.yaw=Math.PI;V3.walk.pitch=-0.06;
}
function focusHouse3(h){
  if(!h)return;
  const f=document.getElementById('follow');
  if(f&&!f.checked)return;
  if(V3.mode==='walk')return;        /* saat berjalan, kamera milik pengguna */
  V3.orbit.tx=h.cx-CL.cx;V3.orbit.tz=h.cy-CL.cy;V3.orbit.ty=elevAt(h.cx,h.cy);
  V3.orbit.r=Math.min(V3.orbit.r,72);
}

/* ---------- siklus hidup ---------- */
function three3DBoot(){
  if(V3.ready||typeof THREE==='undefined')return;
  try{
    const cv=document.getElementById('map3d');
    const ren=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'});
    ren.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
    ren.shadowMap.enabled=true;ren.shadowMap.type=THREE.PCFSoftShadowMap;
    ren.toneMapping=THREE.ACESFilmicToneMapping;ren.toneMappingExposure=1.12;
    V3.ren=ren;
    makeMats();
    V3.scene=build3();
    V3.cam=new THREE.PerspectiveCamera(55,1,0.5,900);
    V3.raycaster=new THREE.Raycaster();
    bindCanvas3();
    V3.ready=true;
    mark('views');
  }catch(e){V3.failed=true;console.error('3D gagal disiapkan',e);mark('views');}
}
function three3DEnter(){
  if(!V3.ready)return;
  V3.on=true;document.body.classList.add('v3d');
  document.getElementById('map').style.display='none';
  document.getElementById('map3d').style.display='block';
  three3DResize();mark('views');
}
function three3DExit(){
  V3.on=false;document.body.classList.remove('v3d');
  document.getElementById('map3d').style.display='none';
  document.getElementById('map').style.display='block';
  if(typeof mapResize==='function')setTimeout(mapResize,20);
  mark('views');
}
function three3DMode(m){
  V3.mode=m;
  if(m==='walk')walkFromGate();
  mark('views');
}
function three3DResize(){
  if(!V3.ready||!V3.on)return;
  const wrap=document.getElementById('mapwrap');
  const r=wrap.getBoundingClientRect();
  if(r.width<2||r.height<2)return;
  V3.ren.setSize(r.width,r.height,false);
  V3.cam.aspect=r.width/Math.max(1,r.height);V3.cam.updateProjectionMatrix();
}
let _last3=0;
function render3D(now){
  if(!V3.ready||!V3.on)return;
  const dt=Math.min(0.1,(now-_last3)/1000)||0.016;_last3=now;
  three3DResize();
  if(V3.mode==='walk')walkStep(dt);
  sync3(now);applyCam();
  V3.ren.render(V3.scene,V3.cam);
  /* fps sederhana: dipakai untuk memperingatkan presenter bila berat */
  V3.fps.n++;V3.fps.t+=dt;
  if(V3.fps.t>1){V3.fps.v=Math.round(V3.fps.n/V3.fps.t);V3.fps.n=0;V3.fps.t=0;mark('views');}
}

/* ---------- interaksi kanvas ---------- */
function bindCanvas3(){
  const cv=document.getElementById('map3d');
  let drag=null;
  cv.addEventListener('contextmenu',function(e){e.preventDefault();});
  cv.addEventListener('pointerdown',function(e){
    cv.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,moved:0,pan:e.shiftKey||e.button===2};
  });
  cv.addEventListener('pointermove',function(e){
    if(!drag)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    drag.moved+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY;
    if(V3.mode==='walk'){V3.walk.yaw-=dx*0.004;V3.walk.pitch=Math.max(-1.2,Math.min(1.2,V3.walk.pitch-dy*0.004));}
    else if(drag.pan){
      const O=V3.orbit,c=Math.cos(O.th),s=Math.sin(O.th),k=O.r*0.0016;
      O.tx-=(dx*c-dy*s)*k;O.tz+=(dx*s+dy*c)*k;
    }else{V3.orbit.th-=dx*0.006;V3.orbit.ph+=dy*0.004;}
  });
  cv.addEventListener('pointerup',function(e){
    if(drag&&drag.moved<5)pick3(e);
    drag=null;
  });
  cv.addEventListener('pointerleave',function(){drag=null;});
  cv.addEventListener('wheel',function(e){
    e.preventDefault();
    if(V3.mode==='walk'){const W=V3.walk;W.x+=Math.sin(W.yaw)*(e.deltaY<0?2:-2);W.z+=Math.cos(W.yaw)*(e.deltaY<0?2:-2);}
    else V3.orbit.r*=e.deltaY<0?0.9:1.1;
  },{passive:false});
  window.addEventListener('keydown',function(e){
    if(!V3.on||V3.mode!=='walk')return;
    const t=e.target;if(t&&/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName))return;
    const k=e.key.toLowerCase();
    if(/^(w|a|s|d|arrowup|arrowdown|arrowleft|arrowright|shift)$/.test(k)){V3.walk.keys[k]=true;e.preventDefault();}
  });
  window.addEventListener('keyup',function(e){V3.walk.keys[e.key.toLowerCase()]=false;});
}
function pick3(e){
  const cv=document.getElementById('map3d'),r=cv.getBoundingClientRect();
  const m=new THREE.Vector2(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1);
  V3.raycaster.setFromCamera(m,V3.cam);
  /* Telusuri seluruh isi grup rumah lalu naik ke induknya untuk menemukan id.
     Memberi tanda per-mesh gampang terlewat (atap, lantai 2, pagar, carport),
     dan sekali terlewat rumahnya jadi tidak bisa diklik. */
  const groups=[];
  HL.forEach(function(h){const g=V3.houses[h.id];if(g)groups.push(g);});
  const hit=V3.raycaster.intersectObjects(groups,true)[0];
  if(!hit)return;
  let o=hit.object;
  while(o&&!o.userData.id)o=o.parent;
  if(o&&o.userData.id)openDrawer(o.userData.id);
}
