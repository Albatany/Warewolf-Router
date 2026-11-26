import { describe, expect, it } from 'vitest';
import { applyMatch, startMatch, DEFAULT_TIMERS, type MatchState } from '../../src/shared/engine';
import { PRESETS, offersFor, validateComposition, countRoles, MIN_SEATS, MAX_SEATS, klasikBase, jejakBase } from '../../src/shared/compose';
import { ROLES, ROLE_ORDER, isWolf, type RoleId } from '../../src/shared/roles';
import { mkCtx, night, run, scripted, setup, timeout, toFirstNight, toNextNight, toVoting, tryRun, vote, seeded } from './helpers';

const W = (n: number): RoleId[] => Array(n).fill('warga');

describe('komposisi', () => {
  it('empat preset tepat dan valid', () => {
    const want: Record<string, Partial<Record<RoleId, number>>> = {
      klasik8: { serigalaKawanan: 2, penerawang: 1, penjaga: 1, warga: 4 },
      jejak8: { serigalaKawanan: 1, serigalaPelintas: 1, saksiRonda: 1, penjaga: 1, warga: 4 },
      jejak10: { serigalaKawanan: 1, serigalaPelintas: 1, saksiRonda: 1, juruTambat: 1, penjaga: 1, warga: 5 },
      jejak12: { serigalaKawanan: 2, serigalaPelintas: 1, penerawang: 1, penjaga: 1, saksiRonda: 1, juruWasiat: 1, warga: 5 },
    };
    for (const p of PRESETS) {
      expect(countRoles(p.roles)).toEqual(want[p.id]);
      const c = validateComposition(p.mode, p.roles, p.roles.length);
      expect(c.errors).toEqual([]);
      expect(c.warnings.filter((w) => w.includes('belum'))).toEqual([]);
    }
  });

  it('2–3 paket valid untuk 8–16 kursi, preset bernama didahulukan', () => {
    for (let n = MIN_SEATS; n <= MAX_SEATS; n++) {
      const offers = offersFor(n);
      expect(offers.length).toBeGreaterThanOrEqual(2);
      expect(offers.length).toBeLessThanOrEqual(3);
      for (const o of offers) {
        expect(o.roles.length).toBe(n);
        expect(validateComposition(o.mode, o.roles, n).errors).toEqual([]);
        expect(o.roles.some((r) => ROLES[r].team === 'netral')).toBe(false);
      }
      const named = PRESETS.filter((p) => p.roles.length === n);
      named.forEach((p, i) => expect(offers[i].id).toBe(p.id));
      const wolves = klasikBase(n).roles.filter(isWolf).length;
      expect(wolves).toBe(n <= 10 ? 2 : n <= 14 ? 3 : 4);
      expect(jejakBase(n).roles.filter(isWolf).length).toBe(wolves);
    }
  });

  it('galat aturan dipisah dari peringatan', () => {
    expect(validateComposition('klasik', ['serigalaKawanan', 'saksiRonda', ...W(6)], 8).errors.join()).toMatch(/khusus Jejak/);
    expect(validateComposition('klasik', [...Array(4).fill('serigalaKawanan'), ...W(4)], 8).errors.join()).toMatch(/menyamai/);
    expect(validateComposition('klasik', ['serigalaKawanan', 'penjaga', 'penjaga', ...W(5)], 8).errors.join()).toMatch(/hanya boleh satu/);
    expect(validateComposition('klasik', W(8), 8).errors.join()).toMatch(/Serigala/);
    expect(validateComposition('klasik', ['serigalaKawanan', ...Array(7).fill('juruRamal')], 8).errors.join()).toMatch(/Kampung|hanya boleh/);
    expect(validateComposition('klasik', ['serigalaKawanan', ...W(6)], 8).errors.join()).toMatch(/Jumlah kartu/);
    const warn = validateComposition('jejak', ['serigalaKawanan', 'pengelana', 'saksiRonda', ...W(5)], 8);
    expect(warn.errors).toEqual([]);
    expect(warn.warnings.length).toBeGreaterThan(0);
    // 16 kursi, 16 peran unik + Warga: kartu khusus maks satu.
    const big: RoleId[] = ROLE_ORDER.filter((r) => r !== 'warga' && !isWolf(r) && ROLES[r].team !== 'netral');
    const deck16 = [...big, 'serigalaKawanan', 'serigalaPengendus', 'serigalaPengabur', 'serigalaKabut', ...W(16 - big.length - 4)] as RoleId[];
    expect(validateComposition('jejak', deck16, 16).errors).toEqual([]);
  });
});

