/* ===================== HALAMAN MASUK =====================
   Akun DEMO saja: tidak ada kata sandi sungguhan dan tidak ada server.
   Pilihan akun disimpan di sessionStorage ('rk_akun') lalu dibaca dashboard
   (14_akun.js) untuk memasang peran awal lewat setRole() — fungsi yang sama
   dengan tombol peran di dashboard. Semua nama & alamat email fiktif.
   Skrip klasik, ikut `npm run check`.
   ========================================================== */
(function(){
  if(typeof document==='undefined')return;
  var AKUN={
    satpam:  {email:'satpam@rumahkita.demo',  peran:'satpam'},
    pengurus:{email:'pengurus@rumahkita.demo',peran:'pengurus'},
    pemilik: {email:'a3@rumahkita.demo',      peran:'pemilik',rumah:'A3'},
    juri:    {email:'juri@rumahkita.demo',    peran:'satpam',juri:true}
  };
  var diam=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $=function(id){return document.getElementById(id);};
  var sibuk=false;

  /* jam di panggung: jam simulasi dimulai 21:47, berjalan sungguhan */
  var t0=Date.now(),jam=$('jam');
  function tik(){var s=(21*3600+47*60+Math.floor((Date.now()-t0)/1000))%86400,p=function(n){return String(n).padStart(2,'0');};
    if(jam)jam.textContent=p(Math.floor(s/3600))+':'+p(Math.floor(s/60)%60)+':'+p(s%60);}
  tik();setInterval(tik,1000);

  function status(buka){
    var el=document.querySelector('.pg-status');if(!el)return;
    var id=LANG==='id';
    el.textContent=buka?(id?el.dataset.stBuka:el.dataset.stBukaEn):(id?el.dataset.stKunci:el.dataset.stKunciEn);
  }
  document.addEventListener('DOMContentLoaded',function(){status(false);});
  document.addEventListener('click',function(e){if(e.target.closest('[data-lang]'))setTimeout(function(){status(document.body.classList.contains('membuka'));},0);});

  /* ketik email & kata sandi demo dengan cepat, supaya terlihat "login" sungguhan */
  function ketik(el,teks,ms){
    return new Promise(function(r){
      if(diam){el.value=teks;r();return;}
      var i=0,n=teks.length,step=Math.max(8,ms/n);el.value='';
      (function go(){el.value=teks.slice(0,++i);if(i<n)setTimeout(go,step);else r();})();
    });
  }
  function galat(msg){var g=$('galat');g.textContent=msg;g.classList.remove('on');void g.offsetWidth;g.classList.add('on');}

  function masuk(kunci,tombol){
    if(sibuk)return;sibuk=true;
    var a=AKUN[kunci];
    try{
      sessionStorage.setItem('rk_akun',JSON.stringify({kunci:kunci,peran:a.peran,rumah:a.rumah||null,juri:!!a.juri,email:a.email,t:Date.now()}));
      sessionStorage.setItem('rk_dari_gerbang','1');
    }catch(e){}
    if(tombol)tombol.classList.add('dipilih');
    document.body.classList.add('memproses');
    $('umum').textContent=LANG==='id'?'Akses diterima, membuka gerbang.':'Access granted, opening the gate.';
    if(diam){location.href='/app';return;}
    /* urutan: gembok → gerbang membuka → melangkah masuk → tirai → dashboard */
    setTimeout(function(){document.body.classList.add('membuka');status(true);},380);
    setTimeout(function(){document.body.classList.add('melangkah');},1300);
    setTimeout(function(){document.body.classList.add('tutup');},2050);
    setTimeout(function(){location.href='/app';},2450);
  }

  document.querySelectorAll('[data-akun]').forEach(function(b){
    b.addEventListener('click',function(){
      if(sibuk)return;
      var k=b.dataset.akun,a=AKUN[k];
      document.querySelectorAll('.pr').forEach(function(x){x.classList.toggle('dipilih',x===b);});
      $('galat').classList.remove('on');
      ketik($('fEmail'),a.email,260).then(function(){return ketik($('fPass'),'demo-'+k,160);}).then(function(){masuk(k,b);});
    });
  });
  $('form').addEventListener('submit',function(e){
    e.preventDefault();if(sibuk)return;
    var v=($('fEmail').value||'').trim().toLowerCase();
    var k=Object.keys(AKUN).find(function(x){return AKUN[x].email===v;});
    if(!v){galat(LANG==='id'?'Isi ID akun, atau pilih salah satu akun demo di bawah.':'Enter an account ID, or pick one of the demo accounts below.');return;}
    if(!k){galat(LANG==='id'?'Akun tidak dikenal. Ini simulasi, jadi pakai salah satu akun demo di bawah.':'Unknown account. This is a simulation, so use one of the demo accounts below.');return;}
    masuk(k,document.querySelector('.pr[data-akun="'+k+'"]'));
  });

  /* /masuk?akun=pemilik (dari panel Kamera): akun itu langsung ditandai dan diisikan */
  try{var q=new URLSearchParams(location.search).get('akun');
    if(q&&AKUN[q]){var tb=document.querySelector('.pr[data-akun="'+q+'"]');if(tb)tb.classList.add('disarankan');$('fEmail').value=AKUN[q].email;$('fPass').value='demo-'+q;}}catch(e){}
  /* kembali dari dashboard lewat tombol "Keluar": tirai sudah gelap, buka perlahan */
  try{if(sessionStorage.getItem('rk_keluar')){sessionStorage.removeItem('rk_keluar');document.body.classList.add('dari-keluar');}}catch(e){}
  /* kembali dengan tombol Back browser dari dashboard: halaman dipulihkan dari bfcache
     dalam keadaan "sudah membuka" — kembalikan ke keadaan awal. */
  window.addEventListener('pageshow',function(e){
    if(!e.persisted)return;
    sibuk=false;['memproses','membuka','melangkah','tutup'].forEach(function(c){document.body.classList.remove(c);});
    document.querySelectorAll('.pr').forEach(function(x){x.classList.remove('dipilih');});status(false);
  });
})();
