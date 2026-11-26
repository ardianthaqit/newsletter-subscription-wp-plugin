import React from 'react';
import {hash} from '../lib/random';
import {C, mix} from '../theme';
import {Moon, Stars} from './Sky';
import {Hills} from './Terrain';

const WALL = '#2f3a5c';
const WALL_SHADE = '#232b47';

/** Back wall with star wallpaper and a moonlit window. Origin: floor line at y = 330. */
export const NurseryWall: React.FC<{frame: number}> = ({frame}) => {
  const curtainSway = Math.sin(frame / 40) * 6;
  const wx = 260;
  const wy = -360;
  const ww = 420;
  const wh = 470;
  return (
    <g>
      <rect x={-1600} y={-1200} width={3200} height={1530} fill={WALL} />
      {/* wallpaper stars */}
      {Array.from({length: 90}).map((_, i) => {
        const x = -1500 + (i % 15) * 210 + (Math.floor(i / 15) % 2) * 105;
        const y = -1100 + Math.floor(i / 15) * 210;
        return <path key={i} transform={`translate(${x} ${y}) rotate(${hash(i, 2) * 40})`} d="M0,-10 L3,-3 L10,-3 L4,2 L6,10 L0,5 L-6,10 L-4,2 L-10,-3 L-3,-3 Z" fill="#45527a" />;
      })}
      {/* wainscot */}
      <rect x={-1600} y={120} width={3200} height={210} fill={WALL_SHADE} />
      <rect x={-1600} y={112} width={3200} height={14} fill="#55628a" stroke={C.outline} strokeWidth={4} />
      {/* window */}
      <defs>
        <clipPath id="nurseryWin">
          <rect x={wx} y={wy} width={ww} height={wh} rx={10} />
        </clipPath>
        <linearGradient id="nightSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0f1838" />
          <stop offset="1" stopColor="#36406e" />
        </linearGradient>
      </defs>
      <g clipPath="url(#nurseryWin)">
        <rect x={wx} y={wy} width={ww} height={wh} fill="url(#nightSky)" />
        <g transform={`translate(${wx} ${wy}) scale(0.25)`}>
          <Stars frame={frame} count={70} seed={4} height={1300} />
        </g>
        <Moon x={wx + ww * 0.68} y={wy + 120} r={46} />
        <Hills y={wy + wh - 90} amp={50} color="#1c2547" rim="#4b5a92" seed={6} freq={0.006} x0={wx - 20} x1={wx + ww + 20} rimWidth={3} />
        <Hills y={wy + wh - 40} amp={30} color="#141b36" seed={8} freq={0.008} x0={wx - 20} x1={wx + ww + 20} />
      </g>
      <rect x={wx} y={wy} width={ww} height={wh} rx={10} fill="none" stroke="#e9dcc0" strokeWidth={22} />
      <rect x={wx} y={wy} width={ww} height={wh} rx={10} fill="none" stroke={C.outline} strokeWidth={5} />
      <line x1={wx + ww / 2} y1={wy} x2={wx + ww / 2} y2={wy + wh} stroke="#e9dcc0" strokeWidth={14} />
      <line x1={wx} y1={wy + wh / 2} x2={wx + ww} y2={wy + wh / 2} stroke="#e9dcc0" strokeWidth={14} />
      <rect x={wx - 30} y={wy + wh} width={ww + 60} height={26} rx={6} fill="#e9dcc0" stroke={C.outline} strokeWidth={5} />
      {/* curtains */}
      {[-1, 1].map((s) => {
        const cx = s < 0 ? wx - 30 : wx + ww + 30;
        const sw = curtainSway * (s < 0 ? 1 : 0.7);
        return (
          <path
            key={s}
            d={`M${cx - 70 * -s},${wy - 50} L${cx + 50 * -s},${wy - 50} Q${cx + 40 * -s + sw},${wy + 200} ${cx + 70 * -s + sw * 1.6},${wy + wh + 60} L${cx - 70 * -s + sw},${wy + wh + 60} Q${cx - 80 * -s},${wy + 200} ${cx - 70 * -s},${wy - 50} Z`}
            fill="#c98a7a"
            stroke={C.outline}
            strokeWidth={5}
            strokeLinejoin="round"
          />
        );
      })}
      <rect x={wx - 140} y={wy - 70} width={ww + 280} height={16} rx={8} fill="#7a5a43" stroke={C.outline} strokeWidth={4} />
      {/* moonlight pool on the floor */}
      <polygon points={`${wx},${wy} ${wx + ww},${wy} ${wx + ww - 380},${330 + 160} ${wx - 520},${330 + 160}`} fill="#b9c8ff" opacity={0.08} />
      {/* shelf with toys */}
      <rect x={-760} y={-200} width={300} height={16} rx={4} fill="#7a5a43" stroke={C.outline} strokeWidth={4} />
      <rect x={-740} y={-262} width={52} height={62} rx={6} fill="#e3b34b" stroke={C.outline} strokeWidth={4} />
      <circle cx={-610} cy={-232} r={30} fill="#d0675a" stroke={C.outline} strokeWidth={4} />
      <rect x={-560} y={-290} width={30} height={90} rx={5} fill="#6aa3a0" stroke={C.outline} strokeWidth={4} />
      {/* floor */}
      <rect x={-1600} y={330} width={3200} height={800} fill="#5a4436" />
      <rect x={-1600} y={330} width={3200} height={10} fill={C.outline} />
      {Array.from({length: 16}).map((_, i) => (
        <line key={i} x1={-1600 + i * 220} y1={340} x2={-1600 + i * 220 - 120} y2={1100} stroke="#4a382c" strokeWidth={4} />
      ))}
      <ellipse cx={-120} cy={420} rx={520} ry={70} fill="#8d5c5a" stroke={C.outline} strokeWidth={5} />
      <ellipse cx={-120} cy={420} rx={430} ry={52} fill="none" stroke="#b07a6d" strokeWidth={8} />
    </g>
  );
};

