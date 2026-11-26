import { useCallback, useEffect, useState } from 'react';
import type { NightChoice, Seat } from '../shared/engine';
import { WILL_MAX } from '../shared/engine';
import { PHASE_LABEL } from '../shared/narrative';
import { LOCATIONS, LOCATION_NAME, ROLES, isWolf } from '../shared/roles';
import type { TableCmd } from '../shared/table';
import type { View } from '../shared/views';
import { fmtTime, useRemaining, useTable, type Res } from './net';
import { usePrefs } from './prefs';
import { Scene, sceneTimeFor } from './scene/Scene';
import { TitleCard } from './TitleCard';
import {
  Composition, ConnBanner, Envelope, HoldButton, PlayerPicker, Recap, Replay, SeatRing, Sheet, Tally,
  isDayPhase, narrationOf, nickOf, spotlightOf, windowsOf,
} from './ui';

type Act = (c: TableCmd) => Promise<Res>;

export function PhoneApp({ code }: { code: string }) {
  const t = useTable(code, 'player');
  const [prefs, setPrefs] = usePrefs();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const [pairOpen, setPairOpen] = useState(false);
  const v = t.view;
  const m = v?.match ?? null;
  const remaining = useRemaining(m, t.snap?.at);

  const act: Act = useCallback(async (c) => {
    setBusy(true);
    const r = await t.cmd(c);
    setBusy(false);
    setErr(r.ok ? null : r.error ?? 'Gagal.');
    return r;
  }, [t]);

  // Fase berganti: tutup kartu & lembar, hapus galat lama.
  useEffect(() => { setCardOpen(false); setErr(null); }, [m?.phaseId]);

  if (t.status === 'missing') return <Message title="Meja tidak ditemukan" text="Kodenya mungkin salah atau meja sudah ditutup." link />;
  if (t.status === 'gone') return <Message title="Meja sudah ditutup" text="Terima kasih sudah bermain." link />;
  if (t.status === 'revoked') return <Message title="Kursi pindah ke HP lain" text={t.notice ?? ''} reload />;
  if (!v) return <Message title="Menyambung ke meja…" text="Pastikan HP tersambung ke Wi-Fi rumah, bukan data seluler." />;

  const me = v.me;
  const card = me?.card ?? null;
  const inMatch = !!m;
  const time = m ? sceneTimeFor(m.phase) : 'senja';
  const narr = narrationOf(v);

  return (
    <div className="phone" data-phase={m?.phase ?? 'lobi'} data-phase-id={m?.phaseId ?? ''} data-round={m?.round ?? 0} data-paused={m?.paused ? '1' : '0'}>
      <header className="phone-head">
        <div style={{ minWidth: 0 }}>
          <div className="title">{v.table.name} <span className="muted">· {v.table.code}</span></div>
          <div className="sub">
            {m ? `${PHASE_LABEL[m.phase]}${m.phase !== 'akhir' && m.phase !== 'deal' ? ` · hari ke-${m.round}` : ''}` : 'Lobi'}
            {me ? ` · Kursi ${me.seat}` : m ? ' · Menonton' : ' · Belum duduk'}
          </div>
        </div>
        <span className="spacer" />
        {m && m.remainingMs != null && (
          <span className={`timer-pill ${m.paused ? 'paused' : ''}`} aria-label={m.paused ? 'Dijeda' : `Sisa waktu ${fmtTime(remaining)}`}>
            {m.paused ? 'Dijeda' : fmtTime(remaining)}
          </span>
        )}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSettings(true)} aria-label="Pengaturan tampilan">⋯</button>
      </header>

      <div className="scene-strip">
        <Scene time={time} windows={windowsOf(v)} spotlight={spotlightOf(v)} focusBalai={isDayPhase(m?.phase)} boatDocked={inMatch}
          label={m ? `Adegan ${PHASE_LABEL[m.phase].toLowerCase()}` : 'Perahu merapat di dermaga'} />
      </div>

      <main className="phone-main">
        <ConnBanner status={t.status} />
        <p className="sr-only" role="status" aria-atomic="true">{narr ? `${narr.title}. ${narr.line}` : ''}</p>
        {!inMatch && !me && <JoinLobby v={v} act={act} busy={busy} onPair={() => setPairOpen(true)} />}
        {!inMatch && me && <SeatedLobby v={v} act={act} />}
        {inMatch && card && <PlayerMatch v={v} act={act} busy={busy} />}
        {inMatch && !card && <Spectate v={v} onPair={() => setPairOpen(true)} />}
        {err && <p className="err" role="alert">{err}</p>}
      </main>

      {inMatch && card && (
        <div className="action-bar">
          <button type="button" className="btn btn-ghost btn-card" onClick={() => setCardOpen(true)}>Kartuku</button>
          <PrimaryAction v={v} act={act} busy={busy} />
        </div>
      )}

      <TitleCard key={m?.id ?? 'lobi'} seq={m?.phaseSeq ?? null} phase={m?.phase ?? null} title={narr?.title ?? ''} />
      <Sheet open={cardOpen} onClose={() => setCardOpen(false)} title="Kartumu">
        <Envelope v={v} />
        {card && card.alive && <PrivateTools v={v} act={act} />}
        <button type="button" className="btn btn-wide" onClick={() => setCardOpen(false)}>Tutup</button>
      </Sheet>
      <Sheet open={settings} onClose={() => setSettings(false)} title="Tampilan">
        <Toggle label="Kurangi gerak" on={prefs.reduceMotion} set={(x) => setPrefs({ reduceMotion: x })} />
        <Toggle label="Mode ringan (adegan statis)" on={prefs.light} set={(x) => setPrefs({ light: x })} />
        <p className="muted small">HP pemain tidak berbunyi. Suara hanya keluar dari layar bersama.</p>
        <button type="button" className="btn btn-wide" onClick={() => setSettings(false)}>Selesai</button>
      </Sheet>
      <PairSheet open={pairOpen} onClose={() => setPairOpen(false)} pair={t.pair} />
    </div>
  );
}

