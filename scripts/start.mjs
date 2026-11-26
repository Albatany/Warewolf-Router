// Launcher Malam di Seberang. Tidak mengunduh apa pun: hanya memeriksa, memilih IP LAN,
// menyalakan server produksi sebagai proses mandiri, lalu membuka panel operator.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { networkInterfaces, platform } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const args = process.argv.slice(2);
const argVal = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const PUBLIC_PORT = Number(argVal('--port') ?? 3210);
const OP_PORT = Number(argVal('--op-port') ?? 3211);
const noOpen = args.includes('--no-open');
const dataDir = join(root, 'data');
mkdirSync(dataDir, { recursive: true });
const say = (s = '') => console.log(s);
const fail = (s) => { console.error(`\n[!] ${s}\n`); process.exit(1); };

say('=== Malam di Seberang ===');

// 1. Runtime & hasil build (disiapkan saat online lewat Siapkan-Game).
const major = Number(process.versions.node.split('.')[0]);
if (major < 24) fail(`Node.js ${process.versions.node} terlalu lama. Pasang Node.js 24 LTS, lalu jalankan lagi.`);
for (const f of ['dist/server.mjs', 'dist/public/index.html', 'dist/public/operator.html', 'node_modules/socket.io/package.json', 'node_modules/qrcode/package.json']) {
  if (!existsSync(join(root, f))) fail(`Berkas ${f} belum ada. Saat masih online, jalankan "Siapkan-Game" sekali (npm ci + npm run build).`);
}

// 2. Pilih antarmuka LAN.
function kindOf(name) {
  if (/vpn|tun|tap|wg|tailscale|zerotier|ppp/i.test(name)) return 'VPN';
  if (/wi-?fi|wlan|wlo|wlp|wireless|nirkabel/i.test(name)) return 'Wi-Fi';
  if (/eth|^en|lan|ethernet|usb/i.test(name)) return 'Ethernet';
  return 'Lainnya';
}
const cands = [];
for (const [name, list] of Object.entries(networkInterfaces())) {
  for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) {
    cands.push({ name, ip: a.address, mask: a.netmask, kind: kindOf(name) });
  }
}
if (!cands.length) fail('Tidak ada alamat IPv4 LAN. Pastikan kabel Ethernet ke router Huawei terpasang dan mendapat IP (misalnya 192.168.100.x).');

const lanFile = join(dataDir, 'lan.json');
let saved = null;
try { saved = JSON.parse(readFileSync(lanFile, 'utf8')); } catch { /* belum ada */ }
let pick = null;
const forced = argVal('--ip');
if (forced) pick = cands.find((c) => c.ip === forced) ?? fail(`IP ${forced} tidak ada di laptop ini.`);
// Laptop tersambung lewat kabel DAN Wi-Fi ke jaringan yang sama: pakai Wi-Fi, karena HP ada di Wi-Fi
// dan sebagian router (mis. ONT ISP) memisahkan port kabel dari Wi-Fi.
const net = (c) => { const a = c.ip.split('.').map(Number), m = c.mask.split('.').map(Number); return a.map((x, i) => x & m[i]).join('.'); };
const wifiTwin = cands.find((c) => c.kind === 'Wi-Fi' && cands.some((e) => e.kind === 'Ethernet' && net(e) === net(c)));
if (!pick && wifiTwin && !args.includes('--pilih')) {
  pick = wifiTwin;
  say(`[i] Laptop tersambung lewat kabel dan Wi-Fi ke jaringan yang sama. Game memakai Wi-Fi (${wifiTwin.ip}), sama dengan HP.`);
}
if (!pick && saved) pick = cands.find((c) => c.name === saved.name) ?? null;
if (!pick) {
  const huawei = cands.filter((c) => c.ip.startsWith('192.168.100.'));
  if (huawei.length === 1) pick = huawei[0];
  else if (cands.length === 1) pick = cands[0];
}
if (!pick || args.includes('--pilih')) {
  say('\nLaptop punya beberapa jaringan. Pilih yang tersambung ke router Huawei (biasanya Ethernet, 192.168.100.x):');
  cands.forEach((c, i) => say(`  ${i + 1}. ${c.kind.padEnd(8)} ${c.name.padEnd(22)} ${c.ip}`));
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const ans = Number(await rl.question('Nomor: '));
  rl.close();
  pick = cands[ans - 1] ?? fail('Pilihan tidak dikenal.');
}
if (saved && saved.name === pick.name && saved.ip !== pick.ip) {
  say(`\n[i] IP ${pick.name} berubah dari ${saved.ip} ke ${pick.ip}. QR lama tidak berlaku lagi; pakai QR baru di bawah.`);
  say('    Supaya tetap sama, pasang reservasi DHCP atau IP statis untuk laptop (lihat docs/JARINGAN.md).');
}
writeFileSync(lanFile, JSON.stringify({ name: pick.name, ip: pick.ip }, null, 2));
if (pick.kind === 'VPN') say('[!] Antarmuka ini tampak seperti VPN. HP tamu biasanya tidak bisa menjangkaunya.');
// Linux: pastikan balasan ke HP keluar lewat antarmuka yang dipilih (bukan kabel yang terisolasi).
if (platform() === 'linux') {
  try {
    const base = net(pick).split('.').map(Number);
    const probe = [base[0], base[1], base[2], pick.ip.endsWith('.254') ? 253 : 254].join('.');
    const dev = /\bdev (\S+)/.exec(execFileSync('ip', ['route', 'get', probe]).toString())?.[1];
    if (dev && dev !== pick.name) {
      say(`[!] Balasan ke HP akan keluar lewat ${dev}, bukan ${pick.name}. HP bisa gagal membuka game.`);
      say(`    Perbaiki: naikkan metrik rute ${dev} (nmcli connection modify "<profil ${dev}>" ipv4.route-metric 900), atau cabut kabelnya.`);
    }
  } catch { /* ip tidak tersedia: lewati pemeriksaan */ }
}
if (pick.kind === 'Ethernet') say('[i] Kalau HP tidak bisa membuka alamat di bawah, sambungkan laptop ke Wi-Fi yang sama dengan HP (lihat docs/PANDUAN-ROUTER.md).');

