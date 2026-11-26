// Titik masuk produksi: satu proses yang menyajikan hasil build, API, dan kanal waktu nyata.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './app';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = resolve(process.env.MDS_DATA ?? join(root, 'data'));
mkdirSync(dataDir, { recursive: true });

const keyFile = join(dataDir, 'operator.key');
if (!existsSync(keyFile)) writeFileSync(keyFile, randomBytes(32).toString('base64url'), { mode: 0o600 });
const operatorKey = process.env.MDS_OP_KEY ?? readFileSync(keyFile, 'utf8').trim();

const lanHost = process.env.MDS_LAN_HOST ?? '127.0.0.1';
const publicPort = Number(process.env.MDS_PUBLIC_PORT ?? 3210);
const opPort = Number(process.env.MDS_OP_PORT ?? 3211);
// Jam dipercepat hanya bila MDS_TEST=1 (dipakai uji Playwright).
const speed = process.env.MDS_TEST === '1' ? Number(process.env.MDS_TEST_SPEED ?? 1) : 1;

startServer({ lanHost, publicPort, opPort, dataDir, distDir: join(root, 'dist', 'public'), operatorKey, speed })
  .then((s) => {
    console.log(`[malam-di-seberang] pid ${process.pid}`);
    console.log(`[malam-di-seberang] Pintu pemain : ${s.publicUrl}/`);
    console.log(`[malam-di-seberang] Pintu operator: ${s.opUrl}/  (hanya dari laptop ini)`);
    const stop = () => {
      setTimeout(() => process.exit(0), 3000).unref(); // jaring pengaman bila ada koneksi yang membandel
      void s.close().then(() => process.exit(0));
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  })
  .catch((e: NodeJS.ErrnoException) => {
    if (e.code === 'EADDRINUSE') console.error(`[malam-di-seberang] Port sudah dipakai (${e.message}). Tutup proses lain atau pakai port lain.`);
    else if (e.code === 'EADDRNOTAVAIL') console.error(`[malam-di-seberang] Alamat ${lanHost} tidak ada di laptop ini. IP LAN mungkin berubah; jalankan launcher lagi.`);
    else console.error(e);
    process.exit(1);
  });