function Message({ title, text, link, reload }: { title: string; text: string; link?: boolean; reload?: boolean }) {
  return (
    <div className="phone"><main className="phone-main" style={{ justifyContent: 'center' }}>
      <h1>{title}</h1>
      <p className="narr">{text}</p>
      {link && <a className="btn btn-ghost" href="/">Lihat meja yang ada</a>}
      {reload && <button type="button" className="btn btn-primary" onClick={() => location.reload()}>Tonton dari HP ini</button>}
    </main></div>
  );
}

export function Toggle({ label, on, set }: { label: string; on: boolean; set: (x: boolean) => void }) {
  return (
    <button type="button" className="pick" role="switch" aria-checked={on} onClick={() => set(!on)}>
      <span>{label}</span><span className="tag">{on ? 'Aktif' : 'Mati'}</span>
    </button>
  );
}

function PairSheet({ open, onClose, pair }: { open: boolean; onClose: () => void; pair: (c: string) => Promise<Res> }) {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Sheet open={open} onClose={onClose} title="Pindah ke HP ini">
      <p>Minta Frontman menekan <strong>Pindah HP</strong> di kursimu. Ketik enam angka yang muncul di laptop.</p>
      <div className="field">
        <label htmlFor="paircode">Kode dari Frontman</label>
        <input id="paircode" className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
      </div>
      {msg && <p className="err" role="alert">{msg}</p>}
      <button type="button" className="btn btn-primary btn-wide" disabled={code.length !== 6}
        onClick={async () => { const r = await pair(code); if (r.ok) { setMsg(null); setCode(''); onClose(); } else setMsg(r.error ?? 'Gagal.'); }}>
        Pakai kode
      </button>
    </Sheet>
  );
}

// ---------------- lobi ----------------

