import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {Character} from './characters/Character';
import {Age} from './characters/ages';
import {POSES, breathe, walk} from './characters/pose';
import {EXPR} from './characters/expressions';
import {C} from './theme';

const AGES_ORDER: Age[] = ['baby', 'child', 'teen', 'adult', 'elder'];

/** Model sheet: every life stage side by side, plus pose/expression checks. Used to keep the design consistent. */
export const CharacterSheet: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{background: '#efe6d2'}}>
      <svg width={1920} height={1080} viewBox="0 0 1920 1080">
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M40 0 L0 0 0 40" fill="none" stroke="#d9ceb6" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={1920} height={1080} fill="url(#grid)" />
        <line x1={0} y1={560} x2={1920} y2={560} stroke={C.outline} strokeWidth={2} opacity={0.3} />
        <line x1={0} y1={1010} x2={1920} y2={1010} stroke={C.outline} strokeWidth={2} opacity={0.3} />
        {AGES_ORDER.map((age, i) => (
          <g key={age}>
            <Character
              age={age}
              x={220 + i * 370}
              y={560}
              frame={frame}
              seed={i + 1}
              pose={breathe(age === 'baby' ? POSES.stand : POSES.relaxed, frame + i * 10)}
              expr={EXPR.happy}
              headphones={age === 'teen'}
            />
            <text x={220 + i * 370} y={600} textAnchor="middle" fontFamily="sans-serif" fontSize={26} fill={C.outline} opacity={0.6}>
              {age.toUpperCase()}
            </text>
          </g>
        ))}
        {/* poses / expressions row (adult) */}
        {[
          {p: walk(frame / 30, 'adult'), e: EXPR.neutral, f: 1 as const},
          {p: POSES.wave, e: EXPR.joy, f: 1 as const},
          {p: POSES.kneel, e: EXPR.determined, f: 1 as const},
          {p: POSES.lookUp, e: EXPR.wonder, f: -1 as const},
          {p: POSES.sitGround, e: EXPR.tired, f: 1 as const},
          {p: POSES.hipsHands, e: EXPR.surprised, f: -1 as const},
          {p: walk(frame / 40, 'child'), e: EXPR.laugh, f: 1 as const, age: 'child' as Age},
        ].map((it, i) => (
          <Character key={i} age={it.age ?? 'adult'} x={150 + i * 270} y={1010} scale={0.85} frame={frame} seed={20 + i} pose={it.p} expr={it.e} facing={it.f} />
        ))}
      </svg>
    </AbsoluteFill>
  );
};
