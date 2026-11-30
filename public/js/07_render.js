/* ===================== PETA CLUSTER ISOMETRIK (canvas 2.5D) =====================
   Proyeksi: putar titik dunia sebesar sudut a di sekitar pusat cluster, lalu sumbu Y
   "dipipihkan" (q) dan tinggi z diangkat (zf). Tampilan atas: q=1, zf=0.
   Tanpa library. Dunia: 0..120 (x) × 0..84 (y), satuan ≈ meter.
   ============================================================================== */
const CAM={a:Math.PI/4,ta:Math.PI/4,k:6,tk:6,px:0,py:0,tpx:0,tpy:0,q:0.5,tq:0.5,zf:0.85,tzf:0.85,view:'iso',W:0,H:0,dpr:1,fitK:6};

/* ===================== PALET PETA (TEMA TERANG) =====================
   Peta digambar sebagai DENAH ARSITEKTUR terang, bukan pemandangan malam:
   latar putih kebiruan, massa bangunan pucat dengan garis tepi tegas, dan
   warna hanya dipakai untuk hal yang berarti (status, air, zona).
   Semua warna di berkas ini mengacu ke sini — jangan tulis warna langsung
   di fungsi gambar, supaya temanya bisa diubah di satu tempat.
   ==================================================================== */
const MAPC={
  bg0:'#FFFFFF', bg1:'#F3F3EF',                 /* gradien latar kanvas */
  luar:'#E6E6E0',                                /* tanah di luar tembok */
  tanah:'#EDEDE7', tanahTepi:'#C6C6BD',          /* kavling dalam cluster */
  jalan:'#FAFAF7', jalanBelakang:'#F1F1EC',      /* aspal & jalur belakang */
  marka:'rgba(110,110,104,.45)',                 /* marka putus-putus */
  air:'rgba(147,197,253,.70)', airTepi:'rgba(37,99,235,.55)',
  banjir:'37,99,235',                            /* genangan (alpha dinamis) */
  zonaRendah:'rgba(37,99,235,.07)',
  konturUtama:'rgba(37,99,235,.45)', konturTipis:'rgba(110,110,104,.24)',
  konturLabel:'rgba(85,85,80,.75)',
  tekstZonaRendah:'rgba(29,78,216,.85)', tekstZonaTinggi:'rgba(15,118,110,.85)',
  tembok:'rgba(206,206,197,.75)', tembokTepi:'rgba(110,110,104,.55)',
  kumpul:'rgba(13,148,136,.10)', kumpulTepi:'rgba(13,148,136,.55)', kumpulTeks:'#0F766E',
  dindingTepi:'rgba(32,32,36,.55)',              /* garis tepi massa bangunan */
  atap:[156,156,150],                            /* atap rumah tanpa insiden */
  atapTepi:'rgba(32,32,36,.65)',
  kacaTerang:[252,211,145], kacaGelap:[210,212,206], /* jendela nyala / padam */
  kayu:[176,137,101],
  carport:'rgba(230,230,224,.95)', carportTepi:'rgba(110,110,104,.55)',
  carportTiang:'rgba(110,110,104,.6)',
  pos:[191,219,254], posTepi:[37,99,235],
  cctv:'#2563EB', cctvAktif:'#D97706',
  pohonBatang:'#8D7566', pohonDaun:'#A8CEB4', pohonTepi:'rgba(22,101,52,.35)', pohonKilau:'rgba(255,255,255,.5)',
  lampuTiang:'#94A3B8', lampuCahaya:'250,204,21',
  lapangan:'#C7DCF0', lapanganGaris:'rgba(30,64,175,.55)',
  bermain:'#EADFC6', bermainTepi:'rgba(180,131,56,.5)',
  kolamTepi:'#DCE6F2',
  taman:'#D8EBDF', tamanTepi:'rgba(21,128,61,.35)',
  jogging:'rgba(217,119,6,.45)',
  balai:[222,228,236], musala:[226,232,240], kubah:'rgba(94,160,150,.55)',
  perosotan:[234,140,90], perosotanTepi:[200,100,50], panjatan:'rgba(37,99,235,.8)',
  labelFasilitas:'rgba(51,65,85,.9)',
  teksRumah:'rgba(71,85,105,.95)', teksRumahPilih:'#1D4ED8',
  pilih:'#1D4ED8', hover:'rgba(37,99,235,.55)',
  bola:'#EA580C',
  hujan:'59,130,246', kilat:'rgba(37,99,235,.85)', silau:'250,250,255',
  jejak:'rgba(185,28,28,.75)',
  moverTepi:'#FFFFFF', moverTeks:'#1E293B', moverHalo:'rgba(255,255,255,.9)'
};
let MC=null,MG=null,HIT=[],HOVER=null;
const RAIN=[];for(let i=0;i<220;i++)RAIN.push([Math.random(),Math.random(),0.6+Math.random()*0.8]);

function P(x,y,z){
  const dx=x-CL.cx,dy=y-CL.cy,c=Math.cos(CAM.a),s=Math.sin(CAM.a);
  const rx=dx*c-dy*s,ry=dx*s+dy*c;
  const sh=(S&&S.shake)?S.shake:0;
  const jx=sh?(Math.random()-0.5)*sh*7:0,jy=sh?(Math.random()-0.5)*sh*5:0;
  return [CAM.W/2+CAM.px+rx*CAM.k+jx, CAM.H/2+CAM.py+ry*CAM.k*CAM.q-(z||0)*CAM.k*CAM.zf+jy, ry];
}
function nry(nx,ny){return nx*Math.sin(CAM.a)+ny*Math.cos(CAM.a);}
function nrx(nx,ny){return nx*Math.cos(CAM.a)-ny*Math.sin(CAM.a);}
function poly(pts,fill,stroke,lw){MG.beginPath();pts.forEach(function(p,i){i?MG.lineTo(p[0],p[1]):MG.moveTo(p[0],p[1]);});MG.closePath();if(fill){MG.fillStyle=fill;MG.fill();}if(stroke){MG.strokeStyle=stroke;MG.lineWidth=lw||1;MG.stroke();}}
function quad(x0,y0,x1,y1,z,fill,stroke){poly([P(x0,y0,z),P(x1,y0,z),P(x1,y1,z),P(x0,y1,z)],fill,stroke);}
function rgba(c,a){return 'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')';}
function shade(c,f){return [Math.min(255,c[0]*f|0),Math.min(255,c[1]*f|0),Math.min(255,c[2]*f|0)];}

