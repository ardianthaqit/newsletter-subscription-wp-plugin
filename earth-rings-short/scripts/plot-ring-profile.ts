// Dev utility: dump the ring optical-depth/albedo profile as CSV for inspection.
import { buildRingProfile, EARTH_RINGS } from '../src/components/RingProfile';
const { data } = buildRingProfile(EARTH_RINGS);
const N = data.length / 4;
const rows: string[] = [];
for (let i = 0; i < N; i++) rows.push(`${(EARTH_RINGS.inner + ((i + 0.5) / N) * (EARTH_RINGS.outer - EARTH_RINGS.inner)).toFixed(5)},${data[i * 4].toFixed(4)},${data[i * 4 + 1].toFixed(4)}`);
process.stdout.write(rows.join('\n'));
