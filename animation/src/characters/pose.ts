import {Age} from './ages';

/**
 * Joint angles in degrees. 0 = limb hanging straight down.
 * Positive = swung forward (toward where the character faces).
 */
export type Pose = {
  lean: number; // torso lean forward
  headTilt: number; // head pitch/roll
  headTurn: number; // -1 (away) .. 1 (towards facing dir, 3/4 view)
  armNearS: number; armNearE: number;
  armFarS: number; armFarE: number;
  legNearH: number; legNearK: number;
  legFarH: number; legFarK: number;
  drop: number; // hip lowered (px, positive = down)
  bob: number; // extra vertical bob
  squash: number; // torso squash (breathing / anticipation), 0 = none
};

export const base: Pose = {
  lean: 0, headTilt: 0, headTurn: 0.55,
  armNearS: 6, armNearE: 10, armFarS: -6, armFarE: 10,
  legNearH: 2, legNearK: 0, legFarH: -2, legFarK: 0,
  drop: 0, bob: 0, squash: 0,
};

export const pose = (p: Partial<Pose>): Pose => ({...base, ...p});

export const POSES = {
  stand: pose({}),
  relaxed: pose({armNearS: 3, armNearE: 6, armFarS: -3, armFarE: 6, headTilt: -2}),
  lookUp: pose({headTilt: -16, lean: -4, armNearS: 4, armFarS: -4}),
  wave: pose({armNearS: 150, armNearE: 30, headTilt: -4}),
  reachUp: pose({armNearS: 160, armNearE: 10, armFarS: 140, armFarE: 15, headTilt: -18, lean: -4}),
  hipsHands: pose({armNearS: 25, armNearE: -100, armFarS: -25, armFarE: -100}),
  kneel: pose({
    lean: 16, headTilt: 12, legNearH: 82, legNearK: 88, legFarH: -6, legFarK: 86,
    armNearS: 18, armNearE: 34, armFarS: 8, armFarE: 36,
  }),
  sitBench: pose({
    legNearH: 88, legNearK: 88, legFarH: 82, legFarK: 84, lean: -2,
    armNearS: 30, armNearE: 40, armFarS: 20, armFarE: 40,
  }),
  sitGround: pose({
    legNearH: 120, legNearK: 72, legFarH: 95, legFarK: 12, lean: -10,
    armNearS: 62, armNearE: 30, armFarS: -38, armFarE: -4,
  }),
  babySit: pose({
    legNearH: 85, legNearK: 10, legFarH: 80, legFarK: 15, lean: -6, headTurn: 0.4,
    armNearS: 30, armNearE: 20, armFarS: 20, armFarE: 20,
  }),
};

/** Natural walk cycle. phase in cycles (1.0 = two steps). */
export const walk = (phase: number, age: Age, intensity = 1): Pose => {
  const a = phase * Math.PI * 2;
  const s = Math.sin(a);
  const c = Math.cos(a);
  const stride = (age === 'elder' ? 16 : age === 'child' ? 26 : 24) * intensity;
  const arm = (age === 'elder' ? 8 : 22) * intensity;
  // knee bends during the swing (passing) phase of each leg
  const kneeNear = Math.max(0, Math.sin(a + 1.2)) * 38 * intensity + 4;
  const kneeFar = Math.max(0, Math.sin(a + Math.PI + 1.2)) * 38 * intensity + 4;
  return pose({
    lean: (age === 'elder' ? 4 : 5) * intensity,
    headTilt: -2 + Math.sin(a * 2 + 0.6) * 1.5,
    legNearH: s * stride,
    legNearK: kneeNear,
    legFarH: -s * stride,
    legFarK: kneeFar,
    armNearS: -s * arm + 4,
    armNearE: 14 + Math.max(0, -s) * 16,
    armFarS: s * arm - 4,
    armFarE: 14 + Math.max(0, s) * 16,
    bob: -Math.abs(c) * 7 * intensity,
    drop: 2,
    squash: Math.abs(c) * 0.012,
  });
};

/** Idle breathing overlay (adds to a pose). */
export const breathe = (p: Pose, frame: number, rate = 1): Pose => {
  const b = Math.sin((frame / 30) * Math.PI * 0.55 * rate);
  return {
    ...p,
    squash: p.squash + b * 0.012,
    headTilt: p.headTilt + b * 0.8,
    armNearS: p.armNearS + b * 1.2,
    armFarS: p.armFarS - b * 1.2,
  };
};

export const mixPose = (a: Pose, b: Pose, t: number): Pose => {
  const out = {} as Pose;
  (Object.keys(a) as (keyof Pose)[]).forEach((k) => {
    out[k] = a[k] + (b[k] - a[k]) * t;
  });
  return out;
};
