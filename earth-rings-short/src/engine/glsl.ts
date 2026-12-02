import atmosphere from './shaders/atmosphere.glsl?raw';
import rings from './shaders/rings.glsl?raw';
import noRings from './shaders/noRings.glsl?raw';
import noise from './shaders/noise.glsl?raw';

export const GLSL = { atmosphere, rings, noRings, noise };

/** Concatenate GLSL chunks into a single shader source. */
export const glsl = (...chunks: string[]) => chunks.join('\n');
