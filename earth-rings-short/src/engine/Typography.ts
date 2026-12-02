import * as THREE from 'three';
import { clamp, smootherstep, easeOutCubic } from './math';

export interface TextCue {
  lines: string[];
  start: number; // seconds
  end: number;
  /** vertical centre of the text block, 0 = top, 1 = bottom */
  y: number;
  size: number; // px at 1080 wide
  weight: 300 | 400 | 500 | 600;
  tracking: number; // em
  uppercase?: boolean;
  lineHeight?: number; // multiple of size
  /** stagger between words for the reveal, seconds */
  stagger?: number;
  fadeIn?: number;
  fadeOut?: number;
  color?: string;
}

/**
 * Minimal documentary typography rendered with Canvas2D into a texture.
 * Words reveal with a soft blur-to-sharp focus pull, a short rise and opacity
 * ramp; exit is a gentle dissolve. Everything is a pure function of time.
 */
export class Typography {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private scale: number;
  constructor(readonly width: number, readonly height: number, private family = 'InterDisplay') {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx = this.canvas.getContext('2d')!;
    this.scale = width / 1080;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.flipY = false;
    this.texture.premultiplyAlpha = true;
    this.texture.colorSpace = THREE.NoColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
  }

  async ready() {
    await Promise.all([300, 400, 500, 600].map((w) => document.fonts.load(`${w} 40px ${this.family}`)));
    await document.fonts.ready;
  }

  draw(t: number, cues: TextCue[]) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    for (const cue of cues) {
      if (t < cue.start - 0.01 || t > cue.end + 0.01) continue;
      this.drawCue(t, cue);
    }
    this.texture.needsUpdate = true;
  }

  private drawCue(t: number, cue: TextCue) {
    const ctx = this.ctx;
    const s = this.scale;
    const size = cue.size * s;
    const lh = (cue.lineHeight ?? 1.18) * size;
    const fadeIn = cue.fadeIn ?? 0.6;
    const fadeOut = cue.fadeOut ?? 0.45;
    const stagger = cue.stagger ?? 0.07;
    const exit = 1 - smootherstep(cue.end - fadeOut, cue.end, t);
    ctx.font = `${cue.weight} ${size}px ${this.family}`;
    ctx.textBaseline = 'middle';
    const tracking = cue.tracking * size;
    const lines = cue.lines.map((l) => (cue.uppercase ? l.toUpperCase() : l));
    const blockH = lh * (lines.length - 1);
    let wordIndex = 0;
    lines.forEach((line, li) => {
      const words = line.split(' ');
      const spaceW = ctx.measureText(' ').width + tracking;
      const widths = words.map((w) => this.measureTracked(w, tracking));
      const total = widths.reduce((a, b) => a + b, 0) + spaceW * (words.length - 1);
      let x = (this.width - total) / 2;
      const y = cue.y * this.height - blockH / 2 + li * lh;
      words.forEach((word, wi) => {
        const t0 = cue.start + wordIndex * stagger;
        const k = clamp((t - t0) / fadeIn);
        const e = easeOutCubic(k);
        const alpha = smootherstep(0, 1, k) * exit;
        if (alpha > 0.002) {
          const rise = (1 - e) * 0.28 * size;
          const blur = (1 - e) * 0.16 * size + (1 - exit) * 0.06 * size;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.filter = blur > 0.25 ? `blur(${blur.toFixed(2)}px)` : 'none';
          // soft contact shadow for legibility over bright sky/planet
          ctx.shadowColor = 'rgba(0,0,0,0.55)';
          ctx.shadowBlur = 0.45 * size;
          ctx.shadowOffsetY = 0.04 * size;
          ctx.fillStyle = cue.color ?? 'rgba(246,244,240,1)';
          this.fillTracked(word, x, y + rise, tracking);
          ctx.restore();
        }
        x += widths[wi] + spaceW;
        wordIndex++;
      });
    });
  }

  private measureTracked(text: string, tracking: number) {
    let w = 0;
    for (const ch of text) w += this.ctx.measureText(ch).width + tracking;
    return w - tracking;
  }
  private fillTracked(text: string, x: number, y: number, tracking: number) {
    if (Math.abs(tracking) < 0.01) {
      this.ctx.fillText(text, x, y);
      return;
    }
    // kerning-preserving tracking: position each glyph by measuring the prefix
    let prefix = '';
    let i = 0;
    for (const ch of text) {
      const px = this.ctx.measureText(prefix).width + i * tracking;
      this.ctx.fillText(ch, x + px, y);
      prefix += ch;
      i++;
    }
  }
}
