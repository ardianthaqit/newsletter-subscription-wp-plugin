// Procedural mountain height field (km). Deterministic, shared by the GPU
// height-map generator and the probe pass that the camera uses for clearance.
#ifndef TERRAIN_HEIGHT_GLSL
#define TERRAIN_HEIGHT_GLSL

uniform vec2 uViewDir;      // horizontal view direction (x = east, y = south)
uniform vec3 uMassifs[4];   // (x, z, amplitude) km
uniform vec3 uMassifR;      // radii of massifs (first three)

// eroded fBm: gradient-damped octaves (smooth valleys, sharp crests)
float erodedFbm(vec2 q) {
  float a = 0.0, b = 1.0;
  vec2 d = vec2(0.0);
  mat2 m = mat2(1.6, -1.2, 1.2, 1.6);
  for (int i = 0; i < 11; i++) {
    vec3 n = noised(q);
    d += n.yz;
    a += b * n.x / (1.0 + dot(d, d));
    b *= 0.5;
    q = m * q + vec2(3.7, 1.3);
  }
  return a;
}

float ridged(vec2 q) {
  float s = 0.0, a = 0.5, prev = 1.0;
  for (int i = 0; i < 9; i++) {
    float n = 1.0 - abs(noised(q).x * 1.6);
    n = n * n;
    s += n * a * prev;
    prev = clamp(n * 1.4, 0.0, 1.0);
    a *= 0.5;
    q = mat2(1.7, -1.1, 1.1, 1.7) * q + vec2(5.1, 2.9);
  }
  return s;
}

float terrainHeight(vec2 p) {
  vec2 q = p / 26.0;
  vec2 w = vec2(noised(q * 0.6 + vec2(3.1, 1.7)).x, noised(q * 0.6 - vec2(7.3, 2.2)).x);
  q += w * 0.55;
  float e = erodedFbm(q);
  float r = ridged(p / 17.0 + w * 0.8);
  float h = 0.9 + e * 1.4 + r * 1.8;
  // named massifs give the composition its anchors
  for (int i = 0; i < 3; i++) {
    vec2 c = uMassifs[i].xy;
    float rr = uMassifR[i];
    // cone-like profile with ridged modulation: sharp summits, fluted flanks
    float d = length(p - c) / rr;
    float k = exp(-d * 1.5) * (1.0 - 0.15 * d) ;
    k = max(k, 0.0);
    h += uMassifs[i].z * k * (0.3 + 0.85 * r);
  }
  // a broad valley opening in front of the viewpoint (depth & haze layering)
  vec2 dir = normalize(uViewDir);
  float along = dot(p, dir);
  float across = dot(p, vec2(-dir.y, dir.x));
  float valley = exp(-pow(across / 5.5, 2.0)) * smoothstep(1.0, 4.0, along) * (1.0 - smoothstep(16.0, 30.0, along));
  h -= valley * 1.6;
  // the viewpoint itself sits on a modest shoulder
  h += uMassifs[3].z * exp(-dot(p - uMassifs[3].xy, p - uMassifs[3].xy) / 1.2);
  return h;
}

#endif
