# Panduan singkat Frontman

## Sebelum tamu datang (sekali, saat masih online)

1. Pasang Node.js 24 LTS.
2. Jalankan `Siapkan-Game` (`.cmd` di Windows, `.sh` di Linux). Ini menjalankan `npm ci` dan `npm run build`. Setelah itu internet tidak dibutuhkan lagi.

## Malam permainan

1. Colok kabel Ethernet laptop ke router Huawei.
2. Jalankan `Mulai-Game`. Launcher memilih IP Ethernet, menyalakan server sebagai proses mandiri, mencetak QR dan alamat game, lalu membuka panel operator. Jendela launcher boleh ditutup.
3. Di panel, isi nama meja dan jumlah kursi (8 sampai 16), lalu tekan **Buka meja**.
4. Tekan **Buka layar proyektor** dan tampilkan jendela itu di TV. Tekan **Nyalakan suara** sekali di layar itu. Tanpa TV, tekan **Bunyikan meja ini di laptop** di panel.
5. Tamu menyambung ke Wi-Fi rumah (data seluler mati), memindai QR, memilih kursi, dan menulis nama.
6. Untuk setiap kursi, lihat orangnya lalu tekan **Cocokkan**.
7. Pilih jalur:
   - **Mulai Cepat**: paket otomatis (preset bernama bila ada).
   - **Pilih Bersama**: tekan **Tawarkan paket ke pemain**, tunggu suara, lalu **Tutup pemilihan**. Jika seri atau semua abstain, pilih satu paket teratas.
   - **Racik Sendiri**: atur jumlah tiap kartu; Warga mengisi sisa. Galat (merah) harus beres; peringatan (kuning) boleh diabaikan.
8. Semua pemain menekan **Aku siap**. Mengubah kursi, jalur, paket, atau waktu membatalkan status siap.
9. Tekan **Kunci daftar & bagikan kartu**.

## Selama permainan

- **Jeda / Lanjutkan** membekukan waktu dan semua perintah pemain.
- **Mulai voting sekarang** mengakhiri musyawarah lebih awal. **Akhiri pembelaan** juga tersedia.
- **Pindah HP**: tekan di kursi pemain. Kode enam angka berlaku 2 menit dan hanya sekali pakai. Pemain membuka alamat game di HP baru, memilih "Pakai kode dari Frontman", lalu mengetik kodenya. HP lama langsung kehilangan kursinya.
- **Hentikan pertandingan** (dengan konfirmasi): hasilnya "dibatalkan", tanpa pemenang.
- Panel tidak pernah menampilkan peran sebelum akhir. Jika Frontman ikut bermain, kartunya hanya ada di HP-nya sendiri.
- Bila server mati atau laptop restart, jalankan `Mulai-Game` lagi. Meja kembali dalam keadaan **dijeda** dengan sisa waktu tersimpan; tekan **Lanjutkan**.

## Setelah permainan

- Peran semua orang dan 2 atau 3 peristiwa penting tampil di layar dan HP.
- **Pakai dek yang sama**: kartu diundi ulang dan langsung dibagikan.
- **Pilih suasana baru**: kembali ke lobi untuk memilih paket lain.
- **Hentikan-Game** mematikan server.

## Beberapa meja

Buka meja lain dari panel. Tiap meja punya kode, QR, timer, sesi, dan suara sendiri. Halaman utama langsung masuk ke meja jika hanya satu yang aktif, dan menampilkan pilihan jika lebih.

## Batas privasi

Pemisahan informasi berlaku di aplikasi pada LAN rumah. HTTP di LAN tidak dienkripsi, dan pemilik laptop bisa membaca basis data `data/malam.db`. Game ini tidak menjanjikan anti-curang total.
