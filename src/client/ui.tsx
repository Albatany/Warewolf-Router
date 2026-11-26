import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Count, Seat } from '../shared/engine';
import { narrate, type Narration } from '../shared/narrative';
import { ROLES } from '../shared/roles';
import type { View } from '../shared/views';
import { RoleSymbol, CardBack } from './scene/RoleSymbol';
import type { WindowState } from './scene/Scene';

export const nickOf = (v: View, s: Seat) => v.seats[s - 1]?.nick ?? `Kursi ${s}`;

export function narrationOf(v: View): Narration | null {
  const m = v.match;
  if (!m) return null;
  return narrate({ phase: m.phase, round: m.round, mode: m.mode, announce: m.announce, candidates: m.candidates, outcome: m.outcome, nick: (s) => nickOf(v, s) });
}

export function windowsOf(v: View): WindowState[] {
  return Array.from({ length: 16 }, (_, i) => {
    const s = v.seats[i];
    if (!s || !s.taken) return 'empty';
    if (v.match && s.alive === false) return 'dead';
    return 'on';
  });
}

export function spotlightOf(v: View): Seat[] {
  const a = v.match?.announce;
  if (!a) return [];
  if (a.kind === 'dawn' && v.match!.phase === 'fajar') return a.victims;
  if (a.kind === 'verdict' && v.match!.phase === 'putusan' && a.eliminated != null) return [a.eliminated, ...a.also];
  return [];
}

export const isDayPhase = (p?: string) => ['ramalan', 'musyawarah', 'voting', 'seri', 'pembelaan', 'votingUlang', 'putusan'].includes(p ?? '');

/** Lembar bawah dengan fokus terkelola: fokus masuk saat buka, Esc menutup, fokus kembali saat tutup. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])');
    first?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={id} ref={box}>
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function PlayerPicker({ v, options, value, onPick, disabled, tags, label }: {
  v: View; options: Seat[]; value: Seat | null | undefined; onPick: (s: Seat) => void;
  disabled?: (s: Seat) => string | null; tags?: (s: Seat) => string | null; label: string;
}) {
  return (
    <ul className="pick-list" aria-label={label}>
      {options.map((s) => {
        const why = disabled?.(s) ?? null;
        const tag = why ?? tags?.(s) ?? null;
        return (
          <li key={s}>
            <button type="button" className="pick" aria-pressed={value === s} disabled={!!why} onClick={() => onPick(s)}>
              <span className="seatno" aria-hidden>{s}</span>
              <span>{nickOf(v, s)}</span>
              {tag && <span className="tag">{tag}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function SeatRing({ v, choice, mine, onPick }: { v: View; choice: Seat | null; mine: Seat | null; onPick: (s: Seat) => void }) {
  const n = v.seats.length;
  return (
    <div className="ring" role="group" aria-label="Kursi di meja">
      <div className="table-top" aria-hidden>{v.table.name}</div>
      {v.seats.map((s, i) => {
        const a = (-90 + (i * 360) / n) * (Math.PI / 180);
        const taken = s.taken && s.n !== mine;
        return (
          <button key={s.n} type="button" className={`chair ${taken ? 'taken' : ''} ${s.n === mine ? 'mine' : ''}`}
            style={{ left: `${50 + 43 * Math.cos(a)}%`, top: `${50 + 43 * Math.sin(a)}%` }}
            aria-pressed={choice === s.n} disabled={taken}
            aria-label={taken ? `Kursi ${s.n}, sudah ditempati ${s.nick}` : s.n === mine ? `Kursi ${s.n}, kursimu` : `Kursi ${s.n}, kosong`}
            onClick={() => onPick(s.n)}>
            <span>{s.n}<small>{s.nick ?? ''}</small></span>
          </button>
        );
      })}
    </div>
  );
}

/** Tombol tahan (mis. menutup lentera). Keyboard: Enter/Spasi langsung selesai. */
export function HoldButton({ onDone, label, doneLabel, done, ms = 1500 }: { onDone: () => void; label: string; doneLabel: string; done: boolean; ms?: number }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | null>(null);
  const stop = () => { setHolding(false); if (timer.current) clearTimeout(timer.current); timer.current = null; };
  const start = () => {
    if (done) return;
    setHolding(true);
    timer.current = window.setTimeout(() => { stop(); onDone(); }, ms);
  };
  return (
    <button type="button" className={`btn btn-primary btn-wide hold ${holding ? 'holding' : ''}`} disabled={done}
      onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!done) onDone(); } }}
      onContextMenu={(e) => e.preventDefault()}>
      <span className="fill" aria-hidden />
      <span>{done ? doneLabel : label}</span>
    </button>
  );
}

