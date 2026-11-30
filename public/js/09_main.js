/* ===================== MAIN: init, loop, event ===================== */
(function(){
  initState();
  renderStatic();mapInit();
  ['alerts','timeline','ai','gate','roles','ctl','delay','bmkg','aimode','views','floodmeter','netband'].forEach(function(k){mark(k);});
  flushUI();
  aiHealth();

  const SC_START={maling:startMaling,kebakaran:startKebakaran,banjir:startBanjir,gempa:startGempa,petir:startPetir,medis:startMedis,palsu:startPalsu};
  let last=performance.now(),acc=0,tick=0;
  function loop(now){
    let dt=Math.min(0.25,(now-last)/1000);last=now;
    if(S.running){acc+=dt*S.speed;while(acc>0.05){step(0.05);acc-=0.05;}if(typeof presentTick==='function')presentTick();}
    if(typeof V3!=='undefined'&&V3.on)render3D(now);else renderMap(now);
    tick+=dt;if(tick>0.25){tick=0;mark('gate','toast');updateLive();renderKpis();if(S.med)mark('ctl');}
    flushUI();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  document.addEventListener('click',function(e){
    const el=e.target.closest('[data-act]');if(!el)return;
    const a=el.dataset.act;
    if(el.tagName==='INPUT'&&el.type!=='checkbox')return;
    switch(a){
      case 'sc':if(SC_START[el.dataset.sc]){SC_START[el.dataset.sc]();if(!S.running){S.running=true;mark('ctl');}}break;
      case 'sensor':startSensorMati();break;
      case 'net':setNet(!S.net);mark('ctl');break;
      case 'play':S.running=!S.running;mark('ctl');break;
      case 'speed':S.speed=+el.dataset.s;mark('ctl');break;
      case 'reset':resetSim();renderStatic();camReset();mark('ctl','bmkg','aimode','phone');break;
      case 'medok':cancelMed();mark('ctl');break;
      case 'role':setRole(el.dataset.r);break;
      case 'view':{const v=el.dataset.v;
        if(typeof V3!=='undefined')V3.userView=true;  /* pilihan operator mengalahkan tampilan awal 3D */
        if(v==='3d'){V3.on?three3DExit():three3DEnter();break;}
        if(v==='walk'){three3DMode(V3.mode==='walk'?'orbit':'walk');break;}
        if(v==='hq'){three3DQuality(!V3.hq);break;}
        if(v==='night'){three3DNight(!V3.night);break;}
        if(v==='hud'){hud3Toggle(!HUD3.on);break;}
        if(v==='rotl'){CAM.ta-=Math.PI/4;}else if(v==='rotr'){CAM.ta+=Math.PI/4;}else if(v==='zin'){CAM.tk=Math.min(CAM.fitK*4,CAM.tk*1.25);}else if(v==='zout'){CAM.tk=Math.max(CAM.fitK*0.6,CAM.tk/1.25);}else setView(v);break;}
      case 'gateopen':gateManualOpen();break;
      case 'gaterelock':gateRelock();break;
      case 'selinc':if(e.target.closest('button'))break;S.sel=el.dataset.id;mark('alerts','ai','timeline');{const i=byId(S.sel);if(i&&i.house)focusHouse(H[i.house]);}break;
      case 'verify':doVerify(el.dataset.id,el.dataset.o);break;
      case 'tab':UI.tab=el.dataset.t;renderTab();break;
      case 'btab':UI.btab=el.dataset.t;renderBottom();if(UI.btab!=='lini'&&typeof liniBuka==='function')liniBuka(true);break;
      case 'logf':S.logFilter=el.dataset.f;mark('timeline');break;
      case 'chk':toggleChk(el.dataset.id,+el.dataset.k);break;
      case 'closeinc':closeManual(el.dataset.id);break;
      case 'door':toggleDoor(el.dataset.id);break;
      case 'doorkeep':keepDoor(el.dataset.id);break;
      case 'doorskip':skipDoor(el.dataset.id);break;
      case 'closedrawer':S.drawer.open=false;mark('drawer');break;
      case 'dtab':{S.drawer.tab=el.dataset.t;const h=H[S.drawer.id],p=perm(h);logAccess(h.id,el.dataset.t,p.denied?'ditolak':(p.full?'penuh':'terbatas'));mark('drawer');break;}
      case 'togsens':toggleSensor(el.dataset.id,el.dataset.k);mark('drawer');break;
      case 'bmkgmode':bmkgSetMode(el.dataset.m);break;
      case 'aipass':aiSetPass(($('aiPass')||{}).value||'');$('aiPass')&&$('aiPass').blur();mark('aimode');break;
      case 'aioff':aiSetPass('');AI.tg=false;mark('aimode');break;
      case 'tg':AI.tg=el.checked;mark('aimode');break;
      /* Mode fokus hanya menyembunyikan panel lewat kelas di body. Tidak ada
         jalur khusus di mesin: semua tombol tetap ada, cuma tidak terlihat. */
      case 'focus':{const on=!document.body.classList.contains('focus');
        document.body.classList.toggle('focus',on);el.setAttribute('aria-pressed',String(on));
        if(typeof mapResize==='function')setTimeout(mapResize,30);break;}
      case 'present':presentStart();break;
      case 'pplay':S.running=!S.running;mark('ctl');break;
      case 'pskip':presentSkip();break;
      case 'pstop':presentStop();break;
    }
  });
  document.addEventListener('change',function(e){
    const t=e.target;
    if(t.id==='tgtSel')S.target=t.value;
    else if(t.id==='kontur')UIOPT.kontur=t.checked;
    else if(t.id==='ownerSel'){S.ownerHouse=t.value;mark('roles','phone');}
    else if(t.dataset&&t.dataset.act==='thr'){const l=+t.dataset.l,v=Math.max(0.05,Math.min(0.95,+t.value||0));S.sop[l].ambang=v;if(S.sop[1].ambang>=S.sop[2].ambang)S.sop[2].ambang=Math.min(0.95,S.sop[1].ambang+0.1);mark('sop');}
  });
  [['dAi','ai'],['dVerif','verif'],['dTempuh','tempuh'],['dLepas','lepas'],['dGempa','gempa']].forEach(function(p){
    $(p[0]).addEventListener('input',function(){S.delay[p[1]]=+this.value;mark('delay');});
  });
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&S.drawer.open){S.drawer.open=false;mark('drawer');}
    else if(e.key==='Escape'&&typeof PRESENT!=='undefined'&&PRESENT.on)presentStop();
    if(e.key==='Enter'&&e.target.id==='aiPass'){aiSetPass(e.target.value);e.target.blur();mark('aimode');}
  });
})();
