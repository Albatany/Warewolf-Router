import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { MatchPublic, OperatorSnapshot, View } from '../shared/views';
import type { TableCmd } from '../shared/table';

export interface Res { ok: boolean; error?: string; receipt?: string; code?: string; tableId?: string }
export type Status = 'connecting' | 'online' | 'offline' | 'revoked' | 'gone' | 'missing';
export interface Stamped<T> { data: T; at: number }

function emit(s: Socket | null, ev: string, payload: unknown): Promise<Res> {
  return new Promise((ok) => {
    if (!s?.connected) return ok({ ok: false, error: 'Sambungan ke laptop terputus. Tunggu sebentar, akan tersambung lagi.' });
    s.timeout(8000).emit(ev, payload, (err: unknown, r: Res) => ok(err ? { ok: false, error: 'Laptop tidak menjawab. Coba sekali lagi.' } : r));
  });
}

export function useTable(code: string, as: 'player' | 'spectator' | 'screen') {
  const [snap, setSnap] = useState<Stamped<View> | null>(null);
  const [status, setStatus] = useState<Status>('connecting');
  const [notice, setNotice] = useState<string | null>(null);
  const ref = useRef<Socket | null>(null);

  useEffect(() => {
    const s = io({ transports: ['websocket', 'polling'], reconnectionDelay: 400, reconnectionDelayMax: 2500 });
    ref.current = s;
    const join = () => s.emit('join', { code, as }, (r: Res) => { if (!r?.ok) setStatus('missing'); });
    s.on('connect', () => { setStatus('online'); join(); });
    s.on('disconnect', () => setStatus((st) => (st === 'revoked' || st === 'gone' ? st : 'offline')));
    s.on('snap', (v: View) => {
      setSnap((prev) => (!prev || v.v >= prev.data.v || v.match?.id !== prev.data.match?.id ? { data: v, at: performance.now() } : prev));
    });
    s.on('revoked', (p: { message: string }) => { setStatus('revoked'); setNotice(p.message); });
    s.on('gone', () => setStatus('gone'));
    // HP bangun dari tidur: sambung lagi segera, server mengirim keadaan terkini.
    const wake = () => { if (document.visibilityState === 'visible' && !s.connected && ref.current === s) s.connect(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      s.close();
    };
  }, [code, as]);

  const cmd = useCallback((c: TableCmd) => emit(ref.current, 'cmd', { cmd: c }), []);
  const pair = useCallback((pairCode: string) => emit(ref.current, 'pair', { code: pairCode }), []);
  const audio = useCallback((on: boolean) => { ref.current?.emit('audio', { on }); }, []);
  return { snap, view: snap?.data ?? null, status, notice, cmd, pair, audio };
}

export function useOperator() {
  const [snap, setSnap] = useState<Stamped<OperatorSnapshot> | null>(null);
  const [status, setStatus] = useState<Status>('connecting');
  const ref = useRef<Socket | null>(null);
  useEffect(() => {
    const s = io({ transports: ['websocket', 'polling'], reconnectionDelay: 400, reconnectionDelayMax: 2500 });
    ref.current = s;
    s.on('connect', () => { setStatus('online'); s.emit('op:hello', {}); });
    s.on('connect_error', () => setStatus('offline'));
    s.on('disconnect', () => setStatus('offline'));
    s.on('opsnap', (v: OperatorSnapshot) => setSnap({ data: v, at: performance.now() }));
    return () => { s.close(); };
  }, []);
  const call = useCallback((ev: string, payload: unknown) => emit(ref.current, ev, payload), []);
  const audioFor = useCallback((tableId: string | null) => { ref.current?.emit('op:audio', { tableId }); }, []);
  return { snap, status, call, audioFor };
}

/** Sisa waktu fase, dihitung dari waktu terima (bebas dari jam HP yang meleset). */
export function useRemaining(match: MatchPublic | null | undefined, at: number | undefined): number | null {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!match || match.paused || match.remainingMs == null) return;
    const id = setInterval(() => tick((x) => x + 1), 250);
    return () => clearInterval(id);
  }, [match]);
  if (!match || match.remainingMs == null || at == null) return null;
  if (match.paused) return match.remainingMs;
  return Math.max(0, match.remainingMs - (performance.now() - at));
}

export function fmtTime(ms: number | null): string {
  if (ms == null) return '';
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
