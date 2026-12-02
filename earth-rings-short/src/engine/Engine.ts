import * as THREE from 'three';
import { PostFX, PostSettings } from './PostFX';
import { Typography, TextCue } from './Typography';
import { halton, concentricDisk } from './math';

export interface EpisodeMeta {
  id: string;
  title: string;
  width: number;
  height: number;
  fps: number;
  duration: number; // seconds
}

/** Context handed to a shot for one sub-frame. */
export interface SubframeContext {
  time: number; // sub-frame time (seconds), includes shutter offset
  frameTime: number; // nominal frame time
  jitter: [number, number]; // pixel jitter
  lens: [number, number]; // unit-disk lens sample for depth of field
  width: number;
  height: number;
}

/** A shot renders one camera view of one scene for a time range. */
export interface Shot {
  name: string;
  /** render into the bound HDR target */
  render(renderer: THREE.WebGLRenderer, ctx: SubframeContext): void;
}

export interface ShotWeight {
  shot: Shot;
  weight: number;
}

export interface AudioCue {
  t: number;
  type: string;
  [k: string]: unknown;
}

export interface Episode {
  meta: EpisodeMeta;
  init(engine: Engine): Promise<void>;
  /** Which shots contribute at a frame time (weights sum to 1). */
  shotsAt(t: number): ShotWeight[];
  post(t: number): PostSettings;
  /** Optional sub-frame multiplier (e.g. >1 during fast camera moves). */
  sampleScale?(t: number): number;
  text: TextCue[];
  audio: AudioCue[];
}

export interface RenderOptions {
  subframes: number; // temporal/spatial samples per frame
  shutter: number; // fraction of the frame interval the shutter is open (0.5 = 180 deg)
}

/**
 * Deterministic offline renderer. Every frame is a pure function of its index:
 * N sub-frames are rendered with low-discrepancy sub-pixel jitter (AA), lens
 * samples (depth of field) and shutter times (motion blur), accumulated in a
 * 32-bit float buffer, then post-processed.
 */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly width: number;
  readonly height: number;
  readonly hdr: THREE.WebGLRenderTarget;
  readonly post: PostFX;
  readonly typography: Typography;
  episode!: Episode;
  /** QA multiplier applied on top of the episode exposure (debugging only). */
  exposureMul = 1;
  private pixelBuf: Uint8Array;

  constructor(width: number, height: number, canvas?: HTMLCanvasElement) {
    this.width = width;
    this.height = height;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
      logarithmicDepthBuffer: false,
    });
    // Additive accumulation into 32-bit float targets requires EXT_float_blend;
    // without it the blend is silently dropped and only the last sub-frame survives.
    const gl = this.renderer.getContext();
    if (!gl.getExtension('EXT_float_blend')) throw new Error('EXT_float_blend unavailable: sub-frame accumulation impossible');
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    // Never clear implicitly: accumulation passes must add onto the buffer.
    this.renderer.autoClear = false;
    this.hdr = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
    });
    this.post = new PostFX(this.renderer, width, height);
    this.typography = new Typography(width, height);
    this.pixelBuf = new Uint8Array(width * height * 4);
  }

  async load(episode: Episode) {
    this.episode = episode;
    await this.typography.ready();
    await episode.init(this);
  }

  renderFrame(frame: number, opts: RenderOptions, textOverride?: TextCue[]) {
    const ep = this.episode;
    const fps = ep.meta.fps;
    const T = frame / fps;
    const shots = ep.shotsAt(T).filter((s) => s.weight > 1e-4);
    const N = Math.max(1, Math.round(opts.subframes * (opts.subframes > 1 && ep.sampleScale ? ep.sampleScale(T) : 1)));
    this.post.clearAccum();
    for (let i = 0; i < N; i++) {
      // Rotate the sample pattern per frame so residual noise does not lock to the image.
      const k = i + 1 + (frame % 7) * N;
      const jitter: [number, number] = N > 1 ? [halton(k, 2) - 0.5, halton(k, 3) - 0.5] : [0, 0];
      const lens = N > 1 ? concentricDisk(halton(k, 5), halton(k, 7)) : ([0, 0] as [number, number]);
      // stratified shutter samples centred on the frame time
      const shutterT = N > 1 ? ((i + 0.5) / N - 0.5) * opts.shutter / fps : 0;
      const ctx: SubframeContext = {
        time: T + shutterT,
        frameTime: T,
        jitter,
        lens,
        width: this.width,
        height: this.height,
      };
      for (const sw of shots) {
        this.renderer.setRenderTarget(this.hdr);
        this.renderer.setClearColor(0x000000, 1);
        this.renderer.clear(true, true, false);
        sw.shot.render(this.renderer, ctx);
        this.post.accumulate(this.hdr.texture, sw.weight / N);
      }
    }
    this.typography.draw(T, textOverride ?? ep.text);
    const post = ep.post(T);
    post.exposure *= this.exposureMul;
    this.post.finish(post, this.typography.texture, frame);
  }

  /** Read the final 8-bit frame (top-down RGBA). */
  readPixels(): Uint8Array {
    this.renderer.readRenderTargetPixels(this.post.output, 0, 0, this.width, this.height, this.pixelBuf);
    // flip vertically (GL origin is bottom-left)
    const w = this.width * 4;
    const out = new Uint8Array(this.pixelBuf.length);
    for (let y = 0; y < this.height; y++) {
      out.set(this.pixelBuf.subarray((this.height - 1 - y) * w, (this.height - y) * w), y * w);
    }
    return out;
  }
}
