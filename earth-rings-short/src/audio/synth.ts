/**
 * Deterministic offline sound-design synthesizer.
 * Pure TypeScript DSP (no samples, no external assets): every sound is generated
 * from a seeded noise source, oscillators, RBJ biquad filters and a Freeverb-style
 * reverb, then mixed against the episode's cue sheet so audio is frame-accurate.
 */
export const SR = 48000;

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

export class Biquad {
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  set(type: 'lp' | 'hp' | 'bp' | 'peak' | 'lowshelf', f: number, q = 0.707, gainDb = 0) {
    const w0 = (2 * Math.PI * Math.min(f, SR * 0.45)) / SR;
    const cos = Math.cos(w0);
    const sin = Math.sin(w0);
    const alpha = sin / (2 * q);
    const A = Math.pow(10, gainDb / 40);
    let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
    switch (type) {
      case 'lp':
        b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
        break;
      case 'hp':
        b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
        break;
      case 'bp':
        b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
        break;
      case 'peak':
        b0 = 1 + alpha * A; b1 = -2 * cos; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cos; a2 = 1 - alpha / A;
        break;
      case 'lowshelf': {
        const s = 2 * Math.sqrt(A) * alpha;
        b0 = A * (A + 1 - (A - 1) * cos + s); b1 = 2 * A * (A - 1 - (A + 1) * cos); b2 = A * (A + 1 - (A - 1) * cos - s);
        a0 = A + 1 + (A - 1) * cos + s; a1 = -2 * (A - 1 + (A + 1) * cos); a2 = A + 1 + (A - 1) * cos - s;
        break;
      }
    }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
    return this;
  }
  process(x: number) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

/** Stereo buffer helpers */
export class Track {
  readonly L: Float32Array;
  readonly R: Float32Array;
  constructor(readonly length: number) {
    this.L = new Float32Array(length);
    this.R = new Float32Array(length);
  }
  add(i: number, l: number, r: number) {
    if (i < 0 || i >= this.length) return;
    this.L[i] += l;
    this.R[i] += r;
  }
}

const env = (t: number, a: number, d: number) => (t < 0 ? 0 : t < a ? t / a : Math.exp(-(t - a) / d));
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface Cue {
  t: number;
  type: string;
  dur?: number;
  gain?: number;
  reverse?: boolean;
}

/** Each generator writes into a dry track; `send` returns reverb amount. */
type Gen = (tr: Track, cue: Cue, seed: number) => number;

const gens: Record<string, Gen> = {
  // Deep, almost subliminal space bed. Periodic in 10 s so the loop is seamless.
  ambience(tr, cue, seed) {
    const r = rng(seed);
    const n = Math.round((cue.dur ?? 10) * SR);
    const lpL = new Biquad().set('lp', 140, 0.6);
    const lpR = new Biquad().set('lp', 150, 0.6);
    const hp = new Biquad().set('hp', 28);
    const hp2 = new Biquad().set('hp', 28);
    const g = cue.gain ?? 0.5;
    // pre-roll the filters with the tail so the loop seam is continuous
    const pre = SR;
    const noiseL = new Float32Array(n + pre);
    const noiseR = new Float32Array(n + pre);
    for (let i = 0; i < n + pre; i++) { noiseL[i] = r() * 2 - 1; noiseR[i] = r() * 2 - 1; }
    for (let i = 0; i < n + pre; i++) {
      const idx = (i - pre + n) % n; // circular
      const t = idx / SR;
      const l = hp.process(lpL.process(noiseL[i])) * 0.9;
      const rr = hp2.process(lpR.process(noiseR[i])) * 0.9;
      if (i < pre) continue;
      // drone partials at multiples of 0.1 Hz (periodic over 10 s)
      const drone =
        Math.sin(2 * Math.PI * 55.0 * t) * 0.10 * (0.7 + 0.3 * Math.sin(2 * Math.PI * 0.2 * t)) +
        Math.sin(2 * Math.PI * 82.4 * t + 1.3) * 0.05 * (0.6 + 0.4 * Math.sin(2 * Math.PI * 0.1 * t + 2)) +
        Math.sin(2 * Math.PI * 110.0 * t + 0.4) * 0.025;
      tr.add(idx + Math.round(cue.t * SR), (l + drone) * g, (rr + drone * 0.97) * g);
    }
    return 0.35;
  },

  // Sub-bass rumble that builds into the reveal and recedes.
  rumble(tr, cue, seed) {
    const r = rng(seed);
    const n = Math.round((cue.dur ?? 5) * SR);
    const lp = new Biquad().set('lp', 48, 0.9);
    const lp2 = new Biquad().set('lp', 60, 0.7);
    const g = cue.gain ?? 0.5;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const a = smooth(0, 0.6, t) * (0.55 + 0.45 * smooth(0.5, 2.4, t)) * (1 - smooth(3.6, cue.dur ?? 5, t));
      const x = lp2.process(lp.process(r() * 2 - 1)) * 4.0;
      const s = Math.sin(2 * Math.PI * 36 * t) * 0.18 * smooth(1.2, 2.4, t) * (1 - smooth(2.5, 4.0, t));
      tr.add(i + Math.round(cue.t * SR), (x + s) * a * g, (x * 0.96 + s) * a * g);
    }
    return 0.1;
  },

