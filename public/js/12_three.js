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
    rumput:mat3(0xBFD4B4),
    tanahLuar:mat3(0xCFD8C8),
    aspal:mat3(0x9AA3AD,0.98),
    beton:mat3(0xCBD2D9,0.95),
    trotoar:mat3(0xDCE1E6,0.95),
    dinding:[mat3(0xF2F0EA,0.9),mat3(0xEDE6DA,0.9),mat3(0xE9EDF2,0.9)],
    /* Tiga nada atap: genteng terakota, beton abu, dan metal gelap —
       deretan rumah jadi tidak terlihat seragam seperti balok fotokopi. */
    atap:mat3(0x8A95A5,0.85),
    atapV:[mat3(0xA8584A,0.88),mat3(0x8E98A6,0.86),mat3(0x5F6775,0.8)],
    atapTepi:mat3(0x6B7585,0.85),
    kaca:new THREE.MeshStandardMaterial({color:0x9FC4E8,roughness:0.15,metalness:0.1}),
    kacaNyala:new THREE.MeshStandardMaterial({color:0xFFE2A8,emissive:0xFFC14D,emissiveIntensity:0.9,roughness:0.3}),
    pintu:mat3(0x8A6A4A,0.8),
    pagar:mat3(0xE4E7EB,0.9),
    tiang:mat3(0x9BA3AC,0.7,{metalness:0.3}),
    batang:mat3(0x8B6F5C,0.95),
    daun:mat3(0x7FAE86,0.95),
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

  const hemi=new THREE.HemisphereLight(0xCFE4FF,0xBFC4AE,0.75);S3.add(hemi);V3.hemi=hemi;
  const sun=new THREE.DirectionalLight(0xFFF4DE,2.7);
  sun.position.set(70,95,-45);sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  const d=95;Object.assign(sun.shadow.camera,{left:-d,right:d,top:d,bottom:-d,near:10,far:260});
  sun.shadow.bias=-0.0006;sun.shadow.normalBias=0.6;
  S3.add(sun);S3.add(sun.target);V3.sun=sun;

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

  /* 20 rumah */
  HL.forEach(function(h){const g=house3(h);S3.add(g);V3.houses[h.id]=g;});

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

