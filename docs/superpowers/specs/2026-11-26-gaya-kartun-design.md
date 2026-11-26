# Gaya kartun 1930-an (pendekatan B) — desain

## Niat

Pemilik ingin seluruh tampilan Malam di Seberang (HP, iPad, laptop, TV, panel operator) terasa seperti kartun 2D tahun 1930-an, mengikuti contoh Cuphead yang ia kirim: garis tinta hitam tebal, tokoh "rubber hose" dengan mata pie, latar cat air, kertas krem, butiran film. Semua harus rapi di setiap ukuran layar tanpa bug.

## Sasaran, bukan sasaran, anti-sasaran

- **Sasaran:** 16 tokoh orisinal (satu per kartu), adegan kampung Batanghari digambar ulang bergaya kartun, kulit UI baru (kartu kertas, tombol stiker, judul berpita), kartu judul antar-fase ala film bisu, panel operator bergaya sama, tata letak rapi dari 360 px sampai 1920 px.
- **Bukan sasaran:** mengubah aturan, server, protokol, teks narasi, nama tombol, alur, atau fitur.
- **Anti-sasaran:** meniru tokoh, aset, font, atau musik Cuphead (milik Studio MDHR); HP murah menjadi patah-patah; teks jadi sulit dibaca; uji lama gagal.

## Batasan

- Hanya lapisan tampilan: `styles.css`, `scene/Scene.tsx`, `scene/RoleSymbol.tsx` (ganti isi, nama ekspor tetap), komponen tampilan baru yang murni visual, dan penyesuaian markup tanpa mengubah perilaku. `src/shared` dan `src/server` tidak disentuh.
- Label aksesibel, nama tombol, atribut `data-phase`, dan struktur peran yang dipakai uji tetap sama.
- Semua aset orisinal dan lokal. Font open source: Luckiest Guy (Apache-2.0) untuk judul dan tombol, Nunito (OFL) untuk teks.
- Gerak dekoratif mati pada mode "kurangi gerak", mode ringan, dan preferensi OS.
- Kontras teks minimal 4,5:1 (tinta di atas kertas krem sekitar 15:1).

## Pendekatan

| | Isi | Untung | Rugi |
|---|---|---|---|
| A | Kulit baru + sentuhan tokoh | Paling ringan | Belum terasa "dunia kartun" |
| **B (dipilih pemilik)** | **Gambar ulang total: 16 tokoh, adegan, kartu judul, animasi** | **Paling dekat dengan contoh** | **Pekerjaan terbesar** |
| C | Paket aset open source | Cepat | Gaya campur, lisensi beragam, tidak cocok tema |

## Rancangan

### Sistem visual
- Warna inti spesifikasi tetap, dengan dominasi dibalik: kertas krem `#F4E9CF` menjadi permukaan panel, tinta `#1B1511` untuk garis dan teks, lentera `#E5B86A`, bata `#A45346` dan merah tomat `#C8442F` untuk aksen, nila `#152B43` untuk langit malam.
- Panel: kertas krem, garis tinta 3 px, sudut membulat tidak seragam, bayangan keras 4 px.
- Tombol: "stiker" tebal; saat ditekan turun 3 px dan bayangannya hilang. Tombol utama kuning lentera, bahaya merah tomat.
- Judul: Luckiest Guy, huruf besar, dengan pita merah. Teks biasa: Nunito 16 px ke atas.
- Lapisan film: butiran (tekstur noise yang digeser bertahap), vinyet, dan kedip lembut. Semuanya ditransformasi di GPU dan mati pada kurangi gerak.

### Tokoh (16, orisinal)
Satu kerangka tokoh SVG bersama: kepala, mata pie, mulut, badan biji kacang, lengan dan kaki "selang karet", sarung tangan putih, sepatu bulat. Tiap peran punya kepala (manusia atau serigala), topi, warna, dan properti sendiri:

