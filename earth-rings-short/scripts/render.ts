/**
 * Deterministic offline render of a full episode.
 *
 *   npx tsx scripts/render.ts                 # final quality -> output/final.mp4 (+ thumbnail, preview, metadata)
 *   npx tsx scripts/render.ts --preview       # half resolution, fewer samples -> output/preview_draft.mp4
 *   npx tsx scripts/render.ts --from 0 --to 120   # render a frame range only (segments are resumable)
 *
 * Frames are rendered in headless Chromium (SwiftShader WebGL2), read back as raw
 * RGBA and piped straight into FFmpeg. Work is split into segments so an
 * interrupted render resumes where it stopped.
 */
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { openEpisode } from './browser';
import { buildAudio } from './audio';

const argv = process.argv.slice(2);
const flag = (k: string) => argv.includes(`--${k}`);
const opt = (k: string, d: string) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv[i + 1] : d;
};

const preview = flag('preview');
const episodeId = opt('episode', 'earth-rings');
const scale = parseFloat(opt('scale', preview ? '0.5' : '1'));
const subframes = parseInt(opt('sub', preview ? '2' : '8'), 10);
const shutter = parseFloat(opt('shutter', '0.5')); // 180-degree shutter
const segLen = parseInt(opt('seg', '30'), 10);
const outDir = opt('out', 'output');
const work = path.join(outDir, preview ? 'segments_preview' : 'segments');
fs.mkdirSync(work, { recursive: true });

function ffmpegEncoder(file: string, w: number, h: number, fps: number) {
  const args = [
    '-y', '-loglevel', 'error',
    '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-r', String(fps), '-i', '-',
    // intermediate: visually lossless, 4:4:4 so chroma is only subsampled once at the final encode
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '8', '-pix_fmt', 'yuv444p',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    file,
  ];
  const p = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
  return p;
}

const t0 = Date.now();
const ep = await openEpisode(episodeId, scale);
const meta = ep.info.meta;
const W = meta.renderWidth;
const H = meta.renderHeight;
const fps = meta.fps;
const total = Math.round(meta.duration * fps);
const from = parseInt(opt('from', '0'), 10);
const to = Math.min(total, parseInt(opt('to', String(total)), 10));
console.log(`[render] ${meta.title} ${W}x${H}@${fps} frames ${from}-${to - 1} sub=${subframes} shutter=${shutter}`);

