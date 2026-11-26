// Proyeksi informasi per penerima. Satu-satunya tempat keadaan server diubah menjadi data kiriman.
import { packageById } from '../shared/compose';
import type { MatchState, Seat } from '../shared/engine';
import { phaseDuration } from '../shared/engine';
import { ROLES, isWolf } from '../shared/roles';
import { compositionOf, type TableState } from '../shared/table';
import type { MatchPublic, MeView, SeatView, TablePublic, View } from '../shared/views';

export interface Presence { online: (seat: Seat) => boolean; spectators: number }

export function tablePublic(t: TableState): TablePublic {
  const comp = compositionOf(t);
  const v = t.pkgVote;
  let pkgVote: TablePublic['pkgVote'] = null;
  if (v) {
    const tally: Record<string, number> = {};
    if (v.closed) for (const id of Object.values(v.votes)) if (id !== 'abstain') tally[id] = (tally[id] ?? 0) + 1;
    pkgVote = {
      offered: v.offered.map((id) => packageById(id)!).filter(Boolean).map((p) => ({ id: p.id, name: p.name, mode: p.mode, roles: p.roles, named: p.named })),
      closed: v.closed, top: v.top, voters: Object.keys(v.votes).length, tally: v.closed ? tally : null,
    };
  }
  return {
    id: t.id, code: t.code, name: t.name, closed: t.closed, seatCount: t.config.seatCount, path: t.config.path,
    mode: comp.mode, compName: comp.name, roles: comp.roles, check: comp.check, timers: t.config.timers, pkgVote,
  };
}

export function seatsView(t: TableState, p: Presence): SeatView[] {
  const m = t.match;
  return t.seats.map((s) => ({
    n: s.n, nick: s.nick, taken: !!s.owner, verified: s.verified, ready: s.ready,
    alive: m ? (m.seats.includes(s.n) ? !!m.alive[s.n] : null) : null,
    online: !!s.owner && p.online(s.n),
  }));
}

function totalMs(m: MatchState): number | null {
  const d = phaseDuration(m, m.phase);
  return d == null ? null : d * 1000;
}

export function matchPublic(m: MatchState, now: number): MatchPublic {
  const ended = m.phase === 'akhir';
  return {
    id: m.id, mode: m.mode, phase: m.phase, phaseId: m.phaseId, phaseSeq: m.phaseSeq, round: m.round,
    remainingMs: m.paused ? m.remaining : m.deadline == null ? null : Math.max(0, m.deadline - now),
    totalMs: totalMs(m), paused: m.paused, announce: m.announce,
    candidates: m.phase === 'seri' || m.phase === 'pembelaan' || m.phase === 'votingUlang' ? m.candidates : null,
    outcome: ended ? m.outcome : null,
    recap: ended ? m.seats.map((s) => ({ seat: s, nick: m.nick[s], role: m.role[s], alive: !!m.alive[s], death: m.death[s] ?? null })) : null,
  };
}

export function meView(t: TableState, seat: Seat): MeView {
  const s = t.seats[seat - 1];
  const m = t.match;
  const me: MeView = {
    seat, nick: s.nick ?? '', verified: s.verified, ready: s.ready,
    pkgVote: t.pkgVote?.votes[seat] ?? null, card: null,
  };
  if (!m || !m.seats.includes(seat)) return me;
  const role = m.role[seat];
  const wolf = isWolf(role);
  const night = m.phase === 'malam';
  me.card = {
    role, team: ROLES[role].team, alive: !!m.alive[seat],
    pack: wolf ? m.seats.filter((x) => isWolf(m.role[x])).map((x) => ({
      seat: x, nick: m.nick[x], role: m.role[x], alive: !!m.alive[x], wolf: night ? m.night[x]?.wolf ?? null : null,
    })) : null,
    night: night ? m.night[seat] ?? {} : {},
    used: m.used[seat] ?? [],
    guardLast: role === 'penjaga' ? m.guardLast : null,
    mark: role === 'pemburu' ? m.mark : null,
    will: role === 'juruWasiat' ? m.will : null,
    predictions: role === 'juruRamal' ? m.predictions : null,
    ballot: m.ballots[seat] ?? null,
    inbox: m.inbox[seat] ?? [],
    acked: m.acks.includes(seat),
  };
  return me;
}

export interface ViewCtx { now: number; version: number; presence: Presence; audio: boolean }

export function buildView(t: TableState, kind: View['kind'], seat: Seat | null, c: ViewCtx): View {
  return {
    v: c.version, kind, table: tablePublic(t), seats: seatsView(t, c.presence),
    match: t.match ? matchPublic(t.match, c.now) : null,
    log: t.log.slice(-40), spectators: c.presence.spectators, audio: c.audio,
    me: kind === 'player' && seat != null && t.seats[seat - 1]?.owner ? meView(t, seat) : null,
  };
}
