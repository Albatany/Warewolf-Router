// Mesin aturan murni. Tidak menyentuh jaringan, disk, atau jam asli:
// waktu dan angka acak selalu datang dari `ctx`.
import { LOCATIONS, LOCATION_NAME, ROLES, isWolf, type LocationId, type Mode, type RoleId } from './roles';

export type Seat = number;

export interface Rng { int(n: number): number }
export interface Ctx { now: number; rng: Rng; id: () => string }

export interface Timers { night: number; discuss: number; vote: number; defense: number; revote: number; predict: number }
export const DEFAULT_TIMERS: Timers = { night: 45, discuss: 120, vote: 35, defense: 30, revote: 25, predict: 12 };
export const TIMER_LIMITS: Record<keyof Timers, [number, number]> = {
  night: [15, 300], discuss: [30, 900], vote: [15, 180], defense: [10, 180], revote: [10, 180], predict: [8, 60],
};
/** Durasi fase transisi (detik). Sama untuk semua orang. */
export const FIXED = { deal: 90, senja: 5, fajar: 9, seri: 6, putusan: 9 };

export type Phase =
  | 'deal' | 'senja' | 'malam' | 'fajar' | 'ramalan' | 'musyawarah'
  | 'voting' | 'seri' | 'pembelaan' | 'votingUlang' | 'putusan' | 'akhir';

export interface NightChoice {
  loc?: LocationId | null;
  loc2?: LocationId | null;
  target?: Seat | null;
  pair?: [Seat, Seat] | null;
  place?: LocationId | null;
  use?: boolean;
  wolf?: Seat | null;
  lantern?: boolean;
}

export type Cause = 'serangan' | 'voting' | 'pemburu';
export interface Death { round: number; when: 'malam' | 'siang'; cause: Cause }
export interface Ballot { choice: Seat | 'abstain'; receipt: string }
export interface Prediction { day: number; target: Seat; correct: boolean | null }
export interface PrivateMsg { round: number; kind: string; text: string }
export interface Count { seat: Seat; n: number }

export type Announcement =
  | { kind: 'dawn'; round: number; victims: Seat[]; trail: null | { hidden: true } | { loc: LocationId; count: number }; wills: { seat: Seat; text: string }[] }
  | { kind: 'tie'; round: number; counts: Count[]; abstain: number; tie: Seat[] }
  | { kind: 'verdict'; round: number; revote: boolean; counts: Count[]; abstain: number; result: 'eliminated' | 'tie' | 'none';
      eliminated: Seat | null; also: Seat[]; wills: { seat: Seat; text: string }[] };

export type Winner = 'kampung' | 'serigala' | 'seri' | 'dibatalkan';
export interface Highlight { round: number; text: string }
export interface Outcome {
  winner: Winner;
  reason: string;
  missions: { seat: Seat; role: RoleId; success: boolean; note: string }[];
  highlights: Highlight[];
}

export type LogEntry =
  | { kind: 'night'; round: number; attack: Seat | null; protectedBy: { seat: Seat; role: RoleId; target: Seat }[];
      deaths: Seat[]; locs: Record<Seat, LocationId[]>; trail: { loc: LocationId; count: number; hidden: boolean } | null;
      results: { seat: Seat; kind: string; text: string; blurred: boolean; aboutWolf?: Seat }[]; used: { seat: Seat; what: string }[] }
  | { kind: 'day'; round: number; first: Count[]; firstAbstain: number; second: Count[] | null; secondAbstain: number;
      eliminated: Seat | null; also: Seat[] }
  | { kind: 'predict'; round: number; seat: Seat; target: Seat }
  | { kind: 'will'; round: number; seat: Seat; text: string };

export interface MatchState {
  id: string;
  mode: Mode;
  seats: Seat[];
  nick: Record<Seat, string>;
  role: Record<Seat, RoleId>;
  alive: Record<Seat, boolean>;
  death: Record<Seat, Death>;
  timers: Timers;
  phase: Phase;
  phaseSeq: number;
  phaseId: string;
  round: number;
  deadline: number | null;
  remaining: number | null;
  paused: boolean;
  acks: Seat[];
  night: Record<Seat, NightChoice>;
  used: Record<Seat, string[]>;
  guardLast: Seat | null;
  mark: Seat | null;
  will: string;
  willRead: boolean;
  visited: Record<Seat, LocationId[]>;
  predictions: Prediction[];
  ballots: Record<Seat, Ballot>;
  voteKind: 'awal' | 'ulang';
  candidates: Seat[] | null;
  firstTally: { counts: Count[]; abstain: number } | null;
  announce: Announcement | null;
  inbox: Record<Seat, PrivateMsg[]>;
  log: LogEntry[];
  outcome: Outcome | null;
  startedAt: number;
}

