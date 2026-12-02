import * as THREE from 'three';
import { GLSL, glsl } from '../engine/glsl';
import { applyCameraState, CameraState } from '../engine/CameraRig';
import type { SubframeContext } from '../engine/Engine';
import { Terrain, TerrainConfig } from './Terrain';
import { createWorldUniforms, WorldUniforms } from './Earth';
import { buildRingProfile, RingSystemConfig } from './RingProfile';

export interface GroundSceneConfig {
  /** local frame basis in planet coordinates */
  east: THREE.Vector3;
  up: THREE.Vector3;
  north: THREE.Vector3;
  sunDir: THREE.Vector3; // planet frame
  terrain: TerrainConfig;
  hazeScale: number;
  fog: [number, number, number]; // density (1/km), base height (km), falloff (km)
}

/**
 * Ground-level view on the planet's surface. Local frame: x = east, y = up,
 * z = south, units in km. The sky is computed in planet coordinates with the
 * same atmosphere and ring optics as the orbital views, so the rings, Earth's
 * shadow on them and the sky colours are geometrically consistent.
 */
export class GroundScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 9 / 16, 0.02, 900);
  readonly uniforms: WorldUniforms & Record<string, THREE.IUniform>;
  readonly terrain: Terrain;
  readonly sky: THREE.Mesh;
  readonly sunLocal: THREE.Vector3;
  private localToWorld: THREE.Matrix3;

  constructor(renderer: THREE.WebGLRenderer, readonly cfg: GroundSceneConfig, ringCfg: RingSystemConfig) {
    const profile = buildRingProfile(ringCfg);
    const base = createWorldUniforms(profile.texture, [ringCfg.inner, ringCfg.outer]);
    base.uSunDir.value.copy(cfg.sunDir);
    base.uHazeScale.value = cfg.hazeScale;
    // columns: local x (east), local y (up), local z (south = -north)
    this.localToWorld = new THREE.Matrix3().set(
      cfg.east.x, cfg.up.x, -cfg.north.x,
      cfg.east.y, cfg.up.y, -cfg.north.y,
      cfg.east.z, cfg.up.z, -cfg.north.z,
    );
    this.sunLocal = new THREE.Vector3(cfg.sunDir.dot(cfg.east), cfg.sunDir.dot(cfg.up), -cfg.sunDir.dot(cfg.north)).normalize();
    this.uniforms = {
      ...base,
      uLocalToWorld: { value: this.localToWorld },
      uSunLocal: { value: this.sunLocal.clone() },
      uObserver: { value: cfg.up.clone() },
      uRingShadowHere: { value: 1.0 },
      uFog: { value: new THREE.Vector4(cfg.fog[0], cfg.fog[1], cfg.fog[2], 0) },
      uAerialSteps: { value: 10 },
      uSkySteps: { value: 28 },
      uExtraFog: { value: 0 },
    };

    this.terrain = new Terrain(renderer, cfg.terrain);
    const mesh = this.terrain.build(this.uniforms, [Math.PI * 0.2, Math.PI * 1.45]);
    this.scene.add(mesh);

    // ---------------------------------------------------------------- sky
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
          gl_Position = p.xyww; // at the far plane
        }`,
      fragmentShader: glsl(
        GLSL.atmosphere,
        GLSL.rings,
        /* glsl */ `
        uniform vec3 uSunDir;
        uniform float uSunIntensity, uSkySteps, uExtraFog;
        uniform mat3 uLocalToWorld;
        uniform vec3 uObserver;
        varying vec3 vDir;
        void main() {
          vec3 dl = normalize(vDir);
          vec3 rd = normalize(uLocalToWorld * dl);
          vec3 ro = uObserver + uLocalToWorld * (cameraPosition / 6371.0);
          vec3 L = uSunDir;
          vec2 a = raySphere(ro, rd, R_ATMOS);
          float tEnd = a.y;
          vec2 pl = raySphere(ro, rd, R_PLANET);
          bool hitGround = pl.x < pl.y && pl.x > 0.0;
          if (hitGround) tEnd = pl.x;
          vec3 T;
          vec3 S = integrateScattering(ro, rd, 0.0, tEnd, L, int(uSkySteps), T);
          vec3 col = S * uSunIntensity;

          if (!hitGround) {
            // ---- the ring system, seen through the full atmospheric column
            if (abs(rd.y) > 1e-5) {
              float t = -ro.y / rd.y;
              if (t > 0.0) {
                vec3 q = ro + rd * t;
                float r = length(q.xz);
                float w = max(fwidth(r), 1e-6) * 1.5;
                vec4 s = ringSampleFiltered(r, w);
                if (s.r > 0.0) {
                  vec3 V = -rd;
                  float mu = abs(rd.y);
                  float mu0 = abs(L.y);
                  bool same = (ro.y * L.y) > 0.0;
                  vec3 sh = planetShadow(q, L);
                  vec3 rad = ringRadiance(s, mu, mu0, same, dot(V, L)) * sh;
                  // faint earthshine on the shadowed part of the ring
                  float dE = length(q);
                  rad += vec3(0.55, 0.7, 1.0) * s.g * 0.3 / (dE * dE) * 0.25 * (0.5 + 0.5 * dot(-normalize(q), L)) * (1.0 - exp(-s.r / max(mu, 0.05)));
                  col += T * rad * uSunIntensity;
                }
              }
            }
            // ---- the Sun
            float ang = acos(clamp(dot(rd, L), -1.0, 1.0));
            float x = ang / 0.004653;
            float muD = sqrt(max(0.0, 1.0 - x * x));
            float disk = (1.0 - smoothstep(0.96, 1.02, x)) * (0.3 + 0.93 * muD - 0.23 * muD * muD);
            col += T * disk * uSunIntensity / (PI * 0.004653 * 0.004653) * 0.02;
          }
          // optional whiteout used by the orbit-to-ground transition
          col = mix(col, vec3(0.075, 0.078, 0.085) * uSunIntensity, uExtraFog);
          gl_FragColor = vec4(col, 1.0);
        }
        `,
      ),
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32), skyMat);
    this.sky.frustumCulled = false;
    this.sky.name = 'Sky';
    this.sky.renderOrder = -100;
    this.scene.add(this.sky);
  }

  /** Update the sun (planet-frame direction), e.g. for time-lapse sunrise. */
  setSun(dir: THREE.Vector3) {
    const c = this.cfg;
    this.uniforms.uSunDir.value.copy(dir).normalize();
    this.sunLocal.set(dir.dot(c.east), dir.dot(c.up), -dir.dot(c.north)).normalize();
    this.uniforms.uSunLocal.value.copy(this.sunLocal);
  }

  /** Ground height (km) at local xz points, for camera clearance. */
  heightAt(points: THREE.Vector2[]) {
    return this.terrain.probe(points);
  }

  render(renderer: THREE.WebGLRenderer, state: CameraState, ctx: SubframeContext) {
    applyCameraState(this.camera, state, ctx.width, ctx.height, ctx.jitter, ctx.lens);
    this.camera.near = 0.02;
    this.camera.far = 900;
    this.camera.updateProjectionMatrix();
    this.sky.position.copy(this.camera.position);
    const hide = (globalThis as unknown as { __hide?: string[] }).__hide;
    if (hide) this.scene.traverse((o) => { if (hide.includes(o.name)) o.visible = false; });
    renderer.render(this.scene, this.camera);
  }

  /** Project the sun direction to screen UV for light shafts (null if behind). */
  sunScreen(state: CameraState, width: number, height: number): [number, number] | null {
    applyCameraState(this.camera, state, width, height);
    const p = this.camera.position.clone().addScaledVector(this.sunLocal, 100).project(this.camera);
    if (p.z > 1) return null;
    return [p.x * 0.5 + 0.5, p.y * 0.5 + 0.5];
  }
}
