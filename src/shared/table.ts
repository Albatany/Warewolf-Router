// Logika meja & lobi, murni. Pertandingan didelegasikan ke engine.ts.
import { MAX_SEATS, MIN_SEATS, offersFor, packageById, quickStartFor, validateComposition, type Check } from './compose';
import { DEFAULT_TIMERS, TIMER_LIMITS, applyMatch, startMatch, type Ctx, type MatchCmd, type MatchState, type Seat, type Timers, type Winner } from './engine';
import { ROLES, type Mode, type RoleId } from './roles';

export type SetupPath = 'cepat' | 'bersama' | 'racik';

export interface SeatInfo { n: Seat; nick: string | null; owner: string | null; verified: boolean; ready: boolean }
export interface TableConfig { seatCount: number; path: SetupPath; mode: Mode; roles: RoleId[] | null; packageId: string | null; timers: Timers }
export interface PkgVote { offered: string[]; votes: Record<Seat, string>; closed: boolean; top: string[] | null }
export interface LogLine { at: number; text: string }

export interface TableState {
  id: string;
  code: string;
  name: string;
  createdAt: number;
  closed: boolean;
  seats: SeatInfo[];
  config: TableConfig;
  pkgVote: PkgVote | null;
  match: MatchState | null;
  history: { matchId: string; winner: Winner; endedAt: number }[];
  log: LogLine[];
}

type Seatless<T> = T extends { seat: Seat } ? Omit<T, 'seat'> : T;
/** Perintah pertandingan dari klien: kursi tidak pernah dikirim, server yang menentukan. */
export type PlayCmd = Seatless<MatchCmd>;

export type Actor = { kind: 'device'; device: string } | { kind: 'operator' } | { kind: 'system' };

export type TableCmd =
  | { t: 'claim'; seat: Seat; nick: string }
  | { t: 'leave' }
  | { t: 'ready'; ready: boolean }
  | { t: 'pkgVote'; pkg: string }
  | { t: 'verify'; seat: Seat; ok: boolean }
  | { t: 'kick'; seat: Seat }
  | { t: 'seats'; n: number }
  | { t: 'path'; path: SetupPath }
  | { t: 'compose'; mode: Mode; roles: RoleId[] }
  | { t: 'openVote' }
  | { t: 'closeVote' }
  | { t: 'pickPkg'; id: string }
  | { t: 'timers'; timers: Partial<Timers> }
  | { t: 'rename'; name: string }
  | { t: 'start' }
  | { t: 'rematch'; same: boolean }
  | { t: 'close' }
  | { t: 'bindSeat'; seat: Seat; device: string }
  | { t: 'play'; cmd: MatchCmd | PlayCmd };

export interface TableResult { t: TableState; error?: string; receipt?: string; changed: boolean; revoked?: string[] }

export const NICK_MAX = 16;

export function cleanNick(s: unknown): string | null {
  if (typeof s !== 'string') return null;
  const v = s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, NICK_MAX);
  return v.length ? v : null;
}

const emptySeat = (n: Seat): SeatInfo => ({ n, nick: null, owner: null, verified: false, ready: false });

export function newTable(p: { id: string; code: string; name: string; seatCount?: number; now: number }): TableState {
  const n = p.seatCount ?? 10;
  const qs = quickStartFor(n);
  return {
    id: p.id, code: p.code, name: p.name, createdAt: p.now, closed: false,
    seats: Array.from({ length: n }, (_, i) => emptySeat(i + 1)),
    config: { seatCount: n, path: 'cepat', mode: qs.mode, roles: qs.roles, packageId: qs.id, timers: { ...DEFAULT_TIMERS } },
    pkgVote: null, match: null, history: [], log: [],
  };
}

/** Komposisi aktif + hasil pemeriksaannya. */
export function compositionOf(t: TableState): { mode: Mode; roles: RoleId[] | null; check: Check; name: string } {
  const c = t.config;
  const pkg = c.packageId ? packageById(c.packageId) : null;
  if (!c.roles) return { mode: c.mode, roles: null, check: { errors: ['Paket belum dipilih.'], warnings: [] }, name: 'Belum dipilih' };
  return { mode: c.mode, roles: c.roles, check: validateComposition(c.mode, c.roles, c.seatCount), name: pkg?.name ?? 'Racikan Frontman' };
}

export const seatOfDevice = (t: TableState, device: string) => t.seats.find((s) => s.owner === device)?.n ?? null;

function invalidateReady(t: TableState) {
  for (const s of t.seats) s.ready = false;
}

