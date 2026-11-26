/* ===================== DUA BAHASA (EN / ID) =====================
   Dimuat paling awal di index.html dan app.html, sebelum skrip lain,
   karena hampir semua modul memanggil L().

   Bawaannya Inggris. Pilihan pengunjung disimpan di localStorage.

   Pemakaian:
     L('Gerbang ditahan','Gate held')      → satu dari dua, ikut bahasa aktif
     Halaman statis memakai atribut data-id pada elemen; isi elemen ditulis
     dalam bahasa Inggris, dan applyLang() menukarnya saat bahasa diganti.

   Catatan desain: L() mengembalikan teks biasa, bukan objek. Pesan linimasa
   yang sudah tercatat karena itu tetap memakai bahasa saat dicatat. Supaya
   linimasa tidak pernah tercampur dua bahasa, mengganti bahasa di dashboard
   mengulang simulasi dari awal (lihat setLang).
   ================================================================= */
const LANGS={en:'English',id:'Bahasa Indonesia'};
let LANG='en';
try{const s=localStorage.getItem('rk_lang');if(s&&LANGS[s])LANG=s;}catch(e){}

/* L(indonesia, english) */
function L(id,en){return LANG==='id'?id:en;}

/* Tukar isi elemen yang membawa data-id. Isi bawaan elemen = bahasa Inggris,
   jadi versi Inggrisnya disimpan sekali di data-en saat pertama dijalankan. */
function applyLang(root){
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
  LANG=x;
  try{localStorage.setItem('rk_lang',x);}catch(e){}
  applyLang();
  /* Dashboard: pesan linimasa yang terlanjur tercatat memakai bahasa lama,
     jadi simulasinya diulang agar tidak ada layar berbahasa campur. */
  if(typeof resetSim==='function'){
    resetSim();
    if(typeof renderStatic==='function')renderStatic();
    if(typeof camReset==='function')camReset();
    if(typeof mark==='function')mark('alerts','ai','sop','timeline','log','houses','roles',
      'gate','metrics','netband','floodmeter','toast','drawer','delay','phone','ctl','bmkg','aimode','views','mob');
  }
}
document.addEventListener('click',function(e){
  const b=e.target.closest('[data-lang]');
  if(b)setLang(b.dataset.lang);
});
document.addEventListener('DOMContentLoaded',function(){applyLang();});
