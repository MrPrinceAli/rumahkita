/* Satu Vercel Function untuk semua rute /api/* (vercel.json mengarahkan /api/:path* ke sini).
   Satu fungsi = lebih sedikit cold start; logika ada di lib/handlers.js. */
import {handleAi,handleBmkg,handleNotify,handleHealth} from '../lib/handlers.js';

const ROUTES={ai:handleAi,bmkg:handleBmkg,notify:handleNotify,health:handleHealth};

export default {
  async fetch(request){
    const url=new URL(request.url);
    const name=(url.searchParams.get('path')||url.pathname.replace(/^\/api\/?/,'')).split('/')[0];
    const h=ROUTES[name];
    if(!h)return new Response(JSON.stringify({ok:false,error:'rute tidak dikenal'}),{status:404,headers:{'content-type':'application/json'}});
    return h(request,process.env);
  }
};
