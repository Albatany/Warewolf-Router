import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startServer, type RunningServer } from '../../src/server/app';
import type { RoleId } from '../../src/shared/roles';
import type { OperatorSnapshot, View } from '../../src/shared/views';

const KEY = 'kunci-uji-operator-1234567890';
let now = 1_800_000_000_000;
const dirs: string[] = [];

async function boot(dataDir?: string): Promise<{ srv: RunningServer; dir: string }> {
  const dir = dataDir ?? mkdtempSync(join(tmpdir(), 'mds-'));
  if (!dataDir) dirs.push(dir);
  const srv = await startServer({ lanHost: '127.0.0.1', publicPort: 0, opPort: 0, dataDir: dir, distDir: join(dir, 'none'), operatorKey: KEY, now: () => now, log: () => {} });
  return { srv, dir };
}

interface Client { s: Socket; frames: string[]; last: () => View | null; cookie: string }

function connect(url: string, cookie = ''): Promise<Client> {
  return new Promise((ok, bad) => {
    const s = io(url, { transports: ['websocket'], forceNew: true, extraHeaders: cookie ? { cookie } : {}, reconnection: false });
    const frames: string[] = [];
    let last: View | null = null;
    s.onAny((ev, ...args) => { frames.push(`${ev} ${JSON.stringify(args)}`); if (ev === 'snap') last = args[0]; });
    s.on('connect', () => ok({ s, frames, last: () => last, cookie }));
    s.on('connect_error', bad);
  });
}

const call = <T = { ok: boolean; error?: string; receipt?: string; code?: string; tableId?: string }>(c: Client, ev: string, p: unknown) =>
  new Promise<T>((ok) => c.s.emit(ev, p, ok));
const settle = () => new Promise((r) => setTimeout(r, 60));

async function device(srv: RunningServer, code: string) {
  const r = await fetch(`${srv.publicUrl}/m/${code}`);
  return r.headers.getSetCookie()[0].split(';')[0];
}

async function operator(srv: RunningServer): Promise<Client & { snap: () => OperatorSnapshot | null }> {
  const r = await fetch(`${srv.opUrl}/api/op/login`, { method: 'POST', body: JSON.stringify({ key: KEY }), headers: { 'content-type': 'application/json' } });
  expect(r.status).toBe(200);
  const cookie = r.headers.getSetCookie()[0].split(';')[0];
  const c = await connect(srv.opUrl, cookie);
  let snap: OperatorSnapshot | null = null;
  c.s.on('opsnap', (x) => (snap = x));
  await call(c, 'op:hello', {});
  return Object.assign(c, { snap: () => snap });
}

function timeout(srv: RunningServer, tableId: string) {
  const m = srv.hub.tables.get(tableId)!.match!;
  now = m.deadline!;
  return srv.hub.dispatch(tableId, { t: 'play', cmd: { t: 'timeout', phaseId: m.phaseId } }, { kind: 'system' });
}

const NAMES = ['Raka', 'Dini', 'Ayu', 'Sari', 'Tono', 'Bima', 'Bayu', 'Joko', 'Wati', 'Eko'];
const ROLES: RoleId[] = ['serigalaPelintas', 'saksiRonda', 'juruTambat', 'warga', 'penjaga', 'warga', 'warga', 'serigalaKawanan', 'warga', 'warga'];

