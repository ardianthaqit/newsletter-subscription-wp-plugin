import * as THREE from 'three';
import { GLSL, glsl } from '../engine/glsl';
import type { WorldUniforms } from './Earth';
import type { RingSystemConfig } from './RingProfile';
import { rng } from '../engine/math';

/**
 * Planetary ring system for orbital views:
 *  - a procedural, physically lit annulus (unresolved particle ensemble),
 *    rendered in two passes (behind / in front of the planet) for correct
 *    compositing with the atmosphere;
 *  - a resolved particle field (instanced rock/ice geometry + impostor points)
 *    that is only populated near a region of interest for close fly-overs.
 */
export function createRingSystem(cfg: RingSystemConfig, U: WorldUniforms) {
  const group = new THREE.Group();
  group.name = 'Rings';

  const geo = new THREE.RingGeometry(cfg.inner, cfg.outer, 1024, 24);
  geo.rotateX(-Math.PI / 2); // into the equatorial (XZ) plane

  const makeMat = (pass: number) =>
    new THREE.ShaderMaterial({
      uniforms: { ...U, uPass: { value: pass }, uEarthshine: { value: 1.0 } },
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
        GLSL.noise,
        /* glsl */ `
        uniform vec3 uSunDir;
        uniform float uSunIntensity, uEarthshine;
        uniform int uPass;
        varying vec3 vWorld;
        void main() {
          vec3 p = vWorld;
          // pass 0: ring behind the planet's centre plane, pass 1: in front
          float side = dot(p - cameraPosition, normalize(-cameraPosition)) - length(cameraPosition);
          if ((uPass == 0 && side < 0.0) || (uPass == 1 && side >= 0.0)) discard;
          // hidden behind the planet disk?
          vec3 rd = normalize(p - cameraPosition);
          vec2 pl = raySphere(cameraPosition, rd, R_PLANET);
          float dist = length(p - cameraPosition);
          if (pl.x < pl.y && pl.x > 0.0 && pl.x < dist) discard;

          float r = length(p.xz);
          float w = max(fwidth(r), 1e-6) * 1.2;
          vec4 s = ringSampleFiltered(r, w);
          // azimuthal clumping (self-gravity wakes) – very subtle brightness texture
          float az = atan(p.z, p.x);
          float wake = vnoise3(vec3(r * 2600.0, az * 60.0, 0.0)) * 0.5 + vnoise3(vec3(r * 700.0, az * 14.0, 4.0)) * 0.5;
          s.r *= mix(0.9, 1.1, wake);

          vec3 V = normalize(cameraPosition - p);
          vec3 L = uSunDir;
          float mu = abs(V.y);
          float mu0 = abs(L.y);
          bool same = (V.y * L.y) > 0.0;
          float cosPhase = dot(V, L);
          vec3 shadow = planetShadow(p, L);
          vec3 rad = ringRadiance(s, mu, mu0, same, cosPhase) * shadow * uSunIntensity;

          // earthshine: sunlit Earth illuminates the rings (most visible inside the shadow)
          float dE = length(p);
          float omega = 1.0 / (dE * dE);
          float litFrac = 0.5 + 0.5 * dot(-normalize(p), L);
          float eshine = 0.3 * omega * litFrac * 0.25;
          rad += vec3(0.55, 0.7, 1.0) * s.g * eshine * (1.0 - exp(-s.r / max(mu, 0.05))) * uSunIntensity * uEarthshine;

          float alpha = ringAlpha(s.r, mu);
          gl_FragColor = vec4(rad, alpha);
        }
        `,
      ),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      extensions: { derivatives: true } as never,
    });

  const far = new THREE.Mesh(geo, makeMat(0));
  far.name = 'RingsFar';
  far.renderOrder = 2; // before atmosphere
  const near = new THREE.Mesh(geo, makeMat(1));
  near.name = 'RingsNear';
  near.renderOrder = 5; // after atmosphere
  group.add(far, near);

  return { group, far, near };
}

export interface ParticleRegion {
  rMin: number;
  rMax: number;
  azMin: number; // radians, atan2(z, x)
  azMax: number;
  count: number;
  rocks: number;
  thickness: number; // vertical half-thickness of the particle slab
  sizeMin: number;
  sizeMax: number;
}

/**
 * Resolved ring particles. Density follows the ring optical depth profile so
 * gaps and dense bands stay consistent with the unresolved annulus.
 */
