// Kartu judul ala film bisu saat fase berganti. Murni hiasan: tidak menunda fase,
// tidak menangkap sentuhan, dan tidak muncul untuk snapshot pertama (buka ulang tab).
import { useEffect, useRef, useState } from 'react';
import type { Phase } from '../shared/engine';

const SHOWN: Phase[] = ['senja', 'fajar', 'musyawarah', 'voting', 'votingUlang', 'putusan', 'akhir'];

export function TitleCard({ seq, phase, title }: { seq: number | null; phase: Phase | null; title: string }) {
  const [show, setShow] = useState<string | null>(null);
  const base = useRef<number | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (seq == null) return;
    if (base.current == null || seq <= base.current) { base.current = seq; return; }
    base.current = seq;
    clearTimeout(timer.current);
    if (!phase || !SHOWN.includes(phase)) { setShow(null); return; }
    setShow(title);
    timer.current = window.setTimeout(() => setShow(null), 1300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seq]);
  if (!show) return null;
  return (
    <div className="titlecard" aria-hidden>
      <div className="titlecard-inner">
        <div className="tc-title">{show}</div>
        <div className="tc-sub">~ Malam di Seberang ~</div>
      </div>
    </div>
  );
}
