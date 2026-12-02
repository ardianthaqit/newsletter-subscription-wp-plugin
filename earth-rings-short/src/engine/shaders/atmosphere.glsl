// ---------------------------------------------------------------------------
// Physically based single-scattering atmosphere (Rayleigh + Mie + ozone).
// Units: planet radius = 1.0  (1 unit = 6371 km). Coefficients converted from
// per-km values (Bruneton / Hillaire Earth presets) by multiplying with 6371.
// ---------------------------------------------------------------------------
#ifndef ATMOSPHERE_GLSL
#define ATMOSPHERE_GLSL

#define PI 3.14159265359
const float KM = 1.0 / 6371.0;
const float R_PLANET = 1.0;
const float R_ATMOS = 1.0 + 80.0 * KM;
const float H_RAY = 8.0 * KM;
const float H_MIE = 1.2 * KM;
const vec3 BETA_RAY = vec3(5.802e-3, 13.558e-3, 33.100e-3) * 6371.0;
const float BETA_MIE_S = 3.996e-3 * 6371.0;
const float BETA_MIE_E = 4.440e-3 * 6371.0;
const vec3 BETA_OZONE = vec3(0.650e-3, 1.881e-3, 0.085e-3) * 6371.0;
const float MIE_G = 0.78;

uniform float uHazeScale; // >1 thickens aerosols (artistic but physical: turbidity)

// Ray-sphere: returns (t0, t1); t0 > t1 when no hit.
vec2 raySphere(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - r * r;
  float h = b * b - c;
  if (h < 0.0) return vec2(1e20, -1e20);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}

float phaseRayleigh(float mu) { return 3.0 / (16.0 * PI) * (1.0 + mu * mu); }
float phaseHG(float mu, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-4), 1.5));
}
// Cornette-Shanks (better forward peak for Mie)
float phaseMie(float mu, float g) {
  float g2 = g * g;
  return 3.0 / (8.0 * PI) * ((1.0 - g2) * (1.0 + mu * mu)) /
         ((2.0 + g2) * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-4), 1.5));
}

// densities at altitude h (units of planet radius)
vec3 atmoDensity(float h) {
  float hr = exp(-h / H_RAY);
  float hm = exp(-h / H_MIE);
  float hkm = h / KM;
  float oz = max(0.0, 1.0 - abs(hkm - 25.0) / 15.0);
  return vec3(hr, hm, oz);
}

vec3 extinctionFromDepth(vec3 d) {
  return BETA_RAY * d.x + BETA_MIE_E * uHazeScale * d.y + BETA_OZONE * d.z;
}

// Chapman-function approximation (Schueler) for the optical depth from a point
// at radius r toward space, evaluated in log-space to stay finite for rays that
// graze below the horizon. Returns optical depth / scale height units * H.
float chapmanDepth(float r, float mu, float H) {
  float x = r / H;
  float c = sqrt(1.5707963 * x);
  float h = r - R_PLANET;
  if (mu >= 0.0) {
    return H * exp(-h / H) * c / ((c - 1.0) * mu + 1.0);
  }
  float sinChi = sqrt(max(0.0, 1.0 - mu * mu));
  float a = H * exp(-h / H) * c / ((c - 1.0) * mu - 1.0);
  // exp(x - x sinChi) * exp(-h/H) = exp((R_PLANET - r sinChi) / H)
  float e = min((R_PLANET - r * sinChi) / H, 30.0);
  return a + H * 2.0 * c * exp(e) * sqrt(sinChi);
}

// Optical depth from point p (|p|>=1) to space along direction d.
vec3 opticalDepthToSpace(vec3 p, vec3 d) {
  float r = max(length(p), R_PLANET);
  float mu = dot(p, d) / r;
  float dR = chapmanDepth(r, mu, H_RAY);
  float dM = chapmanDepth(r, mu, H_MIE);
  float h = r - R_PLANET;
  // ozone: thin layer, airmass from the Rayleigh column ratio
  float am = dR / max(H_RAY * exp(-h / H_RAY), 1e-12);
  float dO = 9.0 * KM * min(am, 40.0) * (h < 40.0 * KM ? 1.0 : exp(-(h - 40.0 * KM) / (8.0 * KM)));
  return vec3(dR, dM, dO);
}

