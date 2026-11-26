// Panggung kartun 1930-an: kampung tepian Batanghari bergaris tinta.
// Bangunan tetap di tempatnya; yang berubah hanya cahaya, kabut, dan kamera.
import { memo } from 'react';

export type SceneTime = 'senja' | 'malam' | 'fajar' | 'siang';
export type WindowState = 'empty' | 'on' | 'off' | 'dead';

export interface SceneProps {
  time: SceneTime;
  windows: WindowState[]; // indeks 0 = kursi 1 (16 jendela)
  spotlight?: number[];
  focusBalai?: boolean;
  boatDocked?: boolean;
  fog?: boolean;
  className?: string;
  label?: string;
}

const INK = '#1B1511';
// 8 rumah panggung, 2 jendela per rumah. Balai di tengah. Posisi sama dengan versi sebelumnya.
const HOUSES = [
  { x: 70, w: 120, h: 92, roof: 46, wall: '#E9B872' },
  { x: 210, w: 104, h: 84, roof: 42, wall: '#E39B7B' },
  { x: 334, w: 116, h: 96, roof: 50, wall: '#9CC7B0' },
  { x: 470, w: 100, h: 80, roof: 40, wall: '#E9B872' },
  { x: 850, w: 112, h: 90, roof: 46, wall: '#9CC7B0' },
  { x: 982, w: 104, h: 86, roof: 44, wall: '#E39B7B' },
  { x: 1106, w: 118, h: 94, roof: 48, wall: '#E9B872' },
  { x: 1244, w: 102, h: 82, roof: 42, wall: '#9CC7B0' },
];
const FLOOR = 560;
const WATER = 640;

const STARS = Array.from({ length: 34 }, (_, i) => {
  const a = Math.sin(i * 12.9898) * 43758.5453;
  const b = Math.sin(i * 78.233) * 12345.6789;
  return { x: Math.abs(a % 1) * 1600, y: Math.abs(b % 1) * 300 + 20, s: 5 + (i % 3) * 2, d: (i % 7) * 0.4 };
});

function windowPos(i: number) {
  const h = HOUSES[Math.floor(i / 2)];
  const left = i % 2 === 0;
  const ww = 24, wh = 28;
  const x = h.x + (left ? h.w * 0.28 : h.w * 0.72) - ww / 2;
  const y = FLOOR - h.h + h.h * 0.34;
  return { x, y, w: ww, h: wh, cx: x + ww / 2, cy: y + wh / 2 };
}

const star = (x: number, y: number, s: number) =>
  `M${x} ${y - s} L${x + s * 0.3} ${y - s * 0.3} L${x + s} ${y} L${x + s * 0.3} ${y + s * 0.3} L${x} ${y + s} L${x - s * 0.3} ${y + s * 0.3} L${x - s} ${y} L${x - s * 0.3} ${y - s * 0.3} Z`;

function Cloud({ x, y, s = 1, cls = '' }: { x: number; y: number; s?: number; cls?: string }) {
  return (
    <g className={`cloud ${cls}`} transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 40 C-30 40 -30 8 -2 10 C2 -14 40 -16 46 6 C60 -10 92 -2 88 20 C112 18 114 42 92 42 Z" />
    </g>
  );
}

function House({ x, w, h, roof, wall, i }: (typeof HOUSES)[number] & { i: number }) {
  const top = FLOOR - h;
  const stilts = [x + 10, x + w * 0.5 - 3, x + w - 16];
  return (
    <g className="house" style={{ animationDelay: `${(i % 4) * 0.35}s`, transformOrigin: `${x + w / 2}px ${FLOOR}px` }}>
      {stilts.map((sx) => <rect key={sx} x={sx} y={FLOOR} width={7} height={WATER - FLOOR + 14} className="stilt" />)}
      <rect x={x - 8} y={FLOOR - 6} width={w + 16} height={10} rx={3} className="deck" />
      <path d={`M${x} ${top + 4} Q${x - 3} ${top + h / 2} ${x + 2} ${FLOOR} H${x + w - 2} Q${x + w + 3} ${top + h / 2} ${x + w} ${top + 4} Z`} fill={wall} className="wall" />
      <path d={`M${x - 16} ${top + 8} Q${x + w * 0.2} ${top - roof * 0.4} ${x + w / 2} ${top - roof} Q${x + w * 0.8} ${top - roof * 0.4} ${x + w + 16} ${top + 8} Z`} className="roof" />
      <path d={`M${x + w / 2 - 10} ${top - roof + 6} q-8 -6 -6 -16 M${x + w / 2 + 10} ${top - roof + 6} q8 -6 6 -16`} className="horn" />
      <path d={`M${x + w / 2 - 12} ${FLOOR} V${FLOOR - 36} Q${x + w / 2} ${FLOOR - 46} ${x + w / 2 + 12} ${FLOOR - 36} V${FLOOR} Z`} className="door" />
      <path d={`M${x + 8} ${FLOOR - 14} h${w - 16}`} className="plank" />
    </g>
  );
}

