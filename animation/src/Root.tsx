import React from 'react';
import {Composition} from 'remotion';
import {CharacterSheet} from './CharacterSheet';
import {EPISODE_LEN, Episode01} from './Episode01';
import {PROLOGUE_LEN, Scene01Prologue} from './scenes/Scene01Prologue';
import {BABY_LEN, Scene02Baby} from './scenes/Scene02Baby';
import {CHILD_LEN, Scene03Child} from './scenes/Scene03Child';
import {Scene04Teen, TEEN_LEN} from './scenes/Scene04Teen';
import {ADULT_LEN, Scene05Adult} from './scenes/Scene05Adult';
import {ELDER_LEN, Scene06Elder} from './scenes/Scene06Elder';

const V = {fps: 30, width: 1920, height: 1080};

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="Episode01" component={Episode01} durationInFrames={EPISODE_LEN} {...V} />
    <Composition id="CharacterSheet" component={CharacterSheet} durationInFrames={120} {...V} />
    <Composition id="S1-Prologue" component={Scene01Prologue} durationInFrames={PROLOGUE_LEN} {...V} />
    <Composition id="S2-Baby" component={Scene02Baby} durationInFrames={BABY_LEN} {...V} />
    <Composition id="S3-Child" component={Scene03Child} durationInFrames={CHILD_LEN} {...V} />
    <Composition id="S4-Teen" component={Scene04Teen} durationInFrames={TEEN_LEN} {...V} />
    <Composition id="S5-Adult" component={Scene05Adult} durationInFrames={ADULT_LEN} {...V} />
    <Composition id="S6-Elder" component={Scene06Elder} durationInFrames={ELDER_LEN} {...V} />
  </>
);
