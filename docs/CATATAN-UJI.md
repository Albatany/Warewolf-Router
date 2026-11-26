# Catatan uji

Tanggal: 26-11-2026. Laptop: Debian 13 (Linux 6.12), Node.js 24.22.1 LTS, npm 11.19.1, Playwright 1.65.1 (Chromium headless). Ethernet USB RTL8153 ke HG8245H5, IP 192.168.100.20.

Tiga jenis bukti dipisahkan: **build**, **uji otomatis di laptop**, dan **uji perangkat fisik**.

## 1. Build

```bash
npm ci && npm run build
```

Hasil: `tsc` tanpa galat, Vite membangun `dist/public` (dua halaman, font lokal, tanpa source map), esbuild membuat `dist/server.mjs`.

## 2. Uji otomatis

### Mesin aturan + server (Vitest)

```bash
npm test
```

Hasil: **3 berkas, 42 tes lulus** (sekitar 3 detik).

Cakupan `tests/unit/engine.test.ts`: empat preset dan komposisi tepat; 2 atau 3 paket valid untuk 8 sampai 16 kursi; galat aturan dipisah dari peringatan; pengacakan sah pada 40 seed × 2 ukuran; **ronde pembanding Jejak 10 Dua Saksi** (Raka Pelintas di Dermaga+Balai, Dini hanya melihat Raka, Ayu menghitung 2 di Dermaga, undian Balai 3 orang, Sari dijaga, "Semua warga selamat", voting 4–4–2 lalu 5–5 tanpa eliminasi, malam kedua mulai); suara kawanan (tunggal/seri/kosong, serigala mati tidak memilih); pilihan sah terakhir dibekukan; Penjaga (bukan diri, tidak berturut, malam terlewat memutus); Peramu sekali pakai dan pelindung bertumpuk; rantai Pemburu malam dan siang, proteksi tidak menahan tanda, sasaran sudah gugur; wasiat sekali, dibatasi 140 huruf; hasil hanya untuk pemilik yang masih hidup; Pelintas, Saksi (sendirian, di rumah, undian), Juru Tambat (termasuk diri), Pembaca Arus sekali pakai, Pengendus (Saksi dan Penjaga terdeteksi, jalan biasa dan suara kawanan tidak), Pengabur (semua hasil kabur, kemampuan tetap terpakai), Kabut; Klasik menolak lokasi; semua abstain menutup hari; larangan memilih diri; tanda terima idempoten dan suara terkunci; paket lama setelah fase berubah ditolak; balapan timer dan voting; Juru Ramal (dua tebakan, dinilai walau gugur); kemenangan sesudah fajar dan sesudah putusan, netral ikut paritas; hanya netral tersisa = seri; Pengelana; pembatalan operator tanpa pemenang rekaan; jeda/lanjut; 60 permainan acak dengan seed berbeda selalu berakhir sah.

Cakupan `tests/unit/restart.test.ts`: server dimatikan 10 menit lalu dinyalakan lagi pada enam batas (pembagian kartu, malam dengan pilihan tersimpan, fajar sesudah resolusi dikomit, voting dengan tiga suara terkunci, putusan, akhir). Fase, nomor ronde, status hidup, kotak masuk pribadi, suara terkunci, pilihan malam, dan hasil sama persis; meja dijeda dengan sisa waktu minimal 5 detik; perintah pemain ditolak sampai operator melanjutkan; tenggat lalu berjalan lagi. Pertandingan yang sudah berakhir tetap berakhir.

Cakupan `tests/unit/server.test.ts` (soket asli): pintu operator menolak tanpa login, Host asing (421), dan Origin asing (403); dua meja; nama yang disalin tidak memberi kursi; ronde pembanding lewat jaringan dengan **empat sudut pandang berbeda** (penonton, Dini, Ayu, Raka); penonton tidak pernah menerima kartu, kawanan, hasil pribadi, atau suara; meja B tidak menerima nama meja A; rekap terkunci sebelum selesai; klik ganda dan tab ganda berbagi satu suara; jeda membekukan waktu; ganti HP dengan kode sekali pakai mencabut HP lama secara atomik; restart memulihkan meja dalam keadaan jeda tanpa menjalankan fase yang terlewat; panel operator tidak memuat peran sebelum akhir.

