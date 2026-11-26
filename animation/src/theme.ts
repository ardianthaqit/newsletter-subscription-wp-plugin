/** Character + world palette. Characters always use these exact values for consistency. */
export const C = {
  outline: '#1d1a1f',
  ivory: '#f4ecd8',
  ivoryShade: '#d8c9a8',
  eye: '#141216',
  blush: '#f2a8a0',
  mouth: '#3a1c22',
  tongue: '#e07a7a',
  hoodie: '#1f5c5e',
  hoodieShade: '#143f42',
  hoodieLight: '#2c7476',
  trousers: '#3a3d44',
  trousersShade: '#272930',
  shoe: '#ece6da',
  shoeShade: '#c4bcab',
  sole: '#2b2a2e',
  gray: '#c9c6c2',
  grayShade: '#9e9a95',
};

const toRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const toHex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

/** Mix two hex colours; t=0 → a, t=1 → b. Used for aerial perspective and grading. */
export const mix = (a: string, b: string, t: number) => {
  const [r1, g1, b1] = toRgb(a);
  const [r2, g2, b2] = toRgb(b);
  return toHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
};

export const shade = (a: string, amt: number) => mix(a, amt > 0 ? '#ffffff' : '#000000', Math.abs(amt));
