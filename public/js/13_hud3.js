/* ===================== LAPISAN PENGAWASAN 3D (F-31) =====================
   Lapisan "mata dewa" di atas peta 3D: kisi tanah, sapuan radar, jangkauan
   kamera area umum, penanda rumah bermasalah, denyut sonar, dan jalur
   tanggapan dari gerbang. Dinyalakan lewat tombol Pantau di bilah tampilan.

   Tiga aturan yang mengikat modul ini, sama kerasnya dengan 12_three.js:

   1. HANYA MENGGAMBAR. Tidak ada satu pun nilai di S, H, atau HL yang
      ditulis dari sini. Lapisan ini membaca keadaan dan menampilkannya.
   2. TIDAK MENAMBAH ARTI BARU. Warna penanda diambil dari SC[] yang sama
      dengan UI dan peta 2D, jadi merah di sini berarti persis apa yang
      merah di panel insiden. Elemen yang bukan status (kisi, radar, jalur)
      memakai warna netral, bukan warna status.
   3. TIDAK MENAMPILKAN APA PUN YANG MELANGGAR PRIVASI. Yang muncul di
      penanda hanya blok dan nomor rumah serta tingkat statusnya — sama
      dengan yang sudah terlihat di peta 2D. Tidak ada nama penghuni, tidak
      ada gambar kamera, tidak ada pengenalan wajah. Kerucut jangkauan yang
      digambar adalah kamera AREA UMUM di tiang lampu, bukan kamera rumah.

   Dimuat setelah 12_three.js. Seperti modul 3D lainnya ini skrip klasik yang
   dievaluasi SEBELUM modul mengisi window.THREE, jadi tidak boleh ada
   konstruktor Three di tingkat berkas — semuanya di dalam hud3Build().
   ========================================================================= */
const HUD3={on:false,ready:false,t:0,auto:true,
  grid:null,radar:null,scan:null,fan:null,tether:null,jalur:null,bidik:null,
  tanda:[],denyut:[],mat:[],sprMat:[]};

