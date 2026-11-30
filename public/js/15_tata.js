/* ===================== TATA LETAK RINGKAS (desktop ≥ 1181 px) =====================
   Peta adalah panggung utama, jadi panel tidak lagi memenuhi layar:
   - Panel kiri menjadi REL IKON. Satu klik membuka SATU bagian (skenario, cuaca,
     AI, waktu, asumsi, bantuan) sebagai lembar mengambang; klik lagi / Esc menutup.
     Ikon kamera langsung membuka panel Kamera. Memulai skenario menutup lembar,
     supaya kejadiannya langsung terlihat di peta.
   - Linimasa bawah TERLIPAT menjadi bilah tipis berisi kejadian terakhir, dan
     bisa dibentangkan. Pilihan disimpan per pengunjung (localStorage).
   Isi panel tidak berubah: semua ID yang dipakai renderer tetap sama. Di bawah
   1181 px tata letak lama (dan tampilan HP) dipakai, rel disembunyikan CSS.
   ================================================================= */
(function(){
  if(typeof document==='undefined'||!document.getElementById('rail'))return;
  const IKON={secSkenario:'play',camopen:'camera',bmkgSec:'rain',aiSec:'eye',secWaktu:'clock',secAsumsi:'list',secBantu:'info'};
  const rail=document.getElementById('rail');
  rail.querySelectorAll('button').forEach(function(b){
    const t=(b.dataset.tip||'').split('|'),tip=lbl(t[0],t[1]||t[0]);
    b.innerHTML=ic(IKON[b.dataset.s||b.dataset.act]||'info',18)+'<span class="tip">'+esc(tip)+'</span>';
    b.setAttribute('aria-label',tip);b.setAttribute('aria-pressed','false');
  });

  /* ---- lembar panel: satu bagian sekaligus ---- */
  let aktif=null;
  function lembar(id){
    aktif=(id&&id!==aktif)?id:null;
    document.body.dataset.sheet=aktif||'';
    document.querySelectorAll('#left > details.sec').forEach(function(s){
      const on=s.id===aktif;s.classList.toggle('aktif',on);if(on)s.open=true;
    });
    rail.querySelectorAll('[data-act="sheet"]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.s===aktif));});
  }
  document.addEventListener('click',function(e){
    const b=e.target.closest('[data-act="sheet"]');
    if(b){lembar(b.dataset.s);return;}
    /* memulai skenario / gangguan: tutup lembar supaya peta terlihat */
    if(aktif==='secSkenario'&&e.target.closest('#left [data-act="sc"],#left #btnSensor,#left #btnNet'))setTimeout(function(){lembar(null);},120);
  });
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&aktif)lembar(null);});
  /* klik di peta menutup lembar (seret/putar peta tetap berjalan seperti biasa) */
  ['map','map3d'].forEach(function(id){const c=document.getElementById(id);if(c)c.addEventListener('pointerdown',function(){if(aktif)lembar(null);});});

  /* ikon kamera mengikuti keadaan panel Kamera */
  const kam=rail.querySelector('[data-act="camopen"]');
  setInterval(function(){if(kam&&typeof CDET!=='undefined')kam.setAttribute('aria-pressed',String(!!CDET.open));},300);

  /* ---- linimasa: terlipat / terbentang ---- */
  const btn=document.getElementById('btnLini'),akhir=document.getElementById('logLatest');
  let buka=false;try{buka=localStorage.getItem('rk_lini')==='1';}catch(e){}
  function lini(on){
    buka=on;document.body.classList.toggle('lini-buka',on);
    if(btn){btn.innerHTML=ic(on?'minus':'plus',13)+'<span>'+esc(on?lbl('Lipat','Collapse'):lbl('Bentangkan','Expand'))+'</span>';btn.setAttribute('aria-expanded',String(on));}
    try{localStorage.setItem('rk_lini',on?'1':'0');}catch(e){}
    if(typeof mapResize==='function')setTimeout(mapResize,30);
  }
  document.addEventListener('click',function(e){if(e.target.closest('[data-act="lini"]'))lini(!buka);});
  /* tab SOP/Metrik/Log akses di bilah bawah membentangkan panel */
  window.liniBuka=function(on){if(on!==buka)lini(on);};
  lini(buka);
  /* kejadian terakhir di bilah terlipat */
  let teks='';
  setInterval(function(){
    const l=S.logs&&S.logs[0];
    const t=l?clock(l.t)+'  '+l.text:lbl('Belum ada kejadian.','Nothing has happened yet.');
    if(t!==teks&&akhir){teks=t;akhir.textContent=t;akhir.title=t;}
  },400);
})();
