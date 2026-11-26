# Panduan router: supaya HP bisa membuka game di laptop

Game ini berjalan di laptop dan dibuka HP lewat Wi-Fi rumah. Internet tidak perlu. Yang perlu hanya satu: **HP dan laptop berada di jaringan lokal yang sama, dan router tidak memisahkan keduanya.**

Nama menu berbeda di tiap merek. Tabel di bawah memakai nama yang paling sering muncul.

## 1. Sambungkan laptop ke router

- **Kabel LAN (disarankan):** colok ke port LAN router (bukan port WAN/Internet).
- **Wi-Fi:** sambungkan laptop ke Wi-Fi yang sama dengan HP. Jangan pakai jaringan "Guest/Tamu".

Cek IP laptop:

| Sistem | Cara |
|---|---|
| Windows | `ipconfig` → "IPv4 Address" pada adaptor Ethernet/Wi-Fi |
| Linux | `ip -4 addr` |
| macOS | Pengaturan Sistem → Jaringan, atau `ipconfig getifaddr en0` |

IP laptop dan IP HP harus satu subnet, misalnya keduanya `192.168.1.x` atau `192.168.100.x`.

## 2. Kunci IP laptop (reservasi DHCP)

Supaya QR tidak berubah setiap kali main, beri laptop alamat tetap dari router.

| Merek / jenis | Biasanya di menu |
|---|---|
| TP-Link | Advanced → Network → DHCP Server → Address Reservation |
| Huawei / ZTE ONT (mis. IndiHome) | Advanced → LAN → DHCP Static IP (Huawei) atau Local Network → LAN → DHCP Binding (ZTE) |
| Tenda | Advanced → DHCP Reservation / Static IP |
| Xiaomi / Redmi | Settings → Network settings → DHCP static IP assignment |
| ASUS | LAN → DHCP Server → Manually Assigned IP |
| MikroTik | IP → DHCP Server → Leases → Make Static |
| Netgear / Linksys | LAN Setup → Address Reservation / DHCP Reservation |

Isi MAC adaptor laptop dan IP yang diinginkan, simpan, lalu sambungkan ulang laptop. Cara membatalkan: hapus entri itu.

## 3. Matikan isolasi antar-perangkat (hanya untuk Wi-Fi game)

Kalau isolasi aktif, HP bisa internetan tetapi tidak bisa membuka alamat laptop.

| Nama yang sering dipakai | Ada di |
|---|---|
| AP Isolation, Client Isolation, Wireless Isolation | Pengaturan Wi-Fi lanjutan |
| SSID Isolation, Station Isolation | Pengaturan per SSID |
| Guest Network / Jaringan Tamu | Hindari untuk game; jaringan tamu memang dipisahkan |

Beberapa firmware ISP tidak menampilkan menu ini. Kalau begitu, coba langkah 4.

## 4. Kalau router ISP (ONT) memisahkan port kabel dari Wi-Fi

Pada sebagian ONT (misalnya versi ISP Huawei/ZTE), port LAN diikat ke layanan lain, dimatikan, atau dipisahkan dari Wi-Fi. Tandanya:
- laptop di port itu tidak mendapat IP otomatis, atau
- HP bisa membuka dashboard router, tetapi tidak bisa membuka alamat laptop.

Solusinya: **sambungkan laptop ke Wi-Fi yang sama dengan HP.** Kabel boleh tetap terpasang. `Mulai-Game` otomatis memakai alamat Wi-Fi bila laptop tersambung lewat keduanya. Pastikan balasan ke HP keluar lewat Wi-Fi:

| Sistem | Cara |
|---|---|
| Linux (NetworkManager) | `nmcli connection modify "<profil kabel>" ipv4.route-metric 900` lalu sambung ulang. Launcher memperingatkan bila rute masih salah. |
| Windows | Paling mudah: cabut kabel LAN saat bermain. Atau naikkan "Interface metric" adaptor Ethernet (Properti IPv4 → Advanced). |
| macOS | Pengaturan Jaringan → urutan layanan: taruh Wi-Fi di atas Ethernet, atau cabut kabel. |

Kalau Wi-Fi router juga mengisolasi antar-perangkat dan menunya tidak tersedia, laptop bisa memancarkan hotspot sendiri (Windows: Mobile hotspot; Linux: `nmcli device wifi hotspot`), lalu HP tersambung langsung ke laptop.

## 5. Izinkan port game di firewall laptop

| Sistem | Langkah |
|---|---|
| Windows | Jalankan `Izinkan-Firewall.cmd` (minta hak admin). Pastikan profil jaringan "Private", bukan "Public". |
| macOS | Saat diminta "Izinkan koneksi masuk" untuk Node, pilih Izinkan. |
| Linux (ufw aktif) | `sudo ufw allow from 192.168.0.0/16 to any port 3210 proto tcp` (sesuaikan subnet) |

## 6. Siapkan HP

- Matikan **data seluler**. Di iPhone matikan juga **Bantuan Wi-Fi** (Pengaturan → Seluler, paling bawah). Di Android matikan "beralih ke data seluler" / "Adaptive Wi-Fi" bila ada.
- Abaikan peringatan "Tidak ada koneksi internet". Game tetap jalan.
- Buka alamat dari launcher di Chrome/Safari, misalnya `http://192.168.1.20:3210`. Pakai `http://`, bukan `https://`.

## 7. Diagnosa cepat

| Gejala | Kemungkinan | Coba |
|---|---|---|
| Halaman tidak terbuka sama sekali | HP memakai data seluler, isolasi Wi-Fi, port LAN terpisah, atau firewall | Langkah 6, 3, 4, 5 berurutan |
| HP bisa membuka dashboard router, tapi tidak bisa membuka game | Port kabel laptop dipisahkan dari Wi-Fi | Langkah 4: laptop ikut Wi-Fi |
| Dashboard router (mis. `192.168.1.1`) terbuka di HP, game tidak | Isolasi atau firewall laptop | Langkah 3 dan 5 |
| Dulu bisa, sekarang tidak | IP laptop berubah | Langkah 2, lalu jalankan ulang Mulai-Game |
| Halaman terbuka tapi "Belum ada meja" | Frontman belum membuka meja | Buat meja di panel operator |
| Port 3210 sibuk | Program lain memakai port | `Mulai-Game --port 3220` |

Captive portal (halaman sambutan otomatis saat tersambung Wi-Fi) bersifat opsional. Banyak router rumah tidak punya fiturnya, dan game tidak membutuhkannya. Kalau router Anda punya, arahkan hanya SSID game ke `http://IP-LAPTOP:3210/sambut`.
