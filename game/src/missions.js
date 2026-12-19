// missions.js — 8 sorties over the archipelago plus free flight. 42 sky rings in all.
import { ISLANDS } from './archipelago.js';

// kind: rings | drop | rescue | photo | landing | storm
// time: day | golden | dusk | night ; wind in m/s [x,z]; storm 0..1 gust strength.
export const MISSIONS = [
  { id: 'first-post', title: 'First Post to Kala Bay', kind: 'rings', from: 0, to: 1, rings: 6,
    time: 'day', wind: [2, 1], storm: 0, par: 150, pay: 120,
    brief: 'Six brass rings mark the mail lane to Kala Bay. Thread them in order, then splash down in the harbour.' },
  { id: 'medicine-drop', title: 'Medicine Drop, Palmrest', kind: 'drop', from: 0, to: 3, rings: 0,
    time: 'day', wind: [-3, 2], storm: 0.1, par: 170, pay: 180,
    brief: 'Palmrest clinic needs the crate. Line up over the red target cross and press SPACE to drop. Low and slow wins.' },
  { id: 'gullspire-rescue', title: 'Gullspire Rescue Beacon', kind: 'rescue', from: 1, to: 4, rings: 5,
    time: 'golden', wind: [4, -2], storm: 0.15, par: 190, pay: 240,
    brief: 'A fishing crew is stranded under Gullspire. Follow the beacon rings and land on the water beside their boat.' },
  { id: 'crater-survey', title: 'Ashmother Crater Survey', kind: 'photo', from: 0, to: 5, rings: 0,
    time: 'day', wind: [1, -3], storm: 0.1, par: 200, pay: 300,
    brief: 'Geologists want three photographs of Ashmother\'s crater. Ride her ash thermal, press SPACE over each marker.' },
  { id: 'sirocco-slalom', title: 'Sirocco Slalom', kind: 'rings', from: 2, to: 7, rings: 7,
    time: 'golden', wind: [6, 3], storm: 0.3, par: 160, pay: 340,
    brief: 'Seven rings down the Sirocco coast in a crosswind. Bank hard, mind the stall, keep the throttle honest.' },
  { id: 'lantern-night', title: 'Lantern Isle Night Mail', kind: 'landing', from: 3, to: 8, rings: 8,
    time: 'night', wind: [-2, -2], storm: 0.05, par: 230, pay: 420,
    brief: 'Eight lit rings through the dark to Lantern Isle. Finish with a runway landing between the lamps.' },
  { id: 'cinder-dive', title: 'Cinder Cay Dive', kind: 'rings', from: 7, to: 2, rings: 6,
    time: 'dusk', wind: [3, 5], storm: 0.35, par: 150, pay: 500,
    brief: 'Climb on Cinder Cay\'s thermal, then dive the ring line to Sirocco before the light goes.' },
  { id: 'ash-storm-final', title: 'The Ash Storm Run', kind: 'storm', from: 5, to: 0, rings: 10,
    time: 'dusk', wind: [-9, 6], storm: 1, par: 260, pay: 800,
    brief: 'Ashmother is erupting and Emberfall needs the serum. Ten rings through the storm front. Bring her home.' },
];
export const TOTAL_RINGS = MISSIONS.reduce((s, m) => s + m.rings, 0);

// Deterministic ring course between two islands: a climbing, weaving lane.
export function ringCourse(mission) {
  const a = ISLANDS[mission.from], b = ISLANDS[mission.to];
  const rings = [];
  for (let i = 0; i < mission.rings; i++) {
    const t = (i + 1) / (mission.rings + 1);
    const weave = Math.sin(t * Math.PI * 2.2 + mission.from) * 420 * Math.sin(t * Math.PI);
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const px = -dz / len, pz = dx / len;
    rings.push({
      x: a.x + dx * t + px * weave,
      y: 330 + Math.sin(t * Math.PI) * 330 + (i % 2) * 90,
      z: a.z + dz * t + pz * weave,
      heading: Math.atan2(-dx, -dz),
      radius: 46,
    });
  }
  return rings;
}

export function missionTarget(mission) {
  const isl = ISLANDS[mission.to];
  if (mission.kind === 'drop') return { x: isl.x, y: isl.h * 0.35 + 30, z: isl.z, radius: 130, label: 'DROP ZONE' };
  if (mission.kind === 'rescue') return { x: isl.x + isl.r * 1.08, y: 4, z: isl.z + isl.r * 0.4, radius: 170, label: 'RESCUE BOAT' };
  if (mission.kind === 'photo') return { x: isl.x, y: isl.h + 130, z: isl.z, radius: 340, label: 'CRATER' };
  return { x: isl.x, y: 120, z: isl.z, radius: isl.r * 0.8, label: isl.name.toUpperCase() };
}

export const TIME_OF_DAY = {
  day:    { sunDir: [0.45, 0.72, -0.35], sunCol: '#fff3da', ambient: [0.44,0.48,0.54],
            zenith: '#2a6fc4', horizon: '#cfe8f2', fog: '#bcd9ea', fogDensity: 0.000082, stars: 0,
            deep: '#0d4a6e', shallow: '#3fa7b8' },
  golden: { sunDir: [-0.78, 0.24, -0.42], sunCol: '#ffb066', ambient: [0.52,0.48,0.5],
            zenith: '#3563a8', horizon: '#f6c88e', fog: '#d9b98f', fogDensity: 0.000052, stars: 0,
            deep: '#123f63', shallow: '#4a8fa8' },
  dusk:   { sunDir: [-0.85, 0.09, 0.3], sunCol: '#ff8a55', ambient: [0.42,0.4,0.52],
            zenith: '#26356e', horizon: '#ff9a66', fog: '#a87a6e', fogDensity: 0.00006, stars: 0.35,
            deep: '#0e3352', shallow: '#356b86' },
  night:  { sunDir: [0.4, 0.55, 0.55], sunCol: '#7e9cc8', ambient: [0.14,0.17,0.26],
            zenith: '#060d24', horizon: '#1c2c4e', fog: '#16233c', fogDensity: 0.0001, stars: 1,
            deep: '#07263e', shallow: '#17455e' },
};