function Balai() {
  const x = 600, w = 220, h = 118, top = FLOOR - h;
  return (
    <g className="balai">
      {[x + 8, x + 60, x + 110, x + 160, x + w - 14].map((sx) => <rect key={sx} x={sx} y={FLOOR} width={8} height={WATER - FLOOR + 16} className="stilt" />)}
      <rect x={x - 16} y={FLOOR - 8} width={w + 32} height={12} rx={3} className="deck" />
      <path d={`M${x} ${top} Q${x - 4} ${top + h / 2} ${x + 2} ${FLOOR} H${x + w - 2} Q${x + w + 4} ${top + h / 2} ${x + w} ${top} Z`} className="wall balai-wall" />
      <path d={`M${x - 34} ${top + 8} Q${x + 40} ${top - 30} ${x + w / 2} ${top - 80} Q${x + w - 40} ${top - 30} ${x + w + 34} ${top + 8} Z`} className="roof balai-roof" />
      <path d={`M${x + 24} ${top - 4} Q${x + w / 2} ${top - 54} ${x + w - 24} ${top - 4}`} className="roof-line" />
      <path d={`M${x + w / 2 - 14} ${top - 74} q-10 -10 -6 -24 M${x + w / 2 + 14} ${top - 74} q10 -10 6 -24`} className="horn" />
      <path d={`M${x + w / 2 - 36} ${FLOOR} V${FLOOR - 58} Q${x + w / 2} ${FLOOR - 82} ${x + w / 2 + 36} ${FLOOR - 58} V${FLOOR} Z`} className="balai-door" />
      <rect x={x + 18} y={top + 26} width={36} height={32} rx={6} className="balai-win" />
      <rect x={x + w - 54} y={top + 26} width={36} height={32} rx={6} className="balai-win" />
    </g>
  );
}

/** Pendayung karet di perahu (tokoh latar orisinal). */
function Boat({ docked }: { docked: boolean }) {
  return (
    <g className={`boat ${docked ? 'docked' : ''}`}>
      <path d="M-6 0 Q90 34 196 0 L180 18 Q90 40 10 18 Z" className="hull" />
      <path d="M10 6 Q90 30 180 6" className="hull-line" />
      <g className="rower">
        <path d="M112 -2 Q108 -26 118 -40" className="limb" />
        <ellipse cx={118} cy={-30} rx={13} ry={16} className="rower-body" />
        <circle cx={120} cy={-58} r={14} className="rower-head" />
        <ellipse cx={116} cy={-60} rx={2.6} ry={4} fill={INK} />
        <ellipse cx={124} cy={-60} rx={2.6} ry={4} fill={INK} />
        <path d="M113 -52 Q120 -46 127 -52" className="limb thin" />
        <path d="M108 -74 h24 l-3 -8 h-18 Z" className="rower-hat" />
        <g className="paddle-arm">
          <path d="M128 -32 Q146 -30 150 -18" className="limb" />
          <path d="M160 -60 L134 30" className="oar" />
          <ellipse cx={132} cy={38} rx={7} ry={14} className="oar-blade" transform="rotate(-16 132 38)" />
          <circle cx={150} cy={-18} r={6.5} className="glove" />
        </g>
      </g>
    </g>
  );
}

