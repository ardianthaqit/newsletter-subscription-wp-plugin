import React from 'react';
import {AbsoluteFill, Sequence, useCurrentFrame} from 'remotion';
import {tween} from './lib/anim';
import {Fade, Grain, Letterbox} from './fx/PostFX';
import {PROLOGUE_LEN, Scene01Prologue} from './scenes/Scene01Prologue';
import {BABY_LEN, Scene02Baby} from './scenes/Scene02Baby';
import {CHILD_LEN, Scene03Child} from './scenes/Scene03Child';
import {Scene04Teen, TEEN_LEN} from './scenes/Scene04Teen';
import {ADULT_LEN, Scene05Adult} from './scenes/Scene05Adult';
import {ELDER_LEN, Scene06Elder} from './scenes/Scene06Elder';

const XF = 18; // cross-dissolve length

const SCENES: {C: React.FC; len: number}[] = [
  {C: Scene01Prologue, len: PROLOGUE_LEN},
  {C: Scene02Baby, len: BABY_LEN},
  {C: Scene03Child, len: CHILD_LEN},
  {C: Scene04Teen, len: TEEN_LEN},
  {C: Scene05Adult, len: ADULT_LEN},
  {C: Scene06Elder, len: ELDER_LEN},
];

/** Scene start frames on the episode timeline (handy for previews). */
export const SCENE_STARTS = SCENES.map((_, i) => SCENES.slice(0, i).reduce((a, s) => a + s.len - XF, 0));

export const EPISODE_LEN = SCENES.reduce((a, s) => a + s.len, 0) - XF * (SCENES.length - 1);

const Dissolve: React.FC<{children: React.ReactNode; first: boolean}> = ({children, first}) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{opacity: first ? 1 : tween(f, 0, XF, 0, 1)}}>{children}</AbsoluteFill>;
};

export const Episode01: React.FC = () => {
  const f = useCurrentFrame();
  let start = 0;
  return (
    <AbsoluteFill style={{background: '#060507'}}>
      {SCENES.map(({C, len}, i) => {
        const from = start;
        start += len - XF;
        return (
          <Sequence key={i} from={from} durationInFrames={len}>
            <Dissolve first={i === 0}>
              <C />
            </Dissolve>
          </Sequence>
        );
      })}
      <Grain frame={f} opacity={0.06} />
      <Letterbox amount={1} />
      <Fade opacity={Math.max(tween(f, 0, 24, 1, 0), tween(f, EPISODE_LEN - 30, EPISODE_LEN, 0, 1))} />
    </AbsoluteFill>
  );
};
