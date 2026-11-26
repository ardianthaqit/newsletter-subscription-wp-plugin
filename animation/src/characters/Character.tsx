import React, {useId} from 'react';
import {C, mix} from '../theme';
import {hash, noise1} from '../lib/random';
import {AGES, Age} from './ages';
import {Pose} from './pose';
import {EXPR, Expression} from './expressions';

const rad = (d: number) => (d * Math.PI) / 180;
const dir = (a: number) => ({x: Math.sin(rad(a)), y: Math.cos(rad(a))});

/**
 * Auto-grounding: height of the hips above the lowest contact point (foot, knee or seat),
 * so every pose — walk, kneel, sit — stays planted without hand-tuned offsets.
 */
export const hipHeight = (age: Age, P: Pose) => {
  const A = AGES[age];
  let m = A.limbW * 0.55;
  const chk = (H: number, K: number) => {
    const kneeY = dir(H).y * A.upperLeg;
    const footY = kneeY + dir(H - K).y * A.lowerLeg;
    m = Math.max(m, kneeY + A.limbW * 0.55, footY + A.footL * 0.26);
  };
  chk(P.legNearH, P.legNearK);
  chk(P.legFarH, P.legFarK);
  return m;
};

export type Hand = {x: number; y: number; angle: number};

export type CharacterProps = {
  age: Age;
  x: number;
  y: number;
  frame: number;
  pose: Pose;
  expr?: Expression;
  scale?: number;
  facing?: 1 | -1;
  look?: {x: number; y: number};
  talk?: number; // 0..1 lip-flap intensity
  seed?: number;
  /** world-space key light direction on x: 1 = light from screen right */
  light?: number;
  /** multiply tint to sit the character into the scene's light */
  tint?: string;
  tintAmount?: number;
  /** rim light colour on the lit edge */
  rim?: string;
  rimAmount?: number;
  hold?: (hand: Hand) => React.ReactNode;
  holdFar?: (hand: Hand) => React.ReactNode;
  headphones?: boolean;
  backpack?: boolean;
  /** if set, the hips rest at this height above the origin (benches, cribs); otherwise the rig auto-plants on the ground */
  seat?: number;
};

const add = (p: {x: number; y: number}, v: {x: number; y: number}, s: number) => ({x: p.x + v.x * s, y: p.y + v.y * s});
const rot = (v: {x: number; y: number}, a: number) => {
  const c = Math.cos(rad(a));
  const s = Math.sin(rad(a));
  return {x: v.x * c - v.y * s, y: v.x * s + v.y * c};
};

const blinkAmount = (frame: number, seed: number) => {
  const period = 96;
  const n = Math.floor(frame / period);
  const start = n * period + 10 + hash(n, seed) * 70;
  const t = frame - start;
  if (t < 0 || t > 6) {
    // occasional double blink
    const t2 = t - 9;
    if (hash(n, seed + 5) > 0.75 && t2 >= 0 && t2 <= 5) return Math.abs(t2 - 2.5) / 2.5;
    return 1;
  }
  return Math.min(1, Math.abs(t - 2.5) / 2.5);
};

/** A two-segment limb with outline and two-tone cel shading. */
const Limb: React.FC<{
  pts: {x: number; y: number}[];
  w: number;
  o: number;
  color: string;
  shadeColor: string;
  shadeSide: number;
}> = ({pts, w, o, color, shadeColor, shadeSide}) => {
  const d = `M${pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' L')}`;
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = (-(b.y - a.y) / len) * shadeSide;
    const ny = ((b.x - a.x) / len) * shadeSide;
    const off = w * 0.25;
    segs.push(
      <line
        key={i}
        x1={a.x + nx * off}
        y1={a.y + ny * off}
        x2={b.x + nx * off}
        y2={b.y + ny * off}
        stroke={shadeColor}
        strokeWidth={w * 0.46}
        strokeLinecap="round"
      />,
    );
  }
  return (
    <g>
      <path d={d} fill="none" stroke={C.outline} strokeWidth={w + o * 2} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
      {segs}
    </g>
  );
};

