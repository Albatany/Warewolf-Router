// Panel Frontman (hanya di 127.0.0.1). Tidak pernah menampilkan peran sebelum pertandingan berakhir.
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { MAX_SEATS, MIN_SEATS } from '../shared/compose';
import { TIMER_LIMITS, type Timers } from '../shared/engine';
import { PHASE_LABEL } from '../shared/narrative';
import { ROLES, ROLE_ORDER, type Mode, type RoleId } from '../shared/roles';
import type { SetupPath, TableCmd } from '../shared/table';
import type { OperatorTable } from '../shared/views';
import { playSound, unlockAudio, useCue } from './audio';
import { fmtTime, useOperator, useRemaining, type Res } from './net';
import { Composition, Recap, narrationOf } from './ui';

type Call = (ev: string, p: unknown) => Promise<Res>;

export function OperatorApp() {
  const op = useOperator();
  const [sel, setSel] = useState<string | null>(() => { try { return sessionStorage.getItem('mds-op-sel'); } catch { return null; } });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const snap = op.snap?.data;
  const tables = snap?.tables ?? [];
  const cur = tables.find((t) => t.table.id === sel) ?? tables.find((t) => !t.table.closed) ?? null;
  useEffect(() => { if (cur) try { sessionStorage.setItem('mds-op-sel', cur.table.id); } catch { /* abaikan */ } }, [cur?.table.id]);

  const run = async (ev: string, p: unknown) => {
    const r = await op.call(ev, p);
    setMsg(r.ok ? null : { ok: false, text: r.error ?? 'Gagal.' });
    return r;
  };

  // Laptop sebagai sumber suara untuk satu meja yang dipilih.
  const audioT = tables.find((t) => t.table.id === snap?.audioTable) ?? null;
  const am = audioT?.match ?? null;
  const an = audioT ? narrationOf(audioT) : null;
  useCue(am ? am.id : null, am?.phaseSeq ?? null, !!audioT && (am?.totalMs == null || am.remainingMs == null || am.totalMs - am.remainingMs < 4000), () => playSound(an?.sound ?? null));

  if (op.status === 'offline' && !snap) {
    return <main className="op-main"><h1>Panel operator</h1><p>Belum tersambung. Pastikan server berjalan (jalankan Mulai-Game), lalu buka lagi tautan login dari launcher.</p><a className="btn btn-primary" href="/masuk">Masuk lagi</a></main>;
  }

  return (
    <div className="op">
      <aside className="op-side" aria-label="Daftar meja">
        <h2 className="serif">Malam di Seberang</h2>
        <p className="muted small">Pintu pemain: <strong>{snap?.lanUrl ?? '…'}</strong></p>
        {snap?.adminUrl && <p className="muted small">Dashboard router (bukan alamat game): {snap.adminUrl}</p>}
        {tables.map((t) => (
          <button key={t.table.id} type="button" className="tbl" aria-current={cur?.table.id === t.table.id} onClick={() => setSel(t.table.id)}>
            <strong>{t.table.name}</strong> <span className="muted">· {t.table.code}</span>
            <div className="small muted">
              {t.table.closed ? 'Ditutup' : t.match ? `${PHASE_LABEL[t.match.phase]}${t.match.paused ? ' (jeda)' : ''} · ronde ${t.match.round}` : 'Lobi'}
              {' · '}{t.seats.filter((s) => s.taken).length}/{t.table.seatCount} pemain · {t.spectators} penonton
              {snap?.audioTable === t.table.id && ' · bunyi di laptop'}
            </div>
          </button>
        ))}
        <CreateTable run={run} onCreated={setSel} />
      </aside>
      <main className="op-main">
        {msg && <p className={msg.ok ? 'ok' : 'err'} role="alert">{msg.text} <button type="button" className="linkish" onClick={() => setMsg(null)}>Tutup</button></p>}
        {op.status !== 'online' && <p className="banner offline" role="status">Panel terputus dari server. Mencoba lagi…</p>}
        {cur ? <TableDetail key={cur.table.id} t={cur} at={op.snap!.at} run={run} audioOn={snap?.audioTable === cur.table.id}
          setAudio={(on) => { if (on) unlockAudio(); op.audioFor(on ? cur.table.id : null); }} /> : <p>Belum ada meja. Buat meja baru di kiri.</p>}
      </main>
    </div>
  );
}

