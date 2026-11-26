// Perangkat uji E2E: server produksi sebagai proses terpisah, bot pemain lewat soket asli.
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io, type Socket } from 'socket.io-client';
import type { View } from '../../src/shared/views';
import { isWolf, LOCATIONS } from '../../src/shared/roles';

export const KEY = 'e2e-kunci-operator-lokal-0123456789';
export const PUB = 'http://127.0.0.1:3310';
export const OP = 'http://127.0.0.1:3311';
export const SPEED = Number(process.env.E2E_SPEED ?? 4);

export class ServerProc {
  constructor(readonly speed = SPEED) {}
  proc: ChildProcess | null = null;
  readonly dir = mkdtempSync(join(tmpdir(), 'mds-e2e-'));
  log = '';
  async start() {
    this.proc = spawn(process.execPath, ['dist/server.mjs'], {
      env: { ...process.env, MDS_DATA: this.dir, MDS_LAN_HOST: '127.0.0.1', MDS_PUBLIC_PORT: '3310', MDS_OP_PORT: '3311', MDS_OP_KEY: KEY, MDS_TEST: '1', MDS_TEST_SPEED: String(this.speed) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    this.proc.stdout!.on('data', (d) => (this.log += d));
    this.proc.stderr!.on('data', (d) => (this.log += d));
    for (let i = 0; i < 100; i++) {
      try { if ((await fetch(`${PUB}/api/health`)).ok) return; } catch { /* belum siap */ }
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`server tidak menyala: ${this.log}`);
  }
  async stop() {
    if (!this.proc) return;
    const p = this.proc;
    await new Promise((r) => { p.once('exit', r); p.kill('SIGTERM'); });
    this.proc = null;
  }
}

const call = <T = { ok: boolean; error?: string; code?: string; tableId?: string; receipt?: string }>(s: Socket, ev: string, p: unknown) =>
  new Promise<T>((ok) => s.emit(ev, p, ok));

export async function opSocket() {
  const r = await fetch(`${OP}/api/op/login`, { method: 'POST', body: JSON.stringify({ key: KEY }), headers: { 'content-type': 'application/json' } });
  const cookie = r.headers.getSetCookie()[0].split(';')[0];
  const s = io(OP, { transports: ['websocket'], forceNew: true, extraHeaders: { cookie } });
  await new Promise<void>((ok) => s.on('connect', () => ok()));
  await call(s, 'op:hello', {});
  return { s, cookie, call: (ev: string, p: unknown) => call(s, ev, p) };
}

export interface Policy {
  night?: (b: Bot, v: View) => object | null;
  vote?: (b: Bot, v: View) => number | 'abstain';
}

/** Bot pemain: hanya melihat apa yang dikirim server untuk kursinya. */
export class Bot {
  s!: Socket;
  v: View | null = null;
  frames: string[] = [];
  private done = new Set<string>();
  errors: string[] = [];
  constructor(public code: string, public seat: number, public nick: string, public policy: Policy) {}

  async join() {
    const r = await fetch(`${PUB}/m/${this.code}`);
    const cookie = r.headers.getSetCookie()[0].split(';')[0];
    this.s = io(PUB, { transports: ['websocket'], forceNew: true, extraHeaders: { cookie } });
    this.s.onAny((ev, ...a) => this.frames.push(`${ev} ${JSON.stringify(a)}`));
    this.s.on('snap', (v: View) => { this.v = v; void this.react(); });
    this.s.on('connect', () => void call(this.s, 'join', { code: this.code, as: 'player' }));
    await new Promise<void>((ok) => this.s.once('snap', () => ok()));
    const c = await call(this.s, 'cmd', { cmd: { t: 'claim', seat: this.seat, nick: this.nick } });
    if (!c.ok) throw new Error(`claim ${this.seat}: ${c.error}`);
  }
  cmd(c: object) { return call(this.s, 'cmd', { cmd: c }); }
  ready() { return this.cmd({ t: 'ready', ready: true }); }
  get card() { return this.v?.me?.card ?? null; }

  private async react() {
    const v = this.v;
    const m = v?.match;
    const card = v?.me?.card;
    if (!v || !m || !card || m.paused) return;
    const key = `${m.phaseId}`;
    if (this.done.has(key)) return;
    if (m.phase === 'deal' && !card.acked) { this.done.add(key); await this.cmd({ t: 'play', cmd: { t: 'ack' } }); }
    if (!card.alive) return;
    if (m.phase === 'malam') {
      this.done.add(key);
      const choice = (this.policy.night ?? defaultNight)(this, v);
      if (choice) for (const [k, val] of Object.entries(choice)) {
        if (k === 'mark') { await this.cmd({ t: 'play', cmd: { t: 'mark', target: val } }); continue; }
        if (k === 'will') { await this.cmd({ t: 'play', cmd: { t: 'will', text: val } }); continue; }
        const r = await this.cmd({ t: 'play', cmd: { t: 'night', phaseId: m.phaseId, choice: { [k]: val } } });
        if (!r.ok) this.errors.push(`${card.role} ${k}: ${r.error}`);
      }
    }
    if (m.phase === 'ramalan' && card.role === 'juruRamal' && (card.predictions?.length ?? 0) < 2) {
      this.done.add(key);
      const t = alive(v).filter((s) => s !== this.seat)[0];
      await this.cmd({ t: 'play', cmd: { t: 'predict', phaseId: m.phaseId, target: t } });
    }
    if ((m.phase === 'voting' || m.phase === 'votingUlang') && !card.ballot) {
      this.done.add(key);
      const choice = (this.policy.vote ?? defaultVote)(this, v);
      await this.cmd({ t: 'play', cmd: { t: 'vote', phaseId: m.phaseId, choice } });
    }
  }
  close() { this.s?.close(); }
}

export const alive = (v: View) => v.seats.filter((s) => s.alive).map((s) => s.n);

export function nonWolves(b: Bot, v: View) {
  const wolves = new Set((b.card?.pack ?? []).map((p) => p.seat));
  return alive(v).filter((s) => !wolves.has(s));
}

/** Malam bawaan: lokasi menurut kursi, kawanan sepakat pada non-serigala terendah, penyidik memilih acak. */
export function defaultNight(b: Bot, v: View): object {
  const card = b.card!;
  const m = v.match!;
  const out: Record<string, unknown> = {};
  const others = alive(v).filter((s) => s !== b.seat);
  if (m.mode === 'jejak') out.loc = LOCATIONS[(b.seat + m.round) % 4];
  else out.lantern = true;
  if (isWolf(card.role)) out.wolf = nonWolves(b, v)[0];
  switch (card.role) {
    case 'penjaga': out.target = others.filter((s) => s !== card.guardLast).at(-1); break;
    case 'penerawang': out.target = others[m.round % others.length]; break;
    case 'peramu': if (m.round === 2) out.target = b.seat; break;
    case 'juruTambat': out.place = 'balai'; break;
    case 'pembacaArus': if (others.length >= 2) out.pair = [others[0], others[1]]; break;
    case 'serigalaPengendus': out.target = others.at(-1); break;
    case 'serigalaPengabur': if (m.round === 2) out.use = true; break;
    case 'serigalaKabut': if (m.round === 3) out.use = true; break;
    case 'serigalaPelintas': if (m.round === 1 && out.loc) out.loc2 = LOCATIONS[(LOCATIONS.indexOf(out.loc as never) + 1) % 4]; break;
    case 'pemburu': out.mark = others.at(-1); break;
    case 'juruWasiat': out.will = `Wasiat ${b.nick}: perhatikan siapa yang diam.`; break;
  }
  return out;
}

/** Voting bawaan: semua memilih kursi hidup terendah selain dirinya. */
export function defaultVote(b: Bot, v: View): number | 'abstain' {
  const opts = (v.match!.candidates ?? alive(v)).filter((s) => s !== b.seat);
  return opts[0] ?? 'abstain';
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