function JoinLobby({ v, act, busy, onPair }: { v: View; act: Act; busy: boolean; onPair: () => void }) {
  const [seat, setSeat] = useState<Seat | null>(null);
  const [nick, setNick] = useState(() => { try { return localStorage.getItem('mds-nick') ?? ''; } catch { return ''; } });
  const free = v.seats.filter((s) => !s.taken).length;
  return (
    <>
      <h1>Perahu sudah merapat</h1>
      <p className="narr">Pilih kursi yang masih kosong, lalu tulis nama panggilanmu. Frontman akan mencocokkan kamu dengan kursi itu.</p>
      <p className="muted small">{free} dari {v.seats.length} kursi masih kosong.</p>
      <SeatRing v={v} choice={seat} mine={null} onPick={setSeat} />
      <div className="field">
        <label htmlFor="nick">Nama panggilan</label>
        <input id="nick" className="input" maxLength={16} autoComplete="nickname" value={nick} onChange={(e) => setNick(e.target.value)} />
      </div>
      <button type="button" className="btn btn-primary btn-wide" disabled={busy || !seat || !nick.trim()}
        onClick={async () => { try { localStorage.setItem('mds-nick', nick.trim()); } catch { /* abaikan */ } await act({ t: 'claim', seat: seat!, nick }); }}>
        {seat ? `Duduk di kursi ${seat}` : 'Pilih kursi dulu'}
      </button>
      <button type="button" className="linkish" onClick={onPair}>Sudah punya kursi di HP lain? Pakai kode dari Frontman</button>
    </>
  );
}

function SeatedLobby({ v, act }: { v: View; act: Act }) {
  const me = v.me!;
  const tb = v.table;
  const pv = tb.pkgVote;
  const errors = tb.check.errors;
  return (
    <>
      <h1>Kursi {me.seat}: {me.nick}</h1>
      <p className={me.verified ? 'ok' : 'banner'}>
        {me.verified ? 'Frontman sudah mencocokkan kursimu.' : 'Tunggu Frontman mencocokkan kamu dengan kursi ini.'}
      </p>
      {pv && (
        <section className="panel stack" aria-labelledby="pv">
          <h2 id="pv">Pilih paket bersama</h2>
          {!pv.closed ? (
            <>
              <p className="muted small">Satu suara per pemain. {pv.voters} sudah memilih.</p>
              {pv.offered.map((p) => (
                <button key={p.id} type="button" className="pick" aria-pressed={me.pkgVote === p.id} disabled={!me.verified}
                  onClick={() => act({ t: 'pkgVote', pkg: p.id })}>
                  <span><strong>{p.name}</strong><br /><span className="muted small">{p.mode === 'jejak' ? 'Jejak Malam' : 'Klasik'} · {p.named ? 'preset teruji' : 'usulan awal uji main'}</span></span>
                </button>
              ))}
              <button type="button" className="pick" aria-pressed={me.pkgVote === 'abstain'} disabled={!me.verified} onClick={() => act({ t: 'pkgVote', pkg: 'abstain' })}>
                <span>Abstain</span>
              </button>
            </>
          ) : (
            <p>{pv.top && pv.top.length === 1 ? 'Paket sudah terpilih.' : 'Suara seri atau semua abstain. Frontman memilih dari paket teratas.'}</p>
          )}
        </section>
      )}
      <section className="panel stack" aria-labelledby="komp">
        <h2 id="komp">{tb.compName}</h2>
        <p className="muted">{tb.mode === 'jejak' ? 'Jejak Malam: semua pemain memilih lokasi tiap malam.' : 'Klasik: tanpa lokasi, hanya peran dan debat.'} · {tb.seatCount} kursi</p>
        <Composition roles={tb.roles} />
        {tb.check.warnings.map((w) => <p key={w} className="warnline">{w}</p>)}
        {errors.map((w) => <p key={w} className="err">{w}</p>)}
        <details>
          <summary>Aturan tiap kartu</summary>
          <div className="stack" style={{ marginTop: 10 }}>
            {[...new Set(tb.roles ?? [])].map((r) => <p key={r}><strong>{ROLES[r].name}.</strong> {ROLES[r].rule}</p>)}
            <p><strong>Siang.</strong> Musyawarah {tb.timers.discuss} detik, voting {tb.timers.vote} detik. Seri di puncak: pembelaan {tb.timers.defense} detik lalu voting ulang sekali. Masih seri atau semua abstain: tidak ada yang disingkirkan.</p>
            <p><strong>Menang.</strong> Kampung menang bila Serigala habis. Serigala menang bila jumlahnya menyamai semua pemain lain yang hidup.</p>
          </div>
        </details>
      </section>
      <div className="action-bar" style={{ padding: 0, position: 'static', background: 'none' }}>
        <button type="button" className="btn btn-ghost" onClick={() => act({ t: 'leave' })}>Pindah kursi</button>
        <button type="button" className={`btn ${me.ready ? '' : 'btn-primary'}`} disabled={!me.verified || errors.length > 0}
          onClick={() => act({ t: 'ready', ready: !me.ready })}>
          {me.ready ? 'Batal siap' : 'Aku siap'}
        </button>
      </div>
      <p className="muted small">{v.seats.filter((s) => s.ready).length} dari {v.seats.length} pemain siap.</p>
    </>
  );
}

