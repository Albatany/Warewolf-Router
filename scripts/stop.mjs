// Hentikan server Malam di Seberang yang dinyalakan launcher.
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pidFile = join(root, 'data', 'server.pid');
if (!existsSync(pidFile)) { console.log('Tidak ada server yang tercatat berjalan.'); process.exit(0); }
const { pid, ip, port } = JSON.parse(readFileSync(pidFile, 'utf8'));
let h = null;
try { h = await (await fetch(`http://${ip}:${port}/api/health`, { signal: AbortSignal.timeout(1500) })).json(); } catch { /* tidak menjawab */ }
if (h?.app === 'malam-di-seberang' && h.pid === pid) {
  process.kill(pid);
  console.log(`Server (pid ${pid}) dihentikan. Meja yang sedang bermain tersimpan dan akan dijeda saat dinyalakan lagi.`);
} else {
  console.log('Server tidak sedang berjalan (atau sudah berhenti).');
}
rmSync(pidFile, { force: true });
