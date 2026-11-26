# The Tree on the Hill — cinematic 2D animation (Remotion)

Cinematic 2D storytelling built entirely from reusable SVG + React components and rendered with
[Remotion](https://www.remotion.dev) at **1920×1080, 30 fps**.

**Episode 01 — "A Life in Five Seasons"** (~56 s): one protagonist, the same hilltop, five life stages.

| # | Scene | Age | Look |
|---|-------|-----|------|
| 1 | Prologue — crane-down over a dawn valley, title card | – | dawn |
| 2 | Nursery — a firefly drifts through the moonlit window onto his fingertip | baby | night |
| 3 | The firefly leads him uphill; he plants a glowing seed, it sprouts | child | spring |
| 4 | Evening ritual: watering the sapling above the town lights | teen | sunset |
| 5 | Tired, leaning on the young tree — a falling leaf lands in his palm | adult | autumn |
| 6 | Walks up with a cane, sits beneath the great tree as fireflies return | elder | golden dusk |

## Run

```bash
cd animation
npm install
npm run studio                 # interactive preview (Episode01, CharacterSheet, S1…S6)
npm run render                 # → out/episode01.mp4 (H.264, CRF 18)
npx remotion still src/index.ts CharacterSheet out/sheet.png --frame=20
```

`remotion.config.ts` points at the pre-installed headless Chromium in the cloud container; delete
the `setBrowserExecutable` line when running locally to let Remotion use its own.

## Architecture

```
src/
  characters/
    Character.tsx    the rig: FK limbs, auto-grounding, cel-shaded head/torso, face, blink, lip-flap,
                     tint + rim-light filter, prop slots (hold / holdFar), headphones, backpack
    ages.ts          proportion table: baby · child · teen · adult · elder (same head, growing body)
    pose.ts          joint-angle poses, procedural walk cycle (age-aware), breathing, pose blending
    expressions.ts   blendable expression presets (happy, joy, wonder, tired, determined, …)
  camera/Camera.tsx  virtual camera (pan / zoom / dutch angle + organic handheld drift) and
                     <Layer depth> parallax planes (Infinity = screen-pinned sky, <1 = foreground)
  environment/       Sky, Sun, Moon, Stars, Clouds · Mountains, Hills, Mist · growable Tree with
                     seasons · Grass, Flowers · Fireflies, Motes, FallingLeaves, Butterflies, Birds ·
                     Town skyline · Nursery set · Bench, WateringCan, Cane, Seed, Lamppost
  fx/PostFX.tsx      light rays, colour grade, vignette, film grain, letterbox, fades, captions
  scenes/            HillSet (the recurring location), looks (per-scene palettes), Scene01…06
  lib/               deterministic noise/random + keyframe tracks and easing
  Episode01.tsx      scene sequencing with cross-dissolves, grain, letterbox
  CharacterSheet.tsx model sheet for checking consistency across ages / poses / expressions
```

### Character consistency
* One `Character` component for every age — only `AGES[age]` proportions change. The oversized
  ivory head, black eyes with highlights, thick `#1d1a1f` outline, signature cowlick and the
  dark-teal hoodie + charcoal trousers are shared by construction. The elder adds glasses, bushy
  grey brows, a slight stoop and a cane; the teen adds headphones.
* All palette values live in `src/theme.ts`.
* `hipHeight()` solves the lowest contact point (foot / knee / pelvis) so walks, kneels and sits
  stay planted without hand-tuned offsets; pass `seat` for benches and cribs.

### Motion
* Everything is a pure function of the frame (seeded noise, no `Math.random`), so renders are
  deterministic and parallelisable.
* Poses blend with eased tracks; secondary motion comes from breathing, head bob, swaying
  drawstrings, tree/grass wind and automatic blinks (with occasional double-blinks).
* Shots use camera keyframes with hard cuts (wide → medium → close-up) plus handheld drift, so no
  shot is ever a static slide.

### Making a new episode
1. Pick or create a look in `scenes/looks.ts` (or a new set like `Nursery`).
2. Write a scene: `Camera` → `Layer`s → `Character` (age, pose track, expression track) → post FX.
3. Add it to `SCENES` in `Episode01.tsx` (or a new episode file) and register it in `Root.tsx`.
