/* ===================== EFEK PETA 3D =====================
   Tiga efek yang membuat kejadian TERBACA di peta 3D:

   1. SOROTAN RUMAH TERPILIH. Rumah yang diklik (laci rumah terbuka) diberi
      garis tepi bercahaya (OutlinePass di 12_three.js, hanya mode grafis
      tinggi) dan bingkai kavling di tanah yang berdenyut. Mode ringan tetap
      mendapat bingkai + kotak garis, jadi sorotan tidak pernah hilang.
   2. KEBAKARAN. Api, asap, dan bara sebagai partikel (tiga THREE.Points,
      tiga draw call saja) di atap rumah yang h.fire. Lampu api sudah ada di
      12_three.js.
   3. PENANDA ALERT. Setiap rumah berstatus > Aman mendapat pin melayang
      di atas atapnya dan gelombang di tanah. Simbol di pin mengikuti JENIS
      kejadian (maling, ular/hewan liar, kebakaran, banjir, gempa, cuaca,
      medis), dan lencana kecil di pojoknya membedakan rumah sumber ("!")
      dari tetangga yang ikut menerima alert (lonceng). Hewan liar di area
      umum mendapat pin di letak kameranya, karena tidak terikat rumah.

   Aturan sama dengan 13_hud3.js:
   - HANYA MENGGAMBAR. Tidak ada nilai di S, H, atau HL yang ditulis.
   - Warna status diambil dari SC[] (SC[h.lvl]); sorotan memakai putih netral.
   - Tidak menampilkan data penghuni atau gambar kamera.
   - Skrip klasik yang dievaluasi sebelum window.THREE ada, jadi tidak ada
     konstruktor Three di tingkat berkas: semuanya di dalam efek3Build().
   ========================================================= */
const EFEK3={ready:false,t:0,pilih:null,api:null,pin:[],riak:[],box:{},grp:null};

/* ---------- tekstur canvas ---------- */
function efekTexBulat(lunak){
  const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');
  const g=x.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(lunak?0.35:0.25,'rgba(255,255,255,'+(lunak?0.55:0.8)+')');g.addColorStop(1,'rgba(255,255,255,0)');
  x.fillStyle=g;x.fillRect(0,0,64,64);return c;
}
function efekTexAsap(){
  /* gumpalan asap: beberapa lingkaran lunak bertumpuk, bukan satu bola rata */
  const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
  [[64,64,56,0.55],[44,70,34,0.5],[84,58,36,0.5],[62,44,30,0.45],[70,86,30,0.4]].forEach(function(b){
    const g=x.createRadialGradient(b[0],b[1],0,b[0],b[1],b[2]);
    g.addColorStop(0,'rgba(255,255,255,'+b[3]+')');g.addColorStop(1,'rgba(255,255,255,0)');
    x.fillStyle=g;x.beginPath();x.arc(b[0],b[1],b[2],0,7);x.fill();
  });
  return c;
}
function efekTexBingkai(){
  /* bingkai kavling: isi tipis + garis tepi + siku di keempat sudut */
  const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');
  x.fillStyle='rgba(255,255,255,0.13)';x.fillRect(10,10,236,236);
  x.strokeStyle='rgba(255,255,255,0.95)';x.lineWidth=5;x.strokeRect(10,10,236,236);
  x.lineWidth=12;x.lineCap='square';
  [[10,10,1,1],[246,10,-1,1],[246,246,-1,-1],[10,246,1,-1]].forEach(function(q){
    x.beginPath();x.moveTo(q[0],q[1]+q[3]*46);x.lineTo(q[0],q[1]);x.lineTo(q[0]+q[2]*46,q[1]);x.stroke();
  });
  return c;
}
/* Simbol per jenis kejadian, digambar putih di dalam lingkaran (pusat 64,64).
   'palsu' memakai simbol maling: sebelum diverifikasi, alarm palsu memang
   tampak sebagai dugaan pencurian, dan peta tidak boleh membocorkan jawabannya. */
