// Restart di setiap batas penting: keadaan tersimpan, dijeda, tidak ada fase terlewat yang dijalankan.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Hub } from '../../src/server/hub';
import { Store } from '../../src/server/store';
import type { Phase } from '../../src/shared/engine';
import { seeded } from './helpers';

const dir = mkdtempSync(join(tmpdir(), 'mds-rs-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

let now = 1_900_000_000_000;
const clock = () => now;

function boot(file: string) {
  const store = new Store(file);
  const hub = new Hub(store, { now: clock, rng: seeded(11) });
  hub.load();
  return { store, hub };
}

function timeout(hub: Hub, id: string) {
  const m = hub.tables.get(id)!.match!;
  now = Math.max(now, m.deadline!);
  const r = hub.dispatch(id, { t: 'play', cmd: { t: 'timeout', phaseId: m.phaseId } }, { kind: 'system' });
  if (!r.ok) throw new Error(r.error);
}

describe('restart di setiap batas penting', () => {
  const stops: Phase[] = ['deal', 'malam', 'fajar', 'voting', 'putusan', 'akhir'];
  for (const stop of stops) {
    it(`restart saat ${stop}`, () => {
      const file = join(dir, `${stop}.db`);
      let { store, hub } = boot(file);
      const t = hub.create('Meja Restart', 8);
      const dev = (s: number) => ({ kind: 'device' as const, device: `dev${s}` });
      for (let s = 1; s <= 8; s++) {
        expect(hub.dispatch(t.id, { t: 'claim', seat: s, nick: `P${s}` }, dev(s)).ok).toBe(true);
        hub.dispatch(t.id, { t: 'verify', seat: s, ok: true }, { kind: 'operator' });
        hub.dispatch(t.id, { t: 'ready', ready: true }, dev(s));
      }
      expect(hub.dispatch(t.id, { t: 'start' }, { kind: 'operator' }).ok).toBe(true);
      const m0 = () => hub.tables.get(t.id)!.match!;
      const wolves = m0().seats.filter((s) => m0().role[s].startsWith('serigala'));
      const victim = m0().seats.find((s) => !wolves.includes(s))!;
      const go = (target: Phase) => {
        let guard = 0;
        while (m0().phase !== target && guard++ < 50) {
          const m = m0();
          if (m.phase === 'deal') for (const s of m.seats) hub.dispatch(t.id, { t: 'play', cmd: { t: 'ack' } }, dev(s));
          else if (m.phase === 'malam') {
            for (const w of wolves) hub.dispatch(t.id, { t: 'play', cmd: { t: 'night', phaseId: m.phaseId, choice: { wolf: victim } } }, dev(w));
            if (target === 'malam') break;
            timeout(hub, t.id);
          } else if (m.phase === 'musyawarah') hub.dispatch(t.id, { t: 'play', cmd: { t: 'skip' } }, { kind: 'operator' });
          else if (m.phase === 'voting') {
            const alive = m.seats.filter((s) => m.alive[s]);
            // Semua memilih serigala pertama yang hidup, kecuali dia sendiri.
            const target2 = alive.find((s) => wolves.includes(s))!;
            for (const s of alive.slice(0, target === 'voting' ? 3 : alive.length)) {
              hub.dispatch(t.id, { t: 'play', cmd: { t: 'vote', phaseId: m.phaseId, choice: s === target2 ? alive.find((x) => x !== s)! : target2 } }, dev(s));
            }
            if (target === 'voting') break;
            if (m0().phase === 'voting') timeout(hub, t.id);
          } else if (m.phase === 'akhir') break;
          else timeout(hub, t.id);
        }
      };
      go(stop);
      if (stop === 'akhir') {
        // Jalankan terus sampai selesai.
        let g = 0;
        while (m0().phase !== 'akhir' && g++ < 200) {
          const m = m0();
          if (m.phase === 'musyawarah') hub.dispatch(t.id, { t: 'play', cmd: { t: 'skip' } }, { kind: 'operator' });
          else if (m.phase === 'voting' || m.phase === 'votingUlang') {
            const alive = m.seats.filter((s) => m.alive[s]);
            for (const s of alive) hub.dispatch(t.id, { t: 'play', cmd: { t: 'vote', phaseId: m.phaseId, choice: alive.find((x) => x !== s)! } }, dev(s));
            if (m0().phase === m.phase) timeout(hub, t.id);
          } else if (m.phase === 'malam') {
            const nw = m.seats.filter((s) => m.alive[s] && !wolves.includes(s));
            for (const w of wolves) hub.dispatch(t.id, { t: 'play', cmd: { t: 'night', phaseId: m.phaseId, choice: { wolf: nw[0] } } }, dev(w));
            timeout(hub, t.id);
          } else timeout(hub, t.id);
        }
      }
      const before = structuredClone(m0());
      expect(before.phase).toBe(stop);
      // Server mati 10 menit.
      hub.stop();
      store.close();
      now += 600_000;
      ({ store, hub } = boot(file));
      const after = m0();
      expect(after.id).toBe(before.id);
      expect(after.phaseId).toBe(before.phaseId);
      expect(after.round).toBe(before.round);
      expect(after.alive).toEqual(before.alive);
      expect(after.inbox).toEqual(before.inbox);
      expect(after.ballots).toEqual(before.ballots);
      expect(after.night).toEqual(before.night);
      expect(after.outcome).toEqual(before.outcome);
      if (stop === 'akhir') {
        expect(after.paused).toBe(false);
      } else {
        expect(after.paused).toBe(true);
        expect(after.remaining).toBeGreaterThanOrEqual(5_000);
        // Perintah bermain ditolak saat jeda; operator melanjutkan, lalu tenggat berjalan lagi.
        expect(hub.dispatch(t.id, { t: 'play', cmd: { t: 'ack' } }, dev(1)).error ?? 'dijeda').toMatch(/dijeda|dibagikan/);
        const rem = after.remaining!;
        expect(hub.dispatch(t.id, { t: 'play', cmd: { t: 'resume' } }, { kind: 'operator' }).ok).toBe(true);
        expect(m0().deadline).toBe(now + rem);
        const pid = m0().phaseId;
        timeout(hub, t.id);
        expect(m0().phaseId).not.toBe(pid);
      }
      hub.stop();
      store.close();
    });
  }
});