// ---------------- penonton ----------------

function Spectate({ v, onPair }: { v: View; onPair: () => void }) {
  const n = narrationOf(v);
  const m = v.match!;
  return (
    <>
      <p className="badge">Kamu menonton</p>
      <PublicPhase v={v} />
      {m.phase === 'akhir' && <><Replay v={v} /><Recap v={v} /></>}
      <SeatList v={v} />
      {!n && <p className="muted">Menunggu.</p>}
      <button type="button" className="linkish" onClick={onPair}>Pemain yang ganti HP? Pakai kode dari Frontman</button>
    </>
  );
}

function SeatList({ v }: { v: View }) {
  return (
    <ul className="pick-list" aria-label="Warga">
      {v.seats.map((s) => (
        <li key={s.n} className="pick" style={{ cursor: 'default' }}>
          <span className="seatno">{s.n}</span><span>{s.nick}</span>
          <span className="tag">{s.alive === false ? 'gugur' : s.online ? 'hidup' : 'hidup · putus'}</span>
        </li>
      ))}
    </ul>
  );
}

function PublicPhase({ v }: { v: View }) {
  const n = narrationOf(v);
  const m = v.match!;
  const a = m.announce;
  if (!n) return null;
  return (
    <section className="stack">
      <h1>{n.title}</h1>
      <p className="narr">{n.line}</p>
      {(m.phase === 'seri' || m.phase === 'putusan') && a && (a.kind === 'tie' || a.kind === 'verdict') && (
        <Tally v={v} counts={a.counts} abstain={a.abstain} />
      )}
      {n.extra.filter((x) => !x.includes('·') || m.phase === 'fajar').map((x) => <p key={x} className="panel">{x}</p>)}
      {m.paused && <p className="banner">Frontman menjeda permainan. Waktu dibekukan.</p>}
    </section>
  );
}

// ---------------- pemain ----------------

function PlayerMatch({ v, act, busy }: { v: View; act: Act; busy: boolean }) {
  const m = v.match!;
  const card = v.me!.card!;
  const dead = !card.alive;
  return (
    <>
      {dead && m.phase !== 'akhir' && <p className="banner dead">Kamu sudah gugur. Tetap ikut menonton, tapi jangan bocorkan apa pun, ya.</p>}
      {m.phase === 'deal' && (
        <>
          <h1>Ini kartumu</h1>
          <p className="narr">Tahan segel untuk mengintip. Jangan perlihatkan ke siapa pun.</p>
          <Envelope v={v} holdHint={false} />
        </>
      )}
      {m.phase === 'malam' && !dead && !m.paused && <NightPanel v={v} act={act} />}
      {m.phase === 'fajar' && <Dawn v={v} />}
      {m.phase === 'ramalan' && !dead && !m.paused && <ProphecyPanel v={v} act={act} busy={busy} />}
      {(m.phase === 'voting' || m.phase === 'votingUlang') && !dead && !m.paused && <VotePanel v={v} act={act} busy={busy} />}
      {m.phase === 'akhir' && <EndPanel v={v} />}
      {(!['deal', 'fajar', 'akhir'].includes(m.phase) && (dead || !['malam', 'ramalan', 'voting', 'votingUlang'].includes(m.phase) || m.paused)) && <PublicPhase v={v} />}
      {m.phase === 'pembelaan' && m.candidates?.includes(v.me!.seat) && <p className="banner">Giliranmu membela diri. Bicaralah ke seluruh meja.</p>}
      {m.phase === 'musyawarah' && <p className="muted">Letakkan HP-mu menghadap ke bawah. Waktu tertera di atas.</p>}
    </>
  );
}

