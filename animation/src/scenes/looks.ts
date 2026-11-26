import {SEASONS} from '../environment/Tree';
import {HillLook} from './HillSet';

export const DAWN: HillLook = {
  sky: [[0, '#2b2f5e'], [0.45, '#b06a8a'], [0.72, '#f2a477'], [1, '#ffd9a0']],
  sun: {x: 1180, y: 610, r: 60, color: '#fff0c8', glow: '#ffc68a', glowR: 9},
  stars: 0.35,
  cloud: ['#f1b9a8', '#b97a92'],
  mountain: ['#8c6f97', '#5f4d78'],
  far: ['#6d5a82', '#e8a58f'],
  mid: ['#4f4a6e', '#d99a86'],
  hill: ['#56607a', '#3e4560', '#f0b293'],
  grass: ['#6a7690', '#47506a'],
  fog: '#f3c3b0',
  fogOpacity: 0.6,
  light: 1,
  season: SEASONS.spring,
};

export const SPRING: HillLook = {
  sky: [[0, '#5fa6d9'], [0.6, '#a9d6ee'], [1, '#e6f3ee']],
  sun: {x: 1500, y: 170, r: 55, color: '#fffbe8', glow: '#fff3c0', glowR: 6, intensity: 0.8},
  cloud: ['#ffffff', '#cfe1ee'],
  mountain: ['#9cc0d8', '#7aa0c0', '#f4f8fb'],
  far: ['#86b98a', '#c9e6a6'],
  mid: ['#6aa66b', '#b8dd8e'],
  hill: ['#7cbf5f', '#5a9a4c', '#c9ea8e'],
  grass: ['#8fcf68', '#5c9a4a'],
  fog: '#e6f3ee',
  fogOpacity: 0.55,
  light: 1,
  season: SEASONS.spring,
};

export const SUNSET: HillLook = {
  sky: [[0, '#3b2a5e'], [0.35, '#a6467a'], [0.65, '#f07a4f'], [0.88, '#ffc36b'], [1, '#ffe2a0']],
  sun: {x: 520, y: 690, r: 80, color: '#fff1c2', glow: '#ff9d5c', glowR: 8},
  stars: 0.2,
  cloud: ['#f2906a', '#a24a6c'],
  mountain: ['#9a4f72', '#6b3a62'],
  far: ['#6e3a62', '#ff9f6b'],
  mid: ['#4a2d52', '#ff8f5c'],
  hill: ['#3c2a48', '#2a1d35', '#ffb36b'],
  grass: ['#5a3c5c', '#3a2840'],
  fog: '#ff9f7a',
  fogOpacity: 0.45,
  light: -1,
  season: SEASONS.dusk,
  town: {color: '#4a2d52', window: '#ffd27a', lit: 0.5},
};

export const AUTUMN: HillLook = {
  sky: [[0, '#6f7f96'], [0.55, '#c9b49a'], [1, '#efd3a8']],
  sun: {x: 1450, y: 330, r: 50, color: '#fff2d0', glow: '#ffd59a', glowR: 7, intensity: 0.7},
  cloud: ['#e9dccb', '#a9a2a6'],
  mountain: ['#8f8f9e', '#6d6d80'],
  far: ['#a7875e', '#e6c08a'],
  mid: ['#8c5f3c', '#e3a563'],
  hill: ['#b8873f', '#8a5f2e', '#f2c37a'],
  grass: ['#d0a050', '#9a6c34'],
  fog: '#efd3a8',
  fogOpacity: 0.5,
  light: 1,
  season: SEASONS.autumn,
};

export const GOLDEN: HillLook = {
  sky: [[0, '#1f2650'], [0.4, '#5b4a7c'], [0.72, '#e0906a'], [1, '#ffc98a']],
  sun: {x: 1620, y: 640, r: 70, color: '#fff0c4', glow: '#ffb36b', glowR: 8},
  stars: 0.75,
  cloud: ['#e7a08a', '#6e5682'],
  mountain: ['#6d5684', '#4a3d66'],
  far: ['#4f4270', '#ffae7a'],
  mid: ['#3a3258', '#f2a070'],
  hill: ['#4d5a3e', '#353f2d', '#ffc07a'],
  grass: ['#6a7a4c', '#46523a'],
  fog: '#f0a888',
  fogOpacity: 0.4,
  light: 1,
  season: SEASONS.golden,
};
