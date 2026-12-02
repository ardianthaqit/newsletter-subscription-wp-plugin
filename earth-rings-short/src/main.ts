import { Engine, RenderOptions } from './engine/Engine';
import type { TextCue } from './engine/Typography';
import { episodes } from './episodes';

/**
 * Entry point. Two modes:
 *  - automation (default when driven by scripts/render.ts): exposes window.__whatif
 *  - interactive preview: ?play=1 plays the timeline in real time at reduced quality
 */
const params = new URLSearchParams(location.search);
const episodeId = params.get('episode') ?? 'earth-rings';
const scale = parseFloat(params.get('scale') ?? '1');

declare global {
  interface Window {
    __whatif: {
      ready: Promise<{ meta: unknown; audio: unknown; text: unknown }>;
      render: (frame: number, opts: RenderOptions) => number;
      renderAndRead: (frame: number, opts: RenderOptions) => string;
      debugAccum: (frame: number) => number[][];
      renderStill: (t: number, subframes: number, text: TextCue[]) => string;
    };
  }
}

const factory = episodes[episodeId];
if (!factory) throw new Error(`Unknown episode ${episodeId}`);
const episode = factory();
const W = Math.round(episode.meta.width * scale);
const H = Math.round(episode.meta.height * scale);
const canvas = document.createElement('canvas');
canvas.width = W;
canvas.height = H;
canvas.style.width = `${Math.min(W, (window.innerHeight * W) / H)}px`;
document.body.appendChild(canvas);
const engine = new Engine(W, H, canvas);
engine.exposureMul = parseFloat(params.get('exp') ?? '1');
if (params.get('hide')) (globalThis as unknown as { __hide: string[] }).__hide = params.get('hide')!.split(',');
(window as unknown as { __debugTerrain: number }).__debugTerrain = parseFloat(params.get('dbgTerrain') ?? '0');

function toBase64(bytes: Uint8Array) {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH) as unknown as number[]);
  }
  return btoa(s);
}

const ready = engine.load(episode).then(() => ({ meta: { ...episode.meta, renderWidth: W, renderHeight: H }, audio: episode.audio, text: episode.text }));

window.__whatif = {
  ready,
  render: (frame, opts) => {
    const t0 = performance.now();
    engine.renderFrame(frame, opts);
    return performance.now() - t0;
  },
  debugAccum: (frame: number) => {
    engine.renderFrame(frame, { subframes: 1, shutter: 0 });
    const w = engine.post.accum.width, h = engine.post.accum.height;
    const buf = new Float32Array(4);
    const out: number[][] = [];
    for (const [x, y] of [[w / 2, h / 2], [w / 4, h / 4], [(3 * w) / 4, (3 * h) / 4]]) {
      engine.renderer.readRenderTargetPixels(engine.post.accum, Math.floor(x), Math.floor(y), 1, 1, buf);
      out.push(Array.from(buf));
    }
    return out;
  },
  renderStill: (t, subframes, text) => {
    engine.renderFrame(t * episode.meta.fps, { subframes, shutter: 0.5 }, text);
    return toBase64(engine.readPixels());
  },
  renderAndRead: (frame, opts) => {
    engine.renderFrame(frame, opts);
    return toBase64(engine.readPixels());
  },
};

if (params.get('play')) {
  ready.then(() => {
    const start = performance.now();
    const loop = () => {
      const t = ((performance.now() - start) / 1000) % episode.meta.duration;
      engine.renderFrame(Math.floor(t * episode.meta.fps), { subframes: 1, shutter: 0 });
      requestAnimationFrame(loop);
    };
    loop();
  });
}
