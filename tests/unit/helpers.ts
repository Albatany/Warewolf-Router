import { applyMatch, startMatch, DEFAULT_TIMERS, type Ctx, type MatchCmd, type MatchState, type NightChoice, type Rng, type Seat } from '../../src/shared/engine';
import type { Mode, RoleId } from '../../src/shared/roles';

export function seeded(seed: number): Rng {
  let a = seed >>> 0;
  return {
    int(n: number) {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
    },
  };
}

/** RNG berskrip: mengeluarkan angka dari antrean, lalu jatuh ke seeded. */
export function scripted(values: number[], seed = 7): Rng & { queue: number[] } {
  const fallback = seeded(seed);
  const queue = [...values];
  return { queue, int: (n: number) => (queue.length ? queue.shift()! % n : fallback.int(n)) };
}

export interface TestCtx extends Ctx { advance(ms: number): void; setRng(r: Rng): void }

export function mkCtx(seed = 1): TestCtx {
  let now = 1_700_000_000_000;
  let k = 0;
  let rng = seeded(seed);
  return {
    get now() { return now; },
    get rng() { return rng; },
    id: () => `id${(++k).toString(36)}xyzw`,
    advance(ms: number) { now += ms; },
    setRng(r: Rng) { rng = r; },
  };
}

export const NAMES = ['Raka', 'Dini', 'Ayu', 'Sari', 'Tono', 'Bima', 'Bayu', 'Joko', 'Wati', 'Eko', 'Lina', 'Rudi', 'Maya', 'Hadi', 'Nur', 'Putu'];

/** Buat pertandingan dengan peran dipaksa sesuai urutan kursi 1..n. */
export function setup(mode: Mode, roles: RoleId[], ctx: TestCtx): MatchState {
  const seats = roles.map((_, i) => i + 1);
  const nick: Record<Seat, string> = {};
  seats.forEach((s) => (nick[s] = NAMES[s - 1]));
  const m = startMatch({ seats, nick, deck: roles, mode, timers: DEFAULT_TIMERS }, ctx);
  seats.forEach((s) => (m.role[s] = roles[s - 1]));
  return m;
}

export function run(m: MatchState, cmd: MatchCmd, ctx: Ctx): MatchState {
  const r = applyMatch(m, cmd, ctx);
  if (r.error) throw new Error(`${cmd.t}: ${r.error}`);
  return r.m;
}

export function tryRun(m: MatchState, cmd: MatchCmd, ctx: Ctx) {
  return applyMatch(m, cmd, ctx);
}

/** Majukan waktu sampai tenggat fase sekarang lalu jalankan timeout. */
export function timeout(m: MatchState, ctx: TestCtx): MatchState {
  if (m.deadline == null) throw new Error(`no deadline in ${m.phase}`);
  ctx.advance(m.deadline - ctx.now);
  return run(m, { t: 'timeout', phaseId: m.phaseId }, ctx);
}

export function toFirstNight(m: MatchState, ctx: TestCtx): MatchState {
  for (const s of m.seats) m = run(m, { t: 'ack', seat: s }, ctx);
  if (m.phase !== 'senja') throw new Error('expected senja');
  return timeout(m, ctx);
}

export function night(m: MatchState, ctx: TestCtx, seat: Seat, choice: NightChoice) {
  return run(m, { t: 'night', seat, phaseId: m.phaseId, choice }, ctx);
}

/** Dari fajar sampai fase voting. */
export function toVoting(m: MatchState, ctx: TestCtx): MatchState {
  if (m.phase !== 'fajar') throw new Error(`expected fajar, got ${m.phase}`);
  m = timeout(m, ctx); // ramalan
  m = timeout(m, ctx); // musyawarah
  return run(m, { t: 'skip' }, ctx); // voting
}

export function vote(m: MatchState, ctx: TestCtx, seat: Seat, choice: Seat | 'abstain') {
  return run(m, { t: 'vote', seat, phaseId: m.phaseId, choice }, ctx);
}

/** Dari putusan ke malam berikutnya. */
export function toNextNight(m: MatchState, ctx: TestCtx): MatchState {
  if (m.phase !== 'putusan') throw new Error(`expected putusan, got ${m.phase}`);
  m = timeout(m, ctx); // senja
  return timeout(m, ctx); // malam
}
