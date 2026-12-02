/**
 * Render QA stills at given times:  npx tsx scripts/stills.ts --times 0,2,4 --scale 0.5 --sub 4 --out output/qa
 */
import { openEpisode } from './browser';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce<string[][]>((acc, a, i, arr) => (a.startsWith('--') ? [...acc, [a.slice(2), arr[i + 1]]] : acc), []),
);
const times = (args.times ?? '0,2,4,6,8,9.5').split(',').map(Number);
const scale = parseFloat(args.scale ?? '0.5');
const sub = parseInt(args.sub ?? '4', 10);
const out = args.out ?? 'output/qa';
const episode = args.episode ?? 'earth-rings';
fs.mkdirSync(out, { recursive: true });

const ep = await openEpisode(episode, scale, (args.exp ? `&exp=${args.exp}` : '') + (args.dbg ? `&dbgTerrain=${args.dbg}` : '') + (args.hide ? `&hide=${args.hide}` : ''));
const { renderWidth: W, renderHeight: H, fps } = ep.info.meta;
for (const t of times) {
  const frame = Math.round(t * fps);
  const t0 = Date.now();
  const px = await ep.render(frame, { subframes: sub, shutter: 0.5 });
  const file = path.join(out, `t${t.toFixed(2).padStart(5, '0')}.png`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '-', '-frames:v', '1', file], { input: px });
  console.log(`t=${t}s frame ${frame} -> ${file} (${Date.now() - t0} ms)`);
}
await ep.close();