/** Amplop bersegel: tahan segel untuk mengintip, lepas untuk menutup. Tombol alternatif menutup sendiri saat pindah tab. */
export function Envelope({ v, holdHint = true }: { v: View; holdHint?: boolean }) {
  const [held, setHeld] = useState(false);
  const [toggled, setToggled] = useState(false);
  const open = held || toggled;
  useEffect(() => {
    const hide = () => { if (document.visibilityState !== 'visible') { setHeld(false); setToggled(false); } };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', hide);
    return () => { document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', hide); };
  }, []);
  const card = v.me?.card;
  if (!card) return null;
  const r = ROLES[card.role];
  return (
    <div className="envelope-wrap">
      <div className={`envelope ${open ? 'open' : ''}`}>
        <CardBack />
        {open && (
          <div className="card-face" aria-live="polite">
            <RoleSymbol role={card.role} size={72} />
            <span className={`team ${card.team}`}>Kubu {card.team === 'kampung' ? 'Kampung' : card.team === 'serigala' ? 'Serigala' : 'Netral'}</span>
            <h2>{r.name}</h2>
            <p className="short">{r.short}</p>
            {card.pack && (
              <div className="pack">
                <strong>Kawananmu:</strong>{' '}
                {card.pack.filter((p) => p.seat !== v.me!.seat).map((p) => `${p.nick} (${ROLES[p.role].name}${p.alive ? '' : ', gugur'})`).join(', ') || 'kamu sendirian'}
              </div>
            )}
            {/* Aturan lengkap hanya saat dibuka dengan tombol (bisa digulir); saat ditahan cukup intinya. */}
            {toggled && <p className="rule">{r.rule}</p>}
          </div>
        )}
        <button type="button" className="seal" aria-label="Tahan untuk mengintip kartu"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setHeld(true); }}
          onPointerUp={() => setHeld(false)} onPointerCancel={() => setHeld(false)} onLostPointerCapture={() => setHeld(false)}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setToggled(true); } }}>
          Tahan<br />segel
        </button>
      </div>
      {holdHint && <p className="muted small">Tahan segel untuk mengintip. Lepas, kartu tertutup lagi.</p>}
      <button type="button" className="btn btn-ghost btn-sm" aria-pressed={toggled} onClick={() => setToggled((x) => !x)}>
        {toggled ? 'Tutup kartu' : 'Buka kartu tanpa menahan'}
      </button>
    </div>
  );
}

export function Tally({ v, counts, abstain, animate = true }: { v: View; counts: Count[]; abstain: number; animate?: boolean }) {
  const max = Math.max(1, abstain, ...counts.map((c) => c.n));
  const total = counts.reduce((a, c) => a + c.n, 0) + abstain;
  return (
    <div className="stack">
      {animate && (
        <div className="ballots" aria-hidden>
          {Array.from({ length: Math.min(total, 16) }, (_, i) => (
            <span key={i} className="slip" style={{ animationDelay: `${i * 0.12}s`, ['--dx' as string]: `${((i * 37) % 120) - 60}px` }} />
          ))}
          <span className="box" />
        </div>
      )}
      <div className="tally" role="table" aria-label="Hasil voting">
        {counts.map((c) => (
          <div className="bar-row" role="row" key={c.seat}>
            <span role="cell">{nickOf(v, c.seat)}</span>
            <span role="cell" aria-hidden><span className="bar" style={{ width: `${(c.n / max) * 100}%`, animationDelay: animate ? '1.6s' : '0s' }} /></span>
            <span role="cell" className="n">{c.n}</span>
          </div>
        ))}
        <div className="bar-row" role="row">
          <span role="cell">Abstain</span>
          <span role="cell" aria-hidden><span className="bar abstain" style={{ width: `${(abstain / max) * 100}%`, animationDelay: animate ? '1.6s' : '0s' }} /></span>
          <span role="cell" className="n">{abstain}</span>
        </div>
      </div>
    </div>
  );
}

