'use strict';
/* =====================================================================
   Griya Aksa — simulasi pusat komando cluster perumahan.
   SEMUA DATA FIKTIF (nama, alamat, telepon, angka). Tanpa dependensi, tanpa jaringan.
   Deteksi & skor dibuat dari skrip, bukan model AI sungguhan.
   ===================================================================== */
const ICONS={
 home:"M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6",
 camera:"M3 8h4l2-3h6l2 3h4v11H3zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
 door:"M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M4 21h16M14 12h.01",
 window:"M4 4h16v16H4zM12 4v16M4 12h16",
 motion:"M12 12m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M7.5 7.5a6 6 0 0 0 0 9M16.5 7.5a6 6 0 0 1 0 9M4.5 4.5a10 10 0 0 0 0 15M19.5 4.5a10 10 0 0 1 0 15",
 water:"M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z",
 bolt:"M13 2L4 14h7l-1 8 9-12h-7z",
 flame:"M12 22c4 0 7-3 7-7 0-3-2-5-3-7-1 2-2 3-3 3 0-3-1-6-4-9 0 5-4 7-4 12 0 4 3 8 7 8z",
 vib:"M2 12h4l2-6 4 12 3-9 2 3h5",
 siren:"M7 18v-6a5 5 0 0 1 10 0v6M5 18h14v3H5zM12 3v2M4.5 6.5L6 8M19.5 6.5L18 8",
 lock:"M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3",
 unlock:"M6 11h12v10H6zM8 11V8a4 4 0 0 1 7.6-1.7",
 shield:"M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
 user:"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6",
 users:"M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.5 3.2-5.5 7-5.5s7 2 7 5.5M17 4.5a3.5 3.5 0 0 1 0 6.5M18 14.8c2.4.6 4 2.2 4 5.2",
 phone:"M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z",
 alert:"M12 3l10 18H2zM12 10v5M12 18h.01",
 clock:"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
 wifioff:"M3 3l18 18M2 8.5a15 15 0 0 1 6-3.5M22 8.5a15 15 0 0 0-5-3.2M5.5 12.3a10 10 0 0 1 3.5-2M18.5 12.3a10 10 0 0 0-2-1.4M8.5 16a5 5 0 0 1 7 0M12 20h.01",
 check:"M4 12l5 5L20 6",
 x:"M5 5l14 14M19 5L5 19",
 arrow:"M5 12h14M13 6l6 6-6 6",
 eye:"M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
 moon:"M20.6 14.2A8.6 8.6 0 0 1 9.8 3.4 8.6 8.6 0 1 0 20.6 14.2z",
 scan:"M3 8V5.5A2.5 2.5 0 0 1 5.5 3H8M16 3h2.5A2.5 2.5 0 0 1 21 5.5V8M21 16v2.5a2.5 2.5 0 0 1-2.5 2.5H16M8 21H5.5A2.5 2.5 0 0 1 3 18.5V16M12 9.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2z",
 eyeoff:"M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3 3.6M6.4 7.6A16 16 0 0 0 2 12s4 7 10 7a9.6 9.6 0 0 0 4-.9",
 gate:"M4 20V6M20 20V6M4 9h16M4 14h16M9 9v11M14 9v11",
 pulse:"M3 12h4l2-6 4 12 2-6h6",
 list:"M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
 rain:"M7 15a4 4 0 0 1 0-8 5 5 0 0 1 9.6-1A4.5 4.5 0 0 1 17 15zM8 18l-1 3M12 18l-1 3M16 18l-1 3",
 play:"M7 4l13 8-13 8z",
 pause:"M7 4h4v16H7zM13 4h4v16h-4z",
 reset:"M3 12a9 9 0 1 0 3-6.7M3 4v5h5",
 rotl:"M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5",
 rotr:"M20 12a8 8 0 1 1-2.5-5.8M20 4v5h-5",
 plus:"M12 5v14M5 12h14",
 minus:"M5 12h14",
 top:"M3 3h18v18H3zM3 12h18M12 3v18",
 cube:"M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12L4 7.5M12 12v9",
 orbit:"M12 12m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M3 12c0 2.5 4 4.5 9 4.5s9-2 9-4.5-4-4.5-9-4.5-9 2-9 4.5z",
 info:"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5h.01",
 chip:"M7 7h10v10H7zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4",
 bell:"M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 21a2 2 0 0 0 4 0",
 log:"M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7",
 battery:"M3 8h15v8H3zM21 11v2",
 power:"M12 3v9M6.3 6.8a8 8 0 1 0 11.4 0",
 view3d:"M12 2.5l8.5 4.8v9.4L12 21.5 3.5 16.7V7.3zM12 12l8.5-4.7M12 12L3.5 7.3M12 12v9.5",
 walk:"M13.5 4.2a1.6 1.6 0 1 0 0-.1M11 21l1.4-5.2-2.2-2.1.8-4.3 3-1.2 2.4 2.1 2.4.9M9.6 9.4L7 11l-.8 3.2M12.4 15.8L14.9 21",
 /* ikon jenis kejadian, sama bentuknya dengan simbol pin di peta 3D (efekIkonJenis) */
 maling:"M7.6 9.6a4.4 4.4 0 0 1 8.8 0M7 10.4h10v2.8H7zM9.8 11.8h.01M14.2 11.8h.01M8.2 13.6a4 4 0 0 0 7.6 0M4 21c0-3.6 3.6-5.6 8-5.6s8 2 8 5.6",
 ular:"M3 20.2c3.8 1.3 7.4-.3 6.8-3.6-.6-3.1-5-2.5-4.8-6.2.2-3.3 3.6-4.6 7-3.9M12 6.6a3.4 2.6-12 1 0 6.8.4 3.4 2.6-12 1 0-6.8-.4zM15.9 6.7h.01M19 7.9l2.2.4M21.2 8.3l1-1.3M21.2 8.3l.9 1.4",
 gempa:"M4 12.5l8-7 8 7M6 11v6.5h12V11M12.2 8l-1.6 3.2 2.6 2-1.4 3M2 21.5h4l1.5-2.2 2 3 2-3 2 3 2-3 1.5 2.2h5",
 medis:"M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z"
};
function ic(n,s){s=s||16;return '<svg class="ic" width="'+s+'" height="'+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(ICONS[n]||ICONS.alert)+'"/></svg>';}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function rng(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;var t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