function CreateTable({ run, onCreated }: { run: Call; onCreated: (id: string) => void }) {
  const [name, setName] = useState('Meja Ruang Tamu');
  const [seats, setSeats] = useState(10);
  return (
    <form className="panel stack" onSubmit={async (e) => { e.preventDefault(); const r = await run('op:create', { name, seats }); if (r.ok && r.tableId) onCreated(r.tableId); }}>
      <div className="field"><label htmlFor="tn">Nama meja baru</label><input id="tn" className="input" maxLength={32} value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="field"><label htmlFor="ts">Jumlah kursi</label>
        <input id="ts" className="input" type="number" min={MIN_SEATS} max={MAX_SEATS} value={seats} onChange={(e) => setSeats(Number(e.target.value))} /></div>
      <button className="btn btn-primary" type="submit">Buka meja</button>
    </form>
  );
}

function TableDetail({ t, at, run, audioOn, setAudio }: { t: OperatorTable; at: number; run: Call; audioOn: boolean; setAudio: (on: boolean) => void }) {
  const m = t.match;
  const id = t.table.id;
  const cmd = (c: TableCmd) => run('op:cmd', { tableId: id, cmd: c });
  const remaining = useRemaining(m, at);
  const narr = narrationOf(t);
  const waiting = t.seats.filter((s) => !s.taken || !s.verified || !s.ready);
  const confirmThen = (q: string, f: () => void) => { if (window.confirm(q)) f(); };

  return (
    <>
      <div className="op-head">
        <div>
          <h1>{t.table.name}</h1>
          <p className="muted">Kode {t.table.code} · {t.publicUrl}</p>
        </div>
        <span className="spacer" />
        {m && (m.paused || m.remainingMs != null) && <span className={`timer-pill ${m.paused ? 'paused' : ''}`}>{m.paused ? 'Dijeda' : fmtTime(remaining)}</span>}
      </div>

      <section className="decision" aria-label="Keputusan sekarang">
        {!m && !t.table.closed && (
          <>
            <div><strong>Lobi.</strong> {waiting.length ? `Menunggu kursi ${waiting.map((s) => s.n).join(', ')} (terisi, dicocokkan, siap).` : 'Semua kursi siap.'}</div>
            <span className="spacer" />
            <button type="button" className="btn btn-primary" disabled={waiting.length > 0 || t.table.check.errors.length > 0} onClick={() => cmd({ t: 'start' })}>Kunci daftar & bagikan kartu</button>
          </>
        )}
        {m && m.phase !== 'akhir' && (
          <>
            <div><strong>{narr?.title}</strong> · {PHASE_LABEL[m.phase]} · hari ke-{m.round}{m.paused ? ' · DIJEDA' : ''}</div>
            <span className="spacer" />
            {m.paused
              ? <button type="button" className="btn btn-primary" onClick={() => cmd({ t: 'play', cmd: { t: 'resume' } })}>Lanjutkan</button>
              : <button type="button" className="btn" onClick={() => cmd({ t: 'play', cmd: { t: 'pause' } })}>Jeda</button>}
            {(m.phase === 'musyawarah' || m.phase === 'pembelaan') && !m.paused && (
              <button type="button" className="btn btn-primary" onClick={() => cmd({ t: 'play', cmd: { t: 'skip' } })}>{m.phase === 'musyawarah' ? 'Mulai voting sekarang' : 'Akhiri pembelaan'}</button>
            )}
            <button type="button" className="btn btn-danger" onClick={() => confirmThen('Hentikan pertandingan ini? Hasilnya dicatat sebagai dibatalkan, tanpa pemenang.', () => cmd({ t: 'play', cmd: { t: 'abort' } }))}>Hentikan pertandingan</button>
          </>
        )}
        {m?.phase === 'akhir' && (
          <>
            <div><strong>{narr?.title}.</strong> {narr?.line}</div>
            <span className="spacer" />
            <button type="button" className="btn btn-primary" onClick={() => cmd({ t: 'rematch', same: true })}>Pakai dek yang sama</button>
            <button type="button" className="btn" onClick={() => cmd({ t: 'rematch', same: false })}>Pilih suasana baru</button>
          </>
        )}
        {t.table.closed && <div>Meja ini sudah ditutup.</div>}
      </section>

      <div className="row">
        <button type="button" className="btn" onClick={() => window.open(`/layar/${t.table.code}`, `layar-${t.table.code}`)}>Buka layar proyektor</button>
        <button type="button" className="btn btn-ghost" aria-pressed={audioOn} onClick={() => setAudio(!audioOn)}>{audioOn ? 'Suara meja ini keluar dari laptop (matikan)' : 'Bunyikan meja ini di laptop'}</button>
        <span className="spacer" />
        {!t.table.closed && <button type="button" className="btn btn-ghost" onClick={() => confirmThen(`Tutup meja "${t.table.name}"? Pemain tidak bisa masuk lagi.`, () => cmd({ t: 'close' }))}>Tutup meja</button>}
      </div>

      <div className="op-cols">
        <section className="stack" aria-labelledby="kursi">
          <h2 id="kursi">Kursi</h2>
          <div className="op-grid">
            {t.opSeats.map((s) => {
              const pair = t.pairing.find((p) => p.seat === s.n);
              return (
                <div key={s.n} className="op-seat">
                  <div className="row"><span className="nm">{s.n}. {s.nick ?? 'kosong'}</span><span className="spacer" />
                    {s.taken && <span className={`dot ${s.online ? 'on' : 'off'}`} title={s.online ? 'tersambung' : 'putus'} aria-label={s.online ? 'tersambung' : 'putus'} />}
                  </div>
                  <div className="row small">
                    {s.taken && <span className={`badge ${s.verified ? 'good' : 'warn'}`}>{s.verified ? 'cocok' : 'belum dicocokkan'}</span>}
                    {!m && s.ready && <span className="badge good">siap</span>}
                    {m && s.alive === false && <span className="badge bad">gugur</span>}
                    {s.taken && <span className="muted">HP #{s.device} · {s.connections} tab</span>}
                  </div>
                  {!m && s.taken && (
                    <div className="row">
                      <button type="button" className="btn btn-sm" onClick={() => cmd({ t: 'verify', seat: s.n, ok: !s.verified })}>{s.verified ? 'Batal cocok' : 'Cocokkan'}</button>
                      <button type="button" className="btn btn-sm btn-ghost" onClick={() => confirmThen(`Kosongkan kursi ${s.n} (${s.nick})?`, () => cmd({ t: 'kick', seat: s.n }))}>Kosongkan</button>
                    </div>
                  )}
                  {s.taken && (pair
                    ? <p className="small">Kode pindah HP: <strong style={{ fontSize: '1.25rem', letterSpacing: '0.1em' }}>{pair.code}</strong> ({Math.ceil(pair.expiresInMs / 1000)} dtk)</p>
                    : <button type="button" className="btn btn-sm btn-ghost" onClick={() => run('op:pair', { tableId: id, seat: s.n })}>Pindah HP</button>)}
                </div>
              );
            })}
          </div>
          {m?.phase === 'akhir' && <><h2>Rekap peran</h2><Recap v={t} /></>}
        </section>

        <section className="stack">
          {!m && !t.table.closed && <Setup t={t} cmd={cmd} />}
          {m && m.phase !== 'akhir' && <div className="panel stack"><h2>Pertandingan</h2><p>{t.table.compName} · {m.mode === 'jejak' ? 'Jejak Malam' : 'Klasik'}</p><Composition roles={t.table.roles} /><p className="muted small">Peran tiap orang terbuka setelah pertandingan selesai.</p></div>}
          <QrPanel t={t} />
          <div className="panel stack">
            <h2>Riwayat publik</h2>
            <div className="log" aria-live="off">
              {[...t.log].reverse().map((l, i) => <p key={i}><time>{new Date(l.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</time>{l.text}</p>)}
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

const PATHS: { id: SetupPath; name: string; hint: string }[] = [
  { id: 'cepat', name: 'Mulai Cepat', hint: 'Paket otomatis untuk jumlah kursi.' },
  { id: 'bersama', name: 'Pilih Bersama', hint: 'Pemain memilih dari 2 atau 3 paket.' },
  { id: 'racik', name: 'Racik Sendiri', hint: 'Frontman menyusun kartu.' },
];

function Setup({ t, cmd }: { t: OperatorTable; cmd: (c: TableCmd) => Promise<Res> }) {
  const tb = t.table;
  const pv = tb.pkgVote;
  return (
    <div className="panel stack">
      <h2>Pengaturan meja</h2>
      <div className="row">
        <span>Jumlah kursi</span>
        <span className="stepper">
          <button type="button" className="btn btn-sm" disabled={tb.seatCount <= MIN_SEATS} onClick={() => cmd({ t: 'seats', n: tb.seatCount - 1 })} aria-label="Kurangi kursi">−</button>
          <strong style={{ minWidth: 32, textAlign: 'center' }}>{tb.seatCount}</strong>
          <button type="button" className="btn btn-sm" disabled={tb.seatCount >= MAX_SEATS} onClick={() => cmd({ t: 'seats', n: tb.seatCount + 1 })} aria-label="Tambah kursi">+</button>
        </span>
      </div>
      <div role="radiogroup" aria-label="Jalur pengaturan" className="stack">
        {PATHS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={tb.path === p.id} className="pick" onClick={() => cmd({ t: 'path', path: p.id })}>
            <span><strong>{p.name}</strong><br /><span className="muted small">{p.hint}</span></span>
          </button>
        ))}
      </div>
      {tb.path === 'bersama' && (
        <div className="stack">
          {!pv && <button type="button" className="btn btn-primary" onClick={() => cmd({ t: 'openVote' })}>Tawarkan paket ke pemain</button>}
          {pv && pv.offered.map((p) => (
            <div key={p.id} className="panel">
              <strong>{p.name}</strong> <span className="muted small">· {p.mode === 'jejak' ? 'Jejak' : 'Klasik'} · {p.named ? 'preset' : 'usulan awal'}</span>
              <Composition roles={p.roles} />
              {pv.closed && <p>Suara: {pv.tally?.[p.id] ?? 0}</p>}
              {pv.closed && pv.top && pv.top.length > 1 && pv.top.includes(p.id) && (
                <button type="button" className="btn btn-sm btn-primary" onClick={() => cmd({ t: 'pickPkg', id: p.id })}>Pilih paket ini</button>
              )}
            </div>
          ))}
          {pv && !pv.closed && <button type="button" className="btn" onClick={() => cmd({ t: 'closeVote' })}>Tutup pemilihan ({pv.voters} suara)</button>}
          {pv?.closed && pv.top && pv.top.length > 1 && <p className="banner">{Object.keys(pv.tally ?? {}).length ? 'Suara seri.' : 'Semua abstain.'} Pilih salah satu paket di atas.</p>}
          {pv?.closed && <button type="button" className="linkish" onClick={() => cmd({ t: 'openVote' })}>Ulang pemilihan</button>}
        </div>
      )}
      {tb.path === 'racik' && <Racik t={t} cmd={cmd} />}
      <div>
        <div className="section-title">Komposisi: {tb.compName}</div>
        <Composition roles={tb.roles} />
      </div>
      {tb.check.errors.map((e) => <p key={e} className="err">Tidak valid: {e}</p>)}
      {tb.check.warnings.map((w) => <p key={w} className="warnline">Peringatan: {w}</p>)}
      <TimerForm timers={tb.timers} cmd={cmd} />
    </div>
  );
}

function Racik({ t, cmd }: { t: OperatorTable; cmd: (c: TableCmd) => Promise<Res> }) {
  const tb = t.table;
  const mode: Mode = tb.mode;
  const roles = tb.roles ?? [];
  const count = (r: RoleId) => roles.filter((x) => x === r).length;
  const set = (r: RoleId, n: number, m: Mode = mode) => {
    const next = roles.filter((x) => x !== r && x !== 'warga' && (m === 'jejak' || !ROLES[x].jejakOnly));
    for (let i = 0; i < n; i++) next.push(r);
    cmd({ t: 'compose', mode: m, roles: next });
  };
  return (
    <div className="stack">
      <div className="row" role="radiogroup" aria-label="Mode">
        {(['jejak', 'klasik'] as Mode[]).map((x) => (
          <button key={x} type="button" role="radio" aria-checked={mode === x} className={`btn btn-sm ${mode === x ? 'btn-primary' : ''}`}
            onClick={() => cmd({ t: 'compose', mode: x, roles: roles.filter((r) => r !== 'warga' && (x === 'jejak' || !ROLES[r].jejakOnly)) })}>
            {x === 'jejak' ? 'Jejak Malam' : 'Klasik'}
          </button>
        ))}
      </div>
      <table>
        <tbody>
          {ROLE_ORDER.filter((r) => r !== 'warga').map((r) => {
            const off = mode === 'klasik' && ROLES[r].jejakOnly;
            const n = count(r);
            return (
              <tr key={r}>
                <td><strong>{ROLES[r].name}</strong> <span className="muted small">{ROLES[r].team}{ROLES[r].jejakOnly ? ' · khusus Jejak' : ''}</span></td>
                <td className="stepper">
                  <button type="button" className="btn btn-sm" disabled={off || n === 0} onClick={() => set(r, n - 1)} aria-label={`Kurangi ${ROLES[r].name}`}>−</button>
                  <strong style={{ minWidth: 24, textAlign: 'center' }}>{n}</strong>
                  <button type="button" className="btn btn-sm" disabled={off || (!ROLES[r].repeatable && n >= 1)} onClick={() => set(r, n + 1)} aria-label={`Tambah ${ROLES[r].name}`}>+</button>
                </td>
              </tr>
            );
          })}
          <tr><td>Warga (otomatis mengisi sisa)</td><td><strong>{count('warga')}</strong></td></tr>
        </tbody>
      </table>
    </div>
  );
}

function TimerForm({ timers, cmd }: { timers: Timers; cmd: (c: TableCmd) => Promise<Res> }) {
  const [d, setD] = useState(timers);
  useEffect(() => setD(timers), [timers]);
  const label: Record<keyof Timers, string> = { night: 'Malam', discuss: 'Musyawarah', vote: 'Voting', defense: 'Pembelaan', revote: 'Voting ulang', predict: 'Jendela ramalan' };
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); cmd({ t: 'timers', timers: d }); }}>
      <div className="section-title">Waktu (detik)</div>
      <div className="op-grid">
        {(Object.keys(label) as (keyof Timers)[]).map((k) => (
          <div className="field" key={k}>
            <label htmlFor={`tm-${k}`}>{label[k]}</label>
            <input id={`tm-${k}`} className="input" type="number" min={TIMER_LIMITS[k][0]} max={TIMER_LIMITS[k][1]} value={d[k]} onChange={(e) => setD({ ...d, [k]: Number(e.target.value) })} />
          </div>
        ))}
      </div>
      <button type="submit" className="btn">Simpan waktu</button>
    </form>
  );
}