function efekIkonJenis(x,jenis,warna){
  x.fillStyle='#FFFFFF';x.strokeStyle='#FFFFFF';x.lineCap='round';x.lineJoin='round';
  const P=function(f){x.beginPath();f();};
  if(jenis==='maling'||jenis==='palsu'){
    /* sosok bertopi kupluk dengan topeng mata */
    P(function(){x.arc(64,50,19,0,7);});x.fill();
    P(function(){x.moveTo(30,98);x.quadraticCurveTo(32,72,64,72);x.quadraticCurveTo(96,72,98,98);x.closePath();});x.fill();
    x.fillStyle=warna;x.beginPath();x.roundRect?x.roundRect(43,44,42,11,5):x.rect(43,44,42,11);x.fill();
    x.fillStyle='#FFFFFF';P(function(){x.arc(54,49.5,3.4,0,7);x.arc(74,49.5,3.4,0,7);});x.fill();
    P(function(){x.moveTo(45,40);x.quadraticCurveTo(64,22,83,40);x.closePath();});x.fill();
  }else if(jenis==='hewan'){
    /* ular: badan S tebal, kepala, dan lidah bercabang */
    x.lineWidth=12;
    P(function(){x.moveTo(30,96);x.bezierCurveTo(44,104,62,96,58,82);x.bezierCurveTo(54,68,36,70,40,54);x.bezierCurveTo(44,40,64,40,74,44);});x.stroke();
    P(function(){x.ellipse(82,44,14,10.5,-0.2,0,7);});x.fill();
    x.fillStyle=warna;P(function(){x.arc(85,40,2.6,0,7);});x.fill();
    x.strokeStyle='#FFFFFF';x.lineWidth=3.2;
    P(function(){x.moveTo(95,46);x.lineTo(104,48);x.moveTo(104,48);x.lineTo(109,44);x.moveTo(104,48);x.lineTo(108,53);});x.stroke();
  }else if(jenis==='kebakaran'){
    P(function(){x.moveTo(64,22);x.bezierCurveTo(70,40,92,50,90,76);x.bezierCurveTo(88,96,74,104,64,104);
      x.bezierCurveTo(50,104,38,94,38,78);x.bezierCurveTo(38,62,48,56,50,44);x.bezierCurveTo(56,52,58,58,58,64);x.bezierCurveTo(64,52,64,38,64,22);});x.fill();
    x.fillStyle=warna;P(function(){x.moveTo(64,66);x.bezierCurveTo(72,76,76,84,74,92);x.bezierCurveTo(72,98,56,98,54,90);x.bezierCurveTo(53,82,60,76,64,66);});x.fill();
  }else if(jenis==='banjir'){
    P(function(){x.moveTo(64,20);x.bezierCurveTo(74,38,86,50,86,66);x.bezierCurveTo(86,80,76,88,64,88);x.bezierCurveTo(52,88,42,80,42,66);x.bezierCurveTo(42,50,54,38,64,20);});x.fill();
    x.lineWidth=6;
    P(function(){x.moveTo(26,98);x.quadraticCurveTo(35,91,45,98);x.quadraticCurveTo(55,105,64,98);x.quadraticCurveTo(73,91,83,98);x.quadraticCurveTo(93,105,102,98);});x.stroke();
  }else if(jenis==='gempa'){
    /* rumah dengan retakan + garis seismograf */
    P(function(){x.moveTo(34,62);x.lineTo(64,36);x.lineTo(94,62);x.lineTo(88,62);x.lineTo(88,88);x.lineTo(40,88);x.lineTo(40,62);x.closePath();});x.fill();
    x.strokeStyle=warna;x.lineWidth=5;P(function(){x.moveTo(64,46);x.lineTo(58,60);x.lineTo(70,68);x.lineTo(62,86);});x.stroke();
    x.strokeStyle='#FFFFFF';x.lineWidth=5;
    P(function(){x.moveTo(22,100);x.lineTo(40,100);x.lineTo(47,92);x.lineTo(56,108);x.lineTo(64,94);x.lineTo(72,106);x.lineTo(81,92);x.lineTo(88,100);x.lineTo(106,100);});x.stroke();
  }else if(jenis==='petir'){
    P(function(){x.moveTo(72,18);x.lineTo(38,70);x.lineTo(60,70);x.lineTo(52,110);x.lineTo(90,54);x.lineTo(67,54);x.closePath();});x.fill();
  }else if(jenis==='medis'){
    P(function(){x.roundRect?x.roundRect(52,30,24,68,5):x.rect(52,30,24,68);x.roundRect?x.roundRect(30,52,68,24,5):x.rect(30,52,68,24);});x.fill();
  }else{
    P(function(){x.roundRect?x.roundRect(56,28,16,46,7):x.rect(56,28,16,46);});x.fill();
    P(function(){x.arc(64,90,9,0,7);});x.fill();
  }
}
function efekTexPin(warna,jenis,lencana){
  /* pin bulat berwarna status + simbol jenis kejadian. Lencana kecil di pojok:
     'sumber' = "!" (rumah tempat kejadian), 'tetangga' = lonceng (ikut menerima
     alert), null = tanpa lencana (kejadian tingkat cluster, mis. banjir/gempa). */
  const c=document.createElement('canvas');c.width=128;c.height=160;const x=c.getContext('2d');
  x.fillStyle='rgba(0,0,0,0.25)';x.beginPath();x.ellipse(64,152,16,5,0,0,7);x.fill();
  x.fillStyle=warna;x.beginPath();x.moveTo(44,112);x.lineTo(64,146);x.lineTo(84,112);x.closePath();x.fill();
  x.beginPath();x.arc(64,64,54,0,7);x.fill();
  x.lineWidth=7;x.strokeStyle='#FFFFFF';x.beginPath();x.arc(64,64,50,0,7);x.stroke();
  efekIkonJenis(x,jenis,warna);
  if(lencana){
    const bx=103,by=22;
    x.fillStyle='#FFFFFF';x.beginPath();x.arc(bx,by,20,0,7);x.fill();
    x.fillStyle=warna;x.strokeStyle=warna;x.lineCap='round';
    if(lencana==='sumber'){
      x.beginPath();x.roundRect?x.roundRect(bx-4,by-13,8,17,4):x.rect(bx-4,by-13,8,17);x.fill();
      x.beginPath();x.arc(bx,by+10,4.4,0,7);x.fill();
    }else{
      x.beginPath();x.moveTo(bx-12,by+7);x.quadraticCurveTo(bx-9,by+4,bx-9,by-2);x.quadraticCurveTo(bx-9,by-12,bx,by-13);
      x.quadraticCurveTo(bx+9,by-12,bx+9,by-2);x.quadraticCurveTo(bx+9,by+4,bx+12,by+7);x.closePath();x.fill();
      x.beginPath();x.arc(bx,by+10,3.8,0,Math.PI);x.fill();
    }
  }
  return c;
}

