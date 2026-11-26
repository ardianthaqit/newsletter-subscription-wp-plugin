import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {Camera, Layer} from '../camera/Camera';
import {ease, lerp, track, trackObj, tween} from '../lib/anim';
import {Character} from '../characters/Character';
import {POSES, breathe, mixPose, walk} from '../characters/pose';
import {EXPR, mixExpr} from '../characters/expressions';
import {Butterflies, FallingLeaves} from '../environment/Particles';
import {Flowers} from '../environment/Foliage';
import {Seed} from '../environment/Props';
import {Grade, LightRays, Vignette} from '../fx/PostFX';
import {HillBackground, HillForeground, HillGround, TREE_X, hillY} from './HillSet';
import {HeroFirefly} from './Firefly';
import {SPRING} from './looks';

export const CHILD_LEN = 300;

/** Spring: the child follows the firefly to the hilltop, finds a glowing seed and plants it. */
export const Scene03Child: React.FC = () => {
  const f = useCurrentFrame();
  const look = SPRING;

  // ── blocking ──
  const stopX = TREE_X - 92;
  const cx = track(f, [
    {f: 0, v: -760},
    {f: 112, v: stopX, ease: ease.out},
  ]);
  const walking = tween(f, 96, 118, 1, 0);
  const kneel = tween(f, 138, 160, 0, 1, ease.back);
  const walkPhase = (f / 30) * 1.15;
  let pose = mixPose(breathe(POSES.relaxed, f), walk(walkPhase, 'child'), walking);
  pose = mixPose(pose, POSES.kneel, kneel);
  // digging / patting gestures while kneeling
  const dig = f > 165 && f < 205 ? Math.sin((f - 165) / 3.2) : 0;
  const pat = f > 228 && f < 262 ? Math.abs(Math.sin((f - 228) / 2.6)) : 0;
  pose = {
    ...pose,
    armNearS: pose.armNearS + dig * 14 - pat * 18,
    armNearE: pose.armNearE + dig * 10,
    armFarS: pose.armFarS - dig * 10 - pat * 14,
    headTilt: pose.headTilt + tween(f, 255, 275, 0, -14),
    lean: pose.lean - tween(f, 255, 275, 0, 10),
  };
  const expr =
    f < 110
      ? mixExpr(EXPR.happy, EXPR.curious, tween(f, 80, 110, 0, 1))
      : f < 160
        ? EXPR.wonder
        : f < 250
          ? mixExpr(EXPR.determined, EXPR.happy, tween(f, 205, 225, 0, 1))
          : mixExpr(EXPR.surprised, EXPR.joy, tween(f, 258, 272, 0, 1));
  const growth = tween(f, 248, 266, 0, 0.11, ease.back);

  // the firefly leads, then sinks into the soil as a seed
  const ffx = track(f, [
    {f: 0, v: -420},
    {f: 100, v: TREE_X - 10, ease: ease.inOut},
  ]);
  const ffy = track(f, [
    {f: 0, v: 40},
    {f: 60, v: 70},
    {f: 100, v: hillY(TREE_X) - 60},
    {f: 150, v: hillY(TREE_X) - 24},
  ]) + Math.sin(f / 9) * 10 * tween(f, 100, 150, 1, 0);
  const ffOn = tween(f, 150, 175, 1, 0);

  // ── camera: wide tracking → cut to medium on kneel → push in on the sprout ──
  const cam =
    f < 132
      ? trackObj(f, [
          {f: 0, v: {x: -380, y: 30, zoom: 1.05, rot: 0}},
          {f: 132, v: {x: -40, y: 40, zoom: 1.12, rot: 0}, ease: ease.camera},
        ])
      : f < 240
        ? trackObj(f, [
            {f: 132, v: {x: 30, y: 150, zoom: 1.9, rot: -0.6}},
            {f: 240, v: {x: 40, y: 165, zoom: 2.05, rot: -0.4}},
          ])
        : trackObj(f, [
            {f: 240, v: {x: 60, y: 215, zoom: 2.6, rot: 0.5}},
            {f: 272, v: {x: 50, y: 190, zoom: 2.3, rot: 0.2}, ease: ease.camera},
            {f: 300, v: {x: 30, y: 150, zoom: 1.85, rot: 0}, ease: ease.camera},
          ]);

  return (
    <AbsoluteFill>
      <Camera cam={cam} frame={f}>
        <HillBackground frame={f} look={look} />
        <Layer depth={3}>
          <Butterflies frame={f} area={{x: -1100, y: -50, w: 1400, h: 200}} count={3} />
        </Layer>
        <HillGround
          frame={f}
          look={look}
          growth={growth}
          behindTree={<Flowers frame={f} y={hillY(500) - 6} x0={260} x1={1300} colors={['#f6c4cf', '#ffffff', '#f3cf5b']} count={14} seed={4} />}
        >
          <Flowers frame={f} y={hillY(-900) - 4} x0={-1400} x1={-320} colors={['#f6c4cf', '#ffffff', '#c7a3e6']} count={16} seed={7} />
          {f > 150 && f < 250 && <ellipse cx={TREE_X} cy={hillY(TREE_X) + 2} rx={lerp(6, 34, tween(f, 165, 205, 0, 1))} ry={9} fill="#5b4532" stroke="#1d1a1f" strokeWidth={4} />}
          {f > 200 && f < 232 && <Seed x={TREE_X} y={lerp(hillY(TREE_X) - 40, hillY(TREE_X) - 4, tween(f, 205, 228, 0, 1, ease.in))} glow={1} />}
          <Character
            age="child"
            x={cx}
            y={hillY(cx)}
            frame={f}
            seed={5}
            pose={pose}
            expr={expr}
            look={{x: f < 110 ? 0.6 : 0.3, y: f < 110 ? -0.2 : 0.7}}
            light={1}
            rim="#fff6d6"
            rimAmount={0.6}
          />
          {ffOn > 0 && <HeroFirefly x={ffx} y={ffy} frame={f} s={0.6} intensity={ffOn} />}
          {f > 248 && (
            <g opacity={tween(f, 248, 256, 0, 1) * tween(f, 270, 300, 1, 0)}>
              {[0, 1, 2, 3, 4, 5].map((i) => {
                const a = (i / 6) * Math.PI * 2;
                const r = tween(f, 248, 290, 10, 70, ease.out);
                return <circle key={i} cx={TREE_X + Math.cos(a) * r} cy={hillY(TREE_X) - 30 + Math.sin(a) * r * 0.6} r={4} fill="#fff6b0" />;
              })}
            </g>
          )}
        </HillGround>
        <Layer depth={0.8}>
          <FallingLeaves frame={f} colors={['#f6c4cf', '#ffffff']} area={{x: -1400, y: -600, w: 1800, h: 1200}} count={14} wind={1.4} size={0.8} />
        </Layer>
        <HillForeground frame={f} look={look} />
      </Camera>
      <LightRays x={1700} y={80} frame={f} color="#fff6d6" opacity={0.14} angle={145} spread={40} count={6} />
      <Grade color="#ffe7b0" opacity={0.18} />
      <Vignette strength={0.38} />
    </AbsoluteFill>
  );
};
