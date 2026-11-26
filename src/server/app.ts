import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server as HttpServer, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import QRCode from 'qrcode';
import { Server as IOServer, type Socket } from 'socket.io';
import type { Rng, Seat } from '../shared/engine';
import { seatOfDevice, type TableCmd, type TableState } from '../shared/table';
import type { OperatorSnapshot, OperatorTable, View } from '../shared/views';
import { Hub } from './hub';
import { buildView, type Presence } from './project';
import { Store } from './store';

export interface ServerConfig {
  lanHost: string;
  publicPort: number;
  opPort: number;
  dataDir: string;
  distDir: string;
  operatorKey: string;
  now?: () => number;
  rng?: Rng;
  speed?: number;
  log?: (msg: string) => void;
}

export interface RunningServer {
  hub: Hub;
  publicUrl: string;
  opUrl: string;
  close(): Promise<void>;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
};

const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' ws: wss:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'self'";

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

function cookies(req: IncomingMessage): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function safeEq(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Ember token sederhana untuk membatasi laju aksi per koneksi. */
function bucket(rate = 8, burst = 24) {
  let tokens = burst, last = Date.now();
  return () => {
    const now = Date.now();
    tokens = Math.min(burst, tokens + ((now - last) / 1000) * rate);
    last = now;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}

type Kind = View['kind'];
interface SockData { tableId?: string; kind?: Kind; device?: string | null; op?: boolean; allow?: () => boolean; pairTries?: number[] }

const PLAYER_CMDS = new Set(['claim', 'leave', 'ready', 'pkgVote', 'play']);
const PLAYER_PLAY = new Set(['ack', 'night', 'mark', 'will', 'predict', 'vote']);
const OP_CMDS = new Set(['verify', 'kick', 'seats', 'path', 'compose', 'openVote', 'closeVote', 'pickPkg', 'timers', 'rename', 'start', 'rematch', 'close', 'play']);
const OP_PLAY = new Set(['pause', 'resume', 'abort', 'skip']);

export async function startServer(cfg: ServerConfig): Promise<RunningServer> {
  const log = cfg.log ?? ((m: string) => console.log(m));
  const store = new Store(join(cfg.dataDir, 'malam.db'));
  const hub = new Hub(store, { now: cfg.now, rng: cfg.rng, speed: cfg.speed });
  hub.load();
  const distDir = resolve(cfg.distDir);
  const opSession = createHmac('sha256', cfg.operatorKey).update('operator-session-v1').digest('base64url');

  let publicBase = '';
  let opBase = '';
  let opPort = cfg.opPort;

  // ---------- perangkat (sesi pemain) ----------
  function deviceFromReq(req: IncomingMessage): string | null {
    const tok = cookies(req).mds_dev;
    return tok && /^[A-Za-z0-9_-]{20,64}$/.test(tok) ? store.deviceFor(sha(tok)) : null;
  }
  function ensureDevice(req: IncomingMessage, res: ServerResponse) {
    if (deviceFromReq(req)) return;
    const tok = randomBytes(32).toString('base64url');
    store.addDevice(sha(tok), randomBytes(9).toString('base64url'), Date.now());
    res.setHeader('Set-Cookie', `mds_dev=${tok}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000`);
  }
  const isOp = (req: IncomingMessage) => safeEq(cookies(req).mds_op ?? '', opSession);
  const opHosts = () => [`127.0.0.1:${opPort}`, `localhost:${opPort}`];
  const opOrigins = () => opHosts().map((h) => `http://${h}`);

  // ---------- HTTP ----------
  function send(res: ServerResponse, code: number, body: string | Buffer, type = 'text/plain; charset=utf-8', extra: Record<string, string> = {}) {
    res.writeHead(code, {
      'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': CSP, 'Cache-Control': 'no-store', ...extra,
    });
    res.end(body);
  }
  const json = (res: ServerResponse, code: number, data: unknown) => send(res, code, JSON.stringify(data), 'application/json');

  function serveFile(res: ServerResponse, rel: string, head = false): boolean {
    if (rel.endsWith('.map')) return false;
    const p = normalize(join(distDir, rel));
    if (!p.startsWith(distDir + sep)) return false;
    if (!existsSync(p) || !statSync(p).isFile()) return false;
    const immutable = rel.startsWith('/assets/');
    res.writeHead(200, {
      'Content-Type': MIME[extname(p)] ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff',
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache', 'Referrer-Policy': 'no-referrer',
    });
    res.end(head ? undefined : readFileSync(p));
    return true;
  }

  function page(res: ServerResponse, file: 'index.html' | 'operator.html') {
    const p = join(distDir, file);
    if (!existsSync(p)) return send(res, 503, 'Build belum ada. Jalankan "npm run build" saat masih online.');
    send(res, 200, readFileSync(p), MIME['.html'], { 'Cache-Control': 'no-cache' });
  }

  async function common(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
    if (url.pathname === '/api/health') { json(res, 200, { app: 'malam-di-seberang', pid: process.pid, publicUrl: publicBase }); return true; }
    if (url.pathname === '/api/tables') {
      json(res, 200, hub.activeTables().map((t) => ({ code: t.code, name: t.name, phase: t.match?.phase ?? 'lobi', seats: t.config.seatCount })));
      return true;
    }
    const qr = /^\/api\/qr\/([A-Z]{4})\.svg$/.exec(url.pathname);
    if (qr) {
      const t = hub.byCode(qr[1]);
      if (!t) { send(res, 404, 'Meja tidak ada'); return true; }
      const svg = await QRCode.toString(`${publicBase}/m/${t.code}`, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#101B23', light: '#F4E9CF' } });
      send(res, 200, svg, MIME['.svg'], { 'Cache-Control': 'no-cache' });
      return true;
    }
    const rk = /^\/api\/rekap\/([A-Z]{4})$/.exec(url.pathname);
    if (rk) {
      const t = hub.byCode(rk[1]);
      const m = t?.match;
      if (!m || m.phase !== 'akhir') { json(res, 403, { error: 'Rekap lengkap baru tersedia setelah pertandingan resmi berakhir.' }); return true; }
      json(res, 200, { matchId: m.id, outcome: m.outcome, roles: m.seats.map((s) => ({ seat: s, nick: m.nick[s], role: m.role[s], alive: m.alive[s], death: m.death[s] ?? null })) });
      return true;
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (url.pathname.startsWith('/assets/') || /^\/[\w.-]+\.(svg|png|ico|txt|webmanifest)$/.test(url.pathname)) {
        if (serveFile(res, url.pathname, req.method === 'HEAD')) return true;
        send(res, 404, 'Tidak ada');
        return true;
      }
    }
    return false;
  }

  const pubHttp = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://x');
      if (await common(req, res, url)) return;
      if (req.method === 'GET' && (url.pathname === '/' || /^\/(m|layar)\/[A-Za-z]{4}\/?$/.test(url.pathname) || url.pathname === '/sambut')) {
        ensureDevice(req, res);
        return page(res, 'index.html');
      }
      send(res, 404, 'Halaman tidak ada.');
    } catch (e) {
      log(`HTTP error: ${(e as Error).message}`);
      if (!res.headersSent) send(res, 500, 'Galat server.');
    }
  });

  const opHttp = createServer(async (req, res) => {
    try {
      if (!opHosts().includes(req.headers.host ?? '')) return send(res, 421, 'Host tidak dikenal.');
      const url = new URL(req.url ?? '/', 'http://x');
      if (url.pathname === '/api/op/login' && req.method === 'POST') {
        const origin = req.headers.origin;
        if (origin && !opOrigins().includes(origin)) return json(res, 403, { error: 'Origin ditolak.' });
        let body = '';
        for await (const chunk of req) { body += chunk; if (body.length > 1024) return json(res, 413, { error: 'Terlalu besar.' }); }
        let key = '';
        try { key = String(JSON.parse(body).key ?? ''); } catch { /* biarkan kosong */ }
        if (!safeEq(key, cfg.operatorKey)) return json(res, 401, { error: 'Kunci operator salah.' });
        res.setHeader('Set-Cookie', `mds_op=${opSession}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400`);
        return json(res, 200, { ok: true });
      }
      if (url.pathname === '/masuk') return page(res, 'operator.html');
      if (await common(req, res, url)) return;
      if (!isOp(req)) {
        if (url.pathname.startsWith('/api/')) return json(res, 401, { error: 'Perlu login operator.' });
        res.writeHead(302, { Location: '/masuk' });
        return res.end();
      }
      if (req.method === 'GET' && url.pathname === '/') return page(res, 'operator.html');
      if (req.method === 'GET' && /^\/layar\/[A-Za-z]{4}\/?$/.test(url.pathname)) return page(res, 'index.html');
      send(res, 404, 'Halaman tidak ada.');
    } catch (e) {
      log(`HTTP op error: ${(e as Error).message}`);
      if (!res.headersSent) send(res, 500, 'Galat server.');
    }
  });

  // ---------- Socket.IO ----------
  const ioOpts = { serveClient: false, maxHttpBufferSize: 16_384, pingInterval: 10_000, pingTimeout: 8_000 };
  const pubIo = new IOServer(pubHttp, {
    ...ioOpts,
    allowRequest: (req, cb) => {
      const o = req.headers.origin;
      cb(null, !o || o === `http://${req.headers.host}`);
    },
  });
  const opIo = new IOServer(opHttp, {
    ...ioOpts,
    allowRequest: (req, cb) => {
      const o = req.headers.origin;
      cb(null, opHosts().includes(req.headers.host ?? '') && (!o || opOrigins().includes(o)) && isOp(req));
    },
  });

  const audioOwner = new Map<string, string>(); // tableId -> socket.id

  function roomSockets(tableId: string): Socket[] {
    const out: Socket[] = [];
    for (const io of [pubIo, opIo]) {
      const ids = io.sockets.adapter.rooms.get(`t:${tableId}`);
      if (ids) for (const id of ids) { const s = io.sockets.sockets.get(id); if (s) out.push(s); }
    }
    return out;
  }

  function presence(t: TableState): Presence {
    const socks = roomSockets(t.id);
    const online = new Set<Seat>();
    let spectators = 0;
    for (const s of socks) {
      const d = s.data as SockData;
      const seat = d.device ? seatOfDevice(t, d.device) : null;
      if (d.kind === 'player' && seat != null) online.add(seat);
      else if (d.kind === 'spectator' || d.kind === 'player') spectators++;
    }
    return { online: (n) => online.has(n), spectators };
  }

  function viewFor(s: Socket, t: TableState, p: Presence): View {
    const d = s.data as SockData;
    const kind: Kind = d.kind ?? 'spectator';
    const seat = kind === 'player' && d.device ? seatOfDevice(t, d.device) : null;
    return buildView(t, kind, seat, {
      now: hub.now(), version: hub.versions.get(t.id) ?? 0, presence: p, audio: audioOwner.get(t.id) === s.id,
    });
  }

  function opTable(t: TableState): OperatorTable {
    const p = presence(t);
    const socks = roomSockets(t.id);
    const base = buildView(t, 'operator', null, { now: hub.now(), version: hub.versions.get(t.id) ?? 0, presence: p, audio: false });
    return {
      ...base,
      opSeats: base.seats.map((s) => {
        const owner = t.seats[s.n - 1].owner;
        return { ...s, device: owner ? owner.slice(0, 4) : null, connections: owner ? socks.filter((x) => (x.data as SockData).device === owner).length : 0 };
      }),
      pairing: hub.pairingsFor(t.id),
      history: t.history,
      publicUrl: `${publicBase}/m/${t.code}`,
      createdAt: t.createdAt,
    };
  }

  function opSnapshot(sock: Socket): OperatorSnapshot {
    const tables = [...hub.tables.values()].filter((t) => !t.closed || (hub.now() - (t.log.at(-1)?.at ?? 0)) < 3_600_000)
      .sort((a, b) => a.createdAt - b.createdAt).map(opTable);
    const audioTable = [...audioOwner].find(([, sid]) => sid === sock.id)?.[0] ?? null;
    const ver = [...hub.versions.values()].reduce((a, b) => a + b, 0);
    return { v: ver, tables, lanUrl: publicBase, adminUrl: /^192\.168\.100\./.test(cfg.lanHost) ? 'http://192.168.100.1/' : null, audioTable };
  }

  function pushOp() {
    const ids = opIo.sockets.adapter.rooms.get('op');
    if (ids) for (const id of ids) { const s = opIo.sockets.sockets.get(id); if (s) s.emit('opsnap', opSnapshot(s)); }
  }

  function broadcast(tableId: string, revoked: string[]) {
    const t = hub.tables.get(tableId);
    if (!t) return;
    const socks = roomSockets(tableId);
    for (const s of socks) {
      const d = s.data as SockData;
      if (d.device && revoked.includes(d.device) && !d.op) {
        s.emit('revoked', { message: 'Kursimu dipindahkan ke HP lain oleh Frontman. Di HP ini kamu sekarang menonton.' });
        s.disconnect(true);
      }
    }
    const p = presence(t);
    for (const s of roomSockets(tableId)) {
      if (t.closed) { s.emit('gone'); continue; }
      s.emit('snap', viewFor(s, t, p));
    }
    pushOp();
  }
  hub.onChange(broadcast);

  function guard(s: Socket, ack: unknown): ((r: unknown) => void) | null {
    const cb = typeof ack === 'function' ? (ack as (r: unknown) => void) : () => {};
    if (!(s.data as SockData).allow!()) { cb({ ok: false, error: 'Terlalu cepat. Tunggu sebentar.' }); return null; }
    return cb;
  }

  function joinTable(s: Socket, code: unknown, as: unknown, ack: unknown) {
    const cb = guard(s, ack);
    if (!cb) return;
    const t = typeof code === 'string' ? hub.byCode(code) : null;
    if (!t) return cb({ ok: false, error: 'Meja tidak ditemukan.' });
    const kind: Kind = as === 'screen' ? 'screen' : as === 'player' ? 'player' : 'spectator';
    const d = s.data as SockData;
    if (d.tableId && d.tableId !== t.id) s.leave(`t:${d.tableId}`);
    d.tableId = t.id;
    d.kind = kind;
    s.join(`t:${t.id}`);
    cb({ ok: true });
    // Catatan operator: alamat perangkat yang bergabung (membantu diagnosa jaringan; tanpa token atau peran).
    if (!d.op) log(`[gabung] meja ${t.code} sebagai ${kind} dari ${s.handshake.address.replace(/^::ffff:/, '')}`);
    broadcast(t.id, []);
  }

  pubIo.on('connection', (s) => {
    const d = s.data as SockData;
    d.device = deviceFromReq(s.request);
    d.allow = bucket();
    s.on('join', (p: { code?: unknown; as?: unknown }, ack) => joinTable(s, p?.code, p?.as, ack));
    s.on('cmd', (p: { cmd?: TableCmd }, ack) => {
      const cb = guard(s, ack);
      if (!cb) return;
      const cmd = p?.cmd;
      if (!d.tableId || !d.device) return cb({ ok: false, error: 'Buka ulang halaman meja dulu.' });
      if (!cmd || typeof cmd !== 'object' || !PLAYER_CMDS.has(cmd.t)) return cb({ ok: false, error: 'Perintah tidak dikenal.' });
      if (cmd.t === 'play' && (!cmd.cmd || !PLAYER_PLAY.has(cmd.cmd.t))) return cb({ ok: false, error: 'Perintah tidak dikenal.' });
      cb(hub.dispatch(d.tableId, cmd, { kind: 'device', device: d.device }));
    });
    s.on('pair', (p: { code?: unknown }, ack) => {
      const cb = guard(s, ack);
      if (!cb) return;
      if (!d.tableId || !d.device) return cb({ ok: false, error: 'Buka ulang halaman meja dulu.' });
      const now = Date.now();
      d.pairTries = (d.pairTries ?? []).filter((x) => now - x < 60_000);
      if (d.pairTries.length >= 5) return cb({ ok: false, error: 'Terlalu banyak percobaan. Tunggu satu menit.' });
      d.pairTries.push(now);
      const r = hub.redeemPairing(String(p?.code ?? ''), d.device, d.tableId);
      cb(r);
    });
    s.on('audio', (p: { on?: boolean }) => {
      if (!d.tableId || d.kind !== 'screen') return;
      if (p?.on) audioOwner.set(d.tableId, s.id);
      else if (audioOwner.get(d.tableId) === s.id) audioOwner.delete(d.tableId);
      broadcast(d.tableId, []);
    });
    s.on('disconnect', () => {
      if (!d.tableId) return;
      if (audioOwner.get(d.tableId) === s.id) audioOwner.delete(d.tableId);
      broadcast(d.tableId, []);
    });
  });

  opIo.on('connection', (s) => {
    const d = s.data as SockData;
    d.op = true;
    d.allow = bucket(20, 60);
    d.device = null;
    s.on('join', (p: { code?: unknown; as?: unknown }, ack) => joinTable(s, p?.code, 'screen', ack));
    s.on('op:hello', (_p, ack) => {
      s.join('op');
      if (typeof ack === 'function') ack({ ok: true });
      s.emit('opsnap', opSnapshot(s));
    });
    s.on('op:create', (p: { name?: string; seats?: number }, ack) => {
      const cb = guard(s, ack);
      if (!cb) return;
      const t = hub.create(String(p?.name ?? 'Meja'), Number(p?.seats ?? 10));
      cb({ ok: true, tableId: t.id, code: t.code });
    });
    s.on('op:cmd', (p: { tableId?: string; cmd?: TableCmd }, ack) => {
      const cb = guard(s, ack);
      if (!cb) return;
      const cmd = p?.cmd;
      if (!p?.tableId || !cmd || !OP_CMDS.has(cmd.t)) return cb({ ok: false, error: 'Perintah tidak dikenal.' });
      if (cmd.t === 'play' && (!cmd.cmd || !OP_PLAY.has(cmd.cmd.t))) return cb({ ok: false, error: 'Perintah tidak dikenal.' });
      cb(hub.dispatch(p.tableId, cmd, { kind: 'operator' }));
    });
    s.on('op:pair', (p: { tableId?: string; seat?: number }, ack) => {
      const cb = guard(s, ack);
      if (!cb) return;
      const r = hub.createPairing(String(p?.tableId), Number(p?.seat));
      cb('error' in r ? { ok: false, error: r.error } : { ok: true, code: r.code });
    });
    s.on('op:audio', (p: { tableId?: string | null }) => {
      for (const [tid, sid] of audioOwner) if (sid === s.id) audioOwner.delete(tid);
      if (p?.tableId && hub.tables.has(p.tableId)) audioOwner.set(p.tableId, s.id);
      for (const t of hub.tables.values()) broadcast(t.id, []);
      pushOp();
    });
    s.on('disconnect', () => {
      for (const [tid, sid] of audioOwner) if (sid === s.id) { audioOwner.delete(tid); broadcast(tid, []); }
    });
  });

  const hb = setInterval(() => hub.heartbeat(), 5_000);
  const pairSweep = setInterval(() => pushOp(), 15_000);

  const listen = (srv: HttpServer, port: number, host: string) => new Promise<number>((ok, bad) => {
    srv.once('error', bad);
    srv.listen(port, host, () => { srv.off('error', bad); ok((srv.address() as { port: number }).port); });
  });
  const pubPort = await listen(pubHttp, cfg.publicPort, cfg.lanHost);
  opPort = await listen(opHttp, cfg.opPort, '127.0.0.1');
  publicBase = `http://${cfg.lanHost}:${pubPort}`;
  opBase = `http://127.0.0.1:${opPort}`;

  return {
    hub,
    publicUrl: publicBase,
    opUrl: opBase,
    async close() {
      clearInterval(hb);
      clearInterval(pairSweep);
      hub.stop();
      // Jangan kirim "server disconnect": klien harus tetap mencoba sambung lagi setelah restart.
      // Koneksi diputus paksa supaya proses tidak menunggu klien yang masih terhubung.
      const done = Promise.all([new Promise((r) => pubIo.close(() => r(null))), new Promise((r) => opIo.close(() => r(null)))]);
      pubHttp.closeAllConnections();
      opHttp.closeAllConnections();
      await done;
      store.close();
    },
  };
}
