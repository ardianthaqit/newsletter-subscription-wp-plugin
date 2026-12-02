import * as THREE from 'three';
import type { Episode, Engine, Shot, ShotWeight, AudioCue } from '../../engine/Engine';
import { DEFAULT_POST, PostSettings } from '../../engine/PostFX';
import { CameraRig, CameraState } from '../../engine/CameraRig';
import { EarthSystemScene, loadEarthTextures } from '../../components/EarthSystemScene';
import { GroundScene } from '../../components/GroundScene';
import { EARTH_RINGS } from '../../components/RingProfile';
import { SUN_DIR, OBSERVER, sph, localToWorld } from './world';
import { smootherstep, smoothstep, lerp, deg } from '../../engine/math';

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Direction in the local ground frame for an azimuth (from north, clockwise) and elevation. */
const azDir = (azDeg: number, elevDeg = 0) =>
  new THREE.Vector3(
    Math.sin(deg(azDeg)) * Math.cos(deg(elevDeg)),
    Math.sin(deg(elevDeg)),
    -Math.cos(deg(azDeg)) * Math.cos(deg(elevDeg)),
  );

import { TIMELINE, AUDIO_CUES } from './timeline';
export { TIMELINE };

const VIEW_AZ = 146; // ground composition axis (south-east)

