export type Team = 'kampung' | 'serigala' | 'netral';
export type Mode = 'klasik' | 'jejak';
export type LocationId = 'dermaga' | 'balai' | 'posRonda' | 'pasar';

export const LOCATIONS: LocationId[] = ['dermaga', 'balai', 'posRonda', 'pasar'];
export const LOCATION_NAME: Record<LocationId, string> = {
  dermaga: 'Dermaga',
  balai: 'Balai',
  posRonda: 'Pos Ronda',
  pasar: 'Pasar',
};

export type RoleId =
  | 'warga'
  | 'penerawang'
  | 'penjaga'
  | 'peramu'
  | 'pemburu'
  | 'juruWasiat'
  | 'saksiRonda'
  | 'juruTambat'
  | 'pembacaArus'
  | 'serigalaKawanan'
  | 'serigalaPengendus'
  | 'serigalaPengabur'
  | 'serigalaKabut'
  | 'serigalaPelintas'
  | 'pengelana'
  | 'juruRamal';

export interface RoleDef {
  id: RoleId;
  name: string;
  team: Team;
  /** Hanya boleh di mode Jejak Malam (peran lokasi). */
  jejakOnly: boolean;
  /** Boleh lebih dari satu kartu. */
  repeatable: boolean;
  /** Kalimat pendek di kartu. */
  short: string;
  /** Penjelasan aturan lengkap. */
  rule: string;
}

const R = (d: RoleDef) => d;