export type MatchCmd =
  | { t: 'timeout'; phaseId: string }
  | { t: 'ack'; seat: Seat }
  | { t: 'night'; seat: Seat; phaseId: string; choice: NightChoice }
  | { t: 'mark'; seat: Seat; target: Seat | null }
  | { t: 'will'; seat: Seat; text: string }
  | { t: 'predict'; seat: Seat; phaseId: string; target: Seat }
  | { t: 'vote'; seat: Seat; phaseId: string; choice: Seat | 'abstain' }
  | { t: 'skip' }
  | { t: 'pause' }
  | { t: 'resume' }
  | { t: 'abort' };

export interface Result { m: MatchState; error?: string; receipt?: string; changed: boolean }

export const WILL_MAX = 140;

// ---------- pembantu ----------

export function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const used = (m: MatchState, s: Seat, what: string) => m.used[s]?.includes(what) ?? false;
const consume = (m: MatchState, s: Seat, what: string) => { (m.used[s] ??= []).push(what); };
const aliveSeats = (m: MatchState) => m.seats.filter((s) => m.alive[s]);
const seatOf = (m: MatchState, r: RoleId) => m.seats.find((s) => m.role[s] === r) ?? null;
export const roleOf = (m: MatchState, s: Seat) => m.role[s];
const nm = (m: MatchState, s: Seat) => m.nick[s] ?? `Kursi ${s}`;
const isLoc = (x: unknown): x is LocationId => typeof x === 'string' && (LOCATIONS as string[]).includes(x);

export function phaseDuration(m: MatchState, p: Phase): number | null {
  switch (p) {
    case 'deal': return FIXED.deal;
    case 'senja': return FIXED.senja;
    case 'malam': return m.timers.night;
    case 'fajar': return FIXED.fajar;
    case 'ramalan': return m.timers.predict;
    case 'musyawarah': return m.timers.discuss;
    case 'voting': return m.timers.vote;
    case 'seri': return FIXED.seri;
    case 'pembelaan': return m.timers.defense;
    case 'votingUlang': return m.timers.revote;
    case 'putusan': return FIXED.putusan;
    case 'akhir': return null;
  }
}

function enter(m: MatchState, p: Phase, ctx: Ctx) {
  m.phase = p;
  m.phaseSeq += 1;
  m.phaseId = `${m.id}:${m.phaseSeq}`;
  const d = phaseDuration(m, p);
  m.deadline = d == null ? null : ctx.now + d * 1000;
  m.remaining = null;
}

// ---------- mulai ----------

export interface StartInput { seats: Seat[]; nick: Record<Seat, string>; deck: RoleId[]; mode: Mode; timers: Timers }

export function startMatch(inp: StartInput, ctx: Ctx): MatchState {
  if (inp.deck.length !== inp.seats.length) throw new Error('deck/seat mismatch');
  const dealt = shuffle(inp.deck, ctx.rng);
  const role: Record<Seat, RoleId> = {};
  const alive: Record<Seat, boolean> = {};
  inp.seats.forEach((s, i) => { role[s] = dealt[i]; alive[s] = true; });
  const m: MatchState = {
    id: ctx.id(), mode: inp.mode, seats: [...inp.seats], nick: { ...inp.nick }, role, alive, death: {},
    timers: { ...inp.timers }, phase: 'deal', phaseSeq: 0, phaseId: '', round: 1, deadline: null, remaining: null,
    paused: false, acks: [], night: {}, used: {}, guardLast: null, mark: null, will: '', willRead: false,
    visited: {}, predictions: [], ballots: {}, voteKind: 'awal', candidates: null, firstTally: null,
    announce: null, inbox: {}, log: [], outcome: null, startedAt: ctx.now,
  };
  enter(m, 'deal', ctx);
  return m;
}

// ---------- validasi aksi malam ----------