export function createEarthRingsEpisode(): Episode {
  let orbit: EarthSystemScene;
  let ground: GroundScene;
  let groundRig: CameraRig;

  // ------------------------------------------------------------------ orbit camera
  const aim = (pos: THREE.Vector3, right: number, up: number) => {
    const fwd = pos.clone().negate().normalize();
    const r = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    return r.multiplyScalar(right).add(new THREE.Vector3(0, up, 0));
  };
  // dive end: just above the observer, looking along the ground composition axis
  const obsUp = OBSERVER.up.clone();
  const diveEnd = obsUp.clone().multiplyScalar(1 + 140 / 6371);
  const diveLook = localToWorld(azDir(VIEW_AZ, -4));
  const diveMid = obsUp.clone().multiplyScalar(1.5).addScaledVector(SUN_DIR, 0.55).add(new THREE.Vector3(0, 0.15, 0));
  const orbitRig = new CameraRig([
    { t: 0.0, pos: sph(114, 3.45, 0.0), target: aim(sph(114, 3.45, 0), 0.42, 0.34), fov: 42 },
    { t: 1.6, pos: sph(102, 3.18, 0.004), target: aim(sph(102, 3.18, 0), 0.3, 0.3), fov: 42 },
    { t: 3.5, pos: sph(80, 2.56, 0.05), target: aim(sph(80, 2.56, 0), 0.0, 0.2), fov: 50 },
    { t: 4.75, pos: sph(54, 5.3, 2.35), target: v3(0, -0.12, 0), fov: 46 },
    { t: 5.15, pos: diveMid, target: obsUp.clone().multiplyScalar(0.92), fov: 48 },
    { t: 5.62, pos: diveEnd, target: diveEnd.clone().addScaledVector(diveLook, 0.1), fov: 64, ease: true },
  ]);
  const particleFade = (t: number) => smoothstep(2.6, 3.1, t) * (1 - smoothstep(4.0, 4.6, t));
  const orbitShot: Shot = {
    name: 'orbit',
    render(renderer, ctx) {
      // loop: the tail of the film re-enters the opening move (pre-roll at t-10)
      const t = ctx.time > 9 ? ctx.time - 10 : ctx.time;
      const s = orbitRig.sample(t);
      orbit.render(renderer, s, ctx, particleFade(t));
    },
  };

  // ------------------------------------------------------------------ ground camera
  const groundState = (t: number): CameraState => groundRig.sample(t);
  // time-lapse sunrise over the ground shot: rotate the planet under the sun
  const sunAt = (t: number) => {
    const k = smoothstep(5.3, 10.0, t);
    const ang = lerp(2.2, -1.4, k) * (Math.PI / 180); // degrees of rotation around the polar axis
    return SUN_DIR.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
  };
  const groundShot: Shot = {
    name: 'ground',
    render(renderer, ctx) {
      const t = ctx.time;
      ground.uniforms.uExtraFog.value = 0.3 * (1 - smootherstep(5.25, 5.85, t));
      ground.setSun(sunAt(t));
      ground.terrain.material.uniforms.uDebug.value = (window as unknown as { __debugTerrain: number }).__debugTerrain ?? 0;
      ground.render(renderer, groundState(t), ctx);
    },
  };

  // ------------------------------------------------------------------ post / grade
  const post = (t: number): PostSettings => {
    const g = smootherstep(TIMELINE.groundIn[0], TIMELINE.groundIn[1], t) * (1 - smootherstep(TIMELINE.loopOut[0], TIMELINE.loopOut[1], t));
    const p: PostSettings = {
      ...DEFAULT_POST,
      exposure: lerp(48, 30, g),
      bloom: lerp(0.03, 0.045, g),
      bloomRadius: lerp(0.25, 0.55, g),
      saturation: lerp(0.95, 0.96, g),
      contrast: lerp(1.04, 1.06, g),
      temperature: lerp(0.04, 0.12, g),
      vignette: lerp(0.3, 0.34, g),
      grain: 0.018,
      lift: [0.004, 0.006, 0.012],
      gain: [1.0, 1.0, 1.0],
    };
    // punch through the upper atmosphere: brief, controlled exposure bloom
    p.whiteFlash = Math.exp(-Math.pow((t - 5.4) / 0.09, 2)) * 0.18;
    if (g > 0.5 && ground) {
      ground.setSun(sunAt(t));
      const s = ground.sunScreen(groundState(t), 1080, 1920);
      p.sunScreen = s;
      p.shafts = s ? 0.55 * g : 0;
    }
    return p;
  };

  const audio: AudioCue[] = AUDIO_CUES;

  return {
    meta: { id: 'earth-rings', title: 'What If Earth Had Rings Like Saturn?', width: 1080, height: 1920, fps: 60, duration: 10 },
    async init(engine: Engine) {
      const tex = await loadEarthTextures();
      for (const t of Object.values(tex)) engine.renderer.initTexture(t as THREE.Texture);
      orbit = new EarthSystemScene(tex, EARTH_RINGS, SUN_DIR);
      orbit.uniforms.uLonOffset.value = OBSERVER.lonOffset;
      orbit.addParticles({ rMin: 2.15, rMax: 2.64, azMin: deg(58), azMax: deg(104), count: 900000, rocks: 400, thickness: 0.003, sizeMin: 0.00004, sizeMax: 0.00028 });

      const dir = azDir(VIEW_AZ);
      const d2 = new THREE.Vector2(dir.x, dir.z);
      const at = (az: number, km: number) => {
        const d = azDir(az);
        return [d.x * km, d.z * km] as [number, number];
      };
      ground = new GroundScene(
        engine.renderer,
        {
          east: OBSERVER.east,
          up: OBSERVER.up,
          north: OBSERVER.north,
          sunDir: SUN_DIR,
          hazeScale: 2.2,
          fog: [0.03, 1.0, 0.4],
          terrain: {
            viewDir: d2,
            massifs: [
              [...at(VIEW_AZ - 11, 15), 4.3],
              [...at(VIEW_AZ + 19, 29), 4.8],
              [...at(VIEW_AZ - 33, 9), 1.9],
              [0, 0, 0.7],
            ],
            massifRadii: [5.5, 9, 3.2],
            nearSize: 64,
            nearCenter: d2.clone().multiplyScalar(24),
            farSize: 720,
            nearRes: 2048,
            farRes: 1024,
          },
        },
        EARTH_RINGS,
      );
      // camera path on the ground: a slow fly-off from the ridge out over the valley,
      // rising and tilting up toward the rings for the payoff
      const pathLen = 3.2; // km
      const N = 48;
      const pts = Array.from({ length: N }, (_, i) => d2.clone().multiplyScalar((pathLen * i) / (N - 1)));
      // probe a corridor (centre and both sides) for clearance
      const side = new THREE.Vector2(-d2.y, d2.x).multiplyScalar(0.25);
      const hs = ground.heightAt([...pts, ...pts.map((p) => p.clone().add(side)), ...pts.map((p) => p.clone().sub(side))]);
      const hMax = (k: number) => {
        // max terrain height within +/-0.3 km of path position k (0..1)
        let m = -1e9;
        for (let i = 0; i < N; i++) {
          if (Math.abs(i / (N - 1) - k) * pathLen <= 0.3) m = Math.max(m, hs[i], hs[i + N], hs[i + 2 * N]);
        }
        return m;
      };
      const camAt = (k: number, above: number) => {
        const p = d2.clone().multiplyScalar(pathLen * k);
        return new THREE.Vector3(p.x, hMax(k) + above, p.y);
      };
      const look = (pos: THREE.Vector3, az: number, el: number) => pos.clone().addScaledVector(azDir(az, el), 10);
      const c0 = camAt(0.0, 0.07);
      const c1 = camAt(0.42, 0.0);
      c1.y = Math.max(c1.y, c0.y + 0.04);
      const c2 = camAt(0.72, 0.0);
      c2.y = Math.max(c2.y, c1.y + 0.08);
      const c3 = camAt(1.0, 0.0);
      c3.y = Math.max(c3.y, c2.y + 0.16);
      console.warn('[ground] camera heights', [c0, c1, c2, c3].map((c) => c.y.toFixed(3)).join(','));
      groundRig = new CameraRig([
        { t: 5.25, pos: c0, target: look(c0, VIEW_AZ - 8, 13), fov: 64, focus: 10, aperture: 0 },
        { t: 7.3, pos: c1, target: look(c1, VIEW_AZ - 4, 15), fov: 64 },
        { t: 8.6, pos: c2, target: look(c2, VIEW_AZ, 19), fov: 67 },
        { t: 10.2, pos: c3, target: look(c3, VIEW_AZ + 5, 28), fov: 72, ease: true },
      ]);
    },
    shotsAt(t: number): ShotWeight[] {
      const inW = smootherstep(TIMELINE.groundIn[0], TIMELINE.groundIn[1], t);
      const outW = smootherstep(TIMELINE.loopOut[0], TIMELINE.loopOut[1], t);
      if (t < TIMELINE.groundIn[0]) return [{ shot: orbitShot, weight: 1 }];
      if (t < TIMELINE.groundIn[1]) return [{ shot: orbitShot, weight: 1 - inW }, { shot: groundShot, weight: inW }];
      if (t < TIMELINE.loopOut[0]) return [{ shot: groundShot, weight: 1 }];
      return [{ shot: groundShot, weight: 1 - outW }, { shot: orbitShot, weight: outW }];
    },
    post,
    // fast camera moves need more temporal samples for clean motion blur
    sampleScale: (t: number) => 1 + 2 * smoothstep(4.7, 5.0, t) * (1 - smoothstep(5.5, 5.65, t)) + 0.5 * smoothstep(1.9, 2.3, t) * (1 - smoothstep(4.4, 4.8, t)),
    text: [
      { lines: ['What if Earth', 'had rings?'], start: 0.0, end: 2.15, y: 0.135, size: 72, weight: 600, tracking: 0.06, uppercase: true, stagger: 0.05, fadeIn: 0.45 },
      { lines: ['Imagine looking up', 'at this every day.'], start: 8.5, end: 9.7, y: 0.14, size: 62, weight: 400, tracking: 0.005, stagger: 0.075, fadeIn: 0.6 },
    ],
    audio,
  };
}
