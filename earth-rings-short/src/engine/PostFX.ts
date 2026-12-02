import * as THREE from 'three';

/** Per-frame grading/post parameters supplied by the episode timeline. */
export interface PostSettings {
  exposure: number; // linear multiplier
  bloom: number; // energy fraction redistributed by bloom
  bloomRadius: number; // 0..1 weighting of wide vs tight bloom
  shafts: number; // light-shaft strength
  sunScreen: [number, number] | null; // UV of the sun for light shafts
  saturation: number;
  contrast: number;
  temperature: number; // -1 cool .. +1 warm (white balance shift)
  lift: [number, number, number];
  gain: [number, number, number];
  vignette: number;
  grain: number;
  fade: number; // 0..1 fade to black
  whiteFlash: number; // additive exposure flash (transitions)
  ca: number; // lateral chromatic aberration in pixels at the edge
}

export const DEFAULT_POST: PostSettings = {
  exposure: 1,
  bloom: 0.04,
  bloomRadius: 0.5,
  shafts: 0,
  sunScreen: null,
  saturation: 1,
  contrast: 1,
  temperature: 0,
  lift: [0, 0, 0],
  gain: [1, 1, 1],
  vignette: 0.25,
  grain: 0.02,
  fade: 0,
  whiteFlash: 0,
  ca: 0.6,
};

const fsVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

function fsMaterial(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, blending: THREE.Blending = THREE.NoBlending) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: fsVert,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    blending,
  });
}

/**
 * HDR post-processing stack (all passes are deterministic):
 *  accumulate -> bloom pyramid -> light shafts -> composite (tonemap, grade, text)
 */
export class PostFX {
  readonly width: number;
  readonly height: number;
  private renderer: THREE.WebGLRenderer;
  private quad: THREE.Mesh;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  readonly accum: THREE.WebGLRenderTarget;
  private bloomDown: THREE.WebGLRenderTarget[] = [];
  private bloomUp: THREE.WebGLRenderTarget[] = [];
  private shaftA: THREE.WebGLRenderTarget;
  private shaftB: THREE.WebGLRenderTarget;
  readonly output: THREE.WebGLRenderTarget;

  private accMat: THREE.ShaderMaterial;
  private downMat: THREE.ShaderMaterial;
  private upMat: THREE.ShaderMaterial;
  private shaftPrepMat: THREE.ShaderMaterial;
  private shaftMat: THREE.ShaderMaterial;
  private compMat: THREE.ShaderMaterial;

