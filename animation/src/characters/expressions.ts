export type Expression = {
  eyeOpen: number; // 0 closed .. 1 open
  happyEyes: number; // 0 ovals .. 1 "^ ^" arcs
  browAngle: number; // + = worried/sad (inner up), - = determined
  browLift: number; // px * headR/60
  mouthCurve: number; // -1 frown .. 1 smile
  mouthOpen: number; // 0 .. 1
  mouthWidth: number; // multiplier
  blush: number; // 0 .. 1
};

const e = (p: Partial<Expression>): Expression => ({
  eyeOpen: 1, happyEyes: 0, browAngle: 0, browLift: 0, mouthCurve: 0.25,
  mouthOpen: 0, mouthWidth: 1, blush: 0, ...p,
});

export const EXPR = {
  neutral: e({}),
  happy: e({mouthCurve: 0.8, browLift: 2, blush: 0.3}),
  joy: e({mouthCurve: 1, mouthOpen: 0.65, happyEyes: 1, browLift: 4, blush: 0.6, mouthWidth: 1.15}),
  laugh: e({mouthCurve: 0.9, mouthOpen: 0.9, happyEyes: 1, browLift: 5, blush: 0.7, mouthWidth: 1.2}),
  surprised: e({mouthCurve: 0, mouthOpen: 0.55, mouthWidth: 0.55, browLift: 8, eyeOpen: 1.12}),
  curious: e({mouthCurve: 0.2, mouthOpen: 0.15, mouthWidth: 0.6, browLift: 5, browAngle: 6}),
  sad: e({mouthCurve: -0.6, browAngle: 14, browLift: 1, eyeOpen: 0.85}),
  tired: e({mouthCurve: -0.15, eyeOpen: 0.55, browAngle: 8, mouthWidth: 0.8}),
  determined: e({mouthCurve: 0.1, browAngle: -12, eyeOpen: 0.9, mouthWidth: 0.85}),
  content: e({mouthCurve: 0.7, happyEyes: 1, eyeOpen: 1, browLift: 1, blush: 0.35}),
  sleepy: e({eyeOpen: 0.1, mouthCurve: 0.3, browAngle: 4}),
  wonder: e({mouthCurve: 0.45, mouthOpen: 0.35, mouthWidth: 0.7, browLift: 6, eyeOpen: 1.08, blush: 0.3}),
};

export type ExprName = keyof typeof EXPR;

export const mixExpr = (a: Expression, b: Expression, t: number): Expression => {
  const out = {} as Expression;
  (Object.keys(a) as (keyof Expression)[]).forEach((k) => {
    out[k] = a[k] + (b[k] - a[k]) * t;
  });
  return out;
};
