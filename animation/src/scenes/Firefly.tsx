import React from 'react';

/** The story's guiding spark — a single hero firefly. */
export const HeroFirefly: React.FC<{x: number; y: number; frame: number; s?: number; intensity?: number}> = ({x, y, frame, s = 1, intensity = 1}) => {
  const pulse = 0.75 + 0.25 * Math.sin(frame / 5);
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity={intensity}>
      <circle r={60 * pulse} fill="#fff2a0" opacity={0.12} />
      <circle r={26 * pulse} fill="#fff2a0" opacity={0.3} />
      <circle r={9} fill="#fffbe0" />
      <ellipse cx={-6} cy={-7} rx={7} ry={4} fill="#ffffff" opacity={0.6} transform={`rotate(${Math.sin(frame) * 30} -6 -7)`} />
      <ellipse cx={6} cy={-7} rx={7} ry={4} fill="#ffffff" opacity={0.6} transform={`rotate(${-Math.sin(frame) * 30} 6 -7)`} />
    </g>
  );
};
