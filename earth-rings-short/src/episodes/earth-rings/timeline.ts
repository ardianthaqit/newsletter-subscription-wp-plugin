/**
 * Pure-data timeline for "What if Earth had rings?" (no GPU imports), shared by
 * the renderer and the Node-side audio synthesizer so picture and sound stay in sync.
 */
export const TIMELINE = {
  hookEnd: 2.0,
  revealPeak: 2.45, // rings catch the sun broadly: bass impact
  establish: 5.0,
  groundIn: [5.25, 5.55] as [number, number], // orbit -> ground dissolve
  payoff: 8.5,
  loopOut: [9.5, 10.0] as [number, number], // ground -> opening dissolve
};

export const AUDIO_CUES = [
  { t: 0.0, type: 'ambience', dur: 10.0, gain: 0.75 },
  { t: 0.0, type: 'rumble', dur: 5.4, gain: 0.6 },
  { t: 0.35, type: 'riser', dur: 2.1, gain: 0.35 },
  { t: TIMELINE.revealPeak, type: 'impact', gain: 0.62 },
  { t: 3.0, type: 'shimmer', dur: 1.6, gain: 0.4 },
  { t: 4.85, type: 'whoosh', dur: 0.75, gain: 0.7 },
  { t: TIMELINE.groundIn[0] + 0.1, type: 'airburst', gain: 0.5 },
  { t: 5.4, type: 'wind', dur: 4.6, gain: 1.0 },
  { t: TIMELINE.payoff, type: 'swell', dur: 1.5, gain: 0.7 },
  { t: 9.4, type: 'whoosh', dur: 0.6, gain: 0.35, reverse: true },
];
