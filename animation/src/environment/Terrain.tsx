import React from 'react';
import {fbm, hash} from '../lib/random';
import {C} from '../theme';

/** Rolling hill silhouette with cel-style rim light along the crest. */
export const Hills: React.FC<{
  y: number;
  amp: number;
  color: string;
  rim?: string;
  shade?: string;
  seed?: number;
  freq?: number;
  x0?: number;
  x1?: number;
  outline?: boolean;
  rimWidth?: number;
}> = ({y, amp, color, rim, shade, seed = 1, freq = 0.0016, x0 = -2200, x1 = 2200, outline = false, rimWidth = 6}) => {
  const pts: string[] = [];
  const step = 24;
  for (let x = x0; x <= x1; x += step) {
    const h = fbm(x * freq, seed, 3) * amp;
    pts.push(`${x},${(y + h).toFixed(1)}`);
  }
  const crest = `M${pts.join(' L')}`;
  const d = `${crest} L${x1},${y + 3000} L${x0},${y + 3000} Z`;
  return (
    <g>
      <path d={d} fill={color} stroke={outline ? C.outline : 'none'} strokeWidth={outline ? 5 : 0} strokeLinejoin="round" />
      {shade && <path d={`${crest} L${x1},${y + 3000} L${x0},${y + 3000} Z`} fill={shade} opacity={0.45} transform={`translate(0 ${amp * 0.9 + 40})`} />}
      {rim && <path d={crest} fill="none" stroke={rim} strokeWidth={rimWidth} strokeLinecap="round" opacity={0.8} />}
    </g>
  );
};

/** Faceted mountain range: each peak has a lit face and a shadow face (two-tone). */
export const Mountains: React.FC<{
  y: number;
  height: number;
  lit: string;
  dark: string;
  seed?: number;
  count?: number;
  width?: number;
  snow?: string;
  lightFrom?: 1 | -1;
}> = ({y, height, lit, dark, seed = 1, count = 9, width = 4000, snow, lightFrom = -1}) => {
  const peaks = Array.from({length: count}).map((_, i) => {
    const cx = -width / 2 + (i + 0.5) * (width / count) + (hash(i, seed) - 0.5) * 200;
    const h = height * (0.55 + hash(i, seed + 1) * 0.6);
    const hw = (width / count) * (0.75 + hash(i, seed + 2) * 0.5);
    return {cx, h, hw};
  });
  return (
    <g>
      {peaks.map((p, i) => {
        const top = {x: p.cx + (hash(i, seed + 3) - 0.5) * 60, y: y - p.h};
        const l = {x: p.cx - p.hw, y: y + 10};
        const r = {x: p.cx + p.hw, y: y + 10};
        const ridge = {x: top.x + (hash(i, seed + 4) - 0.5) * p.hw * 0.3, y: y + 10};
        const litSide = lightFrom < 0 ? [l, top, ridge] : [ridge, top, r];
        const darkSide = lightFrom < 0 ? [ridge, top, r] : [l, top, ridge];
        const poly = (a: {x: number; y: number}[]) => a.map((q) => `${q.x},${q.y}`).join(' ');
        return (
          <g key={i}>
            <polygon points={poly(litSide)} fill={lit} />
            <polygon points={poly(darkSide)} fill={dark} />
            {snow && (
              <polygon
                points={poly([
                  top,
                  {x: top.x + (l.x - top.x) * 0.22, y: top.y + (l.y - top.y) * 0.22},
                  {x: top.x - 8, y: top.y + p.h * 0.17},
                  {x: top.x + 12, y: top.y + p.h * 0.24},
                  {x: top.x + (r.x - top.x) * 0.2, y: top.y + (r.y - top.y) * 0.2},
                ])}
                fill={snow}
                opacity={0.9}
              />
            )}
          </g>
        );
      })}
      <rect x={-width} y={y + 8} width={width * 2} height={2000} fill={dark} />
    </g>
  );
};

/** Low-lying mist band for aerial depth. */
export const Mist: React.FC<{y: number; color: string; opacity?: number; height?: number; frame?: number}> = ({
  y,
  color,
  opacity = 0.5,
  height = 160,
  frame = 0,
}) => {
  const id = `mist${Math.round(y)}${Math.round(height)}`;
  return (
    <g opacity={opacity}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity={0} />
          <stop offset="0.5" stopColor={color} stopOpacity={1} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      {[0, 1, 2].map((i) => (
        <ellipse
          key={i}
          cx={-900 + i * 900 + Math.sin(frame / 90 + i) * 60}
          cy={y + Math.sin(i * 2) * 20}
          rx={1100}
          ry={height / 2}
          fill={`url(#${id})`}
        />
      ))}
    </g>
  );
};
