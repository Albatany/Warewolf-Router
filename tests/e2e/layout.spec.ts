// Tata letak di 8 ukuran: tanpa gulir horizontal, tombol tidak keluar layar, teks tombol tidak meluap.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { Bot, KEY, OP, opSocket, PUB, ServerProc, sleep } from './harness';

const DIR = 'docs/screenshots/tampilan';
mkdirSync(DIR, { recursive: true });
const PHONES = [[360, 740], [375, 812], [390, 844], [430, 932], [768, 1024], [1024, 768], [1366, 768]] as const;
const WIDE = [[1024, 768], [1366, 768], [1920, 1080]] as const;

test.describe.configure({ mode: 'serial' });
let srv: ServerProc;
test.beforeAll(async () => { srv = new ServerProc(6); await srv.start(); });
test.afterAll(async () => { await srv?.stop(); });

async function audit(p: Page, name: string) {
  await expect(p.locator('.titlecard')).toHaveCount(0, { timeout: 5000 });
  const r = await p.evaluate(() => {
    const W = window.innerWidth;
    const out: string[] = [];
    if (document.documentElement.scrollWidth > W) out.push(`gulir horizontal ${document.documentElement.scrollWidth}>${W}`);
    for (const el of document.querySelectorAll<HTMLElement>('button, a, input, .timer-pill, .tile, .pick, .chair')) {
      const b = el.getBoundingClientRect();
      if (b.width === 0 || getComputedStyle(el).visibility === 'hidden') continue;
      if (el.closest('.sheet-back[hidden]')) continue;
      if (b.left < -1 || b.right > W + 1) out.push(`keluar layar: ${el.tagName} "${(el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(b.left)}..${Math.round(b.right)}`);
      if (el.matches('button.btn') && el.scrollWidth > el.clientWidth + 2) out.push(`teks meluap: "${(el.textContent ?? '').trim().slice(0, 30)}"`);
    }
    for (const el of document.querySelectorAll<HTMLElement>('.screen-panel')) {
      if (el.scrollHeight > el.clientHeight + 4) out.push(`panel TV terpotong ${el.scrollHeight}>${el.clientHeight}`);
    }
    return out;
  });
  expect(r, name).toEqual([]);
  await p.screenshot({ path: `${DIR}/${name}.png` });
}

async function eachSize(p: Page, base: string, sizes: readonly (readonly [number, number])[]) {
  for (const [w, h] of sizes) {
    await p.setViewportSize({ width: w, height: h });
    await sleep(250);
    await audit(p, `${base}-${w}x${h}`);
  }
}

test('tampilan rapi di HP, iPad, laptop, TV, dan panel operator', async ({ browser }) => {
  const op = await opSocket();
  const t = await op.call('op:create', { name: 'Meja Ruang Tamu', seats: 8 });
  const code = t.code!, id = t.tableId!;
  const pctx = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true });
  const p = await pctx.newPage();
  await p.goto(`${PUB}/m/${code}`);
  await expect(p.getByRole('heading', { name: 'Perahu sudah merapat' })).toBeVisible();
  await eachSize(p, 'hp-lobi', PHONES);

  await p.setViewportSize({ width: 375, height: 812 });
  await p.getByRole('button', { name: 'Kursi 1, kosong' }).click();
  await p.getByLabel('Nama panggilan').fill('Sri Wahyuningsih');
  await p.getByRole('button', { name: 'Duduk di kursi 1' }).click();
  const names = ['Ahmad Fauzan Hakim', 'Bunga', 'Cici', 'Dodi', 'Euis', 'Fajar', 'Gita'];
  const bots: Bot[] = [];
  for (let s = 2; s <= 8; s++) { const b = new Bot(code, s, names[s - 2], {}); await b.join(); bots.push(b); }
  for (let s = 1; s <= 8; s++) await op.call('op:cmd', { tableId: id, cmd: { t: 'verify', seat: s, ok: true } });
  for (const b of bots) await b.ready();
  await p.getByRole('button', { name: 'Aku siap' }).click();
  await eachSize(p, 'hp-lobi-duduk', PHONES);

  // Layar TV & panel operator di lobi.
  const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  await tv.goto(`${PUB}/layar/${code}`);
  await eachSize(tv, 'tv-lobi', WIDE);
  const octx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const o = await octx.newPage();
  await o.goto(`${OP}/masuk#k=${KEY}`);
  await expect(o.getByRole('heading', { name: 'Meja Ruang Tamu' })).toBeVisible();
  await eachSize(o, 'operator-lobi', WIDE);

  const play = (c: object) => op.call('op:cmd', { tableId: id, cmd: { t: 'play', cmd: c } });
  const phase = () => bots[0].v?.match?.phase;
  await op.call('op:cmd', { tableId: id, cmd: { t: 'start' } });
  await expect.poll(phase).toBe('deal');
  await play({ t: 'pause' });
  await p.getByRole('button', { name: 'Buka kartu tanpa menahan' }).click();
  await eachSize(p, 'hp-kartu', PHONES);
  await p.getByRole('button', { name: 'Tutup kartu' }).click();
  await play({ t: 'resume' });
  await p.getByRole('button', { name: 'Sudah kubaca' }).click();

  await expect.poll(phase, { timeout: 30_000 }).toBe('malam');
  await sleep(1600);
  await play({ t: 'pause' });
  await play({ t: 'resume' });
  await eachSize(p, 'hp-malam', PHONES);
  await eachSize(tv, 'tv-malam', WIDE);

  await expect.poll(phase, { timeout: 60_000 }).toBe('fajar');
  await play({ t: 'pause' });
  await eachSize(p, 'hp-fajar', PHONES);
  await eachSize(tv, 'tv-fajar', WIDE);
  await play({ t: 'resume' });

  await expect.poll(phase, { timeout: 60_000 }).toBe('musyawarah');
  await play({ t: 'skip' });
  await expect.poll(phase).toBe('voting');
  if (await p.getByRole('heading', { name: /^Voting/ }).count()) await eachSize(p, 'hp-voting', PHONES);
  await eachSize(o, 'operator-main', WIDE);

  // Selesaikan permainan dengan cepat.
  const skipper = setInterval(() => { if (phase() === 'musyawarah' || phase() === 'pembelaan') void play({ t: 'skip' }); }, 300);
  const end = Date.now() + 180_000;
  while (phase() !== 'akhir' && Date.now() < end) {
    if ((await p.locator('[data-phase]').getAttribute('data-phase'))?.startsWith('voting') && !(await p.getByText('Suaramu sudah terkunci').count()) && !(await p.locator('.banner.dead').count())) {
      const list = p.getByRole('list', { name: 'Pilihan' });
      if (await list.count()) { await list.getByRole('button').first().click(); await p.getByRole('button', { name: 'Kunci suara' }).click().catch(() => null); }
    }
    await sleep(500);
  }
  clearInterval(skipper);
  expect(phase()).toBe('akhir');
  await sleep(1500);
  await eachSize(p, 'hp-akhir', PHONES);
  await tv.getByRole('button', { name: 'Lewati replay' }).click().catch(() => null);
  await eachSize(tv, 'tv-akhir', WIDE);
  await eachSize(o, 'operator-akhir', WIDE);

  for (const b of bots) b.close();
  op.s.close();
});