describe('pembagian kartu', () => {
  it('jumlah kartu tetap sah pada banyak seed (8 dan 16 kursi)', () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (const n of [8, 16]) {
        const ctx = mkCtx(seed);
        const deck = offersFor(n)[seed % 2].roles;
        const seats = Array.from({ length: n }, (_, i) => i + 1);
        const m = startMatch({ seats, nick: Object.fromEntries(seats.map((s) => [s, `P${s}`])), deck, mode: 'jejak', timers: DEFAULT_TIMERS }, ctx);
        expect(countRoles(Object.values(m.role))).toEqual(countRoles(deck));
      }
    }
  });
  it('acak benar-benar mengubah urutan antar seed', () => {
    const deals = new Set<string>();
    for (let seed = 1; seed <= 10; seed++) {
      const ctx = mkCtx(seed);
      const seats = Array.from({ length: 10 }, (_, i) => i + 1);
      const m = startMatch({ seats, nick: {}, deck: PRESETS[2].roles, mode: 'jejak', timers: DEFAULT_TIMERS }, ctx);
      deals.add(JSON.stringify(m.role));
    }
    expect(deals.size).toBeGreaterThan(5);
  });
});

describe('RONDE PEMBANDING WAJIB · Jejak 10 Dua Saksi', () => {
  it('lokasi, saksi, tambat, jejak umum, voting 4–4–2 lalu 5–5', () => {
    const ctx = mkCtx(3);
    // 1 Raka Pelintas, 2 Dini Saksi, 3 Ayu Juru Tambat, 4 Sari, 5 Tono Penjaga, 6 Bima, 7 Bayu, 8 Joko Kawanan, 9 Wati, 10 Eko
    const roles: RoleId[] = ['serigalaPelintas', 'saksiRonda', 'juruTambat', 'warga', 'penjaga', 'warga', 'warga', 'serigalaKawanan', 'warga', 'warga'];
    expect(countRoles(roles)).toEqual(countRoles(PRESETS.find((p) => p.id === 'jejak10')!.roles));
    let m = setup('jejak', roles, ctx);
    m = toFirstNight(m, ctx);
    expect(m.phase).toBe('malam');
    m = night(m, ctx, 1, { loc: 'dermaga', loc2: 'balai', wolf: 4 });
    m = night(m, ctx, 2, { loc: 'dermaga' });
    m = night(m, ctx, 3, { place: 'dermaga' });
    m = night(m, ctx, 5, { target: 4 });
    m = night(m, ctx, 6, { loc: 'balai' });
    m = night(m, ctx, 7, { loc: 'balai' });
    m = night(m, ctx, 8, { loc: 'pasar', wolf: 4 });
    m = night(m, ctx, 9, { loc: 'posRonda' });
    // Semua aksi masuk lebih dulu: malam tetap menunggu tenggat.
    expect(m.phase).toBe('malam');
    // Undian publik: saksi hanya punya 1 kandidat (indeks 0), lalu lokasi indeks 1 = Balai.
    ctx.setRng(scripted([0, 1]));
    m = timeout(m, ctx);
    expect(m.phase).toBe('fajar');
    expect(m.announce).toEqual({ kind: 'dawn', round: 1, victims: [], trail: { loc: 'balai', count: 3 }, wills: [] });
    expect(m.inbox[2]).toEqual([{ round: 1, kind: 'saksi', text: 'Di Dermaga kamu melihat Raka.' }]);
    expect(m.inbox[3]).toEqual([{ round: 1, kind: 'tambat', text: 'Dermaga disinggahi 2 orang.' }]);
    expect(m.alive[4]).toBe(true);
    expect(m.used[1]).toContain('lintas');
    // Voting 4–4–2: 4 untuk Raka(1), 4 untuk Bima(6), 2 abstain.
    m = toVoting(m, ctx);
    for (const s of [2, 3, 4, 5]) m = vote(m, ctx, s, 1);
    for (const s of [1, 7, 8, 9]) m = vote(m, ctx, s, 6);
    m = vote(m, ctx, 6, 'abstain');
    m = vote(m, ctx, 10, 'abstain');
    expect(m.phase).toBe('seri');
    expect(m.announce).toMatchObject({ kind: 'tie', tie: [1, 6], counts: [{ seat: 1, n: 4 }, { seat: 6, n: 4 }], abstain: 2 });
    m = timeout(m, ctx); // pembelaan
    expect(m.phase).toBe('pembelaan');
    m = timeout(m, ctx); // voting ulang
    expect(m.phase).toBe('votingUlang');
    expect(tryRun(m, { t: 'vote', seat: 2, phaseId: m.phaseId, choice: 4 }, ctx).error).toMatch(/kandidat/);
    expect(tryRun(m, { t: 'vote', seat: 1, phaseId: m.phaseId, choice: 1 }, ctx).error).toMatch(/dirimu/);
    for (const s of [2, 3, 4, 5, 6]) m = vote(m, ctx, s, 1);
    for (const s of [1, 7, 8, 9, 10]) m = vote(m, ctx, s, 6);
    expect(m.phase).toBe('putusan');
    expect(m.announce).toMatchObject({ kind: 'verdict', revote: true, result: 'tie', eliminated: null });
    expect(m.seats.every((s) => m.alive[s])).toBe(true);
    m = toNextNight(m, ctx);
    expect(m.phase).toBe('malam');
    expect(m.round).toBe(2);
  });
});