  constructor(renderer: THREE.WebGLRenderer, width: number, height: number) {
    this.renderer = renderer;
    this.width = width;
    this.height = height;
    const mk = (w: number, h: number, type: THREE.TextureDataType = THREE.HalfFloatType) =>
      new THREE.WebGLRenderTarget(w, h, {
        type,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
      });
    this.accum = mk(width, height, THREE.FloatType);
    let w = width;
    let h = height;
    for (let i = 0; i < 7; i++) {
      w = Math.max(1, Math.floor(w / 2));
      h = Math.max(1, Math.floor(h / 2));
      this.bloomDown.push(mk(w, h));
      this.bloomUp.push(mk(w, h));
    }
    this.shaftA = mk(width >> 2, height >> 2);
    this.shaftB = mk(width >> 2, height >> 2);
    this.output = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
    });

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);

    this.accMat = fsMaterial(
      /* glsl */ `
      uniform sampler2D tSrc; uniform float uWeight; varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tSrc, vUv);
        // guard against NaN/Inf from extreme HDR values
        vec3 v = clamp(c.rgb, 0.0, 6.0e4);
        if (any(isnan(v))) v = vec3(0.0);
        gl_FragColor = vec4(v * uWeight, uWeight);
      }`,
      { tSrc: { value: null }, uWeight: { value: 1 } },
      THREE.AdditiveBlending,
    );
    this.accMat.blending = THREE.CustomBlending;
    this.accMat.blendSrc = THREE.OneFactor;
    this.accMat.blendDst = THREE.OneFactor;
    this.accMat.blendSrcAlpha = THREE.OneFactor;
    this.accMat.blendDstAlpha = THREE.OneFactor;

    // 13-tap downsample (Jimenez 2014) with Karis average on the first level to
    // suppress fireflies from the sun disk.
    this.downMat = fsMaterial(
      /* glsl */ `
      uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uKaris; varying vec2 vUv;
      vec3 s(vec2 o) { return texture2D(tSrc, vUv + o * uTexel).rgb; }
      float lw(vec3 c) { return 1.0 / (1.0 + dot(c, vec3(0.2126, 0.7152, 0.0722)) * 0.25); }
      void main() {
        vec3 a = s(vec2(-2, 2)), b = s(vec2(0, 2)), c = s(vec2(2, 2));
        vec3 d = s(vec2(-2, 0)), e = s(vec2(0, 0)), f = s(vec2(2, 0));
        vec3 g = s(vec2(-2, -2)), h = s(vec2(0, -2)), i = s(vec2(2, -2));
        vec3 j = s(vec2(-1, 1)), k = s(vec2(1, 1)), l = s(vec2(-1, -1)), m = s(vec2(1, -1));
        vec3 g0 = (a + b + d + e) * 0.25, g1 = (b + c + e + f) * 0.25, g2 = (d + e + g + h) * 0.25, g3 = (e + f + h + i) * 0.25, g4 = (j + k + l + m) * 0.25;
        vec3 o;
        if (uKaris > 0.5) {
          float w0 = lw(g0), w1 = lw(g1), w2 = lw(g2), w3 = lw(g3), w4 = lw(g4);
          o = (g0 * w0 * 0.125 + g1 * w1 * 0.125 + g2 * w2 * 0.125 + g3 * w3 * 0.125 + g4 * w4 * 0.5) /
              (w0 * 0.125 + w1 * 0.125 + w2 * 0.125 + w3 * 0.125 + w4 * 0.5);
        } else {
          o = (g0 + g1 + g2 + g3) * 0.125 + g4 * 0.5;
        }
        gl_FragColor = vec4(o, 1.0);
      }`,
      { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uKaris: { value: 0 } },
    );
    this.upMat = fsMaterial(
      /* glsl */ `
      uniform sampler2D tSrc; uniform sampler2D tBase; uniform vec2 uTexel; uniform float uMix; varying vec2 vUv;
      void main() {
        vec3 c = vec3(0.0);
        c += texture2D(tSrc, vUv + vec2(-1, 1) * uTexel).rgb;
        c += texture2D(tSrc, vUv + vec2(0, 1) * uTexel).rgb * 2.0;
        c += texture2D(tSrc, vUv + vec2(1, 1) * uTexel).rgb;
        c += texture2D(tSrc, vUv + vec2(-1, 0) * uTexel).rgb * 2.0;
        c += texture2D(tSrc, vUv).rgb * 4.0;
        c += texture2D(tSrc, vUv + vec2(1, 0) * uTexel).rgb * 2.0;
        c += texture2D(tSrc, vUv + vec2(-1, -1) * uTexel).rgb;
        c += texture2D(tSrc, vUv + vec2(0, -1) * uTexel).rgb * 2.0;
        c += texture2D(tSrc, vUv + vec2(1, -1) * uTexel).rgb;
        c /= 16.0;
        vec3 base = texture2D(tBase, vUv).rgb;
        gl_FragColor = vec4(mix(base, c, uMix), 1.0);
      }`,
      { tSrc: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() }, uMix: { value: 0.5 } },
    );

    this.shaftPrepMat = fsMaterial(
      /* glsl */ `
      uniform sampler2D tSrc; uniform vec2 uSun; uniform float uAspect; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tSrc, vUv).rgb;
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        // only very bright sky near the sun feeds the shafts
        vec2 d = (vUv - uSun) * vec2(uAspect, 1.0);
        float near = exp(-dot(d, d) * 9.0);
        vec3 o = c * smoothstep(1.2, 6.0, l) * near;
        gl_FragColor = vec4(min(o, vec3(40.0)), 1.0);
      }`,
      { tSrc: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: width / height } },
    );
    this.shaftMat = fsMaterial(
      /* glsl */ `
      uniform sampler2D tSrc; uniform vec2 uSun; uniform float uLength; uniform float uSeed; varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
      void main() {
        vec2 dir = (uSun - vUv) * uLength / 40.0;
        vec2 uv = vUv + dir * h(vUv * 1000.0);
        vec3 acc = vec3(0.0);
        float decay = 1.0, wsum = 0.0;
        for (int i = 0; i < 40; i++) {
          acc += texture2D(tSrc, uv).rgb * decay;
          wsum += decay;
          decay *= 0.965;
          uv += dir;
        }
        gl_FragColor = vec4(acc / wsum, 1.0);
      }`,
      { tSrc: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uLength: { value: 0.9 }, uSeed: { value: 0 } },
    );

    this.compMat = fsMaterial(
      /* glsl */ `
      uniform sampler2D tAcc, tBloom, tShaft, tText;
      uniform float uExposure, uBloom, uShafts, uSat, uContrast, uTemp, uVignette, uGrain, uFade, uFlash, uCA, uFrame;
      uniform vec3 uLift, uGain;
      uniform vec2 uRes;
      varying vec2 vUv;

      // ACES fitted (Stephen Hill)
      vec3 RRTAndODTFit(vec3 v) {
        vec3 a = v * (v + 0.0245786) - 0.000090537;
        vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
        return a / b;
      }
      vec3 ACESFitted(vec3 color) {
        const mat3 ACESInputMat = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
        const mat3 ACESOutputMat = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
        color = ACESInputMat * color;
        color = RRTAndODTFit(color);
        color = ACESOutputMat * color;
        return clamp(color, 0.0, 1.0);
      }
      vec3 linearToSRGB(vec3 c) {
        return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      }
      float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

      void main() {
        vec2 uv = vUv;
        vec2 dc = uv - 0.5;
        // subtle lateral chromatic aberration, growing toward the frame edge
        vec2 caOff = dc * dot(dc, dc) * 4.0 * uCA / uRes;
        float w = texture2D(tAcc, uv).a;
        float inv = w > 0.0 ? 1.0 / w : 1.0;
        vec3 col;
        col.r = texture2D(tAcc, uv + caOff).r;
        col.g = texture2D(tAcc, uv).g;
        col.b = texture2D(tAcc, uv - caOff).b;
        col *= inv;
        vec3 bloom = texture2D(tBloom, uv).rgb;
        col = mix(col, bloom, uBloom);
        col += texture2D(tShaft, uv).rgb * uShafts;

        // white balance in linear space
        col *= vec3(1.0 + 0.10 * uTemp, 1.0 + 0.01 * uTemp, 1.0 - 0.12 * uTemp);
        col *= uExposure * (1.0 + uFlash);
        col += uFlash * 0.25;

        // vignette (optical, before tonemapping)
        float vig = 1.0 - uVignette * pow(length(dc * vec2(0.85, 1.0)) * 1.25, 2.6);
        col *= clamp(vig, 0.0, 1.0);

        vec3 t = ACESFitted(col);
        // grading in display-referred space
        float l = dot(t, vec3(0.2126, 0.7152, 0.0722));
        t = mix(vec3(l), t, uSat);
        t = clamp((t - 0.5) * uContrast + 0.5 + (uContrast - 1.0) * 0.02, 0.0, 1.0);
        t = t * uGain + uLift * (1.0 - t);
        t = clamp(t, 0.0, 1.0);
        vec3 srgb = linearToSRGB(t);

        // typography (premultiplied, display space)
        vec4 tx = texture2D(tText, vec2(uv.x, 1.0 - uv.y));
        srgb = srgb * (1.0 - tx.a) + tx.rgb;

        srgb *= 1.0 - uFade;
        // film grain (luma-weighted, deterministic per frame) + dithering
        float g = hash(uv * uRes + uFrame * 17.31) + hash(uv * uRes * 1.7 - uFrame * 3.1) - 1.0;
        float lg = dot(srgb, vec3(0.333));
        srgb += g * uGrain * (0.35 + 0.65 * (1.0 - lg)) * (0.3 + 0.7 * smoothstep(0.0, 0.25, lg));
        srgb += (hash(uv * uRes + 0.5) - 0.5) / 255.0;
        gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
      }`,
      {
        tAcc: { value: this.accum.texture },
        tBloom: { value: null },
        tShaft: { value: this.shaftB.texture },
        tText: { value: null },
        uExposure: { value: 1 },
        uBloom: { value: 0.04 },
        uShafts: { value: 0 },
        uSat: { value: 1 },
        uContrast: { value: 1 },
        uTemp: { value: 0 },
        uVignette: { value: 0.25 },
        uGrain: { value: 0.02 },
        uFade: { value: 0 },
        uFlash: { value: 0 },
        uCA: { value: 0.6 },
        uFrame: { value: 0 },
        uLift: { value: new THREE.Vector3() },
        uGain: { value: new THREE.Vector3(1, 1, 1) },
        uRes: { value: new THREE.Vector2(width, height) },
      },
    );
  }

  private pass(mat: THREE.Material, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.cam);
  }

  clearAccum() {
    this.renderer.setRenderTarget(this.accum);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear(true, false, false);
  }

  accumulate(src: THREE.Texture, weight: number) {
    this.accMat.uniforms.tSrc.value = src;
    this.accMat.uniforms.uWeight.value = weight;
    this.pass(this.accMat, this.accum);
  }

  /** Bloom pyramid over the accumulated (normalised) HDR image. */
  private bloom(radius: number) {
    let src: THREE.Texture = this.accum.texture;
    let sw = this.width;
    let sh = this.height;
    for (let i = 0; i < this.bloomDown.length; i++) {
      this.downMat.uniforms.tSrc.value = src;
      this.downMat.uniforms.uTexel.value.set(1 / sw, 1 / sh);
      this.downMat.uniforms.uKaris.value = i === 0 ? 1 : 0;
      this.pass(this.downMat, this.bloomDown[i]);
      src = this.bloomDown[i].texture;
      sw = this.bloomDown[i].width;
      sh = this.bloomDown[i].height;
    }
    // upsample: each level mixes the coarser blurred result into the finer one
    let up: THREE.Texture = this.bloomDown[this.bloomDown.length - 1].texture;
    for (let i = this.bloomDown.length - 2; i >= 0; i--) {
      const coarse = this.bloomDown[i + 1];
      this.upMat.uniforms.tSrc.value = up;
      this.upMat.uniforms.tBase.value = this.bloomDown[i].texture;
      this.upMat.uniforms.uTexel.value.set(1 / coarse.width, 1 / coarse.height);
      this.upMat.uniforms.uMix.value = 0.35 + 0.45 * radius;
      this.pass(this.upMat, this.bloomUp[i]);
      up = this.bloomUp[i].texture;
    }
    return up;
  }

  private shafts(sun: [number, number], seed: number) {
    this.shaftPrepMat.uniforms.tSrc.value = this.bloomDown[1].texture;
    this.shaftPrepMat.uniforms.uSun.value.set(sun[0], sun[1]);
    this.pass(this.shaftPrepMat, this.shaftA);
    this.shaftMat.uniforms.tSrc.value = this.shaftA.texture;
    this.shaftMat.uniforms.uSun.value.set(sun[0], sun[1]);
    this.shaftMat.uniforms.uSeed.value = seed;
    this.shaftMat.uniforms.uLength.value = 0.9;
    this.pass(this.shaftMat, this.shaftB);
    // second iteration lengthens rays smoothly
    this.shaftMat.uniforms.tSrc.value = this.shaftB.texture;
    this.shaftMat.uniforms.uLength.value = 0.35;
    this.shaftMat.uniforms.uSeed.value = seed + 1.7;
    this.pass(this.shaftMat, this.shaftA);
    return this.shaftA.texture;
  }

  finish(post: PostSettings, text: THREE.Texture, frame: number) {
    const bloomTex = this.bloom(post.bloomRadius);
    const u = this.compMat.uniforms;
    u.tBloom.value = bloomTex;
    if (post.shafts > 0 && post.sunScreen) {
      u.tShaft.value = this.shafts(post.sunScreen, frame * 0.37);
    } else {
      u.tShaft.value = this.shaftB.texture;
    }
    u.tText.value = text;
    u.uExposure.value = post.exposure;
    u.uBloom.value = post.bloom;
    u.uShafts.value = post.shafts > 0 && post.sunScreen ? post.shafts : 0;
    u.uSat.value = post.saturation;
    u.uContrast.value = post.contrast;
    u.uTemp.value = post.temperature;
    u.uVignette.value = post.vignette;
    u.uGrain.value = post.grain;
    u.uFade.value = post.fade;
    u.uFlash.value = post.whiteFlash;
    u.uCA.value = post.ca;
    u.uFrame.value = frame;
    u.uLift.value.set(...post.lift);
    u.uGain.value.set(...post.gain);
    this.pass(this.compMat, this.output);
    // also present on the canvas for interactive preview
    this.pass(this.compMat, null);
  }
}
