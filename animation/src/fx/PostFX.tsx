import React from 'react';
import {AbsoluteFill} from 'remotion';

/** Soft vignette to focus the eye. */
export const Vignette: React.FC<{strength?: number; color?: string}> = ({strength = 0.55, color = '0,0,0'}) => (
  <AbsoluteFill
    style={{
      pointerEvents: 'none',
      background: `radial-gradient(ellipse at 50% 48%, rgba(${color},0) 45%, rgba(${color},${strength}) 100%)`,
    }}
  />
);

/** Animated film grain (seeded per frame, deterministic). */
export const Grain: React.FC<{frame: number; opacity?: number}> = ({frame, opacity = 0.07}) => (
  <AbsoluteFill style={{pointerEvents: 'none', opacity, mixBlendMode: 'overlay'}}>
    <svg width={1920} height={1080}>
      <filter id="grainF">
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={frame % 12} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width={1920} height={1080} filter="url(#grainF)" />
    </svg>
  </AbsoluteFill>
);

/** Colour grade wash (e.g. warm sunset, cool night). */
export const Grade: React.FC<{color: string; opacity: number; blend?: React.CSSProperties['mixBlendMode']}> = ({
  color,
  opacity,
  blend = 'soft-light',
}) => <AbsoluteFill style={{pointerEvents: 'none', background: color, opacity, mixBlendMode: blend}} />;

/** Volumetric light shafts radiating from a screen-space point. */
export const LightRays: React.FC<{x: number; y: number; frame: number; color?: string; opacity?: number; count?: number; spread?: number; angle?: number}> = ({
  x,
  y,
  frame,
  color = '#fff1c4',
  opacity = 0.18,
  count = 7,
  spread = 70,
  angle = 115,
}) => (
  <AbsoluteFill style={{pointerEvents: 'none', mixBlendMode: 'screen'}}>
    <svg width={1920} height={1080}>
      <defs>
        <linearGradient id="rayG" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={color} stopOpacity={1} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </linearGradient>
        <filter id="rayBlur">
          <feGaussianBlur stdDeviation="18" />
        </filter>
      </defs>
      <g filter="url(#rayBlur)">
        {Array.from({length: count}).map((_, i) => {
          const a = angle - spread / 2 + (i / Math.max(1, count - 1)) * spread + Math.sin(frame / 60 + i) * 2;
          const w = 3 + (i % 3) * 2.5;
          const op = opacity * (0.55 + 0.45 * Math.sin(frame / 40 + i * 1.7));
          return (
            <polygon
              key={i}
              points={`0,0 2200,${-w * 18} 2200,${w * 18}`}
              fill="url(#rayG)"
              opacity={op}
              transform={`translate(${x} ${y}) rotate(${a})`}
            />
          );
        })}
      </g>
    </svg>
  </AbsoluteFill>
);

/** Cinematic letterbox bars (2.39:1 when amount = 1). */
export const Letterbox: React.FC<{amount?: number}> = ({amount = 1}) => {
  const bar = ((1080 - 1920 / 2.39) / 2) * amount;
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      <div style={{position: 'absolute', left: 0, right: 0, top: 0, height: bar, background: '#060507'}} />
      <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: bar, background: '#060507'}} />
    </AbsoluteFill>
  );
};

export const Fade: React.FC<{opacity: number; color?: string}> = ({opacity, color = '#060507'}) => (
  <AbsoluteFill style={{pointerEvents: 'none', background: color, opacity}} />
);

/** Lower-third / title typography for chapter cards. */
export const Caption: React.FC<{text: string; sub?: string; opacity: number; y?: number; size?: number}> = ({text, sub, opacity, y = 0.5, size = 92}) => (
  <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', pointerEvents: 'none'}}>
    <div style={{position: 'absolute', top: `${y * 100}%`, transform: `translateY(-50%) translateY(${(1 - opacity) * 14}px)`, textAlign: 'center', opacity}}>
      <div
        style={{
          fontFamily: 'Georgia, "Times New Roman", serif',
          fontSize: size,
          color: '#fbf3df',
          letterSpacing: 4,
          textShadow: '0 4px 30px rgba(0,0,0,0.55)',
        }}
      >
        {text}
      </div>
      {sub && (
        <div
          style={{
            marginTop: 14,
            fontFamily: 'Helvetica, Arial, sans-serif',
            fontSize: size * 0.28,
            color: '#fbf3df',
            letterSpacing: 10,
            textTransform: 'uppercase',
            opacity: 0.85,
            textShadow: '0 2px 18px rgba(0,0,0,0.6)',
          }}
        >
          {sub}
        </div>
      )}
    </div>
  </AbsoluteFill>
);