describe('malam', () => {
  const base: RoleId[] = ['serigalaKawanan', 'serigalaKawanan', 'penerawang', 'penjaga', 'peramu', 'pemburu', 'juruWasiat', 'warga', 'warga', 'warga'];

  it('suara kawanan: terbanyak tunggal menang; seri/kosong = tanpa serangan', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('klasik', base, ctx), ctx);
    m = night(m, ctx, 1, { wolf: 8 });
    m = night(m, ctx, 2, { wolf: 9 });
    m = timeout(m, ctx);
    expect(m.announce).toMatchObject({ victims: [] });
    expect(tryRun(m, { t: 'night', seat: 1, phaseId: m.phaseId, choice: { wolf: 8 } }, ctx).error).toBeTruthy();
    let m2 = toFirstNight(setup('klasik', base, ctx), ctx);
    expect(tryRun(m2, { t: 'night', seat: 1, phaseId: m2.phaseId, choice: { wolf: 2 } }, ctx).error).toMatch(/bukan Serigala/);
    expect(tryRun(m2, { t: 'night', seat: 8, phaseId: m2.phaseId, choice: { wolf: 9 } }, ctx).error).toMatch(/Hanya Serigala/);
    m2 = night(m2, ctx, 1, { wolf: 8 });
    m2 = night(m2, ctx, 2, { wolf: 8 });
    m2 = timeout(m2, ctx);
    expect(m2.alive[8]).toBe(false);
    expect(m2.death[8]).toEqual({ round: 1, when: 'malam', cause: 'serangan' });
  });

  it('pilihan sah terakhir yang dibekukan', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('klasik', base, ctx), ctx);
    m = night(m, ctx, 1, { wolf: 8 });
    m = night(m, ctx, 1, { wolf: 9 });
    m = night(m, ctx, 2, { wolf: 9 });
    m = timeout(m, ctx);
    expect(m.alive[9]).toBe(false);
    expect(m.alive[8]).toBe(true);
  });

  it('Penjaga: bukan diri sendiri, tidak dua malam berturut-turut, malam terlewat memutus urutan', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('klasik', base, ctx), ctx);
    expect(tryRun(m, { t: 'night', seat: 4, phaseId: m.phaseId, choice: { target: 4 } }, ctx).error).toMatch(/dirinya/);
    m = night(m, ctx, 4, { target: 8 });
    m = night(m, ctx, 1, { wolf: 8 }); m = night(m, ctx, 2, { wolf: 8 });
    m = timeout(m, ctx);
    expect(m.alive[8]).toBe(true);
    expect(m.announce).toMatchObject({ victims: [] });
    m = toVoting(m, ctx);
    for (const s of m.seats) m = vote(m, ctx, s, 'abstain');
    expect(m.announce).toMatchObject({ result: 'none' });
    m = toNextNight(m, ctx);
    expect(tryRun(m, { t: 'night', seat: 4, phaseId: m.phaseId, choice: { target: 8 } }, ctx).error).toMatch(/semalam/);
    m = timeout(m, ctx); // penjaga melewatkan malam 2
    m = toVoting(m, ctx);
    for (const s of m.seats.filter((x) => m.alive[x])) m = vote(m, ctx, s, 'abstain');
    m = toNextNight(m, ctx);
    m = night(m, ctx, 4, { target: 8 }); // boleh lagi
    expect(m.night[4].target).toBe(8);
  });

  it('Peramu sekali pakai, habis walau aman; pelindung bertumpuk', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('klasik', base, ctx), ctx);
    m = night(m, ctx, 5, { target: 5 }); // diri sendiri boleh
    m = night(m, ctx, 4, { target: 9 });
    m = night(m, ctx, 1, { wolf: 9 }); m = night(m, ctx, 2, { wolf: 9 });
    m = timeout(m, ctx);
    expect(m.used[5]).toContain('ramuan');
    expect(m.alive[9]).toBe(true);
    m = toVoting(m, ctx);
    for (const s of m.seats) m = vote(m, ctx, s, 'abstain');
    m = toNextNight(m, ctx);
    expect(tryRun(m, { t: 'night', seat: 5, phaseId: m.phaseId, choice: { target: 8 } }, ctx).error).toMatch(/habis/);
    // Bertumpuk: penjaga + ramuan pada sasaran yang sama di setup baru.
    const c2 = mkCtx();
    let n = toFirstNight(setup('klasik', base, c2), c2);
    n = night(n, c2, 5, { target: 10 }); n = night(n, c2, 4, { target: 10 });
    n = night(n, c2, 1, { wolf: 10 }); n = night(n, c2, 2, { wolf: 10 });
    n = timeout(n, c2);
    expect(n.alive[10]).toBe(true);
    expect(n.used[5]).toContain('ramuan');
    expect(n.guardLast).toBe(10);
  });

  it('rantai Pemburu malam: proteksi tidak menahan tanda; wasiat dibacakan sekali', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('klasik', base, ctx), ctx);
    m = run(m, { t: 'will', seat: 7, text: 'Aku curiga Raka. <b>tebal</b>' }, ctx);
    m = run(m, { t: 'mark', seat: 6, target: 7 }, ctx);
    m = night(m, ctx, 4, { target: 7 }); // penjaga melindungi 7, tapi tanda tetap menembus
    m = night(m, ctx, 1, { wolf: 6 }); m = night(m, ctx, 2, { wolf: 6 });
    m = timeout(m, ctx);
    expect(m.alive[6]).toBe(false);
    expect(m.alive[7]).toBe(false);
    expect(m.death[7].cause).toBe('pemburu');
    expect(m.announce).toMatchObject({ victims: [6, 7], wills: [{ seat: 7, text: 'Aku curiga Raka. <b>tebal</b>' }] });
    expect(m.willRead).toBe(true);
    expect(m.outcome).toBeNull();
  });

  it('rantai Pemburu siang dan tanda pada orang yang sudah gugur', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('klasik', base, ctx), ctx);
    m = run(m, { t: 'mark', seat: 6, target: 9 }, ctx);
    m = night(m, ctx, 1, { wolf: 9 }); m = night(m, ctx, 2, { wolf: 9 });
    m = timeout(m, ctx);
    expect(m.alive[9]).toBe(false);
    m = toVoting(m, ctx);
    for (const s of m.seats.filter((x) => m.alive[x] && x !== 6)) m = vote(m, ctx, s, 6);
    m = vote(m, ctx, 6, 'abstain');
    expect(m.announce).toMatchObject({ eliminated: 6, also: [] }); // sasaran sudah gugur → efek selesai
    // Tanda aktif saat dieliminasi siang:
    const c2 = mkCtx();
    let n = toFirstNight(setup('klasik', base, c2), c2);
    n = timeout(n, c2);
    n = timeout(n, c2); n = timeout(n, c2); // ramalan → musyawarah
    n = run(n, { t: 'mark', seat: 6, target: 1 }, c2);
    n = run(n, { t: 'skip' }, c2);
    for (const s of n.seats.filter((x) => x !== 6)) n = vote(n, c2, s, 6);
    n = vote(n, c2, 6, 'abstain');
    expect(n.announce).toMatchObject({ eliminated: 6, also: [1] });
    expect(n.death[1].cause).toBe('pemburu');
  });

  it('wasiat dibatasi panjangnya dan hanya bisa diubah selagi hidup', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('klasik', base, ctx), ctx);
    m = run(m, { t: 'will', seat: 7, text: 'x'.repeat(500) }, ctx);
    expect(m.will.length).toBe(140);
    expect(tryRun(m, { t: 'will', seat: 8, text: 'hai' }, ctx).error).toBeTruthy();
  });

  it('Penerawang hanya untuk pemilik yang masih hidup sesudah semua efek', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('klasik', base, ctx), ctx);
    m = night(m, ctx, 3, { target: 1 });
    m = night(m, ctx, 1, { wolf: 3 }); m = night(m, ctx, 2, { wolf: 3 });
    m = timeout(m, ctx);
    expect(m.alive[3]).toBe(false);
    expect(m.inbox[3]).toBeUndefined();
    const log = m.log.find((e) => e.kind === 'night');
    expect(log && log.kind === 'night' && log.results[0].text).toBe('Raka: Serigala.');
  });
});

