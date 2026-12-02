// ---------------------------------------------------------------------------
// Planetary ring optics shared by orbital and ground-level views.
// The ring lies in the planet's equatorial plane (y = 0). Radial structure is
// stored in a 1D profile texture generated on the CPU (RingProfile.ts):
//   r: normal optical depth tau   g: single-scattering albedo
//   b: dust fraction (0 = icy, 1 = dusty/forward scattering)   a: tint (0..1 warm)
// ---------------------------------------------------------------------------
#ifndef RINGS_GLSL
#define RINGS_GLSL
#define HAS_RINGS

uniform sampler2D uRingProfile;
uniform vec2 uRingRange; // inner, outer radius
uniform float uRingOpacity; // global multiplier for tau (1 = physical)

vec4 ringSample(float r) {
  float u = (r - uRingRange.x) / (uRingRange.y - uRingRange.x);
  if (u <= 0.0 || u >= 1.0) return vec4(0.0);
  vec4 s = texture(uRingProfile, vec2(u, 0.5));
  s.r *= uRingOpacity;
  return s;
}

// Prefiltered sample: average the profile over a radial footprint `w` to avoid
// aliasing of fine ringlets (uses three taps + mip bias from footprint).
vec4 ringSampleFiltered(float r, float w) {
  float span = uRingRange.y - uRingRange.x;
  float lod = log2(max(w / span * 8192.0, 1.0));
  float u = (r - uRingRange.x) / span;
  if (u <= -0.01 || u >= 1.01) return vec4(0.0);
  vec4 s = textureLod(uRingProfile, vec2(clamp(u, 0.0, 1.0), 0.5), lod);
  float edge = smoothstep(0.0, 0.0005 + w / span, u) * (1.0 - smoothstep(1.0 - 0.0005 - w / span, 1.0, u));
  s.r *= uRingOpacity * edge;
  return s;
}

// Fraction of sunlight passing through the ring plane along ray p + L t.
float ringShadowAlong(vec3 p, vec3 L) {
  if (abs(L.y) < 1e-4) return 1.0;
  float t = -p.y / L.y;
  if (t <= 0.0) return 1.0;
  vec3 q = p + L * t;
  float r = length(q.xz);
  // soft penumbra: the sun is not a point; footprint grows with distance
  float w = 0.0047 * t + 0.002;
  vec4 s = ringSampleFiltered(r, w);
  return exp(-s.r / abs(L.y));
}

// Earth shadow on a point in space, including a reddened penumbra from light
// refracted/filtered through the terminator atmosphere (eclipse colour).
vec3 planetShadow(vec3 p, vec3 L) {
  float along = dot(p, L);
  if (along > 0.0) return vec3(1.0);
  float d = length(p - L * along); // distance from shadow axis
  float soft = 0.0047 * (-along) + 0.004; // penumbra width grows with distance
  float lit = smoothstep(R_PLANET - soft, R_PLANET + 80.0 * KM + soft, d);
  // atmospheric reddening in the penumbra band
  float band = smoothstep(R_PLANET - soft * 2.0, R_PLANET, d) * (1.0 - lit);
  vec3 red = vec3(0.55, 0.16, 0.05) * band * 0.6;
  return vec3(lit) + red;
}

// Ring particle phase function: icy regolith backscatters (opposition surge),
// dusty material forward scatters strongly.
float ringPhase(float cosPhase, float dust) {
  // cosPhase = dot(viewDirToEye, sunDir) style: 1 = backscatter (sun behind viewer)
  // single scattering lobes + an isotropic term standing in for multiple
  // scattering inside the optically thick layer
  float back = phaseHG(cosPhase, 0.3) * 4.0 * PI;
  float fwd = phaseHG(-cosPhase, 0.7) * 4.0 * PI;
  return 0.16 * mix(back * 0.55 + 0.75, fwd * 0.8 + 0.3, dust);
}

// Chandrasekhar-style single scattering for a slab of optical depth tau.
// mu  = |cos| of view zenith w.r.t. ring normal, mu0 = |cos| of sun zenith.
// sameSide: viewer is on the illuminated face.
vec3 ringRadiance(vec4 s, float mu, float mu0, bool sameSide, float cosPhase) {
  float tau = s.r;
  float albedo = s.g;
  float dust = s.b;
  mu = max(mu, 0.02);
  mu0 = max(mu0, 0.01);
  float P = ringPhase(cosPhase, dust);
  float I;
  if (sameSide) {
    I = albedo * P / 4.0 * mu0 / (mu0 + mu) * (1.0 - exp(-tau * (1.0 / mu + 1.0 / mu0)));
  } else {
    float a = exp(-tau / mu0);
    float b = exp(-tau / mu);
    I = abs(mu - mu0) < 1e-3 ? albedo * P / 4.0 * tau / mu * exp(-tau / mu)
                              : albedo * P / 4.0 * mu0 / (mu0 - mu) * (a - b);
    I = max(I, 0.0);
  }
  // restrained, natural ice palette: neutral white with a faint warm silicate tint
  vec3 tint = mix(vec3(0.93, 0.95, 1.0), vec3(1.0, 0.86, 0.70), s.a);
  return tint * I;
}

float ringAlpha(float tau, float mu) {
  return 1.0 - exp(-tau / max(mu, 0.02));
}

#endif