const CAUSE: Record<string, string> = { serangan: 'diserang kawanan', voting: 'disingkirkan balai', pemburu: 'terbawa tanda Pemburu' };

export function Recap({ v, size = 36 }: { v: View; size?: number }) {
  const m = v.match;
  if (!m?.recap || !m.outcome) return null;
  return (
    <div className="stack">
      <ul className="recap" aria-label="Kartu setiap pemain">
        {m.recap.map((r) => (
          <li key={r.seat} className={ROLES[r.role].team}>
            <RoleSymbol role={r.role} size={size} />
            <span><strong>{r.nick}</strong> · {ROLES[r.role].name}<br />
              <span className="muted small">{r.alive ? 'Bertahan sampai akhir' : `Gugur ${r.death?.when === 'malam' ? 'malam' : 'hari'} ke-${r.death?.round}, ${CAUSE[r.death?.cause ?? ''] ?? ''}`}</span>
            </span>
          </li>
        ))}
      </ul>
      {m.outcome.missions.length > 0 && (
        <div className="panel">
          <div className="section-title">Misi pribadi</div>
          {m.outcome.missions.map((x) => (
            <p key={x.seat}>{nickOf(v, x.seat)} ({ROLES[x.role].name}): <strong className={x.success ? 'ok' : 'err'}>{x.success ? 'berhasil' : 'gagal'}</strong>. <span className="muted">{x.note}</span></p>
          ))}
        </div>
      )}
    </div>
  );
}

export function Replay({ v, onStep }: { v: View; onStep?: (i: number) => void }) {
  const hs = v.match?.outcome?.highlights ?? [];
  // shown = jumlah peristiwa yang sudah tampil. Mulai 2,5 detik sesudah identitas dibuka,
  // supaya bunyi peristiwa pertama tidak menimpa bunyi akhir.
  const [shown, setShown] = useState(0);
  const stepped = useRef(-1);
  const skipped = useRef(false);
  useEffect(() => {
    if (shown >= hs.length) return;
    const id = setTimeout(() => setShown((x) => x + 1), shown === 0 ? 2500 : 4500);
    return () => clearTimeout(id);
  }, [shown, hs.length]);
  useEffect(() => {
    if (skipped.current || shown === 0 || stepped.current >= shown - 1) return;
    stepped.current = shown - 1;
    onStep?.(shown - 1); // satu bunyi per peristiwa
  }, [shown, onStep]);
  if (!hs.length) return null;
  return (
    <div className="stack">
      <div className="row">
        <div className="section-title" style={{ margin: 0 }}>Jalannya permainan</div>
        <span className="spacer" />
        {shown < hs.length && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { skipped.current = true; setShown(hs.length); }}>Lewati replay</button>}
      </div>
      <div className="highlights" aria-live="polite">
        {hs.slice(0, shown).map((h, i) => <p key={i} className="highlight">{h.text}</p>)}
      </div>
    </div>
  );
}

export function Composition({ roles }: { roles: View['table']['roles'] }) {
  if (!roles) return <p className="muted">Paket belum dipilih.</p>;
  const counts = new Map<string, number>();
  for (const r of roles) counts.set(r, (counts.get(r) ?? 0) + 1);
  return (
    <div className="composition">
      {[...counts].map(([r, n]) => (
        <span key={r} className={`chip ${ROLES[r as keyof typeof ROLES].team}`}>{n > 1 ? `${n}× ` : ''}{ROLES[r as keyof typeof ROLES].name}</span>
      ))}
    </div>
  );
}

export function ConnBanner({ status }: { status: string }) {
  if (status === 'online' || status === 'connecting') return null;
  return <p className="banner offline" role="status">Sambungan ke laptop putus. Mencoba lagi… Kamu tidak tersingkir karena ini.</p>;
}
