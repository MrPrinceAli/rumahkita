/* ===================== TAMPILAN HP (F-25) =====================
   Lebar < 900 px → tata letak satu kolom dengan bar navigasi bawah,
   diarahkan untuk peran PEMILIK (yang dipegang warga di HP-nya).

   Yang tetap dipatuhi:
   - Hak akses tidak dilonggarkan: semua tampilan memakai perm() yang sama,
     jadi pemilik tetap hanya melihat rumahnya sendiri.
   - Tidak ada panel baru. Bar bawah hanya memilih panel mana yang terlihat,
     sehingga satu kode UI dipakai untuk desktop dan HP.
   ============================================================== */
const MOB={on:false,view:'peta',switched:false};
const MOBNAV=[
  ['peta','home',lbl('Peta','Map')],
  ['insiden','bell',lbl('Insiden','Incidents')],
  ['hp','phone',lbl('HP saya','My phone')],
  ['linimasa','list',lbl('Linimasa','Timeline')],
  ['sim','chip',lbl('Simulasi','Simulation')]
];

function mobGo(v){
  MOB.view=v;
  document.body.dataset.mv=v;
  if(v==='hp'&&UI.tab!=='hp'){UI.tab='hp';renderTab();}
  if(v==='insiden'&&UI.tab==='hp'){UI.tab='info';renderTab();}
  if(v!=='rumah'&&S.drawer.open){S.drawer.open=false;mark('drawer');}
  mark('mob');
  if(v==='peta'&&typeof mapResize==='function')setTimeout(mapResize,30);
}
function mobApply(on){
  if(MOB.on===on)return;
  MOB.on=on;
  document.body.classList.toggle('mob',on);
  if(on){
    if(!MOB.switched){MOB.switched=true;if(S.role!=='pemilik')setRole('pemilik');}
    mobGo(MOB.view==='rumah'?'peta':MOB.view);
  }else{
    delete document.body.dataset.mv;
    if(typeof presentStop==='function'&&PRESENT.on)presentStop();
  }
  mark('mob','roles');
  if(typeof mapResize==='function')setTimeout(mapResize,30);
}
function renderMob(){
  const el=$('mobnav');if(!el)return;
  if(!MOB.on){el.style.display='none';return;}
  el.style.display='flex';
  const act=visibleIncs().filter(function(i){return !i.closed;}).length;
  const unread=S.phone.filter(function(p){return typeof phoneVisible==='function'?phoneVisible(p):true;}).length;
  setHTML(el,MOBNAV.map(function(n){
    const badge=n[0]==='insiden'&&act?'<i class="bdg">'+act+'</i>':(n[0]==='hp'&&unread?'<i class="bdg q">'+Math.min(99,unread)+'</i>':'');
    return '<button data-act="mobnav" data-v="'+n[0]+'" aria-pressed="'+(MOB.view===n[0])+'">'+ic(n[1],18)+'<span>'+n[2]+'</span>'+badge+'</button>';
  }).join(''));
}

/* Buka laci rumah di HP → pindah ke panel kanan supaya lacinya terlihat. */
if(typeof openDrawer==='function'){
  const _openDrawer=openDrawer;
  openDrawer=function(id){_openDrawer(id);if(MOB.on)mobGo('rumah');};
}
document.addEventListener('click',function(e){
  const el=e.target.closest('[data-act]');if(!el)return;
  if(el.dataset.act==='mobnav'){mobGo(el.dataset.v);return;}
  if(el.dataset.act==='closedrawer'&&MOB.on&&MOB.view==='rumah')mobGo('peta');
});
/* Tinggi header di HP berubah saat baris membungkus → simpan ke --toph
   supaya tinggi panel di bawahnya selalu pas (tanpa scroll ganda). */
function mobTopH(){
  const t=$('top');if(!t)return;
  document.documentElement.style.setProperty('--toph',Math.round(t.getBoundingClientRect().height)+'px');
}
(function(){
  const t=$('top');
  if(t&&window.ResizeObserver)new ResizeObserver(mobTopH).observe(t);
  window.addEventListener('resize',mobTopH);mobTopH();
  const mq=window.matchMedia('(max-width:899px)');
  const upd=function(){mobApply(mq.matches);};
  mq.addEventListener?mq.addEventListener('change',upd):mq.addListener(upd);
  upd();
})();

RENDER.mob=[renderMob];
RENDER.alerts.push(renderMob);
RENDER.phone.push(renderMob);
RENDER.roles.push(renderMob);
