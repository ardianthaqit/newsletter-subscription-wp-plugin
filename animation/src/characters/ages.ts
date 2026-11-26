/**
 * Proportion table for every life stage of the SAME character.
 * The head stays nearly constant (oversized, rounded) while body & limbs grow —
 * this is what keeps him recognisable from baby to elder.
 */
export type Age = 'baby' | 'child' | 'teen' | 'adult' | 'elder';

export type Proportions = {
  headR: number; // head radius
  headSquash: number; // vertical/horizontal ratio
  torsoH: number;
  torsoW: number;
  upperLeg: number;
  lowerLeg: number;
  upperArm: number;
  lowerArm: number;
  limbW: number;
  handR: number;
  footL: number;
  eyeScale: number;
  eyeSpacing: number;
  outline: number;
  stoop: number; // permanent forward lean (deg)
  neckDrop: number; // how deep the head sits into the hood
};

export const AGES: Record<Age, Proportions> = {
  baby: {
    headR: 60, headSquash: 0.94, torsoH: 62, torsoW: 74, upperLeg: 22, lowerLeg: 22,
    upperArm: 28, lowerArm: 26, limbW: 22, handR: 10, footL: 20, eyeScale: 1.2,
    eyeSpacing: 0.46, outline: 4.5, stoop: 0, neckDrop: 0.2,
  },
  child: {
    headR: 62, headSquash: 0.95, torsoH: 86, torsoW: 74, upperLeg: 42, lowerLeg: 42,
    upperArm: 40, lowerArm: 36, limbW: 21, handR: 10.5, footL: 26, eyeScale: 1.1,
    eyeSpacing: 0.44, outline: 4.5, stoop: 0, neckDrop: 0.16,
  },
  teen: {
    headR: 60, headSquash: 0.97, torsoH: 120, torsoW: 80, upperLeg: 70, lowerLeg: 70,
    upperArm: 60, lowerArm: 56, limbW: 21, handR: 11, footL: 32, eyeScale: 1.0,
    eyeSpacing: 0.42, outline: 4.8, stoop: 0, neckDrop: 0.08,
  },
  adult: {
    headR: 61, headSquash: 0.98, torsoH: 136, torsoW: 94, upperLeg: 78, lowerLeg: 78,
    upperArm: 66, lowerArm: 62, limbW: 24, handR: 12, footL: 35, eyeScale: 0.95,
    eyeSpacing: 0.42, outline: 5, stoop: 0, neckDrop: 0.06,
  },
  elder: {
    headR: 60, headSquash: 0.98, torsoH: 124, torsoW: 94, upperLeg: 72, lowerLeg: 70,
    upperArm: 62, lowerArm: 58, limbW: 23, handR: 12, footL: 34, eyeScale: 0.85,
    eyeSpacing: 0.42, outline: 5, stoop: 9, neckDrop: 0.12,
  },
};

export const standingHeight = (p: Proportions) =>
  p.upperLeg + p.lowerLeg + p.torsoH + p.headR * 2 * p.headSquash * (1 - p.neckDrop);
