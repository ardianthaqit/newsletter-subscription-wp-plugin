import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {Camera, Layer} from '../camera/Camera';
import {ease, lerp, track, trackObj, tween} from '../lib/anim';
import {Character, hipHeight} from '../characters/Character';
import {POSES, breathe, mixPose, walk} from '../characters/pose';
import {EXPR, mixExpr} from '../characters/expressions';
import {Fireflies} from '../environment/Particles';
import {Bench, Cane} from '../environment/Props';
import {Caption, Grade, LightRays, Vignette} from '../fx/PostFX';
import {HillBackground, HillForeground, HillGround, TREE_X, hillY} from './HillSet';
import {GOLDEN} from './looks';

export const ELDER_LEN = 390;

const BENCH_X = TREE_X - 230;
const SEAT = 92;

/** Golden dusk: the elder walks up to the great tree, sits on the bench, and the fireflies return. */
export const Scene06Elder: React.FC = () => {
  const f = useCurrentFrame();
  const look = GOLDEN;
  const ex = track(f, [
    {f: 0, v: -900},
    {f: 170, v: BENCH_X - 20, ease: ease.out},
  ]);
  const walking = tween(f, 150, 175, 1, 0);
  const sit = tween(f, 178, 214, 0, 1, ease.inOut);
  let pose = mixPose(breathe(POSES.relaxed, f, 0.7), walk((f / 30) * 0.8, 'elder', 0.85), walking);
  pose = mixPose(pose, POSES.sitBench, sit);
  const lookUp = tween(f, 240, 275, 0, 1);
  pose = {...pose, headTilt: pose.headTilt - lookUp * 20, lean: pose.lean - lookUp * 6, armNearS: pose.armNearS + (1 - sit) * 22};
  const standHip = hipHeight('elder', pose);
  const seat = sit > 0 ? lerp(standHip, SEAT, sit) : undefined;
  const expr = f < 175 ? EXPR.content : f < 240 ? mixExpr(EXPR.tired, EXPR.content, tween(f, 205, 235, 0, 1)) : mixExpr(EXPR.wonder, EXPR.content, tween(f, 300, 330, 0, 1));
  const fireflies = tween(f, 230, 300, 0, 1);

  const cam =
    f < 228
      ? trackObj(f, [
          {f: 0, v: {x: -620, y: -60, zoom: 1.2, rot: 0}},
          {f: 175, v: {x: -170, y: -20, zoom: 1.25, rot: 0}, ease: ease.camera},
          {f: 228, v: {x: -160, y: 0, zoom: 1.32, rot: 0}},
        ])
      : f < 310
        ? trackObj(f, [
            // cut: close-up on the face, fireflies drifting past
            {f: 228, v: {x: -150, y: 25, zoom: 2.6, rot: -0.6}},
            {f: 310, v: {x: -140, y: -5, zoom: 2.8, rot: -0.2}},
          ])
        : trackObj(f, [
            // final crane-out: tiny figure beneath the great tree
            {f: 310, v: {x: -40, y: -160, zoom: 1.5, rot: 0}},
            {f: 390, v: {x: 40, y: -120, zoom: 0.82, rot: 0}, ease: ease.camera},
          ]);

  return (
    <AbsoluteFill>
      <Camera cam={cam} frame={f}>
        <HillBackground frame={f} look={look} />
        <HillGround frame={f} look={look} growth={1} wind={0.7} behindTree={<Bench x={BENCH_X} y={hillY(BENCH_X) + 8} scale={0.9} />}>
          <Character
            age="elder"
            x={ex}
            y={hillY(ex)}
            seat={seat}
            frame={f}
            seed={11}
            pose={pose}
            expr={expr}
            light={1}
            tint="#ffb680"
            tintAmount={0.28}
            rim="#ffd9a0"
            rimAmount={0.85}
            look={{x: 0.3, y: lookUp > 0.5 ? -1 : 0.1}}
            hold={(h) => (sit < 0.5 ? <Cane hand={h} groundY={0} /> : null)}
          />
          <Fireflies frame={f} count={46} area={{x: -700, y: -600, w: 1400, h: 760}} seed={4} opacity={fireflies} />
        </HillGround>
        <Layer depth={0.75}>
          <Fireflies frame={f + 50} count={10} area={{x: -1100, y: -500, w: 2000, h: 900}} seed={8} opacity={fireflies} size={1.8} />
        </Layer>
        <HillForeground frame={f} look={look} wind={0.7} />
      </Camera>
      <LightRays x={1700} y={600} frame={f} color="#ffc98a" opacity={0.2} angle={190} spread={60} count={8} />
      <Grade color="#ff9a5a" opacity={0.2} />
      <Vignette strength={0.55} color="20,8,20" />
      <Caption text="Some things grow with us." opacity={tween(f, 320, 345, 0, 1)} y={0.3} size={70} />
    </AbsoluteFill>
  );
};
