import React from 'react';
import {hash} from '../lib/random';

/** Distant town skyline with flickering lit windows. */
export const Town: React.FC<{
  frame: number;
  y: number;
  x0?: number;
  x1?: number;
  color: string;
  window: string;
  seed?: number;
  litRatio?: number;
  scale?: number;
}> = ({frame, y, x0 = -1400, x1 = 1400, color, window, seed = 3, litRatio = 0.45, scale = 1}) => {
  const blds: React.ReactNode[] = [];
  let x = x0;
  let i = 0;
  while (x < x1) {
    const w = (50 + hash(i, seed) * 90) * scale;
    const h = (60 + hash(i, seed + 1) * 190) * scale;
    const roof = hash(i, seed + 2);
    const wins: React.ReactNode[] = [];
    const cols = Math.max(1, Math.floor(w / (18 * scale)));
    const rows = Math.max(1, Math.floor(h / (24 * scale)) - 1);
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const k = i * 100 + c * 10 + r;
        const lit = hash(k, seed + 4) < litRatio;
        if (!lit) continue;
        const flick = hash(k + Math.floor(frame / 50), seed + 5) > 0.985 ? 0.3 : 1;
        wins.push(
          <rect key={k} x={x + 6 * scale + c * 18 * scale} y={y - h + 14 * scale + r * 24 * scale} width={8 * scale} height={11 * scale} fill={window} opacity={(0.65 + hash(k, seed + 6) * 0.35) * flick} />,
        );
      }
    }
    blds.push(
      <g key={i}>
        <rect x={x} y={y - h} width={w} height={h + 400} fill={color} />
        {roof > 0.7 && <polygon points={`${x},${y - h} ${x + w / 2},${y - h - 30 * scale} ${x + w},${y - h}`} fill={color} />}
        {roof < 0.15 && <rect x={x + w * 0.4} y={y - h - 40 * scale} width={4 * scale} height={40 * scale} fill={color} />}
        {wins}
      </g>,
    );
    x += w + hash(i, seed + 7) * 10 * scale;
    i++;
  }
  return <g>{blds}</g>;
};
