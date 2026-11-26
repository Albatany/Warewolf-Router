# Malam di Seberang — desain singkat

Spesifikasi lengkap: `prompt.md` (keputusan produk sudah disetujui pemilik).
Dokumen ini hanya mencatat pilihan pendekatan, tafsir aturan yang ambigu, dan
hal yang diputuskan pembangun.

## Niat

Teman-teman duduk melingkar di ruang tamu. HP adalah "tangan" pribadi, TV/laptop
adalah narator. Game harus jalan penuh tanpa internet di LAN Huawei HG8245H5.

## Pendekatan (brainstorming)

| Pendekatan | Untung | Rugi | Keputusan |
|---|---|---|---|
| A. Panggung kertas SVG + HTML (satu komponen adegan dipakai HP, TV, operator; transisi CSS; mode kurangi gerak = adegan statis) | Ringan di HP murah, aksesibel, tanpa aset biner, mudah diuji | Animasi lebih sederhana dari Canvas penuh | **Dipilih** |
| B. Canvas/PixiJS penuh dengan sprite | Gerak lebih kaya | Berat, aksesibilitas sulit, butuh aset gambar | Ditolak |
| C. Kartu teks tanpa ilustrasi | Paling cepat | Tidak memenuhi arah seni | Ditolak |

### Pengalaman meja (hasil brainstorming)

- **Rumah = kursi.** Setiap kursi punya satu jendela di deretan rumah panggung.
  Lampu dermaga menyala saat kursi terisi. Saat senja, lampu jendela padam bergiliran
  dari hulu ke hilir. Saat fajar, jendela pemain hidup menyala lagi; jendela korban
  tetap gelap dan tersorot. Posisi bangunan tidak pernah berubah.
- **Satu interaksi kartu.** Amplop bersegel. Tahan segel = kartu terbuka; lepas =
  tertutup. Alternatif tombol "Buka kartu" yang otomatis menutup saat tab
  disembunyikan atau 8 detik.
- **Ritme malam seragam.** Semua HP memakai kerangka yang sama: judul, satu kotak
  pilihan setinggi tetap, satu tombol utama di zona ibu jari. Warga Klasik
  "menutup lentera" (tahan tombol 1,5 detik) supaya durasi dan gerak tangan sama.
- **Siang: HP diletakkan.** Layar musyawarah hanya menampilkan waktu dan ajakan
  meletakkan HP; layar bersama memegang narasi.

## Tafsir aturan yang dipilih (pembangun)

1. **Pengabur** memengaruhi *semua* hasil penyelidikan pemain lain pada malam ia
   memakai kemampuannya (Penerawang, Saksi, Juru Tambat, Pembaca Arus, Pengendus)
   → "Tidak terbaca". Kemampuan yang dipakai tetap habis/terpakai.
2. **Ramuan Peramu** melindungi dari serangan kawanan saja (sama seperti Penjaga),
   habis walau sasaran tidak diserang atau juga dijaga.
3. **Tanda Pemburu** dapat dipasang/diganti saat malam dan saat musyawarah. Tanda
   yang berlaku adalah yang tersimpan saat resolusi (malam) atau saat voting ditutup
   (siang). Proteksi tidak menahannya.
4. **Wasiat** dapat disunting di fase mana pun selama hidup (maks. 140 karakter);
   dibacakan sekali sebagai kesaksian pemain saat pemilik gugur.
5. **Kabut**: lokasi tetap diundi dan disimpan untuk replay, tetapi pengumuman pagi
   hanya berbunyi "Kabut menutup jejak pagi ini" (tanpa nama lokasi dan angka).
6. **Juru Ramal Balai** menang jika mengunci tepat dua prediksi pada dua hari
   berbeda dan keduanya tepat. Hanya bisa mengunci selagi hidup, sasaran pemain hidup
   lain.
7. **Pengendus**: "aksi khusus" = aksi peran sah yang tersimpan saat kunci malam
   (Penerawang, Penjaga, Peramu, Saksi di lokasi publik, Juru Tambat, Pembaca Arus,
   Pengendus, Pengabur, Kabut, Pelintas lokasi kedua). Tidak termasuk lokasi biasa,
   suara kawanan, tanda Pemburu, wasiat, voting, lentera.
8. **Fase deal** berakhir saat semua pemain menekan "Sudah kubaca" atau 90 detik.
9. **Musyawarah** dapat diakhiri lebih awal oleh operator ("Mulai voting sekarang").
10. **Kematian bersamaan** diumumkan urut nomor kursi agar urutan tidak membocorkan
    penyebab.

## Arsitektur

- `src/shared/engine` — mesin aturan murni `(state, perintah, {now, rng}) → state + peristiwa`.
- `src/server` — dua listener HTTP + Socket.IO (publik di IP LAN:3210, operator di
  127.0.0.1:3211), penyimpanan SQLite (`node:sqlite`, bawaan Node 24 LTS),
  proyeksi per penerima, penjadwal tenggat.
- `src/client` — React + Vite: HP pemain/penonton, layar bersama, panel operator.
- Audio disintesis WebAudio di klien (orisinal, tanpa berkas), satu pemilik audio per meja.
- Font lokal lewat paket Fontsource (OFL), dibundel saat build.

## Yang diserahkan ke pembangun

Tata letak rinci, palet turunan, bunyi, kalimat narasi (lewat humanizer), durasi
transisi (senja 5 dtk, fajar 9 dtk, putusan 9 dtk, ramalan 12 dtk).

## Persetujuan dan rencana

prompt.md menyatakan keputusan produk sudah disetujui dan meminta "rencana singkat lalu implementasikan". Karena itu desain ini dipakai langsung tanpa putaran tanya-jawab. Urutan kerja: mesin aturan + tes → server (SQLite, proyeksi, dua pintu) → UI HP/penonton/layar/operator → adegan, gerak, bunyi → launcher dan jaringan → uji browser multi-pengguna → tinjauan visual, naskah (humanizer), dan kode (ponytail) → dokumen.
