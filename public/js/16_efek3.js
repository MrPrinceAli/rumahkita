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
      di atas atapnya dan gelombang di tanah. Rumah sumber insiden diberi
      tanda "!", tetangga yang ikut waspada diberi ikon lonceng, supaya
      terlihat bahwa tetangga MENERIMA alert, bukan sekadar atapnya berubah
      warna.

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
function efekTexPin(warna,sumber){
  /* pin bulat berwarna status + ikon putih: "!" untuk rumah sumber insiden,
     lonceng untuk tetangga yang ikut menerima alert */
  const c=document.createElement('canvas');c.width=128;c.height=160;const x=c.getContext('2d');
  x.fillStyle='rgba(0,0,0,0.25)';x.beginPath();x.ellipse(64,152,16,5,0,0,7);x.fill();
  x.fillStyle=warna;x.beginPath();x.moveTo(44,112);x.lineTo(64,146);x.lineTo(84,112);x.closePath();x.fill();
  x.beginPath();x.arc(64,64,54,0,7);x.fill();
  x.lineWidth=7;x.strokeStyle='#FFFFFF';x.beginPath();x.arc(64,64,50,0,7);x.stroke();
  x.fillStyle='#FFFFFF';x.strokeStyle='#FFFFFF';
  if(sumber){
    x.beginPath();x.roundRect?x.roundRect(56,28,16,46,7):x.rect(56,28,16,46);x.fill();
    x.beginPath();x.arc(64,90,9,0,7);x.fill();
  }else{
    x.beginPath();x.moveTo(40,82);x.quadraticCurveTo(46,76,46,62);x.quadraticCurveTo(46,38,64,36);
    x.quadraticCurveTo(82,38,82,62);x.quadraticCurveTo(82,76,88,82);x.closePath();x.fill();
    x.beginPath();x.arc(64,34,5,0,7);x.fill();
    x.beginPath();x.arc(64,90,8,0,Math.PI);x.fill();
    /* garis getar di kiri-kanan lonceng */
    x.lineWidth=5;x.lineCap='round';
    x.beginPath();x.arc(64,60,34,-0.5*Math.PI-1.05,-0.5*Math.PI-0.55);x.stroke();
    x.beginPath();x.arc(64,60,34,-0.5*Math.PI+0.55,-0.5*Math.PI+1.05);x.stroke();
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
  const sumber={};
  S.incs.forEach(function(i){if(!i.closed&&i.house)sumber[i.house]=true;});
  const kena=HL.filter(function(h){return h.lvl>0;})
    .sort(function(a,b){return (sumber[b.id]?1:0)-(sumber[a.id]?1:0)||b.lvl-a.lvl;}).slice(0,12);
  const hudOn=typeof HUD3!=='undefined'&&HUD3.on;
  for(let i=0;i<12;i++){
    const sp=EFEK3.pin[i],rm=EFEK3.riak[i],h=kena[i];
    if(!h){sp.visible=false;rm.visible=false;continue;}
    const k=efekKotak(h.id),atap=k?k.atap.max.y:elevAt(h.cx,h.cy)+5.4;
    const src=!!sumber[h.id],kunci=h.lvl+'|'+(src?1:0);
    if(sp.userData.kunci!==kunci){
      sp.userData.kunci=kunci;if(sp.material.map)sp.material.map.dispose();
      const tx=new THREE.CanvasTexture(efekTexPin(SC[h.lvl].c,src));tx.colorSpace=THREE.SRGBColorSpace;
      sp.material.map=tx;sp.material.needsUpdate=true;sp.userData.t0=t;
    }
    /* pin turun & memantul saat pertama muncul, lalu melayang naik-turun */
    const umur=t-(sp.userData.t0||0),jatuh=Math.max(0,1-umur/0.6),pantul=Math.abs(Math.sin(umur*7))*Math.exp(-umur*4);
    const x=h.cx-CL.cx,z=h.cy-CL.cy;
    const jarak=cam?cam.position.distanceTo(new THREE.Vector3(x,atap,z)):60;
    const tg=Math.max(1.5,Math.min(5.5,jarak*0.042))*(src?1.18:1);
    sp.position.set(x,atap+1.2+jatuh*6+pantul*1.5+0.35*Math.sin(t*2.4+i),z);
    sp.scale.set(tg*0.8,tg,1);
    sp.material.opacity=Math.min(1,umur/0.25)*(hudOn?0:1);
    sp.visible=!hudOn;
    /* riak: cincin melebar dari kaki rumah, makin cepat makin gawat */
    const per=src?1.3:2.0,ff=((t+i*0.37)%per)/per;
    const r0=Math.max(3,(k?Math.max(k.b.max.x-k.b.min.x,k.b.max.z-k.b.min.z)/2:4));
    rm.visible=true;rm.material.color.set(SC[h.lvl].c);
    rm.position.set(x,(k?k.b.min.y:elevAt(h.cx,h.cy))+0.2,z);
    const rr=r0*(0.9+ff*(src?1.6:1.1));rm.scale.set(rr,1,rr);
    rm.material.opacity=(1-ff)*(src?0.75:0.55);
  }
}
