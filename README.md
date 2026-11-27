# RumahKita

**Satu kejadian, satu cluster siaga.** Simulasi pusat komando keamanan perumahan cluster (BTN Housingpreneur Batch 3). Semua data fiktif.

## Jalankan
```bash
npm run static          # tanpa server: http://localhost:8080 (AI & BMKG mode Putar ulang)
npm run server            # vercel dev: http://localhost:3000 (butuh .env.local + login Vercel CLI)
npm test                # uji mesin + functions
```

## Deploy gratis
GitLab → Vercel (Add New Project → import dari GitLab, Framework: Other). `vercel.json` sudah mengatur folder `public` dan rute `/api`. Isi variabel sesuai `.env.example`. Langkah lengkap ada di `PRD.md` §15.

## Dokumen
- `PRD.md`: spesifikasi produk & teknis, status fitur, rencana kerja
- `CLAUDE.md`: panduan untuk Claude Code

Halaman depan ada di `/` (landing page); dashboard simulasinya di `/app` (tanpa `.html` — `vercel.json` memakai `cleanUrls`, dan `tools/static.cjs` menirukannya saat pengembangan).