export const Scene = memo(function Scene(p: SceneProps) {
  const docked = p.boatDocked ?? true;
  return (
    <svg
      className={`scene t-${p.time} ${p.focusBalai ? 'focus-balai' : ''} ${p.fog ? 'fog-on' : ''} ${p.className ?? ''}`}
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={p.label ?? 'Kampung di tepi sungai'}
    >
      <defs>
        <linearGradient id="sky-senja" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6B4E8C" />
          <stop offset="0.5" stopColor="#E8907A" />
          <stop offset="0.78" stopColor="#F6C79A" />
        </linearGradient>
        <linearGradient id="sky-malam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0E1C2E" />
          <stop offset="0.6" stopColor="#152B43" />
          <stop offset="0.85" stopColor="#2B4A6B" />
        </linearGradient>
        <linearGradient id="sky-fajar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7C8CA0" />
          <stop offset="0.55" stopColor="#F2B8A0" />
          <stop offset="0.82" stopColor="#F7E3B5" />
        </linearGradient>
        <linearGradient id="sky-siang" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8EC9DD" />
          <stop offset="0.6" stopColor="#D8EEE6" />
          <stop offset="0.85" stopColor="#F4E9CF" />
        </linearGradient>
        <linearGradient id="river" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5BA3BF" />
          <stop offset="1" stopColor="#2B5F7A" />
        </linearGradient>
        <radialGradient id="glow">
          <stop offset="0" stopColor="#F7D58A" stopOpacity="0.9" />
          <stop offset="1" stopColor="#F7D58A" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFF7E2" stopOpacity="0" />
          <stop offset="1" stopColor="#FFF7E2" stopOpacity="0.6" />
        </linearGradient>
        <linearGradient id="sweep-grad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.46" stopColor="#fff" />
          <stop offset="0.54" stopColor="#000" />
          <stop offset="1" stopColor="#000" />
        </linearGradient>
        <mask id="sweep" maskUnits="userSpaceOnUse" x="0" y="0" width="1600" height="900">
          <rect className="sweep" x="-2200" y="0" width="4000" height="900" fill="url(#sweep-grad)" />
        </mask>
      </defs>

      <g className="cam">
        <rect className="sky sky-siang" width="1600" height="900" fill="url(#sky-siang)" />
        <rect className="sky sky-fajar" width="1600" height="900" fill="url(#sky-fajar)" />
        <rect className="sky sky-senja" width="1600" height="900" fill="url(#sky-senja)" />
        <rect className="sky sky-malam" width="1600" height="900" fill="url(#sky-malam)" mask="url(#sweep)" />

        <g className="stars" aria-hidden>
          {STARS.map((s, i) => <path key={i} d={star(s.x, s.y, s.s)} style={{ animationDelay: `${s.d}s` }} />)}
        </g>

        <g className="sun">
          <g className="sun-rays">
            {Array.from({ length: 12 }, (_, i) => {
              const a = (i * Math.PI) / 6;
              return <path key={i} d={`M${1360 + Math.cos(a) * 74} ${300 + Math.sin(a) * 74} L${1360 + Math.cos(a) * 100} ${300 + Math.sin(a) * 100}`} />;
            })}
          </g>
          <circle cx="1360" cy="300" r="58" className="sun-disc" />
          <ellipse cx="1344" cy="292" rx="6" ry="10" fill={INK} />
          <ellipse cx="1376" cy="292" rx="6" ry="10" fill={INK} />
          <path d="M1336 316 Q1360 340 1384 316" className="face-line" />
        </g>
        <g className="moon">
          <path d="M1366 96 A64 64 0 1 0 1366 208 A50 50 0 1 1 1366 96 Z" className="moon-disc" />
          <path d="M1310 140 q8 6 16 0" className="face-line" />
          <path d="M1306 170 Q1318 182 1332 172" className="face-line" />
        </g>

        <Cloud x={180} y={120} s={1.3} cls="c1" />
        <Cloud x={720} y={70} s={1} cls="c2" />
        <Cloud x={1060} y={190} s={0.9} cls="c3" />

        <path className="far-bank" d="M0 540 Q120 450 260 500 Q400 430 560 490 Q720 420 880 486 Q1040 430 1200 492 Q1360 440 1600 500 L1600 650 L0 650 Z" />
        <g className="trees">
          {[60, 200, 330, 470, 900, 1040, 1180, 1320, 1460, 1560].map((tx, i) => (
            <g key={tx}>
              <rect x={tx - 5} y={500 - (i % 3) * 14} width={10} height={60} className="trunk" />
              <circle cx={tx} cy={490 - (i % 3) * 14} r={30 + (i % 2) * 8} className="crown" />
            </g>
          ))}
        </g>

        <rect className="river" x="0" y={WATER} width="1600" height={900 - WATER} fill="url(#river)" />
        <g className="waves" aria-hidden>
          {[0, 1, 2, 3, 4, 5].map((r) => (
            <g key={r} className={`wave-row r${r % 2}`}>
              {Array.from({ length: 9 }, (_, i) => {
                const x = -100 + i * 210 + (r % 2) * 100;
                const y = WATER + 40 + r * 40;
                return <path key={i} d={`M${x} ${y} q20 -18 40 0 q-14 -4 -16 6`} />;
              })}
            </g>
          ))}
        </g>

        {HOUSES.slice(0, 4).map((h, i) => <House key={h.x} {...h} i={i} />)}
        <Balai />
        {HOUSES.slice(4).map((h, i) => <House key={h.x} {...h} i={i + 4} />)}

        <g className="jetty">
          <rect x="1350" y={WATER - 10} width="260" height="16" rx="3" className="deck" />
          {[1370, 1420, 1470, 1520, 1570].map((x) => <rect key={x} x={x} y={WATER} width="10" height="76" className="stilt" />)}
          <path d="M1352 612 h256" className="rail" />
          {[1380, 1440, 1500, 1560].map((x) => <path key={x} d={`M${x} ${WATER - 10} v16`} className="plank" />)}
        </g>
        <g className="boat-wrap"><Boat docked={docked} /></g>

        <rect className="tint" width="1600" height="900" />

        <g className="windows">
          {Array.from({ length: 16 }, (_, i) => {
            const w = windowPos(i);
            const st = p.windows[i] ?? 'empty';
            const delay = { transitionDelay: `${0.3 + i * 0.16}s` };
            return (
              <g key={i} className={`win w-${st}`} data-seat={i + 1}>
                <rect x={w.x} y={w.y} width={w.w} height={w.h} rx={5} className="win-frame" />
                <circle cx={w.cx} cy={w.cy} r="36" fill="url(#glow)" className="win-glow" style={delay} />
                <rect x={w.x + 3} y={w.y + 3} width={w.w - 6} height={w.h - 6} rx={3} className="win-light" style={delay} />
                <path d={`M${w.cx} ${w.y + 3} v${w.h - 6} M${w.x + 3} ${w.cy} h${w.w - 6}`} className="win-cross" />
                <rect x={w.x + 3} y={WATER + 6 + (FLOOR - w.cy) * 0.3} width={w.w - 6} height="34" className="win-reflect" style={delay} />
                {st === 'dead' && (
                  <g className="mourn">
                    <rect x={w.x + 1} y={w.y + 1} width={w.w - 2} height={w.h - 2} rx={4} />
                    <path d={`M${w.x + 4} ${w.y + 4} L${w.x + w.w - 4} ${w.y + w.h - 4} M${w.x + w.w - 4} ${w.y + 4} L${w.x + 4} ${w.y + w.h - 4}`} />
                  </g>
                )}
              </g>
            );
          })}
        </g>

        <g className="lanterns">
          {Array.from({ length: 16 }, (_, i) => {
            const x = 1372 + (i % 8) * 30;
            const y = i < 8 ? 598 : 574;
            const on = (p.windows[i] ?? 'empty') !== 'empty';
            return (
              <g key={i} className={`lantern ${on ? 'lit' : ''}`} style={{ transitionDelay: `${i * 0.05}s` }}>
                <circle cx={x} cy={y} r="17" fill="url(#glow)" className="l-glow" />
                <rect x={x - 4.5} y={y - 6} width="9" height="12" rx="3" className="l-body" />
              </g>
            );
          })}
        </g>

        <g className="fog" aria-hidden>
          <Cloud x={120} y={580} s={3.2} cls="fog-puff" />
          <Cloud x={760} y={560} s={3.6} cls="fog-puff" />
          <Cloud x={1300} y={590} s={3} cls="fog-puff" />
        </g>

        <g className="spot" aria-hidden>
          {(p.spotlight ?? []).map((s) => {
            const w = windowPos(s - 1);
            return <path key={s} d={`M${w.cx - 18} 0 L${w.cx + 18} 0 L${w.cx + 64} ${w.cy + 44} L${w.cx - 64} ${w.cy + 44} Z`} fill="url(#beam)" />;
          })}
        </g>
      </g>
    </svg>
  );
});

export function sceneTimeFor(phase: string | null): SceneTime {
  switch (phase) {
    case 'malam': return 'malam';
    case 'senja': return 'malam';
    case 'fajar': return 'fajar';
    case 'ramalan': case 'musyawarah': case 'voting': case 'seri': case 'pembelaan': case 'votingUlang': case 'putusan': return 'siang';
    default: return 'senja';
  }
}
