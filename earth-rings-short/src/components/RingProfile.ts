import * as THREE from 'three';
import { makeNoise1D, smoothstep, clamp } from '../engine/math';

/**
 * A named ring band. Radii are in planet radii. Optical depth `tau` is the
 * normal optical depth; `albedo` the particle single-scattering albedo.
 */
export interface RingBand {
  name: string;
  inner: number;
  outer: number;
  tau: number;
  tauVar: number; // relative variation amplitude from fine structure
  albedo: number;
  dust: number; // 0 icy, 1 dusty
  tint: number; // 0 neutral ice, 1 warm silicate
  edge: number; // edge softness (planet radii)
}

export interface RingSystemConfig {
  inner: number;
  outer: number;
  bands: RingBand[];
  gaps: { r: number; width: number; depth: number }[];
  seed: number;
}

/**
 * Earth ring system scaled from Saturn's main rings (x1.15 in planet radii),
 * kept inside the rigid-to-fluid Roche limit for icy bodies around Earth.
 */
export const EARTH_RINGS: RingSystemConfig = {
  inner: 1.38,
  outer: 2.72,
  seed: 7,
  bands: [
    { name: 'D', inner: 1.4, outer: 1.46, tau: 0.004, tauVar: 0.6, albedo: 0.2, dust: 0.7, tint: 0.3, edge: 0.01 },
    { name: 'C', inner: 1.46, outer: 1.76, tau: 0.1, tauVar: 0.7, albedo: 0.28, dust: 0.15, tint: 0.45, edge: 0.004 },
    { name: 'B', inner: 1.76, outer: 2.24, tau: 1.6, tauVar: 0.55, albedo: 0.62, dust: 0.0, tint: 0.35, edge: 0.0015 },
    { name: 'Cassini', inner: 2.24, outer: 2.33, tau: 0.1, tauVar: 0.8, albedo: 0.25, dust: 0.2, tint: 0.5, edge: 0.001 },
    { name: 'A', inner: 2.33, outer: 2.61, tau: 0.55, tauVar: 0.35, albedo: 0.55, dust: 0.0, tint: 0.15, edge: 0.0012 },
    { name: 'F', inner: 2.665, outer: 2.672, tau: 0.35, tauVar: 0.5, albedo: 0.5, dust: 0.8, tint: 0.1, edge: 0.001 },
  ],
  gaps: [
    { r: 2.535, width: 0.006, depth: 0.97 }, // Encke-like
    { r: 2.596, width: 0.0018, depth: 0.95 }, // Keeler-like
    { r: 1.84, width: 0.0025, depth: 0.5 },
    { r: 1.6, width: 0.004, depth: 0.85 }, // Maxwell-like (C ring)
  ],
};

export const PROFILE_SIZE = 8192;

