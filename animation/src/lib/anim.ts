import {Easing, interpolate} from 'remotion';

export type EaseFn = (t: number) => number;

export const ease = {
  linear: (t: number) => t,
  inOut: Easing.bezier(0.45, 0, 0.55, 1),
  out: Easing.bezier(0.16, 1, 0.3, 1),
  in: Easing.bezier(0.7, 0, 0.84, 0),
  /** Slow-in / slow-out with a soft overshoot, good for gestures. */
  back: Easing.bezier(0.34, 1.4, 0.64, 1),
  /** Very gentle camera move. */
  camera: Easing.bezier(0.33, 0, 0.18, 1),
};

/** Clamped tween between two frames. */
export const tween = (
  frame: number,
  from: number,
  to: number,
  a: number,
  b: number,
  easing: EaseFn = ease.inOut,
) =>
  interpolate(frame, [from, to], [a, b], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing,
  });

export type Key<T> = {f: number; v: T; ease?: EaseFn};

/** Multi-keyframe numeric track with per-segment easing (ease applies on the segment ending at that key). */
export const track = (frame: number, keys: Key<number>[]): number => {
  if (frame <= keys[0].f) return keys[0].v;
  for (let i = 1; i < keys.length; i++) {
    const k0 = keys[i - 1];
    const k1 = keys[i];
    if (frame <= k1.f) {
      if (k1.f === k0.f) return k1.v;
      const t = (frame - k0.f) / (k1.f - k0.f);
      return k0.v + (k1.v - k0.v) * (k1.ease ?? ease.inOut)(t);
    }
  }
  return keys[keys.length - 1].v;
};

/** Generic keyed track for objects of numbers (poses, cameras). */
export const trackObj = <T extends Record<string, number>>(
  frame: number,
  keys: Key<T>[],
): T => {
  if (frame <= keys[0].f) return keys[0].v;
  for (let i = 1; i < keys.length; i++) {
    const k0 = keys[i - 1];
    const k1 = keys[i];
    if (frame <= k1.f) {
      if (k1.f === k0.f) return k1.v;
      const t = (k1.ease ?? ease.inOut)((frame - k0.f) / (k1.f - k0.f));
      return lerpObj(k0.v, k1.v, t);
    }
  }
  return keys[keys.length - 1].v;
};

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

export const lerpObj = <T extends Record<string, number>>(a: T, b: T, t: number): T => {
  const out: Record<string, number> = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  keys.forEach((k) => {
    const va = a[k] ?? 0;
    const vb = b[k] ?? 0;
    out[k] = lerp(va, vb, t);
  });
  return out as T;
};

/** Critically damped follow of a signal — gives organic lag ("drag") to secondary parts. */
export const lagged = (fn: (f: number) => number, frame: number, lag = 4, samples = 6) => {
  let sum = 0;
  let wsum = 0;
  for (let i = 0; i < samples; i++) {
    const w = Math.exp(-i / (samples / 2));
    sum += fn(frame - (i * lag) / samples) * w;
    wsum += w;
  }
  return sum / wsum;
};