/** Menggabungkan pilihan baru dan memeriksa hak peran. Mengembalikan galat atau null. */
function validateNight(m: MatchState, s: Seat, c: NightChoice): string | null {
  const r = m.role[s];
  const A = (x: unknown) => typeof x === 'number' && m.seats.includes(x) && m.alive[x];
  const jejak = m.mode === 'jejak';
  for (const k of Object.keys(c)) {
    if (!['loc', 'loc2', 'target', 'pair', 'place', 'use', 'wolf', 'lantern'].includes(k)) return 'Pilihan tidak dikenal.';
  }
  if (c.loc !== undefined && c.loc !== null) {
    if (!jejak) return 'Mode Klasik tidak memakai lokasi.';
    if (!isLoc(c.loc)) return 'Lokasi tidak dikenal.';
  }
  if (c.loc2 !== undefined && c.loc2 !== null) {
    if (r !== 'serigalaPelintas') return 'Kamu tidak bisa singgah di dua tempat.';
    if (used(m, s, 'lintas')) return 'Kemampuan ini sudah terpakai.';
    if (!isLoc(c.loc2)) return 'Lokasi tidak dikenal.';
  }
  if (c.wolf !== undefined && c.wolf !== null) {
    if (!isWolf(r)) return 'Hanya Serigala yang ikut memilih mangsa.';
    if (!A(c.wolf) || isWolf(m.role[c.wolf])) return 'Sasaran kawanan harus warga hidup yang bukan Serigala.';
  }
  if (c.target !== undefined && c.target !== null) {
    if (!A(c.target)) return 'Sasaran harus pemain yang masih hidup.';
    if (r === 'penerawang' || r === 'serigalaPengendus') {
      if (c.target === s) return 'Pilih orang lain.';
      if (r === 'serigalaPengendus' && used(m, s, 'endus')) return 'Kemampuan ini sudah terpakai.';
    } else if (r === 'penjaga') {
      if (c.target === s) return 'Penjaga tidak bisa menjaga dirinya sendiri.';
      if (c.target === m.guardLast) return 'Orang ini sudah kamu jaga semalam. Pilih yang lain.';
    } else if (r === 'peramu') {
      if (used(m, s, 'ramuan')) return 'Ramuanmu sudah habis.';
    } else return 'Peranmu tidak memilih sasaran malam.';
  }
  if (c.pair !== undefined && c.pair !== null) {
    if (r !== 'pembacaArus') return 'Peranmu tidak membaca arus.';
    if (!jejak) return 'Khusus Jejak Malam.';
    if (used(m, s, 'arus')) return 'Kemampuan ini sudah terpakai.';
    const [a, b] = c.pair;
    if (!Array.isArray(c.pair) || c.pair.length !== 2 || !A(a) || !A(b) || a === b || a === s || b === s) return 'Pilih dua pemain hidup lain yang berbeda.';
  }
  if (c.place !== undefined && c.place !== null) {
    if (r !== 'juruTambat') return 'Peranmu tidak menghitung lokasi.';
    if (!isLoc(c.place)) return 'Lokasi tidak dikenal.';
  }
  if (c.use !== undefined) {
    if (typeof c.use !== 'boolean') return 'Pilihan tidak sah.';
    const key = r === 'serigalaPengabur' ? 'kabur' : r === 'serigalaKabut' ? 'kabut' : null;
    if (!key) return 'Peranmu tidak punya kemampuan ini.';
    if (key === 'kabut' && !jejak) return 'Khusus Jejak Malam.';
    if (c.use && used(m, s, key)) return 'Kemampuan ini sudah terpakai.';
  }
  if (c.lantern !== undefined && typeof c.lantern !== 'boolean') return 'Pilihan tidak sah.';
  return null;
}

// ---------- resolusi malam ----------

function kill(m: MatchState, s: Seat, cause: Cause, when: 'malam' | 'siang', out: Seat[]) {
  if (!m.alive[s]) return; // satu peristiwa gugur per kursi
  m.alive[s] = false;
  m.death[s] = { round: m.round, when, cause };
  out.push(s);
  if (m.role[s] === 'pemburu' && m.mark != null && m.alive[m.mark]) kill(m, m.mark, 'pemburu', when, out);
}

function readWills(m: MatchState, dead: Seat[]): { seat: Seat; text: string }[] {
  const out: { seat: Seat; text: string }[] = [];
  for (const s of dead) {
    if (m.role[s] !== 'juruWasiat' || m.willRead) continue;
    m.willRead = true;
    const text = m.will.trim();
    if (text) {
      out.push({ seat: s, text });
      m.log.push({ kind: 'will', round: m.round, seat: s, text });
    }
  }
  return out;
}

