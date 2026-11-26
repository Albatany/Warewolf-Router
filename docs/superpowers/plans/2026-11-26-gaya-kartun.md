# Gaya kartun B — rencana implementasi

> Dikerjakan langsung di sesi ini (pemilik: "Setuju, mulai"). Langkah memakai checkbox.

**Goal:** Mengganti seluruh lapisan tampilan menjadi kartun 2D 1930-an orisinal tanpa mengubah perilaku.
**Architecture:** CSS token + komponen baru di `styles.css`; tokoh SVG parametrik di `scene/Toon.tsx` dipakai lewat `RoleSymbol` (nama ekspor tetap); adegan digambar ulang di `scene/Scene.tsx` dengan props sama; `TitleCard.tsx` murni visual.
**Tech Stack:** React 19, Vite 8, CSS, SVG; font Fontsource Luckiest Guy + Nunito.
**Spec:** docs/superpowers/specs/2026-11-26-gaya-kartun-design.md

## Global Constraints
- Tidak menyentuh `src/shared/**`, `src/server/**`, teks narasi, nama tombol, label aksesibel, `data-phase*`.
- Aset orisinal & lokal; font Luckiest Guy (Apache-2.0), Nunito (OFL).
- Gerak dekoratif mati pada `.reduce-motion`, `.light-mode`, `prefers-reduced-motion`.
- Kontras teks ≥ 4,5:1. Target sentuh ≥ 44 px.
- Tambahan JS+SVG < 150 KB gzip; animasi hanya transform/opacity.

## Review Focus
1. Safari iOS: tahan segel memunculkan menu konteks / seleksi teks → `-webkit-touch-callout: none`, `user-select: none` tetap ada pada amplop.
2. Nama panggilan 16 huruf di kursi 360 px → teks kursi terpotong rapi (ellipsis), tidak mendorong tata letak.
3. iPad rebah 1024×768 dan tegak 768×1024 → kolom konten ≤ 720 px, tanpa ruang kosong janggal, tanpa gulir horizontal.
4. Kurangi gerak → kartu judul tidak muncul, butiran film diam.
5. HP murah → lapisan butiran memakai satu pseudo-elemen bertransformasi, bukan filter animasi.
Masing-masing dipaku oleh `tests/e2e/layout.spec.ts` (Tugas 6) kecuali nomor 1 (diperiksa pada iPhone fisik).

### Tugas 1: Sampel gaya (font, token, satu tokoh, tombol, panel)
**Files:** `package.json`, `src/client/fonts.ts`, `src/client/styles.css`, `src/client/scene/Toon.tsx` (baru)
**Produces:** `Toon({ role, size, bust? })`, kelas `.btn`, `.panel` bergaya baru.
- [ ] Pasang `@fontsource/luckiest-guy`, `@fontsource/nunito`; hapus Fraunces & Plus Jakarta Sans.
- [ ] Token warna: `--tinta #1B1511`, `--kertas #F4E9CF`, `--lentera #E5B86A`, `--tomat #C8442F`, `--nila #152B43`.
- [ ] Render sampel (screenshot) → tunjukkan ke pemilik.

### Tugas 2: Sistem visual penuh + tata letak responsif
**Files:** `src/client/styles.css`, markup tampilan di `Phone.tsx`, `Screen.tsx`, `ui.tsx` (kelas saja)
- [ ] Panel kertas, tombol stiker, pita judul, lapisan film (`body::after`), vinyet.
- [ ] Breakpoint 768 px & 1024 px; kursi elipsis; daftar pilihan 2 kolom di ≥ 700 px.

### Tugas 3: 16 tokoh + punggung kartu
**Files:** `src/client/scene/Toon.tsx`, `src/client/scene/RoleSymbol.tsx`
**Produces:** `RoleSymbol({ role, size, className })` kini merender `Toon`; `CardBack` bingkai ornamen.
- [ ] Satu kerangka + konfigurasi per peran sesuai tabel spesifikasi; mode `bust` untuk < 48 px.

### Tugas 4: Adegan kampung
**Files:** `src/client/scene/Scene.tsx` (props & kelas status jendela `w-on/w-off/w-dead/w-empty` tetap)
- [ ] Garis tinta, awan gembung, ombak melingkar, bulan/matahari berwajah, pendayung karet.

### Tugas 5: Kartu judul + animasi
**Files:** `src/client/TitleCard.tsx` (baru), `Phone.tsx`, `Screen.tsx`
**Interfaces:** `TitleCard({ phaseSeq, title, live })` — tampil 1,2 dtk hanya saat `phaseSeq` naik setelah snapshot pertama; `pointer-events: none`.

### Tugas 6: Panel operator + verifikasi
**Files:** `src/client/Operator.tsx` (kelas), `tests/e2e/layout.spec.ts` (baru)
- [ ] `layout.spec.ts`: di 360×740, 375×812, 390×844, 430×932, 768×1024, 1024×768, 1366×768, 1920×1080 — lobi, kartu, malam, voting, akhir, layar, operator: `scrollWidth ≤ innerWidth`; tombol terlihat berada di dalam lebar layar; elemen `.chair small`, `.btn` tidak meluap tanpa elipsis.
- [ ] `npm test` 42/42 dan `npm run test:e2e` semua lulus.