### Uji browser multi-pengguna (Playwright)

```bash
npm run build && npm run test:e2e
```

Hasil putaran terakhir: **2 tes lulus dalam 7,1 menit** (`a11y.spec.ts` 40 detik, `game.spec.ts` 6,4 menit). Permintaan browser ke luar LAN: 0. Koneksi TCP server saat uji: 26, semuanya dari 127.0.0.1. Aksi bot yang ditolak server: 3, semuanya Pengendus yang mencoba memakai kemampuan sekali-pakai untuk kedua kalinya (penolakan yang benar).

`tests/e2e/game.spec.ts` menjalankan server produksi sebagai proses terpisah (jam dipercepat ×4, hanya dengan `MDS_TEST=1`) dan konteks browser terpisah untuk operator, dua pemain (360 px dan 430 px), HP pengganti, penonton, layar bersama 1920×1080, dan penonton meja kedua, ditambah bot pemain lewat soket asli. Isinya:

- Meja A Jejak 10 dibuat lewat UI, meja B Klasik 8 lewat Pilih Bersama; keduanya berjalan bersamaan sampai akhir.
- Kartu: tahan segel membuka, lepas menutup, tombol alternatif.
- Penonton datang saat malam; jaringan HP diputus lalu pulih (banner, tetap hidup).
- Fajar tanpa korban (dijeda untuk screenshot), seri dan pembelaan, voting ulang seri, fajar dengan korban, eliminasi, pemain gugur.
- Ganti HP lewat kode Frontman; HP lama melihat "Kursi pindah ke HP lain".
- Klik ganda "Kunci suara", tab ganda di HP yang sama, refresh sesudah memilih.
- Restart server di tengah musyawarah: semua klien tersambung ulang, kedua meja dijeda, operator melanjutkan.
- Privasi: semua bingkai WebSocket penonton dan layar bersama tidak memuat `card`, `inbox`, `pack`, `ballot`; `recap` hanya muncul pada fase akhir; meja B tidak pernah menerima nama meja A; bot bukan serigala tidak pernah menerima daftar kawanan.
- Main ulang: meja A "Pilih suasana baru" dengan Racik Sendiri 10 kartu (Kawanan, Pengendus, Saksi, Tambat, Pembaca Arus, Peramu, Pemburu, Juru Wasiat, Pengelana, Juru Ramal) dimainkan sampai akhir dengan misi pribadi; meja B "Pakai dek yang sama" dengan ID pertandingan baru.
- Setiap screenshot HP memeriksa tidak ada gulir horizontal.
- **Tanpa internet**: setiap permintaan browser ke luar 127.0.0.1 diblokir dan dicatat (harus kosong); koneksi TCP proses server diaudit dengan `ss` (semua lawan bicara harus lokal).

`tests/e2e/a11y.spec.ts`: preferensi OS "kurangi gerak" mematikan transisi adegan; tombol "Kurangi gerak" di HP bekerja; fokus keyboard terlihat; semua tombol HP setidaknya 44 px; font lokal termuat, tidak ada aset gagal; layar bersama memutar tepat satu bunyi "akhir" dan satu bunyi per peristiwa replay; memuat ulang tab di fase akhir tidak mengulang bunyi.

### Bug yang ditemukan uji dan sudah diperbaiki

