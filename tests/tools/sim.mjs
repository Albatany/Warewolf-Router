// Alat uji: isi satu meja dengan bot pemain lewat soket asli.
// Pemakaian: node tests/tools/sim.mjs <publicUrl> <opUrl> <operatorKey> [jumlah] [namaMeja] [skipSeat]
import { io } from 'socket.io-client';

const [pub, opUrl, key, nArg = '10', name = 'Meja Simulasi', skipArg = '0'] = process.argv.slice(2);
const n = Number(nArg);
const skip = Number(skipArg); // kursi yang dibiarkan kosong untuk manusia (0 = tidak ada)
const NAMES = ['Raka', 'Dini', 'Ayu', 'Sari', 'Tono', 'Bima', 'Bayu', 'Joko', 'Wati', 'Eko', 'Lina', 'Rudi', 'Maya', 'Hadi', 'Nur', 'Putu'];

const call = (s, ev, p) => new Promise((ok) => s.emit(ev, p, ok));
const connect = (url, cookie) => new Promise((ok, bad) => {
  const s = io(url, { transports: ['websocket'], forceNew: true, extraHeaders: cookie ? { cookie } : {} });
  s.on('connect', () => ok(s));
  s.on('connect_error', bad);
});

const login = await fetch(`${opUrl}/api/op/login`, { method: 'POST', body: JSON.stringify({ key }), headers: { 'content-type': 'application/json' } });
const opCookie = login.headers.getSetCookie()[0].split(';')[0];
const op = await connect(opUrl, opCookie);
await call(op, 'op:hello', {});
const t = await call(op, 'op:create', { name, seats: n });
console.log(JSON.stringify({ tableId: t.tableId, code: t.code }));
const bots = [];
for (let i = 1; i <= n; i++) {
  if (i === skip) continue;
  const r = await fetch(`${pub}/m/${t.code}`);
  const cookie = r.headers.getSetCookie()[0].split(';')[0];
  const s = await connect(pub, cookie);
  await call(s, 'join', { code: t.code, as: 'player' });
  await call(s, 'cmd', { cmd: { t: 'claim', seat: i, nick: NAMES[i - 1] } });
  await call(op, 'op:cmd', { tableId: t.tableId, cmd: { t: 'verify', seat: i, ok: true } });
  await call(s, 'cmd', { cmd: { t: 'ready', ready: true } });
  bots.push({ s, seat: i, cookie });
}
console.log(`bots siap: ${bots.length}`);
if (process.env.KEEP !== '1') process.exit(0);