describe('peran Jejak', () => {
  const J: RoleId[] = ['serigalaKawanan', 'serigalaPengendus', 'serigalaPengabur', 'serigalaKabut', 'serigalaPelintas',
    'saksiRonda', 'juruTambat', 'pembacaArus', 'penjaga', 'penerawang', 'pengelana', 'juruRamal', 'warga', 'warga', 'warga', 'warga'];

  it('Pelintas: satu lokasi tidak menghabiskan; dua lokasi dicatat di keduanya', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('jejak', J, ctx), ctx);
    m = night(m, ctx, 5, { loc: 'pasar' });
    m = timeout(m, ctx);
    expect(m.used[5] ?? []).not.toContain('lintas');
    m = toVoting(m, ctx);
    for (const s of m.seats) m = vote(m, ctx, s, 'abstain');
    m = toNextNight(m, ctx);
    m = night(m, ctx, 5, { loc: 'pasar', loc2: 'pasar' });
    expect(m.night[5].loc2).toBeNull();
    m = night(m, ctx, 5, { loc: 'pasar', loc2: 'dermaga' });
    m = night(m, ctx, 7, { place: 'dermaga' });
    m = timeout(m, ctx);
    expect(m.used[5]).toContain('lintas');
    expect(m.inbox[7].at(-1)!.text).toBe('Dermaga disinggahi 1 orang.');
  });

  it('Saksi: sendirian, di rumah tanpa pengamatan, banyak pengunjung diundi', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('jejak', J, ctx), ctx);
    m = night(m, ctx, 6, { loc: 'balai' });
    m = timeout(m, ctx);
    expect(m.inbox[6][0].text).toMatch(/sendirian/);
    m = toVoting(m, ctx);
    for (const s of m.seats) m = vote(m, ctx, s, 'abstain');
    m = toNextNight(m, ctx);
    m = timeout(m, ctx); // saksi di rumah
    expect(m.inbox[6].length).toBe(1);
    m = toVoting(m, ctx);
    for (const s of m.seats) m = vote(m, ctx, s, 'abstain');
    m = toNextNight(m, ctx);
    for (const s of [6, 13, 14, 15]) m = night(m, ctx, s, { loc: 'pasar' });
    ctx.setRng(scripted([2, 0]));
    m = timeout(m, ctx);
    expect(m.inbox[6][1].text).toBe('Di Pasar kamu melihat Nur.');
  });

  it('Juru Tambat menghitung dirinya bila hadir; Pembaca Arus sekali pakai', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('jejak', J, ctx), ctx);
    m = night(m, ctx, 7, { loc: 'pasar', place: 'pasar' });
    m = night(m, ctx, 13, { loc: 'pasar' });
    m = night(m, ctx, 5, { loc: 'balai', loc2: 'pasar' });
    m = night(m, ctx, 8, { pair: [5, 13] });
    m = timeout(m, ctx);
    expect(m.inbox[7][0].text).toBe('Pasar disinggahi 3 orang.');
    expect(m.inbox[8][0].text).toBe('Jalan Tono dan Maya bersilangan semalam.');
    m = toVoting(m, ctx);
    for (const s of m.seats) m = vote(m, ctx, s, 'abstain');
    m = toNextNight(m, ctx);
    expect(tryRun(m, { t: 'night', seat: 8, phaseId: m.phaseId, choice: { pair: [5, 13] } }, ctx).error).toMatch(/terpakai/);
  });

  it('Pengendus: Saksi di lokasi & Penjaga terdeteksi; perjalanan biasa, suara kawanan, tanda tidak', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('jejak', J, ctx), ctx);
    m = night(m, ctx, 6, { loc: 'dermaga' });
    m = night(m, ctx, 2, { target: 6 });
    m = timeout(m, ctx);
    expect(m.inbox[2][0].text).toBe('Bima memakai kemampuan malam.');
    expect(m.used[2]).toContain('endus');
    // Jalan biasa tidak dihitung (setup baru).
    const c2 = mkCtx();
    let n = toFirstNight(setup('jejak', J, c2), c2);
    n = night(n, c2, 13, { loc: 'dermaga' });
    n = night(n, c2, 1, { wolf: 13 });
    n = night(n, c2, 2, { target: 1 });
    n = timeout(n, c2);
    expect(n.inbox[2][0].text).toBe('Raka tidak memakai kemampuan malam.');
  });

  it('Pengabur mengaburkan semua hasil malam itu, kemampuan tetap terpakai', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('jejak', J, ctx), ctx);
    m = night(m, ctx, 3, { use: true });
    m = night(m, ctx, 10, { target: 1 });
    m = night(m, ctx, 6, { loc: 'pasar' });
    m = night(m, ctx, 8, { pair: [1, 2] });
    m = night(m, ctx, 2, { target: 10 });
    m = timeout(m, ctx);
    for (const s of [10, 6, 8, 2]) expect(m.inbox[s][0].text).toBe('Tidak terbaca.');
    expect(m.used[8]).toContain('arus');
    expect(m.used[2]).toContain('endus');
    expect(m.used[3]).toContain('kabur');
  });

  it('Kabut menutup jejak umum, penyelidik tetap jalan', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('jejak', J, ctx), ctx);
    m = night(m, ctx, 4, { use: true });
    m = night(m, ctx, 7, { place: 'balai' });
    m = timeout(m, ctx);
    expect(m.announce).toMatchObject({ trail: { hidden: true } });
    expect(m.inbox[7][0].text).toMatch(/Balai disinggahi/);
    expect(tryRun(setup('klasik', ['serigalaKawanan', 'serigalaKabut', ...W(6)], ctx), { t: 'skip' }, ctx).error).toBeTruthy();
  });

  it('Klasik menolak lokasi', () => {
    const ctx = mkCtx();
    const m = toFirstNight(setup('klasik', ['serigalaKawanan', 'serigalaKawanan', 'penerawang', 'penjaga', ...W(4)], ctx), ctx);
    expect(tryRun(m, { t: 'night', seat: 5, phaseId: m.phaseId, choice: { loc: 'pasar' } }, ctx).error).toMatch(/Klasik/);
    expect(applyMatch(m, { t: 'night', seat: 5, phaseId: m.phaseId, choice: { lantern: true } }, ctx).error).toBeUndefined();
  });
});

