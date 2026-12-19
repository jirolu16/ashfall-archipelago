// archipelago.js — the 9 volcanic islands: heightfield, biomes, harbours and runways.
import { clamp, lerp, smoothstep, fbm, hexColor, mixColor } from './math3d.js';

// x/z in metres, r = island radius, h = peak height. Volcanoes breathe ash thermals.
export const ISLANDS = [
  { name: 'Emberfall',   x: 0,     z: 0,     r: 1500, h: 520, volcano: true,  town: 26, runway: 0.4 },
  { name: 'Kala Bay',    x: -2600, z: -1900, r: 1050, h: 260, volcano: false, town: 34, runway: 1.1 },
  { name: 'Sirocco',     x: 2500,  z: -2100, r: 950,  h: 340, volcano: true,  town: 12, runway: -0.7 },
  { name: 'Palmrest',    x: -3000, z: 1500,  r: 1150, h: 210, volcano: false, town: 40, runway: 0.2 },
  { name: 'Gullspire',   x: 2900,  z: 1400,  r: 820,  h: 430, volcano: false, town: 8,  runway: 2.4 },
  { name: 'Ashmother',   x: 300,   z: -3400, r: 1350, h: 640, volcano: true,  town: 6,  runway: 0.9 },
  { name: 'Tidewater',   x: -900,  z: 3200,  r: 1000, h: 180, volcano: false, town: 30, runway: -1.9 },
  { name: 'Cinder Cay',  x: 3600,  z: -300,  r: 640,  h: 300, volcano: true,  town: 4,  runway: 1.8 },
  { name: 'Lantern Isle',x: -3800, z: -400,  r: 760,  h: 240, volcano: false, town: 18, runway: 2.9 },
];
export const WORLD_RADIUS = 5200;

export function islandAt(x, z) {
  let best = null, bestD = 1e9;
  for (const isl of ISLANDS) {
    const d = Math.hypot(x - isl.x, z - isl.z) - isl.r;
    if (d < bestD) { bestD = d; best = isl; }
  }
  return best;
}

// Analytic terrain height: cone profile + ridged fbm + crater bowl on volcanoes.
export function terrainHeight(x, z) {
  let h = -26; // seabed
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d = Math.hypot(dx, dz);
    if (d > isl.r * 1.45) continue;
    const t = clamp(1 - d / isl.r, 0, 1);
    let prof = Math.pow(t, 1.55) * isl.h;
    const ridge = fbm(x * 0.0016 + isl.x * 0.01, z * 0.0016 + isl.z * 0.01, 4);
    prof *= 0.72 + ridge * 0.62;
    prof += (fbm(x * 0.008, z * 0.008, 3) - 0.5) * 26 * t;
    if (isl.volcano) {
      const craterR = isl.r * 0.16;
      if (d < craterR) prof -= (1 - d / craterR) * isl.h * 0.22; // crater bowl
    }
    // Flatten a harbour shelf near the shore facing the world centre.
    const shelf = smoothstep(0.30, 0.06, t) * smoothstep(-0.2, 0.35, t);
    prof = lerp(prof, Math.min(prof, 14), shelf * 0.55);
    h = Math.max(h, prof - 8);
  }
  return h;
}

export function isWater(x, z) { return terrainHeight(x, z) <= 0.4; }

// Runway strip on each island's harbour shelf: centre, heading, length.
export function runwayOf(isl) {
  const dirToCentre = Math.atan2(-isl.x, -isl.z);
  const cx = isl.x + Math.sin(dirToCentre) * isl.r * 0.62;
  const cz = isl.z + Math.cos(dirToCentre) * isl.r * 0.62;
  let y = 3;
  for (let i = -4; i <= 4; i++) {
    const lx = Math.sin(isl.runway) * i * 70, lz = Math.cos(isl.runway) * i * 70;
    y = Math.max(y, terrainHeight(cx + lx, cz + lz) + 1.6);
  }
  return { x: cx, z: cz, heading: isl.runway, length: 620, width: 34, y };
}
export const RUNWAYS = ISLANDS.map(runwayOf);

// Ash thermals: rising air columns over the four volcano craters.
export function thermalLift(x, y, z) {
  let lift = 0;
  for (const isl of ISLANDS) {
    if (!isl.volcano) continue;
    const d = Math.hypot(x - isl.x, z - isl.z);
    const R = isl.r * 0.42;
    if (d < R && y < isl.h + 900) lift += (1 - d / R) * 13 * smoothstep(isl.h + 900, isl.h + 250, y);
  }
  return lift;
}

const SAND = hexColor('#e8d29a'), GRASS = hexColor('#4d9a4a'), JUNGLE = hexColor('#256b3a');
const ROCK = hexColor('#7a6a5e'), ASH = hexColor('#4a423e'), SNOW = hexColor('#f4f7fa');
const LAVA = hexColor('#ff5a1f'), SHALLOW = hexColor('#2e8f86');

export function terrainColor(x, z, h, slope) {
  let c;
  if (h < 1.5) c = mixColor(SHALLOW, SAND, smoothstep(-14, 1.5, h));
  else if (h < 9) c = SAND;
  else if (h < 130) c = mixColor(GRASS, JUNGLE, fbm(x * 0.004, z * 0.004, 3));
  else if (h < 330) c = mixColor(JUNGLE, ROCK, smoothstep(130, 330, h));
  else c = mixColor(ROCK, ASH, smoothstep(330, 470, h));
  if (h > 520) c = mixColor(c, SNOW, smoothstep(520, 610, h));
  if (slope > 0.55 && h > 12) c = mixColor(c, ROCK, smoothstep(0.55, 0.95, slope) * 0.8);
  // Glowing lava seams inside volcano craters.
  for (const isl of ISLANDS) {
    if (!isl.volcano) continue;
    const d = Math.hypot(x - isl.x, z - isl.z);
    if (d < isl.r * 0.15 && h > isl.h * 0.55) {
      const seam = fbm(x * 0.02, z * 0.02, 2);
      if (seam > 0.52) c = mixColor(c, LAVA, smoothstep(0.52, 0.72, seam));
    }
  }
  const jitter = 0.94 + fbm(x * 0.03, z * 0.03, 2) * 0.12;
  return [c[0] * jitter, c[1] * jitter, c[2] * jitter];
}
