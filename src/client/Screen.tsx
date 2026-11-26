// Layar bersama untuk TV/proyektor: hanya informasi publik.
import { useCallback, useEffect, useState } from 'react';
import { PHASE_LABEL } from '../shared/narrative';
import { localIndonesianVoice, playSound, speak, unlockAudio, useCue } from './audio';
import { fmtTime, useRemaining, useTable } from './net';
import { usePrefs } from './prefs';
import { Scene, sceneTimeFor } from './scene/Scene';
import { TitleCard } from './TitleCard';
import { Recap, Replay, Tally, isDayPhase, narrationOf, spotlightOf, windowsOf } from './ui';

export function ScreenApp({ code }: { code: string }) {
  const t = useTable(code, 'screen');
  const [prefs, setPrefs] = usePrefs();
  const [soundOn, setSoundOn] = useState(false);
  const [base, setBase] = useState('');
  useEffect(() => { fetch('/api/health').then((r) => r.json()).then((h) => setBase(String(h.publicUrl ?? ''))).catch(() => {}); }, []);
  const v = t.view;
  const m = v?.match ?? null;
  const remaining = useRemaining(m, t.snap?.at);
  const narr = v ? narrationOf(v) : null;
  const fresh = !m || m.totalMs == null || m.remainingMs == null || m.totalMs - m.remainingMs < 4000;
  const owner = !!v?.audio && soundOn;

  useCue(m ? `${m.id}` : null, m?.phaseSeq ?? null, owner && fresh, () => {
    if (narr?.sound) playSound(narr.sound);
    if (prefs.narrator && narr) speak([narr.title, narr.line, ...narr.extra].join('. '));
  });
  // Satu bunyi per peristiwa replay, juga setelah tab dimuat ulang.
  const replayStep = useCallback((i: number) => {
    if (!owner || !m) return;
    const key = `mds-replay-${m.id}`;
    let done = -1;
    try { done = Number(sessionStorage.getItem(key) ?? -1); } catch { /* abaikan */ }
    if (i <= done) return;
    try { sessionStorage.setItem(key, String(i)); } catch { /* abaikan */ }
    playSound('lonceng');
  }, [owner, m]);

  if (t.status === 'missing') return <div className="phone"><main className="phone-main"><h1>Meja tidak ditemukan</h1></main></div>;
  if (!v) return <div className="phone"><main className="phone-main"><h1>Menyambung ke meja…</h1></main></div>;

  const time = m ? sceneTimeFor(m.phase) : 'senja';
  const a = m?.announce;
  const enableSound = () => { if (unlockAudio()) { setSoundOn(true); t.audio(true); } };

  return (
    <div className={`screen ${m?.phase === 'akhir' ? 'akhir' : ''}`} data-phase={m?.phase ?? 'lobi'} data-round={m?.round ?? 0}>
      <Scene className="scene-big" time={time} windows={windowsOf(v)} spotlight={spotlightOf(v)} focusBalai={isDayPhase(m?.phase)}
        boatDocked={!!m} fog={m?.phase === 'malam'} label={m ? PHASE_LABEL[m.phase] : 'Perahu merapat di dermaga'} />

      <TitleCard key={m?.id ?? 'lobi'} seq={m?.phaseSeq ?? null} phase={m?.phase ?? null} title={narr?.title ?? ''} />
      <div className="screen-top">
        <div>
          <div className="name">{v.table.name}</div>
          <div className="code">KODE {v.table.code}</div>
        </div>
        <span className="spacer" />
        {m && m.remainingMs != null && (
          <div className={`screen-timer ${m.paused ? 'paused' : ''}`} aria-hidden>{m.paused ? 'Dijeda' : fmtTime(remaining)}</div>
        )}
      </div>

      <div className="screen-tools">
        {!soundOn && <button type="button" className="btn btn-primary" onClick={enableSound}>Nyalakan suara</button>}
        {soundOn && !v.audio && <button type="button" className="btn" onClick={enableSound}>Pindahkan suara ke layar ini</button>}
        {soundOn && v.audio && <button type="button" className="btn btn-ghost" onClick={() => { setSoundOn(false); t.audio(false); }}>Bisukan</button>}
        {localIndonesianVoice() && (
          <button type="button" className="btn btn-ghost" aria-pressed={prefs.narrator} onClick={() => setPrefs({ narrator: !prefs.narrator })}>
            Narator {prefs.narrator ? 'aktif' : 'mati'}
          </button>
        )}
        <button type="button" className="btn btn-ghost" aria-pressed={prefs.reduceMotion} onClick={() => setPrefs({ reduceMotion: !prefs.reduceMotion })}>
          Kurangi gerak
        </button>
      </div>

      {!m && (
        <div className="screen-qr">
          <img src={`/api/qr/${v.table.code}.svg`} alt={`Kode QR untuk membuka meja ${v.table.name}`} />
          <div className="url">{base.replace(/^https?:\/\//, '')}/m/{v.table.code}</div>
          <p>Pindai dengan kamera HP. Wi-Fi harus sama.</p>
        </div>
      )}

      <section className="screen-panel" aria-live="polite" aria-atomic="true" style={!m ? { right: '32vw' } : undefined}>
        {!m && (
          <>
            <h1>Perahu sudah merapat</h1>
            <p className="line">Pindai kode di kanan, pilih kursi, lalu tulis nama panggilan.</p>
            <p className="extra">{v.seats.filter((s) => s.taken).length} dari {v.seats.length} kursi terisi · {v.seats.filter((s) => s.ready).length} siap</p>
          </>
        )}
        {m && narr && m.phase !== 'akhir' && (
          <>
            <h1>{narr.title}</h1>
            <p className="line">{narr.line}</p>
            {(m.phase === 'seri' || m.phase === 'putusan') && a && (a.kind === 'tie' || a.kind === 'verdict') && (
              <div style={{ marginTop: '1.5vh' }}><Tally v={v} counts={a.counts} abstain={a.abstain} /></div>
            )}
            {narr.extra.filter((x) => m.phase === 'fajar' || !x.includes(' · ')).map((x) => <p className="extra" key={x}>{x}</p>)}
            {m.paused && <p className="extra">Frontman menjeda permainan. Waktu dibekukan.</p>}
          </>
        )}
        {m?.phase === 'akhir' && narr && (
          <div className="stack">
            <h1>{narr.title}</h1>
            <p className="line">{narr.line}</p>
            <Replay v={v} onStep={replayStep} />
          </div>
        )}
      </section>

      {m?.phase === 'akhir' ? (
        <div className="screen-seats" style={{ bottom: 'auto', top: '12vh', left: '60vw', right: '2vw', justifyContent: 'flex-start' }}>
          <div className="panel" style={{ maxHeight: '80vh', overflow: 'auto', width: '100%' }}><Recap v={v} size={34} /></div>
        </div>
      ) : (
        <div className="screen-seats" aria-label="Kursi">
          {v.seats.map((s) => (
            <span key={s.n} className={`screen-seat ${s.alive === false ? 'dead' : ''} ${m?.candidates?.includes(s.n) ? 'cand' : ''}`}>
              <span className="num">{s.n}</span>{s.nick ?? 'kosong'}{s.alive === false && <span className="sr-only">(gugur)</span>}
              {!m && s.ready && <span className="badge good">siap</span>}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
