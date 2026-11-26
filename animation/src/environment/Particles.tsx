import React from 'react';
import {hash, noise1} from '../lib/random';
import {C} from '../theme';

/** Glowing fireflies drifting on noise paths. */
export const Fireflies: React.FC<{
  frame: number;
  count?: number;
  area: {x: number; y: number; w: number; h: number};
  seed?: number;
  color?: string;
  opacity?: number;
  size?: number;
}> = ({frame, count = 30, area, seed = 1, color = '#fff2a0', opacity = 1, size = 1}) => (
  <g opacity={opacity}>
    {Array.from({length: count}).map((_, i) => {
      const t = frame / 60;
      const x = area.x + hash(i, seed) * area.w + noise1(t * 0.6 + i * 3.1, seed) * 90;
      const y = area.y + hash(i, seed + 1) * area.h + noise1(t * 0.5 + i * 1.7, seed + 4) * 70 - ((frame * 0.15 * hash(i, seed + 2)) % 120);
      const pulse = 0.35 + 0.65 * Math.max(0, Math.sin(frame / (10 + hash(i, seed + 3) * 18) + i * 2));
      const r = (2.5 + hash(i, seed + 5) * 2.5) * size;
      return (
        <g key={i} opacity={pulse}>
          <circle cx={x} cy={y} r={r * 6} fill={color} opacity={0.12} />
          <circle cx={x} cy={y} r={r * 2.6} fill={color} opacity={0.25} />
          <circle cx={x} cy={y} r={r} fill="#fffbe6" />
        </g>
      );
    })}
  </g>
);

/** Dust motes floating in a sunbeam. */
export const Motes: React.FC<{frame: number; count?: number; area: {x: number; y: number; w: number; h: number}; seed?: number; color?: string}> = ({
  frame,
  count = 50,
  area,
  seed = 2,
  color = '#fff6d8',
}) => (
  <g>
    {Array.from({length: count}).map((_, i) => {
      const x = area.x + ((hash(i, seed) * area.w + frame * (0.2 + hash(i, seed + 1) * 0.3)) % area.w);
      const y = area.y + ((hash(i, seed + 2) * area.h + noise1(frame / 80 + i, seed) * 40 + area.h) % area.h);
      return <circle key={i} cx={x} cy={y} r={1 + hash(i, seed + 3) * 2.2} fill={color} opacity={0.25 + 0.5 * hash(i, seed + 4)} />;
    })}
  </g>
);

const LeafShape: React.FC<{color: string; s: number}> = ({color, s}) => (
  <g transform={`scale(${s})`}>
    <path d="M0,-10 Q9,-4 0,12 Q-9,-4 0,-10 Z" fill={color} stroke={C.outline} strokeWidth={2.5} strokeLinejoin="round" />
    <path d="M0,-8 L0,10" stroke={C.outline} strokeWidth={1.4} opacity={0.6} />
  </g>
);

/** Tumbling leaves / petals falling with wind. */
export const FallingLeaves: React.FC<{
  frame: number;
  count?: number;
  colors: string[];
  area: {x: number; y: number; w: number; h: number};
  seed?: number;
  wind?: number;
  size?: number;
}> = ({frame, count = 24, colors, area, seed = 5, wind = 1, size = 1}) => (
  <g>
    {Array.from({length: count}).map((_, i) => {
      const speed = 1.2 + hash(i, seed) * 1.6;
      const life = area.h / speed;
      const t = (frame + hash(i, seed + 1) * life) % life;
      const y = area.y + t * speed;
      const x = area.x + hash(i, seed + 2) * area.w + t * 0.9 * wind + Math.sin(t / 14 + i) * 30;
      const r = Math.sin(t / 10 + i) * 70 + t * 2;
      const flip = Math.cos(t / 8 + i);
      return (
        <g key={i} transform={`translate(${x} ${y}) rotate(${r}) scale(${flip} 1)`}>
          <LeafShape color={colors[i % colors.length]} s={size * (0.9 + hash(i, seed + 3) * 0.6)} />
        </g>
      );
    })}
  </g>
);

export const Butterflies: React.FC<{frame: number; count?: number; area: {x: number; y: number; w: number; h: number}; seed?: number; colors?: string[]}> = ({
  frame,
  count = 3,
  area,
  seed = 9,
  colors = ['#f3b24a', '#e98ba8', '#8fc3e8'],
}) => (
  <g>
    {Array.from({length: count}).map((_, i) => {
      const t = frame / 40;
      const x = area.x + hash(i, seed) * area.w + noise1(t + i * 5, seed) * 200 + frame * 0.6;
      const y = area.y + hash(i, seed + 1) * area.h + noise1(t * 1.3 + i * 7, seed + 2) * 80;
      const flap = Math.abs(Math.sin(frame / 2.2 + i));
      const c = colors[i % colors.length];
      return (
        <g key={i} transform={`translate(${x} ${y})`}>
          <g transform={`scale(${0.3 + flap * 0.7} 1)`}>
            <path d="M0,0 Q-18,-20 -22,-4 Q-20,8 0,2 Z M0,0 Q18,-20 22,-4 Q20,8 0,2 Z" fill={c} stroke={C.outline} strokeWidth={2.5} strokeLinejoin="round" />
          </g>
          <line x1={0} y1={-6} x2={0} y2={6} stroke={C.outline} strokeWidth={3} strokeLinecap="round" />
        </g>
      );
    })}
  </g>
);

export const Birds: React.FC<{frame: number; count?: number; x: number; y: number; speed?: number; color?: string; scale?: number}> = ({
  frame,
  count = 5,
  x,
  y,
  speed = 2,
  color = '#2a2530',
  scale = 1,
}) => (
  <g transform={`translate(${x + frame * speed} ${y + Math.sin(frame / 50) * 10}) scale(${scale})`}>
    {Array.from({length: count}).map((_, i) => {
      const bx = -i * 46 + (i % 2) * 12;
      const by = i * 18 - (i % 2) * 10 + noise1(frame / 30 + i, 4) * 6;
      const f = Math.sin(frame / 4 + i * 1.3) * 10;
      return <path key={i} d={`M${bx - 16},${by - f} Q${bx - 6},${by - 4} ${bx},${by + 2} Q${bx + 6},${by - 4} ${bx + 16},${by - f}`} fill="none" stroke={color} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" />;
    })}
  </g>
);