function PrimaryAction({ v, act, busy }: { v: View; act: Act; busy: boolean }) {
  const m = v.match!;
  const card = v.me!.card!;
  if (m.phase === 'deal') {
    return <button type="button" className="btn btn-primary" disabled={busy || card.acked} onClick={() => act({ t: 'play', cmd: { t: 'ack' } })}>
      {card.acked ? 'Menunggu yang lain…' : 'Sudah kubaca'}
    </button>;
  }
  return <span className="spacer" />;
}

/** Simpan pilihan malam; tiap ketukan langsung tersimpan dan bisa diubah sampai waktu habis. */
function useNight(v: View, act: Act) {
  const [saved, setSaved] = useState<string>('');
  const send = async (choice: NightChoice) => {
    const r = await act({ t: 'play', cmd: { t: 'night', phaseId: v.match!.phaseId, choice } });
    setSaved(r.ok ? 'Tersimpan. Masih bisa diubah sampai waktu habis.' : '');
  };
  return { saved, send };
}

function NightPanel({ v, act }: { v: View; act: Act }) {
  const card = v.me!.card!;
  const m = v.match!;
  const me = v.me!.seat;
  const { saved, send } = useNight(v, act);
  const role = card.role;
  const night = card.night;
  const alive = v.seats.filter((s) => s.alive).map((s) => s.n);
  const others = alive.filter((s) => s !== me);
  const jejak = m.mode === 'jejak';
  const used = (k: string) => card.used.includes(k);
  const pack = new Set((card.pack ?? []).map((p) => p.seat));

  return (
    <section className="stack" aria-labelledby="mlm">
      <h1 id="mlm">Malam ke-{m.round}</h1>
      {jejak && (
        <div>
          <div className="section-title">Ke mana malam ini?</div>
          <div className="tiles" role="group" aria-label="Lokasi">
            {LOCATIONS.map((l) => (
              <button key={l} type="button" className="tile" aria-pressed={night.loc === l} onClick={() => send({ loc: l })}>{LOCATION_NAME[l]}</button>
            ))}
            <button type="button" className="tile home" aria-pressed={!night.loc} onClick={() => send({ loc: null })}>Tetap di rumah</button>
          </div>
        </div>
      )}
      <div className="task stack">
        <div className="section-title">Tugasmu malam ini</div>
        {role === 'serigalaPelintas' && jejak && (
          used('lintas') ? <p className="muted">Kemampuan singgah di dua tempat sudah terpakai.</p> : (
            <div>
              <p>Singgah juga di tempat kedua? Sekali per laga.</p>
              <div className="tiles" role="group" aria-label="Lokasi kedua">
                {LOCATIONS.filter((l) => l !== night.loc).map((l) => (
                  <button key={l} type="button" className="tile" disabled={!night.loc} aria-pressed={night.loc2 === l} onClick={() => send({ loc2: l })}>{LOCATION_NAME[l]}</button>
                ))}
                <button type="button" className="tile home" aria-pressed={!night.loc2} onClick={() => send({ loc2: null })}>Satu tempat saja</button>
              </div>
            </div>
          )
        )}
        {isWolf(role) && (
          <>
            <p>Pilih mangsa bersama kawanan. Suara terbanyak tunggal yang berlaku.</p>
            <PlayerPicker v={v} label="Sasaran kawanan" options={alive.filter((s) => !pack.has(s))} value={night.wolf} onPick={(s) => send({ wolf: s })}
              tags={(s) => { const who = (card.pack ?? []).filter((p) => p.seat !== me && p.wolf === s).map((p) => p.nick); return who.length ? `dipilih ${who.join(', ')}` : null; }} />
            {night.wolf != null && <button type="button" className="linkish" onClick={() => send({ wolf: null })}>Batalkan pilihan mangsa</button>}
          </>
        )}
        {role === 'serigalaPengendus' && (used('endus') ? <p className="muted">Endusanmu sudah terpakai.</p> : (
          <><p>Endus satu orang: apakah malam ini ia memakai kemampuan khusus? Sekali per laga.</p>
            <PlayerPicker v={v} label="Sasaran endus" options={others} value={night.target} onPick={(s) => send({ target: s })} />
            {night.target != null && <button type="button" className="linkish" onClick={() => send({ target: null })}>Simpan endusan untuk malam lain</button>}</>
        ))}
        {role === 'serigalaPengabur' && (used('kabur') ? <p className="muted">Pengaburanmu sudah terpakai.</p> : (
          <button type="button" className="pick" role="switch" aria-checked={!!night.use} onClick={() => send({ use: !night.use })}>
            <span>Kaburkan semua hasil penyelidikan malam ini (sekali per laga)</span><span className="tag">{night.use ? 'Ya' : 'Tidak'}</span>
          </button>
        ))}
        {role === 'serigalaKabut' && (used('kabut') ? <p className="muted">Kabutmu sudah terpakai.</p> : (
          <button type="button" className="pick" role="switch" aria-checked={!!night.use} onClick={() => send({ use: !night.use })}>
            <span>Turunkan kabut: tutup jejak pagi (sekali per laga)</span><span className="tag">{night.use ? 'Ya' : 'Tidak'}</span>
          </button>
        ))}
        {role === 'penerawang' && <><p>Terawang satu orang. Pagi nanti kamu tahu dia Serigala atau bukan.</p>
          <PlayerPicker v={v} label="Sasaran terawang" options={others} value={night.target} onPick={(s) => send({ target: s })} /></>}
        {role === 'penjaga' && <><p>Jaga satu orang dari serangan kawanan.</p>
          <PlayerPicker v={v} label="Yang dijaga" options={others} value={night.target} onPick={(s) => send({ target: s })}
            disabled={(s) => (s === card.guardLast ? 'dijaga semalam' : null)} />
          {night.target != null && <button type="button" className="linkish" onClick={() => send({ target: null })}>Tidak menjaga malam ini</button>}</>}
        {role === 'peramu' && (used('ramuan') ? <p className="muted">Ramuanmu sudah habis.</p> : (
          <><p>Satu ramuan untuk satu malam. Boleh untuk dirimu sendiri. Ramuan habis begitu dipakai.</p>
            <PlayerPicker v={v} label="Penerima ramuan" options={alive} value={night.target} onPick={(s) => send({ target: s })} tags={(s) => (s === me ? 'kamu' : null)} />
            {night.target != null && <button type="button" className="linkish" onClick={() => send({ target: null })}>Simpan ramuan</button>}</>
        ))}
        {role === 'juruTambat' && jejak && (
          <><p>Pilih satu lokasi. Pagi nanti kamu tahu berapa orang yang singgah di sana.</p>
            <div className="tiles" role="group" aria-label="Lokasi yang dihitung">
              {LOCATIONS.map((l) => <button key={l} type="button" className="tile" aria-pressed={night.place === l} onClick={() => send({ place: l })}>{LOCATION_NAME[l]}</button>)}
            </div></>
        )}
        {role === 'pembacaArus' && jejak && <ArusPicker v={v} night={night} used={used('arus')} others={others} send={send} />}
        {role === 'saksiRonda' && <p>Matamu bekerja sendiri. Kalau kamu pergi ke lokasi umum, pagi nanti kamu tahu satu nama yang juga ada di sana.</p>}
        {role === 'pengelana' && <p>Singgahi tiga lokasi berbeda sepanjang permainan dan bertahan hidup.</p>}
        {role === 'pemburu' && <MarkTool v={v} act={act} />}
        {role === 'juruWasiat' && <WillTool v={v} act={act} />}
        {!jejak && ['warga', 'juruRamal', 'pemburu', 'juruWasiat'].includes(role) && (
          <HoldButton label="Tahan untuk menutup lentera" doneLabel="Lentera sudah tertutup" done={!!night.lantern} onDone={() => send({ lantern: true })} />
        )}
        {jejak && ['warga', 'juruRamal'].includes(role) && <p className="muted">Tidak ada tugas lain. Pilih lokasi, lalu tunggu pagi.</p>}
      </div>
      <p className="saved ok" role="status">{saved}</p>
    </section>
  );
}