/* ---------- partikel: satu ShaderMaterial, ukuran & warna per titik ---------- */
function efekPartikel(n,tex,aditif){
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));
  geo.setAttribute('ukuran',new THREE.BufferAttribute(new Float32Array(n),1));
  geo.setAttribute('warna',new THREE.BufferAttribute(new Float32Array(n*4),4));
  geo.setDrawRange(0,0);
  const t=new THREE.CanvasTexture(tex);
  const mat=new THREE.ShaderMaterial({
    uniforms:{peta:{value:t},skala:{value:600}},
    vertexShader:'attribute float ukuran;attribute vec4 warna;uniform float skala;varying vec4 vW;'+
      'void main(){vW=warna;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_PointSize=ukuran*skala/max(0.5,-mv.z);gl_Position=projectionMatrix*mv;}',
    fragmentShader:'uniform sampler2D peta;varying vec4 vW;'+
      'void main(){vec4 t=texture2D(peta,gl_PointCoord);gl_FragColor=vec4(vW.rgb*t.rgb,vW.a*t.a);if(gl_FragColor.a<0.004)discard;}',
    transparent:true,depthWrite:false,blending:aditif?THREE.AdditiveBlending:THREE.NormalBlending
  });
  const pts=new THREE.Points(geo,mat);pts.frustumCulled=false;pts.renderOrder=aditif?8:7;
  return {pts:pts,geo:geo,mat:mat,n:n,p:[]};
}
function efekTitik(sys,isi){
  const P=sys.geo.attributes.position.array,U=sys.geo.attributes.ukuran.array,W=sys.geo.attributes.warna.array;
  let k=0;
  for(let i=sys.p.length-1;i>=0;i--){
    const q=sys.p[i];
    if(q.umur>=q.hidup){sys.p.splice(i,1);continue;}
    if(k>=sys.n)continue;
    isi(q,q.umur/q.hidup);
    P[k*3]=q.x;P[k*3+1]=q.y;P[k*3+2]=q.z;U[k]=q.u;
    W[k*4]=q.r;W[k*4+1]=q.g;W[k*4+2]=q.b;W[k*4+3]=q.a;k++;
  }
  sys.geo.setDrawRange(0,k);
  sys.geo.attributes.position.needsUpdate=true;sys.geo.attributes.ukuran.needsUpdate=true;sys.geo.attributes.warna.needsUpdate=true;
}

