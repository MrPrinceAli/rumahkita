/* ===================== ADAPTER BMKG =====================
   Dua mode:
   - 'replay' (default): data FIKTIF berlabel, agar demo selalu jalan.
   - 'live'  : /api/bmkg (Vercel Function) mengambil data publik BMKG
               (gempa terkini: data.bmkg.go.id; prakiraan cuaca: api.bmkg.go.id per kode wilayah adm4).
   Wajib: tulis "Sumber: BMKG" saat live. Pemakaian komersial perlu izin tertulis BMKG (PTSP).
   Peringatan dini gempa (InaEEWS) belum tersedia untuk publik → slot berlabel SIMULASI (roadmap).
   ========================================================= */
const BMKG_REPLAY={
  quake:{mag:'5,6',wilayah:lbl('78 km BaratDaya Kab. Fiktif','78 km southwest of Fictional Regency'),dalam:'12 km',waktu:lbl('(putar ulang)','(replay)'),dirasakan:lbl('III Kota Fiktif','III Fictional City')},
  cuaca:[{jam:'22:00',desc:lbl('Hujan Lebat','Heavy rain'),t:24,hujan:'tinggi'},{jam:'23:00',desc:lbl('Hujan Petir','Thunderstorm'),t:23,hujan:'tinggi'},{jam:'00:00',desc:lbl('Hujan Sedang','Moderate rain'),t:23,hujan:'sedang'}],
  peringatan:lbl('Waspada hujan lebat disertai petir dan angin kencang 1 sampai 3 jam ke depan (contoh).','Watch for heavy rain with lightning and strong wind over the next 1 to 3 hours (example).')
};
const BMKG={
  mode:'replay',err:'',at:null,live:{quake:null,cuaca:null},
  isLive:function(k){return this.mode==='live'&&(k==='cuaca'?!!(this.live.cuaca&&this.live.cuaca.length):!!this.live.quake);},
  src:function(k){return this.isLive(k)?'BMKG':lbl('BMKG (putar ulang)','BMKG (replay)');},
  tag:function(k){return this.isLive(k)?lbl('Sumber: BMKG','Source: BMKG'):lbl('DATA FIKTIF · putar ulang','FICTIONAL · replay');},
  quake:function(){return (this.mode==='live'&&this.live.quake)||BMKG_REPLAY.quake;},
  cuaca:function(){return (this.mode==='live'&&this.live.cuaca&&this.live.cuaca.length)?this.live.cuaca:BMKG_REPLAY.cuaca;},
  peringatan:function(){return this.mode==='live'?lbl('Peringatan dini cuaca resmi: lihat nowcast BMKG untuk wilayah ini.','Official weather warning: see the BMKG nowcast for this area.'):BMKG_REPLAY.peringatan;}
};
function bmkgParseQuake(j){
  const g=j&&j.Infogempa&&j.Infogempa.gempa;if(!g)return null;
  return {mag:String(g.Magnitude||'?').replace('.',','),wilayah:g.Wilayah||'?',dalam:g.Kedalaman||'?',waktu:(g.Tanggal||'')+' '+(g.Jam||''),dirasakan:g.Dirasakan||g.Potensi||'-'};
}
function bmkgParseCuaca(j){
  try{
    const d=j&&j.data&&j.data[0];if(!d||!d.cuaca)return null;
    const flat=[].concat.apply([],d.cuaca);
    const now=Date.now();
    const next=flat.filter(function(x){return new Date(x.local_datetime||x.datetime).getTime()>=now-3600e3;}).slice(0,3);
    return next.map(function(x){const tp=Number(x.tp||0);return {jam:String(x.local_datetime||'').slice(11,16),desc:x.weather_desc||'?',t:x.t,hujan:tp>=10?'tinggi':(tp>=2?'sedang':'rendah')};});
  }catch(e){return null;}
}
function bmkgSetMode(m){
  if(m==='replay'){BMKG.mode='replay';mark('bmkg');return;}
  BMKG.err=lbl('Memuat…','Loading…');mark('bmkg');
  Promise.all([
    fetch('/api/bmkg?src=gempa').then(function(r){return r.ok?r.json():Promise.reject('gempa HTTP '+r.status);}),
    fetch('/api/bmkg?src=cuaca').then(function(r){return r.ok?r.json():null;}).catch(function(){return null;})
  ]).then(function(a){
    const q=bmkgParseQuake(a[0]&&a[0].data);if(!q)throw lbl('format gempa tidak dikenal','unrecognised quake format');
    BMKG.live.quake=q;BMKG.live.cuaca=a[1]?bmkgParseCuaca(a[1].data):null;
    BMKG.mode='live';BMKG.at=new Date();BMKG.err=BMKG.live.cuaca?'':lbl('Prakiraan cuaca belum aktif. Atur BMKG_ADM4, dan sementara cuaca memakai putar ulang.','The weather forecast is not active. Set BMKG_ADM4; meanwhile the weather uses replay.');
    mark('bmkg');
  }).catch(function(e){BMKG.mode='replay';BMKG.err=lbl('Data langsung tidak tersedia ('+e+'). Tetap putar ulang.','Live data is unavailable ('+e+'). Staying on replay.');mark('bmkg');});
}