const Shoe: React.FC<{at: {x: number; y: number}; angle: number; L: number; o: number; baby: boolean; far: boolean}> = ({
  at,
  angle,
  L,
  o,
  baby,
  far,
}) => {
  const top = baby ? C.ivory : C.shoe;
  const sh = baby ? C.ivoryShade : C.shoeShade;
  const f = far ? 0.12 : 0;
  return (
    <g transform={`translate(${at.x} ${at.y}) rotate(${-angle})`}>
      <path
        d={`M${-L * 0.35},${L * 0.1} Q${-L * 0.42},${-L * 0.32} ${-L * 0.05},${-L * 0.34} Q${L * 0.45},${-L * 0.3} ${L * 0.72},${-L * 0.02} Q${L * 0.8},${L * 0.22} ${L * 0.5},${L * 0.26} L${-L * 0.25},${L * 0.26} Q${-L * 0.38},${L * 0.24} ${-L * 0.35},${L * 0.1} Z`}
        fill={mix(top, '#000', f)}
        stroke={C.outline}
        strokeWidth={o}
        strokeLinejoin="round"
      />
      <path d={`M${-L * 0.3},${L * 0.12} Q${L * 0.2},${L * 0.18} ${L * 0.74},${L * 0.1}`} fill="none" stroke={mix(sh, '#000', f)} strokeWidth={o * 1.2} strokeLinecap="round" />
      {!baby && (
        <path d={`M${-L * 0.28},${L * 0.24} L${L * 0.52},${L * 0.24}`} stroke={C.sole} strokeWidth={o * 1.3} strokeLinecap="round" />
      )}
    </g>
  );
};