export function resolveNight(m: MatchState, ctx: Ctx) {
  const A = aliveSeats(m);
  const inA = (x: unknown): x is Seat => typeof x === 'number' && A.includes(x);
  const ch = (s: Seat): NightChoice => m.night[s] ?? {};
  const jejak = m.mode === 'jejak';
  const special = new Set<Seat>();
  const usedNow: { seat: Seat; what: string }[] = [];
  const spend = (s: Seat, what: string) => { consume(m, s, what); usedNow.push({ seat: s, what }); };

  // 1. Perjalanan (dipisah dari aksi).
  const locs: Record<Seat, LocationId[]> = {};
  if (jejak) {
    for (const s of A) {
      const l = isLoc(ch(s).loc) ? ch(s).loc as LocationId : null;
      locs[s] = l ? [l] : [];
      const l2 = ch(s).loc2;
      if (m.role[s] === 'serigalaPelintas' && l && isLoc(l2) && l2 !== l && !used(m, s, 'lintas')) {
        locs[s].push(l2);
        spend(s, 'lintas');
        special.add(s);
      }
    }
  }

  // 2. Suara kawanan.
  const tally = new Map<Seat, number>();
  for (const w of A.filter((s) => isWolf(m.role[s]))) {
    const t = ch(w).wolf;
    if (inA(t) && !isWolf(m.role[t])) tally.set(t, (tally.get(t) ?? 0) + 1);
  }
  let attack: Seat | null = null;
  if (tally.size) {
    const max = Math.max(...tally.values());
    const top = [...tally].filter(([, n]) => n === max).map(([s]) => s);
    if (top.length === 1) attack = top[0];
  }

  // 3. Perlindungan.
  const protectedBy: { seat: Seat; role: RoleId; target: Seat }[] = [];
  const g = seatOf(m, 'penjaga');
  let nextGuard: Seat | null = null;
  if (g != null && inA(g)) {
    const t = ch(g).target;
    if (inA(t) && t !== g && t !== m.guardLast) {
      protectedBy.push({ seat: g, role: 'penjaga', target: t });
      nextGuard = t;
      special.add(g);
    }
  }
  const q = seatOf(m, 'peramu');
  if (q != null && inA(q) && !used(m, q, 'ramuan')) {
    const t = ch(q).target;
    if (inA(t)) {
      protectedBy.push({ seat: q, role: 'peramu', target: t });
      spend(q, 'ramuan');
      special.add(q);
    }
  }

  // 4. Penyelidikan (dihitung dari keadaan saat kunci).
  const results: { seat: Seat; kind: string; text: string; blurred: boolean; aboutWolf?: Seat }[] = [];
  const pen = seatOf(m, 'penerawang');
  if (pen != null && inA(pen)) {
    const t = ch(pen).target;
    if (inA(t) && t !== pen) {
      special.add(pen);
      const w = isWolf(m.role[t]);
      results.push({ seat: pen, kind: 'penerawang', text: `${nm(m, t)}: ${w ? 'Serigala' : 'Bukan Serigala'}.`, blurred: false, aboutWolf: w ? t : undefined });
    }
  }
  const saksi = seatOf(m, 'saksiRonda');
  if (jejak && saksi != null && inA(saksi) && locs[saksi]?.length) {
    special.add(saksi);
    const L = locs[saksi][0];
    const others = A.filter((x) => x !== saksi && locs[x]?.includes(L));
    if (!others.length) {
      results.push({ seat: saksi, kind: 'saksi', text: `Di ${LOCATION_NAME[L]} kamu sendirian. Tak ada orang lain yang kamu lihat.`, blurred: false });
    } else {
      const seen = others[ctx.rng.int(others.length)];
      results.push({ seat: saksi, kind: 'saksi', text: `Di ${LOCATION_NAME[L]} kamu melihat ${nm(m, seen)}.`, blurred: false, aboutWolf: isWolf(m.role[seen]) ? seen : undefined });
    }
  }
  const tam = seatOf(m, 'juruTambat');
  if (jejak && tam != null && inA(tam) && isLoc(ch(tam).place)) {
    special.add(tam);
    const P = ch(tam).place as LocationId;
    const n = A.filter((x) => locs[x]?.includes(P)).length;
    results.push({ seat: tam, kind: 'tambat', text: `${LOCATION_NAME[P]} disinggahi ${n} orang.`, blurred: false });
  }
  const arus = seatOf(m, 'pembacaArus');
  if (jejak && arus != null && inA(arus) && !used(m, arus, 'arus')) {
    const p = ch(arus).pair;
    if (p && inA(p[0]) && inA(p[1]) && p[0] !== p[1] && p[0] !== arus && p[1] !== arus) {
      special.add(arus);
      spend(arus, 'arus');
      const meet = (locs[p[0]] ?? []).some((l) => locs[p[1]]?.includes(l));
      results.push({ seat: arus, kind: 'arus', text: meet
        ? `Jalan ${nm(m, p[0])} dan ${nm(m, p[1])} bersilangan semalam.`
        : `Jalan ${nm(m, p[0])} dan ${nm(m, p[1])} tidak bersilangan semalam.`, blurred: false });
    }
  }
  let blur = false;
  const kab = seatOf(m, 'serigalaPengabur');
  if (kab != null && inA(kab) && ch(kab).use && !used(m, kab, 'kabur')) {
    spend(kab, 'kabur');
    special.add(kab);
    blur = true;
  }
  let fog = false;
  const kbt = seatOf(m, 'serigalaKabut');
  if (jejak && kbt != null && inA(kbt) && ch(kbt).use && !used(m, kbt, 'kabut')) {
    spend(kbt, 'kabut');
    special.add(kbt);
    fog = true;
  }
  const endus = seatOf(m, 'serigalaPengendus');
  let endusTarget: Seat | null = null;
  if (endus != null && inA(endus) && !used(m, endus, 'endus')) {
    const t = ch(endus).target;
    if (inA(t) && t !== endus) {
      spend(endus, 'endus');
      special.add(endus);
      endusTarget = t;
    }
  }
  if (endus != null && endusTarget != null) {
    results.push({ seat: endus, kind: 'endus', text: special.has(endusTarget)
      ? `${nm(m, endusTarget)} memakai kemampuan malam.`
      : `${nm(m, endusTarget)} tidak memakai kemampuan malam.`, blurred: false });
  }
  if (blur) for (const r of results) if (r.seat !== kab) { r.blurred = true; r.text = 'Tidak terbaca.'; delete r.aboutWolf; }

  // 5. Kematian dan efek berantai.
  const deaths: Seat[] = [];
  if (attack != null && !protectedBy.some((p) => p.target === attack)) kill(m, attack, 'serangan', 'malam', deaths);
  const wills = readWills(m, deaths);

  // 6. Hasil pribadi hanya untuk pemilik yang masih hidup.
  for (const r of results) {
    if (m.alive[r.seat]) (m.inbox[r.seat] ??= []).push({ round: m.round, kind: r.kind, text: r.text });
  }

  // 7. Jejak umum (diundi sekali, disimpan).
  let trail: { loc: LocationId; count: number; hidden: boolean } | null = null;
  if (jejak) {
    const L = LOCATIONS[ctx.rng.int(LOCATIONS.length)];
    trail = { loc: L, count: A.filter((x) => locs[x]?.includes(L)).length, hidden: fog };
    for (const s of A) {
      const v = (m.visited[s] ??= []);
      for (const l of locs[s] ?? []) if (!v.includes(l)) v.push(l);
    }
  }

  m.guardLast = nextGuard;
  m.night = {};
  const victims = [...deaths].sort((a, b) => a - b);
  m.log.push({ kind: 'night', round: m.round, attack, protectedBy, deaths: victims, locs, trail, results, used: usedNow });
  m.announce = {
    kind: 'dawn', round: m.round, victims,
    trail: trail ? (trail.hidden ? { hidden: true } : { loc: trail.loc, count: trail.count }) : null,
    wills,
  };
}

