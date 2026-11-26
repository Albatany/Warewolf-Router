// Satu sumber kebenaran: semua mutasi meja lewat dispatch(), disimpan dulu baru diumumkan.
import { randomBytes, randomInt } from 'node:crypto';
import type { Ctx, Rng, Seat } from '../shared/engine';
import { narrate } from '../shared/narrative';
import { applyTable, newTable, type Actor, type TableCmd, type TableState } from '../shared/table';
import type { Store } from './store';

export interface HubOpts { now?: () => number; rng?: Rng; speed?: number }
export interface DispatchResult { ok: boolean; error?: string; receipt?: string }

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const PAIR_TTL = 120_000;
const RESTART_FLOOR = 5_000;

export class Hub {
  tables = new Map<string, TableState>();
  versions = new Map<string, number>();
  pairings = new Map<string, { tableId: string; seat: Seat; exp: number }>();
  private timers = new Map<string, NodeJS.Timeout>();
  private listeners: ((tableId: string, revoked: string[]) => void)[] = [];
  readonly now: () => number;
  readonly rng: Rng;
  /** Hanya untuk tes: jam dipercepat. Produksi selalu 1. */
  readonly speed: number;

  constructor(private store: Store, opts: HubOpts = {}) {
    this.speed = opts.speed && opts.speed > 0 ? opts.speed : 1;
    const t0 = Date.now();
    this.now = opts.now ?? (this.speed === 1 ? Date.now : () => t0 + (Date.now() - t0) * this.speed);
    this.rng = opts.rng ?? { int: (n: number) => randomInt(n) };
  }

  ctx(): Ctx {
    return { now: this.now(), rng: this.rng, id: () => randomBytes(9).toString('base64url') };
  }

  onChange(fn: (tableId: string, revoked: string[]) => void) { this.listeners.push(fn); }

  /** Muat meja dari disk. Pertandingan yang sedang berjalan dipulihkan dalam keadaan jeda. */
  load() {
    for (const { t, version, heartbeat } of this.store.loadAll()) {
      let v = version;
      const m = t.match;
      if (m && m.phase !== 'akhir' && !m.paused) {
        m.paused = true;
        m.remaining = m.deadline == null ? null : Math.max(RESTART_FLOOR, m.deadline - heartbeat);
        m.deadline = null;
        t.log.push({ at: this.now(), text: 'Server dinyalakan ulang. Permainan dijeda; Frontman bisa melanjutkan.' });
        this.store.save(t, v, v + 1, this.now(), ['Pemulihan setelah restart: dijeda.']);
        v += 1;
      }
      this.tables.set(t.id, t);
      this.versions.set(t.id, v);
      this.schedule(t.id);
    }
  }

  activeTables() { return [...this.tables.values()].filter((t) => !t.closed); }
  byCode(code: string) { return this.activeTables().find((t) => t.code === code.toUpperCase()) ?? null; }

  newCode(): string {
    for (;;) {
      let c = '';
      for (let i = 0; i < 4; i++) c += CODE_CHARS[randomInt(CODE_CHARS.length)];
      if (![...this.tables.values()].some((t) => t.code === c)) return c;
    }
  }

  create(name: string, seatCount = 10): TableState {
    const id = randomBytes(8).toString('hex');
    const clean = String(name ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 32) || 'Meja';
    const n = Math.min(16, Math.max(8, Math.floor(Number(seatCount)) || 10));
    const t = newTable({ id, code: this.newCode(), name: clean, seatCount: n, now: this.now() });
    t.log.push({ at: this.now(), text: `Meja "${t.name}" dibuka. Kode: ${t.code}.` });
    this.store.save(t, 0, 1, this.now(), [`Meja dibuka: ${t.name}`]);
    this.tables.set(id, t);
    this.versions.set(id, 1);
    this.emit(id, []);
    return t;
  }

  dispatch(tableId: string, cmd: TableCmd, actor: Actor): DispatchResult {
    const prev = this.tables.get(tableId);
    if (!prev) return { ok: false, error: 'Meja tidak ditemukan.' };
    const ctx = this.ctx();
    const r = applyTable(prev, cmd, actor, ctx);
    if (r.error) return { ok: false, error: r.error };
    if (!r.changed) return { ok: true, receipt: r.receipt };
    const t = r.t;
    const reports = this.narrateChange(prev, t, ctx.now);
    const pv = this.versions.get(tableId)!;
    this.store.save(t, pv, pv + 1, ctx.now, reports); // simpan dulu, baru kirim tanda terima
    this.tables.set(tableId, t);
    this.versions.set(tableId, pv + 1);
    this.schedule(tableId);
    this.emit(tableId, r.revoked ?? []);
    return { ok: true, receipt: r.receipt };
  }

