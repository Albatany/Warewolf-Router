// Tokoh kartun 1930-an orisinal: satu kerangka "selang karet" untuk 16 peran.
// Mata pie, sarung tangan putih, garis tinta tebal. Tidak meniru tokoh mana pun.
import type { ReactNode } from 'react';
import type { RoleId } from '../../shared/roles';

const INK = '#1B1511';
const SKIN = '#F2C493';
const W = 3.2; // tebal garis tinta

type Hat = 'peci' | 'sorban' | 'helm' | 'ikat' | 'bulu' | 'kacamata' | 'caping' | 'pita' | 'jerami' | 'bintang' | 'none';
type Pose = 'wave' | 'hold' | 'cheer' | 'point';
interface Cfg { wolf?: boolean; fur?: string; body: string; trim: string; hat: Hat; pose: Pose; prop?: (p: Hands) => ReactNode; behind?: ReactNode; front?: ReactNode; sarong?: boolean }
interface Hands { l: [number, number]; r: [number, number] }

const POSES: Record<Pose, Hands> = {
  wave: { l: [22, 116], r: [100, 70] },
  hold: { l: [44, 108], r: [76, 108] },
  cheer: { l: [18, 72], r: [102, 72] },
  point: { l: [24, 116], r: [102, 84] },
};

const arm = (from: [number, number], to: [number, number], bend: number) =>
  `M${from[0]} ${from[1]} Q${(from[0] + to[0]) / 2 + bend} ${(from[1] + to[1]) / 2 + 10} ${to[0]} ${to[1]}`;

function Glove({ at }: { at: [number, number] }) {
  const [x, y] = at;
  return (
    <g>
      <circle cx={x} cy={y} r={8.5} fill="#FFFDF6" stroke={INK} strokeWidth={W} />
      <path d={`M${x - 3} ${y - 3} v5 M${x + 1} ${y - 4} v6`} stroke={INK} strokeWidth={1.6} strokeLinecap="round" />
    </g>
  );
}

function PieEye({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g>
      <ellipse cx={x} cy={y} rx={5.2 * s} ry={8.2 * s} fill={INK} />
      <path d={`M${x} ${y} L${x + 4.4 * s} ${y - 5.5 * s} L${x + 0.6 * s} ${y - 8 * s} Z`} fill="#FFFDF6" />
    </g>
  );
}

function HumanHead({ hat }: { hat: Hat }) {
  return (
    <g className="toon-head">
      <circle cx={34} cy={50} r={6} fill={SKIN} stroke={INK} strokeWidth={W} />
      <circle cx={86} cy={50} r={6} fill={SKIN} stroke={INK} strokeWidth={W} />
      <circle cx={60} cy={48} r={27} fill={SKIN} stroke={INK} strokeWidth={W} />
      <PieEye x={51} y={45} />
      <PieEye x={69} y={45} />
      <ellipse cx={60} cy={55} rx={4.5} ry={3.4} fill="#D9875E" stroke={INK} strokeWidth={2} />
      <circle cx={44} cy={58} r={4.5} fill="#E8826B" opacity={0.55} />
      <circle cx={76} cy={58} r={4.5} fill="#E8826B" opacity={0.55} />
      <path d="M47 61 Q60 77 73 61 Q60 68 47 61 Z" fill={INK} />
      <path d="M54 67 Q60 72.5 66 67 Q60 69 54 67 Z" fill="#C8442F" />
      <HatShape hat={hat} />
    </g>
  );
}

function WolfHead({ fur, hat }: { fur: string; hat: Hat }) {
  return (
    <g className="toon-head">
      <path d="M36 34 L33 8 L52 26 Z" fill={fur} stroke={INK} strokeWidth={W} strokeLinejoin="round" />
      <path d="M84 34 L87 8 L68 26 Z" fill={fur} stroke={INK} strokeWidth={W} strokeLinejoin="round" />
      <path d="M38 30 L37 16 L46 26 Z M82 30 L83 16 L74 26 Z" fill="#E8826B" />
      <ellipse cx={60} cy={47} rx={28} ry={26} fill={fur} stroke={INK} strokeWidth={W} />
      <path d="M44 35 L55 39 M76 35 L65 39" stroke={INK} strokeWidth={3} strokeLinecap="round" />
      <PieEye x={50} y={45} s={0.95} />
      <PieEye x={70} y={45} s={0.95} />
      <ellipse cx={60} cy={62} rx={17} ry={11} fill="#E9DCC0" stroke={INK} strokeWidth={W} />
      <ellipse cx={60} cy={55} rx={6.5} ry={4.5} fill={INK} />
      <path d="M46 64 Q60 78 74 64 Z" fill={INK} />
      <path d="M48 64.5 L51 69 L54 65.2 L57 69.6 L60 65.4 L63 69.6 L66 65.2 L69 69 L72 64.5 Z" fill="#FFFDF6" />
      <HatShape hat={hat} />
    </g>
  );
}

