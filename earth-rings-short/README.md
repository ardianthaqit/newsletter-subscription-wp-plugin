# What-If Render Engine — *What If Earth Had Rings Like Saturn?*

A deterministic, offline cinematic renderer for vertical (9:16) scientific "what-if"
YouTube Shorts, built on **Three.js + TypeScript + Vite + custom GLSL**, rendered
frame-by-frame in headless Chromium and encoded with **FFmpeg**.

Episode 1 is a 10-second, 1080×1920, 60 fps short:

| Time | Beat | What you see | Sound |
|------|------|--------------|-------|
| 0.0–2.0 s | Hook | Earth fills the frame; the camera drifts from the night side (city lights) toward the morning terminator — sunrise from orbit. The rings are edge-on and invisible, but their shadow band already crosses the southern hemisphere. Title: **WHAT IF EARTH HAD RINGS?** | space bed, sub rumble, riser |
| 2.0–5.0 s | Transformation | The camera rises out of the ring plane, skims the sunlit A ring (resolved ice particles), then pulls up and back to reveal the full ring system, Earth's shadow cutting across it | bass impact at 2.45 s, ice shimmer, whoosh |
| 5.0–8.5 s | Perspective | Dive toward the Karakoram, dissolve through the haze layer to the ground: the ring arch spans the dawn sky over layered ridges; a time-lapse sunrise sweeps light across the peaks | air burst, mountain wind |
| 8.5–10 s | Payoff | Widest, most open composition. **Imagine looking up at this every day.** Dissolve back into the opening move for a seamless loop | tonal swell, reverse whoosh into the loop point |

## Deliverables

```
output/final.mp4       1080x1920, 60 fps, 600 frames, H.264 High, AAC 48 kHz stereo, -14 LUFS
output/preview.mp4     540x960 review copy
output/thumbnail.png   hero still with title card
output/metadata.json   ffprobe-verified specs, render settings, credits, suggested YouTube copy
```

## Quick start

```bash
npm install
```

```bash
npm run render
```

`npm run render` renders every frame, synthesizes the soundtrack, muxes and writes all four
deliverables. Segments (30 frames each) are cached in `output/segments/`, so an interrupted
render resumes where it stopped. Delete that folder to force a clean render.

Other commands:

```bash
npm run render:preview        # half resolution, 2 samples/frame -> output/preview_draft.mp4
npx tsx scripts/stills.ts --times 0,2,4,6,8,9.5 --scale 0.5 --sub 8 --out output/qa
npx tsx scripts/audio.ts      # soundtrack only -> output/audio.wav
npm run dev                   # open http://127.0.0.1:5199/?scale=0.5&play=1 for a real-time scrub
npm run typecheck
```

Useful `render.ts` flags: `--sub N` (samples per frame, default 8), `--shutter 0.5`
(180°), `--scale 0.5`, `--from/--to` (frame range), `--thumb 7.9` (thumbnail time).
`stills.ts` also accepts `--exp 4` (exposure multiplier) and `--hide Atmosphere,RingsNear`
(hide scene objects by name) for debugging.

Requirements: Node 20+, FFmpeg/FFprobe on `PATH`, Playwright with Chromium (a local
`npm i -D playwright` or a global install). No GPU is required: rendering uses SwiftShader,
so output is bit-for-bit reproducible across machines. Full quality runs at roughly
5–15 s per frame on 4 CPU cores.

## Architecture