function camFit(){
  const sv=[CAM.k,CAM.q,CAM.a,CAM.px,CAM.py];CAM.k=1;CAM.q=CAM.tq;CAM.a=CAM.ta;CAM.px=0;CAM.py=0;const sh=S.shake;S.shake=0;
  const pts=[[0,0],[120,0],[120,CL.H],[0,CL.H]].map(function(p){return P(p[0],p[1],0);});CAM.k=sv[0];CAM.q=sv[1];CAM.a=sv[2];CAM.px=sv[3];CAM.py=sv[4];S.shake=sh;
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;pts.forEach(function(p){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1]);});
  CAM.fitK=Math.max(2,Math.min(CAM.W*0.9/(x1-x0),CAM.H*0.84/(y1-y0+10)));
}
function camReset(){CAM.ta=CAM.view==='top'?0:Math.PI/4;CAM.a=CAM.ta;camFit();CAM.tk=CAM.k=CAM.fitK;CAM.tpx=CAM.px=0;CAM.tpy=CAM.py=CAM.view==='top'?0:CAM.H*0.03;}
function setView(v){
  /* Tampilan Atas/Isometrik/Tur adalah konsep peta 2D. Memanggilnya saat 3D
     aktif selalu mengembalikan ke 2D — termasuk saat dipanggil mode presentasi,
     supaya babak "lihat kontur dari atas" tidak pernah gagal tampil. */
  if(typeof V3!=='undefined'&&V3.on)three3DExit();
  CAM.view=v;
  if(v==='top'){CAM.tq=1;CAM.tzf=0;CAM.ta=0;}
  else{CAM.tq=0.5;CAM.tzf=0.85;if(v==='iso')CAM.ta=Math.round(CAM.a/(Math.PI/4))*(Math.PI/4)||Math.PI/4;}
  setTimeout(function(){camFit();CAM.tk=CAM.fitK;CAM.tpx=0;CAM.tpy=0;},0);
  mark('views');
}
function focusHouse(h){
  if(typeof V3!=='undefined'&&V3.on){focusHouse3(h);return;}
  if(!h||!document.getElementById('follow')||!document.getElementById('follow').checked)return;
  const dx=h.cx-CL.cx,dy=h.cy-CL.cy,c=Math.cos(CAM.ta),s=Math.sin(CAM.ta);
  const rx=dx*c-dy*s,ry=dx*s+dy*c,k=Math.max(CAM.tk,CAM.fitK*1.35);
  CAM.tk=k;CAM.tpx=-rx*k*0.6;CAM.tpy=-ry*k*CAM.tq*0.6;
}

function mapInit(){
  MC=document.getElementById('map');MG=MC.getContext('2d');
  const ro=new ResizeObserver(function(){mapResize();});ro.observe(MC);mapResize();camReset();
  let drag=null;
  MC.addEventListener('contextmenu',function(e){e.preventDefault();});
  MC.addEventListener('pointerdown',function(e){MC.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,moved:0,rot:e.shiftKey||e.button===2};MC.classList.add('drag');});
  MC.addEventListener('pointermove',function(e){
    const r=MC.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top;
    if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.moved+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY;
      if(drag.rot){CAM.ta+=dx*0.008;CAM.a=CAM.ta;}else{CAM.tpx+=dx;CAM.tpy+=dy;CAM.px=CAM.tpx;CAM.py=CAM.tpy;}
      if(CAM.view==='tour')setView('iso');return;}
    const h=hitTest(mx,my);HOVER=h?h.id:null;
    const tip=document.getElementById('hover');
    if(h){tip.style.display='block';tip.style.left=(mx+14)+'px';tip.style.top=(my+10)+'px';tip.innerHTML='<b>'+esc(hl(h))+'</b> · '+SC[h.lvl].n+(h.note?'<br><span style="color:var(--mute)">'+esc(h.note)+'</span>':'')+'<br><span style="color:var(--dim)">'+lbl('Klik untuk rincian','Click for details')+'</span>';MC.style.cursor='pointer';}
    else{tip.style.display='none';MC.style.cursor='';}
  });
  MC.addEventListener('pointerup',function(e){
    MC.classList.remove('drag');
    if(drag&&drag.moved<5){const r=MC.getBoundingClientRect();const h=hitTest(e.clientX-r.left,e.clientY-r.top);if(h)openDrawer(h.id);}
    drag=null;
  });
  MC.addEventListener('pointerleave',function(){document.getElementById('hover').style.display='none';HOVER=null;});
  /* Sama seperti peta 3D: besar delta dipakai, bukan arahnya saja, supaya
     cubitan trackpad tidak melesat. CAM.tk memang sudah dilicinkan di renderMap(). */
  MC.addEventListener('wheel',function(e){
    e.preventDefault();
    let d=e.deltaY;
    if(e.deltaMode===1)d*=16; else if(e.deltaMode===2)d*=100;
    d=Math.max(-90,Math.min(90,d));
    const f=Math.exp(-d*(e.ctrlKey?0.0075:0.0022));
    CAM.tk=Math.max(CAM.fitK*0.6,Math.min(CAM.fitK*4,CAM.tk*f));
  },{passive:false});
}
function mapResize(){
  const r=MC.getBoundingClientRect();CAM.dpr=Math.min(2,window.devicePixelRatio||1);
  if(r.width<2||r.height<2)return; /* panel disembunyikan (tampilan HP): jangan rusak skala kamera */
  CAM.W=r.width;CAM.H=r.height;MC.width=Math.max(1,r.width*CAM.dpr|0);MC.height=Math.max(1,r.height*CAM.dpr|0);
  const old=CAM.fitK;camFit();if(old)CAM.tk*=CAM.fitK/old;
}
function hitTest(mx,my){
  for(let i=HIT.length-1;i>=0;i--){const b=HIT[i];if(mx>=b.x0&&mx<=b.x1&&my>=b.y0&&my<=b.y1)return H[b.id];}
  return null;
}

