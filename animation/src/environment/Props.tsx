import React from 'react';
import {C} from '../theme';
import {Hand} from '../characters/Character';

export const Bench: React.FC<{x: number; y: number; scale?: number; color?: string; shade?: string}> = ({
  x,
  y,
  scale = 1,
  color = '#9a6b45',
  shade = '#6d4a31',
}) => {
  const o = 5;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx={0} cy={4} rx={190} ry={12} fill="#000" opacity={0.18} />
      {[-130, 130].map((lx) => (
        <g key={lx}>
          <rect x={lx - 9} y={-96} width={18} height={96} fill={C.outline} rx={4} />
          <rect x={lx - 5} y={-92} width={10} height={90} fill="#3b3b40" rx={3} />
        </g>
      ))}
      {/* backrest */}
      {[-190, -160].map((by, i) => (
        <rect key={i} x={-175} y={by} width={350} height={22} rx={6} fill={i ? shade : color} stroke={C.outline} strokeWidth={o} />
      ))}
      {[-120, 120].map((lx) => (
        <rect key={lx} x={lx - 6} y={-196} width={12} height={110} fill="#3b3b40" stroke={C.outline} strokeWidth={4} rx={3} />
      ))}
      {/* seat */}
      <rect x={-180} y={-104} width={360} height={24} rx={7} fill={color} stroke={C.outline} strokeWidth={o} />
      <rect x={-176} y={-90} width={352} height={8} fill={shade} />
    </g>
  );
};

export const WateringCan: React.FC<{hand: Hand; tilt?: number}> = ({hand, tilt = 0}) => (
  <g transform={`translate(${hand.x} ${hand.y}) rotate(${tilt})`}>
    <path d="M28,22 L74,-8 L80,0 L36,30 Z" fill="#7aa6b8" stroke={C.outline} strokeWidth={4} strokeLinejoin="round" />
    <ellipse cx={78} cy={-5} rx={8} ry={11} fill="#5e8899" stroke={C.outline} strokeWidth={4} transform="rotate(-35 78 -5)" />
    <rect x={-34} y={8} width={70} height={56} rx={12} fill="#7aa6b8" stroke={C.outline} strokeWidth={4.5} />
    <rect x={-34} y={44} width={70} height={20} rx={8} fill="#5e8899" />
    <path d="M-28,10 Q0,-26 26,10" fill="none" stroke={C.outline} strokeWidth={12} strokeLinecap="round" />
    <path d="M-28,10 Q0,-26 26,10" fill="none" stroke="#5e8899" strokeWidth={6} strokeLinecap="round" />
  </g>
);

export const Cane: React.FC<{hand: Hand; groundY: number}> = ({hand, groundY}) => {
  const len = Math.max(10, groundY - hand.y);
  return (
    <g>
      <path d={`M${hand.x},${hand.y} L${hand.x + 6},${hand.y + len}`} stroke={C.outline} strokeWidth={13} strokeLinecap="round" />
      <path d={`M${hand.x},${hand.y} L${hand.x + 6},${hand.y + len}`} stroke="#8a5a3a" strokeWidth={7} strokeLinecap="round" />
      <path d={`M${hand.x - 2},${hand.y + 2} q-4,-22 -24,-14`} fill="none" stroke={C.outline} strokeWidth={13} strokeLinecap="round" />
      <path d={`M${hand.x - 2},${hand.y + 2} q-4,-22 -24,-14`} fill="none" stroke="#8a5a3a" strokeWidth={7} strokeLinecap="round" />
    </g>
  );
};

export const Seed: React.FC<{x: number; y: number; s?: number; glow?: number}> = ({x, y, s = 1, glow = 0}) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    {glow > 0 && <circle r={26} fill="#fff2a0" opacity={0.35 * glow} />}
    <ellipse rx={9} ry={12} fill="#a0703f" stroke={C.outline} strokeWidth={3.5} />
    <path d="M-3,-7 Q-6,0 -2,7" fill="none" stroke="#7b5230" strokeWidth={2.5} strokeLinecap="round" />
  </g>
);

export const Lamppost: React.FC<{x: number; y: number; on?: number; scale?: number}> = ({x, y, on = 1, scale = 1}) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <rect x={-7} y={-420} width={14} height={420} fill="#2f3036" stroke={C.outline} strokeWidth={4} />
    <path d="M0,-420 q0,-40 44,-40" fill="none" stroke={C.outline} strokeWidth={12} />
    <path d="M0,-420 q0,-40 44,-40" fill="none" stroke="#2f3036" strokeWidth={6} />
    <circle cx={50} cy={-440} r={90 * on} fill="#ffd98a" opacity={0.18 * on} />
    <path d="M30,-462 L70,-462 L62,-432 L38,-432 Z" fill={on > 0.2 ? '#ffe7a8' : '#666'} stroke={C.outline} strokeWidth={4} strokeLinejoin="round" />
  </g>
);