/* --- tekstur, digambar ke canvas saat runtime seperti modul 3D lainnya --- */
function hudTexGrid(){
  const c=document.createElement('canvas');c.width=c.height=512;
  const x=c.getContext('2d');
  x.clearRect(0,0,512,512);
  x.strokeStyle='rgba(255,255,255,.35)';x.lineWidth=1;
  for(let i=0;i<=512;i+=64){
    x.beginPath();x.moveTo(i+.5,0);x.lineTo(i+.5,512);x.stroke();
    x.beginPath();x.moveTo(0,i+.5);x.lineTo(512,i+.5);x.stroke();
  }
  x.strokeStyle='rgba(255,255,255,.9)';x.lineWidth=2;
  x.strokeRect(1,1,510,510);
  /* tanda silang kecil di tiap perpotongan besar: kisi polos terbaca
     sebagai kertas milimeter, silangnya yang membuatnya terbaca teknis */
  x.strokeStyle='rgba(255,255,255,.75)';x.lineWidth=2;
  for(let i=0;i<=512;i+=128)for(let j=0;j<=512;j+=128){
    x.beginPath();x.moveTo(i-6,j);x.lineTo(i+6,j);x.moveTo(i,j-6);x.lineTo(i,j+6);x.stroke();
  }
  return c;
}
function hudTexSweep(){
  const c=document.createElement('canvas');c.width=c.height=512;
  const x=c.getContext('2d');
  /* Sektor sapuan digambar sebagai banyak juring tipis, bukan conic
     gradient, supaya tidak bergantung pada dukungan peramban. */
  const n=90,span=Math.PI*0.42;
  for(let i=0;i<n;i++){
    const a0=-Math.PI/2+span*(i/n), a1=-Math.PI/2+span*((i+1)/n);
    const al=Math.pow(1-i/n,2.2)*0.85;
    x.fillStyle='rgba(255,255,255,'+al.toFixed(3)+')';
    x.beginPath();x.moveTo(256,256);x.arc(256,256,254,a0,a1);x.closePath();x.fill();
  }
  /* tepi depan sapuan dipertegas */
  x.strokeStyle='rgba(255,255,255,.95)';x.lineWidth=3;
  x.beginPath();x.moveTo(256,256);x.lineTo(256,4);x.stroke();
  /* lingkaran jarak */
  x.strokeStyle='rgba(255,255,255,.22)';x.lineWidth=2;
  [84,168,250].forEach(function(r){x.beginPath();x.arc(256,256,r,0,Math.PI*2);x.stroke();});
  return c;
}
function hudTexScan(){
  const c=document.createElement('canvas');c.width=8;c.height=512;
  const x=c.getContext('2d');
  const g=x.createLinearGradient(0,0,0,512);
  g.addColorStop(0,'rgba(255,255,255,0)');
  g.addColorStop(0.86,'rgba(255,255,255,0)');
  g.addColorStop(0.95,'rgba(255,255,255,.5)');
  g.addColorStop(1,'rgba(255,255,255,0)');
  x.fillStyle=g;x.fillRect(0,0,8,512);
  return c;
}
function hudTexPanah(){
  const c=document.createElement('canvas');c.width=c.height=64;
  const x=c.getContext('2d');
  x.strokeStyle='rgba(255,255,255,.95)';x.lineWidth=7;x.lineCap='round';x.lineJoin='round';
  x.beginPath();x.moveTo(18,16);x.lineTo(44,32);x.lineTo(18,48);x.stroke();
  return c;
}
function hudTexCincin(){
  const c=document.createElement('canvas');c.width=c.height=256;
  const x=c.getContext('2d');
  const g=x.createRadialGradient(128,128,96,128,128,126);
  g.addColorStop(0,'rgba(255,255,255,0)');
  g.addColorStop(0.75,'rgba(255,255,255,.75)');
  g.addColorStop(1,'rgba(255,255,255,0)');
  x.fillStyle=g;x.beginPath();x.arc(128,128,126,0,Math.PI*2);x.fill();
  return c;
}
/* Pelat penanda. Isinya sengaja hanya blok, nomor, dan tingkat status —
   persis yang sudah tampil di peta 2D. Nama penghuni TIDAK pernah masuk ke
   sini, karena penanda terlihat oleh siapa pun yang melihat layar. */
function hudTexPelat(judul,status,warna){
  const c=document.createElement('canvas');c.width=384;c.height=96;
  const x=c.getContext('2d');
  x.clearRect(0,0,384,96);
  x.fillStyle='rgba(10,12,16,.78)';
  x.beginPath();x.roundRect(3,16,378,64,3);x.fill();
  x.strokeStyle=warna;x.lineWidth=2;x.stroke();
  x.fillStyle=warna;x.fillRect(3,16,6,64);           /* pita status di tepi kiri */
  x.textBaseline='middle';
  x.font='600 30px "Instrument Sans",Inter,system-ui,sans-serif';
  x.fillStyle='#F2F3F5';
  x.fillText(judul,22,41);
  x.font='600 17px Inter,system-ui,sans-serif';
  x.fillStyle=warna;
  const w=x.measureText(status.toUpperCase()).width;
  x.fillText(status.toUpperCase(),374-w,66);
  x.strokeStyle='rgba(242,243,245,.28)';x.lineWidth=1;
  x.beginPath();x.moveTo(22,55.5);x.lineTo(362,55.5);x.stroke();
  return c;
}

function hudMat(tex,rep){
  const t=new THREE.CanvasTexture(tex);
  if(rep){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rep[0],rep[1]);}
  t.colorSpace=THREE.SRGBColorSpace;
  const m=new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,
    opacity:0,color:0x111113});
  HUD3.mat.push(m);
  return m;
}
/* Kulit siang & malam. Siang: garis gelap dengan pencampuran biasa, karena
   garis terang di atas rumput cerah tidak terlihat sama sekali. Malam:
   putih kebiruan dengan pencampuran aditif, barulah terasa seperti proyeksi.
   Satu fungsi untuk semua bahan, dipanggil dari three3DNight(). */