// ---------- voting ----------

function countBallots(m: MatchState): { counts: Count[]; abstain: number } {
  const A = aliveSeats(m);
  const map = new Map<Seat, number>();
  let abstain = 0;
  for (const s of A) {
    const c = m.ballots[s]?.choice;
    const ok = typeof c === 'number' && c !== s && m.alive[c] && (!m.candidates || m.candidates.includes(c));
    if (ok) map.set(c as Seat, (map.get(c as Seat) ?? 0) + 1);
    else abstain++;
  }
  const counts = [...map].map(([seat, n]) => ({ seat, n })).sort((a, b) => a.seat - b.seat);
  return { counts, abstain };
}

function closeVote(m: MatchState, ctx: Ctx) {
  const { counts, abstain } = countBallots(m);
  m.ballots = {}; // suara individu tidak disimpan setelah dihitung
  const revote = m.voteKind === 'ulang';
  const max = counts.length ? Math.max(...counts.map((c) => c.n)) : 0;
  const top = counts.filter((c) => c.n === max).map((c) => c.seat);
  if (!revote && top.length > 1) {
    m.firstTally = { counts, abstain };
    m.candidates = top;
    m.announce = { kind: 'tie', round: m.round, counts, abstain, tie: top };
    enter(m, 'seri', ctx);
    return;
  }
  let eliminated: Seat | null = null;
  const also: Seat[] = [];
  let wills: { seat: Seat; text: string }[] = [];
  let result: 'eliminated' | 'tie' | 'none' = 'none';
  if (top.length === 1) {
    eliminated = top[0];
    result = 'eliminated';
    const out: Seat[] = [];
    kill(m, eliminated, 'voting', 'siang', out);
    also.push(...out.filter((s) => s !== eliminated).sort((a, b) => a - b));
    wills = readWills(m, out);
  } else if (top.length > 1) result = 'tie';
  for (const p of m.predictions) if (p.day === m.round && p.correct === null) p.correct = eliminated === p.target;
  const first = revote ? m.firstTally! : { counts, abstain };
  m.log.push({ kind: 'day', round: m.round, first: first.counts, firstAbstain: first.abstain,
    second: revote ? counts : null, secondAbstain: revote ? abstain : 0, eliminated, also });
  m.announce = { kind: 'verdict', round: m.round, revote, counts, abstain, result, eliminated, also, wills };
  m.candidates = null;
  m.firstTally = null;
  checkWin(m);
  enter(m, 'putusan', ctx);
}