| Temuan | Penyebab | Perbaikan |
|---|---|---|
| Aksi pemain (ack, malam, vote) ditolak "Kursi tidak dikenal" | Server tidak menyuntikkan nomor kursi dari sesi | `applyTable` selalu mengambil kursi dari sesi perangkat |
| HP berhenti menyambung setelah server restart | Shutdown mengirim "server disconnect" | Shutdown tidak lagi memutus klien secara eksplisit |
| Proses server lama tidak pernah keluar saat restart | Menunggu koneksi klien selesai | Koneksi ditutup paksa + jaring pengaman 3 detik |
| Halaman HP 360 px melebar ke 508 px | Label peringatan `nowrap` | Baris peringatan membungkus; uji gulir horizontal ditambahkan |
| Batang hasil voting tidak tampil | Elemen inline diberi lebar | `display: block` |
| Langit malam bergaris saat transisi | Enam strip terpisah | Satu lapis dengan mask yang bergeser dari hulu ke hilir |
| Tombol suara menutupi timer TV; rekap menumpuk di replay | Tata letak | Tombol di tengah atas; panel akhir dibagi dua |
| Replay mengulang peristiwa sejenis | Hanya diurut skor | Satu peristiwa per jenis dulu |
| Launcher mematikan server walau IP sama | Logika port | Hanya berhenti otomatis bila IP berubah; selain itu pesan jelas |
| Bunyi replay pertama menimpa bunyi akhir | Efek komponen anak jalan lebih dulu | Replay mulai 2,5 detik sesudah identitas dibuka; "Lewati" tanpa bunyi |
| Muat ulang layar saat akhir mengulang bunyi replay | Tidak ada penanda | Penanda per pertandingan di sessionStorage |
| Teks kartu terpotong saat ditahan di HP 360 px | Aturan panjang | Saat ditahan hanya inti kartu; aturan lengkap di mode tombol yang bisa digulir |

### Launcher (manual di laptop ini)

| Uji | Hasil |
|---|---|
| `./Mulai-Game.sh` dengan Wi-Fi + Ethernet aktif | Memilih Ethernet 192.168.100.20 otomatis, mencetak alamat game, panel, dashboard router dengan label berbeda, QR terminal, `data/qr-game.svg` |
| Dijalankan dua kali | "Server sudah berjalan… Tidak menyalakan server kedua" |
| Port 3210 dipakai program lain | Pesan dengan saran `--port 3220` |
| Port lain saat server berjalan | Pesan untuk Hentikan-Game dulu |
| Proses server | Berjalan mandiri (`detached`), tetap hidup setelah terminal ditutup |
| `Mulai-Game.cmd` / `Izinkan-Firewall.cmd` di Windows | **Belum diuji**: tidak ada mesin Windows di sesi ini |

### Bukti tanpa unduhan saat start

- `scripts/start.mjs` hanya membaca berkas lokal dan memanggil `node dist/server.mjs`; tidak ada `npm`/`npx` saat start.
- Pindaian `dist/public`: satu-satunya URL absolut adalah namespace XML (w3.org) dan string tautan dokumentasi di pustaka; tidak ada yang diambil. Tidak ada `.map`, DB, kunci, atau log di folder web.
- E2E memblokir semua origin luar dan mengaudit koneksi server (lihat hasil di atas).

## 3. Kontras warna (WCAG, terukur)

| Pasangan yang dipakai | Rasio |
|---|---|
| Kertas #F4E9CF di arang #101B23 (teks utama) | 14,47 |
| Kertas di nila #152B43 (panel) | 11,93 |
| Kertas di nila-2 #1D3A59 (tombol biasa) | 9,66 |
| Arang di lentera #E5B86A (tombol utama) | 9,47 |
| Lentera di arang (timer, aksen) | 9,47 |
| Muted #C2B8A3 di arang / nila | 8,88 / 7,32 |
| Arang di kertas (kartu) | 14,47 |
| Tinta-2 #6B5A48 di kertas (aturan kartu) | 5,47 |
| Bata-teks #D98A7B di arang (galat) | 6,54 |
| Kertas di bata-tombol #8A3E33 (tombol bahaya) | 6,18 |
| Kertas di bata #A45346 | 4,46: **tidak dipakai untuk teks biasa**, hanya dekorasi |

## 4. Tinjauan visual