function ArusPicker({ v, night, used, others, send }: { v: View; night: NightChoice; used: boolean; others: Seat[]; send: (c: NightChoice) => void }) {
  const [a, setA] = useState<Seat | null>(night.pair?.[0] ?? null);
  if (used) return <p className="muted">Pembacaan arusmu sudah terpakai.</p>;
  return (
    <>
      <p>Pilih dua orang. Pagi nanti kamu tahu apakah jalan mereka bersilangan. Sekali per laga.</p>
      <PlayerPicker v={v} label="Dua orang yang dibandingkan" options={others} value={a}
        tags={(s) => (night.pair?.includes(s) ? 'dipilih' : s === a ? 'pertama' : null)}
        onPick={(s) => { if (a == null || a === s) setA(s); else { send({ pair: [a, s] }); setA(null); } }} />
      {night.pair && <button type="button" className="linkish" onClick={() => send({ pair: null })}>Batalkan, simpan untuk malam lain</button>}
    </>
  );
}

function MarkTool({ v, act }: { v: View; act: Act }) {
  const card = v.me!.card!;
  const m = v.match!;
  const editable = m.phase === 'malam' || m.phase === 'musyawarah';
  const opts = v.seats.filter((s) => s.alive && s.n !== v.me!.seat).map((s) => s.n);
  return (
    <div className="stack">
      <p>Tanda Pemburu: {card.mark != null ? <strong>{nickOf(v, card.mark)}</strong> : 'belum ada'}. Kalau kamu gugur, dia ikut.</p>
      {editable ? (
        <>
          <PlayerPicker v={v} label="Pasang tanda" options={opts} value={card.mark} onPick={(s) => act({ t: 'play', cmd: { t: 'mark', target: s } })} />
          {card.mark != null && <button type="button" className="linkish" onClick={() => act({ t: 'play', cmd: { t: 'mark', target: null } })}>Lepas tanda</button>}
        </>
      ) : <p className="muted small">Tanda bisa diganti saat malam atau musyawarah.</p>}
    </div>
  );
}

