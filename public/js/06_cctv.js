/* ===================== FRAME CCTV SIMULASI =====================
   Menggambar "foto kamera" fiktif di canvas lalu mengubahnya ke JPEG (data URL)
   untuk dikirim ke Astra. Tidak memakai rekaman orang sungguhan.
   Bisa diganti foto/klip milik sendiri: taruh file di public/media/cctv/
   dengan nama orang.jpg, kucing.jpg, asap.jpg, jalan_kuning.jpg, jalan_merah.jpg
   (hanya rekaman fiktif milik tim, dengan izin semua orang di dalamnya).
   ================================================================ */
const CCTV=(function(){
  const W=640,Hh=360,over={};
  const names=['orang','kucing','asap','jalan_kuning','jalan_merah'];
  /* Foto pengganti dimuat hanya bila terdaftar di media/cctv/manifest.json → {"files":["orang.jpg",...]} */
  if(typeof fetch!=='undefined'&&typeof Image!=='undefined')fetch('media/cctv/manifest.json').then(function(r){return r.ok?r.json():{files:[]};}).then(function(m){
    (m.files||[]).forEach(function(f){const n=f.replace(/\.(jpe?g|png|webp)$/i,'');if(names.indexOf(n)<0)return;const im=new Image();im.onload=function(){over[n]=im;};im.src='media/cctv/'+f;});
  }).catch(function(){});
  function noise(g,a){for(let i=0;i<900;i++){g.fillStyle='rgba(255,255,255,'+(Math.random()*a)+')';g.fillRect(Math.random()*W,Math.random()*Hh,1.5,1.5);}}
  function stamp(g,cam){
    g.fillStyle='rgba(0,0,0,.55)';g.fillRect(0,0,W,26);
    g.fillStyle='#e8f0ff';g.font='14px monospace';
    g.fillText(cam+'  '+(typeof clock==='function'?clock():'00:00:00')+lbl('  SIMULASI · DATA FIKTIF','  SIMULATION · FICTIONAL DATA'),10,18);
  }
  function yard(g){
    const gr=g.createLinearGradient(0,0,0,Hh);gr.addColorStop(0,'#1b2433');gr.addColorStop(1,'#0c1118');g.fillStyle=gr;g.fillRect(0,0,W,Hh);
    g.fillStyle='#2a3342';g.fillRect(0,40,W,150);                 // dinding rumah
    g.fillStyle='#46526a';g.fillRect(380,70,120,90);               // jendela
    g.strokeStyle='#8090a8';g.lineWidth=4;g.strokeRect(380,70,120,90);g.beginPath();g.moveTo(440,70);g.lineTo(440,160);g.stroke();
    g.fillStyle='#3a2f25';g.fillRect(120,60,90,130);               // pintu belakang
    g.fillStyle='#1e2a1e';g.fillRect(0,190,W,170);                 // rumput
    g.strokeStyle='#55606f';g.lineWidth=3;for(let x=0;x<W;x+=26){g.beginPath();g.moveTo(x,250);g.lineTo(x,330);g.stroke();} // pagar
    g.beginPath();g.moveTo(0,265);g.lineTo(W,265);g.moveTo(0,310);g.lineTo(W,310);g.stroke();
    const lg=g.createRadialGradient(520,40,5,520,40,260);lg.addColorStop(0,'rgba(255,230,160,.35)');lg.addColorStop(1,'rgba(255,230,160,0)');g.fillStyle=lg;g.fillRect(0,0,W,Hh);
  }
  function person(g,x,y,s){
    g.fillStyle='#0a0d12';
    g.beginPath();g.arc(x,y-62*s,11*s,0,7);g.fill();
    g.fillRect(x-14*s,y-50*s,28*s,46*s);
    g.fillRect(x-12*s,y-6*s,10*s,40*s);g.fillRect(x+2*s,y-6*s,10*s,40*s);
    g.save();g.translate(x+14*s,y-46*s);g.rotate(-0.9);g.fillRect(0,0,9*s,38*s);g.restore();
    g.fillRect(x-22*s,y-48*s,9*s,36*s);
  }
  function cat(g,x,y){
    g.fillStyle='#0a0d12';g.beginPath();g.ellipse(x,y,26,13,0,0,7);g.fill();
    g.beginPath();g.arc(x+26,y-10,9,0,7);g.fill();
    g.beginPath();g.moveTo(x+20,y-16);g.lineTo(x+23,y-26);g.lineTo(x+27,y-17);g.moveTo(x+28,y-17);g.lineTo(x+32,y-26);g.lineTo(x+34,y-14);g.fill();
    for(const dx of [-18,-8,10,18])g.fillRect(x+dx,y+6,4,14);
    g.strokeStyle='#0a0d12';g.lineWidth=4;g.beginPath();g.moveTo(x-26,y);g.quadraticCurveTo(x-46,y-10,x-40,y-30);g.stroke();
  }
  function smoke(g){
    g.fillStyle='#252e3c';g.fillRect(0,0,W,Hh);
    g.fillStyle='#3b4556';g.beginPath();g.moveTo(140,200);g.lineTo(320,90);g.lineTo(500,200);g.fill(); // atap
    g.fillStyle='#2c3546';g.fillRect(170,200,300,140);
    for(let i=0;i<26;i++){const r=25+Math.random()*45;g.fillStyle='rgba(150,155,165,'+(0.18+Math.random()*0.25)+')';g.beginPath();g.arc(300+Math.random()*120-40+i*3,140-i*6+Math.random()*20,r,0,7);g.fill();}
    g.fillStyle='rgba(255,140,60,.18)';g.fillRect(330,160,90,40);
  }
  function road(g,w){
    const gr=g.createLinearGradient(0,0,0,Hh);gr.addColorStop(0,'#141b26');gr.addColorStop(1,'#0b0f16');g.fillStyle=gr;g.fillRect(0,0,W,Hh);
    g.fillStyle='#2b3140';g.beginPath();g.moveTo(0,Hh);g.lineTo(250,120);g.lineTo(390,120);g.lineTo(W,Hh);g.fill(); // jalan
    g.fillStyle='#222a36';g.fillRect(0,90,200,130);g.fillRect(440,90,200,130);  // rumah kiri-kanan
    // patok meteran
    const px=520,base=330,hgt=200;
    const bands=[['#2fbf71',0,0.35],['#f5b83d',0.35,0.65],['#ff4d5e',0.65,1]];
    bands.forEach(function(b){g.fillStyle=b[0];g.fillRect(px,base-hgt*b[2],22,hgt*(b[2]-b[1]));});
    g.strokeStyle='#e6edf7';g.lineWidth=2;g.strokeRect(px,base-hgt,22,hgt);
    for(let i=1;i<10;i++){g.beginPath();g.moveTo(px,base-hgt*i/10);g.lineTo(px+8,base-hgt*i/10);g.stroke();}
    // air
    const lvl=Math.max(0,Math.min(1,(w-0.10)/0.9));const wy=base-hgt*lvl;
    g.fillStyle='rgba(70,120,170,.62)';g.fillRect(0,wy,W,Hh-wy);
    g.strokeStyle='rgba(200,225,255,.5)';g.lineWidth=1.5;for(let i=0;i<14;i++){const y=wy+6+i*9;g.beginPath();g.moveTo(Math.random()*W,y);g.lineTo(Math.random()*W,y);g.stroke();}
    g.strokeStyle='rgba(200,220,255,.25)';for(let i=0;i<120;i++){const x=Math.random()*W,y=Math.random()*Hh;g.beginPath();g.moveTo(x,y);g.lineTo(x-4,y+12);g.stroke();} // hujan
  }
  function frame(scene,o){
    o=o||{};
    if(typeof document==='undefined')return 'data:image/jpeg;base64,';
    const c=document.createElement('canvas');c.width=W;c.height=Hh;const g=c.getContext('2d');
    let key=scene,cam='CAM-'+(o.house?o.house.id:'XX');
    if(scene==='jalan'){key=(o.w||0)>=0.65?'jalan_merah':'jalan_kuning';cam=lbl('CAM-JALAN-BARAT','CAM-WEST-STREET');}
    if(over[key]){g.drawImage(over[key],0,0,W,Hh);}
    else if(scene==='orang'){yard(g);person(g,330,250,1.3);}
    else if(scene==='kucing'){yard(g);cat(g,300,300);}
    else if(scene==='asap'){smoke(g);}
    else if(scene==='jalan'){road(g,o.w||0.5);}
    noise(g,0.12);stamp(g,cam);
    return c.toDataURL('image/jpeg',0.72);
  }
  return {frame:frame,W:W,H:Hh};
})();
