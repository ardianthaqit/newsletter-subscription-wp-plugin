import * as THREE from 'three';
import { GLSL, glsl } from '../engine/glsl';

export interface EarthTextures {
  day: THREE.Texture;
  night: THREE.Texture;
  clouds: THREE.Texture;
  water: THREE.Texture;
  elevation: THREE.Texture;
}

/** Uniforms shared by every Earth-system material (one object, many materials). */
export function createWorldUniforms(ringProfile: THREE.Texture | null, ringRange: [number, number]) {
  return {
    uSunDir: { value: new THREE.Vector3(1, 0, 0) },
    uSunIntensity: { value: 1.0 },
    uHazeScale: { value: 1.0 },
    uRingProfile: { value: ringProfile },
    uRingRange: { value: new THREE.Vector2(ringRange[0], ringRange[1]) },
    uRingOpacity: { value: 1.0 },
    uLonOffset: { value: 0.0 },
  };
}
export type WorldUniforms = ReturnType<typeof createWorldUniforms>;

const sphereVert = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const geoCommon = /* glsl */ `
uniform float uLonOffset;
// Planet-fixed geographic UV for a unit vector (Y = north pole).
vec2 geoUV(vec3 n) {
  float lon = atan(-n.z, n.x) + uLonOffset;
  float lat = asin(clamp(n.y, -1.0, 1.0));
  return vec2(fract(lon / (2.0 * PI) + 0.5), 0.5 + lat / PI);
}
// Seam-free sampling (Tarini): pick the u-derivative that does not jump at the seam.
vec4 texGeo(sampler2D t, vec2 uv) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  vec2 uv2 = vec2(fract(uv.x + 0.5) - 0.5, uv.y);
  vec2 dx2 = dFdx(uv2), dy2 = dFdy(uv2);
  if (abs(dx2.x) + abs(dy2.x) < abs(dx.x) + abs(dy.x)) { dx = dx2; dy = dy2; }
  return textureGrad(t, uv, dx, dy);
}
`;

