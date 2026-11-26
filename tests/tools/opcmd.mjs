// Alat uji: kirim perintah operator ke satu meja.
// Pemakaian: node tests/tools/opcmd.mjs <opUrl> <operatorKey> <kodeMeja> '<json perintah>' ['<json perintah>' ...]
import { io } from 'socket.io-client';

const [opUrl, key, code, ...cmds] = process.argv.slice(2);
const r = await fetch(`${opUrl}/api/op/login`, { method: 'POST', body: JSON.stringify({ key }) });
const cookie = r.headers.getSetCookie()[0].split(';')[0];
const s = io(opUrl, { transports: ['websocket'], extraHeaders: { cookie } });
await new Promise((ok) => s.on('connect', ok));
const snapP = new Promise((ok) => s.once('opsnap', ok));
s.emit('op:hello', {}, () => {});
const snap = await snapP;
const t = snap.tables.find((x) => x.table.code === code);
if (!t) { console.error('meja tidak ada'); process.exit(1); }
for (const c of cmds) console.log(c, '→', JSON.stringify(await new Promise((ok) => s.emit('op:cmd', { tableId: t.table.id, cmd: JSON.parse(c) }, ok))));
process.exit(0);
