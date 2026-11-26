// Uji browser multi-pengguna: dua meja berjalan bersamaan sampai akhir, termasuk main ulang.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { isWolf, type RoleId } from '../../src/shared/roles';
import { alive, Bot, defaultNight, defaultVote, KEY, nonWolves, OP, opSocket, PUB, ServerProc, sleep, type Policy } from './harness';

const SHOTS = 'docs/screenshots';
mkdirSync(SHOTS, { recursive: true });
test.describe.configure({ mode: 'serial' });

let srv: ServerProc;
test.beforeAll(async () => { srv = new ServerProc(); await srv.start(); });
test.afterAll(async () => { await srv?.stop(); });

const phaseOf = (p: Page) => p.locator('[data-phase]').first();
const waitPhase = (p: Page, phase: string | RegExp, timeout = 90_000) => expect(phaseOf(p)).toHaveAttribute('data-phase', phase, { timeout });
const shot = async (p: Page, name: string) => {
  // Tunggu kartu judul (hiasan) hilang supaya screenshot menampilkan isi fase.
  await expect(p.locator('.titlecard')).toHaveCount(0, { timeout: 5000 });
  // Tidak boleh ada gulir horizontal di layar mana pun.
  const [sw, iw] = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(sw, `gulir horizontal di ${name}`).toBeLessThanOrEqual(iw);
  await p.screenshot({ path: `${SHOTS}/${name}.png` });
};

// Semua permintaan ke luar LAN uji diblokir dan dicatat: game harus jalan tanpa internet.
const external: string[] = [];
async function offline(ctx: BrowserContext) {
  await ctx.route((u) => u.hostname !== '127.0.0.1', (r) => { external.push(r.request().url()); return r.abort(); });
}

function capture(page: Page, into: string[]) {
  page.on('websocket', (ws) => ws.on('framereceived', (f) => into.push(String(f.payload))));
}

async function phone(browser: Browser, w: number, h: number) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await offline(ctx);
  return { ctx, page: await ctx.newPage() };
}

async function claimUi(page: Page, code: string, seat: number, nick: string, shotName?: string) {
  await page.goto(`${PUB}/m/${code}`);
  await page.getByRole('button', { name: `Kursi ${seat}, kosong` }).click();
  await page.getByLabel('Nama panggilan').fill(nick);
  if (shotName) await shot(page, shotName);
  await page.getByRole('button', { name: `Duduk di kursi ${seat}` }).click();
  await expect(page.getByRole('heading', { name: `Kursi ${seat}: ${nick}` })).toBeVisible();
}

async function browserNight(page: Page) {
  if (await page.locator('.banner.dead').count()) return;
  const tile = page.getByRole('group', { name: 'Lokasi', exact: true }).getByRole('button', { name: 'Dermaga' });
  if (await tile.count()) await tile.click();
  const wolf = page.getByRole('list', { name: 'Sasaran kawanan' });
  if (await wolf.count()) await wolf.getByRole('button').first().click();
  for (const name of ['Sasaran terawang', 'Yang dijaga', 'Penerima ramuan', 'Sasaran endus', 'Pasang tanda']) {
    const l = page.getByRole('list', { name });
    if (await l.count()) await l.locator('button:enabled').last().click();
  }
  const place = page.getByRole('group', { name: 'Lokasi yang dihitung' });
  if (await place.count()) await place.getByRole('button', { name: 'Balai' }).click();
  const lantern = page.getByRole('button', { name: /Tahan untuk menutup lentera/ });
  if (await lantern.count()) {
    const b = (await lantern.boundingBox())!;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(1700);
    await page.mouse.up();
    await expect(page.getByRole('button', { name: 'Lentera sudah tertutup' })).toBeVisible();
  }
}

async function browserVote(page: Page, how: 'abstain' | 'first', opts: { dbl?: boolean; shotName?: string } = {}) {
  if (await page.locator('.banner.dead').count()) return null;
  await expect(page.getByRole('heading', { name: /^Voting/ })).toBeVisible();
  if (opts.shotName) await shot(page, `${opts.shotName}-daftar`);
  if (how === 'abstain') await page.getByRole('button', { name: 'Abstain', exact: true }).click();
  else await page.getByRole('list', { name: 'Pilihan' }).getByRole('button').first().click();
  const lock = page.getByRole('button', { name: 'Kunci suara' });
  if (opts.shotName) await shot(page, `${opts.shotName}-konfirmasi`);
  const pid = await phaseOf(page).getAttribute('data-phase-id');
  if (opts.dbl) await lock.dblclick(); else await lock.click();
  // Pemilih terakhir menutup voting seketika; tanda terima mungkin tidak sempat tampil.
  await expect.poll(async () => (await page.getByText('Suaramu sudah terkunci').count()) > 0 || (await phaseOf(page).getAttribute('data-phase-id')) !== pid).toBe(true);
  const r = page.locator('.panel.narr strong');
  return (await r.count()) ? (await r.textContent())!.trim() : null;
}

