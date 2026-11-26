# Malam di Seberang

Game deduksi sosial berbahasa Indonesia untuk dimainkan bersama di satu ruangan. Laptop menjadi narator dan server, HP tiap pemain menjadi kartu rahasia, dan TV menjadi layar bersama. Semuanya berjalan di jaringan rumah, **tanpa internet**.

Gayanya kartun 2D tahun 1930-an dengan latar kampung rumah panggung di tepian Batanghari, Jambi. Semua gambar, tokoh, dan bunyi dibuat khusus untuk proyek ini.

![Layar bersama di TV](docs/screenshots/tampilan/tv-lobi-1920x1080.png)

| Lobi di HP | Kartu rahasia | Malam | Akhir & replay |
|---|---|---|---|
| ![Lobi](docs/screenshots/tampilan/hp-lobi-375x812.png) | ![Kartu](docs/screenshots/tampilan/hp-kartu-375x812.png) | ![Malam](docs/screenshots/tampilan/hp-malam-375x812.png) | ![Akhir](docs/screenshots/tampilan/hp-akhir-375x812.png) |

![Enam belas tokoh](docs/screenshots/tampilan/tokoh.png)

![Panel operator](docs/screenshots/tampilan/operator-main-1366x768.png)

## Isi permainan

- **Dua mode.** *Klasik* memakai peran dan debat. *Jejak Malam* menambahkan pilihan lokasi tiap malam (Dermaga, Balai, Pos Ronda, Pasar).
- **16 kartu.** Warga, Penerawang, Penjaga, Peramu, Pemburu, Juru Wasiat, Saksi Ronda, Juru Tambat, Pembaca Arus, lima varian Serigala, Pengelana Seberang, dan Juru Ramal Balai.
- **8 sampai 16 kursi per meja**, beberapa meja sekaligus, dan penonton terpisah.
- **Tiga cara menyiapkan meja:** Mulai Cepat, Pilih Bersama (pemain memilih paket), dan Racik Sendiri.
- Voting rahasia dengan tanda terima, pembelaan saat seri, replay peristiwa penting di akhir, lalu main ulang.
- **Panel operator (Frontman)** hanya bisa dibuka dari laptop: jeda, lanjut, pindah HP pemain, layar proyektor, dan bunyi.
- **Pulih dari restart:** meja kembali dalam keadaan dijeda dengan sisa waktu tersimpan.

## Kebutuhan

- Laptop Windows, Linux, atau macOS dengan **Node.js 24 LTS**.
- Router Wi-Fi apa saja. HP dan laptop harus berada di jaringan yang sama.
- HP/tablet dengan browser modern (Chrome, Safari).

## Menjalankan

| Langkah | Windows | Linux / macOS |
|---|---|---|
| Sekali saja, selagi online | `Siapkan-Game.cmd` | `./Siapkan-Game.sh` |
| Mulai bermain (tanpa internet) | `Mulai-Game.cmd` | `./Mulai-Game.sh` |
| Berhenti | `Hentikan-Game.cmd` | `./Hentikan-Game.sh` |
| Izinkan HP lewat firewall | `Izinkan-Firewall.cmd` | lihat panduan router |

`Mulai-Game` memilih alamat LAN laptop, menyalakan server sebagai proses mandiri, mencetak **alamat game dan QR** untuk HP, lalu membuka **panel operator** di browser laptop.

Dari HP: sambung ke Wi-Fi yang sama, matikan data seluler, lalu pindai QR atau ketik alamatnya (misalnya `http://192.168.1.20:3210`).

Langkah lengkap untuk Frontman ada di [docs/PANDUAN-OPERATOR.md](docs/PANDUAN-OPERATOR.md).

## Pengaturan router

Kalau HP tidak bisa membuka alamat game, baca [docs/PANDUAN-ROUTER.md](docs/PANDUAN-ROUTER.md). Isinya: reservasi IP laptop, mematikan isolasi Wi-Fi, port LAN yang terpisah di router ISP, firewall laptop, dan tabel diagnosa untuk merek umum (TP-Link, Huawei/ZTE, Tenda, Xiaomi, ASUS, MikroTik, Netgear/Linksys).

## Untuk pengembang

```bash
npm ci              # dependensi persis dari package-lock.json
npm run build       # typecheck + Vite (klien) + esbuild (server)
npm start           # sama dengan Mulai-Game
npm test            # tes mesin aturan, server/soket, restart (Vitest)
npm run test:e2e    # uji browser multi-pengguna, aksesibilitas, tata letak 8 ukuran (Playwright)
```

Teknologi: TypeScript, React 19 + Vite, Socket.IO, SQLite bawaan Node (`node:sqlite`).

```
src/shared/   mesin aturan murni, komposisi & preset, narasi
src/server/   HTTP + Socket.IO (pintu pemain di LAN, pintu operator di 127.0.0.1), proyeksi per penerima, SQLite
src/client/   tampilan HP/penonton, layar bersama, panel operator, tokoh & adegan SVG, bunyi Web Audio
tests/        Vitest (unit/integrasi) dan Playwright (E2E)
docs/         panduan operator, panduan router, catatan uji, analisis, desain
```

## Privasi dan batasnya

Server mengirim ke tiap orang hanya data yang boleh ia lihat. Penonton dan layar bersama tidak pernah menerima kartu atau suara pribadi. Lalu lintas HTTP di LAN tidak dienkripsi, dan pemilik laptop bisa membaca basis data. Game ini dibuat untuk dimainkan bersama teman di rumah, bukan sebagai sistem anti-curang.

## Lisensi

Kode: [MIT](LICENSE). Font dan aset: lihat [ATRIBUSI.md](ATRIBUSI.md).