  // Filtered-noise riser with a rising tonal core, peaking into the impact.
  riser(tr, cue, seed) {
    const r = rng(seed);
    const dur = cue.dur ?? 2;
    const n = Math.round(dur * SR);
    const bpL = new Biquad();
    const bpR = new Biquad();
    const g = cue.gain ?? 0.35;
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const k = t / dur;
      if (i % 64 === 0) {
        const f = 220 * Math.pow(14, k * k);
        bpL.set('bp', f, 1.2);
        bpR.set('bp', f * 1.04, 1.2);
      }
      const a = Math.pow(k, 2.2) * (1 - smooth(0.97, 1.0, k));
      ph += (2 * Math.PI * (70 + 70 * k * k)) / SR;
      const tone = Math.sin(ph) * 0.25 + Math.sin(ph * 2.003) * 0.08;
      tr.add(i + Math.round(cue.t * SR), (bpL.process(r() * 2 - 1) * 1.6 + tone) * a * g, (bpR.process(r() * 2 - 1) * 1.6 + tone) * a * g);
    }
    return 0.5;
  },

  // Cinematic bass impact: pitched sub drop + body + soft transient, saturated.
  impact(tr, cue, seed) {
    const r = rng(seed);
    const n = Math.round(4.5 * SR);
    const g = cue.gain ?? 1;
    const lpT = new Biquad().set('lp', 1800, 0.7);
    const body = new Biquad().set('bp', 110, 1.4);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const f = 30 + 34 * Math.exp(-t / 0.18);
      ph += (2 * Math.PI * f) / SR;
      const sub = Math.sin(ph) * env(t, 0.006, 1.25);
      const bodyN = body.process(r() * 2 - 1) * env(t, 0.003, 0.22) * 2.5;
      const trans = lpT.process(r() * 2 - 1) * env(t, 0.001, 0.035) * 0.9;
      // 2nd/3rd harmonics make the drop audible on phone speakers
      const harm = (Math.sin(ph * 2) * 0.32 + Math.sin(ph * 3) * 0.12) * env(t, 0.004, 0.55);
      let x = sub * 1.05 + harm + bodyN * 0.35 + trans;
      x = Math.tanh(x * 1.6) / 1.25; // controlled saturation
      tr.add(i + Math.round(cue.t * SR), x * g, x * g);
    }
    return 0.28;
  },

  // Very soft glassy ice glints as the camera skims the ring particles.
  shimmer(tr, cue, seed) {
    const r = rng(seed);
    const dur = cue.dur ?? 1.5;
    const g = cue.gain ?? 0.2;
    const count = 46;
    for (let k = 0; k < count; k++) {
      const t0 = r() * dur;
      const f = 2400 + r() * 4200;
      const dec = 0.05 + r() * 0.18;
      const pan = r();
      const amp = (0.25 + r() * 0.75) * Math.sin(Math.PI * (t0 / dur)) * 0.12;
      const n = Math.round((dec * 6) * SR);
      const start = Math.round((cue.t + t0) * SR);
      for (let i = 0; i < n; i++) {
        const t = i / SR;
        const s = Math.sin(2 * Math.PI * f * t) * env(t, 0.002, dec) * amp;
        tr.add(start + i, s * (1 - pan) * g, s * pan * g);
      }
    }
    return 0.7;
  },

  // Air-movement whoosh with Doppler-like sweep and stereo motion.
  whoosh(tr, cue, seed) {
    const r = rng(seed);
    const dur = cue.dur ?? 0.8;
    const n = Math.round(dur * SR);
    const bp = new Biquad();
    const lp = new Biquad().set('lp', 5000);
    const g = cue.gain ?? 0.6;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const k = i / n;
      if (i % 64 === 0) bp.set('bp', 300 + 2600 * Math.sin(Math.PI * Math.min(1, k * 1.1)) ** 2, 0.9);
      const a = Math.sin(Math.PI * k) ** 2.4;
      out[i] = lp.process(bp.process(r() * 2 - 1)) * a * 2.2;
    }
    if (cue.reverse) out.reverse();
    const start = Math.round(cue.t * SR);
    for (let i = 0; i < n; i++) {
      const k = i / n;
      const pan = cue.reverse ? 0.5 : 0.2 + 0.6 * k;
      tr.add(start + i, out[i] * (1 - pan) * 1.4 * g, out[i] * pan * 1.4 * g);
    }
    return 0.3;
  },

  // Entering the atmosphere: a broad, soft low-passed air burst.
  airburst(tr, cue, seed) {
    const r = rng(seed);
    const n = Math.round(1.4 * SR);
    const lp = new Biquad();
    const lp2 = new Biquad();
    const g = cue.gain ?? 0.5;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      if (i % 64 === 0) { const f = 3500 * Math.exp(-t / 0.35) + 180; lp.set('lp', f, 0.6); lp2.set('lp', f * 0.9, 0.6); }
      const a = env(t, 0.06, 0.45);
      tr.add(i + Math.round(cue.t * SR), lp.process(r() * 2 - 1) * a * g, lp2.process(r() * 2 - 1) * a * g);
    }
    return 0.4;
  },

  // High-altitude mountain wind: gusting band-limited noise, decorrelated L/R.
  wind(tr, cue, seed) {
    const r = rng(seed);
    const dur = cue.dur ?? 4;
    const n = Math.round(dur * SR);
    const bpL = new Biquad(), bpR = new Biquad();
    const lpL = new Biquad().set('lp', 260, 0.6), lpR = new Biquad().set('lp', 240, 0.6);
    const g = cue.gain ?? 0.5;
    const gust = (t: number, o: number) => 0.55 + 0.25 * Math.sin(2 * Math.PI * 0.31 * t + o) + 0.2 * Math.sin(2 * Math.PI * 0.73 * t + 2 * o);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      if (i % 64 === 0) {
        bpL.set('bp', 420 + 260 * gust(t, 0.3), 1.6);
        bpR.set('bp', 470 + 260 * gust(t, 1.9), 1.6);
      }
      const a = smooth(0, 0.7, t) * (1 - smooth(dur - 0.6, dur, t));
      const nl = r() * 2 - 1, nr = r() * 2 - 1;
      const l = bpL.process(nl) * 0.9 * gust(t, 0.3) + lpL.process(nl) * 1.2;
      const rr = bpR.process(nr) * 0.9 * gust(t, 1.9) + lpR.process(nr) * 1.2;
      tr.add(i + Math.round(cue.t * SR), l * a * g, rr * a * g);
    }
    return 0.25;
  },

  // Restrained tonal swell for the payoff (open fifths, slow attack, no melody).
  swell(tr, cue, seed) {
    const r = rng(seed);
    const dur = cue.dur ?? 1.5;
    const n = Math.round((dur + 0.4) * SR);
    const g = cue.gain ?? 0.4;
    const partials = [110, 164.81, 220, 329.63, 440];
    const ph = partials.map(() => r() * 6.28);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const a = smooth(0, dur * 0.75, t) * (1 - smooth(dur - 0.1, dur + 0.4, t));
      let s = 0;
      partials.forEach((f, k) => {
        const det = 1 + 0.0015 * Math.sin(2 * Math.PI * 0.3 * t + k);
        s += Math.sin(2 * Math.PI * f * det * t + ph[k]) * (0.16 / (1 + k * 0.6));
      });
      tr.add(i + Math.round(cue.t * SR), s * a * g, s * a * g * 0.97);
    }
    return 0.6;
  },
};