export function createEarth(tex: EarthTextures, U: WorldUniforms) {
  const group = new THREE.Group();
  group.name = 'Earth';

  // ---------------------------------------------------------------- surface
  const surfaceMat = new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      uDay: { value: tex.day },
      uNight: { value: tex.night },
      uClouds: { value: tex.clouds },
      uWater: { value: tex.water },
      uElev: { value: tex.elevation },
      uNightLights: { value: 1.0 },
      uBump: { value: 5.0 },
    },
    vertexShader: sphereVert,
    fragmentShader: glsl(
      GLSL.atmosphere,
      GLSL.rings,
      geoCommon,
      /* glsl */ `
      uniform sampler2D uDay, uNight, uClouds, uWater, uElev;
      uniform float uNightLights, uBump, uSunIntensity;
      uniform vec3 uSunDir;
      varying vec3 vWorld;

      float D_GGX(float NoH, float a) { float a2 = a * a; float d = NoH * NoH * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }

      void main() {
        vec3 ro = cameraPosition;
        vec3 rd = normalize(vWorld - ro);
        vec2 hit = raySphere(ro, rd, R_PLANET);
        if (hit.x > hit.y || hit.y < 0.0) discard;
        vec3 p = ro + rd * max(hit.x, 0.0);
        vec3 n = normalize(p);
        vec3 L = uSunDir;
        vec3 V = -rd;
        vec2 uv = geoUV(n);

        // --- materials
        vec3 day = texGeo(uDay, uv).rgb;
        day = pow(day, vec3(2.2));
        float water = texGeo(uWater, uv).r;
        // Blue Marble oceans are bright for print; deepen toward measured ocean albedo
        vec3 ocean = day * vec3(0.62, 0.72, 0.8);
        vec3 albedo = mix(day * vec3(1.02, 1.0, 0.95), ocean, water);
        // slight desaturation toward natural photographic response
        float lum = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
        albedo = mix(vec3(lum), albedo, 0.88);

        // --- relief normal from elevation
        vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(1e-6));
        vec3 north = cross(n, east);
        vec2 ts = vec2(1.0 / 4096.0, 1.0 / 2048.0);
        float hE = texture(uElev, uv + vec2(ts.x, 0.0)).r - texture(uElev, uv - vec2(ts.x, 0.0)).r;
        float hN = texture(uElev, uv + vec2(0.0, ts.y)).r - texture(uElev, uv - vec2(0.0, ts.y)).r;
        float coslat = max(cos(asin(n.y)), 0.05);
        float scale = 8.8 * KM * uBump;
        float dE = hE * scale / (2.0 * ts.x * 2.0 * PI * coslat);
        float dN = hN * scale / (2.0 * ts.y * PI);
        vec3 N = normalize(n - east * dE - north * dN);
        N = mix(n, N, 1.0 - water);

        // --- incoming sunlight (atmospheric transmittance, ring shadow, cloud shadow)
        vec3 Tsun = sunTransmittance(n * (1.0 + 0.2 * KM), L);
        float ringSh = ringShadowAlong(n * (1.0 + 0.5 * KM), L);
        // cloud shadow: sample cloud cover displaced toward the sun at ~6 km altitude
        vec3 toSunTan = L - n * dot(L, n);
        vec3 cs = normalize(n + toSunTan * (6.0 * KM) / max(dot(n, L), 0.08));
        float cloudShadow = 1.0 - 0.75 * smoothstep(0.1, 0.8, texture(uClouds, geoUV(cs)).r);
        vec3 E = vec3(uSunIntensity) * Tsun * ringSh * cloudShadow;

        float NoL = max(dot(N, L), 0.0);
        vec3 col = albedo / PI * NoL * E;

        // --- ocean specular (GGX, wind-roughened); produces the sun glint
        vec3 H = normalize(L + V);
        float NoV = max(dot(n, V), 1e-3);
        float NoH = max(dot(n, H), 0.0);
        float rough = 0.38;
        float F = 0.02 + 0.98 * pow(1.0 - max(dot(H, V), 0.0), 5.0);
        float k = rough * 0.5;
        float G = (NoV / (NoV * (1.0 - k) + k)) * (max(dot(n, L), 0.0) / (max(dot(n, L), 0.0) * (1.0 - k) + k));
        float spec = D_GGX(NoH, rough * rough) * F * G / (4.0 * NoV + 1e-3);
        col += water * spec * max(dot(n, L), 0.0) * E * 0.55;

        // --- skylight ambient
        col += albedo * skyAmbient(n, L) * uSunIntensity * 0.35;

        // --- city lights on the night side (sodium/LED warm white)
        float night = 1.0 - smoothstep(-0.12, 0.02, dot(n, L));
        vec3 lights = pow(max(texGeo(uNight, uv).rgb - vec3(0.035, 0.035, 0.06), 0.0), vec3(2.2));
        float cloudOver = smoothstep(0.1, 0.9, texGeo(uClouds, uv).r);
        col += lights * vec3(1.0, 0.72, 0.42) * night * uNightLights * 0.05 * (1.0 - 0.8 * cloudOver);

        gl_FragColor = vec4(col, 1.0);
      }
      `,
    ),
  });
  const surface = new THREE.Mesh(new THREE.SphereGeometry(1.0006, 256, 128), surfaceMat);
  surface.name = 'EarthSurface';
  surface.renderOrder = 0;
  group.add(surface);

  // ---------------------------------------------------------------- clouds
  const cloudMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uClouds: { value: tex.clouds } },
    vertexShader: sphereVert,
    fragmentShader: glsl(
      GLSL.atmosphere,
      GLSL.rings,
      GLSL.noise,
      geoCommon,
      /* glsl */ `
      uniform sampler2D uClouds;
      uniform float uSunIntensity;
      uniform vec3 uSunDir;
      varying vec3 vWorld;
      const float R_CLOUD = 1.0 + 9.0 * KM;
      void main() {
        vec3 ro = cameraPosition;
        vec3 rd = normalize(vWorld - ro);
        vec2 hit = raySphere(ro, rd, R_CLOUD);
        if (hit.x > hit.y || hit.y < 0.0) discard;
        vec3 p = ro + rd * max(hit.x, 0.0);
        // do not draw cloud shell behind the planet
        vec2 ph = raySphere(ro, rd, R_PLANET);
        vec3 n = normalize(p);
        vec2 uv = geoUV(n);
        float c = texGeo(uClouds, uv).r;
        // break up texel structure with fine, deterministic detail
        float detail = fbm3(n * 900.0, 4);
        c = clamp(c + (detail - 0.5) * 0.25 * c, 0.0, 1.0);
        float a = smoothstep(0.06, 0.85, c);
        a = pow(a, 1.15) * 0.97;
        if (a < 0.002) discard;
        vec3 L = uSunDir;
        vec3 Tsun = sunTransmittance(n * R_CLOUD, L);
        float ringSh = ringShadowAlong(p, L);
        float NoL = dot(n, L);
        // thick clouds: wrapped diffuse + darker bases toward the terminator
        float diff = clamp((NoL + 0.08) / 1.08, 0.0, 1.0);
        float thick = mix(0.75, 1.0, smoothstep(0.3, 0.9, c));
        vec3 col = vec3(0.92) / PI * diff * thick * Tsun * ringSh * uSunIntensity;
        col += vec3(0.92) * skyAmbient(n, L) * uSunIntensity * 0.3;
        gl_FragColor = vec4(col * a, a);
      }
      `,
    ),
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.0 + 9.5 / 6371, 256, 128), cloudMat);
  clouds.name = 'EarthClouds';
  clouds.renderOrder = 1;
  group.add(clouds);

  // ---------------------------------------------------------------- atmosphere
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uSteps: { value: 16 } },
    vertexShader: sphereVert,
    fragmentShader: glsl(
      GLSL.atmosphere,
      GLSL.rings,
      /* glsl */ `
      uniform float uSunIntensity;
      uniform vec3 uSunDir;
      uniform int uSteps;
      varying vec3 vWorld;
      void main() {
        vec3 ro = cameraPosition;
        vec3 rd = normalize(vWorld - ro);
        vec2 a = raySphere(ro, rd, R_ATMOS);
        if (a.x > a.y || a.y < 0.0) discard;
        float t0 = max(a.x, 0.0);
        float t1 = a.y;
        vec2 pl = raySphere(ro, rd, R_PLANET);
        if (pl.x < pl.y && pl.x > 0.0) t1 = min(t1, pl.x);
        vec3 T;
        vec3 S = integrateScattering(ro, rd, t0, t1, uSunDir, uSteps, T);
        float tAvg = dot(T, vec3(0.3333));
        gl_FragColor = vec4(S * uSunIntensity, tAvg);
      }
      `,
    ),
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.FrontSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.SrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(1.0 + 82 / 6371, 256, 128), atmoMat);
  atmosphere.name = 'Atmosphere';
  atmosphere.renderOrder = 3;
  group.add(atmosphere);

  return { group, surface, clouds, atmosphere, materials: { surfaceMat, cloudMat, atmoMat } };
}