function WillTool({ v, act }: { v: View; act: Act }) {
  const card = v.me!.card!;
  const [text, setText] = useState(card.will ?? '');
  const [ok, setOk] = useState(false);
  return (
    <div className="field">
      <label htmlFor="will">Wasiatmu (dibacakan sekali saat kamu gugur)</label>
      <textarea id="will" className="input" maxLength={WILL_MAX} value={text} onChange={(e) => { setText(e.target.value); setOk(false); }} />
      <div className="row">
        <span className="muted small">{text.length}/{WILL_MAX}</span><span className="spacer" />
        <button type="button" className="btn btn-sm" onClick={async () => { const r = await act({ t: 'play', cmd: { t: 'will', text } }); setOk(r.ok); }}>Simpan wasiat</button>
      </div>
      {ok && <p className="ok small" role="status">Wasiat tersimpan.</p>}
    </div>
  );
}

function PrivateTools({ v, act }: { v: View; act: Act }) {
  const r = v.me!.card!.role;
  if (r === 'pemburu') return <MarkTool v={v} act={act} />;
  if (r === 'juruWasiat') return <WillTool v={v} act={act} />;
  if (r === 'juruRamal') {
    const p = v.me!.card!.predictions ?? [];
    return <p className="muted">Ramalan terkunci: {p.length ? p.map((x) => `hari ${x.day}: ${nickOf(v, x.target)}`).join(', ') : 'belum ada'}.</p>;
  }
  return null;
}

function Dawn({ v }: { v: View }) {
  const m = v.match!;
  const inbox = v.me!.card!.inbox.filter((x) => x.round === m.round);
  return (
    <>
      <PublicPhase v={v} />
      <section className="panel stack" aria-labelledby="kabar">
        <div className="section-title" id="kabar">Kabar untukmu</div>
        {inbox.length ? inbox.map((x, i) => <p key={i} className="narr"><strong>{x.text}</strong></p>) : <p className="muted">Tidak ada kabar khusus pagi ini.</p>}
      </section>
    </>
  );
}

