// Aksesibilitas, gerak dikurangi, aset, dan "satu bunyi per peristiwa".
import { expect, test } from '@playwright/test';
import { Bot, opSocket, PUB, ServerProc } from './harness';

test.describe.configure({ mode: 'serial' });
let srv: ServerProc;
test.beforeAll(async () => { srv = new ServerProc(25); await srv.start(); });
test.afterAll(async () => { await srv?.stop(); });

test('gerak dikurangi, fokus keyboard, aset lengkap, satu bunyi per peristiwa', async ({ browser }) => {
  const op = await opSocket();
  const t = await op.call('op:create', { name: 'Meja Uji Akses', seats: 8 });
  const code = t.code!;
  const tableId = t.tableId!;

  // --- Gerak dikurangi mengikuti preferensi OS ---
  const rm = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  const rmPage = await rm.newPage();
  const bad: string[] = [];
  rmPage.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  rmPage.on('requestfailed', (r) => bad.push(`gagal ${r.url()}`));
  await rmPage.goto(`${PUB}/layar/${code}`);
  await expect(rmPage.locator('svg.scene')).toBeVisible();
  const dur = await rmPage.evaluate(() => getComputedStyle(document.querySelector('svg.scene .sweep')!).transitionDuration);
  expect(dur).toBe('0.001s');
  // Font lokal termuat.
  await rmPage.evaluate(() => document.fonts.ready);
  expect(await rmPage.evaluate(() => document.fonts.check('600 20px Fraunces'))).toBe(true);
  expect(bad).toEqual([]);

  // --- HP: tombol pengaturan "Kurangi gerak" bekerja walau OS tidak meminta ---
  const ph = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  const p = await ph.newPage();
  await p.goto(`${PUB}/m/${code}`);
  await p.getByRole('button', { name: 'Pengaturan tampilan' }).click();
  await p.getByRole('switch', { name: /Kurangi gerak/ }).click();
  await expect(p.locator('html.reduce-motion')).toHaveCount(1);
  await p.keyboard.press('Escape');
  // Fokus keyboard terlihat di kursi, label kursi jelas, target sentuh >= 44 px.
  await p.getByRole('button', { name: 'Kursi 1, kosong' }).focus();
  const ring = await p.evaluate(() => { const s = getComputedStyle(document.activeElement!); return [s.outlineStyle, s.outlineWidth]; });
  expect(ring[0]).not.toBe('none');
  for (const b of await p.getByRole('button').all()) {
    const box = await b.boundingBox();
    if (box && box.width > 0) expect(Math.min(box.width, box.height), await b.textContent() ?? '').toBeGreaterThanOrEqual(44);
  }

  // --- Satu bunyi per peristiwa di layar bersama ---
  const scr = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await scr.addInitScript(() => { (window as unknown as { __mdsSoundLog: string[] }).__mdsSoundLog = []; });
  const s = await scr.newPage();
  await s.goto(`${PUB}/layar/${code}`);
  await s.getByRole('button', { name: 'Nyalakan suara' }).click();
  const bots: Bot[] = [];
  const names = ['Ari', 'Bunga', 'Cici', 'Dodi', 'Euis', 'Fajar', 'Gita', 'Hana'];
  for (let i = 1; i <= 8; i++) { const b = new Bot(code, i, names[i - 1], {}); await b.join(); bots.push(b); }
  for (let i = 1; i <= 8; i++) await op.call('op:cmd', { tableId, cmd: { t: 'verify', seat: i, ok: true } });
  for (const b of bots) await b.ready();
  expect((await op.call('op:cmd', { tableId, cmd: { t: 'start' } })).ok).toBe(true);
  // Musyawarah dipercepat oleh operator setiap kali muncul.
  const skipper = setInterval(() => {
    const ph2 = bots[0].v?.match?.phase;
    if (ph2 === 'musyawarah' || ph2 === 'pembelaan') void op.call('op:cmd', { tableId, cmd: { t: 'play', cmd: { t: 'skip' } } });
  }, 300);
  await expect(s.locator('[data-phase]')).toHaveAttribute('data-phase', 'akhir', { timeout: 240_000 });
  clearInterval(skipper);
  const rk = await (await fetch(`${PUB}/api/rekap/${code}`)).json();
  const nHigh = rk.outcome.highlights.length;
  await s.waitForTimeout(4500 * nHigh + 1000);
  const log1: string[] = await s.evaluate(() => (window as unknown as { __mdsSoundLog: string[] }).__mdsSoundLog);
  // Setiap fase yang terlihat hidup berbunyi paling banyak sekali; akhir sekali; replay satu per peristiwa.
  expect(log1.filter((x) => x === 'akhir')).toHaveLength(1);
  const replayBells = log1.slice(log1.lastIndexOf('akhir') + 1).filter((x) => x === 'lonceng');
  expect(replayBells).toHaveLength(nHigh);
  // Muat ulang di fase akhir: tidak ada bunyi lama yang terulang.
  await s.reload();
  await s.getByRole('button', { name: 'Nyalakan suara' }).click();
  await s.waitForTimeout(4500 * nHigh + 1000);
  const log2: string[] = await s.evaluate(() => (window as unknown as { __mdsSoundLog: string[] }).__mdsSoundLog);
  expect(log2).toEqual([]);

  for (const b of bots) b.close();
  op.s.close();
  await Promise.all([rm.close(), ph.close(), scr.close()]);
});