function hud3Skin(malam){
  HUD3.mat.forEach(function(m){
    m.color.setHex(malam?0xBFEFE8:0x14181C);
    m.blending=malam?THREE.AdditiveBlending:THREE.NormalBlending;
    m.needsUpdate=true;
  });
  HUD3._kuat=malam?1.0:0.62;
}

function hud3Build(S3){
  if(HUD3.ready||typeof THREE==='undefined')return;
  try{
    const G=new THREE.Group();G.visible=false;S3.add(G);HUD3.grp=G;

    /* --- kisi tanah & sapuan radar: dua bidang yang MENGIKUTI KONTUR.
           Cakram datar akan terkubur di sisi timur yang lebih tinggi dan
           melayang di sisi barat, karena tanah cluster miring 2,2 m. --- */
    const matG=hudMat(hudTexGrid(),[6,6.6]);
    HUD3.grid=patch3(-6,-6,126,CL.H+6,matG,0.13,44);
    HUD3.grid.receiveShadow=false;HUD3.grid.renderOrder=4;G.add(HUD3.grid);

    const matR=hudMat(hudTexSweep());
    /* teksturnya yang diputar, bukan bidangnya — dengan begitu sapuan tetap
       menempel di tanah yang miring tanpa perlu geometri baru */
    matR.map.center.set(0.5,0.5);
    HUD3.radar=patch3(-6,0,126,CL.H,matR,0.15,40);
    HUD3.radar.renderOrder=5;G.add(HUD3.radar);

    const matS=hudMat(hudTexScan(),[1,1]);
    HUD3.scan=patch3(-6,-6,126,CL.H+6,matS,0.17,44);
    HUD3.scan.renderOrder=6;G.add(HUD3.scan);

    /* --- jangkauan kamera area umum. Digabung jadi satu geometri: posisinya
           tetap, jadi tidak ada alasan memakai satu mesh per kamera. --- */
    const cams=V3.cams||[];
    if(cams.length){
      const bag=[];
      cams.forEach(function(c){
        /* jari-jari per kamera: kamera banjir mengamati badan jalan yang
           panjang, kamera simpang cukup satu mulut persimpangan */
        const sek=new THREE.CircleGeometry(c[3]||12,16,-0.62,1.24);
        sek.rotateX(-Math.PI/2);
        const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,c[2]+Math.PI/2,0));
        bag.push({g:sek,m:new THREE.Matrix4().compose(
          new THREE.Vector3(c[0]-CL.cx,elevAt(c[0],c[1])+0.19,c[1]-CL.cy),
          q,new THREE.Vector3(1,1,1))});
      });
      const fm=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,
        opacity:0,color:0x111113,side:THREE.DoubleSide});
      HUD3.mat.push(fm);
      HUD3.fan=new THREE.Mesh(mergeGeos(bag),fm);
      HUD3.fan.renderOrder=7;G.add(HUD3.fan);
    }

    /* --- jalur tanggapan gerbang → rumah: pita bertekstur panah yang
           bergulir. Simpulnya diisi ulang tiap kali sasaran berubah. --- */
    const matJ=hudMat(hudTexPanah(),[12,1]);
    const jg=new THREE.BufferGeometry();
    HUD3._jalurN=48;
    jg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(HUD3._jalurN*2*3),3));
    jg.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(HUD3._jalurN*2*2),2));
    const idx=[];
    for(let i=0;i<HUD3._jalurN-1;i++){
      const a=i*2;idx.push(a,a+1,a+2, a+1,a+3,a+2);
    }
    jg.setIndex(idx);
    HUD3.jalur=new THREE.Mesh(jg,matJ);
    HUD3.jalur.frustumCulled=false;HUD3.jalur.renderOrder=8;HUD3.jalur.visible=false;
    G.add(HUD3.jalur);

    /* --- denyut sonar: empat cincin yang dipakai bergantian --- */
    const cinTex=new THREE.CanvasTexture(hudTexCincin());
    cinTex.colorSpace=THREE.SRGBColorSpace;
    for(let i=0;i<4;i++){
      const m=new THREE.MeshBasicMaterial({map:cinTex,transparent:true,depthWrite:false,
        opacity:0,blending:THREE.AdditiveBlending});
      const g2=new THREE.PlaneGeometry(1,1);g2.rotateX(-Math.PI/2);
      const me=new THREE.Mesh(g2,m);me.visible=false;me.renderOrder=9;
      G.add(me);HUD3.denyut.push({m:me,t:0,h:null});
    }

    /* --- tambatan: satu LineSegments untuk semua garis, satu draw call --- */
    const tg=new THREE.BufferGeometry();
    tg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6*2*3),3));
    tg.setAttribute('color',new THREE.BufferAttribute(new Float32Array(6*2*3),3));
    HUD3.tether=new THREE.LineSegments(tg,new THREE.LineBasicMaterial({
      vertexColors:true,transparent:true,opacity:0.9,depthTest:false}));
    HUD3.tether.frustumCulled=false;HUD3.tether.renderOrder=10;G.add(HUD3.tether);

    /* --- enam pelat penanda. Hanya rumah bermasalah yang diberi penanda,
           dan jarang ada lebih dari beberapa sekaligus; kalau lebih, yang
           paling gawat yang tampil. depthTest dimatikan supaya penanda tidak
           hilang di balik atap — itu justru gunanya penanda. --- */
    for(let i=0;i<6;i++){
      const sm=new THREE.SpriteMaterial({transparent:true,depthTest:false,opacity:0});
      const sp=new THREE.Sprite(sm);
      sp.scale.set(8,2,1);sp.visible=false;sp.renderOrder=11;
      G.add(sp);HUD3.tanda.push(sp);HUD3.sprMat.push(sm);
    }

    /* --- bidik: empat siku yang berputar pelan di rumah terpilih --- */
    const bb=[];
    [[-1,-1,0],[1,-1,Math.PI/2],[1,1,Math.PI],[-1,1,-Math.PI/2]].forEach(function(q){
      const sq=new THREE.PlaneGeometry(2.6,0.3);sq.rotateX(-Math.PI/2);
      const sq2=new THREE.PlaneGeometry(0.3,2.6);sq2.rotateX(-Math.PI/2);
      [[sq,q[0]*2.6,q[1]*4.0],[sq2,q[0]*4.0,q[1]*2.6]].forEach(function(e){
        bb.push({g:e[0],m:new THREE.Matrix4().makeTranslation(e[1],0,e[2])});
      });
    });
    const bm=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,
      opacity:0,color:0x111113,side:THREE.DoubleSide});
    HUD3.mat.push(bm);
    HUD3.bidik=new THREE.Mesh(mergeGeos(bb),bm);
    HUD3.bidik.visible=false;HUD3.bidik.renderOrder=9;G.add(HUD3.bidik);

    HUD3.ready=true;
    hud3Skin(!!V3.night);
  }catch(e){console.warn('lapisan pengawasan dilewati',e);HUD3.ready=false;}
}

