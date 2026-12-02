/** Synthesize the episode soundtrack:  npx tsx scripts/audio.ts [--out output/audio.wav] */
import fs from 'node:fs';
import path from 'node:path';
import { renderMix, encodeWav } from '../src/audio/synth';
import { AUDIO_CUES } from '../src/episodes/earth-rings/timeline';

export function buildAudio(out: string, duration = 10) {
  const { L, R } = renderMix(AUDIO_CUES, duration);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, encodeWav(L, R));
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('audio.ts')) {
  const i = process.argv.indexOf('--out');
  const out = i > 0 ? process.argv[i + 1] : 'output/audio.wav';
  const t0 = Date.now();
  buildAudio(out);
  console.log(`audio -> ${out} (${Date.now() - t0} ms)`);
}