const publicUrl = `http://${pick.ip}:${PUBLIC_PORT}/`;

// 3. Hindari server ganda.
async function health(url) {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(1500) }); return r.ok ? await r.json() : null; } catch { return null; }
}
const portFree = (port, host) => new Promise((ok) => {
  const s = createServer().once('error', () => ok(false)).once('listening', () => s.close(() => ok(true)));
  s.listen(port, host);
});
const pidFile = join(dataDir, 'server.pid');
let running = await health(`http://${pick.ip}:${PUBLIC_PORT}/api/health`);
if (!running && existsSync(pidFile)) {
  // Server lama mungkin masih terikat ke IP lama.
  const old = JSON.parse(readFileSync(pidFile, 'utf8'));
  const h = old.ip ? await health(`http://${old.ip}:${old.port}/api/health`) : null;
  if (h?.app === 'malam-di-seberang' && h.pid === old.pid && old.ip === pick.ip) {
    fail(`Server game sudah berjalan di ${old.ip}:${old.port}. Hentikan dulu dengan Hentikan-Game bila ingin memakai port lain.`);
  }
  if (h?.app === 'malam-di-seberang' && h.pid === old.pid) {
    say(`[i] Server lama masih berjalan di IP lama ${old.ip}. Menghentikannya karena IP sekarang ${pick.ip}…`);
    try { process.kill(old.pid); } catch { /* sudah mati */ }
    await new Promise((r) => setTimeout(r, 1200));
  }
}
if (running?.app === 'malam-di-seberang') {
  say(`[i] Server sudah berjalan (pid ${running.pid}). Tidak menyalakan server kedua.`);
} else {
  if (!(await portFree(PUBLIC_PORT, pick.ip))) fail(`Port ${PUBLIC_PORT} di ${pick.ip} dipakai program lain. Tutup program itu, atau jalankan: Mulai-Game --port 3220`);
  if (!(await portFree(OP_PORT, '127.0.0.1'))) fail(`Port operator ${OP_PORT} dipakai program lain. Tutup program itu, atau jalankan: Mulai-Game --op-port 3221`);
  const log = openSync(join(dataDir, 'server.log'), 'a');
  const child = spawn(process.execPath, [join(root, 'dist', 'server.mjs')], {
    cwd: root, detached: true, windowsHide: true, stdio: ['ignore', log, log],
    env: { ...process.env, MDS_LAN_HOST: pick.ip, MDS_PUBLIC_PORT: String(PUBLIC_PORT), MDS_OP_PORT: String(OP_PORT), MDS_TEST: '' },
  });
  child.unref();
  for (let i = 0; i < 40 && !running; i++) {
    await new Promise((r) => setTimeout(r, 250));
    running = await health(`http://${pick.ip}:${PUBLIC_PORT}/api/health`);
  }
  if (!running) fail(`Server tidak menyala. Lihat data/server.log. Jika IP berubah atau kabel lepas, jalankan Mulai-Game lagi.`);
  writeFileSync(pidFile, JSON.stringify({ pid: running.pid, ip: pick.ip, port: PUBLIC_PORT }));
  say(`[ok] Server berjalan sebagai proses mandiri (pid ${running.pid}). Jendela ini boleh ditutup.`);
}

// 4. Cetak alamat dengan label yang jelas + QR lokal.
const QRCode = (await import('qrcode')).default;
say('');
say(`  ALAMAT GAME (untuk HP pemain) : ${publicUrl}`);
say(`  Panel operator (hanya laptop) : http://127.0.0.1:${OP_PORT}/`);
if (pick.ip.startsWith('192.168.100.')) say('  Dashboard router (BUKAN game) : http://192.168.100.1/  (dari label HG8245H5)');
say(`  Antarmuka                     : ${pick.kind} ${pick.name} (${pick.ip})`);
say('\nPindai QR ini dengan kamera HP yang tersambung ke Wi-Fi rumah:\n');
say(await QRCode.toString(publicUrl, { type: 'terminal', small: true, errorCorrectionLevel: 'M' }));
writeFileSync(join(dataDir, 'qr-game.svg'), await QRCode.toString(publicUrl, { type: 'svg', margin: 2 }));
say('QR yang sama tersimpan di data/qr-game.svg (bisa dicetak).');

// 5. Buka panel operator dengan login lokal sekali klik.
const key = readFileSync(join(dataDir, 'operator.key'), 'utf8').trim();
const login = `http://127.0.0.1:${OP_PORT}/masuk#k=${key}`;
if (!noOpen) {
  const os = platform();
  const cmd = os === 'win32' ? ['cmd', ['/c', 'start', '', login]] : os === 'darwin' ? ['open', [login]] : ['xdg-open', [login]];
  try { spawn(cmd[0], cmd[1], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); } catch { /* buka manual */ }
}
say('\nPanel operator dibuka di browser. Kalau tidak terbuka, salin tautan ini ke browser laptop (rahasia, jangan dibagikan):');
say(`  ${login}`);
say('\nUntuk menghentikan server: jalankan Hentikan-Game.');
