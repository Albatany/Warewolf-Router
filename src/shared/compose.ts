import { ROLES, isWolf, type Mode, type RoleId } from './roles';

export const MIN_SEATS = 8;
export const MAX_SEATS = 16;

export interface Package {
  id: string;
  name: string;
  mode: Mode;
  roles: RoleId[];
  /** Preset bernama yang sudah diuji, atau usulan awal untuk uji main. */
  named: boolean;
}

const rep = (r: RoleId, n: number): RoleId[] => Array.from({ length: n }, () => r);

export const PRESETS: Package[] = [
  { id: 'klasik8', name: 'Klasik 8 · Adu Gertak', mode: 'klasik', named: true,
    roles: [...rep('serigalaKawanan', 2), 'penerawang', 'penjaga', ...rep('warga', 4)] },
  { id: 'jejak8', name: 'Jejak 8 · Misteri Dermaga', mode: 'jejak', named: true,
    roles: ['serigalaKawanan', 'serigalaPelintas', 'saksiRonda', 'penjaga', ...rep('warga', 4)] },
  { id: 'jejak10', name: 'Jejak 10 · Dua Saksi', mode: 'jejak', named: true,
    roles: ['serigalaKawanan', 'serigalaPelintas', 'saksiRonda', 'juruTambat', 'penjaga', ...rep('warga', 5)] },
  { id: 'jejak12', name: 'Jejak 12 · Wasiat di Balai', mode: 'jejak', named: true,
    roles: [...rep('serigalaKawanan', 2), 'serigalaPelintas', 'penerawang', 'penjaga', 'saksiRonda', 'juruWasiat', ...rep('warga', 5)] },
];

export const wolfCountFor = (n: number) => (n <= 10 ? 2 : n <= 14 ? 3 : 4);

function fill(roles: RoleId[], n: number): RoleId[] {
  return [...roles, ...rep('warga', Math.max(0, n - roles.length))];
}

/** Paket dasar turunan Klasik: tanpa peran netral. */
export function klasikBase(n: number): Package {
  const specials: RoleId[] = ['penerawang', 'penjaga'];
  if (n >= 10) specials.push('peramu');
  if (n >= 12) specials.push('pemburu');
  if (n >= 14) specials.push('juruWasiat');
  return {
    id: `klasik-dasar-${n}`, name: `Klasik ${n} · Usulan awal`, mode: 'klasik', named: false,
    roles: fill([...rep('serigalaKawanan', wolfCountFor(n)), ...specials], n),
  };
}

/** Paket dasar turunan Jejak: tanpa peran netral. */
export function jejakBase(n: number): Package {
  const w = wolfCountFor(n);
  const specials: RoleId[] = ['saksiRonda', 'penjaga'];
  if (n >= 10) specials.push('juruTambat');
  if (n >= 12) specials.push('pembacaArus');
  if (n >= 14) specials.push('penerawang');
  return {
    id: `jejak-dasar-${n}`, name: `Jejak ${n} · Usulan awal`, mode: 'jejak', named: false,
    roles: fill([...rep('serigalaKawanan', w - 1), 'serigalaPelintas', ...specials], n),
  };
}

/** 2–3 paket valid untuk jumlah kursi; preset bernama didahulukan. */
export function offersFor(n: number): Package[] {
  const out = PRESETS.filter((p) => p.roles.length === n);
  for (const p of [klasikBase(n), jejakBase(n)]) {
    if (!out.some((o) => o.mode === p.mode && sameDeck(o.roles, p.roles))) out.push(p);
  }
  return out.slice(0, 3);
}

export function packageById(id: string): Package | null {
  const p = PRESETS.find((x) => x.id === id);
  if (p) return p;
  const m = /^(klasik|jejak)-dasar-(\d+)$/.exec(id);
  if (!m) return null;
  const n = Number(m[2]);
  if (n < MIN_SEATS || n > MAX_SEATS) return null;
  return m[1] === 'klasik' ? klasikBase(n) : jejakBase(n);
}

/** Preset bernama untuk n kursi bila ada, kalau tidak paket dasar Jejak. */
export function quickStartFor(n: number): Package {
  return PRESETS.find((p) => p.roles.length === n && p.mode === 'jejak') ??
    PRESETS.find((p) => p.roles.length === n) ?? jejakBase(n);
}

export interface Check { errors: string[]; warnings: string[] }

export function countRoles(roles: RoleId[]): Partial<Record<RoleId, number>> {
  const c: Partial<Record<RoleId, number>> = {};
  for (const r of roles) c[r] = (c[r] ?? 0) + 1;
  return c;
}

/** Galat = aturan dilanggar (tidak boleh mulai). Peringatan = belum teruji (boleh mulai). */
export function validateComposition(mode: Mode, roles: RoleId[], seats: number): Check {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (seats < MIN_SEATS || seats > MAX_SEATS) errors.push(`Jumlah kursi harus antara ${MIN_SEATS} dan ${MAX_SEATS}.`);
  if (roles.length !== seats) errors.push(`Jumlah kartu (${roles.length}) harus sama dengan jumlah kursi (${seats}).`);
  const c = countRoles(roles);
  for (const [r, k] of Object.entries(c) as [RoleId, number][]) {
    if (!ROLES[r]) { errors.push(`Kartu tidak dikenal: ${r}.`); continue; }
    if (!ROLES[r].repeatable && k > 1) errors.push(`${ROLES[r].name} hanya boleh satu kartu.`);
    if (mode === 'klasik' && ROLES[r].jejakOnly) errors.push(`${ROLES[r].name} khusus Jejak Malam, tidak bisa dipakai di Klasik.`);
  }
  const wolves = roles.filter(isWolf).length;
  const kampung = roles.filter((r) => ROLES[r]?.team === 'kampung').length;
  const others = roles.length - wolves;
  if (wolves < 1) errors.push('Minimal harus ada satu Serigala.');
  if (kampung < 1) errors.push('Minimal harus ada satu warga kubu Kampung.');
  if (wolves >= 1 && wolves >= others) errors.push('Serigala sudah menyamai jumlah pemain lain sejak awal. Kurangi Serigala.');
  if (errors.length) return { errors, warnings };

  const named = PRESETS.some((p) => p.mode === mode && sameDeck(p.roles, roles));
  const base = [klasikBase(seats), jejakBase(seats)].some((p) => p.mode === mode && sameDeck(p.roles, roles));
  if (!named) warnings.push(base ? 'Usulan awal untuk uji main, belum seimbang teruji.' : 'Komposisi racikan ini belum pernah diuji.');
  if (wolves !== wolfCountFor(seats)) warnings.push(`Panduan untuk ${seats} kursi adalah ${wolfCountFor(seats)} Serigala; sekarang ${wolves}.`);
  if (roles.some((r) => ROLES[r].team === 'netral')) warnings.push('Ada peran netral: kemenangan kubu bisa seri bila hanya netral yang tersisa.');
  return { errors, warnings };
}

export function sameDeck(a: RoleId[], b: RoleId[]) {
  if (a.length !== b.length) return false;
  const x = [...a].sort().join(',');
  return x === [...b].sort().join(',');
}
