import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {Camera, Layer} from '../camera/Camera';
import {ease, trackObj, tween} from '../lib/anim';
import {Birds} from '../environment/Particles';
import {Caption, LightRays, Vignette} from '../fx/PostFX';
import {HillBackground, HillForeground, HillGround} from './HillSet';
import {DAWN} from './looks';

export const PROLOGUE_LEN = 210;

/** Dawn over the valley: a crane-down reveal of the empty hill, then the title. */
export const Scene01Prologue: React.FC = () => {
  const f = useCurrentFrame();
  const cam = trackObj(f, [
    {f: 0, v: {x: 260, y: -620, zoom: 1.25, rot: -1.2}},
    {f: 150, v: {x: 60, y: -40, zoom: 1.0, rot: 0}, ease: ease.camera},
    {f: 210, v: {x: 40, y: -20, zoom: 1.04, rot: 0}},
  ]);
  const sunRise = tween(f, 0, 210, 70, -40, ease.out);
  const look = {...DAWN, sun: {...DAWN.sun!, y: DAWN.sun!.y + sunRise}};
  return (
    <AbsoluteFill>
      <Camera cam={cam} frame={f}>
        <HillBackground frame={f} look={look} />
        <Layer depth={9}>
          <Birds frame={f} x={-900} y={-260} speed={2.2} count={5} color="#3a2b45" scale={0.8} />
        </Layer>
        <HillGround frame={f} look={look} growth={0} />
        <HillForeground frame={f} look={look} />
      </Camera>
      <LightRays x={1180} y={560 + sunRise - cam.y * 0.0} frame={f} color="#ffd6a0" opacity={0.16} angle={200} spread={90} count={8} />
      <Vignette strength={0.5} />
      <Caption text="The Tree on the Hill" sub="Episode One · A Life in Five Seasons" opacity={tween(f, 70, 105, 0, 1) * tween(f, 175, 205, 1, 0)} y={0.36} />
    </AbsoluteFill>
  );
};