export const ROLES: Record<RoleId, RoleDef> = {
  warga: R({
    id: 'warga', name: 'Warga', team: 'kampung', jejakOnly: false, repeatable: true,
    short: 'Tanpa kemampuan malam. Kamu ikut berdebat dan memilih di balai.',
    rule: 'Ikut berdebat dan memilih saat siang. Di Jejak Malam, kamu memilih satu lokasi seperti pemain lain.',
  }),
  penerawang: R({
    id: 'penerawang', name: 'Penerawang', team: 'kampung', jejakOnly: false, repeatable: false,
    short: 'Tiap malam, terawang satu orang: Serigala atau bukan.',
    rule: 'Tiap malam pilih satu pemain hidup lain. Pagi harinya kamu tahu: "Serigala" atau "Bukan Serigala".',
  }),
  penjaga: R({
    id: 'penjaga', name: 'Penjaga', team: 'kampung', jejakOnly: false, repeatable: false,
    short: 'Tiap malam, jaga satu orang dari serangan kawanan.',
    rule: 'Lindungi satu pemain hidup lain dari serangan kawanan. Orang yang sama tidak bisa dijaga dua malam berturut-turut. Malam yang kamu lewati memutus urutan itu.',
  }),
  peramu: R({
    id: 'peramu', name: 'Peramu', team: 'kampung', jejakOnly: false, repeatable: false,
    short: 'Satu ramuan untuk satu malam. Boleh untuk dirimu sendiri.',
    rule: 'Sekali per laga, beri ramuan ke satu pemain hidup (boleh dirimu). Ramuan melindungi dari serangan kawanan malam itu dan tetap habis meski sasaran tidak diserang atau juga dijaga.',
  }),
  pemburu: R({
    id: 'pemburu', name: 'Pemburu', team: 'kampung', jejakOnly: false, repeatable: false,
    short: 'Tandai satu orang. Kalau kamu gugur, dia ikut.',
    rule: 'Selama hidup, kamu boleh memasang atau mengganti satu tanda pada pemain hidup lain (malam atau saat musyawarah). Saat kamu gugur, orang bertanda yang masih hidup ikut gugur. Perlindungan tidak menahan tanda.',
  }),
  juruWasiat: R({
    id: 'juruWasiat', name: 'Juru Wasiat', team: 'kampung', jejakOnly: false, repeatable: false,
    short: 'Tulis wasiat. Dibacakan sekali saat kamu gugur.',
    rule: 'Selama hidup kamu boleh menulis dan mengubah pesan pendek (maksimal 140 huruf). Saat kamu gugur, pesan terakhir dibacakan sekali sebagai kesaksianmu.',
  }),
  saksiRonda: R({
    id: 'saksiRonda', name: 'Saksi Ronda', team: 'kampung', jejakOnly: true, repeatable: false,
    short: 'Di lokasi yang kamu datangi, kamu melihat satu nama.',
    rule: 'Khusus Jejak Malam. Jika kamu pergi ke lokasi umum, pagi harinya kamu tahu satu nama pengunjung lain yang benar-benar hadir di sana (diundi bila banyak). Jika tak ada orang lain, kamu tahu kamu sendirian. Di rumah kamu tidak melihat apa-apa.',
  }),
  juruTambat: R({
    id: 'juruTambat', name: 'Juru Tambat', team: 'kampung', jejakOnly: true, repeatable: false,
    short: 'Hitung berapa orang yang singgah di satu lokasi.',
    rule: 'Khusus Jejak Malam. Tiap malam pilih satu lokasi umum. Pagi harinya kamu tahu berapa orang berbeda yang hadir di sana, termasuk dirimu bila kamu hadir.',
  }),
  pembacaArus: R({
    id: 'pembacaArus', name: 'Pembaca Arus', team: 'kampung', jejakOnly: true, repeatable: false,
    short: 'Sekali per laga, cek apakah jalan dua orang bersilangan.',
    rule: 'Khusus Jejak Malam. Sekali per laga pilih dua pemain hidup lain. Pagi harinya kamu tahu apakah mereka singgah di lokasi umum yang sama malam itu. Rumah tidak dihitung.',
  }),
  serigalaKawanan: R({
    id: 'serigalaKawanan', name: 'Serigala Kawanan', team: 'serigala', jejakOnly: false, repeatable: true,
    short: 'Kenali kawanan. Pilih satu mangsa bersama.',
    rule: 'Kamu mengenal sesama Serigala. Tiap malam semua Serigala hidup memilih satu sasaran. Suara terbanyak tunggal menjadi serangan; seri atau kosong berarti tidak ada serangan.',
  }),
  serigalaPengendus: R({
    id: 'serigalaPengendus', name: 'Serigala Pengendus', team: 'serigala', jejakOnly: false, repeatable: false,
    short: 'Sekali per laga, endus siapa yang memakai kemampuan malam.',
    rule: 'Ikut memilih mangsa kawanan. Sekali per laga pilih satu pemain hidup lain: kamu tahu apakah malam itu ia memakai kemampuan malam khusus. Perjalanan biasa, suara kawanan, tanda Pemburu, wasiat, dan voting tidak dihitung.',
  }),
  serigalaPengabur: R({
    id: 'serigalaPengabur', name: 'Serigala Pengabur', team: 'serigala', jejakOnly: false, repeatable: false,
    short: 'Sekali per laga, kaburkan semua hasil penyelidikan malam itu.',
    rule: 'Ikut memilih mangsa kawanan. Sekali per laga, semua hasil penyelidikan pemain lain malam itu menjadi "Tidak terbaca" (Penerawang, Saksi Ronda, Juru Tambat, Pembaca Arus, Pengendus). Kemampuan mereka tetap terpakai.',
  }),
  serigalaKabut: R({
    id: 'serigalaKabut', name: 'Serigala Kabut', team: 'serigala', jejakOnly: true, repeatable: false,
    short: 'Sekali per laga, tutup jejak pagi dengan kabut.',
    rule: 'Khusus Jejak Malam. Ikut memilih mangsa kawanan. Sekali per laga, pengumuman jejak pagi ditutup kabut. Hasil para penyelidik tetap mengikuti aturan masing-masing.',
  }),
  serigalaPelintas: R({
    id: 'serigalaPelintas', name: 'Serigala Pelintas', team: 'serigala', jejakOnly: true, repeatable: false,
    short: 'Sekali per laga, singgah di dua lokasi dalam satu malam.',
    rule: 'Khusus Jejak Malam. Ikut memilih mangsa kawanan. Sekali per laga kamu boleh menambah lokasi kedua yang berbeda; kunjunganmu tercatat di keduanya. Memilih satu lokasi saja tidak menghabiskan kemampuan ini.',
  }),
  pengelana: R({
    id: 'pengelana', name: 'Pengelana Seberang', team: 'netral', jejakOnly: true, repeatable: false,
    short: 'Bertahan hidup dan singgahi tiga lokasi berbeda.',
    rule: 'Khusus Jejak Malam. Kamu menang pribadi jika masih hidup saat permainan berakhir dan pernah singgah di tiga lokasi umum berbeda.',
  }),
  juruRamal: R({
    id: 'juruRamal', name: 'Juru Ramal Balai', team: 'netral', jejakOnly: false, repeatable: false,
    short: 'Tebak dengan tepat dua orang yang dipilih balai.',
    rule: 'Pada paling banyak dua hari berbeda, sebelum musyawarah, kunci tebakan siapa yang tersingkir lewat voting hari itu. Melewatkan hari tidak menghabiskan kesempatan. Kamu menang jika dua tebakan terkunci dan keduanya tepat. Hari tanpa eliminasi membuat tebakan hari itu salah; korban tanda Pemburu bukan hasil voting.',
  }),
};

export const ROLE_ORDER: RoleId[] = [
  'warga', 'penerawang', 'penjaga', 'peramu', 'pemburu', 'juruWasiat', 'saksiRonda', 'juruTambat', 'pembacaArus',
  'serigalaKawanan', 'serigalaPengendus', 'serigalaPengabur', 'serigalaKabut', 'serigalaPelintas',
  'pengelana', 'juruRamal',
];

export const TEAM_NAME: Record<Team, string> = { kampung: 'Kampung', serigala: 'Serigala', netral: 'Netral' };

export const isWolf = (r: RoleId) => ROLES[r].team === 'serigala';