Screenshot ada di `docs/screenshots/` (HP 360×740 dan 430×932, TV 1920×1080, operator 1440×900): lobi, kartu tertutup/terbuka, malam, fajar dengan/tanpa korban, seri, voting dan konfirmasi, putusan, pemain gugur, penonton, putus sambungan, pemulihan restart, akhir, racikan, panel operator. Transisi senja→malam→fajar direkam per bingkai di Chromium headless.

## 5. Uji perangkat fisik

| Uji | Status |
|---|---|
| HP Android di Wi-Fi NamaWiFiGame, data mati, QR → lobi → satu ronde → sambung ulang | **Menunggu uji perangkat** |
| iPhone, langkah sama | **Menunggu uji perangkat** |
| Portal otomatis / jendela sambutan | **Tidak tersedia**: firmware Telkom V5R019C00S105 tidak punya menu portal untuk akun Admin (dicek 26-11-2026) |
| Cabut internet router saat bermain | **Menunggu pemilik** (lihat TES-MEJA-5-MENIT.md) |
| Suara terdengar di TV/laptop | Bunyi diverifikasi secara kode dan log uji; belum didengar manusia |

## 6. Temuan yang tersisa

- Router tidak memberi DHCP ke port Ethernet laptop saat diperiksa, padahal DHCP aktif (kolam .2 sampai .254). Laptop memakai IP statis 192.168.100.20; reservasi DHCP untuk MAC laptop sudah dipasang di router (lihat JARINGAN.md).
- Firmware tidak punya opsi isolasi SSID; HP Wi-Fi terbukti mendapat IP di subnet yang sama (192.168.100.44). Akses HP ke laptop tetap menunggu uji fisik.
- Windows belum diuji. Runtime yang dipakai (Node 24 + `node:sqlite`) tidak butuh kompilasi native, jadi risiko di Windows rendah, tetapi tetap belum terbukti.
- Penguncian layar (wake lock) tidak tersedia lewat HTTP LAN; setel TV/laptop agar tidak tidur.

## 7. Putaran gaya kartun (26-11-2026 malam)

Hanya lapisan tampilan yang berubah: `styles.css`, `scene/Scene.tsx`, `scene/Toon.tsx` (baru), `scene/RoleSymbol.tsx`, `TitleCard.tsx` (baru), `fonts.ts`, dan pemasangan kartu judul di `Phone.tsx`/`Screen.tsx`. `src/shared` dan `src/server` tidak disentuh.

| Uji | Hasil |
|---|---|
| `npm test` | 42/42 lulus |
| `npm run test:e2e` | 3/3 lulus dalam 10 menit (aksesibilitas & bunyi, dua meja sampai akhir, tata letak) |
| `tests/e2e/layout.spec.ts` | 8 ukuran (360×740, 375×812 iPhone X, 390×844, 430×932, 768×1024 & 1024×768 iPad, 1366×768, 1920×1080), 7 fase + TV + operator: tanpa gulir horizontal, tanpa tombol keluar layar, tanpa teks tombol meluap, panel TV tidak terpotong |
| Paket GitHub dari zip ke folder kosong | `npm ci` → build → 42/42 lulus; pindaian pola pribadi bersih |

Bug yang ditemukan uji putaran ini dan sudah diperbaiki:

| Temuan | Perbaikan |
|---|---|
| Kartu judul tidak hilang bila fase berganti lagi dalam 1,3 detik | Penghitung waktu disimpan terpisah dari pergantian fase |
| Mode kepala-bahu tokoh menampilkan seluruh badan | SVG mode kecil dipotong ke bingkainya |
| Panel akhir TV memotong kalimat replay | Panel bisa digulir, teks replay di TV diperkecil, dan uji keterpotongan ditambahkan |
| Ekspor GitHub ikut menyaring folder screenshot README | Regex pengecualian diperbaiki |

Kontras palet baru (terukur): tinta #1B1511 di kertas 14,98; di panel 16,47; di lentera 9,81; krem di tomat-teks #A8341F 6,03 (merah terang #C8442F 4,43 hanya untuk hiasan); muted #5C4A3A di panel 7,67.
