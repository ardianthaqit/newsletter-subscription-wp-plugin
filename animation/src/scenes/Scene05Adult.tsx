import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {Camera, Layer} from '../camera/Camera';
import {ease, lerp, trackObj, tween} from '../lib/anim';
import {Character} from '../characters/Character';
import {POSES, breathe} from '../characters/pose';
import {EXPR, mixExpr} from '../characters/expressions';
import {FallingLeaves} from '../environment/Particles';
import {Grade, LightRays, Vignette} from '../fx/PostFX';
import {HillBackground, HillForeground, HillGround, TREE_X, hillY} from './HillSet';
import {AUTUMN} from './looks';
import {C} from '../theme';

export const ADULT_LEN = 270;

const HeroLeaf: React.FC<{x: number; y: number; r: number; s?: number}> = ({x, y, r, s = 1}) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path d="M0,-22 Q20,-8 0,26 Q-20,-8 0,-22 Z" fill="#e8913f" stroke={C.outline} strokeWidth={3.5} strokeLinejoin="round" />
    <path d="M0,-18 L0,30" stroke={C.outline} strokeWidth={2.5} strokeLinecap="round" />
    <path d="M0,0 L8,-8 M0,8 L-8,0" stroke="#b5602a" strokeWidth={2} strokeLinecap="round" />
  </g>
);

/** Autumn: a tired adult rests against the young tree; a falling leaf turns the day around. */
export const Scene05Adult: React.FC = () => {
  const f = useCurrentFrame();
  const look = AUTUMN;
  const ax = TREE_X - 70;
  const raise = tween(f, 138, 168, 0, 1, ease.back);
  const lookUp = tween(f, 212, 245, 0, 1);
  const base = breathe(POSES.sitGround, f, 0.8);
  const pose = {
    ...base,
    headTilt: lerp(14, 4, raise) - lookUp * 24,
    lean: base.lean + lerp(6, 0, raise) - lookUp * 4,
    armNearS: lerp(base.armNearS, 118, raise),
    armNearE: lerp(base.armNearE, 70, raise),
    headTurn: 0.5,
  };
  const expr =
    f < 150
      ? mixExpr(EXPR.tired, EXPR.sad, 0.4)
      : f < 200
        ? mixExpr(EXPR.surprised, EXPR.curious, tween(f, 160, 190, 0, 1))
        : mixExpr(EXPR.happy, EXPR.content, tween(f, 215, 240, 0, 1));

  const cam =
    f < 120
      ? trackObj(f, [
          {f: 0, v: {x: -260, y: -40, zoom: 1.0, rot: 0}},
          {f: 120, v: {x: -100, y: 20, zoom: 1.18, rot: 0}, ease: ease.camera},
        ])
      : f < 210
        ? trackObj(f, [
            {f: 120, v: {x: -40, y: 100, zoom: 2.4, rot: 0.8}},
            {f: 210, v: {x: -50, y: 80, zoom: 2.6, rot: 0.4}},
          ])
        : trackObj(f, [
            {f: 210, v: {x: -20, y: 40, zoom: 2.2, rot: 0}},
            {f: 270, v: {x: 60, y: -260, zoom: 1.45, rot: -1}, ease: ease.camera},
          ]);

  return (
    <AbsoluteFill>
      <Camera cam={cam} frame={f}>
        <HillBackground frame={f} look={look} />
        <HillGround frame={f} look={look} growth={0.66} wind={1.6}>
          <Character
            age="adult"
            x={ax}
            y={hillY(ax)}
            facing={-1}
            frame={f}
            seed={9}
            pose={pose}
            expr={expr}
            light={1}
            tint="#ffd2a0"
            tintAmount={0.18}
            rim="#fff0cc"
            rimAmount={0.55}
            look={{x: raise > 0.5 ? 0.6 : 0, y: lookUp > 0.5 ? -1 : raise > 0.5 ? -0.3 : 0.8}}
            hold={(h) => {
              // the leaf falls in hand-local space so it lands exactly in the open palm
              const t = tween(f, 110, 172, 0, 1, ease.inOut);
              const x = h.x + lerp(-90, 0, t) + Math.sin(t * 9) * 50 * (1 - t);
              const y = h.y + lerp(-520, -26, t);
              const r = lerp(-60, 15, t) + Math.sin(t * 12) * 40 * (1 - t);
              return f > 105 ? <HeroLeaf x={x} y={y} r={r} s={1.2} /> : null;
            }}
          />
        </HillGround>
        <Layer depth={0.9}>
          <FallingLeaves frame={f} colors={['#e8913f', '#d0623a', '#f2c25a']} area={{x: -1500, y: -900, w: 2200, h: 1500}} count={26} wind={1.6} />
        </Layer>
        <HillForeground frame={f} look={look} wind={1.6} />
      </Camera>
      <LightRays x={1600} y={260} frame={f} color="#ffe2b0" opacity={0.18} angle={155} spread={50} count={7} />
      <Grade color="#e8a060" opacity={0.2} />
      <Vignette strength={0.5} color="25,12,5" />
    </AbsoluteFill>
  );
};