/** Build the 1D radial profile texture (with hand-built mip chain). */
export function buildRingProfile(cfg: RingSystemConfig) {
  const N = PROFILE_SIZE;
  const data = new Float32Array(N * 4);
  const n1 = makeNoise1D(cfg.seed);
  const n2 = makeNoise1D(cfg.seed + 101);
  const n3 = makeNoise1D(cfg.seed + 202);
  const span = cfg.outer - cfg.inner;
  for (let i = 0; i < N; i++) {
    const r = cfg.inner + ((i + 0.5) / N) * span;
    let tau = 0;
    let albedo = 0;
    let dust = 0;
    let tint = 0;
    let wsum = 0;
    let albedoVar = 0;
    for (const b of cfg.bands) {
      const w = smoothstep(b.inner - b.edge, b.inner + b.edge, r) * (1 - smoothstep(b.outer - b.edge, b.outer + b.edge, r));
      if (w <= 0) continue;
      // multi-scale ringlet structure: broad undulations, terraced ringlets with
      // sharp edges (as seen in Cassini occultation profiles) and fine grooves
      const broad = n1.fbm(r * 18, 3);
      const terr = n2.fbm(r * 160, 4, 2.1, 0.55);
      const ringlets = Math.tanh(terr * 6.0); // plateaus with sharp transitions
      const grooves = n3.fbm(r * 900, 3, 2.3, 0.6);
      let fine = 0.45 * broad + 0.6 * ringlets + 0.3 * grooves;
      if (b.name === 'C') {
        // C ring plateaus: isolated optically thicker bands
        const pl = n1.noise(r * 110 + 3);
        fine += pl > 0.3 ? 1.6 : -0.2;
      }
      if (b.name === 'B') {
        // B ring: dense core in the outer half, ragged inner region
        const core = smoothstep(1.92, 2.0, r) * (1 - smoothstep(2.17, 2.235, r));
        fine += core * 0.8 - (1 - smoothstep(1.76, 1.88, r)) * 0.45;
      }
      if (b.name === 'A') {
        // spiral density waves: quasi-periodic trains with shrinking wavelength
        for (const c of [2.38, 2.45, 2.49, 2.565]) {
          const d = r - c;
          if (d > 0 && d < 0.014) fine += 0.6 * Math.exp(-d / 0.007) * Math.sin((d * 1e3) ** 1.5 * 2.0);
        }
        fine -= smoothstep(2.57, 2.61, r) * 0.3;
      }
      // brightness variations independent of tau (particle size/regolith)
      albedoVar = 0.18 * ringlets + 0.1 * broad + 0.06 * grooves;
      const t = b.tau * Math.max(0.02, 1 + b.tauVar * fine);
      tau += w * t;
      albedo += w * b.albedo * (1 + albedoVar);
      dust += w * b.dust;
      tint += w * b.tint;
      wsum += w;
    }
    if (wsum > 0) {
      albedo /= wsum;
      dust /= wsum;
      tint /= wsum;
    }
    for (const g of cfg.gaps) {
      const d = Math.abs(r - g.r) / (g.width * 0.5);
      if (d < 1.6) tau *= 1 - g.depth * (1 - smoothstep(0.75, 1.25, d));
    }
    // albedo correlates with optical depth (denser = cleaner ice)
    albedo = clamp(albedo * (0.85 + 0.15 * Math.tanh(tau)), 0, 0.9);
    data[i * 4 + 0] = tau;
    data[i * 4 + 1] = albedo;
    data[i * 4 + 2] = dust;
    data[i * 4 + 3] = tint;
  }

  // mip chain (box filter in transmittance space for tau)
  const mips: { data: Float32Array; width: number; height: number }[] = [{ data, width: N, height: 1 }];
  let prev = data;
  let w = N;
  while (w > 1) {
    const nw = w >> 1;
    const m = new Float32Array(nw * 4);
    for (let i = 0; i < nw; i++) {
      const a = i * 2 * 4;
      const b = (i * 2 + 1) * 4;
      // average transmittance for a typical slant (mu=0.5) and convert back
      const ta = Math.exp(-prev[a] * 2);
      const tb = Math.exp(-prev[b] * 2);
      m[i * 4] = -Math.log(Math.max((ta + tb) * 0.5, 1e-6)) / 2;
      for (let c = 1; c < 4; c++) m[i * 4 + c] = (prev[a + c] + prev[b + c]) * 0.5;
    }
    mips.push({ data: m, width: nw, height: 1 });
    prev = m;
    w = nw;
  }

  const tex = new THREE.DataTexture(data, N, 1, THREE.RGBAFormat, THREE.FloatType);
  tex.mipmaps = mips as unknown as THREE.CompressedTexture['mipmaps'];
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return { texture: tex, data, sample: (r: number) => {
    const u = (r - cfg.inner) / span;
    if (u <= 0 || u >= 1) return [0, 0, 0, 0];
    const i = Math.min(N - 1, Math.floor(u * N));
    return [data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]];
  } };
}