function efek3Build(S3){
  if(EFEK3.ready||typeof THREE==='undefined')return;
  try{
    const G=new THREE.Group();S3.add(G);EFEK3.grp=G;
    /* --- 1. sorotan rumah terpilih --- */
    const bt=new THREE.CanvasTexture(efekTexBingkai());bt.colorSpace=THREE.SRGBColorSpace;
    const bg=new THREE.PlaneGeometry(1,1);bg.rotateX(-Math.PI/2);
    const bingkai=new THREE.Mesh(bg,new THREE.MeshBasicMaterial({map:bt,transparent:true,depthWrite:false,opacity:0,
      polygonOffset:true,polygonOffsetFactor:-4}));
    bingkai.renderOrder=6;bingkai.visible=false;G.add(bingkai);
    const kotak=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1,1,1)),
      new THREE.LineBasicMaterial({color:0xFFFFFF,transparent:true,opacity:0,depthTest:false}));
    kotak.renderOrder=12;kotak.visible=false;G.add(kotak);
    EFEK3.pilih={bingkai:bingkai,kotak:kotak,id:null};

    /* --- 2. api, asap, bara --- */
    const lunak=efekTexBulat(true);
    EFEK3.api={nyala:efekPartikel(180,lunak,true),asap:efekPartikel(160,efekTexAsap(),false),bara:efekPartikel(90,efekTexBulat(false),true),acc:{}};
    G.add(EFEK3.api.asap.pts);G.add(EFEK3.api.nyala.pts);G.add(EFEK3.api.bara.pts);

    /* --- 3. pin alert + riak tanah (kolam 12) --- */
    const rg=new THREE.RingGeometry(0.86,1,56);rg.rotateX(-Math.PI/2);
    for(let i=0;i<12;i++){
      const sm=new THREE.SpriteMaterial({transparent:true,depthTest:false,opacity:0});
      const sp=new THREE.Sprite(sm);sp.center.set(0.5,0.04);sp.visible=false;sp.renderOrder=13;G.add(sp);EFEK3.pin.push(sp);
      const rm=new THREE.Mesh(rg,new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,opacity:0,side:THREE.DoubleSide}));
      rm.visible=false;rm.renderOrder=5;G.add(rm);EFEK3.riak.push(rm);
    }
    EFEK3.ready=true;
  }catch(e){console.warn('efek peta 3D dilewati',e);EFEK3.ready=false;}
}

/* Kotak pembatas rumah dari mesh 3D-nya, disimpan sekali per rumah. */
function efekKotak(id){
  if(EFEK3.box[id])return EFEK3.box[id];
  const g=V3.houses&&V3.houses[id];if(!g)return null;
  const b=new THREE.Box3().setFromObject(g);
  const r=g.userData.roof?new THREE.Box3().setFromObject(g.userData.roof):b;
  EFEK3.box[id]={b:b,atap:r};return EFEK3.box[id];
}

/* Daftar pin (paling banyak 12), fungsi murni yang hanya membaca S/H/HL.
   Peringkat: rumah sumber / letak hewan liar (3) > rumah terdampak kejadian
   tingkat cluster (2) > tetangga yang ikut menerima alert (1); lalu tingkat. */
