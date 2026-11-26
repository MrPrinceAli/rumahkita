/* ===================== DUA BAHASA (EN / ID) =====================
   Dimuat paling awal di index.html dan app.html, sebelum skrip lain,
   karena hampir semua modul memanggil lbl().

   Bawaannya Inggris. Pilihan pengunjung disimpan di localStorage.

   Pemakaian:
     lbl('Gerbang ditahan','Gate held')   memilih satu dari dua, ikut bahasa aktif
     Halaman statis memakai atribut data-id pada elemen; isi elemen ditulis
     dalam bahasa Inggris, dan applyLang() menukarnya saat bahasa diganti.

   Catatan desain: lbl() mengembalikan teks biasa, bukan objek. Pesan linimasa
   yang sudah tercatat karena itu tetap memakai bahasa saat dicatat. Supaya
   linimasa tidak pernah tercampur dua bahasa, mengganti bahasa di dashboard
   mengulang simulasi dari awal (lihat setLang).
   ================================================================= */
const LANGS={en:'English',id:'Bahasa Indonesia'};
let LANG='en';
/* Berkas ini juga dimuat oleh uji mesin di node:vm, yang tidak punya
   localStorage maupun document. Semua sentuhan ke browser dijaga. */
try{const s=localStorage.getItem('rk_lang');if(s&&LANGS[s])LANG=s;}catch(e){}

/* lbl(indonesia, english). Namanya bukan L karena L sudah dipakai sebagai
   variabel lokal di beberapa modul (label peran, panjang jalur, helper geometri). */
function lbl(id,en){return LANG==='id'?id:en;}

/* Tukar isi elemen yang membawa data-id. Isi bawaan elemen = bahasa Inggris,
   jadi versi Inggrisnya disimpan sekali di data-en saat pertama dijalankan. */
function applyLang(root){
  if(typeof document==='undefined')return;
  (root||document).querySelectorAll('[data-id]').forEach(function(el){
    if(el.dataset.en==null)el.dataset.en=el.innerHTML;
    el.innerHTML=LANG==='id'?el.dataset.id:el.dataset.en;
  });
  (root||document).querySelectorAll('[data-id-attr]').forEach(function(el){
    /* format: "atribut|teks indonesia" — untuk title, aria-label, placeholder */
    const p=el.dataset.idAttr.split('|'),a=p[0],idTeks=p.slice(1).join('|');
    if(el.dataset.enAttr==null)el.dataset.enAttr=el.getAttribute(a)||'';
    el.setAttribute(a,LANG==='id'?idTeks:el.dataset.enAttr);
  });
  document.documentElement.lang=LANG;
  document.querySelectorAll('[data-act=lang],[data-lang]').forEach(function(b){
    b.setAttribute('aria-pressed',String(b.dataset.lang===LANG));
  });
}
function setLang(x){
  if(!LANGS[x]||x===LANG)return;
  try{localStorage.setItem('rk_lang',x);}catch(e){}
  /* Dashboard: banyak label dihitung sekali saat berkas dimuat (SC, TYPE,
     ROLE, SOPLAB, STEPS), dan pesan linimasa yang sudah tercatat memakai
     bahasa saat dicatat. Menukar teks di tempat akan menyisakan layar
     setengah berbahasa lama, jadi halamannya dimuat ulang. Pilihan bahasa
     sudah tersimpan, dan simulasi demo memang selalu dimulai dari awal.
     Halaman statis seperti landing page tidak perlu itu. */
  if(typeof S!=='undefined'&&typeof location!=='undefined'){location.reload();return;}
  LANG=x;
  applyLang();
}

if(typeof document!=='undefined'){
  document.addEventListener('click',function(e){
    const b=e.target.closest('[data-lang]');
    if(b)setLang(b.dataset.lang);
  });
  document.addEventListener('DOMContentLoaded',function(){applyLang();});
}