function hud3Toggle(on){
  HUD3.on=!!on;
  if(HUD3.grp)HUD3.grp.visible=HUD3.on;
  if(typeof mark==='function')mark('views');
}

/* Isi ulang simpul pita jalur tanggapan: gerbang → depan rumah, menempel
   tanah. Dipanggil hanya saat sasarannya berubah, bukan tiap frame. */
function hud3Jalur(h){
  const J=HUD3.jalur;if(!J)return;
  if(!h){J.visible=false;J._id=null;return;}
  if(J._id===h.id&&J.visible)return;
  J._id=h.id;J.visible=true;
  const N=HUD3._jalurN, pos=J.geometry.attributes.position, uv=J.geometry.attributes.uv;
  const titik=[[60,-1],[60,h.cy],[h.cx,h.cy]];
  /* panjang tiap ruas dipakai sebagai koordinat tekstur, supaya kerapatan
     panah sama di ruas pendek maupun panjang */
  let total=0;const pj=[0];
  for(let i=1;i<titik.length;i++){
    total+=Math.hypot(titik[i][0]-titik[i-1][0],titik[i][1]-titik[i-1][1]);pj.push(total);
  }
  for(let i=0;i<N;i++){
    const d=total*i/(N-1);
    let k=1;while(k<pj.length-1&&pj[k]<d)k++;
    const f=(d-pj[k-1])/Math.max(0.001,pj[k]-pj[k-1]);
    const x=titik[k-1][0]+(titik[k][0]-titik[k-1][0])*f;
    const y=titik[k-1][1]+(titik[k][1]-titik[k-1][1])*f;
    const dx=titik[k][0]-titik[k-1][0], dy=titik[k][1]-titik[k-1][1];
    const L=Math.max(0.001,Math.hypot(dx,dy));
    const nx=-dy/L*0.55, ny=dx/L*0.55;      /* lebar pita 1,1 m */
    const z=elevAt(x,y)+0.2;
    pos.setXYZ(i*2,  x+nx-CL.cx,z,y+ny-CL.cy);
    pos.setXYZ(i*2+1,x-nx-CL.cx,z,y-ny-CL.cy);
    uv.setXY(i*2,  d/6,0);
    uv.setXY(i*2+1,d/6,1);
  }
  pos.needsUpdate=true;uv.needsUpdate=true;
  J.geometry.computeBoundingSphere();
}