/* ---------- gambar ---------- */
const UIOPT={kontur:true};
function konturX(E,y){return (E-0.22-0.0018*(132-y))/0.0165;}
function drawKontur(){
  // zona rendah (elevasi < 0,75 m) diberi warna, garis kontur tiap 0,25 m
  poly([P(0,0,0),P(konturX(0.75,0),0,0),P(konturX(0.75,CL.H),CL.H,0),P(0,CL.H,0)],MAPC.zonaRendah);
  [0.5,0.75,1.0,1.25,1.5,1.75].forEach(function(E){
    const a=[konturX(E,0),0],b=[konturX(E,CL.H),CL.H];
    if(a[0]<0&&b[0]<0)return;
    MG.setLineDash(E===0.75?[]:[3,6]);poly([P(Math.max(0,a[0]),a[1],0.02),P(Math.max(0,b[0]),b[1],0.02)],null,E===0.75?MAPC.konturUtama:MAPC.konturTipis,E===0.75?1.6:1);MG.setLineDash([]);
    const lp=P(Math.max(1,konturX(E,CL.H-3)),CL.H-3,0);MG.fillStyle=MAPC.konturLabel;MG.font=Math.max(8,CAM.k*1.0|0)+'px ui-monospace,monospace';MG.textAlign='center';MG.fillText(String(E).replace('.',',')+' m',lp[0],lp[1]);
  });
  MG.font='700 '+Math.max(9,CAM.k*1.25|0)+'px system-ui';MG.textAlign='center';
  let p=P(14,CL.H-8,0);MG.fillStyle=MAPC.tekstZonaRendah;MG.fillText(lbl('ZONA RENDAH · rawan banjir lebih dulu','LOW ZONE · floods first'),p[0],p[1]);
  p=P(98,CL.H-8,0);MG.fillStyle=MAPC.tekstZonaTinggi;MG.fillText(lbl('ZONA TINGGI · relatif aman','HIGH ZONE · relatively safe'),p[0],p[1]);
  p=P(-3,CL.H/2,0);MG.fillStyle=MAPC.airTepi;MG.fillText(lbl('SALURAN','DRAIN'),p[0],p[1]);
}
function drawGround(){
  quad(-8,-6,126,CL.H+6,0,MAPC.luar);
  quad(SALURAN.x0,-4,SALURAN.x1,CL.H+4,0,MAPC.air,MAPC.airTepi); // saluran air barat
  quad(0,0,120,CL.H,0,MAPC.tanah,MAPC.tanahTepi);
  if(UIOPT.kontur)drawKontur();
  ROADS.forEach(function(y){quad(0,y-5,120,y+5,0,MAPC.jalan);});           // jalan utama
  /* Boulevard dari garis gerbang sampai jalan terjauh (dulu digambar dari y=0,
     sisa saat gerbang masih di selatan). Ujungnya sama dengan peta 3D. */
  const jauh=jalanTerjauh()-GATE.dir*5;
  quad(55,Math.min(GATE.y,jauh),65,Math.max(GATE.y,jauh),0,MAPC.jalan);
  /* bundaran besar (BUNDAR, sama dengan peta 3D) */
  const cincin=function(r,z){const pts=[];for(let i=0;i<36;i++){const a=i/36*Math.PI*2;pts.push(P(BUNDAR.x+Math.cos(a)*r,BUNDAR.y+Math.sin(a)*r,z));}return pts;};
  poly(cincin(BUNDAR.rLuar,0),MAPC.jalan);
  ROWS.forEach(function(R){const y=R.face==='S'?R.cy+10.5:R.cy-11;quad(0,y-1.6,55,y+1.6,0,MAPC.jalanBelakang);quad(65,y-1.6,120,y+1.6,0,MAPC.jalanBelakang);}); // jalur belakang, terputus di boulevard
  MG.setLineDash([6,8]);ROADS.forEach(function(y){
    /* marka tengah jalan berhenti di cincin bundaran */
    if(y===BUNDAR.y){poly([P(0,y,0),P(BUNDAR.x-BUNDAR.rLuar,y,0)],null,MAPC.marka,1.2);poly([P(BUNDAR.x+BUNDAR.rLuar,y,0),P(120,y,0)],null,MAPC.marka,1.2);}
    else poly([P(0,y,0),P(120,y,0)],null,MAPC.marka,1.2);});
  poly(cincin((BUNDAR.rLuar+BUNDAR.rPulau)/2,0.02),null,MAPC.marka,1);MG.setLineDash([]);
  poly(cincin(BUNDAR.rPulau,0.06),MAPC.taman,MAPC.tamanTepi);
  // titik kumpul
  quad(TK.x0,TK.y0,TK.x1,TK.y1,0,MAPC.kumpul,MAPC.kumpulTepi);
  const tk=P((TK.x0+TK.x1)/2,(TK.y0+TK.y1)/2,0);MG.fillStyle=MAPC.kumpulTeks;MG.font='600 '+Math.max(9,CAM.k*1.5|0)+'px system-ui';MG.textAlign='center';MG.fillText(lbl('TITIK KUMPUL','ASSEMBLY POINT'),tk[0],tk[1]+4);
}
function drawPerimeter(){
  PAGAR.forEach(function(w){
    poly([P(w[0],w[1],0),P(w[2],w[3],0),P(w[2],w[3],2.2),P(w[0],w[1],2.2)],MAPC.tembok,MAPC.tembokTepi);
  });
}
function drawWalls(){
  /* Status gerbang memakai warna status yang sama dengan panel (SC). */
  const gi=S.gate==='terkunci'?3:(S.gate==='ditahan'?1:0),g=S.gate,gc=SC[gi].c;
  // gerbang
  const open=g==='terbuka';
  poly([P(55,GATE.y,0),P(open?57:65,GATE.y,0),P(open?57:65,GATE.y,2.6),P(55,GATE.y,2.6)],rgba(SC[gi].rgb,.28),gc,2);
  const gp=P(60,gy(-3),3);MG.fillStyle=gc;MG.font='700 '+Math.max(9,CAM.k*1.4|0)+'px system-ui';MG.textAlign='center';MG.fillText(lbl('GERBANG · ','GATE · ')+gateLab(g).toUpperCase(),gp[0],gp[1]);
  // pos satpam
  {const r=gyr(4.5,8.5);box3(66.5,r[0],70,r[1],2.8,MAPC.pos,MAPC.posTepi);}
  /* CCTV area umum. Semuanya dari daftar CAMS yang sama dengan peta 3D, jadi
     tidak ada kamera yang muncul di satu peta saja. Kamera titik banjir
     digambar lebih besar dan menyala saat AI sedang membaca patoknya. */
  CAMS.forEach(function(c){
    const tinggi=c.t==='banjir'?5.2:4.2;
    const rc=P(c.x,c.y,tinggi),rb=P(c.x,c.y,0);
    MG.strokeStyle=MAPC.cctv;MG.lineWidth=1.5;
    MG.beginPath();MG.moveTo(rb[0],rb[1]);MG.lineTo(rc[0],rc[1]);MG.stroke();
    const aktif=c.t==='banjir'&&S.roadFrame;
    MG.fillStyle=aktif?MAPC.cctvAktif:MAPC.cctv;
    MG.beginPath();MG.arc(rc[0],rc[1],Math.max(2.5,CAM.k*(c.t==='banjir'?0.7:0.5)),0,7);MG.fill();
    /* patok warna: tiga pita pada ambang yang sama dengan mesin banjir */
    if(c.t!=='banjir')return;
    const px=c.x-0.9;
    [[0,PATOK_AMBANG[0],SC[0].c],[PATOK_AMBANG[0],PATOK_AMBANG[1],SC[1].c],[PATOK_AMBANG[1],1.2,SC[3].c]]
      .forEach(function(seg){
        const a=P(px,c.y,seg[0]),b=P(px,c.y,seg[1]);
        MG.strokeStyle=seg[2];MG.lineWidth=Math.max(2,CAM.k*0.5);
        MG.beginPath();MG.moveTo(a[0],a[1]);MG.lineTo(b[0],b[1]);MG.stroke();
      });
  });
}
function box3(x0,y0,x1,y1,hz,col,edge){
  const c=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]],n=[[0,-1],[1,0],[0,1],[-1,0]];
  for(let i=0;i<4;i++){const v=nry(n[i][0],n[i][1]);if(v<=0)continue;const a=c[i],b=c[(i+1)%4];
    poly([P(a[0],a[1],0),P(b[0],b[1],0),P(b[0],b[1],hz),P(a[0],a[1],hz)],rgba(shade(col,0.75+0.35*nrx(n[i][0],n[i][1])),1),rgba(edge,.5));}
  poly(c.map(function(p){return P(p[0],p[1],hz);}),rgba(shade(col,1.25),1),rgba(edge,.7));
}
function drawFlood(){
  const f=S.flood;if(!f)return;const cs=4;
  for(let x=0;x<120;x+=cs)for(let y=0;y<CL.H;y+=cs){
    const d=f.w-elev(x+cs/2,y+cs/2);if(d<=-0.05)continue;
    const a=Math.max(0.08,Math.min(0.55,0.15+d*0.9));
    quad(x,y,x+cs,y+cs,Math.max(0,d)*1.2,'rgba('+MAPC.banjir+','+a+')');
  }
}
/* Prisma: 4 sudut alas (searah jarum jam), z bawah, z atas per sudut (atap miring). */
function prism(c,z0,zt,wall,top,edge,deco){
  const n=[[0,-1],[1,0],[0,1],[-1,0]],out=[];
  for(let i=0;i<4;i++){const a=c[i],b=c[(i+1)%4];const q=[P(a[0],a[1],z0),P(b[0],b[1],z0),P(b[0],b[1],zt[(i+1)%4]),P(a[0],a[1],zt[i])];out.push.apply(out,q);
    if(nry(n[i][0],n[i][1])<=0)continue;
    poly(q,rgba(shade(wall,0.80+0.22*nrx(n[i][0],n[i][1])),1),edge||MAPC.dindingTepi);
    if(deco)deco(i,a,b,z0,Math.min(zt[i],zt[(i+1)%4]));}
  if(top)poly(c.map(function(p,i){return P(p[0],p[1],zt[i]);}),rgba(top,1),edge||MAPC.dindingTepi);
  return out;
}
function rectC(x0,y0,x1,y1){return [[x0,y0],[x1,y0],[x1,y1],[x0,y1]];}
/* Tiga nada dinding pucat supaya deretan rumah tidak terlihat seragam. */
const WALLS=[[232,237,243],[238,233,224],[226,233,242]];
function drawHouse(h,now){
  const w=h.w,d=4.6,st=SC[h.lvl],pulse=h.lvl?0.5+0.5*Math.sin(now/220):0;
  const front=h.face==='S'?-1:1;               // arah jalan (sumbu y)
  const x0=h.cx-w,x1=h.cx+w,y0=h.cy-d,y1=h.cy+d;
  const base=shade(WALLS[(h.no+h.blok.charCodeAt(0))%3],h.power?1:0.84); /* listrik padam = sedikit kelabu */
  const wood=MAPC.kayu,glassLit=h.fire?[255,150,70]:(h.power&&(h.lamp||h.lampN||!h.kosong)?MAPC.kacaTerang:MAPC.kacaGelap);
  const pts=[];
  if(h.lvl){const r=7.2+pulse*2.5,ring=[];for(let i=0;i<28;i++){const t=i/28*Math.PI*2;ring.push(P(h.cx+Math.cos(t)*r*1.15,h.cy+Math.sin(t)*r,0.05));}poly(ring,rgba(st.rgb,0.10+0.12*pulse),rgba(st.rgb,0.55+0.4*pulse),1.5);}
  // carport (slab tipis di depan, sisi kiri/kanan bergantian)
  const cpx=h.no%2?[x0+0.3,x0+4.3]:[x1-4.3,x1-0.3];
  const cpy=front<0?[y0-3.4,y0]:[y1,y1+3.4];
  const frontVis=nry(0,front)>0;
  const carport=function(){
    const cz=2.5,c=rectC(cpx[0],cpy[0],cpx[1],cpy[1]);
    [[cpx[0],cpy[front<0?0:1]],[cpx[1],cpy[front<0?0:1]]].forEach(function(p){const a=P(p[0],p[1],0),b=P(p[0],p[1],cz);MG.strokeStyle=MAPC.carportTiang;MG.lineWidth=1;MG.beginPath();MG.moveTo(a[0],a[1]);MG.lineTo(b[0],b[1]);MG.stroke();});
    poly(c.map(function(p){return P(p[0],p[1],cz);}),MAPC.carport,MAPC.carportTepi);
  };
  if(!frontVis)carport();
  // dekorasi dinding: kaca besar + panel kayu
  const deco=function(lv){return function(i,a,b,z0,zt){
    const L=function(t,z){return P(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,z);};
    const g=glassLit,ga=h.fire?0.6+0.4*Math.random():0.85;
    poly([L(0.12,z0+0.6),L(0.55,z0+0.6),L(0.55,zt-0.5),L(0.12,zt-0.5)],rgba(g,ga),MAPC.dindingTepi);
    poly([L(0.68,z0),L(0.86,z0),L(0.86,zt),L(0.68,zt)],rgba(shade(wood,lv),1));
  };};
  // lantai 1
  pts.push.apply(pts,prism(rectC(x0,y0,x1,y1),0,[3.3,3.3,3.3,3.3],base,shade(base,1.15),null,deco(h.power?0.9:0.5)));
  let topC=rectC(x0,y0,x1,y1),topZ=3.3;
  // lantai 2 berundak (mundur dari jalan, geser ke satu sisi)
  if(h.lantai===2){
    const ux0=h.no%2?x0+w*0.45:x0,ux1=h.no%2?x1:x1-w*0.45,uy0=front<0?y0+1.2:y0,uy1=front<0?y1:y1-1.2;
    pts.push.apply(pts,prism(rectC(ux0,uy0,ux1,uy1),3.3,[6.4,6.4,6.4,6.4],shade(base,1.05),null,null,deco(h.power?0.9:0.5)));
    topC=rectC(ux0,uy0,ux1,uy1);topZ=6.4;
  }
  // atap: pelat datar ber-overhang atau atap miring satu arah; warna = status
  const roofCol=h.lvl?shade(st.roof,0.92+0.14*pulse):MAPC.atap;
  const o=0.55,rc=[[topC[0][0]-o,topC[0][1]-o],[topC[1][0]+o,topC[1][1]-o],[topC[2][0]+o,topC[2][1]+o],[topC[3][0]-o,topC[3][1]+o]];
  const rise=h.roof==='miring'?1.5:0;
  const zt=front<0?[topZ+0.35,topZ+0.35,topZ+0.35+rise,topZ+0.35+rise]:[topZ+0.35+rise,topZ+0.35+rise,topZ+0.35,topZ+0.35];
  pts.push.apply(pts,prism(rc,topZ,zt,shade(roofCol,0.86),roofCol,MAPC.atapTepi));
  if(frontVis)carport();
  const ap=P(h.cx,h.cy,topZ+0.4+rise);pts.push(ap);
  if(h.fire){for(let i=0;i<7;i++){const sp=P(h.cx+(Math.random()-0.5)*4,h.cy+(Math.random()-0.5)*3,topZ+1+Math.random()*6);MG.fillStyle='rgba(255,'+(110+Math.random()*80|0)+',40,'+(0.35+Math.random()*0.4)+')';MG.beginPath();MG.arc(sp[0],sp[1],CAM.k*(0.6+Math.random()),0,7);MG.fill();}}
  if(h.siren&&Math.sin(now/120)>0){MG.fillStyle=rgba(st.rgb,0.9);MG.beginPath();MG.arc(ap[0],ap[1]-4,Math.max(2.5,CAM.k*0.5),0,7);MG.fill();}
  const sel=S.drawer.open&&S.drawer.id===h.id,hov=HOVER===h.id;
  MG.font='700 '+Math.max(9,CAM.k*1.3|0)+'px system-ui';MG.textAlign='center';
  MG.fillStyle=sel?MAPC.teksRumahPilih:(h.lvl?st.c:MAPC.teksRumah);MG.fillText(h.id,ap[0],ap[1]-Math.max(6,CAM.k*1.1));
  if(h.warn){MG.fillStyle=SC[1].c;MG.fillText('!',ap[0]+CAM.k*1.6,ap[1]-CAM.k*1.1);}
  if(pintuKunci(h)&&CAM.k>5){MG.fillStyle=MAPC.teksRumah;MG.font=Math.max(8,CAM.k*1.0|0)+'px system-ui';MG.fillText('🔒',ap[0]-CAM.k*1.8,ap[1]-CAM.k*1.1);}
  if(sel||hov){poly([P(x0-0.6,y0-0.6,0),P(x1+0.6,y0-0.6,0),P(x1+0.6,y1+0.6,0),P(x0-0.6,y1+0.6,0)],null,sel?MAPC.pilih:MAPC.hover,sel?2:1.2);}
  let bx0=1e9,bx1=-1e9,by0=1e9,by1=-1e9;pts.forEach(function(p){bx0=Math.min(bx0,p[0]);bx1=Math.max(bx1,p[0]);by0=Math.min(by0,p[1]);by1=Math.max(by1,p[1]);});
  HIT.push({id:h.id,x0:bx0,x1:bx1,y0:by0-8,y1:by1,dep:P(h.cx,h.cy,0)[2]});
}
/* ---------- fasilitas umum ---------- */
function facLabel(f,z){if(!f.label||CAM.k<3.2)return;const p=P((f.x0+f.x1)/2,(f.y0+f.y1)/2,z||0);MG.fillStyle=MAPC.labelFasilitas;MG.font='600 '+Math.max(8,CAM.k*1.05|0)+'px system-ui';MG.textAlign='center';MG.fillText(f.label,p[0],p[1]);}
function drawFacGround(){
  // jogging track
  MG.setLineDash([]);poly(JOG.map(function(p){return P(p[0],p[1],0.02);}),null,MAPC.jogging,Math.max(1.5,CAM.k*0.55));
  FAC.forEach(function(f){
    if(f.t==='basket'){quad(f.x0,f.y0,f.x1,f.y1,0.03,MAPC.lapangan,MAPC.lapanganGaris);
      const mx=(f.x0+f.x1)/2;poly([P(mx,f.y0,0.04),P(mx,f.y1,0.04)],null,MAPC.lapanganGaris,1);
      const ring=[];for(let i=0;i<20;i++){const t=i/20*Math.PI*2;ring.push(P(mx+Math.cos(t)*1.8,(f.y0+f.y1)/2+Math.sin(t)*1.8,0.04));}poly(ring,null,MAPC.lapanganGaris,1);}
    else if(f.t==='main'){quad(f.x0,f.y0,f.x1,f.y1,0.03,MAPC.bermain,MAPC.bermainTepi);}
    else if(f.t==='kolam'){quad(f.x0-1,f.y0-1,f.x1+1,f.y1+1,0.02,MAPC.kolamTepi);quad(f.x0+1,f.y0+1,f.x1-1,f.y1-1,0.05,MAPC.air,MAPC.airTepi);}
    else if(f.t==='taman'){quad(f.x0,f.y0,f.x1,f.y1,0.02,MAPC.taman,MAPC.tamanTepi);}
  });
  /* median boulevard: dari mulut gerbang ke ujung boulevard, terputus di jalan
     utama & bundaran (sama dengan peta 3D) */
  {const jauh=jalanTerjauh()-GATE.dir*5;
   let seg=[[Math.min(gy(3.4),jauh),Math.max(gy(3.4),jauh)]];
   ROADS.forEach(function(r){const w=r===BUNDAR.y?BUNDAR.rLuar+1.4:6.4,lo=r-w,hi=r+w,n=[];
     seg.forEach(function(q){if(hi<=q[0]||lo>=q[1]){n.push(q);return;}if(lo>q[0])n.push([q[0],lo]);if(hi<q[1])n.push([hi,q[1]]);});seg=n;});
   seg.forEach(function(q){quad(59,q[0],61,q[1],0.05,MAPC.taman);});}
}
function drawFacObjects(objs,now){
  FAC.forEach(function(f){
    const cx=(f.x0+f.x1)/2,cy=(f.y0+f.y1)/2,dep=P(cx,cy,0)[2];
    if(f.t==='basket')objs.push({d:dep,f:function(){[f.x0+0.8,f.x1-0.8].forEach(function(x){const b=P(x,cy,0),t=P(x,cy,3.2);MG.strokeStyle=MAPC.carportTepi;MG.lineWidth=1.5;MG.beginPath();MG.moveTo(b[0],b[1]);MG.lineTo(t[0],t[1]);MG.stroke();MG.strokeStyle=MAPC.bola;MG.beginPath();MG.arc(t[0],t[1],CAM.k*0.45,0,7);MG.stroke();});facLabel(f,0.1);}});
    else if(f.t==='main')objs.push({d:dep,f:function(){prism(rectC(f.x0+2,f.y0+2,f.x0+5,f.y0+4.5),0,[3,3,0.5,0.5],MAPC.perosotan,MAPC.perosotanTepi);
      const a=P(f.x1-5,cy,0),b=P(f.x1-5,cy,2.6),c=P(f.x1-1.5,cy,2.6),d=P(f.x1-1.5,cy,0);MG.strokeStyle=MAPC.panjatan;MG.lineWidth=1.6;MG.beginPath();MG.moveTo(a[0],a[1]);MG.lineTo(b[0],b[1]);MG.lineTo(c[0],c[1]);MG.lineTo(d[0],d[1]);MG.stroke();facLabel(f,0.1);}});
    else if(f.t==='balai')objs.push({d:dep,f:function(){prism(rectC(f.x0,f.y0,f.x1,f.y1),0,[4,4,4,4],MAPC.balai,null,null,function(i,a,b,z0,zt){const L=function(t,z){return P(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,z);};poly([L(0.1,z0+0.5),L(0.9,z0+0.5),L(0.9,zt-0.6),L(0.1,zt-0.6)],rgba(MAPC.kacaTerang,.75));});
      prism(rectC(f.x0-0.8,f.y0-0.8,f.x1+0.8,f.y1+0.8),4,[4.5,4.5,4.5,4.5],shade(MAPC.atap,0.86),MAPC.atap);facLabel(f,5.2);}});
    else if(f.t==='musala')objs.push({d:dep,f:function(){prism(rectC(f.x0+1,f.y0+2,f.x1-1,f.y1-2),0,[3.6,3.6,3.6,3.6],MAPC.musala,[13,148,136],null,function(i,a,b,z0,zt){const L=function(t,z){return P(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,z);};poly([L(0.3,z0+0.6),L(0.7,z0+0.6),L(0.7,zt-0.6),L(0.3,zt-0.6)],rgba(MAPC.kacaTerang,.7));});
      const dm=P(cx,cy,3.6);MG.fillStyle=MAPC.kubah;MG.beginPath();MG.ellipse(dm[0],dm[1],CAM.k*1.6,CAM.k*1.1,0,Math.PI,0);MG.fill();facLabel(f,6);}});
    else if(f.t==='kolam'||f.t==='taman')objs.push({d:dep-50,f:function(){facLabel(f,0.2);}});
  });
}
function drawNpc(p,now){
  const s=p.small?0.7:1,b=P(p.x,p.y,0),t=P(p.x,p.y,1.7*s),hd=P(p.x,p.y,2.15*s);
  const moving=p.path&&p.path.length,sw=moving?Math.sin(now/110+p.id)*CAM.k*0.25:0;
  MG.strokeStyle=rgba(p.c,0.95);MG.lineWidth=Math.max(1.4,CAM.k*0.32*s);MG.lineCap='round';
  MG.beginPath();MG.moveTo(b[0]-sw,b[1]);MG.lineTo(t[0],t[1]);MG.moveTo(b[0]+sw,b[1]);MG.lineTo(t[0],t[1]);MG.moveTo(t[0],t[1]);MG.lineTo(hd[0],hd[1]+CAM.k*0.2);MG.stroke();
  MG.fillStyle=rgba(p.c,1);MG.beginPath();MG.arc(hd[0],hd[1],Math.max(1.6,CAM.k*0.32*s),0,7);MG.fill();
  if(p.mode==='evac'){MG.fillStyle=SC[0].c;MG.beginPath();MG.arc(hd[0],hd[1]-CAM.k*0.7,Math.max(1.2,CAM.k*0.18),0,7);MG.fill();}
}
function drawTree(t){
  /* Pohon sengaja kecil & bergaris tepi: di denah terang, gumpalan hijau besar
     menutupi massa bangunan dan membuat peta sulit dibaca. */
  const b=P(t[0],t[1],0),tp=P(t[0],t[1],2.8),r=CAM.k*1.15;
  MG.strokeStyle=MAPC.pohonBatang;MG.lineWidth=Math.max(1,CAM.k*0.26);
  MG.beginPath();MG.moveTo(b[0],b[1]);MG.lineTo(tp[0],tp[1]);MG.stroke();
  MG.fillStyle=MAPC.pohonDaun;MG.beginPath();MG.arc(tp[0],tp[1],r,0,7);MG.fill();
  MG.strokeStyle=MAPC.pohonTepi;MG.lineWidth=1;MG.stroke();
  MG.fillStyle=MAPC.pohonKilau;MG.beginPath();MG.arc(tp[0]-r*0.3,tp[1]-r*0.35,r*0.42,0,7);MG.fill();
}
function drawLamp(l){
  /* Di denah terang, halo besar membuat peta kotor. Lampu digambar sebagai
     tiang tipis + titik hangat kecil, dengan halo sangat halus saja. */
  const b=P(l[0],l[1],0),tp=P(l[0],l[1],4);
  MG.strokeStyle=MAPC.lampuTiang;MG.lineWidth=1;MG.beginPath();MG.moveTo(b[0],b[1]);MG.lineTo(tp[0],tp[1]);MG.stroke();
  const g=MG.createRadialGradient(tp[0],tp[1],0,tp[0],tp[1],CAM.k*1.8);
  g.addColorStop(0,'rgba('+MAPC.lampuCahaya+',.30)');g.addColorStop(1,'rgba('+MAPC.lampuCahaya+',0)');
  MG.fillStyle=g;MG.beginPath();MG.arc(tp[0],tp[1],CAM.k*1.8,0,7);MG.fill();
  MG.fillStyle='rgba('+MAPC.lampuCahaya+',.95)';MG.beginPath();MG.arc(tp[0],tp[1],Math.max(1.2,CAM.k*0.22),0,7);MG.fill();
}
function drawMover(x,y,col,label,now){
  const p=P(x,y,0.8),r=Math.max(3.5,CAM.k*0.75);
  MG.fillStyle=rgba(col,0.25+0.15*Math.sin(now/180));MG.beginPath();MG.arc(p[0],p[1],r*2.4,0,7);MG.fill();
  MG.fillStyle=rgba(col,1);MG.beginPath();MG.arc(p[0],p[1],r,0,7);MG.fill();MG.strokeStyle=MAPC.moverTepi;MG.lineWidth=1.8;MG.stroke();
  MG.font='700 '+Math.max(9,CAM.k*1.1|0)+'px system-ui';MG.textAlign='center';
  MG.lineWidth=3;MG.strokeStyle=MAPC.moverHalo;MG.strokeText(label,p[0],p[1]-r-5);
  MG.fillStyle=MAPC.moverTeks;MG.fillText(label,p[0],p[1]-r-5);
}
function drawWaves(){
  S.wave=S.wave.filter(function(w){return S.t-w.t<7;});
  S.wave.forEach(function(w){const age=(S.t-w.t)/7,r=4+age*30;const ring=[];for(let i=0;i<40;i++){const t=i/40*Math.PI*2;ring.push(P(w.x+Math.cos(t)*r,w.y+Math.sin(t)*r,0.1));}
    MG.globalAlpha=Math.max(0,1-age);poly(ring,null,w.c,2.2);MG.globalAlpha=1;});
}
function drawWeather(now){
  const W=CAM.W,Hh=CAM.H;
  if(S.rain>0.02){MG.strokeStyle='rgba('+MAPC.hujan+','+(0.14+0.26*S.rain)+')';MG.lineWidth=1;MG.beginPath();
    const n=Math.floor(RAIN.length*Math.min(1,S.rain+0.2));for(let i=0;i<n;i++){const r=RAIN[i];const x=((r[0]*W+now*0.05*r[2])%W),y=((r[1]*Hh+now*0.6*r[2])%Hh);MG.moveTo(x,y);MG.lineTo(x-3,y+12);}MG.stroke();}
  if(S.flash>0.05){MG.fillStyle='rgba('+MAPC.silau+','+(S.flash*0.55)+')';MG.fillRect(0,0,W,Hh);
    if(S.bolt&&S.t-S.bolt.t<0.4){const b=P(S.bolt.x,S.bolt.y,0);MG.strokeStyle=MAPC.kilat;MG.lineWidth=2.5;MG.beginPath();let x=b[0]+(Math.random()-0.5)*40,y=0;MG.moveTo(x,y);while(y<b[1]){y+=20+Math.random()*25;x+=(Math.random()-0.5)*26;MG.lineTo(x,Math.min(y,b[1]));}MG.stroke();}}
}
function renderMap(now){
  if(!MG)return;
  const e=0.14;
  if(CAM.view==='tour'&&S.running)CAM.ta+=0.0016;
  CAM.a+=(CAM.ta-CAM.a)*e;CAM.k+=(CAM.tk-CAM.k)*e;CAM.px+=(CAM.tpx-CAM.px)*e;CAM.py+=(CAM.tpy-CAM.py)*e;CAM.q+=(CAM.tq-CAM.q)*e;CAM.zf+=(CAM.tzf-CAM.zf)*e;
  MG.setTransform(CAM.dpr,0,0,CAM.dpr,0,0);
  const bg=MG.createRadialGradient(CAM.W/2,CAM.H/2,10,CAM.W/2,CAM.H/2,Math.max(CAM.W,CAM.H)*0.7);bg.addColorStop(0,MAPC.bg0);bg.addColorStop(1,MAPC.bg1);MG.fillStyle=bg;MG.fillRect(0,0,CAM.W,CAM.H);
  drawGround();drawFacGround();drawPerimeter();drawFlood();drawWaves();
  // jejak pelaku
  if(S.intr&&S.intr.trail.length>1){MG.setLineDash([4,5]);poly(S.intr.trail.map(function(p){return P(p[0],p[1],0.3);}),null,MAPC.jejak,2);MG.setLineDash([]);}
  // objek urut kedalaman
  const objs=[];
  HL.forEach(function(h){objs.push({d:P(h.cx,h.cy,0)[2],f:function(){drawHouse(h,now);}});});
  TREES.forEach(function(t){objs.push({d:P(t[0],t[1],0)[2],f:function(){drawTree(t);}});});
  LAMPS.forEach(function(l){objs.push({d:P(l[0],l[1],0)[2],f:function(){drawLamp(l);}});});
  objs.push({d:P(60,0,0)[2],f:drawWalls});
  drawFacObjects(objs,now);
  (S.npc||[]).forEach(function(p){objs.push({d:P(p.x,p.y,0)[2]+0.3,f:function(){drawNpc(p,now);}});});
  if(S.ball&&S.npc&&S.npc.some(function(p){return p.kind==='basket'&&p.mode==='normal';}))objs.push({d:P(S.ball.x,S.ball.y,0)[2]+0.4,f:function(){const q=P(S.ball.x,S.ball.y,0.4+S.ball.z);MG.fillStyle=MAPC.bola;MG.beginPath();MG.arc(q[0],q[1],Math.max(1.6,CAM.k*0.3),0,7);MG.fill();}});
  objs.push({d:P(S.sp.x,S.sp.y,0)[2]+0.5,f:function(){drawMover(S.sp.x,S.sp.y,[29,78,216],lbl('Satpam','Guard'),now);}});
  if(S.intr)objs.push({d:P(S.intr.x,S.intr.y,0)[2]+0.5,f:function(){drawMover(S.intr.x,S.intr.y,[185,28,28],S.intr.cornered?lbl('Diamankan','Secured'):lbl('Terduga','Suspect'),now);}});
  objs.sort(function(a,b){return a.d-b.d;});
  HIT=[];objs.forEach(function(o){o.f();});
  HIT.sort(function(a,b){return a.dep-b.dep;});
  drawWeather(now);
}
