// Deterministic math helpers shared by every episode.

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Quintic smootherstep: zero velocity and acceleration at both ends. */
export const smootherstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const easeInCubic = (t: number) => Math.pow(clamp(t), 3);
export const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const deg = (d: number) => (d * Math.PI) / 180;

/** Small, fast, seedable PRNG (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Radical inverse (Halton) for low-discrepancy sub-frame sampling. */
export function halton(index: number, base: number) {
  let f = 1;
  let r = 0;
  let i = index;
  while (i > 0) {
    f /= base;
    r += f * (i % base);
    i = Math.floor(i / base);
  }
  return r;
}

/** Concentric disk sample (Shirley) of a unit-square point. */
export function concentricDisk(u: number, v: number): [number, number] {
  const a = 2 * u - 1;
  const b = 2 * v - 1;
  if (a === 0 && b === 0) return [0, 0];
  let r: number, phi: number;
  if (Math.abs(a) > Math.abs(b)) {
    r = a;
    phi = (Math.PI / 4) * (b / a);
  } else {
    r = b;
    phi = Math.PI / 2 - (Math.PI / 4) * (a / b);
  }
  return [r * Math.cos(phi), r * Math.sin(phi)];
}

/** 1D value noise + fBm used by CPU-side procedural generators. */
export function makeNoise1D(seed: number, size = 4096) {
  const r = rng(seed);
  const table = new Float32Array(size);
  for (let i = 0; i < size; i++) table[i] = r() * 2 - 1;
  const at = (i: number) => table[((i % size) + size) % size];
  const noise = (x: number) => {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * f * (f * (f * 6 - 15) + 10);
    return at(i) * (1 - u) + at(i + 1) * u;
  };
  const fbm = (x: number, oct = 5, lac = 2.07, gain = 0.5) => {
    let s = 0;
    let a = 1;
    let n = 0;
    let fx = x;
    for (let o = 0; o < oct; o++) {
      s += a * noise(fx + o * 31.7);
      n += a;
      a *= gain;
      fx *= lac;
    }
    return s / n;
  };
  return { noise, fbm };
}
