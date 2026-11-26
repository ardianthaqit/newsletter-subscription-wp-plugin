import React from 'react';
import {hash} from '../lib/random';
import {C, mix} from '../theme';

export type Season = {
  leaf: string;
  leafShade: string;
  leafLight: string;
  trunk: string;
  trunkShade: string;
  blossom?: string;
};

export const SEASONS: Record<'spring' | 'summer' | 'autumn' | 'golden' | 'dusk', Season> = {
  spring: {leaf: '#7fb36a', leafShade: '#4f8a52', leafLight: '#b5d98a', trunk: '#7a5a43', trunkShade: '#55402f', blossom: '#f6c4cf'},
  summer: {leaf: '#4f8f58', leafShade: '#2f6443', leafLight: '#86bd6c', trunk: '#6f4f3a', trunkShade: '#4b3527'},
  autumn: {leaf: '#d9853b', leafShade: '#a9532c', leafLight: '#f0b45a', trunk: '#5e4333', trunkShade: '#3f2d23'},
  golden: {leaf: '#6f9a4e', leafShade: '#3f5f3f', leafLight: '#e3c76a', trunk: '#6a4b37', trunkShade: '#3e2c22', blossom: '#ffe39a'},
  dusk: {leaf: '#3f6150', leafShade: '#25403a', leafLight: '#8a7a5e', trunk: '#4b3a33', trunkShade: '#2c2220'},
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const CANOPY = Array.from({length: 17}).map((_, i) => {
  const ang = (i / 17) * Math.PI * 2;
  const ring = i % 3 === 0 ? 0.35 : 1;
  return {
    x: Math.cos(ang) * 230 * ring + (hash(i, 4) - 0.5) * 60,
    y: Math.sin(ang) * 120 * ring - 80 + (hash(i, 5) - 0.5) * 40,
    r: 80 + hash(i, 6) * 55,
  };
});

const BRANCHES = [
  {t: 0.5, a: -48, len: 190},
  {t: 0.62, a: 44, len: 170},
  {t: 0.78, a: -22, len: 130},
  {t: 0.84, a: 26, len: 120},
];

/**
 * The story's living landmark. growth 0 = seed, ~0.08 sprout, 0.35 sapling, 0.65 young tree, 1 = ancient tree.
 */
export const Tree: React.FC<{
  x: number;
  y: number;
  growth: number;
  season: Season;
  frame: number;
  light?: number;
  scale?: number;
  wind?: number;
}> = ({x, y, growth, season, frame, light = 1, scale = 1, wind = 1}) => {
  const o = 5;
  if (growth <= 0.001) {
    return (
      <g transform={`translate(${x} ${y}) scale(${scale})`}>
        <ellipse cx={0} cy={0} rx={30} ry={9} fill="#5b4532" stroke={C.outline} strokeWidth={4} />
      </g>
    );
  }
  // sprout stage
  if (growth < 0.14) {
    const g = smooth(0, 0.14, growth);
    const h = 8 + g * 46;
    const lf = 4 + g * 22;
    const sway = Math.sin(frame / 18) * 4 * g * wind;
    return (
      <g transform={`translate(${x} ${y}) scale(${scale})`}>
        <ellipse cx={0} cy={2} rx={34} ry={10} fill="#5b4532" stroke={C.outline} strokeWidth={4} />
        <g transform={`rotate(${sway})`}>
          <path d={`M0,0 Q${-4},${-h * 0.5} 0,${-h}`} fill="none" stroke={C.outline} strokeWidth={9} strokeLinecap="round" />
          <path d={`M0,0 Q${-4},${-h * 0.5} 0,${-h}`} fill="none" stroke="#7fb36a" strokeWidth={4.5} strokeLinecap="round" />
          {[-1, 1].map((s) => (
            <g key={s} transform={`translate(0 ${-h}) rotate(${s * (50 - g * 10)}) scale(${s} 1)`}>
              <path d={`M0,0 Q${lf * 0.5},${-lf * 0.6} ${lf * 1.2},${-lf * 0.1} Q${lf * 0.5},${lf * 0.35} 0,0 Z`} fill="#8cc46f" stroke={C.outline} strokeWidth={3.5} strokeLinejoin="round" />
              <path d={`M0,0 Q${lf * 0.6},${-lf * 0.05} ${lf * 1.1},${-lf * 0.1}`} fill="none" stroke="#5f9a52" strokeWidth={2} />
            </g>
          ))}
        </g>
      </g>
    );
  }
  const g = smooth(0.1, 1, growth) * 0.92 + 0.08;
  const H = 440 * g;
  const bw = 70 * Math.pow(g, 1.2) + 6;
  const tw = bw * 0.38;
  const swayDeg = (Math.sin(frame / 48) * 1.1 + Math.sin(frame / 23) * 0.4) * wind;
  const cs = Math.max(0.12, Math.pow(g, 0.9));
  const L = light;

  const trunk = `M${-bw / 2},0 C${-bw * 0.42},${-H * 0.35} ${-tw * 0.7},${-H * 0.7} ${-tw / 2},${-H} L${tw / 2},${-H} C${tw * 0.9},${-H * 0.6} ${bw * 0.35},${-H * 0.3} ${bw / 2},0 Q${bw * 0.9},${6} ${bw * 1.1},${8} L${-bw * 1.1},${8} Q${-bw * 0.9},${6} ${-bw / 2},0 Z`;

  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx={0} cy={6} rx={bw * 2.6 + 260 * cs} ry={18 + 22 * cs} fill="#000" opacity={0.16} />
      {/* branches */}
      <g transform={`rotate(${swayDeg * 0.4} 0 0)`}>
        {BRANCHES.map((b, i) => {
          const sx = 0;
          const sy = -H * b.t;
          const len = b.len * g;
          const ex = sx + Math.sin((b.a * Math.PI) / 180) * len;
          const ey = sy - Math.cos((b.a * Math.PI) / 180) * len;
          const w = bw * 0.28;
          const d = `M${sx},${sy} Q${(sx + ex) / 2},${(sy + ey) / 2 + 20 * g} ${ex},${ey}`;
          return (
            <g key={i}>
              <path d={d} fill="none" stroke={C.outline} strokeWidth={w + o * 2} strokeLinecap="round" />
              <path d={d} fill="none" stroke={season.trunk} strokeWidth={w} strokeLinecap="round" />
            </g>
          );
        })}
        <path d={trunk} fill={season.trunk} stroke={C.outline} strokeWidth={o} strokeLinejoin="round" />
        <path
          d={`M${-L * bw * 0.1},0 C${-L * bw * 0.05},${-H * 0.4} ${L * tw * 0.05},${-H * 0.7} ${L * tw * 0.1},${-H} L${-L * tw / 2},${-H} C${-L * tw * 0.7},${-H * 0.7} ${-L * bw * 0.42},${-H * 0.35} ${-L * bw / 2},0 Z`}
          fill={season.trunkShade}
          opacity={0.9}
        />
        {/* bark marks */}
        {g > 0.4 &&
          [0.2, 0.42, 0.6].map((t, i) => (
            <path key={i} d={`M${-bw * 0.15 + i * 6},${-H * t} q${6},${-14} ${2},${-30}`} fill="none" stroke={C.outline} strokeWidth={3} strokeLinecap="round" opacity={0.6} />
          ))}
      </g>

      {/* canopy */}
      <g transform={`translate(0 ${-H}) rotate(${swayDeg}) scale(${cs})`}>
        <g fill={C.outline}>
          {CANOPY.map((b, i) => (
            <circle key={i} cx={b.x} cy={b.y} r={b.r + o / cs} />
          ))}
        </g>
        <g fill={season.leafShade}>
          {CANOPY.map((b, i) => (
            <circle key={i} cx={b.x} cy={b.y} r={b.r} />
          ))}
        </g>
        {CANOPY.map((b, i) => {
          const j = Math.sin(frame / 30 + i) * 3 * wind;
          return <circle key={i} cx={b.x + L * b.r * 0.16 + j} cy={b.y - b.r * 0.16} r={b.r * 0.82} fill={season.leaf} />;
        })}
        {CANOPY.filter((_, i) => i % 2 === 0).map((b, i) => (
          <circle key={i} cx={b.x + L * b.r * 0.28} cy={b.y - b.r * 0.3} r={b.r * 0.52} fill={season.leafLight} opacity={0.6} />
        ))}
        {/* leaf ticks for illustrated texture */}
        {Array.from({length: 40}).map((_, i) => {
          const b = CANOPY[i % CANOPY.length];
          const ax = b.x + (hash(i, 7) - 0.5) * b.r * 1.3;
          const ay = b.y + (hash(i, 8) - 0.5) * b.r * 1.1;
          return <path key={i} d={`M${ax},${ay} q6,-6 12,0`} fill="none" stroke={mix(season.leafShade, '#000', 0.25)} strokeWidth={3.5} strokeLinecap="round" opacity={0.55} />;
        })}
        {season.blossom &&
          Array.from({length: 26}).map((_, i) => {
            const b = CANOPY[(i * 5) % CANOPY.length];
            return (
              <circle
                key={i}
                cx={b.x + (hash(i, 11) - 0.5) * b.r * 1.4}
                cy={b.y + (hash(i, 12) - 0.5) * b.r * 1.2}
                r={4 + hash(i, 13) * 3}
                fill={season.blossom}
                stroke={C.outline}
                strokeWidth={2}
              />
            );
          })}
      </g>
    </g>
  );
};