export function createRingParticles(
  cfg: RingSystemConfig,
  U: WorldUniforms,
  profile: (r: number) => number[],
  region: ParticleRegion,
  seed = 11,
) {
  const rand = rng(seed);
  const group = new THREE.Group();
  group.name = 'RingParticles';

  const pickPoint = () => {
    for (let k = 0; k < 64; k++) {
      // area-uniform in the annular sector
      const r = Math.sqrt(region.rMin ** 2 + rand() * (region.rMax ** 2 - region.rMin ** 2));
      const tau = profile(r)[0];
      const keep = 1 - Math.exp(-tau * 1.4);
      if (rand() < keep) {
        const a = region.azMin + rand() * (region.azMax - region.azMin);
        return { r, a, tau };
      }
    }
    return null;
  };

  // ---- impostor points (the bulk of resolved particles)
  const pPos: number[] = [];
  const pAttr: number[] = [];
  for (let i = 0; i < region.count; i++) {
    const q = pickPoint();
    if (!q) continue;
    const y = (rand() + rand() + rand() - 1.5) * 0.66 * region.thickness;
    pPos.push(q.r * Math.cos(q.a), y, q.r * Math.sin(q.a));
    // power-law size distribution (many small, few large), dN/da ~ a^-3
    const u = rand();
    const sz = region.sizeMin / Math.sqrt(1 - u * (1 - (region.sizeMin / region.sizeMax) ** 2));
    pAttr.push(sz, rand(), profile(q.r)[3]);
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(pPos, 3));
  pg.setAttribute('aData', new THREE.Float32BufferAttribute(pAttr, 3));
  const pMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uViewportH: { value: 1920 }, uFovScale: { value: 1 }, uFade: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 aData;
      uniform float uViewportH, uFovScale;
      varying vec3 vWorld;
      varying vec3 vData;
      varying float vSize;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vData = aData;
        vec4 mv = viewMatrix * wp;
        gl_Position = projectionMatrix * mv;
        float px = aData.x / -mv.z * uViewportH * uFovScale;
        vSize = px;
        gl_PointSize = clamp(px * 2.0, 1.5, 96.0);
      }`,
    fragmentShader: glsl(
      GLSL.atmosphere,
      GLSL.rings,
      /* glsl */ `
      uniform vec3 uSunDir;
      uniform float uSunIntensity, uFade;
      varying vec3 vWorld;
      varying vec3 vData;
      varying float vSize;
      void main() {
        vec2 d = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(d, d);
        if (r2 > 1.0) discard;
        // lumpy silhouette for irregular ice chunks
        float ang = atan(d.y, d.x);
        float lump = 1.0 - 0.18 * (0.5 + 0.5 * sin(ang * 3.0 + vData.y * 40.0)) - 0.1 * sin(ang * 5.0 + vData.y * 13.0);
        if (sqrt(r2) > lump) discard;
        // sphere-impostor normal in view space -> world approximation
        vec3 nV = vec3(d, sqrt(max(0.0, 1.0 - r2)));
        vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 camF = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        vec3 n = normalize(camR * nV.x + camU * nV.y + camF * nV.z);
        vec3 L = uSunDir;
        vec3 sh = planetShadow(vWorld, L);
        // particles below the ring mid-plane are shadowed by the ring layer itself
        float selfSh = vWorld.y * L.y < 0.0 ? 0.6 : 1.0;
        float ndl = dot(n, L);
        float diff = max(ndl * 0.85 + 0.15, 0.0);
        float albedo = 0.2 * mix(0.75, 1.15, vData.y); // matches the slab brightness of the unresolved ring
        vec3 tint = mix(vec3(0.93, 0.95, 1.0), vec3(1.0, 0.86, 0.70), vData.z);
        vec3 col = tint * albedo / PI * diff * sh * selfSh * uSunIntensity;
        // icy specular sparkle
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 H = normalize(L + V);
        col += vec3(0.04) * pow(max(dot(n, H), 0.0), 60.0) * sh * selfSh * uSunIntensity * 3.0;
        // earthshine fill
        col += tint * 0.0025 * max(dot(n, -normalize(vWorld)), 0.0) * uSunIntensity;
        // sub-pixel particles: energy-conserving fade instead of aliasing
        float cover = clamp(vSize * 2.0 / 1.5, 0.0, 1.0);
        float dCam = length(cameraPosition - vWorld);
        float a = cover * uFade * (1.0 - smoothstep(0.05, 0.16, dCam));
        gl_FragColor = vec4(col * a, a);
      }
      `,
    ),
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const pMatFade = pMat.uniforms.uFade;
  const points = new THREE.Points(pg, pMat);
  points.name = 'RingParticlePoints';
  points.renderOrder = 6;
  points.frustumCulled = false;
  group.add(points);

  // ---- instanced rock/ice chunks (largest particles, true geometry)
  const rockGeo = new THREE.IcosahedronGeometry(1, 2);
  {
    // deterministic lumpy deformation
    const pos = rockGeo.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    const rr = rng(seed + 5);
    const lobes = Array.from({ length: 5 }, () => new THREE.Vector3(rr() - 0.5, rr() - 0.5, rr() - 0.5).normalize());
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      let k = 1;
      for (const l of lobes) k += 0.18 * Math.pow(Math.max(0, v.dot(l)), 3) - 0.05;
      v.multiplyScalar(k);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    rockGeo.computeVertexNormals();
  }
  const rockMat = new THREE.ShaderMaterial({
    uniforms: { ...U, uFade: pMatFade },
    vertexShader: /* glsl */ `
      uniform float uFade;
      varying vec3 vN;
      varying vec3 vWorld;
      varying float vSeed;
      void main() {
        vec4 c = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float dCam = length(cameraPosition - c.xyz);
        float k = (1.0 - smoothstep(0.04, 0.09, dCam)) * uFade;
        vec4 wp = modelMatrix * instanceMatrix * vec4(position * k, 1.0);
        vWorld = wp.xyz;
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vSeed = fract(float(gl_InstanceID) * 0.6180339);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: glsl(
      GLSL.atmosphere,
      GLSL.rings,
      GLSL.noise,
      /* glsl */ `
      uniform vec3 uSunDir;
      uniform float uSunIntensity;
      varying vec3 vN;
      varying vec3 vWorld;
      varying float vSeed;
      void main() {
        vec3 L = uSunDir;
        vec3 n = normalize(vN);
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 sh = planetShadow(vWorld, L);
        float selfSh = vWorld.y * L.y < 0.0 ? 0.6 : 1.0;
        // frosty regolith: mostly water ice with darker silicate inclusions
        float grit = fbm3(vWorld * 9000.0 + vSeed * 50.0, 4);
        vec3 albedo = mix(vec3(0.70, 0.72, 0.75), vec3(0.42, 0.37, 0.32), smoothstep(0.45, 0.75, grit) * (0.4 + 0.6 * vSeed));
        float diff = max(dot(n, L), 0.0);
        // Oren-Nayar-ish flattening for rough ice
        diff = mix(diff, sqrt(diff), 0.35);
        vec3 col = albedo * 0.35 / PI * (0.25 + 0.75 * diff) * sh * selfSh * uSunIntensity;
        vec3 H = normalize(L + V);
        col += vec3(0.05) * pow(max(dot(n, H), 0.0), 40.0) * sh * selfSh * uSunIntensity;
        col += albedo * 0.003 * max(dot(n, -normalize(vWorld)), 0.0) * uSunIntensity;
        gl_FragColor = vec4(col, 1.0);
      }
      `,
    ),
  });
  const rockList: THREE.Matrix4[] = [];
  const m = new THREE.Matrix4();
  const qn = new THREE.Quaternion();
  for (let i = 0; i < region.rocks; i++) {
    const q = pickPoint();
    if (!q) continue;
    const y = (rand() + rand() + rand() - 1.5) * 0.5 * region.thickness;
    const u = rand();
    const sz = (region.sizeMax * 0.6) / Math.sqrt(1 - u * 0.9);
    qn.setFromEuler(new THREE.Euler(rand() * 6.28, rand() * 6.28, rand() * 6.28));
    const sc = new THREE.Vector3(sz * (0.8 + rand() * 0.5), sz * (0.6 + rand() * 0.4), sz * (0.8 + rand() * 0.5));
    m.compose(new THREE.Vector3(q.r * Math.cos(q.a), y, q.r * Math.sin(q.a)), qn, sc);
    rockList.push(m.clone());
  }
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockList.length);
  rockList.forEach((mm, i) => rocks.setMatrixAt(i, mm));
  rocks.instanceMatrix.needsUpdate = true;
  rocks.name = 'RingRocks';
  rocks.renderOrder = 6;
  rocks.frustumCulled = false;
  group.add(rocks);

  return { group, points, rocks, pointMaterial: pMat };
}
