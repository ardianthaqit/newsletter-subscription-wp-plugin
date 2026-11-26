import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {Camera} from '../camera/Camera';
import {ease, track, trackObj, tween} from '../lib/anim';
import {Character} from '../characters/Character';
import {POSES, breathe, mixPose, walk} from '../characters/pose';
import {EXPR, mixExpr} from '../characters/expressions';
import {WateringCan} from '../environment/Props';
import {Grade, LightRays, Vignette} from '../fx/PostFX';
import {HillBackground, HillForeground, HillGround, TREE_X, hillY} from './HillSet';
import {SUNSET} from './looks';

export const TEEN_LEN = 270;

/** Summer sunset: the teenager climbs the hill every evening to water the sapling. */
export const Scene04Teen: React.FC = () => {
  const f = useCurrentFrame();
  const look = SUNSET;
  const stopX = TREE_X + 150;
  const tx = track(f, [
    {f: 0, v: 860},
    {f: 120, v: stopX, ease: ease.out},
  ]);
  const walking = tween(f, 100, 124, 1, 0);
  const pour = tween(f, 128, 146, 0, 1) * tween(f, 196, 212, 1, 0);
  let pose = mixPose(breathe(POSES.relaxed, f), walk((f / 30) * 1.0, 'teen'), walking);
  pose = {
    ...pose,
    armNearS: pose.armNearS + pour * 52,
    armNearE: pose.armNearE - pour * 6,
    lean: pose.lean + pour * 8,
    headTilt: pose.headTilt + pour * 10 - tween(f, 215, 245, 0, 12),
    headTurn: 0.55 - tween(f, 215, 245, 0, 0.9),
  };
  const expr =
    f < 125 ? mixExpr(EXPR.neutral, EXPR.happy, tween(f, 90, 120, 0, 1)) : f < 210 ? EXPR.content : mixExpr(EXPR.content, EXPR.wonder, tween(f, 215, 240, 0, 1));

  const cam =
    f < 205
      ? trackObj(f, [
          {f: 0, v: {x: 520, y: 40, zoom: 1.35, rot: 0.6}},
          {f: 125, v: {x: 200, y: 60, zoom: 1.45, rot: 0}, ease: ease.camera},
          {f: 205, v: {x: 170, y: 80, zoom: 1.6, rot: 0}},
        ])
      : trackObj(f, [
          // cut: low-angle wide silhouette against the sunset
          {f: 205, v: {x: 60, y: 60, zoom: 0.95, rot: -1}},
          {f: 270, v: {x: 20, y: 30, zoom: 0.9, rot: -0.6}, ease: ease.camera},
        ]);

  return (
    <AbsoluteFill>
      <Camera cam={cam} frame={f}>
        <HillBackground frame={f} look={look} />
        <HillGround frame={f} look={look} growth={0.34}>
          <Character
            age="teen"
            x={tx}
            y={hillY(tx)}
            facing={-1}
            frame={f}
            seed={7}
            pose={pose}
            expr={expr}
            headphones
            light={-1}
            tint="#ff9a7a"
            tintAmount={0.3}
            rim="#ffd08a"
            rimAmount={0.95}
            look={{x: f < 215 ? 0.4 : -0.6, y: f < 215 ? 0.5 : -0.1}}
            hold={(h) => {
              const tilt = -pour * 38;
              const rad = (tilt * Math.PI) / 180;
              const spout = {x: h.x + 80 * Math.cos(rad) + 5 * Math.sin(rad), y: h.y + 80 * Math.sin(rad) - 5 * Math.cos(rad)};
              return (
                <g>
                  <WateringCan hand={h} tilt={tilt} />
                  {pour > 0.6 &&
                    Array.from({length: 14}).map((_, i) => {
                      const t = ((f * 0.9 + i * 3.7) % 14) / 14;
                      const px = spout.x + t * 30;
                      const py = spout.y + t * t * 150;
                      return <ellipse key={i} cx={px} cy={py} rx={3} ry={6} fill="#bfe6ff" opacity={0.85 * (1 - t * 0.6)} />;
                    })}
                </g>
              );
            }}
          />
        </HillGround>
        <HillForeground frame={f} look={look} />
      </Camera>
      <LightRays x={480} y={700} frame={f} color="#ffc58a" opacity={0.22} angle={-20} spread={80} count={8} />
      <Grade color="#ff7a4a" opacity={0.22} />
      <Vignette strength={0.55} color="30,5,20" />
    </AbsoluteFill>
  );
};
