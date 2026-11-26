import React from 'react';
import {Layer} from '../camera/Camera';
import {CloudBank, Sky, Stars, Sun} from '../environment/Sky';
import {Hills, Mist, Mountains} from '../environment/Terrain';
import {Grass} from '../environment/Foliage';
import {Season, Tree} from '../environment/Tree';
import {Town} from '../environment/Town';
import {C, mix} from '../theme';

/**
 * The recurring location: a lone hill above a valley. Each life stage revisits it
 * under a different season / time of day — same geography, new light.
 */
export type HillLook = {
  sky: [number, string][];
  sun?: {x: number; y: number; r: number; color: string; glow: string; glowR?: number; intensity?: number};
  stars?: number;
  cloud: [string, string];
  mountain: [string, string, string?];
  far: [string, string]; // colour, rim
  mid: [string, string];
  hill: [string, string, string]; // base, shade, rim
  grass: [string, string];
  fog: string;
  fogOpacity: number;
  light: 1 | -1;
  season: Season;
  town?: {color: string; window: string; lit: number};
};

/** Height of the main hill's surface at world x (keeps characters planted on the curve). */
export const hillY = (x: number) => 250 + Math.pow(x / 1000, 2) * 170;

const hillPath = () => {
  const pts: string[] = [];
  for (let x = -2600; x <= 2600; x += 40) pts.push(`${x},${hillY(x).toFixed(1)}`);
  return `M${pts.join(' L')} L2600,2400 L-2600,2400 Z`;
};
const HILL_D = hillPath();
const HILL_CREST = HILL_D.split(' L2600,2400')[0];

export const TREE_X = 90;

export const HillBackground: React.FC<{frame: number; look: HillLook}> = ({frame, look}) => (
  <>
    <Layer depth={Infinity}>
      <Sky stops={look.sky} />
      {look.stars ? <Stars frame={frame} opacity={look.stars} /> : null}
      {look.sun && <Sun {...look.sun} />}
    </Layer>
    <Layer depth={14}>
      <g transform="translate(-960 -540)">
        <CloudBank frame={frame} color={look.cloud[0]} shade={look.cloud[1]} y={180} seed={3} count={6} speed={0.25} />
      </g>
    </Layer>
    <Layer depth={7}>
      <Mountains y={120} height={330} lit={look.mountain[0]} dark={look.mountain[1]} snow={look.mountain[2]} seed={4} lightFrom={look.light > 0 ? 1 : -1} />
      <Mist y={130} color={look.fog} opacity={look.fogOpacity} height={180} frame={frame} />
    </Layer>
    <Layer depth={4}>
      <Hills y={170} amp={90} color={look.far[0]} rim={look.far[1]} seed={7} freq={0.0012} x0={-3200} x1={3200} rimWidth={4} />
      {look.town && <Town frame={frame} y={235} x0={-1300} x1={600} color={mix(look.far[0], '#000', 0.15)} window={look.town.window} litRatio={look.town.lit} scale={0.7} />}
      <Mist y={250} color={look.fog} opacity={look.fogOpacity * 0.8} height={140} frame={frame + 300} />
    </Layer>
    <Layer depth={2.2}>
      <Hills y={300} amp={70} color={look.mid[0]} rim={look.mid[1]} seed={11} freq={0.0018} x0={-3000} x1={3000} rimWidth={5} />
      {/* distant trees along the mid ridge */}
      {Array.from({length: 18}).map((_, i) => {
        const x = -2200 + i * 260 + (i % 3) * 40;
        return (
          <g key={i} transform={`translate(${x} ${310 + Math.sin(i) * 30})`}>
            <rect x={-4} y={-30} width={8} height={30} fill={mix(look.mid[0], '#000', 0.35)} />
            <ellipse cx={0} cy={-48} rx={22} ry={32} fill={mix(look.mid[0], '#000', 0.2)} />
          </g>
        );
      })}
    </Layer>
  </>
);

/** The main hill (action plane) incl. the tree. Characters render between `behind` and the foreground grass. */
export const HillGround: React.FC<{
  frame: number;
  look: HillLook;
  growth: number;
  children?: React.ReactNode;
  behindTree?: React.ReactNode;
  wind?: number;
}> = ({frame, look, growth, children, behindTree, wind = 1}) => (
  <Layer depth={1}>
    <path d={HILL_D} fill={look.hill[0]} stroke={C.outline} strokeWidth={5} />
    <path d={HILL_D} fill={look.hill[1]} transform="translate(0 70)" opacity={0.55} />
    <path d={HILL_D} fill={look.hill[1]} transform="translate(0 170)" opacity={0.8} />
    <path d={HILL_CREST} fill="none" stroke={look.hill[2]} strokeWidth={7} opacity={0.75} transform="translate(0 6)" />
    <Grass frame={frame} y={hillY(0) - 4} x0={-1500} x1={-260} color={look.grass[0]} shade={look.grass[1]} density={0.02} height={26} seed={5} wind={wind} />
    <Grass frame={frame} y={hillY(0) - 4} x0={300} x1={1500} color={look.grass[0]} shade={look.grass[1]} density={0.02} height={26} seed={6} wind={wind} />
    {behindTree}
    <Tree x={TREE_X} y={hillY(TREE_X) + 4} growth={growth} season={look.season} frame={frame} light={look.light} wind={wind} />
    {children}
  </Layer>
);

export const HillForeground: React.FC<{frame: number; look: HillLook; wind?: number}> = ({frame, look, wind = 1}) => (
  <Layer depth={0.6}>
    <Grass
      frame={frame}
      y={640}
      x0={-1700}
      x1={1700}
      color={mix(look.grass[1], '#000', 0.35)}
      shade={mix(look.grass[1], '#000', 0.5)}
      density={0.03}
      height={90}
      seed={21}
      wind={wind}
    />
    <rect x={-2000} y={655} width={4000} height={600} fill={mix(look.hill[1], '#000', 0.45)} />
  </Layer>
);
