/* ===================== LANDING PAGE — EFEK SLIDE =====================
   Satu-satunya skrip landing page selain i18n.js. Halaman tetap utuh tanpa
   berkas ini: kalau skrip gagal, kelas .fx di <html> dicabut lagi dan CSS
   menampilkan semua isi dalam keadaan diam.

   Skrip ini hanya MENGISI variabel CSS dan kelas; gerakannya ditulis di
   landing.css.
     01 hero     --p (gulir), --mx/--my (kursor)       → layered parallax
     02 cara     .on/.past per langkah, --sp            → pinned heading
     03 cerita   --z (gulir), --tx/--ty (kursor)        → 3D card zoom
     04 prinsip  --d/--ad per kartu, .on/.far           → card arc carousel
     semua       .in pada .lines                        → reveal baris
   Ditambah: titik rel kanan, dan bilah atas yang transparan di atas slide
   gelap.

   Skrip klasik (bukan modul) supaya ikut `npm run check`.
   ================================================================= */
(function(){
  if(typeof document==='undefined')return;
  var root=document.documentElement;
  try{ jalan(); }catch(e){ root.classList.toggle('fx',false); throw e; }

  function jalan(){
    var $=function(s,r){return (r||document).querySelector(s);};
    var $$=function(s,r){return [].slice.call((r||document).querySelectorAll(s));};
    var clamp=function(v,a,b){return v<a?a:v>b?b:v;};
    var dua=function(n){return ('0'+n).slice(-2);};

    var mqSlide=window.matchMedia('(min-width:1001px) and (min-height:661px)');
    var mqDiam=window.matchMedia('(prefers-reduced-motion: reduce)');
    var halus=window.matchMedia('(hover:hover) and (pointer:fine)').matches;

    var slides=$$('.slide[id]');
    var bilah=$('.top'), rail=$('.rail-nav');
    var hero=$('#mulai'), pin=$('#cara'), zoom=$('#cerita'), arcSec=$('#prinsip');
    var steps=pin?$$('.step',pin):[];
    var descs=pin?$$('.desc',pin):[];
    var kartu=arcSec?$$('.acard',arcSec):[];
    var arcHitung=arcSec?$('.arc-count b',arcSec):null;
    var nowEl=pin?$('.pin-now',pin):null;

    /* ---------- reveal baris (diulang tiap kali slide masuk) ---------- */
    var lines=$$('.lines');
    if('IntersectionObserver' in window){
      var io=new IntersectionObserver(function(es){
        es.forEach(function(e){ e.target.classList.toggle('in',e.isIntersecting); });
      },{threshold:0.35});
      lines.forEach(function(l){io.observe(l);});
    }else lines.forEach(function(l){l.classList.add('in');});

    /* ---------- titik rel ---------- */
    var tautan={};
    if(rail)$$('a[data-slide]',rail).forEach(function(a){tautan[a.dataset.slide]=a;});
    var aktif=null;
    function tandai(s){
      if(s===aktif)return; aktif=s;
      for(var k in tautan){
        if(k===s.id)tautan[k].setAttribute('aria-current','true');
        else tautan[k].removeAttribute('aria-current');
      }
      if(rail)rail.classList.toggle('on-dark',!!s.dataset.dark);
    }
    /* slide yang memuat garis y (px dari atas layar) */
    function slideDi(y){
      for(var i=0;i<slides.length;i++){
        var r=slides[i].getBoundingClientRect();
        if(r.top<=y&&r.bottom>y)return slides[i];
      }
      return slides[slides.length-1];
    }

    /* ---------- langkah yang dipin ---------- */
    var stepNow=-1;
    function setStep(n){
      if(n===stepNow)return; stepNow=n;
      steps.concat(descs).forEach(function(s){
        var i=+s.dataset.i;
        s.classList.toggle('on',i===n);
        s.classList.toggle('past',i<n);
        s.setAttribute('aria-hidden',String(i!==n));
      });
      if(nowEl)nowEl.textContent=dua(n+1);
      pin.style.setProperty('--sp',n+1);
    }

    /* ---------- satu hitungan per frame ---------- */
    var antre=false;
    function frame(){
      antre=false;
      var vh=window.innerHeight;
      var gerak=mqSlide.matches&&!mqDiam.matches;

      if(hero){
        var p=gerak?clamp(-hero.getBoundingClientRect().top/vh,0,1):0;
        hero.style.setProperty('--p',p.toFixed(4));
      }
      if(steps.length){
        if(mqSlide.matches){
          var n=Math.round(-pin.getBoundingClientRect().top/vh);
          setStep(clamp(n,0,steps.length-1));
        }else{
          stepNow=-1;
          steps.concat(descs).forEach(function(s){ s.classList.add('on'); s.classList.toggle('past',false); s.removeAttribute('aria-hidden'); });
        }
      }
      if(kartu.length)putarBusur(vh);
      if(zoom){
        var z=gerak?clamp(1-zoom.getBoundingClientRect().top/(vh*0.9),0,1):1;
        zoom.style.setProperty('--z',z.toFixed(4));
      }
      if(slides.length){
        tandai(slideDi(vh/2));
        if(bilah)bilah.classList.toggle('on-dark',!!slideDi(32).dataset.dark);
      }
    }
    function minta(){ if(!antre){antre=true;requestAnimationFrame(frame);} }
    window.addEventListener('scroll',minta,{passive:true});
    window.addEventListener('resize',minta);
    if(mqSlide.addEventListener)mqSlide.addEventListener('change',minta);

    /* ---------- parallax kursor di hero ---------- */
    if(hero&&halus){
      hero.addEventListener('pointermove',function(e){
        if(mqDiam.matches)return;
        var r=hero.getBoundingClientRect();
        hero.style.setProperty('--mx',((e.clientX-r.left)/r.width*2-1).toFixed(3));
        hero.style.setProperty('--my',((e.clientY-r.top)/r.height*2-1).toFixed(3));
      });
      hero.addEventListener('pointerleave',function(){
        hero.style.setProperty('--mx',0); hero.style.setProperty('--my',0);
      });
    }

    /* ---------- slider foto hero ----------
       Tiga foto berganti tiap DUR ms (3 detik; pudar silangnya 0,7 detik di landing.css). Berhenti saat hero tidak terlihat atau
       tab disembunyikan, dan tidak berputar sendiri bila pengguna meminta
       gerak dikurangi (titiknya tetap bisa diklik). */
    var hs=hero?$$('.hs',hero):[], titik=$$('.hero-dots button'), dotsEl=$('.hero-dots');
    if(hs.length>1){
      var DUR=3000, hsNow=0, hsTimer=null, heroTampak=true;
      if(dotsEl)dotsEl.style.setProperty('--dur',DUR+'ms');
      var tampilkan=function(i){
        hsNow=(i+hs.length)%hs.length;
        hs.forEach(function(el,k){el.classList.toggle('on',k===hsNow);});
        titik.forEach(function(b,k){
          b.classList.toggle('on',k===hsNow);
          b.setAttribute('aria-pressed',String(k===hsNow));
        });
        /* mulai ulang animasi garis yang sedang terisi */
        if(dotsEl){ dotsEl.classList.toggle('jalan',false); void dotsEl.offsetWidth; }
        jadwal();
      };
      var jadwal=function(){
        clearTimeout(hsTimer); hsTimer=null;
        var putar=!mqDiam.matches&&heroTampak&&!document.hidden;
        if(dotsEl)dotsEl.classList.toggle('jalan',putar);
        if(putar)hsTimer=setTimeout(function(){tampilkan(hsNow+1);},DUR);
      };
      titik.forEach(function(b,k){ b.addEventListener('click',function(){tampilkan(k);}); });
      document.addEventListener('visibilitychange',jadwal);
      if('IntersectionObserver' in window){
        new IntersectionObserver(function(es){
          heroTampak=es[0].isIntersecting; jadwal();
        },{threshold:0.2}).observe(hero);
      }
      jadwal();
    }

    /* ---------- kartu 3D condong ke kursor ---------- */
    if(zoom&&halus){
      $$('.zcard',zoom).forEach(function(c){
        c.addEventListener('pointermove',function(e){
          if(mqDiam.matches)return;
          var r=c.getBoundingClientRect();
          var x=(e.clientX-r.left)/r.width-.5, y=(e.clientY-r.top)/r.height-.5;
          c.style.setProperty('--ty',(x*10).toFixed(2));
          c.style.setProperty('--tx',(-y*8).toFixed(2));
        });
        c.addEventListener('pointerleave',function(){
          c.style.setProperty('--tx',0); c.style.setProperty('--ty',0);
        });
      });
    }

    /* ---------- busur kartu, digerakkan gulir ----------
       Bagian #prinsip setinggi enam layar dan isinya sticky. Posisi gulir di
       dalamnya (0 … N-1, pecahan) langsung menjadi sudut busur: --d tiap
       kartu = urutannya dikurangi posisi itu. Jadi busur berputar terus
       selama digulir, dan titik snap per layar membuatnya berhenti tepat di
       satu kartu. Tombol, klik kartu, dan panah keyboard hanya menggulir. */
    var arcNow=-1;
    function putarBusur(vh){
      var N=kartu.length;
      var pos=mqSlide.matches?clamp(-arcSec.getBoundingClientRect().top/vh,0,N-1):0;
      kartu.forEach(function(k,i){
        var d=i-pos, ad=Math.abs(d);
        k.style.setProperty('--d',d.toFixed(4));
        k.style.setProperty('--ad',ad.toFixed(4));
        k.style.zIndex=String(20-Math.round(ad*2));
        k.classList.toggle('on',ad<0.5);
        k.classList.toggle('far',ad>2.6);
      });
      arcSec.style.setProperty('--ap',(N>1?pos/(N-1):0).toFixed(4));
      var n=Math.round(pos);
      if(n!==arcNow){ arcNow=n; if(arcHitung)arcHitung.textContent=dua(n+1); }
    }
    function keKartu(i){
      if(!mqSlide.matches)return;
      i=clamp(i,0,kartu.length-1);
      var y=arcSec.getBoundingClientRect().top+window.pageYOffset+i*window.innerHeight;
      window.scrollTo({top:y,behavior:mqDiam.matches?'auto':'smooth'});
    }
    if(kartu.length){
      kartu.forEach(function(k,i){ k.addEventListener('click',function(){keKartu(i);}); });
      $('.arc-prev',arcSec).addEventListener('click',function(){keKartu(arcNow-1);});
      $('.arc-next',arcSec).addEventListener('click',function(){keKartu(arcNow+1);});
      /* panah kiri/kanan selama slide prinsip yang tampil */
      document.addEventListener('keydown',function(e){
        if(aktif!==arcSec||e.altKey||e.ctrlKey||e.metaKey)return;
        if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName||''))return;
        if(e.key==='ArrowRight'){keKartu(arcNow+1);e.preventDefault();}
        else if(e.key==='ArrowLeft'){keKartu(arcNow-1);e.preventDefault();}
      });
    }

    frame();
  }
})();