```
src/
  engine/                         reusable for every episode
    Engine.ts                     deterministic frame renderer: sub-frame accumulation
                                  (motion blur + AA + thin-lens DOF), shot blending, readback
    CameraRig.ts                  time-keyed Hermite splines with a monotone (no-overshoot)
                                  limiter; thin-lens camera application
    PostFX.ts                     bloom pyramid (Karis-averaged), light shafts, ACES filmic
                                  tone mapping, white balance, grade, vignette, CA, grain
    Typography.ts                 Canvas2D documentary titles (per-word focus-pull reveal)
    math.ts                       easing, seeded RNG, Halton, disk sampling, 1D noise
    shaders/
      atmosphere.glsl             single scattering: Rayleigh + Mie + ozone, Chapman optical
                                  depth, limb-aware sample distribution
      rings.glsl                  ring optics: slab single scattering (Chandrasekhar),
                                  icy/dusty phase functions, Earth shadow + eclipse penumbra,
                                  ring shadow on planet and atmosphere
      terrainHeight.glsl          eroded + ridged procedural mountains
      noise.glsl                  hash noise with analytic derivatives
  components/
    Earth.ts                      analytic-limb planet, Blue Marble albedo, ocean GGX glint,
                                  relief normals, night lights, cloud shell + cloud shadows,
                                  atmosphere shell, limb-reddened Sun, star field
    RingProfile.ts                radial ring structure generator (bands, gaps, ringlets,
                                  density waves) -> mipmapped profile texture
    RingSystem.ts                 two-pass ring annulus + instanced/impostor ring particles
    EarthSystemScene.ts           orbital scene assembly
    Terrain.ts                    GPU height maps (near/far), radial LOD mesh, materials,
                                  soft terrain shadows, physical aerial perspective, valley fog
    GroundScene.ts                surface view: sky + rings computed in planet coordinates
  audio/synth.ts                  procedural sound design (filters, reverb, cue generators)
  episodes/
    index.ts                      episode registry
    earth-rings/
      world.ts                    sun geometry, observer location, coordinate helpers
      timeline.ts                 beat timings + audio cue sheet (shared with Node)
      episode.ts                  cameras, shots, grading, text
scripts/
  browser.ts                      Vite + headless Chromium harness
  render.ts                       segment renderer -> FFmpeg, audio mux, thumbnail, metadata
  stills.ts                       QA stills at arbitrary times
  audio.ts                        soundtrack synthesis
```

### One world, consistent optics

Orbit and ground share the same units (planet radius = 1), the same sun direction and the
same GLSL for the atmosphere and the rings. The ground sky ray-traces the ring plane from the
observer's true position on the planet, so the arch's position, its brightness, Earth's
shadow on it and the reddened sunlight on the peaks all follow from geometry, not hand
painting. The observer stands in the Karakoram (35.8° N, 76.5° E) at sunrise with the Sun
at +16° declination (the lit ring face is visible from the northern hemisphere).

### Rendering model

Each output frame accumulates N sub-frames in a 32-bit float buffer. Each sub-frame uses
a Halton sub-pixel jitter (anti-aliasing), a point on the lens disk (depth of field) and a
time inside a 180° shutter (motion blur). `Episode.sampleScale(t)` raises N during fast
moves. Shots cross-fade in HDR before bloom and tone mapping, so transitions stay
photographic. Note: the engine enables `EXT_float_blend` and disables `autoClear`; both are
required for accumulation to work.

## Making a new episode

1. Copy `src/episodes/earth-rings/` to `src/episodes/<your-id>/` and register it in
   `src/episodes/index.ts`.
2. Define the world in `world.ts` (sun direction, observer, units).
3. Put the beat timings and audio cues in `timeline.ts`. Cue types live in
   `src/audio/synth.ts` (`ambience`, `rumble`, `riser`, `impact`, `shimmer`, `whoosh`,
   `airburst`, `wind`, `swell`); add a generator there for new sounds.
4. In `episode.ts`, build scenes from the components (or new ones), create `CameraRig`
   keyframes, return shots from `shotsAt(t)` with weights for dissolves, and grade in
   `post(t)`.
5. Iterate with `scripts/stills.ts`, then `npm run render -- --episode <your-id>`.

Ideas the engine already supports: a different ring system (edit `EARTH_RINGS` in
`RingProfile.ts`), another observer latitude or season (`world.ts`), a ring-less world
(include `noRings.glsl`), or any planet radius/atmosphere by changing the constants in
`atmosphere.glsl`.

## Credits and licences

- Earth day map: NASA Blue Marble Next Generation (public domain), via the three-globe
  example assets. Clouds, water mask and elevation: NASA Blue Marble derivatives (public
  domain), via the webgl-earth project. City lights: NASA Black Marble 2012 (public
  domain), via the three.js examples.
- Font: Inter Display, SIL Open Font License 1.1.
- All sound is synthesized procedurally by this project; no third-party audio.