/** Freeverb-style stereo reverb (8 combs + 4 allpasses per channel). */
export function reverb(inL: Float32Array, inR: Float32Array, room = 0.86, damp = 0.35) {
  const combT = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((x) => Math.round((x * SR) / 44100));
  const apT = [556, 441, 341, 225].map((x) => Math.round((x * SR) / 44100));
  const run = (inp: Float32Array, spread: number) => {
    const out = new Float32Array(inp.length);
    const combs = combT.map((t) => ({ buf: new Float32Array(t + spread), i: 0, store: 0 }));
    const aps = apT.map((t) => ({ buf: new Float32Array(t + spread), i: 0 }));
    for (let n = 0; n < inp.length; n++) {
      const x = inp[n] * 0.015;
      let s = 0;
      for (const c of combs) {
        const y = c.buf[c.i];
        c.store = y * (1 - damp) + c.store * damp;
        c.buf[c.i] = x + c.store * room;
        c.i = (c.i + 1) % c.buf.length;
        s += y;
      }
      for (const a of aps) {
        const b = a.buf[a.i];
        const y = -s + b;
        a.buf[a.i] = s + b * 0.5;
        a.i = (a.i + 1) % a.buf.length;
        s = y;
      }
      out[n] = s;
    }
    return out;
  };
  return [run(inL, 0), run(inR, 23)];
}

