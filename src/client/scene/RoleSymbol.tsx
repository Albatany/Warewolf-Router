// Gambar kartu: tokoh kartun per peran, dan punggung kartu yang sama untuk semua orang.
import type { RoleId } from '../../shared/roles';
import { Toon } from './Toon';

/** Tokoh peran. Di bawah 48 px tampil sebatas kepala-bahu supaya tetap terbaca. */
export function RoleSymbol({ role, size = 64, className = '' }: { role: RoleId; size?: number; className?: string }) {
  return <Toon role={role} size={size} bust={size < 48} className={`role-symbol ${className}`} idle={size >= 48} />;
}

/** Punggung kartu: bingkai kartu judul film lama, identik untuk semua kartu. */
export function CardBack({ className = '' }: { className?: string }) {
  const corner = (x: number, y: number, sx: number, sy: number) => (
    <path transform={`translate(${x} ${y}) scale(${sx} ${sy})`} className="cb-curl"
      d="M0 0 C16 0 22 6 22 18 C22 28 12 30 8 24 C4 18 12 12 16 18 M0 0 C0 16 6 22 18 22" />
  );
  return (
    <svg className={`card-back ${className}`} viewBox="0 0 200 280" aria-hidden focusable="false">
      <rect x="4" y="4" width="192" height="272" rx="16" className="cb-bg" />
      <rect x="14" y="14" width="172" height="252" rx="10" className="cb-line" />
      <rect x="22" y="22" width="156" height="236" rx="6" className="cb-line thin" />
      {corner(24, 24, 1, 1)}{corner(176, 24, -1, 1)}{corner(24, 256, 1, -1)}{corner(176, 256, -1, -1)}
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return <path key={i} className="cb-ray" d={`M100 140 L${100 + Math.cos(a) * 70} ${140 + Math.sin(a) * 70} L${100 + Math.cos(a + 0.2) * 70} ${140 + Math.sin(a + 0.2) * 70} Z`} />;
      })}
      <circle cx="100" cy="140" r="38" className="cb-moon-bg" />
      <path d="M118 112 A34 34 0 1 0 118 168 A26 26 0 1 1 118 112 Z" className="cb-moon" />
      <ellipse cx="86" cy="134" rx="3.4" ry="5.4" className="cb-eye" />
      <path d="M80 152 Q88 160 96 152" className="cb-smile" />
      <path d="M40 222 Q70 210 100 222 T160 222" className="cb-river" />
      <path d="M40 234 Q70 222 100 234 T160 234" className="cb-river" />
    </svg>
  );
}