// ---------- kemenangan ----------

export function winnerOf(m: MatchState): Winner | null {
  const A = aliveSeats(m);
  const wolves = A.filter((s) => isWolf(m.role[s])).length;
  const kampung = A.filter((s) => ROLES[m.role[s]].team === 'kampung').length;
  const others = A.length - wolves;
  if (wolves === 0 && kampung > 0) return 'kampung';
  if (wolves >= 1 && wolves >= others) return 'serigala';
  if (wolves === 0 && kampung === 0) return 'seri';
  return null;
}

const REASON: Record<Winner, string> = {
  kampung: 'Tak ada lagi Serigala di kampung.',
  serigala: 'Jumlah Serigala kini menyamai atau melebihi warga yang tersisa.',
  seri: 'Tak ada warga Kampung maupun Serigala yang tersisa.',
  dibatalkan: 'Pertandingan dihentikan oleh Frontman.',
};

function finish(m: MatchState, w: Winner) {
  const missions: Outcome['missions'] = [];
  for (const s of m.seats) {
    const r = m.role[s];
    if (r === 'pengelana') {
      const n = m.visited[s]?.length ?? 0;
      const ok = w !== 'dibatalkan' && m.alive[s] && n >= 3;
      missions.push({ seat: s, role: r, success: ok, note: `${m.alive[s] ? 'Hidup' : 'Gugur'}, singgah di ${n} lokasi berbeda.` });
    }
    if (r === 'juruRamal') {
      const ok = w !== 'dibatalkan' && m.predictions.length === 2 && m.predictions.every((p) => p.correct === true);
      const tepat = m.predictions.filter((p) => p.correct === true).length;
      missions.push({ seat: s, role: r, success: ok, note: `${m.predictions.length} tebakan terkunci, ${tepat} tepat.` });
    }
  }
  m.outcome = { winner: w, reason: REASON[w], missions, highlights: highlights(m) };
}

function checkWin(m: MatchState) {
  if (m.outcome) return;
  const w = winnerOf(m);
  if (w) finish(m, w);
}

// ---------- replay ----------

export function highlights(m: MatchState): Highlight[] {
  const cand: { round: number; score: number; text: string; order: number; kind: string }[] = [];
  let order = 0;
  const R = (s: Seat) => ROLES[m.role[s]].name;
  for (const e of m.log) {
    order++;
    if (e.kind === 'night') {
      const saved = e.attack != null && e.protectedBy.some((p) => p.target === e.attack);
      if (saved) {
        const by = e.protectedBy.filter((p) => p.target === e.attack).map((p) => `${nm(m, p.seat)} (${ROLES[p.role].name})`).join(' dan ');
        cand.push({ round: e.round, order, kind: 'saved', score: 10, text: `Malam ke-${e.round}, kawanan mendatangi ${nm(m, e.attack!)}. ${by} sudah lebih dulu berjaga, jadi semua selamat.` });
      }
      for (const [s, ls] of Object.entries(e.locs)) {
        if (ls.length === 2) {
          cand.push({ round: e.round, order, kind: 'alibi', score: 8, text: `Malam ke-${e.round}, ${nm(m, Number(s))} (${R(Number(s))}) tercatat di ${LOCATION_NAME[ls[0]]} dan ${LOCATION_NAME[ls[1]]} sekaligus. Alibinya di dua tempat itu sama-sama benar.` });
        }
      }
      for (const r of e.results) {
        if (r.aboutWolf != null) cand.push({ round: e.round, order, kind: 'found', score: 7, text: `Malam ke-${e.round}, ${nm(m, r.seat)} (${R(r.seat)}) menemukan jejak ${nm(m, r.aboutWolf)}, yang ternyata Serigala.` });
        if (r.blurred && r.kind) cand.push({ round: e.round, order, kind: 'blur', score: 5, text: `Malam ke-${e.round}, hasil ${nm(m, r.seat)} (${R(r.seat)}) dikaburkan menjadi "Tidak terbaca".` });
      }
      if (e.trail?.hidden) cand.push({ round: e.round, order, kind: 'fog', score: 4, text: `Pagi ke-${e.round}, kabut menutup jejak di ${LOCATION_NAME[e.trail.loc]}. Sebenarnya ada ${e.trail.count} orang di sana.` });
      for (const d of e.deaths) if (m.death[d]?.cause === 'pemburu') cand.push({ round: e.round, order, kind: 'hunter', score: 9, text: `Malam ke-${e.round}, Pemburu ${nm(m, seatOf(m, 'pemburu')!)} gugur dan membawa ${nm(m, d)} (${R(d)}) bersamanya.` });
    }
    if (e.kind === 'day') {
      if (e.eliminated != null) {
        const w = isWolf(m.role[e.eliminated]);
        cand.push({ round: e.round, order, kind: 'vote', score: w ? 6 : 5, text: w
          ? `Hari ke-${e.round}, balai menyingkirkan ${nm(m, e.eliminated)}, dan dia memang Serigala.`
          : `Hari ke-${e.round}, balai menyingkirkan ${nm(m, e.eliminated)}, padahal dia ${R(e.eliminated)}.` });
        for (const a of e.also) cand.push({ round: e.round, order, kind: 'hunter', score: 9, text: `Hari ke-${e.round}, Pemburu ${nm(m, e.eliminated)} membawa ${nm(m, a)} (${R(a)}) bersamanya.` });
      } else if (e.second) {
        cand.push({ round: e.round, order, kind: 'tie', score: 4, text: `Hari ke-${e.round}, suara balai terbelah dua kali. Tak ada yang disingkirkan.` });
      }
    }
    if (e.kind === 'will') cand.push({ round: e.round, order, kind: 'will', score: 6, text: `Wasiat ${nm(m, e.seat)} dibacakan: "${e.text}"` });
  }
  // Utamakan peristiwa yang beragam: satu per jenis dulu, baru sisanya.
  const ranked = cand.sort((a, b) => b.score - a.score || a.order - b.order);
  const seen = new Set<string>();
  const pick = ranked.filter((c) => !seen.has(c.kind) && seen.add(c.kind)).slice(0, 3);
  for (const c of ranked) if (pick.length < 3 && !pick.includes(c)) pick.push(c);
  return pick.sort((a, b) => a.order - b.order).map(({ round, text }) => ({ round, text }));
}