| Peran | Penanda |
|---|---|
| Warga | peci, sarung |
| Penerawang | sorban, bola kaca |
| Penjaga | perisai, lentera |
| Peramu | botol ramuan berbuih |
| Pemburu | sumpit, topi bulu |
| Juru Wasiat | gulungan surat, pena bulu |
| Saksi Ronda | kentongan, senter |
| Juru Tambat | tali tambat, tiang |
| Pembaca Arus | dayung bergelombang |
| Serigala Kawanan | serigala bertaring, sarung tangan |
| Serigala Pengendus | hidung besar, garis bau |
| Serigala Pengabur | kuas tinta, awan noda |
| Serigala Kabut | jubah kabut |
| Serigala Pelintas | sepatu bot, bayangan ganda |
| Pengelana Seberang | ransel, dayung |
| Juru Ramal | topi bintang, kartu ramal |

Tokoh muncul di muka kartu, rekap akhir, dan aturan kartu. Di bawah 48 px (rekap, chip) tokoh tampil sebatas kepala-bahu supaya tetap terbaca. Punggung kartu tetap identik untuk semua orang (bingkai kartu judul ornamen). Tokoh bergoyang pelan (squash-stretch) saat kartu terbuka.

### Adegan kampung
Komponen dan props sama (`time`, `windows`, `spotlight`, `focusBalai`, `boatDocked`, `fog`), jendela tetap mewakili kursi. Digambar ulang: rumah panggung bergaris tinta dan sedikit miring, awan gembung bergaris, ombak sungai melingkar, bulan dan matahari berwajah, pendayung karet di perahu, lentera dermaga. Rumah "bernapas" pelan (gerak mati saat kurangi gerak).

### Kartu judul antar-fase
Saat fase berganti secara langsung (bukan saat membuka ulang halaman), muncul kartu judul ala film bisu 1,2 detik, berisi judul fase dalam bingkai ornamen, lalu iris membuka. Hanya visual: tidak menunda fase, tidak menangkap sentuhan (pointer-events: none), dan hilang sendiri. Tidak muncul pada kurangi gerak.

### Tata letak responsif (diperbaiki)
- HP 360–430 px: satu kolom, tombol utama di zona ibu jari.
- Tablet 768–1024 px (iPad tegak/rebah): kolom konten maksimal 720 px, adegan lebih tinggi, daftar pilihan dua kolom bila muat.
- Laptop: HP-view di tengah dengan bingkai kertas; panel operator dua kolom.
- TV 1920: tipografi besar, panel narasi kertas.
- Diperiksa otomatis di 360×740, 375×812 (iPhone X), 390×844, 430×932, 768×1024, 1024×768, 1366×768, 1920×1080: tanpa gulir horizontal, tanpa elemen keluar layar, tanpa teks terpotong.

### Panel operator
Gaya yang sama: kartu kertas, pita judul, tombol stiker, kursi sebagai kartu bergambar tokoh kursi kosong atau terisi (tanpa peran sebelum akhir).

## Anggaran kinerja
- Tambahan JS+SVG tokoh dan adegan di bawah 150 KB setelah gzip; font tambahan di bawah 120 KB.
- Animasi hanya `transform`/`opacity`; tidak ada filter blur bergerak di HP.

## Keputusan pembangun (bisa dikoreksi pemilik)
- Panel UI tetap kertas krem di semua fase; hanya adegan yang menjadi malam.
- Tokoh manusia diberi sentuhan pakaian Melayu Jambi (peci, sarung) secara sederhana.
- Fraunces dan Plus Jakarta Sans diganti Luckiest Guy dan Nunito; atribusi diperbarui.

## Urutan kerja
1. Sampel gaya: satu tokoh, satu tombol, satu panel → ditunjukkan ke pemilik.
2. Sistem visual + komponen.
3. 16 tokoh + punggung kartu.
4. Adegan kampung.
5. Kartu judul dan animasi.
6. Panel operator.
7. Uji tampilan di 8 ukuran + seluruh uji lama (Vitest + Playwright) harus tetap lulus.
