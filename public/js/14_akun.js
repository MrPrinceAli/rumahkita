/* ===================== AKUN DEMO DI DASHBOARD =====================
   Membaca akun yang dipilih di /masuk (sessionStorage 'rk_akun') dan
   memasang peran awal lewat setRole() — fungsi yang sama dengan tombol peran.
   Mode Juri hanya menyalakan presentStart(), sama dengan tombol "Mode
   presentasi". Tidak ada jalur khusus di mesin, tidak ada server, tidak ada
   kata sandi: ini simulasi. Tanpa akun, dashboard tetap jalan sebagai tamu
   (Satpam), supaya tautan /app langsung dan mode luring tidak putus.

   Juga menggambar "gerbang" layar penuh: terbuka saat datang dari /masuk,
   menutup saat menekan Keluar sebelum kembali ke /masuk.
   ================================================================= */
(function(){
  if(typeof document==='undefined'||!document.getElementById('app'))return;
  let akun=null;
  try{akun=JSON.parse(sessionStorage.getItem('rk_akun')||'null');}catch(e){}
  const diam=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NAMA={satpam:lbl('Satpam','Guard'),pengurus:lbl('Pengurus','Committee'),pemilik:lbl('Pemilik','Owner')};

  /* ---- peran awal ---- */
  if(akun&&ROLE[akun.peran]){
    if(akun.peran==='pemilik'&&akun.rumah&&H[akun.rumah])S.ownerHouse=akun.rumah;
    setRole(akun.peran);
  }

  /* ---- chip akun di kepala halaman ---- */
  const roles=document.querySelector('#top .roles');
  if(roles){
    const el=document.createElement('div');el.className='akun';
    if(akun){
      const nama=akun.juri?lbl('Juri','Judge'):(NAMA[akun.peran]||'')+(akun.peran==='pemilik'&&akun.rumah?' '+akun.rumah:'');
      /* avatar ilustrasi (bukan foto orang sungguhan); Juri tetap memakai huruf awal */
      const av=akun.juri?'<span class="av" aria-hidden="true">'+esc(nama.charAt(0))+'</span>':'<img class="av" src="media/avatar/'+esc(akun.peran)+'.svg" alt="" aria-hidden="true">';
      el.innerHTML=av+'<span class="nm"><b>'+esc(nama)+'</b><small>'+esc(lbl('akun demo','demo account'))+'</small></span>'+
        '<button class="btn sm quiet" data-act="keluar" title="'+esc(lbl('Keluar ke halaman masuk','Sign out to the sign-in page'))+'">'+ic('x',13)+'<span>'+esc(lbl('Keluar','Sign out'))+'</span></button>';
    }else{
      el.innerHTML='<a class="btn sm quiet" href="/masuk">'+esc(lbl('Masuk','Sign in'))+'</a>';
    }
    roles.appendChild(el);
  }

  /* ---- gerbang layar penuh ---- */
  const pintu=document.getElementById('pintu');
  const salam=document.getElementById('ptSalam');
  if(salam&&akun)salam.textContent=lbl('Selamat datang, ','Welcome, ')+(akun.juri?lbl('Juri','Judge'):(NAMA[akun.peran]||''))+(akun.peran==='pemilik'&&akun.rumah?' '+akun.rumah:'');
  let datang=false;
  try{datang=!!sessionStorage.getItem('rk_dari_gerbang');sessionStorage.removeItem('rk_dari_gerbang');}catch(e){}
  if(pintu&&datang){
    if(diam){document.documentElement.classList.remove('dari-gerbang');}
    else{
      /* beri peta satu-dua frame untuk tergambar, lalu buka */
      setTimeout(function(){pintu.classList.add('buka');},420);
      setTimeout(function(){pintu.classList.remove('buka');document.documentElement.classList.remove('dari-gerbang');},1900);
    }
  }
  if(akun&&akun.juri&&datang&&typeof presentStart==='function'){
    setTimeout(function(){if(typeof PRESENT==='undefined'||!PRESENT.on)presentStart();},diam?300:1700);
  }

  /* ---- keluar: gerbang menutup, lalu kembali ke /masuk ---- */
  document.addEventListener('click',function(e){
    const b=e.target.closest('[data-act="keluar"]');if(!b)return;
    e.preventDefault();
    /* tombol "Masuk sebagai …" di panel Kamera: kembali ke /masuk dengan akun itu sudah dipilih */
    const ke=b.dataset.ke?'/masuk?akun='+b.dataset.ke:'/masuk';
    try{sessionStorage.removeItem('rk_akun');sessionStorage.setItem('rk_keluar','1');}catch(x){}
    if(diam){location.href=ke;return;}
    const p=document.getElementById('pintu');if(!p){location.href=ke;return;}
    p.classList.remove('buka');p.classList.add('menutup');
    const s=p.querySelector('#ptSalam');if(s)s.textContent=lbl('Sampai jumpa. Gerbang dikunci kembali.','See you. The gate is locked again.');
    requestAnimationFrame(function(){requestAnimationFrame(function(){p.classList.add('rapat');});});
    setTimeout(function(){location.href=ke;},1150);
  });
})();