// ---------- perintah ----------

export function applyMatch(prev: MatchState, cmd: MatchCmd, ctx: Ctx): Result {
  const m = structuredClone(prev);
  const fail = (error: string): Result => ({ m: prev, error, changed: false });
  const ok = (receipt?: string): Result => ({ m, receipt, changed: true });
  const ended = m.phase === 'akhir';

  switch (cmd.t) {
    case 'pause':
      if (ended || m.paused) return fail('Tidak bisa dijeda sekarang.');
      m.paused = true;
      m.remaining = m.deadline == null ? null : Math.max(0, m.deadline - ctx.now);
      m.deadline = null;
      return ok();
    case 'resume':
      if (!m.paused) return fail('Pertandingan tidak sedang dijeda.');
      m.paused = false;
      m.deadline = m.remaining == null ? null : ctx.now + m.remaining;
      m.remaining = null;
      return ok();
    case 'abort':
      if (ended) return fail('Pertandingan sudah selesai.');
      m.paused = false;
      finish(m, 'dibatalkan');
      enter(m, 'akhir', ctx);
      return ok();
  }

  if (ended) return fail('Pertandingan sudah selesai.');
  if (m.paused) return fail('Permainan sedang dijeda.');

  const isPlayer = (s: Seat) => m.seats.includes(s);

  switch (cmd.t) {
    case 'timeout': {
      if (cmd.phaseId !== m.phaseId) return fail('stale');
      if (m.deadline == null || ctx.now < m.deadline) return fail('early');
      advance(m, ctx);
      return ok();
    }
    case 'skip':
      if (m.phase !== 'musyawarah' && m.phase !== 'pembelaan') return fail('Hanya musyawarah atau pembelaan yang bisa dipercepat.');
      advance(m, ctx);
      return ok();
    case 'ack': {
      if (m.phase !== 'deal') return fail('Kartu sudah dibagikan.');
      if (!isPlayer(cmd.seat)) return fail('Kursi tidak dikenal.');
      if (!m.acks.includes(cmd.seat)) m.acks.push(cmd.seat);
      if (m.seats.every((s) => m.acks.includes(s))) enter(m, 'senja', ctx);
      return ok();
    }
    case 'night': {
      if (m.phase !== 'malam' || cmd.phaseId !== m.phaseId) return fail('Malam sudah lewat.');
      if (!isPlayer(cmd.seat) || !m.alive[cmd.seat]) return fail('Hanya pemain hidup yang beraksi malam ini.');
      if (!cmd.choice || typeof cmd.choice !== 'object') return fail('Pilihan tidak sah.');
      const err = validateNight(m, cmd.seat, cmd.choice);
      if (err) return fail(err);
      const merged = { ...(m.night[cmd.seat] ?? {}), ...cmd.choice };
      if (merged.loc2 && (!merged.loc || merged.loc2 === merged.loc)) merged.loc2 = null;
      m.night[cmd.seat] = merged;
      return ok();
    }
    case 'mark': {
      if (!isPlayer(cmd.seat) || m.role[cmd.seat] !== 'pemburu' || !m.alive[cmd.seat]) return fail('Hanya Pemburu hidup yang memasang tanda.');
      if (m.phase !== 'malam' && m.phase !== 'musyawarah') return fail('Tanda hanya bisa diubah saat malam atau musyawarah.');
      if (cmd.target != null && (cmd.target === cmd.seat || !isPlayer(cmd.target) || !m.alive[cmd.target])) return fail('Tanda harus pada pemain hidup lain.');
      m.mark = cmd.target ?? null;
      return ok();
    }
    case 'will': {
      if (!isPlayer(cmd.seat) || m.role[cmd.seat] !== 'juruWasiat' || !m.alive[cmd.seat]) return fail('Hanya Juru Wasiat hidup yang menulis wasiat.');
      if (typeof cmd.text !== 'string') return fail('Teks tidak sah.');
      const text = cmd.text.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, WILL_MAX);
      m.will = text;
      return ok();
    }
    case 'predict': {
      if (m.phase !== 'ramalan' || cmd.phaseId !== m.phaseId) return fail('Jendela ramalan sudah tertutup.');
      if (!isPlayer(cmd.seat) || m.role[cmd.seat] !== 'juruRamal' || !m.alive[cmd.seat]) return fail('Hanya Juru Ramal hidup yang bisa meramal.');
      if (m.predictions.length >= 2) return fail('Dua ramalanmu sudah terpakai.');
      if (m.predictions.some((p) => p.day === m.round)) return fail('Ramalan hari ini sudah terkunci.');
      if (!isPlayer(cmd.target) || !m.alive[cmd.target] || cmd.target === cmd.seat) return fail('Pilih pemain hidup lain.');
      m.predictions.push({ day: m.round, target: cmd.target, correct: null });
      m.log.push({ kind: 'predict', round: m.round, seat: cmd.seat, target: cmd.target });
      return ok();
    }
    case 'vote': {
      if ((m.phase !== 'voting' && m.phase !== 'votingUlang') || cmd.phaseId !== m.phaseId) return fail('Voting sudah ditutup.');
      if (!isPlayer(cmd.seat) || !m.alive[cmd.seat]) return fail('Hanya pemain hidup yang memilih.');
      const prevB = m.ballots[cmd.seat];
      if (prevB) {
        // Kiriman ulang yang sama dianggap berhasil (idempoten).
        return prevB.choice === cmd.choice ? { m: prev, receipt: prevB.receipt, changed: false } : fail('Suaramu sudah terkunci.');
      }
      const c = cmd.choice;
      if (c !== 'abstain') {
        if (typeof c !== 'number' || !isPlayer(c) || !m.alive[c]) return fail('Pilih pemain yang masih hidup.');
        if (c === cmd.seat) return fail('Kamu tidak bisa memilih dirimu sendiri.');
        if (m.candidates && !m.candidates.includes(c)) return fail('Voting ulang hanya untuk kandidat yang seri.');
      }
      const receipt = ctx.id().slice(0, 6).toUpperCase();
      m.ballots[cmd.seat] = { choice: c, receipt };
      if (aliveSeats(m).every((s) => m.ballots[s])) closeVote(m, ctx);
      return ok(receipt);
    }
  }
  return fail('Perintah tidak dikenal.');
}

