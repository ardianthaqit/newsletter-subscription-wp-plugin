import * as THREE from 'three';
import { createEarth, createStars, createSun, createWorldUniforms, EarthTextures, WorldUniforms } from './Earth';
import { createRingParticles, createRingSystem, ParticleRegion } from './RingSystem';
import { buildRingProfile, RingSystemConfig } from './RingProfile';
import { applyCameraState, CameraState } from '../engine/CameraRig';
import type { SubframeContext } from '../engine/Engine';

export async function loadTexture(url: string, srgb = false, anisotropy = 8) {
  const tex = await new THREE.TextureLoader().loadAsync(url);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  return tex;
}

export async function loadEarthTextures(base = '/textures'): Promise<EarthTextures> {
  // Colour textures are linearised in-shader (pow 2.2) to keep sampling uniform.
  const [day, night, clouds, water, elevation] = await Promise.all([
    loadTexture(`${base}/earth_day_4k.jpg`),
    loadTexture(`${base}/earth_night_4k.jpg`),
    loadTexture(`${base}/clouds_4k.jpg`),
    loadTexture(`${base}/earth_water_4k.png`),
    loadTexture(`${base}/earth_elev_4k.jpg`),
  ]);
  return { day, night, clouds, water, elevation };
}

/**
 * The complete orbital scene: star field, Earth (surface, clouds, atmosphere),
 * planetary rings (+ resolved particles) and the Sun, all sharing world uniforms.
 */
export class EarthSystemScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 9 / 16, 0.0005, 200);
  readonly uniforms: WorldUniforms;
  readonly profile: ReturnType<typeof buildRingProfile>;
  readonly earth: ReturnType<typeof createEarth>;
  readonly rings: ReturnType<typeof createRingSystem>;
  readonly sun: ReturnType<typeof createSun>;
  readonly stars: ReturnType<typeof createStars>;
  particles: ReturnType<typeof createRingParticles> | null = null;

  constructor(textures: EarthTextures, readonly ringCfg: RingSystemConfig, sunDir: THREE.Vector3) {
    this.profile = buildRingProfile(ringCfg);
    this.uniforms = createWorldUniforms(this.profile.texture, [ringCfg.inner, ringCfg.outer]);
    this.uniforms.uSunDir.value.copy(sunDir).normalize();
    this.stars = createStars();
    this.earth = createEarth(textures, this.uniforms);
    this.rings = createRingSystem(ringCfg, this.uniforms);
    this.sun = createSun(this.uniforms);
    this.scene.add(this.stars.points, this.earth.group, this.rings.group, this.sun.mesh);
  }

  addParticles(region: ParticleRegion) {
    this.particles = createRingParticles(this.ringCfg, this.uniforms, (r) => this.profile.sample(r), region);
    this.scene.add(this.particles.group);
  }

  render(renderer: THREE.WebGLRenderer, state: CameraState, ctx: SubframeContext, particleFade = 1) {
    applyCameraState(this.camera, state, ctx.width, ctx.height, ctx.jitter, ctx.lens);
    const camDist = this.camera.position.length();
    // atmosphere shell: render back faces once the camera is inside it
    const inside = camDist < 1 + 82 / 6371;
    this.earth.materials.atmoMat.side = inside ? THREE.BackSide : THREE.FrontSide;
    // adaptive near plane keeps depth precision during the dive
    const alt = Math.max(camDist - 1, 1e-5);
    this.camera.near = Math.max(1e-6, Math.min(0.002, alt * 0.2));
    this.camera.far = 200;
    this.camera.updateProjectionMatrix();
    this.sun.update(this.camera);
    this.stars.points.position.copy(this.camera.position);
    this.stars.material.uniforms.uPixel.value = ctx.height / 1920;
    if (this.particles) {
      const pm = this.particles.pointMaterial.uniforms;
      pm.uViewportH.value = ctx.height;
      pm.uFovScale.value = 1 / (2 * Math.tan(THREE.MathUtils.degToRad(state.fov) / 2));
      pm.uFade.value = particleFade;
      this.particles.group.visible = particleFade > 0.001;
    }
    const hide = (globalThis as unknown as { __hide?: string[] }).__hide;
    if (hide) this.scene.traverse((o) => { if (hide.includes(o.name)) o.visible = false; });
    renderer.render(this.scene, this.camera);
  }
}