function QrPanel({ t }: { t: OperatorTable }) {
  const [ssid, setSsid] = useState('');
  const [pass, setPass] = useState('');
  const [wifiQr, setWifiQr] = useState<string | null>(null);
  const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
  return (
    <div className="panel stack">
      <h2>Kode QR</h2>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <img src={`/api/qr/${t.table.code}.svg`} width={180} height={180} alt={`QR buka game meja ${t.table.name}`} style={{ borderRadius: 12 }} />
        <div className="stack small" style={{ flex: 1, minWidth: 160 }}>
          <strong>QR buka game</strong>
          <span>Membuka meja ini langsung: <br /><code>{t.publicUrl}</code></span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => navigator.clipboard?.writeText(t.publicUrl)}>Salin alamat</button>
        </div>
      </div>
      <details>
        <summary>QR sambung Wi-Fi (opsional, berbeda dari QR game)</summary>
        <form className="stack" style={{ marginTop: 8 }} onSubmit={async (e) => {
          e.preventDefault();
          setWifiQr(await QRCode.toDataURL(`WIFI:T:WPA;S:${esc(ssid)};P:${esc(pass)};;`, { margin: 1, width: 360 }));
        }}>
          <p className="muted small">Dibuat di browser ini saja; tidak disimpan dan tidak dikirim ke server.</p>
          <div className="field"><label htmlFor="ssid">Nama Wi-Fi (SSID)</label><input id="ssid" className="input" value={ssid} onChange={(e) => setSsid(e.target.value)} /></div>
          <div className="field"><label htmlFor="wpass">Kata sandi Wi-Fi</label><input id="wpass" className="input" type="password" autoComplete="off" value={pass} onChange={(e) => setPass(e.target.value)} /></div>
          <div className="row"><button type="submit" className="btn btn-sm" disabled={!ssid}>Buat QR Wi-Fi</button>
            {wifiQr && <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setWifiQr(null); setPass(''); }}>Hapus</button>}</div>
          {wifiQr && <img src={wifiQr} width={220} height={220} alt="QR untuk menyambung ke Wi-Fi" />}
        </form>
      </details>
    </div>
  );
}

export function OperatorLogin() {
  const [key, setKey] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const login = async (k: string) => {
    const r = await fetch('/api/op/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: k }) });
    if (r.ok) { history.replaceState(null, '', '/masuk'); location.href = '/'; } else setErr('Kunci tidak cocok. Buka lagi tautan dari launcher.');
  };
  useEffect(() => {
    const k = new URLSearchParams(location.hash.slice(1)).get('k');
    if (k) { history.replaceState(null, '', '/masuk'); void login(k); }
  }, []);
  return (
    <main className="op-main" style={{ maxWidth: 560 }}>
      <h1>Masuk sebagai Frontman</h1>
      <p>Launcher membuka halaman ini secara otomatis. Kalau tidak, salin kunci dari berkas <code>data/operator.key</code> di folder game.</p>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void login(key); }}>
        <div className="field"><label htmlFor="k">Kunci operator</label><input id="k" className="input" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} /></div>
        {err && <p className="err" role="alert">{err}</p>}
        <button type="submit" className="btn btn-primary">Masuk</button>
      </form>
    </main>
  );
}