function HatShape({ hat }: { hat: Hat }) {
  const s = { stroke: INK, strokeWidth: W, strokeLinejoin: 'round' as const };
  switch (hat) {
    case 'peci': return <g><path d="M39 30 L41 14 Q60 8 79 14 L81 30 Q60 24 39 30 Z" fill={INK} {...s} /><path d="M44 17 Q60 13 76 17" stroke="#6B5A48" strokeWidth={2} fill="none" /></g>;
    case 'sorban': return <g><path d="M31 32 Q30 12 60 10 Q90 12 89 32 Q60 22 31 32 Z" fill="#F7EFD9" {...s} /><path d="M38 22 Q60 14 82 22 M35 28 Q60 19 85 28" stroke={INK} strokeWidth={1.8} fill="none" /><circle cx={60} cy={20} r={4.5} fill="#C8442F" {...s} /></g>;
    case 'helm': return <g><path d="M32 34 Q32 6 60 6 Q88 6 88 34 Z" fill="#7C8CA0" {...s} /><path d="M28 34 H92" {...s} stroke={INK} strokeLinecap="round" /><circle cx={60} cy={6} r={4} fill="#E5B86A" {...s} /></g>;
    case 'ikat': return <g><path d="M32 30 Q60 14 88 30 L88 37 Q60 22 32 37 Z" fill="#3E8E6E" {...s} /><path d="M86 33 l12 -6 l-3 10 Z" fill="#3E8E6E" {...s} /></g>;
    case 'bulu': return <g><ellipse cx={60} cy={27} rx={33} ry={6} fill="#7A5230" {...s} /><path d="M42 26 Q44 8 60 8 Q76 8 78 26 Z" fill="#7A5230" {...s} /><path d="M74 14 Q92 -2 100 6 Q88 6 78 20" fill="#C8442F" {...s} /></g>;
    case 'kacamata': return <g><circle cx={51} cy={45} r={9} fill="none" {...s} /><circle cx={69} cy={45} r={9} fill="none" {...s} /><path d="M60 45 h0.1" {...s} /><path d="M38 26 Q60 12 82 26" stroke="#9A9A9A" strokeWidth={5} fill="none" strokeLinecap="round" /></g>;
    case 'caping': return <g><path d="M20 32 L60 4 L100 32 Q60 26 20 32 Z" fill="#E2C27A" {...s} /><path d="M40 24 L60 9 L80 24 M30 29 L60 8 L90 29" stroke={INK} strokeWidth={1.6} fill="none" /></g>;
    case 'pita': return <g><path d="M33 30 Q60 18 87 30 L87 36 Q60 25 33 36 Z" fill="#2F8DB1" {...s} /><path d="M40 31 q5 -4 10 0 t10 0 t10 0 t10 0" stroke="#FFFDF6" strokeWidth={2} fill="none" /></g>;
    case 'jerami': return <g><ellipse cx={60} cy={26} rx={38} ry={7} fill="#E6C66E" {...s} /><path d="M40 25 Q42 10 60 10 Q78 10 80 25 Z" fill="#E6C66E" {...s} /><path d="M41 21 H79" stroke="#C8442F" strokeWidth={4} /></g>;
    case 'bintang': return <g><path d="M40 28 L60 -14 L80 28 Q60 22 40 28 Z" fill="#6B4E8C" {...s} /><path d="M58 4 l2 -5 l2 5 l5 0 l-4 3 l2 5 l-5 -3 l-5 3 l2 -5 l-4 -3 Z M64 18 l1 -3 l1 3 l3 0 l-2 2 l1 3 l-3 -2 l-3 2 l1 -3 l-2 -2 Z" fill="#E5B86A" /></g>;
    default: return null;
  }
}