function advance(m: MatchState, ctx: Ctx) {
  switch (m.phase) {
    case 'deal': return enter(m, 'senja', ctx);
    case 'senja': m.announce = null; m.night = {}; return enter(m, 'malam', ctx);
    case 'malam':
      resolveNight(m, ctx);
      checkWin(m);
      return enter(m, 'fajar', ctx);
    case 'fajar': return enter(m, m.outcome ? 'akhir' : 'ramalan', ctx);
    case 'ramalan': return enter(m, 'musyawarah', ctx);
    case 'musyawarah':
      m.ballots = {}; m.voteKind = 'awal'; m.candidates = null; m.announce = null;
      return enter(m, 'voting', ctx);
    case 'voting': return closeVote(m, ctx);
    case 'seri': return enter(m, 'pembelaan', ctx);
    case 'pembelaan':
      m.ballots = {}; m.voteKind = 'ulang';
      return enter(m, 'votingUlang', ctx);
    case 'votingUlang': return closeVote(m, ctx);
    case 'putusan':
      if (m.outcome) return enter(m, 'akhir', ctx);
      m.round += 1;
      m.announce = null;
      return enter(m, 'senja', ctx);
    case 'akhir': return;
  }
}

/** Untuk tes dan server: majukan semua tenggat yang sudah lewat (sekali per panggilan). */
export function dueTimeout(m: MatchState, now: number): MatchCmd | null {
  if (m.paused || m.deadline == null || now < m.deadline || m.phase === 'akhir') return null;
  return { t: 'timeout', phaseId: m.phaseId };
}
