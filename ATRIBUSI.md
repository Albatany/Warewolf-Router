# Atribusi aset

Semua aset dibundel lokal di `dist/public` saat build. Tidak ada yang diambil dari internet saat bermain.

## Dibuat khusus untuk proyek ini

- Adegan kampung bergaya kartun 1930-an (langit, rumah panggung, balai, dermaga, sungai, perahu dan pendayungnya, bulan dan matahari berwajah, kabut): SVG yang digambar dengan kode di `src/client/scene/Scene.tsx`.
- 16 tokoh kartun "selang karet" dan punggung kartu: SVG di `src/client/scene/Toon.tsx` dan `src/client/scene/RoleSymbol.tsx`. Gayanya terinspirasi animasi era 1930-an secara umum; tidak memakai tokoh, aset, atau font dari karya mana pun.
- Bunyi (dayung, kentongan, lonceng, surat suara, putusan, akhir): disintesis langsung di browser dengan Web Audio di `src/client/audio.ts`. Tidak ada berkas audio.
- Ikon tab (`public/favicon.svg`).

## Font

- **Luckiest Guy** (judul dan tombol), Astigmatic, Apache License 2.0. Paket `@fontsource/luckiest-guy`.
- **Nunito** (teks), Copyright The Nunito Project Authors, SIL Open Font License 1.1. Paket `@fontsource/nunito`.

Teks lisensi lengkap ada di `node_modules/@fontsource/*/LICENSE` setelah `npm ci`.

## Pustaka (MIT)

React, React DOM, Socket.IO (server dan klien), qrcode, Vite, esbuild, TypeScript (Apache-2.0), Vitest, Playwright (Apache-2.0). Versi tepat terkunci di `package-lock.json`.

## Suara narator (opsional)

Layar bersama bisa membacakan narasi memakai suara Bahasa Indonesia yang sudah terpasang di perangkat itu (Web Speech API, hanya suara lokal). Bila tidak ada suara lokal, tombolnya tidak muncul.