function Body({ cfg, hands }: { cfg: Cfg; hands: Hands }) {
  const ink = { stroke: INK, strokeWidth: 7, strokeLinecap: 'round' as const, fill: 'none' };
  return (
    <g className="toon-body">
      {cfg.behind}
      <path d="M52 122 C51 132 47 140 42 147" {...ink} />
      <path d="M68 122 C69 132 73 140 78 147" {...ink} />
      <ellipse cx={38} cy={150} rx={12} ry={6.5} fill={INK} />
      <ellipse cx={82} cy={150} rx={12} ry={6.5} fill={INK} />
      <path d="M38 92 C33 113 42 127 60 127 C78 127 87 113 82 92 C79 79 41 79 38 92 Z" fill={cfg.body} stroke={INK} strokeWidth={W} />
      {cfg.sarong && <path d="M37 104 C40 126 80 126 83 104 Z" fill={cfg.trim} stroke={INK} strokeWidth={W} />}
      {cfg.sarong && <path d="M44 108 L50 122 M56 106 L60 124 M68 106 L66 124 M76 108 L72 122" stroke={INK} strokeWidth={1.4} opacity={0.6} />}
      <path d="M48 84 Q60 92 72 84" stroke={cfg.trim} strokeWidth={5} fill="none" strokeLinecap="round" />
      <circle cx={60} cy={98} r={2.6} fill={INK} />
      <circle cx={60} cy={108} r={2.6} fill={INK} />
      <path className="toon-arm-l" d={arm([41, 94], hands.l, -6)} stroke={INK} strokeWidth={6} strokeLinecap="round" fill="none" />
      <path className="toon-arm-r" d={arm([79, 94], hands.r, 6)} stroke={INK} strokeWidth={6} strokeLinecap="round" fill="none" />
    </g>
  );
}

const flask = (h: Hands) => <g><path d={`M${h.r[0] - 4} ${h.r[1] - 22} h8 v8`} fill="#BFE3D0" stroke={INK} strokeWidth={W} /><circle cx={h.r[0]} cy={h.r[1] - 8} r={10} fill="#6CC28E" stroke={INK} strokeWidth={W} /><circle cx={h.r[0] - 3} cy={h.r[1] - 26} r={2.4} fill="#FFFDF6" stroke={INK} strokeWidth={1.4} /><circle cx={h.r[0] + 4} cy={h.r[1] - 32} r={1.8} fill="#FFFDF6" stroke={INK} strokeWidth={1.2} /></g>;
const lantern = (x: number, y: number) => <g><circle cx={x} cy={y - 14} r={11} fill="#E5B86A" opacity={0.35} /><rect x={x - 6} y={y - 22} width={12} height={15} rx={3} fill="#E5B86A" stroke={INK} strokeWidth={W} /><path d={`M${x - 4} ${y - 22} q4 -6 8 0`} stroke={INK} strokeWidth={2} fill="none" /></g>;