/* ---------- rumah ---------- */
function house3(h){
  const g=new THREE.Group();
  const base=elevAt(h.cx,h.cy),w=h.w*2,d=9.2;
  const front=h.face==='S'?-1:1;
  const wall=M3.dinding[(h.no+h.blok.charCodeAt(0))%3];

  /* lantai 1 */
  const f1=new THREE.Mesh(new THREE.BoxGeometry(w,3.3,d),wall);
  f1.position.copy(w3(h.cx,h.cy,base+1.65));f1.castShadow=f1.receiveShadow=true;g.add(f1);

  let topW=w,topD=d,topCx=h.cx,topCy=h.cy,topZ=3.3;
  if(h.lantai===2){
    topW=w-h.w*0.45;topD=d-1.2;
    topCx=h.cx+(h.no%2?h.w*0.225:-h.w*0.225);
    topCy=h.cy+(front<0?0.6:-0.6);
    const f2=new THREE.Mesh(new THREE.BoxGeometry(topW,3.1,topD),wall);
    f2.position.copy(w3(topCx,topCy,base+3.3+1.55));f2.castShadow=f2.receiveShadow=true;g.add(f2);
    topZ=6.4;
  }

  /* atap: datar (slab + parapet) atau miring (sedikit dimiringkan) */
  const o=0.6,rw=topW+o*2,rd=topD+o*2;
  let roof;
  if(h.roof==='miring'){
    roof=new THREE.Mesh(new THREE.BoxGeometry(rw,0.45,rd*1.03),M3.atap);
    roof.position.copy(w3(topCx,topCy,base+topZ+0.5));
    roof.rotation.x=front<0?-0.16:0.16;
  }else{
    roof=new THREE.Mesh(new THREE.BoxGeometry(rw,0.42,rd),M3.atap);
    roof.position.copy(w3(topCx,topCy,base+topZ+0.21));
    const par=new THREE.Mesh(new THREE.BoxGeometry(rw,0.5,0.22),M3.atapTepi);
    par.position.copy(w3(topCx,topCy+front*(rd/2-0.11),base+topZ+0.67));
    par.castShadow=true;g.add(par);
  }
  roof.castShadow=roof.receiveShadow=true;g.add(roof);
  g.userData.roof=roof;
  g.userData.atapAsli=M3.atapV[(h.no*2+h.blok.charCodeAt(0))%3];
  roof.material=g.userData.atapAsli;

  /* jendela & pintu di fasad depan */
  const fy=h.cy+front*(d/2+0.06);
  const win=[];
  [-w*0.26,w*0.22].forEach(function(dx){
    const m=new THREE.Mesh(new THREE.BoxGeometry(w*0.3,1.5,0.12),M3.kaca);
    m.position.copy(w3(h.cx+dx,fy,base+2.0));win.push(m);g.add(m);
  });
  if(h.lantai===2){
    const m=new THREE.Mesh(new THREE.BoxGeometry(topW*0.45,1.3,0.12),M3.kaca);
    m.position.copy(w3(topCx,topCy+front*(topD/2+0.06),base+4.9));win.push(m);g.add(m);
  }
  g.userData.win=win;
  const door=new THREE.Mesh(new THREE.BoxGeometry(1.0,2.1,0.14),M3.pintu);
  door.position.copy(w3(h.cx+w*0.02,fy,base+1.05));g.add(door);

  /* carport + jalur masuk */
  const cpx=h.cx+(h.no%2?-h.w+2.3:h.w-2.3),cpy=h.cy+front*(d/2+1.7);
  const slab=new THREE.Mesh(new THREE.BoxGeometry(4.2,0.16,3.6),M3.beton);
  slab.position.copy(w3(cpx,cpy,base+2.6));slab.castShadow=true;g.add(slab);
  [[-1.9,-1.6],[1.9,-1.6],[-1.9,1.6],[1.9,1.6]].forEach(function(p){
    const t=new THREE.Mesh(new THREE.BoxGeometry(0.16,2.6,0.16),M3.tiang);
    t.position.copy(w3(cpx+p[0],cpy+p[1],base+1.3));t.castShadow=true;g.add(t);
  });
  g.add(patch3(cpx-2.1,cpy-1.9,cpx+2.1,cpy+1.9,M3.beton,0.05,2));

  /* pagar depan rendah */
  const fx0=h.cx-h.w-0.6,fx1=h.cx+h.w+0.6,fy2=h.cy+front*(d/2+3.6);
  const rail=new THREE.Mesh(new THREE.BoxGeometry(fx1-fx0,0.1,0.1),M3.pagar);
  rail.position.copy(w3((fx0+fx1)/2,fy2,base+0.85));g.add(rail);
  for(let x=fx0;x<=fx1+0.01;x+=1.3){
    const p=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.9,0.08),M3.pagar);
    p.position.copy(w3(x,fy2,base+0.45));g.add(p);
  }

  /* cincin status di tanah (muncul saat ada insiden) */
  const ring=new THREE.Mesh(new THREE.RingGeometry(h.w+2.2,h.w+3.0,40),
    new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.8,side:THREE.DoubleSide}));
  ring.rotation.x=-Math.PI/2;ring.position.copy(w3(h.cx,h.cy,base+0.07));ring.visible=false;
  g.add(ring);g.userData.ring=ring;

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
    const m=box3m(cx,cy,f.x1-f.x0,f.y1-f.y0,4,M3.dinding[0]);S3.add(m);
    const r=box3m(cx,cy,f.x1-f.x0+1.4,f.y1-f.y0+1.4,0.5,M3.atap,4.2);S3.add(r);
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
  const leaf=new THREE.InstancedMesh(new THREE.SphereGeometry(1.75,12,9),M3.daun,n);
  trunk.castShadow=leaf.castShadow=true;leaf.receiveShadow=true;
  const o=new THREE.Object3D();
  TREES.forEach(function(t,i){
    const b=elevAt(t[0],t[1]),s=0.85+((i*37)%7)/14;
    o.position.copy(w3(t[0],t[1],b+1.3*s));o.scale.set(1,s,1);o.updateMatrix();trunk.setMatrixAt(i,o.matrix);
    o.position.copy(w3(t[0],t[1],b+2.6*s+1.1));o.scale.setScalar(s);o.updateMatrix();leaf.setMatrixAt(i,o.matrix);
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
    g.userData.roof.material=h.lvl?roofMat(h.lvl):g.userData.atapAsli;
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
  V3.sun.position.set(70+Math.sin(t*0.05)*6,95,-45);
}
const ROOFM={};
function roofMat(l){
  if(!ROOFM[l])ROOFM[l]=new THREE.MeshStandardMaterial({color:sc(l),roughness:0.8});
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
    ren.toneMapping=THREE.ACESFilmicToneMapping;ren.toneMappingExposure=0.98;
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
