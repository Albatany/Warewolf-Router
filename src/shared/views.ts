// Bentuk data yang dikirim ke klien. Setiap field di sini sudah disaring per penerima.
import type { Check } from './compose';
import type { Announcement, Ballot, NightChoice, Outcome, Phase, Prediction, PrivateMsg, Seat, Timers, Death } from './engine';
import type { Mode, RoleId, Team } from './roles';
import type { LogLine, SetupPath } from './table';

export interface PkgOffer { id: string; name: string; mode: Mode; roles: RoleId[]; named: boolean }

export interface SeatView {
  n: Seat;
  nick: string | null;
  taken: boolean;
  verified: boolean;
  ready: boolean;
  alive: boolean | null;
  online: boolean;
}

export interface MatchPublic {
  id: string;
  mode: Mode;
  phase: Phase;
  phaseId: string;
  phaseSeq: number;
  round: number;
  remainingMs: number | null;
  totalMs: number | null;
  paused: boolean;
  announce: Announcement | null;
  candidates: Seat[] | null;
  outcome: Outcome | null;
  recap: { seat: Seat; nick: string; role: RoleId; alive: boolean; death: Death | null }[] | null;
}

export interface MeView {
  seat: Seat;
  nick: string;
  verified: boolean;
  ready: boolean;
  pkgVote: string | null;
  card: null | {
    role: RoleId;
    team: Team;
    alive: boolean;
    pack: { seat: Seat; nick: string; role: RoleId; alive: boolean; wolf: Seat | null }[] | null;
    night: NightChoice;
    used: string[];
    guardLast: Seat | null;
    mark: Seat | null;
    will: string | null;
    predictions: Prediction[] | null;
    ballot: Ballot | null;
    inbox: PrivateMsg[];
    acked: boolean;
  };
}

export interface TablePublic {
  id: string;
  code: string;
  name: string;
  closed: boolean;
  seatCount: number;
  path: SetupPath;
  mode: Mode;
  compName: string;
  roles: RoleId[] | null;
  check: Check;
  timers: Timers;
  pkgVote: null | { offered: PkgOffer[]; closed: boolean; top: string[] | null; voters: number; tally: Record<string, number> | null };
}

export interface View {
  v: number;
  kind: 'player' | 'spectator' | 'screen' | 'operator';
  table: TablePublic;
  seats: SeatView[];
  match: MatchPublic | null;
  log: LogLine[];
  spectators: number;
  audio: boolean;
  me: MeView | null;
}

export interface OperatorSeat extends SeatView { device: string | null; connections: number }
export interface OperatorTable extends View {
  opSeats: OperatorSeat[];
  pairing: { seat: Seat; code: string; expiresInMs: number }[];
  history: { matchId: string; winner: string; endedAt: number }[];
  publicUrl: string;
  createdAt: number;
}
export interface OperatorSnapshot {
  v: number;
  tables: OperatorTable[];
  lanUrl: string;
  adminUrl: string | null;
  audioTable: string | null;
}