function ProphecyPanel({ v, act, busy }: { v: View; act: Act; busy: boolean }) {
  const card = v.me!.card!;
  const m = v.match!;
  const [pick, setPick] = useState<Seat | null>(null);
  const preds = card.predictions ?? [];
  const today = preds.find((p) => p.day === m.round);
  const can = card.role === 'juruRamal' && preds.length < 2 && !today;
  return (
    <section className="stack">
      <h1>Sebelum balai dibuka</h1>
      {card.role !== 'juruRamal' && <p className="narr">Diam sejenak. Ingat-ingat siapa ke mana semalam.</p>}
      {card.role === 'juruRamal' && today && <p className="narr">Ramalan hari ini terkunci: <strong>{nickOf(v, today.target)}</strong>.</p>}
      {card.role === 'juruRamal' && !today && preds.length >= 2 && <p className="narr">Dua ramalanmu sudah terpakai.</p>}
      {can && (
        <>
          <p className="narr">Siapa yang akan disingkirkan balai hari ini? Kunci tebakanmu, atau lewati. Sisa ramalan: {2 - preds.length}.</p>
          <PlayerPicker v={v} label="Tebakan" options={v.seats.filter((s) => s.alive && s.n !== v.me!.seat).map((s) => s.n)} value={pick} onPick={setPick} />
          <button type="button" className="btn btn-primary btn-wide" disabled={busy || pick == null}
            onClick={() => act({ t: 'play', cmd: { t: 'predict', phaseId: m.phaseId, target: pick! } })}>
            {pick != null ? `Kunci ramalan: ${nickOf(v, pick)}` : 'Pilih satu nama'}
          </button>
        </>
      )}
    </section>
  );
}

function VotePanel({ v, act, busy }: { v: View; act: Act; busy: boolean }) {
  const m = v.match!;
  const card = v.me!.card!;
  const me = v.me!.seat;
  const [pick, setPick] = useState<Seat | 'abstain' | null>(null);
  useEffect(() => setPick(null), [m.phaseId]);
  const opts = (m.candidates ?? v.seats.filter((s) => s.alive).map((s) => s.n)).filter((s) => s !== me);
  if (card.ballot) {
    return (
      <section className="stack">
        <h1>{m.phase === 'votingUlang' ? 'Voting ulang' : 'Voting'}</h1>
        <p className="panel narr" role="status">Suaramu sudah terkunci dan tersimpan.<br /><span className="muted">Tanda terima: <strong>{card.ballot.receipt}</strong></span></p>
        <p className="muted">Hasil diumumkan setelah voting ditutup. Tidak ada hitungan sementara.</p>
      </section>
    );
  }
  return (
    <section className="stack">
      <h1>{m.phase === 'votingUlang' ? 'Voting ulang' : 'Voting'}</h1>
      <p className="narr">{m.candidates ? 'Pilih salah satu kandidat yang seri, atau abstain.' : 'Pilih satu orang untuk disingkirkan, atau abstain.'} Yang belum dikunci saat waktu habis dihitung abstain.</p>
      <PlayerPicker v={v} label="Pilihan" options={opts} value={typeof pick === 'number' ? pick : null} onPick={setPick} />
      <button type="button" className="pick" aria-pressed={pick === 'abstain'} onClick={() => setPick('abstain')}><span>Abstain</span></button>
      <Sheet open={pick != null} onClose={() => setPick(null)} title={pick === 'abstain' ? 'Abstain?' : `Pilih ${pick != null ? nickOf(v, pick as Seat) : ''}?`}>
        <p>Suara yang sudah dikunci tidak bisa diubah.</p>
        <button type="button" className="btn btn-primary btn-wide" disabled={busy}
          onClick={async () => { const r = await act({ t: 'play', cmd: { t: 'vote', phaseId: m.phaseId, choice: pick! } }); if (r.ok) setPick(null); }}>
          Kunci suara
        </button>
        <button type="button" className="btn btn-ghost btn-wide" onClick={() => setPick(null)}>Ganti pilihan</button>
      </Sheet>
    </section>
  );
}

function EndPanel({ v }: { v: View }) {
  const m = v.match!;
  const card = v.me!.card!;
  const n = narrationOf(v)!;
  const t = ROLES[card.role].team;
  const won = m.outcome?.winner === t;
  return (
    <section className="stack">
      <h1>{n.title}</h1>
      <p className="narr">{n.line}</p>
      {m.outcome?.winner !== 'dibatalkan' && t !== 'netral' && <p className={won ? 'ok' : 'err'}>{won ? 'Kubumu menang.' : 'Kubumu kalah kali ini.'}</p>}
      <Replay v={v} />
      <Recap v={v} />
      <p className="muted">Frontman akan memilih: pakai dek yang sama atau pilih suasana baru.</p>
    </section>
  );
}