/** The Sun: limb-darkened disk, reddened per pixel by the atmosphere it is seen through. */
export function createSun(U: WorldUniforms, distance = 60) {
  const angularRadius = THREE.MathUtils.degToRad(0.2666);
  const size = distance * Math.tan(angularRadius) * 8; // quad covers disk + aureole
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uDiskRadius: { value: angularRadius }, uSunBoost: { value: 1.0 } },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: glsl(
      GLSL.atmosphere,
      GLSL.rings,
      /* glsl */ `
      uniform vec3 uSunDir;
      uniform float uSunIntensity, uDiskRadius, uSunBoost;
      varying vec3 vWorld;
      void main() {
        vec3 ro = cameraPosition;
        vec3 rd = normalize(vWorld - ro);
        float ang = acos(clamp(dot(rd, uSunDir), -1.0, 1.0));
        float x = ang / uDiskRadius;
        // limb darkening (Neckel & Labs style, simplified)
        float mu = sqrt(max(0.0, 1.0 - x * x));
        float limb = 0.3 + 0.93 * mu - 0.23 * mu * mu;
        float disk = (1.0 - smoothstep(0.96, 1.02, x)) * limb;
        float radiance = uSunIntensity / (PI * uDiskRadius * uDiskRadius) * 0.02 * uSunBoost;
        // atmospheric transmittance along this ray (if it passes through the limb)
        vec3 T = vec3(1.0);
        vec2 a = raySphere(ro, rd, R_ATMOS);
        if (a.x < a.y && a.y > 0.0) {
          vec2 pl = raySphere(ro, rd, R_PLANET);
          if (pl.x < pl.y && pl.x > 0.0) discard;
          vec3 depth = vec3(0.0);
          float t0 = max(a.x, 0.0), t1 = a.y;
          for (int i = 0; i < 24; i++) {
            float t = mix(t0, t1, (float(i) + 0.5) / 24.0);
            depth += atmoDensity(max(length(ro + rd * t) - R_PLANET, 0.0)) * (t1 - t0) / 24.0;
          }
          T = exp(-extinctionFromDepth(depth));
        }
        vec3 col = vec3(1.0, 0.96, 0.9) * radiance * disk * T;
        if (disk <= 0.0) discard;
        gl_FragColor = vec4(col, 1.0);
      }
      `,
    ),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  mesh.name = 'Sun';
  mesh.renderOrder = 4;
  mesh.frustumCulled = false;
  const update = (camera: THREE.Camera) => {
    const dir = (U.uSunDir.value as THREE.Vector3).clone();
    mesh.position.copy(camera.position).addScaledVector(dir, distance);
    mesh.lookAt(camera.position);
  };
  return { mesh, material: mat, update };
}

/** Deterministic star field with a realistic magnitude distribution (mostly faint). */
export function createStars(seed = 3, count = 9000, radius = 80) {
  let s = seed >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = rand() * 2 - 1;
    const th = rand() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    pos.set([r * Math.cos(th) * radius, u * radius, r * Math.sin(th) * radius], i * 3);
    // magnitude: N(<m) ~ 10^(0.5 m) -> most stars near the faint limit
    const m = 6.5 - Math.log10(1 + rand() * 300) * 2.2;
    const flux = Math.pow(10, -0.4 * (m - 1.0)) * 0.0045;
    const temp = rand();
    const c = temp < 0.15 ? [1.0, 0.82, 0.66] : temp < 0.4 ? [1.0, 0.95, 0.88] : temp < 0.85 ? [0.95, 0.97, 1.0] : [0.8, 0.87, 1.0];
    col.set([c[0] * flux, c[1] * flux, c[2] * flux], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uPixel: { value: 1.0 }, uStarGain: { value: 1.0 } },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      varying vec3 vCol;
      uniform float uPixel, uStarGain;
      void main() {
        vCol = color * uStarGain;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = 2.2 * uPixel;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float g = exp(-dot(d, d) * 18.0);
        gl_FragColor = vec4(vCol * g * 3.0, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(g, mat);
  points.name = 'Stars';
  points.renderOrder = -10;
  points.frustumCulled = false;
  return { points, material: mat };
}