const segments: string[] = [];
for (let s = Math.floor(from / segLen) * segLen; s < to; s += segLen) {
  const e = Math.min(s + segLen, total);
  const file = path.join(work, `seg_${String(s).padStart(5, '0')}_${String(e).padStart(5, '0')}.mp4`);
  segments.push(file);
  if (fs.existsSync(file) && fs.statSync(file).size > 0) {
    console.log(`[render] skip ${file} (exists)`);
    continue;
  }
  const tmp = file + '.part.mp4';
  const enc = ffmpegEncoder(tmp, W, H, fps);
  const ts = Date.now();
  for (let f = s; f < e; f++) {
    const px = await ep.render(f, { subframes, shutter });
    if (!enc.stdin.write(px)) await new Promise((r) => enc.stdin.once('drain', r));
  }
  enc.stdin.end();
  await new Promise<void>((res, rej) => enc.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exit ${c}`)))));
  fs.renameSync(tmp, file);
  const dt = (Date.now() - ts) / 1000;
  const done = e;
  const eta = ((Date.now() - t0) / 1000 / Math.max(1, done - from)) * (to - done);
  console.log(`[render] ${file} ${(dt / (e - s)).toFixed(2)} s/frame, ETA ${(eta / 60).toFixed(1)} min`);
}

const fullRange = from === 0 && to === total;
if (fullRange) {
  // ---- thumbnail: hero still with extra samples and the title card
  if (!preview) {
    const thumbT = parseFloat(opt('thumb', '7.9'));
    const px: Buffer = Buffer.from(
      await ep.evaluate(
        ([t, n]: [number, number]) => window.__whatif.renderStill(t, n, [
          { lines: ['What if Earth', 'had rings?'], start: -1, end: 1e9, y: 0.13, size: 84, weight: 600, tracking: 0.06, uppercase: true, fadeIn: 0.001 },
        ]),
        [thumbT, 24],
      ),
      'base64',
    );
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '-', '-frames:v', '1', path.join(outDir, 'thumbnail.png')], { input: px });
    console.log('[render] thumbnail.png');
  }
  await ep.close();

  // ---- concat segments, synthesize + master audio, final encode
  const list = path.join(work, 'list.txt');
  fs.writeFileSync(list, segments.map((s) => `file '${path.resolve(s)}'`).join('\n'));
  const wav = buildAudio(path.join(outDir, 'audio.wav'), meta.duration);
  const finalName = preview ? 'preview_draft.mp4' : 'final.mp4';
  const finalPath = path.join(outDir, finalName);
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'concat', '-safe', '0', '-i', list,
    '-i', wav,
    '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'libx264', '-preset', preview ? 'medium' : 'slow', '-crf', preview ? '20' : '14',
    '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p',
    '-x264-params', 'aq-mode=3:deblock=-1,-1',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-r', String(fps), '-frames:v', String(total),
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11',
    '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
    '-movflags', '+faststart',
    '-metadata', `title=${meta.title}`,
    finalPath,
  ]);
  console.log(`[render] ${finalPath}`);

  if (!preview) {
    // lightweight preview (half resolution) for quick review/sharing
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error', '-i', finalPath,
      '-vf', 'scale=540:960:flags=lanczos', '-c:v', 'libx264', '-preset', 'medium', '-crf', '22', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', path.join(outDir, 'preview.mp4'),
    ]);
    console.log('[render] preview.mp4');

    const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', finalPath]).toString());
    const v = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
    const a = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'audio');
    const metadata = {
      title: meta.title,
      episode: meta.id,
      file: 'final.mp4',
      video: { codec: v.codec_name, profile: v.profile, width: v.width, height: v.height, fps: v.r_frame_rate, frames: Number(v.nb_frames), pix_fmt: v.pix_fmt, duration: Number(v.duration) },
      audio: { codec: a.codec_name, sample_rate: Number(a.sample_rate), channels: a.channels, bitrate: Number(a.bit_rate), duration: Number(a.duration) },
      container_duration: Number(probe.format.duration),
      size_bytes: Number(probe.format.size),
      render: { engine: 'three.js + custom GLSL (WebGL2, SwiftShader, deterministic)', subframes_per_frame: subframes, shutter_angle_deg: shutter * 360, motion_blur: 'temporal sub-frame accumulation', antialiasing: 'sub-pixel jittered accumulation', depth_of_field: 'thin-lens aperture sampling' },
      youtube: {
        title: 'What If Earth Had Rings Like Saturn? 🪐 #shorts',
        description: 'A scientifically grounded look at an Earth with a Saturn-like ring system: ring structure scaled from Saturn\'s C, B, A and F rings, inside Earth\'s Roche limit, with Earth\'s shadow on the rings and the rings\' shadow on Earth. Ground view from the Karakoram at sunrise.',
        tags: ['what if', 'earth rings', 'saturn', 'space', 'science', 'astronomy', '3d animation', 'shorts'],
      },
      credits: {
        textures: 'NASA Visible Earth / Blue Marble (public domain) via three-globe and webgl-earth repositories; NASA Black Marble city lights (public domain) via three.js examples',
        font: 'Inter Display (SIL Open Font License)',
        audio: 'Procedurally synthesized in-house (src/audio/synth.ts)',
      },
      rendered_at: new Date().toISOString(),
      render_seconds: Math.round((Date.now() - t0) / 1000),
    };
    fs.writeFileSync(path.join(outDir, 'metadata.json'), JSON.stringify(metadata, null, 2));
    console.log('[render] metadata.json');
  }
} else {
  await ep.close();
}
console.log(`[render] done in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