describe('voting dan hari', () => {
  const roles: RoleId[] = ['serigalaKawanan', 'serigalaKawanan', 'penerawang', 'penjaga', 'juruRamal', 'warga', 'warga', 'warga', 'warga', 'warga'];

  function toDay(seed = 1) {
    const ctx = mkCtx(seed);
    let m = toFirstNight(setup('klasik', roles, ctx), ctx);
    m = timeout(m, ctx);
    return { ctx, m };
  }

  it('semua abstain langsung menutup hari; tidak bisa memilih diri; tanda terima idempoten', () => {
    let { ctx, m } = toDay();
    m = toVoting(m, ctx);
    expect(tryRun(m, { t: 'vote', seat: 3, phaseId: m.phaseId, choice: 3 }, ctx).error).toMatch(/dirimu/);
    const r1 = applyMatch(m, { t: 'vote', seat: 3, phaseId: m.phaseId, choice: 1 }, ctx);
    const r2 = applyMatch(r1.m, { t: 'vote', seat: 3, phaseId: m.phaseId, choice: 1 }, ctx);
    expect(r2.receipt).toBe(r1.receipt);
    expect(r2.changed).toBe(false);
    expect(applyMatch(r1.m, { t: 'vote', seat: 3, phaseId: m.phaseId, choice: 2 }, ctx).error).toMatch(/terkunci/);
    m = r1.m;
    // tenggat: yang belum mengunci dihitung abstain → 1 suara untuk Raka = eliminasi
    m = timeout(m, ctx);
    expect(m.announce).toMatchObject({ kind: 'verdict', eliminated: 1, counts: [{ seat: 1, n: 1 }], abstain: 9 });
    expect(Object.keys(m.ballots)).toEqual([]); // suara individu dibuang
    const day = m.log.find((e) => e.kind === 'day');
    expect(JSON.stringify(day)).not.toMatch(/receipt|"3":/);
  });

  it('paket lama setelah fase berubah ditolak', () => {
    let { ctx, m } = toDay();
    const oldPhase = m.phaseId;
    m = toVoting(m, ctx);
    expect(tryRun(m, { t: 'vote', seat: 3, phaseId: oldPhase, choice: 1 }, ctx).error).toMatch(/ditutup/);
    expect(tryRun(m, { t: 'timeout', phaseId: oldPhase }, ctx).error).toBe('stale');
  });

  it('balapan timer dengan voting: timeout setelah semua mengunci tidak menggandakan hasil', () => {
    let { ctx, m } = toDay();
    m = toVoting(m, ctx);
    const pid = m.phaseId;
    for (const s of m.seats) m = vote(m, ctx, s, s === 1 ? 2 : 1);
    expect(m.phase).toBe('putusan');
    expect(tryRun(m, { t: 'timeout', phaseId: pid }, ctx).error).toBe('stale');
    expect(m.seats.filter((s) => !m.alive[s])).toEqual([1]);
  });

  it('Juru Ramal: dua tebakan tepat menang; hari tanpa eliminasi salah; dinilai walau ia gugur', () => {
    let { ctx, m } = toDay();
    m = timeout(m, ctx); // ramalan
    expect(m.phase).toBe('ramalan');
    expect(tryRun(m, { t: 'predict', seat: 6, phaseId: m.phaseId, target: 1 }, ctx).error).toBeTruthy();
    m = run(m, { t: 'predict', seat: 5, phaseId: m.phaseId, target: 1 }, ctx);
    expect(tryRun(m, { t: 'predict', seat: 5, phaseId: m.phaseId, target: 2 }, ctx).error).toMatch(/sudah terkunci/);
    m = timeout(m, ctx);
    m = run(m, { t: 'skip' }, ctx);
    for (const s of m.seats.filter((x) => x !== 1)) m = vote(m, ctx, s, 1);
    m = vote(m, ctx, 1, 'abstain');
    expect(m.predictions[0].correct).toBe(true);
    m = toNextNight(m, ctx);
    m = night(m, ctx, 2, { wolf: 5 }); // peramal gugur malam 2
    m = timeout(m, ctx);
    expect(m.alive[5]).toBe(false);
    expect(m.predictions).toHaveLength(1);
  });

  it('kemenangan dicek sesudah fajar dan sesudah putusan; netral ikut dihitung paritas', () => {
    // 2 serigala vs 2 lain (1 netral) sesudah fajar → serigala menang
    const ctx = mkCtx();
    let m = toFirstNight(setup('klasik', ['serigalaKawanan', 'serigalaKawanan', 'juruRamal', 'warga', 'warga', 'warga', 'warga', 'warga'], ctx), ctx);
    for (const s of [5, 6, 7]) m.alive[s] = false;
    m = night(m, ctx, 1, { wolf: 8 }); m = night(m, ctx, 2, { wolf: 8 });
    m = timeout(m, ctx);
    expect(m.outcome?.winner).toBe('serigala');
    m = timeout(m, ctx);
    expect(m.phase).toBe('akhir');
    expect(m.outcome!.missions[0]).toMatchObject({ role: 'juruRamal', success: false });
    // Siang: serigala terakhir disingkirkan → kampung
    const c2 = mkCtx();
    let n = toFirstNight(setup('klasik', ['serigalaKawanan', 'penerawang', 'warga', 'warga', 'warga', 'warga', 'warga', 'warga'], c2), c2);
    n = timeout(n, c2);
    expect(n.outcome).toBeNull();
    n = toVoting(n, c2);
    for (const s of n.seats.filter((x) => x !== 1)) n = vote(n, c2, s, 1);
    n = vote(n, c2, 1, 2);
    expect(n.outcome?.winner).toBe('kampung');
    expect(n.phase).toBe('putusan');
    n = timeout(n, c2);
    expect(n.phase).toBe('akhir');
    const before = JSON.stringify(n.outcome);
    expect(tryRun(n, { t: 'timeout', phaseId: n.phaseId }, c2).error).toBeTruthy();
    expect(JSON.stringify(n.outcome)).toBe(before);
  });

  it('hanya netral tersisa atau semua gugur = seri', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('jejak', ['serigalaKawanan', 'pemburu', 'pengelana', 'warga', 'warga', 'warga', 'warga', 'warga'], ctx), ctx);
    for (const s of [4, 5, 6, 7, 8]) m.alive[s] = false;
    m = run(m, { t: 'mark', seat: 2, target: 1 }, ctx);
    m = night(m, ctx, 1, { wolf: 2 });
    for (const l of ['dermaga'] as const) m = night(m, ctx, 3, { loc: l });
    m = timeout(m, ctx);
    expect(m.alive[1]).toBe(false);
    expect(m.alive[2]).toBe(false);
    expect(m.outcome?.winner).toBe('seri');
    expect(m.outcome!.missions[0]).toMatchObject({ role: 'pengelana', success: false });
  });

  it('Pengelana menang pribadi setelah tiga lokasi berbeda dan hidup', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('jejak', ['serigalaKawanan', 'saksiRonda', 'pengelana', 'warga', 'warga', 'warga', 'warga', 'warga'], ctx), ctx);
    for (const loc of ['dermaga', 'balai', 'pasar'] as const) {
      m = night(m, ctx, 3, { loc });
      m = timeout(m, ctx);
      m = toVoting(m, ctx);
      for (const s of m.seats) m = vote(m, ctx, s, 'abstain');
      if (loc !== 'pasar') m = toNextNight(m, ctx);
    }
    m = timeout(m, ctx); // senja
    m = timeout(m, ctx); // malam
    m = run(m, { t: 'abort' }, ctx);
    expect(m.outcome?.winner).toBe('dibatalkan');
    expect(m.outcome!.missions[0].success).toBe(false); // dibatalkan: tanpa pemenang rekaan
    expect(m.visited[3].sort()).toEqual(['balai', 'dermaga', 'pasar']);
  });
});

