import * as THREE from 'three';
import { GLSL, glsl } from '../engine/glsl';
import terrainHeight from '../engine/shaders/terrainHeight.glsl?raw';

export interface TerrainConfig {
  viewDir: THREE.Vector2; // horizontal composition axis (x = east, y = south)
  massifs: [number, number, number][]; // 4 entries: x, z, amplitude (km); 4th = viewpoint shoulder
  massifRadii: [number, number, number];
  nearSize: number; // km covered by the detailed height map
  nearCenter: THREE.Vector2;
  farSize: number; // km covered by the coarse height map
  nearRes: number;
  farRes: number;
}

const fsVert = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/**
 * Procedural terrain: height maps are generated once on the GPU from the
 * shared height function; a camera-centred radial mesh samples them with
 * distance-limited detail, Earth curvature and a smooth near/far blend.
 */
export class Terrain {
  readonly nearMap: THREE.WebGLRenderTarget;
  readonly farMap: THREE.WebGLRenderTarget;
  readonly heightUniforms: Record<string, THREE.IUniform>;
  mesh!: THREE.Mesh;
  material!: THREE.ShaderMaterial;

  constructor(private renderer: THREE.WebGLRenderer, readonly cfg: TerrainConfig) {
    const mk = (res: number) =>
      new THREE.WebGLRenderTarget(res, res, {
        type: THREE.FloatType,
        format: THREE.RedFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        wrapS: THREE.ClampToEdgeWrapping,
        wrapT: THREE.ClampToEdgeWrapping,
        depthBuffer: false,
        generateMipmaps: false,
      });
    this.nearMap = mk(cfg.nearRes);
    this.farMap = mk(cfg.farRes);
    this.heightUniforms = {
      uViewDir: { value: cfg.viewDir.clone() },
      uMassifs: { value: cfg.massifs.map((m) => new THREE.Vector3(...m)) },
      uMassifR: { value: new THREE.Vector3(...cfg.massifRadii) },
    };
    this.generate();
  }