const CFG: Record<RoleId, Cfg> = {
  warga: { body: '#F7EFD9', trim: '#C8442F', hat: 'peci', pose: 'wave', sarong: true },
  penerawang: { body: '#6B4E8C', trim: '#E5B86A', hat: 'sorban', pose: 'hold',
    prop: () => <g><circle cx={60} cy={104} r={15} fill="#9FD3E6" stroke={INK} strokeWidth={W} /><path d="M52 99 Q55 93 61 93" stroke="#FFFDF6" strokeWidth={3} fill="none" strokeLinecap="round" /><path d="M48 118 h24 l-3 6 h-18 Z" fill="#7A5230" stroke={INK} strokeWidth={2.4} /></g> },
  penjaga: { body: '#2B4A6B', trim: '#E5B86A', hat: 'helm', pose: 'wave',
    front: <g><circle cx={30} cy={112} r={15} fill="#E5B86A" stroke={INK} strokeWidth={W} /><path d="M30 103 l2.6 6 l6.4 0.4 l-5 4 l1.8 6.2 l-5.8 -3.6 l-5.8 3.6 l1.8 -6.2 l-5 -4 l6.4 -0.4 Z" fill="#C8442F" stroke={INK} strokeWidth={1.4} /></g>,
    prop: (h) => lantern(h.r[0], h.r[1]) },
  peramu: { body: '#2E7D74', trim: '#E5B86A', hat: 'ikat', pose: 'point', prop: flask },
  pemburu: { body: '#7A6A34', trim: '#C8442F', hat: 'bulu', pose: 'hold',
    prop: () => <g><path d="M30 120 L112 56" stroke="#7A5230" strokeWidth={6} strokeLinecap="round" /><path d="M30 120 L112 56" stroke={INK} strokeWidth={1.5} strokeDasharray="1 9" /></g> },
  juruWasiat: { body: '#B98A5A', trim: '#F7EFD9', hat: 'kacamata', pose: 'hold',
    prop: () => <g><rect x={42} y={98} width={36} height={24} rx={3} fill="#FFF7E2" stroke={INK} strokeWidth={W} /><path d="M47 105 h26 M47 110 h26 M47 115 h16" stroke={INK} strokeWidth={1.6} /><path d="M84 96 Q98 70 106 62 Q100 80 88 98" fill="#FFFDF6" stroke={INK} strokeWidth={2.4} /></g> },
  saksiRonda: { body: '#3A3F6B', trim: '#C8442F', hat: 'peci', pose: 'point',
    behind: <path d="M40 86 Q60 100 82 84 L84 92 Q60 108 38 94 Z" fill="#C8442F" stroke={INK} strokeWidth={2.4} />,
    prop: (h) => <g><rect x={h.r[0] - 6} y={h.r[1] - 30} width={12} height={34} rx={6} fill="#D9B26A" stroke={INK} strokeWidth={W} /><path d={`M${h.r[0]} ${h.r[1] - 24} v20`} stroke={INK} strokeWidth={2.4} /><path d={`M${h.l[0] + 2} ${h.l[1]} l10 -16`} stroke="#7A5230" strokeWidth={4} strokeLinecap="round" /></g> },
  juruTambat: { body: '#D9773B', trim: '#F7EFD9', hat: 'caping', pose: 'hold',
    prop: () => <g fill="none" stroke="#C9A06A" strokeWidth={5}><circle cx={60} cy={110} r={12} /><circle cx={60} cy={110} r={6} /><path d="M72 110 Q88 112 96 124" /></g> },
  pembacaArus: { body: '#2F8DB1', trim: '#F7EFD9', hat: 'pita', pose: 'point',
    prop: (h) => <g><path d={`M${h.r[0] - 18} ${h.r[1] + 40} L${h.r[0] + 6} ${h.r[1] - 34}`} stroke="#7A5230" strokeWidth={5} strokeLinecap="round" /><path d={`M${h.r[0] + 2} ${h.r[1] - 52} q8 4 6 20 q-8 2 -12 -4 Z`} fill="#D9B26A" stroke={INK} strokeWidth={2.4} /><path d={`M${h.r[0] - 34} ${h.r[1] + 44} q6 -6 12 0 t12 0`} stroke="#2F8DB1" strokeWidth={3} fill="none" /></g> },
  serigalaKawanan: { wolf: true, fur: '#8D97A6', body: '#4A3B5C', trim: '#C8442F', hat: 'none', pose: 'cheer' },
  serigalaPengendus: { wolf: true, fur: '#9B8063', body: '#5B4A3A', trim: '#E5B86A', hat: 'none', pose: 'point',
    front: <g fill="none" stroke={INK} strokeWidth={2} strokeLinecap="round"><path d="M80 48 q8 -4 4 -10 q-4 -6 4 -10" /><path d="M86 56 q10 -2 8 -10 q-2 -8 8 -10" /><path d="M84 64 q12 2 14 -6" /></g> },
  serigalaPengabur: { wolf: true, fur: '#6E7581', body: '#2E2A36', trim: '#9FD3E6', hat: 'none', pose: 'point',
    prop: (h) => <g><path d={`M${h.r[0] - 4} ${h.r[1] + 6} L${h.r[0] + 8} ${h.r[1] - 18}`} stroke="#7A5230" strokeWidth={4} strokeLinecap="round" /><path d={`M${h.r[0] + 6} ${h.r[1] - 16} q6 -12 0 -16 q-6 4 -2 12 Z`} fill={INK} /><path d="M86 16 q10 -10 20 0 q10 4 4 14 q2 12 -12 10 q-12 6 -16 -6 q-8 -10 4 -18 Z" fill={INK} opacity={0.85} /><path d="M98 40 v8 M104 38 v5" stroke={INK} strokeWidth={2.4} strokeLinecap="round" /></g> },
  serigalaKabut: { wolf: true, fur: '#A9B4BF', body: '#5D6B78', trim: '#E9EEF2', hat: 'none', pose: 'cheer',
    front: <g><path d="M32 96 Q26 122 40 128 Q60 134 80 128 Q94 122 88 96 Q74 82 60 86 Q46 82 32 96 Z" fill="#DCE3E8" stroke={INK} strokeWidth={W} opacity={0.92} /><path d="M14 132 q10 -8 20 0 t20 0 M70 138 q10 -8 20 0 t20 0" stroke="#A9B4BF" strokeWidth={4} fill="none" strokeLinecap="round" /></g> },
  serigalaPelintas: { wolf: true, fur: '#7E8C76', body: '#3D4A33', trim: '#E5B86A', hat: 'none', pose: 'wave',
    behind: <g opacity={0.28} transform="translate(-22 4)"><ellipse cx={60} cy={47} rx={28} ry={26} fill="#7E8C76" stroke={INK} strokeWidth={W} /><path d="M38 92 C33 113 42 127 60 127 C78 127 87 113 82 92 C79 79 41 79 38 92 Z" fill="#3D4A33" stroke={INK} strokeWidth={W} /></g>,
    front: <g stroke={INK} strokeWidth={2.4} strokeLinecap="round"><path d="M8 100 h14 M4 112 h18 M10 124 h12" /><path d="M28 146 l20 0 M72 146 l20 0" stroke="#7A5230" strokeWidth={8} /></g> },
  pengelana: { body: '#4E8A3E', trim: '#E5B86A', hat: 'jerami', pose: 'point',
    behind: <rect x={66} y={80} width={28} height={34} rx={8} fill="#B98A5A" stroke={INK} strokeWidth={W} />,
    prop: (h) => <g><path d={`M${h.r[0] - 10} ${h.r[1] + 30} L${h.r[0] + 4} ${h.r[1] - 26}`} stroke="#7A5230" strokeWidth={4} strokeLinecap="round" /><ellipse cx={h.r[0] + 5} cy={h.r[1] - 32} rx={5} ry={9} fill="#D9B26A" stroke={INK} strokeWidth={2.4} /></g> },
  juruRamal: { body: '#8C3B6B', trim: '#E5B86A', hat: 'bintang', pose: 'point',
    prop: (h) => <g>{[-14, 0, 14].map((a) => <rect key={a} x={h.r[0] - 6} y={h.r[1] - 26} width={12} height={18} rx={2} fill="#FFF7E2" stroke={INK} strokeWidth={2} transform={`rotate(${a} ${h.r[0]} ${h.r[1] - 8})`} />)}<path d={`M${h.r[0] - 2} ${h.r[1] - 20} l2 -4 l2 4 Z`} fill="#C8442F" /></g> },
};

export function Toon({ role, size = 120, bust = false, className = '', idle = true }: { role: RoleId; size?: number; bust?: boolean; className?: string; idle?: boolean }) {
  const cfg = CFG[role];
  const hands = POSES[cfg.pose];
  const vb = bust ? '14 -6 92 100' : '0 -16 120 176';
  const h = bust ? size : Math.round((size * 176) / 120);
  return (
    <svg className={`toon ${bust ? 'toon-bust' : ''} ${idle ? 'toon-idle' : ''} ${className}`} width={size} height={h} viewBox={vb} aria-hidden focusable="false">
      <ellipse cx={60} cy={154} rx={40} ry={5} fill={INK} opacity={0.18} />
      <g className="toon-bounce">
        <Body cfg={cfg} hands={hands} />
        {cfg.wolf ? <WolfHead fur={cfg.fur!} hat={cfg.hat} /> : <HumanHead hat={cfg.hat} />}
        {cfg.front}
        {cfg.prop?.(hands)}
        <Glove at={hands.l} />
        <Glove at={hands.r} />
      </g>
    </svg>
  );
}