  /** Tambahkan baris log publik saat fase berganti. Hanya narasi publik. */
  private narrateChange(prev: TableState, t: TableState, now: number): string[] {
    const out: string[] = [];
    const a = prev.match, b = t.match;
    if (b && (!a || a.id !== b.id)) out.push(`Pertandingan baru dimulai (${b.mode === 'jejak' ? 'Jejak Malam' : 'Klasik'}, ${b.seats.length} pemain).`);
    if (b && (!a || a.id !== b.id || a.phaseSeq !== b.phaseSeq)) {
      const n = narrate({ phase: b.phase, round: b.round, mode: b.mode, announce: b.announce, candidates: b.candidates, outcome: b.outcome, nick: (s) => b.nick[s] ?? `Kursi ${s}` });
      out.push([`${n.title}.`, n.line, ...n.extra].filter(Boolean).join(' '));
    }
    if (a && b && a.paused !== b.paused) out.push(b.paused ? 'Permainan dijeda.' : 'Permainan dilanjutkan.');
    if (a && !b) out.push('Kembali ke lobi.');
    if (!prev.closed && t.closed) out.push('Meja ditutup.');
    for (const text of out) t.log.push({ at: now, text });
    if (t.log.length > 200) t.log.splice(0, t.log.length - 200);
    return out;
  }

  schedule(tableId: string) {
    clearTimeout(this.timers.get(tableId));
    this.timers.delete(tableId);
    const t = this.tables.get(tableId);
    const m = t?.match;
    if (!t || !m || m.paused || m.deadline == null || m.phase === 'akhir' || t.closed) return;
    const phaseId = m.phaseId;
    const wait = Math.max(0, m.deadline - this.now()) / this.speed + 5;
    this.timers.set(tableId, setTimeout(() => {
      const r = this.dispatch(tableId, { t: 'play', cmd: { t: 'timeout', phaseId } }, { kind: 'system' });
      if (!r.ok && r.error === 'early') this.schedule(tableId);
    }, wait));
  }

  heartbeat() {
    const ids = [...this.tables.values()].filter((t) => t.match && !t.match.paused && t.match.phase !== 'akhir').map((t) => t.id);
    if (ids.length) this.store.heartbeat(ids, this.now());
  }

  // ----- ganti HP: kode sekali pakai, berumur pendek -----

  createPairing(tableId: string, seat: Seat): { code: string; expiresAt: number } | { error: string } {
    const t = this.tables.get(tableId);
    if (!t?.seats[seat - 1]?.owner) return { error: 'Kursi itu kosong.' };
    for (const [c, p] of this.pairings) if (p.tableId === tableId && p.seat === seat) this.pairings.delete(c);
    let code = '';
    do code = String(randomInt(100000, 1000000)); while (this.pairings.has(code));
    const exp = this.now() + PAIR_TTL;
    this.pairings.set(code, { tableId, seat, exp });
    this.emit(tableId, []);
    return { code, expiresAt: exp };
  }

  redeemPairing(code: string, device: string, tableId: string): DispatchResult {
    const p = this.pairings.get(String(code ?? '').trim());
    if (!p || p.exp < this.now() || p.tableId !== tableId) return { ok: false, error: 'Kode salah atau sudah kedaluwarsa. Minta kode baru ke Frontman.' };
    this.pairings.delete(String(code).trim()); // sekali pakai, sukses atau gagal
    return this.dispatch(p.tableId, { t: 'bindSeat', seat: p.seat, device }, { kind: 'system' });
  }

  pairingsFor(tableId: string) {
    const now = this.now();
    return [...this.pairings].filter(([, p]) => p.tableId === tableId && p.exp > now)
      .map(([code, p]) => ({ seat: p.seat, code, expiresInMs: p.exp - now }));
  }

  emit(tableId: string, revoked: string[]) { for (const fn of this.listeners) fn(tableId, revoked); }

  stop() { for (const t of this.timers.values()) clearTimeout(t); this.timers.clear(); }
}
