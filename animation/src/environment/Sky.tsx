import React, {useId} from 'react';
import {hash} from '../lib/random';
import {C, mix} from '../theme';

const uidOf = (s: string) => s.replace(/[^a-zA-Z0-9]/g, '');

/** Full-frame gradient sky (screen-pinned). */
export const Sky: React.FC<{stops: [number, string][]}> = ({stops}) => {
  const id = uidOf(useId());
  return (
    <g>
      <defs>
        <linearGradient id={`sky${id}`} x1="0" y1="0" x2="0" y2="1">
          {stops.map(([o, c], i) => (
            <stop key={i} offset={o} stopColor={c} />
          ))}
        </linearGradient>
      </defs>
      <rect x={-200} y={-200} width={2320} height={1480} fill={`url(#sky${id})`} />
    </g>
  );
};

/** Glowing celestial body with soft bloom halo. */
export const Sun: React.FC<{x: number; y: number; r: number; color: string; glow: string; glowR?: number; intensity?: number}> = ({
  x,
  y,
  r,
  color,
  glow,
  glowR = 6,
  intensity = 1,
}) => {
  const id = uidOf(useId());
  return (
    <g>
      <defs>
        <radialGradient id={`sg${id}`}>
          <stop offset="0" stopColor={glow} stopOpacity={0.75 * intensity} />
          <stop offset="0.25" stopColor={glow} stopOpacity={0.3 * intensity} />
          <stop offset="1" stopColor={glow} stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle cx={x} cy={y} r={r * glowR} fill={`url(#sg${id})`} />
      <circle cx={x} cy={y} r={r} fill={color} />
    </g>
  );
};

export const Moon: React.FC<{x: number; y: number; r: number; phase?: number}> = ({x, y, r, phase = 0.35}) => {
  const id = uidOf(useId());
  return (
    <g>
      <defs>
        <radialGradient id={`mg${id}`}>
          <stop offset="0" stopColor="#dfe8ff" stopOpacity={0.45} />
          <stop offset="1" stopColor="#dfe8ff" stopOpacity={0} />
        </radialGradient>
        <clipPath id={`mc${id}`}>
          <circle cx={x} cy={y} r={r} />
        </clipPath>
      </defs>
      <circle cx={x} cy={y} r={r * 5} fill={`url(#mg${id})`} />
      <circle cx={x} cy={y} r={r} fill="#f6f1df" />
      <g clipPath={`url(#mc${id})`}>
        <circle cx={x + r * phase * 2.2} cy={y - r * 0.2} r={r} fill="#cfc8b2" opacity={0.55} />
        <circle cx={x - r * 0.3} cy={y + r * 0.2} r={r * 0.16} fill="#e2dcc6" />
        <circle cx={x + r * 0.15} cy={y - r * 0.35} r={r * 0.1} fill="#e2dcc6" />
      </g>
    </g>
  );
};

export const Stars: React.FC<{frame: number; count?: number; seed?: number; opacity?: number; height?: number}> = ({
  frame,
  count = 140,
  seed = 1,
  opacity = 1,
  height = 700,
}) => (
  <g opacity={opacity}>
    {Array.from({length: count}).map((_, i) => {
      const x = hash(i, seed) * 2200 - 140;
      const y = hash(i, seed + 1) * height - 100;
      const r = 0.8 + hash(i, seed + 2) * 1.8;
      const tw = 0.55 + 0.45 * Math.sin(frame / (8 + hash(i, seed + 3) * 14) + i);
      const big = hash(i, seed + 4) > 0.94;
      return big ? (
        <g key={i} opacity={tw} transform={`translate(${x} ${y})`}>
          <path d={`M0,-${r * 3.5} L${r * 0.6},0 L0,${r * 3.5} L-${r * 0.6},0 Z M-${r * 3.5},0 L0,${r * 0.6} L${r * 3.5},0 L0,-${r * 0.6} Z`} fill="#fff8e0" />
        </g>
      ) : (
        <circle key={i} cx={x} cy={y} r={r} fill="#fff8e8" opacity={tw} />
      );
    })}
  </g>
);

/** A cel-shaded cumulus cloud built from overlapping puffs with a flat base. */
export const Cloud: React.FC<{x: number; y: number; s?: number; color: string; shade: string; seed?: number; outline?: boolean}> = ({
  x,
  y,
  s = 1,
  color,
  shade,
  seed = 1,
  outline = false,
}) => {
  const id = uidOf(useId());
  const puffs = Array.from({length: 6}).map((_, i) => {
    const t = i / 5;
    return {
      cx: (t - 0.5) * 300 + (hash(i, seed) - 0.5) * 30,
      cy: -Math.sin(t * Math.PI) * 50 - hash(i, seed + 1) * 25,
      r: 45 + Math.sin(t * Math.PI) * 45 + hash(i, seed + 2) * 20,
    };
  });
  const body = (
    <>
      {puffs.map((p, i) => (
        <circle key={i} cx={p.cx} cy={p.cy} r={p.r} />
      ))}
      <rect x={-170} y={-40} width={340} height={40} rx={20} />
    </>
  );
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <defs>
        <clipPath id={`cl${id}`}>
          <rect x={-400} y={-400} width={800} height={400} />
        </clipPath>
        <clipPath id={`cb${id}`}>{body}</clipPath>
      </defs>
      {outline && (
        <g fill={C.outline} transform="scale(1.03)">
          {body}
        </g>
      )}
      <g clipPath={`url(#cl${id})`} fill={color}>
        {body}
      </g>
      <g clipPath={`url(#cb${id})`}>
        <ellipse cx={20} cy={10} rx={220} ry={45} fill={shade} />
        {puffs.map((p, i) => (
          <circle key={i} cx={p.cx + p.r * 0.35} cy={p.cy + p.r * 0.45} r={p.r * 0.55} fill={shade} opacity={0.55} />
        ))}
      </g>
    </g>
  );
};

export const CloudBank: React.FC<{
  frame: number;
  color: string;
  shade: string;
  seed?: number;
  count?: number;
  y?: number;
  speed?: number;
  spread?: number;
}> = ({frame, color, shade, seed = 1, count = 5, y = 0, speed = 0.15, spread = 120}) => (
  <g>
    {Array.from({length: count}).map((_, i) => {
      const w = 2800;
      const bx = (hash(i, seed) * w + frame * speed * (0.6 + hash(i, seed + 9) * 0.8)) % w;
      return (
        <Cloud
          key={i}
          x={bx - w / 2}
          y={y + (hash(i, seed + 3) - 0.5) * spread}
          s={0.5 + hash(i, seed + 4) * 0.7}
          color={mix(color, shade, hash(i, seed + 5) * 0.2)}
          shade={shade}
          seed={seed * 10 + i}
        />
      );
    })}
  </g>
);