describe('jeda dan ketahanan', () => {
  it('jeda membekukan sisa waktu dan perintah; lanjut menyusun ulang tenggat', () => {
    const ctx = mkCtx();
    let m = toFirstNight(setup('klasik', ['serigalaKawanan', 'serigalaKawanan', 'penerawang', 'penjaga', ...W(4)], ctx), ctx);
    ctx.advance(10_000);
    m = run(m, { t: 'pause' }, ctx);
    expect(m.remaining).toBe(35_000);
    expect(m.deadline).toBeNull();
    expect(tryRun(m, { t: 'night', seat: 1, phaseId: m.phaseId, choice: { wolf: 5 } }, ctx).error).toMatch(/dijeda/);
    ctx.advance(600_000);
    m = run(m, { t: 'resume' }, ctx);
    expect(m.deadline).toBe(ctx.now + 35_000);
    expect(tryRun(m, { t: 'timeout', phaseId: m.phaseId }, ctx).error).toBe('early');
  });

  it('banyak seed: permainan acak selalu berakhir sah', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const ctx = mkCtx(seed);
      const pick = seeded(seed * 31);
      const n = 8 + (seed % 9);
      const offers = offersFor(n);
      const pkg = offers[seed % offers.length];
      const seats = Array.from({ length: n }, (_, i) => i + 1);
      let m: MatchState = startMatch({ seats, nick: Object.fromEntries(seats.map((s) => [s, `P${s}`])), deck: pkg.roles, mode: pkg.mode, timers: DEFAULT_TIMERS }, ctx);
      let guard = 0;
      while (m.phase !== 'akhir' && guard++ < 400) {
        const alive = m.seats.filter((s) => m.alive[s]);
        const any = () => alive[pick.int(alive.length)];
        if (m.phase === 'malam') {
          for (const s of alive) {
            const tries = [{ loc: (['dermaga', 'balai', 'posRonda', 'pasar', null] as const)[pick.int(5)] }, { wolf: any() }, { target: any() }, { place: 'pasar' as const }, { use: true }, { pair: [any(), any()] as [number, number] }];
            for (const c of tries) { const r = applyMatch(m, { t: 'night', seat: s, phaseId: m.phaseId, choice: c }, ctx); if (!r.error) m = r.m; }
          }
        }
        if (m.phase === 'voting' || m.phase === 'votingUlang') {
          for (const s of alive) { const r = applyMatch(m, { t: 'vote', seat: s, phaseId: m.phaseId, choice: pick.int(4) ? any() : 'abstain' }, ctx); if (!r.error && r.changed) m = r.m; if (m.phase !== 'voting' && m.phase !== 'votingUlang') break; }
          if (m.phase !== 'voting' && m.phase !== 'votingUlang') continue;
        }
        m = timeout(m, ctx);
      }
      expect(m.phase).toBe('akhir');
      expect(['kampung', 'serigala', 'seri']).toContain(m.outcome!.winner);
      expect(countRoles(Object.values(m.role))).toEqual(countRoles(pkg.roles));
      for (const e of m.log) if (e.kind === 'day') {
        const total = e.first.reduce((a, c) => a + c.n, 0) + e.firstAbstain;
        expect(total).toBeLessThanOrEqual(n);
      }
      expect(m.outcome!.highlights.length).toBeLessThanOrEqual(3);
    }
  });
});
