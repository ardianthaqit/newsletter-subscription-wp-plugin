import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {Camera, Layer} from '../camera/Camera';
import {ease, lerp, track, trackObj, tween} from '../lib/anim';
import {noise1} from '../lib/random';
import {Character} from '../characters/Character';
import {POSES, breathe} from '../characters/pose';
import {EXPR, mixExpr} from '../characters/expressions';
import {CribBack, CribFront, Mobile, NightLamp, NurseryWall} from '../environment/Nursery';
import {Motes} from '../environment/Particles';
import {Grade, LightRays, Vignette} from '../fx/PostFX';
import {HeroFirefly} from './Firefly';

export const BABY_LEN = 240;

const BX = -120;
const BY = 212;
const BS = 1.6;

/** Night nursery: a firefly drifts through the moonlit window and lands on the baby's fingertip. */
export const Scene02Baby: React.FC = () => {
  const f = useCurrentFrame();
  const cam = trackObj(f, [
    {f: 0, v: {x: 430, y: -170, zoom: 1.55, rot: 0.8}},
    {f: 40, v: {x: 400, y: -150, zoom: 1.5, rot: 0.6}},
    {f: 130, v: {x: -40, y: 10, zoom: 1.3, rot: 0}, ease: ease.camera},
    {f: 175, v: {x: -60, y: 0, zoom: 1.4, rot: 0}},
    {f: 240, v: {x: -90, y: -40, zoom: 1.85, rot: -0.5}, ease: ease.camera},
  ]);

  const reach = tween(f, 128, 160, 0, 1, ease.back) * tween(f, 205, 232, 1, 0.35);
  const base = breathe(POSES.babySit, f, 1.4);
  const pose = {
    ...base,
    armNearS: lerp(base.armNearS, 168, reach),
    armNearE: lerp(base.armNearE, 12, reach),
    armFarS: lerp(base.armFarS, 135, reach),
    armFarE: lerp(base.armFarE, 30, reach),
    headTilt: lerp(-12, -20, reach) + Math.sin(f / 18) * 2,
    lean: base.lean + tween(f, 165, 180, 0, -4) + Math.sin(f / 7) * tween(f, 168, 205, 0, 1) * 2,
  };
  const expr =
    f < 95
      ? mixExpr(EXPR.curious, EXPR.wonder, tween(f, 60, 95, 0, 1))
      : f < 165
        ? mixExpr(EXPR.wonder, EXPR.surprised, tween(f, 150, 165, 0, 0.5))
        : mixExpr(EXPR.joy, EXPR.laugh, 0.5 + 0.5 * Math.sin(f / 4));

  // firefly path (world-ish → local hand), solved inside the hold callback
  const fly = tween(f, 25, 165, 0, 1, ease.inOut);
  const leave = tween(f, 200, 240, 0, 1, ease.in);
  const lookX = track(f, [
    {f: 0, v: 0.2},
    {f: 70, v: 1},
    {f: 140, v: 0.6},
    {f: 200, v: 0.4},
    {f: 240, v: 1},
  ]);

  return (
    <AbsoluteFill>
      <Camera cam={cam} frame={f}>
        <Layer depth={1.3}>
          <NurseryWall frame={f} />
        </Layer>
        <Layer depth={1.15}>
          <NightLamp x={-820} y={330} on={0.9 + 0.1 * Math.sin(f / 13)} />
        </Layer>
        <Layer depth={1}>
          <Mobile x={-60} y={-300} frame={f} />
          <g transform={`translate(${BX} 230)`}>
            <CribBack />
          </g>
          <Character
            age="baby"
            x={BX}
            y={BY}
            seat={4}
            scale={BS}
            frame={f}
            seed={3}
            pose={pose}
            expr={expr}
            look={{x: lookX, y: -0.6}}
            light={1}
            tint="#a8b4ff"
            tintAmount={0.22}
            rim="#d8e4ff"
            rimAmount={0.75}
            hold={(h) => {
              const toLocal = (wx: number, wy: number) => ({x: (wx - BX) / BS, y: (wy - BY) / BS});
              const start = toLocal(520, -220);
              const ctrl = toLocal(260, -520);
              const target = {x: h.x + 4, y: h.y - 16};
              let px: number;
              let py: number;
              if (f < 165) {
                const t = fly;
                px = (1 - t) * (1 - t) * start.x + 2 * (1 - t) * t * ctrl.x + t * t * target.x + noise1(f / 12, 2) * 24 * (1 - t);
                py = (1 - t) * (1 - t) * start.y + 2 * (1 - t) * t * ctrl.y + t * t * target.y + noise1(f / 10, 5) * 20 * (1 - t);
              } else {
                const away = toLocal(640, -300);
                px = lerp(target.x, away.x, leave) + Math.sin(f / 6) * 3;
                py = lerp(target.y - Math.sin(f / 9) * 3, away.y, leave);
              }
              return <HeroFirefly x={px} y={py} frame={f} s={0.7} intensity={f < 25 ? tween(f, 10, 25, 0, 1) : 1} />;
            }}
          />
        </Layer>
        <Layer depth={0.82}>
          <g transform={`translate(${BX} 372)`}>
            <CribFront />
          </g>
        </Layer>
        <Layer depth={1.2}>
          <Motes frame={f} area={{x: 100, y: -300, w: 700, h: 600}} color="#dfe8ff" />
        </Layer>
      </Camera>
      <LightRays x={1500} y={150} frame={f} color="#cdd9ff" opacity={0.12} angle={150} spread={30} count={5} />
      <Grade color="#283a8a" opacity={0.35} />
      <Vignette strength={0.6} color="5,6,20" />
    </AbsoluteFill>
  );
};