/** Warm table lamp with light pool. */
export const NightLamp: React.FC<{x: number; y: number; on: number}> = ({x, y, on}) => (
  <g transform={`translate(${x} ${y})`}>
    <defs>
      <radialGradient id="lampGlow">
        <stop offset="0" stopColor="#ffcf7a" stopOpacity={0.55} />
        <stop offset="1" stopColor="#ffcf7a" stopOpacity={0} />
      </radialGradient>
    </defs>
    <circle cx={0} cy={-110} r={420} fill="url(#lampGlow)" opacity={on} />
    <rect x={-80} y={-40} width={160} height={150} rx={8} fill="#7a5a43" stroke={C.outline} strokeWidth={5} />
    <rect x={-80} y={-40} width={160} height={20} fill="#5e4433" />
    <rect x={-10} y={-110} width={20} height={70} fill="#e9dcc0" stroke={C.outline} strokeWidth={4} />
    <path d="M-60,-110 L60,-110 L40,-190 L-40,-190 Z" fill={mix('#f2d3a0', '#ffe9b8', on)} stroke={C.outline} strokeWidth={5} strokeLinejoin="round" />
  </g>
);

/** Crib back rail (behind baby). Origin = crib floor centre. */
export const CribBack: React.FC = () => (
  <g>
    <rect x={-300} y={-250} width={600} height={30} rx={10} fill="#e9dcc0" stroke={C.outline} strokeWidth={5} />
    {Array.from({length: 11}).map((_, i) => (
      <rect key={i} x={-280 + i * 55} y={-225} width={16} height={225} fill="#d8c9a8" stroke={C.outline} strokeWidth={4} />
    ))}
    <rect x={-310} y={-20} width={620} height={60} rx={10} fill="#b8d4e8" stroke={C.outline} strokeWidth={5} />
    <rect x={-310} y={-20} width={620} height={16} rx={6} fill="#d5e6f2" />
  </g>
);

/** Crib front rail (in front of baby, a foreground parallax layer). */
export const CribFront: React.FC = () => (
  <g>
    {[-340, 340].map((px) => (
      <rect key={px} x={px - 22} y={-330} width={44} height={440} rx={12} fill="#e9dcc0" stroke={C.outline} strokeWidth={6} />
    ))}
    <rect x={-330} y={-120} width={660} height={30} rx={10} fill="#e9dcc0" stroke={C.outline} strokeWidth={6} />
    {Array.from({length: 9}).map((_, i) => (
      <rect key={i} x={-280 + i * 70} y={-95} width={18} height={150} fill="#e9dcc0" stroke={C.outline} strokeWidth={5} />
    ))}
    <rect x={-330} y={50} width={660} height={40} rx={10} fill="#d8c9a8" stroke={C.outline} strokeWidth={6} />
  </g>
);

/** Hanging star mobile that slowly turns. */
export const Mobile: React.FC<{x: number; y: number; frame: number; spin?: number}> = ({x, y, frame, spin = 1}) => {
  const a = frame * 0.02 * spin;
  const items = [0, 1, 2, 3];
  const colors = ['#f3cf5b', '#e98ba8', '#8fc3e8', '#a9d38b'];
  return (
    <g transform={`translate(${x} ${y})`}>
      <line x1={0} y1={-600} x2={0} y2={0} stroke={C.outline} strokeWidth={3} />
      <ellipse cx={0} cy={0} rx={150} ry={14} fill="none" stroke="#c9b48a" strokeWidth={6} />
      {items
        .map((i) => ({i, ang: a + (i / items.length) * Math.PI * 2}))
        .sort((p, q) => Math.sin(p.ang) - Math.sin(q.ang))
        .map(({i, ang}) => {
          const px = Math.cos(ang) * 150;
          const depth = Math.sin(ang);
          const len = 70 + (i % 2) * 40;
          const s = 0.85 + depth * 0.15;
          const sway = Math.sin(frame / 20 + i) * 4;
          return (
            <g key={i} opacity={0.75 + depth * 0.25}>
              <line x1={px} y1={depth * 14} x2={px + sway} y2={len} stroke={C.outline} strokeWidth={2} />
              <g transform={`translate(${px + sway} ${len + 22}) scale(${s * Math.cos(ang * 2) * 0.4 + 0.8} ${s}) rotate(${sway * 2})`}>
                {i % 2 === 0 ? (
                  <path d="M0,-26 L7,-8 L26,-8 L11,4 L17,24 L0,12 L-17,24 L-11,4 L-26,-8 L-7,-8 Z" fill={colors[i]} stroke={C.outline} strokeWidth={4} strokeLinejoin="round" />
                ) : (
                  <path d="M10,-24 A24,24 0 1 0 10,24 A18,18 0 1 1 10,-24 Z" fill={colors[i]} stroke={C.outline} strokeWidth={4} strokeLinejoin="round" />
                )}
              </g>
            </g>
          );
        })}
    </g>
  );
};