vec3 sunTransmittance(vec3 p, vec3 L) {
  vec3 od = opticalDepthToSpace(p, L);
  vec3 T = exp(-extinctionFromDepth(od));
  // Planet occlusion with a soft edge: altitude of the sun ray's closest approach
  float along = dot(p, L);
  if (along < 0.0) {
    float dmin = length(p - L * along);
    T *= smoothstep(R_PLANET - 1.5 * KM, R_PLANET + 1.0 * KM, dmin);
  }
  return T;
}

// Implemented in rings.glsl (or noRings.glsl for ring-less worlds).
float ringShadowAlong(vec3 p, vec3 L);

// Single scattering along a view ray. Returns in-scattered radiance (per unit
// sun irradiance) and the view transmittance via `transmittance`.
vec3 integrateScattering(vec3 ro, vec3 rd, float tStart, float tEnd, vec3 L,
                         int steps, out vec3 transmittance) {
  float mu = dot(rd, L);
  float pR = phaseRayleigh(mu);
  float pM = phaseMie(mu, MIE_G);
  vec3 sumR = vec3(0.0);
  vec3 sumM = vec3(0.0);
  vec3 depth = vec3(0.0);
  // Samples cluster around the point of closest approach to the planet centre
  // (densest air on grazing/limb rays) and toward the start (ground views).
  float tc = clamp(-dot(ro, rd), tStart, tEnd);
  float lenA = tc - tStart;
  float lenB = tEnd - tc;
  int nA = int(float(steps) * clamp(lenA / max(lenA + lenB, 1e-9), 0.0, 1.0) + 0.5);
  nA = (lenA > 1e-9) ? max(nA, 2) : 0;
  int nB = max(steps - nA, 2);
  float prevT = tStart;
  for (int i = 0; i < 96; i++) {
    if (i >= nA + nB) break;
    float tNext;
    if (i < nA) {
      // segment A: approach tc with samples densifying toward tc
      float s = (float(i) + 1.0) / float(nA);
      tNext = tc - lenA * (1.0 - s) * (1.0 - s);
    } else {
      // segment B: leave tc with samples densest near tc
      float s = (float(i - nA) + 1.0) / float(nB);
      tNext = tc + lenB * s * s;
    }
    float tMid = 0.5 * (prevT + tNext);
    float dt = tNext - prevT;
    prevT = tNext;
    if (dt <= 0.0) continue;
    vec3 p = ro + rd * tMid;
    float h = length(p) - R_PLANET;
    vec3 dens = atmoDensity(max(h, 0.0)) * dt;
    vec3 Tview = exp(-extinctionFromDepth(depth + dens * 0.5));
    depth += dens;
    vec3 Tsun = sunTransmittance(p, L) * ringShadowAlong(p, L);
    vec3 w = Tview * Tsun;
    sumR += w * dens.x;
    sumM += w * dens.y;
  }
  transmittance = exp(-extinctionFromDepth(depth));
  return sumR * BETA_RAY * pR + sumM * BETA_MIE_S * uHazeScale * pM;
}

// Cheap ambient sky irradiance on a surface (approximate, for fill light).
vec3 skyAmbient(vec3 n, vec3 L) {
  float s = dot(n, L);
  vec3 blue = vec3(0.045, 0.085, 0.17);
  return blue * smoothstep(-0.25, 0.35, s) + vec3(0.02, 0.012, 0.006) * smoothstep(-0.15, 0.05, s) * (1.0 - smoothstep(0.05, 0.4, s));
}

#endif
