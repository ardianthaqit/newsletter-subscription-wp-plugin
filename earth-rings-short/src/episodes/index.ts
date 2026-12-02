import type { Episode } from '../engine/Engine';
import { createEarthRingsEpisode } from './earth-rings/episode';

/** Registry of what-if episodes. Add new episodes here. */
export const episodes: Record<string, () => Episode> = {
  'earth-rings': createEarthRingsEpisode,
};