function hud3Tick(now,dt){
  if(!HUD3.ready)return;
  /* Putaran lambat saat tidak disentuh. Hanya SASARAN sudut yang digeser,
     jadi applyCam() tetap yang meluncurkan kameranya dan geseran manual
     operator langsung mengambil alih tanpa tersentak. */
  if(HUD3.on&&HUD3.auto&&V3.on&&V3.mode!=='walk'){
    const diam=(now-(V3.lastInput||0))/1000;
    if(diam>5)V3.orbit.tht+=0.028*Math.min(1,(diam-5)/2.5)*dt;
  }
  if(!HUD3.on)return;
  HUD3.t+=dt;
  const k=HUD3._kuat||0.62;

  /* kisi berdenyut halus, sapuan berputar, garis pindai berjalan */
  HUD3.grid.material.opacity=(0.2+0.06*Math.sin(HUD3.t*1.1))*k;
  HUD3.radar.material.opacity=0.2*k;
  HUD3.radar.material.map.rotation=-HUD3.t*0.5;
  HUD3.scan.material.opacity=0.3*k;
  HUD3.scan.material.map.offset.y=(HUD3.t*0.14)%1;
  if(HUD3.fan)HUD3.fan.material.opacity=0.1*k;

  /* --- rumah bermasalah: tambatan, pelat, dan denyut --- */
  const sakit=HL.filter(function(h){return h.lvl>0;})
    .sort(function(a,b){return b.lvl-a.lvl;}).slice(0,6);
  const pos=HUD3.tether.geometry.attributes.position;
  const col=HUD3.tether.geometry.attributes.color;
  const warna=new THREE.Color();
  for(let i=0;i<6;i++){
    const sp=HUD3.tanda[i],h=sakit[i];
    if(!h){sp.visible=false;pos.setXYZ(i*2,0,-99,0);pos.setXYZ(i*2+1,0,-99,0);continue;}
    const atap=elevAt(h.cx,h.cy)+(h.lantai===2?8.6:5.4);
    /* Pelat rumah bersebelahan disusun berselang tinggi. Dua rumah yang
       bertetangga hampir selalu bermasalah bersamaan (sirene menular ke
       sebelah), dan pada ketinggian yang sama pelatnya saling menutupi. */
    const tinggi=atap+3.2+(i%2)*2.6+0.22*Math.sin(HUD3.t*1.6+i);
    warna.set(SC[h.lvl].c);
    pos.setXYZ(i*2,  h.cx-CL.cx,atap,h.cy-CL.cy);
    pos.setXYZ(i*2+1,h.cx-CL.cx,tinggi,h.cy-CL.cy);
    col.setXYZ(i*2,warna.r,warna.g,warna.b);
    col.setXYZ(i*2+1,warna.r,warna.g,warna.b);
    const kunci=h.id+'|'+h.lvl+'|'+LANG;
    if(sp.userData.kunci!==kunci){
      sp.userData.kunci=kunci;
      if(sp.material.map)sp.material.map.dispose();
      const t=new THREE.CanvasTexture(hudTexPelat(hl(h),SC[h.lvl].n,SC[h.lvl].c));
      t.colorSpace=THREE.SRGBColorSpace;
      sp.material.map=t;sp.material.needsUpdate=true;
    }
    sp.position.set(h.cx-CL.cx,tinggi+1.6,h.cy-CL.cy);
    /* Ukuran pelat dikunci ke layar, bukan ke dunia. Sprite biasa mengecil
       dan membesar mengikuti jarak: dari jauh tulisannya tidak terbaca, dari
       dekat satu pelat menutupi setengah peta. Skala dihitung dari jarak ke
       kamera supaya tingginya tetap sekitar 5% layar, dengan batas atas dan
       bawah agar tidak melonjak saat kamera hampir menyentuh atap. */
    const jarak=V3.cam?V3.cam.position.distanceTo(sp.position):60;
    const tg=Math.max(1.9,Math.min(6.4,jarak*0.05));
    sp.scale.set(tg*4,tg,1);
    sp.material.opacity=1;
    sp.visible=true;
  }
  pos.needsUpdate=true;col.needsUpdate=true;
  HUD3.tether.material.opacity=0.95;

  /* denyut sonar dari rumah paling gawat, satu gelombang tiap 1,6 detik */
  const gawat=sakit[0];
  HUD3._ping=(HUD3._ping||0)+dt;
  if(gawat&&HUD3._ping>1.6){
    HUD3._ping=0;
    const bebas=HUD3.denyut.find(function(d){return !d.m.visible;});  /* dari kolam cincin */
    if(bebas){bebas.t=0;bebas.h=gawat;bebas.m.visible=true;
      bebas.m.material.color.set(SC[gawat.lvl].c);}
  }
  HUD3.denyut.forEach(function(d){
    if(!d.m.visible)return;
    d.t+=dt;
    if(d.t>2.2||!d.h){d.m.visible=false;return;}
    const f=d.t/2.2, r=6+f*46;
    d.m.position.set(d.h.cx-CL.cx,elevAt(d.h.cx,d.h.cy)+0.24,d.h.cy-CL.cy);
    d.m.scale.set(r,1,r);
    d.m.material.opacity=(1-f)*0.4;
  });

  /* jalur tanggapan & bidik mengikuti insiden yang sedang dipilih */
  const sel=(typeof byId==='function'&&S.sel)?byId(S.sel):null;
  const rumah=(sel&&sel.house)?H[sel.house]:gawat;
  hud3Jalur(rumah||null);
  if(rumah){
    HUD3.bidik.visible=true;
    HUD3.bidik.position.set(rumah.cx-CL.cx,elevAt(rumah.cx,rumah.cy)+0.22,rumah.cy-CL.cy);
    HUD3.bidik.rotation.y=HUD3.t*0.35;
    const p=0.5+0.5*Math.sin(HUD3.t*3);
    HUD3.bidik.material.opacity=(0.35+0.3*p)*k;
    HUD3.jalur.material.opacity=0.5*k;
    HUD3.jalur.material.map.offset.x=-(HUD3.t*0.45)%1;
  }else HUD3.bidik.visible=false;
}