async function pauseOp(op: Page) { await op.getByRole('button', { name: 'Jeda', exact: true }).click(); await expect(op.getByRole('button', { name: 'Lanjutkan' })).toBeVisible(); }
async function resumeOp(op: Page) { await op.getByRole('button', { name: 'Lanjutkan' }).click(); await expect(op.getByRole('button', { name: 'Jeda', exact: true })).toBeVisible(); }

const NAMES_A = ['Raka', 'Dini', 'Ayu', 'Sari', 'Tono', 'Bima', 'Bayu', 'Joko', 'Wati', 'Eko'];
const NAMES_B = ['Ucok', 'Lela', 'Mamat', 'Ningsih', 'Oyong', 'Pardi', 'Qori', 'Rosa'];

test('dua meja (Jejak 10 & Klasik 8) sampai akhir, privasi, reconnect, restart, main ulang', async ({ browser }) => {
  const errors: string[] = [];
  // ---------- operator ----------
  const opCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await offline(opCtx);
  const op = await opCtx.newPage();
  op.on('pageerror', (e) => errors.push(`op: ${e.message}`));
  await op.goto(`${OP}/masuk#k=${KEY}`);
  await expect(op.getByRole('heading', { name: 'Malam di Seberang' })).toBeVisible();
  await op.getByLabel('Nama meja baru').fill('Meja Dermaga');
  await op.getByLabel('Jumlah kursi').fill('10');
  await op.getByRole('button', { name: 'Buka meja' }).click();
  await expect(op.getByRole('heading', { name: 'Meja Dermaga' })).toBeVisible();
  const codeA = /Kode ([A-Z]{4})/.exec((await op.locator('.op-head p').textContent())!)![1];

  // Meja B dibuat lewat kanal operator kedua (operator ganda tidak mengubah apa pun).
  const opB = await opSocket();
  const tb = await opB.call('op:create', { name: 'Meja Balai', seats: 8 });
  const codeB = tb.code!;
  const tableB = tb.tableId!;

  // Halaman utama dengan dua meja menampilkan pilihan.
  const home = await phone(browser, 360, 740);
  await home.page.goto(`${PUB}/`);
  await expect(home.page.getByText('Ada beberapa meja')).toBeVisible();
  await shot(home.page, '00-hp-pilih-meja');
  await home.ctx.close();

  // ---------- pemain browser + penonton + layar ----------
  const p1 = await phone(browser, 360, 740);
  const p2 = await phone(browser, 430, 932);
  for (const [n, p] of [['p1', p1.page], ['p2', p2.page]] as const) p.on('pageerror', (e) => errors.push(`${n}: ${e.message}`));
  await claimUi(p1.page, codeA, 1, 'Raka', '01-hp360-lobi-pilih-kursi');
  await claimUi(p2.page, codeA, 2, 'Dini');

  const screenCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  await offline(screenCtx);
  const screen = await screenCtx.newPage();
  const screenFrames: string[] = [];
  capture(screen, screenFrames);
  screen.on('pageerror', (e) => errors.push(`screen: ${e.message}`));
  await screen.goto(`${PUB}/layar/${codeA}`);

  // Bot meja A (kursi 3–10). Ronde 1: kawanan berpencar, voting seri dua kali.
  const botsA: Bot[] = [];
  const botSeatsA = [3, 4, 5, 6, 7, 8, 9, 10];
  const policyA: Policy = {
    night: (b, v) => {
      const base = defaultNight(b, v) as Record<string, unknown>;
      if (v.match!.round === 1 && isWolf(b.card!.role)) {
        const wolves = (b.card!.pack ?? []).map((p) => p.seat).sort((x, y) => x - y);
        base.wolf = nonWolves(b, v)[wolves.indexOf(b.seat) + 1];
      }
      return base;
    },
    vote: (b, v) => {
      const m = v.match!;
      if (m.round !== 1) return defaultVote(b, v);
      const al = alive(v);
      const [X, Y] = m.candidates ?? [al[0], al[1]];
      if (b.seat === X) return Y;
      if (b.seat === Y) return X;
      const voters = botSeatsA.filter((s) => al.includes(s) && s !== X && s !== Y);
      const i = voters.indexOf(b.seat);
      if (voters.length % 2 === 1 && i === voters.length - 1) return 'abstain';
      return i % 2 === 0 ? X : Y;
    },
  };
  for (const s of botSeatsA) { const b = new Bot(codeA, s, NAMES_A[s - 1], policyA); await b.join(); botsA.push(b); }

  // Bot meja B (Klasik 8 lewat Pilih Bersama).
  const botsB: Bot[] = [];
  for (let s = 1; s <= 8; s++) { const b = new Bot(codeB, s, NAMES_B[s - 1], {}); await b.join(); botsB.push(b); }
  const specB = await phone(browser, 360, 740);
  const specBFrames: string[] = [];
  capture(specB.page, specBFrames);
  await specB.page.goto(`${PUB}/m/${codeB}`);
  for (let s = 1; s <= 8; s++) await opB.call('op:cmd', { tableId: tableB, cmd: { t: 'verify', seat: s, ok: true } });
  await opB.call('op:cmd', { tableId: tableB, cmd: { t: 'path', path: 'bersama' } });
  await opB.call('op:cmd', { tableId: tableB, cmd: { t: 'openVote' } });
  for (const b of botsB) expect((await b.cmd({ t: 'pkgVote', pkg: b.seat <= 5 ? 'klasik8' : 'jejak8' })).ok).toBe(true);
  await opB.call('op:cmd', { tableId: tableB, cmd: { t: 'closeVote' } });
  for (const b of botsB) expect((await b.ready()).ok).toBe(true);
  expect((await opB.call('op:cmd', { tableId: tableB, cmd: { t: 'start' } })).ok).toBe(true);
  await expect.poll(() => botsB[0].v?.match?.mode).toBe('klasik');

  // ---------- operator mencocokkan meja A lewat UI ----------
  await op.getByRole('button', { name: /Meja Dermaga/ }).first().click();
  const cocok = op.getByRole('button', { name: 'Cocokkan', exact: true });
  for (let left = 10; left > 0; left--) {
    await cocok.first().click();
    await expect(cocok).toHaveCount(left - 1);
  }
  // Waktu voting diperpanjang lewat formulir operator (jam uji dipercepat).
  await op.getByLabel('Voting', { exact: true }).fill('90');
  await op.getByLabel('Voting ulang', { exact: true }).fill('90');
  await op.getByRole('button', { name: 'Simpan waktu' }).click();
  await expect(p1.page.getByText('voting 90 detik', { exact: false })).toHaveCount(1);
  for (const b of botsA) expect((await b.ready()).ok).toBe(true);
  await p1.page.getByRole('button', { name: 'Aku siap' }).click();
  await shot(p2.page, '02-hp430-lobi-komposisi');
  await p2.page.getByRole('button', { name: 'Aku siap' }).click();
  await shot(screen, '20-layar-lobi');
  await shot(op, '40-operator-lobi');
  await op.getByRole('button', { name: 'Kunci daftar & bagikan kartu' }).click();

  // ---------- pembagian kartu ----------
  await waitPhase(p1.page, 'deal');
  await shot(p1.page, '03-hp360-kartu-tertutup');
  const seal = p1.page.getByRole('button', { name: 'Tahan untuk mengintip kartu' });
  const sb = (await seal.boundingBox())!;
  await p1.page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2);
  await p1.page.mouse.down();
  await expect(p1.page.locator('.card-face')).toBeVisible();
  await shot(p1.page, '04-hp360-kartu-terbuka');
  await p1.page.mouse.up();
  await expect(p1.page.locator('.card-face')).toHaveCount(0);
  const p1Role = (await (async () => {
    await p1.page.getByRole('button', { name: 'Buka kartu tanpa menahan' }).click();
    const r = await p1.page.locator('.card-face h2').textContent();
    await p1.page.getByRole('button', { name: 'Tutup kartu' }).click();
    return r;
  })())!;
  await p1.page.getByRole('button', { name: 'Sudah kubaca' }).click();
  await p2.page.getByRole('button', { name: 'Sudah kubaca' }).click();

  // ---------- malam 1 ----------
  await waitPhase(p1.page, 'malam');
  await waitPhase(screen, 'malam');
  // Penonton datang saat malam.
  const spec = await phone(browser, 360, 740);
  const specFrames: string[] = [];
  capture(spec.page, specFrames);
  await spec.page.goto(`${PUB}/m/${codeA}`);
  await expect(spec.page.getByText('Kamu menonton')).toBeVisible();
  await browserNight(p1.page);
  await browserNight(p2.page);
  await shot(p1.page, '05-hp360-malam');
  await shot(p2.page, '05-hp430-malam');
  // Jaringan putus sebentar: bukan gugur.
  await p1.ctx.setOffline(true);
  await expect(p1.page.getByText('Sambungan ke laptop putus')).toBeVisible({ timeout: 25_000 });
  await shot(p1.page, '06-hp360-putus-sambungan');
  await p1.ctx.setOffline(false);
  await expect(p1.page.getByText('Sambungan ke laptop putus')).toHaveCount(0, { timeout: 25_000 });
  await shot(spec.page, '07-hp360-penonton-malam');
  await shot(screen, '21-layar-malam');

  // ---------- fajar 1: tanpa korban ----------
  await waitPhase(screen, 'fajar');
  await pauseOp(op);
  await expect(screen.getByText('semua warga menjawab panggilan')).toBeVisible();
  await shot(screen, '22-layar-fajar-tanpa-korban');
  await shot(p1.page, '08-hp360-fajar-tanpa-korban');
  await shot(p2.page, '08-hp430-fajar-kabar');
  await shot(op, '41-operator-jeda');
  await resumeOp(op);

  // Ganti HP untuk kursi 2 saat musyawarah.
  await waitPhase(p1.page, 'musyawarah');
  await op.locator('.op-seat').nth(1).getByRole('button', { name: 'Pindah HP' }).click();
  const pairCode = (await op.locator('.op-seat').nth(1).locator('strong').last().textContent())!.trim();
  expect(pairCode).toMatch(/^\d{6}$/);
  const p2b = await phone(browser, 430, 932);
  p2b.page.on('pageerror', (e) => errors.push(`p2b: ${e.message}`));
  await p2b.page.goto(`${PUB}/m/${codeA}`);
  await p2b.page.getByRole('button', { name: /Pakai kode dari Frontman/ }).click();
  await p2b.page.getByLabel('Kode dari Frontman').fill(pairCode);
  await p2b.page.getByRole('button', { name: 'Pakai kode', exact: true }).click();
  await expect(p2.page.getByRole('heading', { name: 'Kursi pindah ke HP lain' })).toBeVisible();
  await expect(p2b.page.getByText('Kursi 2', { exact: false }).first()).toBeVisible();
  await shot(p2.page, '09-hp430-hp-lama-dicabut');
  await p2.ctx.close();
  const P2 = p2b.page;

  await op.getByRole('button', { name: 'Mulai voting sekarang' }).click();

  // ---------- voting 1 (seri) ----------
  await waitPhase(p1.page, 'voting');
  // Klik ganda pada "Kunci suara" tetap satu suara.
  const receipt = await browserVote(P2, 'abstain', { dbl: true });
  // Tab ganda di HP yang sama berbagi satu hak suara.
  const tab2 = await p2b.ctx.newPage();
  await tab2.goto(`${PUB}/m/${codeA}`);
  await expect(tab2.getByText(receipt!)).toBeVisible();
  await tab2.close();
  await browserVote(p1.page, 'abstain', { shotName: '10-hp360-voting' });
  await waitPhase(screen, 'seri');
  await shot(screen, '23-layar-seri');
  await shot(p1.page, '11-hp360-seri');
  await waitPhase(p1.page, 'pembelaan');
  await expect(p1.page.getByText('Giliranmu membela diri')).toBeVisible();
  await op.getByRole('button', { name: 'Akhiri pembelaan' }).click();
  await waitPhase(p1.page, 'votingUlang');
  // Refresh sesudah vote: tanda terima tetap sama.
  const rcpt2 = (await browserVote(P2, 'abstain'))!;
  await P2.reload();
  await expect(P2.getByText(rcpt2)).toBeVisible();
  await browserVote(p1.page, 'abstain');
  await waitPhase(screen, 'putusan');
  await expect(screen.getByText('Tak ada yang disingkirkan')).toBeVisible();
  await shot(screen, '24-layar-putusan-seri');

  // ---------- malam 2 → fajar dengan korban ----------
  await waitPhase(p1.page, 'malam');
  await browserNight(p1.page);
  await browserNight(P2);
  await waitPhase(screen, 'fajar');
  await pauseOp(op);
  await expect(screen.getByText('tidak menjawab panggilan')).toBeVisible();
  await shot(screen, '25-layar-fajar-korban');
  await shot(p1.page, '12-hp360-fajar-korban');
  // Rekap lengkap masih terkunci.
  expect((await fetch(`${PUB}/api/rekap/${codeA}`)).status).toBe(403);
  await resumeOp(op);

  // ---------- restart server di tengah permainan ----------
  await waitPhase(p1.page, 'musyawarah');
  await srv.stop();
  await srv.start();
  await expect(op.getByRole('button', { name: 'Lanjutkan' })).toBeVisible({ timeout: 30_000 });
  await expect(p1.page.locator('[data-paused="1"]')).toHaveCount(1, { timeout: 30_000 });
  await shot(p1.page, '13-hp360-pulih-restart');
  await resumeOp(op);
  // Restart menjeda semua meja; meja B dilanjutkan oleh operatornya sendiri.
  await expect.poll(() => botsB[0].v?.match?.paused, { timeout: 30_000 }).toBe(true);
  expect((await opB.call('op:cmd', { tableId: tableB, cmd: { t: 'play', cmd: { t: 'resume' } } })).ok).toBe(true);
  await op.getByRole('button', { name: 'Mulai voting sekarang' }).click();

  // ---------- sisa permainan: pemain browser memilih opsi pertama ----------
  const deadline = Date.now() + 6 * 60_000;
  let shotElim = false, shotDead = false;
  while (Date.now() < deadline) {
    const ph = await phaseOf(p1.page).getAttribute('data-phase');
    if (ph === 'akhir') break;
    if (ph === 'voting' || ph === 'votingUlang') {
      for (const p of [p1.page, P2]) {
        if (await p.getByRole('heading', { name: /^Voting/ }).count() && !(await p.getByText('Suaramu sudah terkunci').count())) await browserVote(p, 'first').catch(() => null);
      }
    }
    if (ph === 'malam') { await browserNight(p1.page).catch(() => null); await browserNight(P2).catch(() => null); }
    if (ph === 'putusan' && !shotElim && await screen.getByText('meninggalkan kampung').count()) { await shot(screen, '26-layar-putusan-eliminasi'); await shot(P2, '14-hp430-putusan'); shotElim = true; }
    if (!shotDead && await p1.page.locator('.banner.dead').count()) { await shot(p1.page, '15-hp360-sudah-gugur'); shotDead = true; }
    await sleep(400);
  }
  await waitPhase(p1.page, 'akhir', 30_000);
  await waitPhase(screen, 'akhir');
  await sleep(1500);
  await shot(p1.page, '16-hp360-akhir');
  await shot(P2, '16-hp430-akhir');
  await screen.getByRole('button', { name: 'Lewati replay' }).click().catch(() => null);
  await shot(screen, '27-layar-akhir');
  await shot(op, '42-operator-akhir');
  const rk = await (await fetch(`${PUB}/api/rekap/${codeA}`)).json();
  expect(rk.roles).toHaveLength(10);
  expect(['kampung', 'serigala', 'seri']).toContain(rk.outcome.winner);
  expect(rk.roles.find((r: { seat: number }) => r.seat === 1).role).toBeTruthy();
  expect(p1Role).toBeTruthy();

  // ---------- privasi ----------
  const publicFrames = [...screenFrames, ...specFrames];
  for (const f of publicFrames) {
    expect(f).not.toContain('"card":{');
    expect(f).not.toContain('"inbox"');
    expect(f).not.toContain('"pack"');
    expect(f).not.toContain('"ballot"');
    if (f.includes('"recap":[')) expect(f).toContain('"phase":"akhir"');
  }
  for (const f of specBFrames) for (const n of NAMES_A) expect(f).not.toContain(`"${n}"`);
  for (const b of botsA.filter((x) => !isWolf(x.card!.role as RoleId))) {
    for (const f of b.frames) expect(f).not.toContain('"pack":[');
  }
  expect(screenFrames.length).toBeGreaterThan(10);

  // ---------- main ulang meja A: suasana baru, racik 10 kartu ----------
  const oldMatch = rk.matchId;
  await op.getByRole('button', { name: 'Pilih suasana baru' }).click();
  await waitPhase(p1.page, 'lobi');
  await op.getByRole('radio', { name: /Racik Sendiri/ }).click();
  const opA = await opSocket();
  const tableA = (await (await fetch(`${PUB}/api/tables`)).json()).find((t: { code: string }) => t.code === codeA);
  expect(tableA).toBeTruthy();
  const snapP = new Promise<{ tables: { table: { id: string; code: string } }[] }>((ok) => opA.s.once('opsnap', ok));
  await opA.call('op:hello', {});
  const snapA = await snapP;
  const idA = snapA.tables.find((t) => t.table.code === codeA)!.table.id;
  const racik: RoleId[] = ['serigalaKawanan', 'serigalaPengendus', 'saksiRonda', 'juruTambat', 'pembacaArus', 'peramu', 'pemburu', 'juruWasiat', 'pengelana', 'juruRamal'];
  expect((await opA.call('op:cmd', { tableId: idA, cmd: { t: 'compose', mode: 'jejak', roles: racik } })).ok).toBe(true);
  await expect(op.getByText('Peringatan:').first()).toBeVisible();
  await shot(op, '43-operator-racik');
  for (const b of botsA) expect((await b.ready()).ok).toBe(true);
  await p1.page.getByRole('button', { name: 'Aku siap' }).click();
  await P2.getByRole('button', { name: 'Aku siap' }).click();
  await op.getByRole('button', { name: 'Kunci daftar & bagikan kartu' }).click();
  await waitPhase(p1.page, 'deal');
  await p1.page.getByRole('button', { name: 'Sudah kubaca' }).click();
  await P2.getByRole('button', { name: 'Sudah kubaca' }).click();

  // Meja B selesai lalu main ulang dengan dek sama.
  await expect.poll(() => botsB[0].v?.match?.phase, { timeout: 5 * 60_000, intervals: [1000] }).toBe('akhir');
  const oldB = botsB[0].v!.match!.id;
  expect((await opB.call('op:cmd', { tableId: tableB, cmd: { t: 'rematch', same: true } })).ok).toBe(true);
  await expect.poll(() => botsB[0].v?.match?.id).not.toBe(oldB);
  expect(botsB[0].v!.match!.phase).toBe('deal');

  // Racik meja A dimainkan sampai akhir.
  const d2 = Date.now() + 6 * 60_000;
  while (Date.now() < d2) {
    const ph = await phaseOf(p1.page).getAttribute('data-phase');
    if (ph === 'akhir') break;
    if (ph === 'voting' || ph === 'votingUlang') for (const p of [p1.page, P2]) {
      if (await p.getByRole('heading', { name: /^Voting/ }).count() && !(await p.getByText('Suaramu sudah terkunci').count())) await browserVote(p, 'first').catch(() => null);
    }
    if (ph === 'malam') { await browserNight(p1.page).catch(() => null); await browserNight(P2).catch(() => null); }
    await sleep(400);
  }
  await waitPhase(p1.page, 'akhir', 30_000);
  const rk2 = await (await fetch(`${PUB}/api/rekap/${codeA}`)).json();
  expect(rk2.matchId).not.toBe(oldMatch);
  await shot(p1.page, '17-hp360-akhir-racik');
  expect(await p1.page.getByText('Misi pribadi').count()).toBeGreaterThan(0);

  const botErrors = [...botsA, ...botsB].flatMap((b) => b.errors);
  console.log('aksi bot yang ditolak server (sah):', JSON.stringify(botErrors));
  expect(external, 'permintaan ke luar LAN').toEqual([]);
  // Audit koneksi TCP proses server: semua lawan bicara harus lokal.
  if (process.platform === 'linux') {
    const pid = srv.proc!.pid;
    const lines = execFileSync('ss', ['-tnpH']).toString().split('\n').filter((l) => l.includes(`pid=${pid},`));
    const peers = lines.map((l) => l.trim().split(/\s+/)[4]);
    console.log(`koneksi server (pid ${pid}):`, peers.length, [...new Set(peers.map((p) => p.replace(/:\d+$/, '')))]);
    for (const p of peers) expect(p).toMatch(/^(127\.0\.0\.1|\[::ffff:127\.0\.0\.1\]):\d+$/);
  }
  expect(errors).toEqual([]);
  for (const b of [...botsA, ...botsB]) b.close();
  opA.s.close(); opB.s.close();
  await Promise.all([p1.ctx, p2b.ctx, spec.ctx, specB.ctx, screenCtx, opCtx].map((c: BrowserContext) => c.close()));
});
