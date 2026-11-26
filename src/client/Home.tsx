import { useEffect, useState } from 'react';

interface T { code: string; name: string; phase: string; seats: number }

/** Halaman utama: satu meja aktif → langsung masuk; banyak meja → pilih. */
export function Home() {
  const [tables, setTables] = useState<T[] | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    fetch('/api/tables').then((r) => r.json()).then((x: T[]) => {
      if (x.length === 1) location.replace(`/m/${x[0].code}`);
      else setTables(x);
    }).catch(() => setErr(true));
  }, []);
  return (
    <div className="phone"><main className="phone-main">
      <h1>Malam di Seberang</h1>
      {err && <p className="err" role="alert">Tidak bisa menghubungi laptop. Pastikan HP memakai Wi-Fi rumah.</p>}
      {tables && tables.length === 0 && <p className="narr">Belum ada meja yang dibuka. Minta Frontman membuka meja dulu.</p>}
      {tables && tables.length > 1 && (
        <>
          <p className="narr">Ada beberapa meja. Pilih mejamu:</p>
          <ul className="pick-list">
            {tables.map((t) => (
              <li key={t.code}><a className="pick" href={`/m/${t.code}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                <span className="seatno">{t.code[0]}</span><span><strong>{t.name}</strong><br /><span className="muted small">Kode {t.code} · {t.seats} kursi · {t.phase === 'lobi' ? 'lobi' : 'sedang bermain'}</span></span>
              </a></li>
            ))}
          </ul>
        </>
      )}
      {!tables && !err && <p className="muted">Mencari meja…</p>}
    </main></div>
  );
}

/** Halaman sambutan ringan (untuk portal/jendela sambutan Wi-Fi). */
export function Welcome() {
  const url = `${location.protocol}//${location.host}/`;
  const [copied, setCopied] = useState(false);
  return (
    <div className="phone"><main className="phone-main">
      <h1>Selamat datang di Malam di Seberang</h1>
      <p className="narr">Jendela ini hanya penyambut. Mainkan game di browser biasa (Chrome atau Safari) supaya kursimu tersimpan.</p>
      <ol className="stack" style={{ paddingLeft: 20 }}>
        <li>Salin alamat di bawah.</li>
        <li>Tutup jendela ini, buka Chrome atau Safari.</li>
        <li>Tempel alamatnya, lalu pilih kursi di sana.</li>
      </ol>
      <p className="panel" style={{ fontSize: '1.375rem', fontWeight: 800, wordBreak: 'break-all' }}>{url}</p>
      <button type="button" className="btn btn-primary" onClick={() => { navigator.clipboard?.writeText(url).then(() => setCopied(true)).catch(() => {}); }}>
        {copied ? 'Alamat tersalin' : 'Salin alamat'}
      </button>
      <a className="btn btn-ghost" href="/">Buka di sini saja</a>
    </main></div>
  );
}
