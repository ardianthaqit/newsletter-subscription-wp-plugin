import React from 'react';
import {hash} from '../lib/random';
import {C, mix} from '../theme';

/** Wind-swept grass tufts along a ground line. */
export const Grass: React.FC<{
  frame: number;
  y: number;
  x0?: number;
  x1?: number;
  color: string;
  shade: string;
  density?: number;
  height?: number;
  seed?: number;
  outline?: boolean;
  wind?: number;
}> = ({frame, y, x0 = -1400, x1 = 1400, color, shade, density = 0.05, height = 34, seed = 1, outline = true, wind = 1}) => {
  const n = Math.floor((x1 - x0) * density);
  return (
    <g>
      {Array.from({length: n}).map((_, i) => {
        const x = x0 + hash(i, seed) * (x1 - x0);
        const h = height * (0.6 + hash(i, seed + 1) * 0.8);
        const sway = (Math.sin(frame / 22 + x / 140) * 8 + Math.sin(frame / 9 + i) * 2) * wind;
        const blades = [-1, 0, 1];
        return (
          <g key={i} transform={`translate(${x} ${y + hash(i, seed + 2) * 10})`}>
            {blades.map((b) => {
              const d = `M${b * 6},0 Q${b * 8 + sway * 0.4},${-h * 0.6} ${b * 12 + sway},${-h * (b === 0 ? 1 : 0.75)}`;
              return (
                <g key={b}>
                  {outline && <path d={d} fill="none" stroke={C.outline} strokeWidth={8} strokeLinecap="round" />}
                  <path d={d} fill="none" stroke={b === 1 ? shade : color} strokeWidth={4.5} strokeLinecap="round" />
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
};

export const Flowers: React.FC<{
  frame: number;
  y: number;
  x0?: number;
  x1?: number;
  colors: string[];
  count?: number;
  seed?: number;
  size?: number;
}> = ({frame, y, x0 = -1200, x1 = 1200, colors, count = 30, seed = 3, size = 1}) => (
  <g>
    {Array.from({length: count}).map((_, i) => {
      const x = x0 + hash(i, seed) * (x1 - x0);
      const h = (26 + hash(i, seed + 1) * 26) * size;
      const sway = Math.sin(frame / 25 + x / 100) * 5;
      const col = colors[i % colors.length];
      const r = 7 * size;
      return (
        <g key={i} transform={`translate(${x} ${y + hash(i, seed + 2) * 14})`}>
          <path d={`M0,0 Q2,${-h / 2} ${sway},${-h}`} fill="none" stroke={C.outline} strokeWidth={6} strokeLinecap="round" />
          <path d={`M0,0 Q2,${-h / 2} ${sway},${-h}`} fill="none" stroke="#5f9a52" strokeWidth={3} strokeLinecap="round" />
          <g transform={`translate(${sway} ${-h}) rotate(${frame * 0.3 + i * 30})`}>
            {[0, 1, 2, 3, 4].map((p) => (
              <circle key={p} cx={Math.cos((p / 5) * Math.PI * 2) * r} cy={Math.sin((p / 5) * Math.PI * 2) * r} r={r * 0.75} fill={col} stroke={C.outline} strokeWidth={2.5} />
            ))}
            <circle r={r * 0.55} fill="#f6d36b" stroke={C.outline} strokeWidth={2.5} />
          </g>
        </g>
      );
    })}
  </g>
);

/** Ground plane with stripes of tone for an illustrated feel. */
export const GroundBand: React.FC<{y: number; color: string; shade: string; width?: number}> = ({y, color, shade, width = 5000}) => (
  <g>
    <rect x={-width / 2} y={y} width={width} height={1600} fill={color} />
    <rect x={-width / 2} y={y + 60} width={width} height={1600} fill={mix(color, shade, 0.5)} />
    <rect x={-width / 2} y={y + 160} width={width} height={1600} fill={shade} />
  </g>
);