export function renderMix(cues: Cue[], duration: number) {
  const N = Math.round(duration * SR);
  const dry = new Track(N + SR * 5);
  const send = new Track(N + SR * 5);
  cues.forEach((cue, k) => {
    const gen = gens[cue.type];
    if (!gen) throw new Error(`Unknown audio cue type ${cue.type}`);
    const tr = new Track(dry.length);
    const amt = gen(tr, cue, 1000 + k * 77);
    for (let i = 0; i < tr.length; i++) {
      dry.L[i] += tr.L[i];
      dry.R[i] += tr.R[i];
      send.L[i] += tr.L[i] * amt;
      send.R[i] += tr.R[i] * amt;
    }
  });
  const [wl, wr] = reverb(send.L, send.R);
  // fold the tail past the end back to the start so the loop is seamless
  const L = new Float32Array(N);
  const R = new Float32Array(N);
  for (let i = 0; i < dry.length; i++) {
    const j = i % N;
    L[j] += dry.L[i] + wl[i] * 0.9;
    R[j] += dry.R[i] + wr[i] * 0.9;
  }
  // gentle bus processing: high-pass, slight low shelf, soft-knee limiter
  const hpL = new Biquad().set('hp', 22), hpR = new Biquad().set('hp', 22);
  let peak = 0;
  for (let i = 0; i < N; i++) {
    L[i] = hpL.process(L[i]);
    R[i] = hpR.process(R[i]);
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  // normalise so the impact peaks near -1 dBFS after soft clipping
  const target = 0.89;
  const g = (target / Math.max(peak, 1e-6)) * 1.25;
  for (let i = 0; i < N; i++) {
    L[i] = Math.tanh(L[i] * g) * 0.95;
    R[i] = Math.tanh(R[i] * g) * 0.95;
  }
  return { L, R };
}

export function encodeWav(L: Float32Array, R: Float32Array) {
  const n = L.length;
  const dr = rng(99);
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    // TPDF dither
    const d = (dr() - dr()) / 32768;
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((L[i] + d) * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round((R[i] + d) * 32767))), 46 + i * 4);
  }
  return buf;
}