function efekDaftarPin(){
  const per={},out=[];
  const pasang=function(id,jenis,lencana,rank,lvl){
    const a=per[id];if(!a||rank>a.rank||(rank===a.rank&&lvl>a.lvl))per[id]={jenis:jenis,lencana:lencana,rank:rank,lvl:lvl};};
  S.incs.forEach(function(i){
    if(i.closed)return;
    const src=i.house||i.dekat||null;
    if(src&&H[src])pasang(src,i.type,'sumber',3,i.lvl||1);
    else if(i.type==='hewan'&&i.titik)out.push({h:null,x:i.titik.x,y:i.titik.y,lvl:Math.max(1,i.lvl||1),jenis:'hewan',lencana:null,rank:3});
    Object.keys(i.aff||{}).forEach(function(id){
      if(id===src||!H[id])return;
      pasang(id,i.type,i.house?'tetangga':null,i.house?1:2,i.aff[id].lvl||1);});
  });
  HL.forEach(function(h){
    const a=per[h.id];
    const lvl=Math.max(h.lvl,a&&a.rank===3?a.lvl:0);
    if(lvl<=0)return;
    out.push({h:h,x:h.cx,y:h.cy,lvl:Math.min(3,lvl),jenis:a?a.jenis:'lain',lencana:a?a.lencana:null,rank:a?a.rank:0});
  });
  return out.sort(function(p,q){return q.rank-p.rank||q.lvl-p.lvl;}).slice(0,12);
}
function efek3Tick(now,dt){
  if(!EFEK3.ready)return;
  EFEK3.t+=dt;const t=EFEK3.t;
  const cam=V3.cam;

  /* ---------- 1. sorotan rumah terpilih ---------- */
  const P=EFEK3.pilih,id=(S.drawer&&S.drawer.open)?S.drawer.id:null,K=id?efekKotak(id):null;
  if(K){
    const b=K.b,cx=(b.min.x+b.max.x)/2,cz=(b.min.z+b.max.z)/2,w=b.max.x-b.min.x,d=b.max.z-b.min.z,hgt=b.max.y-b.min.y;
    if(P.id!==id){P.id=id;P.t0=t;}
    const muncul=Math.min(1,(t-P.t0)/0.35),e=1-Math.pow(1-muncul,3),denyut=0.5+0.5*Math.sin(t*3.2);
    P.bingkai.visible=true;
    P.bingkai.position.set(cx,b.min.y+0.12,cz);
    const sk=1+0.18*(1-e);P.bingkai.scale.set((w+1.4)*sk,1,(d+1.4)*sk);
    P.bingkai.material.opacity=e*(0.7+0.3*denyut);
    /* kotak garis hanya bila tidak ada OutlinePass (mode ringan): garis tepi
       bercahaya sudah cukup di mode grafis tinggi */
    const pakaiOutline=!!(V3.hq&&V3.post&&V3.outline);
    P.kotak.visible=!pakaiOutline;
    if(!pakaiOutline){P.kotak.position.set(cx,b.min.y+hgt/2,cz);P.kotak.scale.set(w+0.3,hgt+0.3,d+0.3);P.kotak.material.opacity=e*(0.45+0.35*denyut);}
    if(V3.outline){V3.outline.enabled=pakaiOutline;
      if(V3.outline._id!==id){V3.outline._id=id;V3.outline.selectedObjects=[V3.houses[id]];}}
  }else{
    P.id=null;P.bingkai.visible=false;P.kotak.visible=false;
    if(V3.outline){V3.outline.enabled=false;V3.outline._id=null;V3.outline.selectedObjects=[];}
  }

  /* ---------- 2. kebakaran ---------- */
  const A=EFEK3.api;
  const skala=V3.ren?V3.ren.domElement.height/(2*Math.tan(cam.fov*Math.PI/360)):600;
  A.nyala.mat.uniforms.skala.value=A.asap.mat.uniforms.skala.value=A.bara.mat.uniforms.skala.value=skala;
  const angin=0.9+0.4*Math.sin(t*0.3);
  HL.forEach(function(h){
    if(!h.fire)return;
    const k=efekKotak(h.id);if(!k)return;
    const r=k.atap,cx=(r.min.x+r.max.x)/2,cz=(r.min.z+r.max.z)/2,sx=(r.max.x-r.min.x)/2,sz=(r.max.z-r.min.z)/2,top=r.max.y;
    const acc=A.acc[h.id]||(A.acc[h.id]={n:0,s:0,b:0});
    acc.n+=dt*95;acc.s+=dt*26;acc.b+=dt*14;
    while(acc.n>=1){acc.n--;
      const u=(Math.random()-0.5)*1.5,v=(Math.random()-0.5)*1.5;
      A.nyala.p.push({x:cx+u*sx*0.8,y:top-1.2+Math.random()*0.9,z:cz+v*sz*0.8,vx:(Math.random()-0.5)*0.4,vy:2.4+Math.random()*1.8,vz:(Math.random()-0.5)*0.4,
        umur:0,hidup:0.6+Math.random()*0.6,u0:3.2+Math.random()*2.2});}
    while(acc.s>=1){acc.s--;
      A.asap.p.push({x:cx+(Math.random()-0.5)*sx,y:top+0.3,z:cz+(Math.random()-0.5)*sz,vx:0,vy:1.7+Math.random()*0.9,vz:(Math.random()-0.5)*0.3,
        umur:0,hidup:5+Math.random()*2.5,u0:2.6+Math.random()*1.6,g0:0.06+Math.random()*0.06});}
    while(acc.b>=1){acc.b--;
      A.bara.p.push({x:cx+(Math.random()-0.5)*sx,y:top,z:cz+(Math.random()-0.5)*sz,vx:(Math.random()-0.5)*1.6,vy:3+Math.random()*3.5,vz:(Math.random()-0.5)*1.6,
        umur:0,hidup:1.4+Math.random()*1.4,f:Math.random()*6});}
  });
  const malam=!!V3.night;
  efekTitik(A.nyala,function(q,f){
    q.umur+=dt;q.x+=(q.vx+angin*0.25*f)*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;
    q.u=q.u0*(1-0.65*f);
    /* putih-kuning di pangkal → jingga → merah tua di ujung */
    q.r=1;q.g=f<0.25?0.92-f*1.2:Math.max(0.12,0.62-(f-0.25)*0.7);q.b=f<0.2?0.55-f*2:0.05;
    q.a=Math.sin(Math.PI*Math.min(1,f*1.15))*0.85;
  });
  efekTitik(A.asap,function(q,f){
    q.umur+=dt;q.x+=(angin*(0.4+f*1.4))*dt;q.y+=q.vy*(1-0.35*f)*dt;q.z+=q.vz*dt;
    q.u=q.u0+f*10;
    const g=q.g0+f*0.2;
    /* malam: dasar asap disinari api dari bawah */
    q.r=g+(malam?0.25*(1-f):0.06*(1-f));q.g=g+(malam?0.09*(1-f):0.02*(1-f));q.b=g;
    q.a=(f<0.12?f/0.12:1-(f-0.12)/0.88)*(malam?0.6:0.78);
  });
  efekTitik(A.bara,function(q,f){
    q.umur+=dt;q.vy-=1.2*dt;q.x+=(q.vx+angin*0.6)*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;
    q.u=0.32;q.r=1;q.g=0.55+0.3*Math.sin(t*20+q.f);q.b=0.15;q.a=(1-f)*(0.6+0.4*Math.sin(t*25+q.f));
  });

  /* ---------- 3. pin alert & riak ---------- */
  const daftar=efekDaftarPin();
  const hudOn=typeof HUD3!=='undefined'&&HUD3.on;
  for(let i=0;i<12;i++){
    const sp=EFEK3.pin[i],rm=EFEK3.riak[i],q=daftar[i];
    if(!q){sp.visible=false;rm.visible=false;continue;}
    const k=q.h?efekKotak(q.h.id):null,dasar=k?k.b.min.y:elevAt(q.x,q.y);
    const atap=k?k.atap.max.y:dasar+(q.h?5.4:3.2);
    const src=q.lencana==='sumber'||!q.h,kunci=q.lvl+'|'+q.jenis+'|'+q.lencana;
    if(sp.userData.kunci!==kunci){
      sp.userData.kunci=kunci;if(sp.material.map)sp.material.map.dispose();
      const tx=new THREE.CanvasTexture(efekTexPin(SC[q.lvl].c,q.jenis,q.lencana));tx.colorSpace=THREE.SRGBColorSpace;
      sp.material.map=tx;sp.material.needsUpdate=true;sp.userData.t0=t;
    }
    /* pin turun & memantul saat pertama muncul, lalu melayang naik-turun */
    const umur=t-(sp.userData.t0||0),jatuh=Math.max(0,1-umur/0.6),pantul=Math.abs(Math.sin(umur*7))*Math.exp(-umur*4);
    const x=q.x-CL.cx,z=q.y-CL.cy;
    const jarak=cam?cam.position.distanceTo(new THREE.Vector3(x,atap,z)):60;
    const tg=Math.max(1.5,Math.min(5.5,jarak*0.042))*(src?1.18:1);
    sp.position.set(x,atap+1.2+jatuh*6+pantul*1.5+0.35*Math.sin(t*2.4+i),z);
    sp.scale.set(tg*0.8,tg,1);
    sp.material.opacity=Math.min(1,umur/0.25)*(hudOn?0:1);
    sp.visible=!hudOn;
    /* riak: cincin melebar dari kaki rumah, makin cepat makin gawat */
    const per=src?1.3:2.0,ff=((t+i*0.37)%per)/per;
    const r0=Math.max(3,(k?Math.max(k.b.max.x-k.b.min.x,k.b.max.z-k.b.min.z)/2:3));
    rm.visible=true;rm.material.color.set(SC[q.lvl].c);
    rm.position.set(x,dasar+0.2,z);
    const rr=r0*(0.9+ff*(src?1.6:1.1));rm.scale.set(rr,1,rr);
    rm.material.opacity=(1-ff)*(src?0.75:0.55);
  }
}