export const Character: React.FC<CharacterProps> = (props) => {
  const {
    age,
    x,
    y,
    frame,
    pose: P,
    expr = EXPR.neutral,
    scale = 1,
    facing = 1,
    look = {x: 0, y: 0},
    talk = 0,
    seed = 1,
    light = 1,
    tint,
    tintAmount = 0,
    rim,
    rimAmount = 0,
    hold,
    holdFar,
    headphones,
    backpack,
    seat,
  } = props;
  const A = AGES[age];
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const o = A.outline;
  const R = A.headR;
  const hs = A.headSquash;
  const L = light * facing; // light direction in local (unflipped) space
  const isBaby = age === 'baby';
  const isElder = age === 'elder';

  const lean = P.lean + A.stoop;
  const contactDepth = hipHeight(age, P);
  const hipY = seat !== undefined ? -seat : -contactDepth;
  const hip = {x: 0, y: hipY + P.bob * 0.4};

  // ── legs ──
  const legRoot = (side: number) => ({x: hip.x + side * A.torsoW * 0.13, y: hip.y});
  const leg = (side: number, H: number, K: number) => {
    const r = legRoot(side);
    const knee = add(r, dir(H), A.upperLeg);
    const foot = add(knee, dir(H - K), A.lowerLeg);
    return {r, knee, foot, ankleAngle: H - K};
  };
  const legNear = leg(1, P.legNearH, P.legNearK);
  const legFar = leg(-1, P.legFarH, P.legFarK);

  // ── torso frame ──
  const sq = P.squash;
  const T = (v: {x: number; y: number}) => {
    const r = rot({x: v.x * (1 + sq * 0.5), y: v.y * (1 - sq)}, lean);
    return {x: hip.x + r.x, y: hip.y + r.y};
  };
  const neck = T({x: A.torsoW * 0.04, y: -A.torsoH});
  const shoulderNear = T({x: A.torsoW * 0.26, y: -A.torsoH * 0.84});
  const shoulderFar = T({x: -A.torsoW * 0.2, y: -A.torsoH * 0.86});

  const arm = (s: {x: number; y: number}, S: number, E: number) => {
    const a = S + lean * 0.6;
    const elbow = add(s, dir(a), A.upperArm);
    const hand = add(elbow, dir(a + E), A.lowerArm);
    return {s, elbow, hand, angle: a + E};
  };
  const armNear = arm(shoulderNear, P.armNearS, P.armNearE);
  const armFar = arm(shoulderFar, P.armFarS, P.armFarE);

  // ── head ──
  const headLean = lean * 0.55 + P.headTilt;
  const headDist = R * hs * (1 - A.neckDrop * 2);
  const hv = rot({x: 0, y: -headDist}, lean * 0.7);
  const head = {x: neck.x + hv.x, y: neck.y + hv.y};

  const wb = A.torsoW * 0.94;
  const wt = A.torsoW;
  const th = A.torsoH;
  const hem = th * 0.1;
  const sr = A.torsoW * 0.34;
  const torsoPath = `M${-wb / 2 + 8},${hem} L${wb / 2 - 8},${hem} Q${wb / 2},${hem} ${wb / 2},${hem - 8} L${wt / 2},${-th + sr} Q${wt / 2},${-th} ${wt / 2 - sr},${-th} L${-wt / 2 + sr},${-th} Q${-wt / 2},${-th} ${-wt / 2},${-th + sr} L${-wb / 2},${hem - 8} Q${-wb / 2},${hem} ${-wb / 2 + 8},${hem} Z`;

  // ── face ──
  const turn = P.headTurn;
  const fx = turn * R * 0.3 + look.x * R * 0.05;
  const fy = look.y * R * 0.05;
  const blink = blinkAmount(frame + seed * 37, seed);
  const open = Math.max(0, expr.eyeOpen * blink);
  const es = A.eyeScale;
  const eRx = R * 0.115 * es;
  const eRy = R * 0.165 * es;
  const eyeY = -R * 0.04 + fy;
  const sp = A.eyeSpacing * R;
  const eyes = [
    {x: fx + sp * 0.55, rx: eRx, near: true},
    {x: fx - sp * 0.5 * (1 - 0.25 * Math.abs(turn)), rx: eRx * (1 - 0.2 * Math.abs(turn)), near: false},
  ];
  const lipFlap = talk > 0 ? Math.max(0, noise1(frame / 3.2, seed + 11) * 0.5 + 0.35) * talk : 0;
  const mOpen = Math.min(1, expr.mouthOpen + lipFlap);
  const mW = R * 0.17 * expr.mouthWidth;
  const mC = expr.mouthCurve;
  const mx = fx + R * 0.06;
  const my = R * 0.36 + fy * 0.6;
  const mouthLine = `M${mx - mW},${my - mC * 5} Q${mx},${my + mC * 9} ${mx + mW},${my - mC * 5}`;
  const mouthOpenPath = `M${mx - mW},${my - mC * 5} Q${mx},${my + mC * 3 - mOpen * 2} ${mx + mW},${my - mC * 5} Q${mx},${my + mC * 9 + mOpen * R * 0.36} ${mx - mW},${my - mC * 5} Z`;

  const hoodie = C.hoodie;
  const hoodieShade = C.hoodieShade;
  const farHoodie = mix(hoodie, '#000', 0.22);
  const farHoodieShade = mix(hoodieShade, '#000', 0.22);
  const trousers = C.trousers;
  const farTrousers = mix(trousers, '#000', 0.25);

  const hand = (h: {x: number; y: number}, far: boolean) => (
    <circle cx={h.x} cy={h.y} r={A.handR} fill={far ? C.ivoryShade : C.ivory} stroke={C.outline} strokeWidth={o} />
  );
  const cuff = (a: ReturnType<typeof arm>, far: boolean) => {
    const back = add(a.hand, dir(a.angle), -A.handR * 0.9);
    return (
      <line x1={back.x} y1={back.y} x2={a.hand.x - (a.hand.x - back.x) * 0.2} y2={a.hand.y - (a.hand.y - back.y) * 0.2} stroke={far ? farHoodieShade : hoodieShade} strokeWidth={A.limbW * 0.92} strokeLinecap="round" />
    );
  };

  const filterId = `chr${uid}`;
  const hasFilter = (tint && tintAmount > 0) || (rim && rimAmount > 0);

  return (
    <g transform={`translate(${x} ${y}) scale(${scale * facing} ${scale})`}>
      {hasFilter && (
        <defs>
          <filter id={filterId} x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
            <feFlood floodColor={tint ?? '#fff'} floodOpacity={tintAmount} result="tc" />
            <feComposite in="tc" in2="SourceAlpha" operator="in" result="tm" />
            <feBlend in="tm" in2="SourceGraphic" mode="multiply" result="tinted" />
            <feOffset in="SourceAlpha" dx={-L * 7} dy={3} result="off" />
            <feComposite in="SourceAlpha" in2="off" operator="out" result="edge" />
            <feGaussianBlur in="edge" stdDeviation="1.2" result="edgeB" />
            <feFlood floodColor={rim ?? '#fff'} floodOpacity={rimAmount} result="rc" />
            <feComposite in="rc" in2="edgeB" operator="in" result="rimL" />
            <feComposite in="rimL" in2="SourceAlpha" operator="in" result="rimC" />
            <feMerge>
              <feMergeNode in="tinted" />
              <feMergeNode in="rimC" />
            </feMerge>
          </filter>
        </defs>
      )}
      <g filter={hasFilter ? `url(#${filterId})` : undefined}>
        {/* contact shadow */}
        <ellipse cx={0} cy={2} rx={A.torsoW * 0.75} ry={7} fill="#000" opacity={0.18} />

        {/* far arm (behind body) */}
        <Limb pts={[armFar.s, armFar.elbow, armFar.hand]} w={A.limbW * 0.95} o={o} color={farHoodie} shadeColor={farHoodieShade} shadeSide={-L} />
        {cuff(armFar, true)}
        {holdFar?.({...armFar.hand, angle: armFar.angle})}
        {hand(armFar.hand, true)}

        {/* hood behind head */}
        {(() => {
          const hc = T({x: -A.torsoW * 0.12, y: -th - R * 0.05});
          return (
            <g transform={`rotate(${lean} ${hc.x} ${hc.y})`}>
              <ellipse cx={hc.x} cy={hc.y} rx={R * 0.8} ry={R * 0.5} fill={hoodieShade} stroke={C.outline} strokeWidth={o} />
            </g>
          );
        })()}

        {backpack &&
          (() => {
            const bp = T({x: -A.torsoW * 0.52, y: -th * 0.55});
            return (
              <g transform={`rotate(${lean} ${bp.x} ${bp.y})`}>
                <rect x={bp.x - 30} y={bp.y - th * 0.36} width={46} height={th * 0.72} rx={16} fill="#b5523b" stroke={C.outline} strokeWidth={o} />
                <rect x={bp.x - 26} y={bp.y + th * 0.02} width={30} height={th * 0.22} rx={8} fill="#8f3e2d" stroke={C.outline} strokeWidth={o * 0.7} />
              </g>
            );
          })()}

        {/* legs */}
        <Limb pts={[legFar.r, legFar.knee, legFar.foot]} w={A.limbW * 1.05} o={o} color={farTrousers} shadeColor={mix(C.trousersShade, '#000', 0.25)} shadeSide={-L} />
        <Shoe at={legFar.foot} angle={legFar.ankleAngle} L={A.footL} o={o} baby={isBaby} far />
        <Limb pts={[legNear.r, legNear.knee, legNear.foot]} w={A.limbW * 1.08} o={o} color={trousers} shadeColor={C.trousersShade} shadeSide={-L} />
        <Shoe at={legNear.foot} angle={legNear.ankleAngle} L={A.footL} o={o} baby={isBaby} far={false} />

        {/* pelvis */}
        <ellipse cx={hip.x} cy={hip.y + 2} rx={A.torsoW * 0.36} ry={A.limbW * 0.65} fill={trousers} stroke={C.outline} strokeWidth={o} />

        {/* torso / hoodie */}
        <g transform={`translate(${hip.x} ${hip.y}) rotate(${lean}) scale(${1 + sq * 0.5} ${1 - sq})`}>
          <defs>
            <clipPath id={`torso${uid}`}>
              <path d={torsoPath} />
            </clipPath>
          </defs>
          <path d={torsoPath} fill={hoodie} stroke={C.outline} strokeWidth={o} strokeLinejoin="round" />
          <g clipPath={`url(#torso${uid})`}>
            <rect x={L > 0 ? -wt : wt * 0.2} y={-th - 10} width={wt * 0.8} height={th * 1.3} fill={hoodieShade} />
            <rect x={-wt} y={hem - th * 0.11} width={wt * 2} height={th * 0.2} fill={hoodieShade} opacity={0.85} />
            <rect x={L > 0 ? wt * 0.18 : -wt * 0.42} y={-th * 0.9} width={wt * 0.18} height={th * 0.75} fill={C.hoodieLight} opacity={0.5} rx={6} />
          </g>
          {/* hem line */}
          <path d={`M${-wb / 2 + 2},${hem - th * 0.11} L${wb / 2 - 2},${hem - th * 0.11}`} stroke={C.outline} strokeWidth={o * 0.55} opacity={0.8} />
          {/* kangaroo pocket */}
          {!isBaby && (
            <path
              d={`M${-wt * 0.08},${hem - th * 0.11} L${-wt * 0.02},${-th * 0.34} L${wt * 0.38},${-th * 0.34} L${wt * 0.44},${hem - th * 0.11}`}
              fill="none"
              stroke={C.outline}
              strokeWidth={o * 0.6}
              strokeLinejoin="round"
              opacity={0.85}
            />
          )}
          {isBaby && <circle cx={wt * 0.18} cy={-th * 0.45} r={4} fill={C.ivory} stroke={C.outline} strokeWidth={2} />}
        </g>

        {/* head */}
        <g transform={`translate(${head.x} ${head.y}) rotate(${headLean * 0.6})`}>
          <defs>
            <clipPath id={`head${uid}`}>
              <ellipse cx={0} cy={0} rx={R} ry={R * hs} />
            </clipPath>
          </defs>
          <ellipse cx={0} cy={0} rx={R} ry={R * hs} fill={C.ivoryShade} />
          <g clipPath={`url(#head${uid})`}>
            <ellipse cx={L * R * 0.16} cy={-R * 0.12} rx={R} ry={R * hs} fill={C.ivory} />
          </g>
          <ellipse cx={0} cy={0} rx={R} ry={R * hs} fill="none" stroke={C.outline} strokeWidth={o} />

          {/* ear */}
          <g transform={`translate(${fx - R * 0.74} ${R * 0.06})`}>
            <ellipse rx={R * 0.14} ry={R * 0.19} fill={C.ivoryShade} stroke={C.outline} strokeWidth={o * 0.8} />
            <path d={`M${R * 0.04},${-R * 0.08} Q${-R * 0.06},0 ${R * 0.04},${R * 0.08}`} fill="none" stroke={C.outline} strokeWidth={o * 0.55} strokeLinecap="round" />
          </g>

          {/* signature cowlick */}
          <path
            d={`M${fx * 0.4 - R * 0.06},${-R * hs + 2} q${-R * 0.02},${-R * 0.2} ${R * 0.14},${-R * 0.2} q${R * 0.06},${R * 0.02} ${R * 0.02},${R * 0.1}`}
            fill="none"
            stroke={isElder ? C.grayShade : C.outline}
            strokeWidth={o * 1.05}
            strokeLinecap="round"
          />
          {isElder && (
            <path
              d={`M${fx - R * 0.86},${-R * 0.22} q${-R * 0.12},${R * 0.1} ${-R * 0.06},${R * 0.24} q${-R * 0.1},${R * 0.08} ${R * 0.02},${R * 0.2} q${R * 0.12},${-R * 0.04} ${R * 0.1},${-R * 0.2} q${R * 0.06},${-R * 0.12} ${-R * 0.06},${-R * 0.24} Z`}
              fill={C.gray}
              stroke={C.outline}
              strokeWidth={o * 0.6}
              strokeLinejoin="round"
            />
          )}

          {/* blush */}
          {expr.blush > 0.01 &&
            eyes.map((e, i) => (
              <ellipse key={i} cx={e.x + (e.near ? R * 0.08 : -R * 0.06)} cy={eyeY + R * 0.27} rx={R * 0.11} ry={R * 0.055} fill={C.blush} opacity={expr.blush * (isBaby || age === 'child' ? 0.75 : 0.5)} />
            ))}

          {/* eyes */}
          {eyes.map((e, i) => {
            const ry = eRy * open;
            if (expr.happyEyes > 0.5) {
              return (
                <path key={i} d={`M${e.x - e.rx * 1.1},${eyeY + eRy * 0.25} Q${e.x},${eyeY - eRy * 1.05} ${e.x + e.rx * 1.1},${eyeY + eRy * 0.25}`} fill="none" stroke={C.eye} strokeWidth={R * 0.065} strokeLinecap="round" />
              );
            }
            if (ry < eRy * 0.18) {
              return (
                <path key={i} d={`M${e.x - e.rx},${eyeY} Q${e.x},${eyeY + eRy * 0.45} ${e.x + e.rx},${eyeY}`} fill="none" stroke={C.eye} strokeWidth={R * 0.055} strokeLinecap="round" />
              );
            }
            return (
              <g key={i}>
                <ellipse cx={e.x} cy={eyeY} rx={e.rx} ry={ry} fill={C.eye} />
                <circle cx={e.x + e.rx * 0.32 + look.x * 1.5} cy={eyeY - ry * 0.42} r={e.rx * 0.36} fill="#fff" />
                <circle cx={e.x - e.rx * 0.3} cy={eyeY + ry * 0.35} r={e.rx * 0.14} fill="#fff" opacity={0.9} />
              </g>
            );
          })}

          {/* brows */}
          {eyes.map((e, i) => {
            const by = eyeY - eRy - R * 0.13 - expr.browLift * (R / 60);
            const bl = R * (isElder ? 0.24 : 0.17);
            const ang = e.near ? -expr.browAngle : expr.browAngle;
            return (
              <g key={i} transform={`rotate(${ang} ${e.x} ${by})`}>
                {isElder ? (
                  <path d={`M${e.x - bl / 2},${by + 2} Q${e.x},${by - 9} ${e.x + bl / 2},${by + 1} Q${e.x},${by - 2} ${e.x - bl / 2},${by + 2} Z`} fill={C.gray} stroke={C.outline} strokeWidth={o * 0.6} strokeLinejoin="round" />
                ) : (
                  <line x1={e.x - bl / 2} y1={by} x2={e.x + bl / 2} y2={by} stroke={C.outline} strokeWidth={R * 0.055} strokeLinecap="round" />
                )}
              </g>
            );
          })}

          {/* elder: wrinkles + round glasses */}
          {isElder && (
            <g fill="none" stroke={C.outline} strokeLinecap="round">
              <path d={`M${fx - R * 0.2},${-R * 0.55} q${R * 0.2},${-R * 0.06} ${R * 0.4},0`} strokeWidth={o * 0.45} opacity={0.6} />
              <path d={`M${eyes[0].x + R * 0.24},${eyeY - R * 0.02} l${R * 0.08},${-R * 0.04} M${eyes[0].x + R * 0.24},${eyeY + R * 0.06} l${R * 0.08},${R * 0.03}`} strokeWidth={o * 0.45} opacity={0.6} />
              {eyes.map((e, i) => (
                <ellipse key={i} cx={e.x} cy={eyeY + R * 0.02} rx={e.rx * 2.1} ry={eRy * 1.45} strokeWidth={o * 0.55} />
              ))}
              <path d={`M${eyes[1].x + eyes[1].rx * 2.1},${eyeY} Q${(eyes[0].x + eyes[1].x) / 2},${eyeY - R * 0.06} ${eyes[0].x - eyes[0].rx * 2.1},${eyeY}`} strokeWidth={o * 0.55} />
            </g>
          )}

          {/* mouth */}
          {mOpen > 0.06 ? (
            <g>
              <defs>
                <clipPath id={`mouth${uid}`}>
                  <path d={mouthOpenPath} />
                </clipPath>
              </defs>
              <path d={mouthOpenPath} fill={C.mouth} stroke={C.outline} strokeWidth={o * 0.7} strokeLinejoin="round" />
              <g clipPath={`url(#mouth${uid})`}>
                <ellipse cx={mx} cy={my + mC * 9 + mOpen * R * 0.3} rx={mW * 0.7} ry={R * 0.1} fill={C.tongue} />
              </g>
            </g>
          ) : (
            <path d={mouthLine} fill="none" stroke={C.outline} strokeWidth={R * 0.05} strokeLinecap="round" />
          )}
        </g>

        {/* front collar of the hood — nestles the head */}
        {(() => {
          const a = T({x: -wt * 0.34, y: -th + 2});
          const b = T({x: wt * 0.4, y: -th + 4});
          const m = T({x: wt * 0.04, y: -th + R * 0.22});
          return (
            <g>
              <path d={`M${a.x},${a.y} Q${m.x},${m.y + R * 0.08} ${b.x},${b.y}`} fill="none" stroke={C.outline} strokeWidth={A.limbW * 0.7 + o * 2} strokeLinecap="round" />
              <path d={`M${a.x},${a.y} Q${m.x},${m.y + R * 0.08} ${b.x},${b.y}`} fill="none" stroke={hoodie} strokeWidth={A.limbW * 0.7} strokeLinecap="round" />
              {!isBaby && (
                <g stroke={C.ivory} strokeWidth={o * 0.7} strokeLinecap="round">
                  {[0.12, 0.3].map((t, i) => {
                    const p = T({x: wt * t, y: -th + R * 0.2});
                    const sway = Math.sin(frame / 9 + i) * 1.5;
                    return <line key={i} x1={p.x} y1={p.y} x2={p.x + sway} y2={p.y + th * 0.22} />;
                  })}
                </g>
              )}
            </g>
          );
        })()}

        {headphones &&
          (() => {
            const p = T({x: wt * 0.02, y: -th + R * 0.12});
            return (
              <g>
                <path d={`M${p.x - R * 0.55},${p.y - 4} Q${p.x},${p.y + R * 0.28} ${p.x + R * 0.5},${p.y - 6}`} fill="none" stroke={C.outline} strokeWidth={9} strokeLinecap="round" />
                <path d={`M${p.x - R * 0.55},${p.y - 4} Q${p.x},${p.y + R * 0.28} ${p.x + R * 0.5},${p.y - 6}`} fill="none" stroke="#e8c547" strokeWidth={4.5} strokeLinecap="round" />
                <ellipse cx={p.x + R * 0.5} cy={p.y - 4} rx={11} ry={15} fill="#e8c547" stroke={C.outline} strokeWidth={o} transform={`rotate(-20 ${p.x + R * 0.5} ${p.y - 4})`} />
              </g>
            );
          })()}

        {backpack &&
          (() => {
            const a = T({x: wt * 0.12, y: -th + 4});
            const b = T({x: wt * 0.02, y: -th * 0.35});
            return <path d={`M${a.x},${a.y} L${b.x},${b.y}`} stroke="#8f3e2d" strokeWidth={9} strokeLinecap="round" />;
          })()}

        {/* near arm */}
        <Limb pts={[armNear.s, armNear.elbow, armNear.hand]} w={A.limbW} o={o} color={hoodie} shadeColor={hoodieShade} shadeSide={-L} />
        {cuff(armNear, false)}
        {hold?.({...armNear.hand, angle: armNear.angle})}
        {hand(armNear.hand, false)}
      </g>
    </g>
  );
};
