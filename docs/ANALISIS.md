# Analisis kritis: aturan, kebocoran, firmware, simulasi

Setiap klaim "berhasil" di sini merujuk ke uji yang bisa diulang di docs/CATATAN-UJI.md. Klaim yang belum punya bukti ditandai.

## Aturan yang bertabrakan atau ambigu

| Kasus | Keputusan | Bukti |
|---|---|---|
| Pengabur: satu sasaran atau semua penyelidik? | Semua hasil penyelidikan pemain lain malam itu menjadi "Tidak terbaca"; kemampuan mereka tetap habis | tes "Pengabur mengaburkan semua hasil…" |
| Ramuan Peramu melindungi dari apa? | Serangan kawanan saja; habis walau tidak diserang atau juga dijaga | tes "Peramu sekali pakai…" |
| Penjaga dan Peramu pada orang yang sama | Selamat; ramuan tetap habis; urutan Penjaga tercatat | tes "pelindung bertumpuk" |
| Kapan tanda Pemburu bisa diganti? | Malam dan musyawarah; berlaku tanda saat resolusi | tes rantai Pemburu malam/siang |
| Pemburu menandai orang yang kemudian gugur | Efek selesai, tidak ada korban kedua | tes "tanda pada orang yang sudah gugur" |
| Kabut: lokasi tetap diundi? | Ya, disimpan untuk replay; pengumuman hanya "Kabut tebal menutup jejak" | tes Kabut, highlight "Pagi ke-n, kabut…" |
| Saksi melihat Pelintas yang singgah di dua tempat | Pelintas tercatat di kedua lokasi, jadi bisa terlihat di keduanya | ronde pembanding |
| Penyelidik gugur malam itu | Aksi sah tetap jalan; hasil tidak dikirim | tes Penerawang gugur |
| Pengendus memeriksa Pengendus/serigala lain | Dihitung bila sasaran memakai kemampuan khusus (mis. Pengabur, Kabut, Pelintas lokasi kedua) | definisi `special` di engine.ts |
| Voting ditutup lebih awal? | Ya, bila semua pemain hidup sudah mengunci; tidak membocorkan siapa memilih apa | tes balapan timer |
| Juru Ramal pada hari tanpa eliminasi | Tebakan hari itu salah | tes Juru Ramal |
| Netral dalam paritas | Dihitung sebagai "pemain lain" untuk syarat menang Serigala | tes kemenangan |

## Kanal kebocoran informasi yang ditutup

- **Waktu**: malam selalu menunggu tenggat yang sama; fase transisi berdurasi tetap untuk semua.
- **Urutan pemilih**: hitungan per kandidat diurut nomor kursi; animasi surat suara tidak terkait pemilih; suara individu dihapus setelah dihitung dan tidak ada di replay.
- **Urutan kematian**: korban bersamaan diumumkan bersama, urut nomor kursi.
- **Bingkai jaringan**: proyeksi per penerima; penonton/layar tidak pernah menerima `card`, `inbox`, `pack`, `ballot` (diuji di Vitest dan Playwright); meja lain terisolasi per ruang soket.
- **Pembaca layar**: muka kartu tidak dirender saat tertutup; label segel tidak menyebut peran.
- **Bunyi**: HP pemain hening; satu sumber bunyi per meja.
- **Panel operator**: tidak memuat peran sebelum akhir (diuji).

## Kebocoran yang melekat pada aturan (diterima)

Pemburu yang gugur siang bersama korban tandanya, wasiat yang dibacakan, dan pengumuman kabut semuanya mengungkap keberadaan peran itu. Ini bagian dari permainan, bukan celah aplikasi.

## Batas yang tidak bisa ditutup aplikasi

- HTTP di LAN tidak terenkripsi. Orang yang tahu kata sandi Wi-Fi dan menangkap lalu lintas bisa membaca data HP lain.
- Pemilik laptop bisa membaca `data/malam.db`.
- Orang yang mengintip layar HP tetangga bisa melihat bentuk tugas malam (kerangka sama, isi berbeda).

## Asumsi firmware HG8245H5 (belum terbukti)

- Terkonfirmasi dari dashboard: HG8245H5, software V5R019C00S105, kustom Telkom. DHCP LAN aktif (.2 sampai .254), WAN tidak di-bind ke port LAN.
- Port Ethernet laptop tidak mendapat DHCP saat diperiksa walau DHCP aktif. Penyebab belum diketahui; tidak memengaruhi game karena IP statis.
- Captive portal: menu tidak ada di firmware ini (akun Admin).
- Klien Wi-Fi dan port LAN satu subnet tanpa isolasi: **belum terbukti** sampai HP fisik membuka alamat game.

## Simulasi vs perangkat asli

| Yang diuji otomatis | Yang bisa berbeda di HP asli |
|---|---|
| Chromium headless dengan emulasi sentuh | Safari iOS: gestur tahan, `100dvh`, area aman; menu konteks saat menahan |
| Klien di 127.0.0.1 | Wi-Fi 2,4 GHz, penghematan daya yang memutus soket saat layar mati |
| Jam server ×4 di uji | Waktu nyata 45/120/35 detik |
| Bunyi dicatat lewat log uji | Volume dan kejelasan di TV belum didengar |
| Tanpa portal | Jendela portal (CNA) punya cookie terpisah; karena itu kursi diklaim di browser biasa |
| Android/iOS bisa pindah ke data seluler bila Wi-Fi "tanpa internet" | Minta tamu mematikan data seluler |

Status perangkat fisik: **menunggu uji perangkat** (docs/TES-MEJA-5-MENIT.md).