describe('server & jaringan', () => {
  let srv: RunningServer;
  let dir: string;
  let op: Awaited<ReturnType<typeof operator>>;
  const players: Client[] = [];
  let spectator: Client;
  let tableA = '', codeA = '', tableB = '', codeB = '';
  let specB: Client;

  beforeAll(async () => {
    ({ srv, dir } = await boot());
    op = await operator(srv);
  });
  afterAll(async () => {
    for (const p of players) p.s.close();
    await srv?.close();
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
  });

  it('pintu operator menolak tanpa login, Host asing, dan origin asing', async () => {
    expect((await fetch(`${srv.opUrl}/`, { redirect: 'manual' })).status).toBe(302);
    expect((await fetch(`${srv.opUrl}/api/x`)).status).toBe(401);
    const bad = await fetch(`${srv.opUrl}/api/op/login`, { method: 'POST', body: JSON.stringify({ key: 'salah' }) });
    expect(bad.status).toBe(401);
    await expect(connect(srv.opUrl)).rejects.toBeTruthy();
    const http = await import('node:http');
    const port = new URL(srv.opUrl).port;
    const status = await new Promise<number>((ok) => http.get({ host: '127.0.0.1', port, path: '/', headers: { host: 'evil.example:80' } }, (r) => ok(r.statusCode!)));
    expect(status).toBe(421);
    const evil = await fetch(`${srv.opUrl}/api/op/login`, { method: 'POST', body: JSON.stringify({ key: KEY }), headers: { origin: 'http://evil.example' } });
    expect(evil.status).toBe(403);
  });

  it('dua meja: membuat, duduk, verifikasi, siap, mulai', async () => {
    const a = await call(op, 'op:create', { name: 'Meja Dermaga', seats: 10 });
    const b = await call(op, 'op:create', { name: 'Meja Balai', seats: 8 });
    tableA = a.tableId!; codeA = a.code!; tableB = b.tableId!; codeB = b.code!;
    const list = await (await fetch(`${srv.publicUrl}/api/tables`)).json();
    expect(list.map((x: { code: string }) => x.code).sort()).toEqual([codeA, codeB].sort());
    for (let i = 0; i < 10; i++) {
      const c = await connect(srv.publicUrl, await device(srv, codeA));
      expect((await call(c, 'join', { code: codeA, as: 'player' })).ok).toBe(true);
      expect(await call(c, 'cmd', { cmd: { t: 'claim', seat: i + 1, nick: NAMES[i] } })).toMatchObject({ ok: true });
      players.push(c);
    }
    // nama yang disalin tidak memberi kepemilikan kursi
    const copycat = await connect(srv.publicUrl, await device(srv, codeA));
    await call(copycat, 'join', { code: codeA, as: 'player' });
    expect((await call(copycat, 'cmd', { cmd: { t: 'claim', seat: 1, nick: 'Raka' } })).ok).toBe(false);
    copycat.s.close();
    expect((await call(players[0], 'cmd', { cmd: { t: 'ready', ready: true } })).error).toMatch(/Frontman/);
    for (let i = 1; i <= 10; i++) expect((await call(op, 'op:cmd', { tableId: tableA, cmd: { t: 'verify', seat: i, ok: true } })).ok).toBe(true);
    for (const p of players) expect((await call(p, 'cmd', { cmd: { t: 'ready', ready: true } })).ok).toBe(true);
    // perubahan konfigurasi membatalkan siap
    await call(op, 'op:cmd', { tableId: tableA, cmd: { t: 'timers', timers: { night: 50 } } });
    await settle();
    expect(players[0].last()!.seats.every((s) => !s.ready)).toBe(true);
    for (const p of players) await call(p, 'cmd', { cmd: { t: 'ready', ready: true } });
    expect((await call(op, 'op:cmd', { tableId: tableA, cmd: { t: 'start' } })).ok).toBe(true);
    // Paksa peran sesuai ronde pembanding (pengacakan diuji di tes mesin).
    const m = srv.hub.tables.get(tableA)!.match!;
    ROLES.forEach((r, i) => (m.role[i + 1] = r));
    spectator = await connect(srv.publicUrl, await device(srv, codeA));
    await call(spectator, 'join', { code: codeA, as: 'spectator' });
    // Meja lain tidak bisa diklaim setelah mulai.
    const late = await connect(srv.publicUrl, await device(srv, codeA));
    await call(late, 'join', { code: codeA, as: 'player' });
    expect((await call(late, 'cmd', { cmd: { t: 'claim', seat: 3, nick: 'Telat' } })).error).toMatch(/menonton/);
    late.s.close();
    specB = await connect(srv.publicUrl, await device(srv, codeB));
    await call(specB, 'join', { code: codeB, as: 'spectator' });
  });

  it('ronde pembanding lewat soket: empat sudut pandang berbeda', async () => {
    for (const p of players) await call(p, 'cmd', { cmd: { t: 'play', cmd: { t: 'ack' } } });
    expect(srv.hub.tables.get(tableA)!.match!.phase).toBe('senja');
    timeout(srv, tableA);
    const pid = srv.hub.tables.get(tableA)!.match!.phaseId;
    const night = (i: number, choice: object) => call(players[i - 1], 'cmd', { cmd: { t: 'play', cmd: { t: 'night', phaseId: pid, choice } } });
    expect(await night(1, { loc: 'dermaga', loc2: 'balai', wolf: 4 })).toMatchObject({ ok: true });
    await night(2, { loc: 'dermaga' });
    await night(3, { place: 'dermaga' });
    await night(5, { target: 4 });
    await night(6, { loc: 'balai' });
    await night(7, { loc: 'balai' });
    await night(8, { loc: 'pasar', wolf: 4 });
    // Kiriman berulang tetap aman.
    await night(8, { loc: 'pasar', wolf: 4 });
    // Pemain bukan serigala tidak bisa ikut suara kawanan.
    expect((await night(9, { wolf: 4 })).ok).toBe(false);
    await settle();
    // Kawanan melihat pilihan sesama; warga tidak.
    const raka = players[0].last()!.me!.card!;
    expect(raka.pack!.map((p) => p.wolf)).toEqual([4, 4]);
    expect(players[3].last()!.me!.card!.pack).toBeNull();
    // Undian publik: saksi 1 kandidat → 0, lokasi indeks 1 → Balai.
    const q = [0, 1];
    const orig = srv.hub.rng.int;
    (srv.hub as unknown as { rng: { int: (n: number) => number } }).rng.int = (n: number) => (q.length ? q.shift()! % n : orig(n));
    timeout(srv, tableA);
    srv.hub.rng.int = orig;
    await settle();
    const spec = spectator.last()!;
    expect(spec.match!.phase).toBe('fajar');
    expect(spec.match!.announce).toEqual({ kind: 'dawn', round: 1, victims: [], trail: { loc: 'balai', count: 3 }, wills: [] });
    expect(spec.me).toBeNull();
    const dini = players[1].last()!.me!.card!;
    const ayu = players[2].last()!.me!.card!;
    expect(dini.inbox.map((x) => x.text)).toEqual(['Di Dermaga kamu melihat Raka.']);
    expect(ayu.inbox.map((x) => x.text)).toEqual(['Dermaga disinggahi 2 orang.']);
    expect(players[0].last()!.me!.card!.inbox).toEqual([]);
    const views = [spectator, players[1], players[2], players[0]].map((c) => JSON.stringify({ me: c.last()!.me, a: c.last()!.match!.announce }));
    expect(new Set(views).size).toBe(4);
    // Privasi: penonton tidak pernah menerima kartu, hasil pribadi, atau kawanan.
    const leak = spectator.frames.join('\n');
    for (const bad of ['"card":{', 'melihat Raka', 'disinggahi 2', '"pack"', '"inbox"', '"role":"', 'saksiRonda","team']) expect(leak).not.toContain(bad);
    // Meja lain tidak menerima apa pun dari meja A.
    const other = specB.frames.join('\n');
    for (const n of NAMES) expect(other).not.toContain(`"${n}"`);
    // Rekap lengkap terkunci sebelum selesai.
    expect((await fetch(`${srv.publicUrl}/api/rekap/${codeA}`)).status).toBe(403);
  });

  it('voting 4–4–2 lalu 5–5 tanpa eliminasi; malam kedua mulai', async () => {
    timeout(srv, tableA); // ramalan
    timeout(srv, tableA); // musyawarah
    expect((await call(op, 'op:cmd', { tableId: tableA, cmd: { t: 'play', cmd: { t: 'skip' } } })).ok).toBe(true);
    const vote = async (i: number, choice: number | 'abstain') => {
      const pid = srv.hub.tables.get(tableA)!.match!.phaseId;
      return call(players[i - 1], 'cmd', { cmd: { t: 'play', cmd: { t: 'vote', phaseId: pid, choice } } });
    };
    const r = await vote(2, 1);
    expect(r.receipt).toMatch(/^[A-Z0-9_-]{6}$/);
    expect((await vote(2, 1)).receipt).toBe(r.receipt); // klik ganda
    await settle();
    // Refresh sesudah vote: tab baru di HP yang sama melihat tanda terima yang sama.
    const tab2 = await connect(srv.publicUrl, players[1].cookie);
    await call(tab2, 'join', { code: codeA, as: 'player' });
    await settle();
    expect(tab2.last()!.me!.card!.ballot!.receipt).toBe(r.receipt);
    expect((await call(tab2, 'cmd', { cmd: { t: 'play', cmd: { t: 'vote', phaseId: srv.hub.tables.get(tableA)!.match!.phaseId, choice: 6 } } })).error).toMatch(/terkunci/);
    tab2.s.close();
    // Tidak ada hitungan sementara publik.
    expect(JSON.stringify(spectator.last())).not.toContain('"ballot"');
    for (const i of [3, 4, 5]) await vote(i, 1);
    for (const i of [1, 7, 8, 9]) await vote(i, 6);
    await vote(6, 'abstain');
    await vote(10, 'abstain');
    await settle();
    expect(spectator.last()!.match!.phase).toBe('seri');
    expect(spectator.last()!.match!.announce).toMatchObject({ kind: 'tie', tie: [1, 6] });
    timeout(srv, tableA); // pembelaan
    timeout(srv, tableA); // voting ulang
    for (const i of [2, 3, 4, 5, 6]) await vote(i, 1);
    for (const i of [1, 7, 8, 9, 10]) await vote(i, 6);
    await settle();
    expect(spectator.last()!.match!.announce).toMatchObject({ kind: 'verdict', result: 'tie', eliminated: null });
    timeout(srv, tableA); // senja
    timeout(srv, tableA); // malam 2
    await settle();
    expect(spectator.last()!.match).toMatchObject({ phase: 'malam', round: 2 });
    expect(spectator.last()!.seats.every((s) => s.alive)).toBe(true);
  });

  it('jeda membekukan waktu; ganti HP mencabut sesi lama secara atomik', async () => {
    now += 10_000;
    await call(op, 'op:cmd', { tableId: tableA, cmd: { t: 'play', cmd: { t: 'pause' } } });
    await settle();
    expect(spectator.last()!.match!.paused).toBe(true);
    const frozen = spectator.last()!.match!.remainingMs;
    now += 60_000;
    expect((await call(players[3], 'cmd', { cmd: { t: 'play', cmd: { t: 'night', phaseId: srv.hub.tables.get(tableA)!.match!.phaseId, choice: { lantern: true } } } })).error).toMatch(/dijeda/);
    await call(op, 'op:cmd', { tableId: tableA, cmd: { t: 'play', cmd: { t: 'resume' } } });
    expect(srv.hub.tables.get(tableA)!.match!.deadline).toBe(now + frozen!);

    const p = await call(op, 'op:pair', { tableId: tableA, seat: 4 });
    expect(p.code).toMatch(/^\d{6}$/);
    const newPhone = await connect(srv.publicUrl, await device(srv, codeA));
    await call(newPhone, 'join', { code: codeA, as: 'player' });
    let revoked = false;
    players[3].s.on('revoked', () => (revoked = true));
    expect((await call(newPhone, 'pair', { code: '000000' })).ok).toBe(false);
    expect((await call(newPhone, 'pair', { code: p.code })).ok).toBe(true);
    expect((await call(newPhone, 'pair', { code: p.code })).ok).toBe(false); // sekali pakai
    await settle();
    expect(revoked).toBe(true);
    expect(players[3].s.connected).toBe(false);
    expect(newPhone.last()!.me!.seat).toBe(4);
    expect(newPhone.last()!.me!.card!.role).toBe('warga');
    // HP lama (cookie lama) tidak lagi memegang kursi.
    const old = await connect(srv.publicUrl, players[3].cookie);
    await call(old, 'join', { code: codeA, as: 'player' });
    await settle();
    expect(old.last()!.me).toBeNull();
    old.s.close();
    players[3] = newPhone;
  });

  it('restart server memulihkan meja dalam keadaan jeda tanpa menjalankan fase yang terlewat', async () => {
    const before = srv.hub.tables.get(tableA)!.match!;
    const phaseId = before.phaseId;
    for (const p of players) p.s.close();
    spectator.s.close(); specB.s.close(); op.s.close();
    await srv.close();
    now += 10 * 60_000; // server mati 10 menit
    ({ srv } = await boot(dir));
    const m = srv.hub.tables.get(tableA)!.match!;
    expect(m.phaseId).toBe(phaseId);
    expect(m.paused).toBe(true);
    expect(m.remaining).toBeGreaterThanOrEqual(5_000);
    expect(srv.hub.tables.get(tableB)!.match).toBeNull();
    op = await operator(srv);
    expect(op.snap()!.tables.map((t) => t.table.code).sort()).toEqual([codeA, codeB].sort());
    // Panel operator tidak membuka peran sebelum akhir.
    expect(JSON.stringify(op.snap())).not.toMatch(/"role":"|"card":\{/);
    // Akhiri dengan konfirmasi (dibatalkan, tanpa pemenang rekaan) → rekap terbuka.
    await call(op, 'op:cmd', { tableId: tableA, cmd: { t: 'play', cmd: { t: 'abort' } } });
    const rk = await (await fetch(`${srv.publicUrl}/api/rekap/${codeA}`)).json();
    expect(rk.outcome.winner).toBe('dibatalkan');
    expect(rk.roles).toHaveLength(10);
  });
});