  private generate() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.heightUniforms, uCenter: { value: new THREE.Vector2() }, uSize: { value: 1 } },
      vertexShader: fsVert,
      fragmentShader: glsl(GLSL.noise, terrainHeight, /* glsl */ `
        uniform vec2 uCenter; uniform float uSize; varying vec2 vUv;
        void main() {
          vec2 p = uCenter + (vUv - 0.5) * uSize;
          gl_FragColor = vec4(terrainHeight(p), 0.0, 0.0, 1.0);
        }`),
      depthTest: false,
      depthWrite: false,
    });
    const scene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    scene.add(quad);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const run = (rt: THREE.WebGLRenderTarget, c: THREE.Vector2, size: number) => {
      mat.uniforms.uCenter.value.copy(c);
      mat.uniforms.uSize.value = size;
      // tiled generation: keeps each software-GPU draw call short
      const tile = 256;
      const gl = this.renderer.getContext();
      rt.scissorTest = true;
      for (let y = 0; y < rt.height; y += tile) {
        for (let x = 0; x < rt.width; x += tile) {
          rt.scissor.set(x, y, Math.min(tile, rt.width - x), Math.min(tile, rt.height - y));
          this.renderer.setRenderTarget(rt);
          this.renderer.render(scene, cam);
          gl.flush();
        }
      }
      rt.scissorTest = false;
      gl.finish();
    };
    run(this.nearMap, this.cfg.nearCenter, this.cfg.nearSize);
    run(this.farMap, new THREE.Vector2(0, 0), this.cfg.farSize);
    this.renderer.setRenderTarget(null);
    mat.dispose();
  }

  /** Evaluate the exact height function at arbitrary points (GPU probe + readback). */
  probe(points: THREE.Vector2[]): number[] {
    const n = points.length;
    const data = new Float32Array(n * 4);
    points.forEach((p, i) => data.set([p.x, p.y, 0, 0], i * 4));
    const inTex = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat, THREE.FloatType);
    inTex.needsUpdate = true;
    const rt = new THREE.WebGLRenderTarget(n, 1, { type: THREE.FloatType, format: THREE.RGBAFormat, depthBuffer: false });
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...this.heightUniforms, tIn: { value: inTex } },
      vertexShader: fsVert,
      fragmentShader: glsl(GLSL.noise, terrainHeight, /* glsl */ `
        uniform sampler2D tIn; varying vec2 vUv;
        void main() {
          vec2 p = texelFetch(tIn, ivec2(gl_FragCoord.xy), 0).xy;
          gl_FragColor = vec4(terrainHeight(p), 0.0, 0.0, 1.0);
        }`),
      depthTest: false,
      depthWrite: false,
    });
    const scene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    scene.add(quad);
    this.renderer.setRenderTarget(rt);
    this.renderer.render(scene, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1));
    const out = new Float32Array(n * 4);
    this.renderer.readRenderTargetPixels(rt, 0, 0, n, 1, out);
    this.renderer.setRenderTarget(null);
    rt.dispose();
    mat.dispose();
    inTex.dispose();
    return Array.from({ length: n }, (_, i) => out[i * 4]);
  }

  /** Build the radial terrain mesh + material. */
  build(sharedUniforms: Record<string, THREE.IUniform>, sector: [number, number]) {
    const rings = 330;
    const segs = 640;
    const r0 = 0.03;
    const growth = Math.pow(500 / r0, 1 / (rings - 1));
    const pos = new Float32Array(rings * (segs + 1) * 3);
    let k = 0;
    for (let i = 0; i < rings; i++) {
      const r = r0 * Math.pow(growth, i);
      for (let j = 0; j <= segs; j++) {
        const a = sector[0] + ((sector[1] - sector[0]) * j) / segs; // azimuth from north, clockwise
        pos[k++] = r * Math.sin(a);
        pos[k++] = 0;
        pos[k++] = -r * Math.cos(a);
      }
    }
    const idx: number[] = [];
    for (let i = 0; i < rings - 1; i++) {
      for (let j = 0; j < segs; j++) {
        const a = i * (segs + 1) + j;
        const b = a + segs + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    // the inner disc (below the camera)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);

    const heightSample = /* glsl */ `
      uniform sampler2D uNear, uFar;
      uniform vec2 uNearCenter; uniform float uNearSize, uFarSize;
      float sampleNear(vec2 p) { return texture(uNear, (p - uNearCenter) / uNearSize + 0.5).r; }
      float sampleFar(vec2 p) { return texture(uFar, p / uFarSize + 0.5).r; }
      float nearWeight(vec2 p) {
        vec2 u = abs((p - uNearCenter) / uNearSize);
        return 1.0 - smoothstep(0.42, 0.49, max(u.x, u.y));
      }
      // fine detail (sub-texel), fades with distance to stay alias-free
      float detailH(vec2 p, float dist) {
        float f = 1.0 - smoothstep(6.0, 14.0, dist);
        if (f <= 0.0) return 0.0;
        float r = 1.0 - abs(noised(p / 0.35).x * 1.5);
        float h = r * r * 0.07 + noised(p / 0.12 + 3.0).x * 0.03 + noised(p / 0.04 + 7.0).x * 0.008;
        return h * f;
      }
      float heightAt(vec2 p, float dist) {
        float w = nearWeight(p);
        float h = mix(sampleFar(p), sampleNear(p), w);
        return h + detailH(p, dist);
      }
    `;

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        ...sharedUniforms,
        uNear: { value: this.nearMap.texture },
        uFar: { value: this.farMap.texture },
        uNearCenter: { value: this.cfg.nearCenter.clone() },
        uNearSize: { value: this.cfg.nearSize },
        uFarSize: { value: this.cfg.farSize },
        uMeshCenter: { value: new THREE.Vector2() },
        uDebug: { value: 0 },
      },
      vertexShader: glsl(GLSL.noise, heightSample, /* glsl */ `
        uniform vec2 uMeshCenter;
        varying vec3 vLocal;
        void main() {
          vec2 p = position.xz + uMeshCenter;
          vec2 rel = p - cameraPosition.xz;
          float dist = length(rel);
          float h = heightAt(p, dist);
          // Earth curvature drop relative to the camera (R = 6371 km)
          h -= dot(rel, rel) / (2.0 * 6371.0);
          vLocal = vec3(p.x, h, p.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(vLocal, 1.0);
        }`),
      fragmentShader: glsl(
        GLSL.atmosphere,
        GLSL.rings,
        GLSL.noise,
        heightSample,
        /* glsl */ `
        uniform vec3 uSunLocal;      // sun direction in the local frame
        uniform vec3 uSunDir;
        uniform float uSunIntensity;
        uniform mat3 uLocalToWorld;
        uniform vec3 uObserver;      // observer position in planet units (at local origin)
        uniform float uRingShadowHere;
        uniform vec4 uFog;           // valley fog: density, base height, falloff, unused
        uniform float uAerialSteps;
        uniform float uDebug;
        uniform float uExtraFog;
        varying vec3 vLocal;

        vec3 terrainNormal(vec2 p, float dist) {
          float e = max(0.03, dist * 0.0025);
          float hx = heightAt(p + vec2(e, 0.0), dist) - heightAt(p - vec2(e, 0.0), dist);
          float hz = heightAt(p + vec2(0.0, e), dist) - heightAt(p - vec2(0.0, e), dist);
          return normalize(vec3(-hx, 2.0 * e, -hz));
        }

        float softShadow(vec3 p, vec3 L) {
          float res = 1.0;
          float t = 0.08;
          for (int i = 0; i < 40; i++) {
            vec3 q = p + L * t;
            float h = heightAt(q.xz, 50.0) - dot(q.xz - cameraPosition.xz, q.xz - cameraPosition.xz) / (2.0 * 6371.0);
            float d = q.y - h;
            res = min(res, 9.0 * d / t);
            if (res < -0.2 || t > 60.0) break;
            t += clamp(t * 0.12, 0.06, 3.0);
          }
          return smoothstep(-0.05, 1.0, res);
        }

        void main() {
          vec3 P = vLocal;
          vec3 toCam = cameraPosition - P;
          float dist = length(toCam);
          vec3 V = toCam / dist;
          vec3 N = terrainNormal(P.xz, dist);
          vec3 L = uSunLocal;

          // ---- material layers by altitude, slope and exposure
          float slope = 1.0 - N.y;
          float alt = P.y;
          float n1 = fbm3(vec3(P.xz * 1.7, 0.0), 4);
          float n2 = fbm3(vec3(P.xz * 9.0, 3.0), 3);
          vec3 rockA = vec3(0.30, 0.27, 0.245);
          vec3 rockB = vec3(0.20, 0.185, 0.175);
          vec3 rock = mix(rockA, rockB, smoothstep(0.35, 0.65, n1)) * (0.8 + 0.4 * n2);
          vec3 scree = vec3(0.36, 0.33, 0.30) * (0.85 + 0.3 * n2);
          vec3 veg = mix(vec3(0.07, 0.085, 0.045), vec3(0.13, 0.12, 0.07), n2);
          vec3 alb = mix(scree, rock, smoothstep(0.25, 0.5, slope));
          alb = mix(veg, alb, smoothstep(1.9, 2.6, alt + (n1 - 0.5) * 0.6) );
          // snow: altitude line with noise, holds on gentle slopes, wind-scoured on steep ones
          float snowLine = 4.5 + (n1 - 0.5) * 0.8;
          float snow = smoothstep(snowLine - 0.25, snowLine + 0.2, alt) * (1.0 - smoothstep(0.42, 0.62, slope + (n2 - 0.5) * 0.25));
          vec3 snowCol = vec3(0.86, 0.88, 0.92);
          alb = mix(alb, snowCol, snow);

          // ---- direct sun (atmospheric transmittance at this altitude, terrain shadow)
          vec3 worldUp = uLocalToWorld * vec3(0.0, 1.0, 0.0);
          vec3 Ppl = uObserver + uLocalToWorld * (P / 6371.0);
          vec3 Tsun = sunTransmittance(Ppl, uSunDir);
          float sh = softShadow(P + N * 0.01, L);
          float NoL = max(dot(N, L), 0.0);
          // snow: slightly wrapped, forward-bright; rock: Lambert
          float diffuse = mix(NoL, max((dot(N, L) + 0.15) / 1.15, 0.0), snow);
          vec3 sunE = vec3(uSunIntensity) * Tsun * uRingShadowHere;
          vec3 col = alb / PI * diffuse * sh * sunE;
          // snow sheen
          vec3 H = normalize(L + V);
          col += snow * 0.04 * pow(max(dot(N, H), 0.0), 30.0) * sh * sunE;

          // ---- sky & bounce ambient (cool skylight from above, warm bounce from below)
          vec3 skyAmb = vec3(0.012, 0.022, 0.045) * uSunIntensity;
          vec3 bounce = vec3(0.012, 0.008, 0.005) * uSunIntensity;
          float ao = 0.55 + 0.45 * smoothstep(0.0, 1.0, N.y);
          col += alb * (skyAmb * (0.5 + 0.5 * N.y) + bounce * (0.5 - 0.5 * N.y)) * ao;

          // ---- aerial perspective: physically integrated along the view segment
          vec3 rdW = normalize(uLocalToWorld * (-V));
          vec3 roW = uObserver + uLocalToWorld * (cameraPosition / 6371.0);
          vec3 T;
          vec3 S = integrateScattering(roW, rdW, 0.0, dist / 6371.0, uSunDir, int(uAerialSteps), T);
          col = col * T + S * uSunIntensity;

          // ---- valley fog: exponential height fog with analytic integral
          float fogD = uFog.x, fogH0 = uFog.y, fogFall = uFog.z;
          float camH = cameraPosition.y;
          float dy = P.y - camH;
          float k = 1.0 / fogFall;
          float integ = abs(dy) > 1e-4
            ? fogD * exp(-(camH - fogH0) * k) * (1.0 - exp(-dy * k)) / (dy * k) * dist
            : fogD * exp(-(camH - fogH0) * k) * dist;
          float fogT = exp(-max(integ, 0.0));
          float muS = dot(-V, L);
          vec3 fogLight = Tsun * uSunIntensity * (0.025 + 0.2 * phaseHG(muS, 0.6)) + skyAmb * vec3(0.55, 0.52, 0.48);
          col = col * fogT + fogLight * (1.0 - fogT);

          // descent through the haze layer (transition): distance-based whiteout
          float wo = uExtraFog * (1.0 - exp(-dist / 2.5));
          col = mix(col, vec3(0.075, 0.078, 0.085) * uSunIntensity, clamp(wo, 0.0, 1.0));
          if (uDebug > 0.5) col = vec3(P.y / 6.0, sampleNear(P.xz) / 6.0, sampleFar(P.xz) / 6.0) * 0.02 + vec3(nearWeight(P.xz) * 0.0);
          gl_FragColor = vec4(col, 1.0);
        }
        `,
      ),
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'Terrain';
    return this.mesh;
  }
}