function applyPackage(t: TableState, id: string): string | null {
  const p = packageById(id);
  if (!p || p.roles.length !== t.config.seatCount) return 'Paket tidak cocok dengan jumlah kursi.';
  t.config.mode = p.mode;
  t.config.roles = [...p.roles];
  t.config.packageId = p.id;
  invalidateReady(t);
  return null;
}

function resetForSeatCount(t: TableState) {
  const c = t.config;
  t.pkgVote = null;
  if (c.path === 'cepat') { applyPackage(t, quickStartFor(c.seatCount).id); return; }
  if (c.path === 'bersama') { c.roles = null; c.packageId = null; }
  if (c.path === 'racik' && c.roles) {
    // Sesuaikan jumlah Warga agar pas; sisanya ditolak validasi bila tak mungkin.
    const nonWarga = c.roles.filter((r) => r !== 'warga');
    c.roles = nonWarga.length <= c.seatCount ? [...nonWarga, ...Array(c.seatCount - nonWarga.length).fill('warga')] : nonWarga;
    c.packageId = null;
  }
  invalidateReady(t);
}

export function applyTable(prev: TableState, cmd: TableCmd, actor: Actor, ctx: Ctx): TableResult {
  const t = structuredClone(prev);
  const fail = (error: string): TableResult => ({ t: prev, error, changed: false });
  const ok = (receipt?: string, revoked?: string[]): TableResult => ({ t, receipt, changed: true, revoked });
  const op = actor.kind === 'operator' || actor.kind === 'system';
  const dev = actor.kind === 'device' ? actor.device : null;
  const mySeat = dev ? seatOfDevice(t, dev) : null;
  const inLobby = !t.match;
  if (t.closed) return fail('Meja ini sudah ditutup.');

  const needOp = () => (op ? null : 'Hanya Frontman yang bisa melakukan ini.');
  const needLobby = () => (inLobby ? null : 'Pertandingan sedang berjalan.');

  switch (cmd.t) {
    case 'claim': {
      if (!dev) return fail('Perlu perangkat pemain.');
      const e = needLobby(); if (e) return fail('Pertandingan sudah dimulai. Kamu bisa menonton.');
      const nick = cleanNick(cmd.nick);
      if (!nick) return fail('Tulis nama panggilanmu dulu.');
      const s = t.seats.find((x) => x.n === cmd.seat);
      if (!s) return fail('Kursi tidak ada.');
      if (s.owner && s.owner !== dev) return fail('Kursi ini sudah ada yang menempati.');
      if (t.seats.some((x) => x.owner !== dev && x.nick?.toLowerCase() === nick.toLowerCase())) return fail('Nama itu sudah dipakai di meja ini.');
      if (mySeat != null && mySeat !== cmd.seat) Object.assign(t.seats[mySeat - 1], emptySeat(mySeat));
      const same = s.owner === dev && s.nick === nick;
      Object.assign(s, { owner: dev, nick, verified: same ? s.verified : false, ready: false });
      return ok();
    }
    case 'leave': {
      if (!dev || mySeat == null) return fail('Kamu belum duduk.');
      const e = needLobby(); if (e) return fail(e);
      Object.assign(t.seats[mySeat - 1], emptySeat(mySeat));
      if (t.pkgVote) delete t.pkgVote.votes[mySeat];
      return ok();
    }
    case 'ready': {
      if (mySeat == null) return fail('Kamu belum duduk.');
      const e = needLobby(); if (e) return fail(e);
      const s = t.seats[mySeat - 1];
      if (!s.verified) return fail('Tunggu Frontman mencocokkan kursimu dulu.');
      if (cmd.ready && compositionOf(t).check.errors.length) return fail('Komposisi belum siap.');
      s.ready = !!cmd.ready;
      return ok();
    }
    case 'pkgVote': {
      if (mySeat == null || !t.seats[mySeat - 1].verified) return fail('Hanya pemain yang sudah dicocokkan yang bisa memilih paket.');
      if (!t.pkgVote || t.pkgVote.closed) return fail('Pemilihan paket sedang tidak dibuka.');
      if (cmd.pkg !== 'abstain' && !t.pkgVote.offered.includes(cmd.pkg)) return fail('Paket tidak ada di pilihan.');
      t.pkgVote.votes[mySeat] = cmd.pkg;
      return ok();
    }
    case 'verify': {
      const e = needOp() ?? needLobby(); if (e) return fail(e);
      const s = t.seats.find((x) => x.n === cmd.seat);
      if (!s?.owner) return fail('Kursi kosong.');
      s.verified = !!cmd.ok;
      if (!s.verified) s.ready = false;
      return ok();
    }
    case 'kick': {
      const e = needOp() ?? needLobby(); if (e) return fail(e);
      const s = t.seats.find((x) => x.n === cmd.seat);
      if (!s) return fail('Kursi tidak ada.');
      const old = s.owner;
      Object.assign(s, emptySeat(s.n));
      if (t.pkgVote) delete t.pkgVote.votes[s.n];
      return ok(undefined, old ? [old] : undefined);
    }
    case 'seats': {
      const e = needOp() ?? needLobby(); if (e) return fail(e);
      const n = Math.floor(Number(cmd.n));
      if (!(n >= MIN_SEATS && n <= MAX_SEATS)) return fail(`Jumlah kursi harus antara ${MIN_SEATS} dan ${MAX_SEATS}.`);
      const busy = t.seats.filter((s) => s.n > n && s.owner).map((s) => s.n);
      if (busy.length) return fail(`Kosongkan dulu kursi ${busy.join(', ')}.`);
      t.seats = Array.from({ length: n }, (_, i) => t.seats[i] ?? emptySeat(i + 1));
      t.config.seatCount = n;
      resetForSeatCount(t);
      return ok();
    }
    case 'path': {
      const e = needOp() ?? needLobby(); if (e) return fail(e);
      if (!['cepat', 'bersama', 'racik'].includes(cmd.path)) return fail('Jalur tidak dikenal.');
      t.config.path = cmd.path;
      t.pkgVote = null;
      if (cmd.path === 'cepat') applyPackage(t, quickStartFor(t.config.seatCount).id);
      if (cmd.path === 'bersama') { t.config.roles = null; t.config.packageId = null; }
      if (cmd.path === 'racik') t.config.packageId = null;
      invalidateReady(t);
      return ok();
    }
    case 'compose': {
      const e = needOp() ?? needLobby(); if (e) return fail(e);
      if (t.config.path !== 'racik') return fail('Pilih jalur Racik Sendiri dulu.');
      if (cmd.mode !== 'klasik' && cmd.mode !== 'jejak') return fail('Mode tidak dikenal.');
      if (!Array.isArray(cmd.roles) || cmd.roles.length > MAX_SEATS || cmd.roles.some((r) => !ROLES[r as RoleId])) return fail('Daftar kartu tidak sah.');
      const nonWarga = cmd.roles.filter((r) => r !== 'warga');
      const n = t.config.seatCount;
      t.config.mode = cmd.mode;
      t.config.roles = nonWarga.length <= n ? [...nonWarga, ...Array<RoleId>(n - nonWarga.length).fill('warga')] : nonWarga;
      t.config.packageId = null;
      invalidateReady(t);
      return ok();
    }
    case 'openVote': {
      const e = needOp() ?? needLobby(); if (e) return fail(e);
      if (t.config.path !== 'bersama') return fail('Pemilihan paket hanya untuk jalur Pilih Bersama.');
      t.pkgVote = { offered: offersFor(t.config.seatCount).map((p) => p.id), votes: {}, closed: false, top: null };
      t.config.roles = null; t.config.packageId = null;
      invalidateReady(t);
      return ok();
    }
    case 'closeVote': {
      const e = needOp() ?? needLobby(); if (e) return fail(e);
      const v = t.pkgVote;
      if (!v || v.closed) return fail('Tidak ada pemilihan yang terbuka.');
      v.closed = true;
      const counts = new Map<string, number>();
      for (const s of t.seats) {
        const c = s.verified ? v.votes[s.n] : undefined;
        if (c && c !== 'abstain' && v.offered.includes(c)) counts.set(c, (counts.get(c) ?? 0) + 1);
      }
      if (!counts.size) { v.top = [...v.offered]; return ok(); } // semua abstain: Frontman memilih dari tawaran
      const max = Math.max(...counts.values());
      v.top = [...counts].filter(([, n]) => n === max).map(([id]) => id);
      if (v.top.length === 1) applyPackage(t, v.top[0]);
      return ok();
    }
    case 'pickPkg': {
      const e = needOp() ?? needLobby(); if (e) return fail(e);
      if (t.config.path === 'bersama') {
        if (!t.pkgVote?.closed || !t.pkgVote.top?.includes(cmd.id)) return fail('Pilih dari paket teratas hasil pemilihan.');
      } else if (t.config.path === 'cepat') {
        return fail('Mulai Cepat memakai paket otomatis.');
      }
      const err = applyPackage(t, cmd.id);
      if (err) return fail(err);
      if (t.config.path === 'racik') t.config.packageId = null;
      return ok();
    }
    case 'timers': {
      const e = needOp() ?? needLobby(); if (e) return fail(e);
      const next = { ...t.config.timers };
      for (const [k, v] of Object.entries(cmd.timers ?? {})) {
        const lim = TIMER_LIMITS[k as keyof Timers];
        const n = Math.round(Number(v));
        if (!lim || !(n >= lim[0] && n <= lim[1])) return fail(`Waktu ${k} harus antara ${lim?.[0]} dan ${lim?.[1]} detik.`);
        next[k as keyof Timers] = n;
      }
      t.config.timers = next;
      invalidateReady(t);
      return ok();
    }
    case 'rename': {
      const e = needOp(); if (e) return fail(e);
      const name = String(cmd.name ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 32);
      if (!name) return fail('Nama meja kosong.');
      t.name = name;
      return ok();
    }
    case 'start': {
      const e = needOp() ?? needLobby(); if (e) return fail(e);
      const comp = compositionOf(t);
      if (comp.check.errors.length || !comp.roles) return fail(comp.check.errors[0] ?? 'Komposisi belum siap.');
      const missing = t.seats.filter((s) => !s.owner || !s.verified || !s.ready);
      if (missing.length) return fail(`Kursi ${missing.map((s) => s.n).join(', ')} belum terisi, dicocokkan, atau siap.`);
      const nick: Record<Seat, string> = {};
      for (const s of t.seats) nick[s.n] = s.nick!;
      t.match = startMatch({ seats: t.seats.map((s) => s.n), nick, deck: comp.roles, mode: comp.mode, timers: t.config.timers }, ctx);
      t.pkgVote = null;
      return ok();
    }
    case 'rematch': {
      const e = needOp(); if (e) return fail(e);
      if (!t.match || t.match.phase !== 'akhir') return fail('Main ulang tersedia setelah pertandingan selesai.');
      t.history.push({ matchId: t.match.id, winner: t.match.outcome!.winner, endedAt: ctx.now });
      if (t.history.length > 20) t.history.shift();
      t.match = null;
      for (const s of t.seats) s.ready = false;
      if (!cmd.same) {
        t.pkgVote = null;
        if (t.config.path === 'bersama') { t.config.roles = null; t.config.packageId = null; }
        return ok();
      }
      // Pakai dek yang sama: semua pemain yang masih terverifikasi langsung dapat undian baru.
      const comp = compositionOf(t);
      if (comp.check.errors.length || !comp.roles) return ok();
      if (t.seats.some((s) => !s.owner || !s.verified)) return ok();
      const nick: Record<Seat, string> = {};
      for (const s of t.seats) { nick[s.n] = s.nick!; s.ready = true; }
      t.match = startMatch({ seats: t.seats.map((s) => s.n), nick, deck: comp.roles, mode: comp.mode, timers: t.config.timers }, ctx);
      return ok();
    }
    case 'close': {
      const e = needOp(); if (e) return fail(e);
      if (t.match && t.match.phase !== 'akhir') {
        const r = applyMatch(t.match, { t: 'abort' }, ctx);
        t.match = r.m;
      }
      t.closed = true;
      return ok();
    }
    case 'bindSeat': {
      if (actor.kind !== 'system') return fail('Tidak diizinkan.');
      const s = t.seats.find((x) => x.n === cmd.seat);
      if (!s?.owner) return fail('Kursi kosong.');
      const old = s.owner;
      // Perangkat baru tidak boleh memegang kursi lain di meja ini.
      for (const x of t.seats) if (x.owner === cmd.device && x.n !== s.n) {
        if (t.match) return fail('Perangkat ini sudah memegang kursi lain.');
        Object.assign(x, emptySeat(x.n));
      }
      s.owner = cmd.device;
      return ok(undefined, old !== cmd.device ? [old] : undefined);
    }
    case 'play': {
      if (!t.match) return fail('Belum ada pertandingan.');
      const c = cmd.cmd as MatchCmd;
      const opOnly = c.t === 'pause' || c.t === 'resume' || c.t === 'abort' || c.t === 'skip';
      if (opOnly && !op) return fail('Hanya Frontman yang bisa melakukan ini.');
      if (c.t === 'timeout' && actor.kind !== 'system') return fail('Tidak diizinkan.');
      let mc = c;
      // Kursi selalu diambil dari sesi perangkat, tidak pernah dari kiriman klien.
      if (['ack', 'night', 'mark', 'will', 'predict', 'vote'].includes(c.t)) {
        if (actor.kind !== 'device' || mySeat == null) return fail('Kamu tidak memegang kursi di meja ini.');
        mc = { ...c, seat: mySeat } as MatchCmd;
      }
      const r = applyMatch(t.match, mc, ctx);
      if (r.error) return fail(r.error);
      if (!r.changed) return { t: prev, receipt: r.receipt, changed: false };
      t.match = r.m;
      return ok(r.receipt);
    }
  }
  return fail('Perintah tidak dikenal.');
}
