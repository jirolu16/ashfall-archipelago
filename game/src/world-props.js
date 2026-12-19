// world-props.js — terrain mesh, harbour towns, palm trees, lighthouses, runways, clouds.
import { GeoBuilder, mat4RotateY, mat4Multiply, mat4Translate } from './renderer.js';
import { ISLANDS, RUNWAYS, terrainHeight, terrainColor, WORLD_RADIUS } from './archipelago.js';
import { hash2, hexColor, clamp } from './math3d.js';

export function buildTerrainMesh(renderer) {
  const b = new GeoBuilder();
  const N = 190, S = WORLD_RADIUS * 2.15, step = S / N;
  const heights = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    heights[j * (N + 1) + i] = terrainHeight(-S/2 + i * step, -S/2 + j * step);
  }
  const H = (i, j) => heights[j * (N + 1) + i];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x0 = -S/2 + i * step, z0 = -S/2 + j * step, x1 = x0 + step, z1 = z0 + step;
    const h00 = H(i,j), h10 = H(i+1,j), h11 = H(i+1,j+1), h01 = H(i,j+1);
    if (Math.max(h00,h10,h11,h01) < -16) continue; // deep seabed is ocean's job
    const slope = Math.max(Math.abs(h10-h00), Math.abs(h01-h00), Math.abs(h11-h10)) / step;
    const c = terrainColor(x0 + step/2, z0 + step/2, (h00+h11)/2, slope);
    b.quad([x0,h00,z0],[x0,h01,z1],[x1,h11,z1],[x1,h10,z0], c);
  }
  return renderer.uploadMesh(b);
}

const WALLS = ['#f6e8d8','#f2c99b','#e88f6a','#9fd4c5','#f7f3e8','#e8b4b8','#a8c8e8'].map(hexColor);
const ROOFS = ['#b84a32','#8c3a2a','#3a6b7a','#c46a3a','#5a4a8c'].map(hexColor);
const TRUNK = hexColor('#7a5a3a'), PALM = hexColor('#2e8b4a'), PINE = hexColor('#1e5c38');
const WHITE = hexColor('#f8f8f8'), RED = hexColor('#d23c2a'), DARK = hexColor('#333a42');
const LAMP = hexColor('#ffd76a'), DOCK = hexColor('#8a6a48');

export function buildPropsMesh(renderer) {
  const b = new GeoBuilder();
  let houses = 0, palms = 0, pines = 0;
  for (const isl of ISLANDS) {
    // Harbour town: houses on the shelf facing the centre, seeded per island.
    for (let i = 0; i < isl.town * 3 && houses < 400; i++) {
      const a = hash2(isl.x + i * 3.1, isl.z) * Math.PI * 2;
      const rr = isl.r * (0.52 + hash2(i, isl.x) * 0.34);
      const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
      const h = terrainHeight(x, z);
      if (h < 2.5 || h > 90) continue;
      const w = 16 + hash2(i * 7, isl.z) * 16, d = 14 + hash2(i * 11, isl.x) * 14, ht = 10 + hash2(i * 13, 5) * 14;
      const rot = mat4RotateY(a + hash2(i, 9));
      b.box(x, h + ht/2 - 1, z, w, ht, d, WALLS[i % WALLS.length], rot);
      // Prism roof: two sloped quads + gables.
      const roofC = ROOFS[i % ROOFS.length];
      const local = [[-w/2-2,ht/2,-d/2-2],[w/2+2,ht/2,-d/2-2],[0,ht/2+ht*0.55,-d/2-2],
                     [-w/2-2,ht/2,d/2+2],[w/2+2,ht/2,d/2+2],[0,ht/2+ht*0.55,d/2+2]];
      const v = local.map(p => { const q = [rot[0]*p[0]+rot[8]*p[2], p[1], rot[2]*p[0]+rot[10]*p[2]];
        return [q[0]+x, q[1]+h+ht/2-1, q[2]+z]; });
      b.quad(v[0], v[2], v[5], v[3], roofC); b.quad(v[2], v[1], v[4], v[5], roofC);
      b.tri(v[0], v[1], v[2], WALLS[i % WALLS.length]); b.tri(v[4], v[3], v[5], WALLS[i % WALLS.length]);
      houses++;
      if (houses >= isl.town + (ISLANDS.indexOf(isl) * 40)) { /* soft cap per island */ }
    }
    // Palm + pine forest scatter by altitude.
    const trees = 260;
    for (let i = 0; i < trees; i++) {
      const a = hash2(isl.z + i * 1.7, isl.x) * Math.PI * 2;
      const rr = isl.r * Math.sqrt(hash2(i * 3.3, isl.z)) * 0.94;
      const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
      const h = terrainHeight(x, z);
      if (h < 3 || h > isl.h * 0.62) continue;
      if (h < 70) {
        b.cylinder(x, h + 7, z, 1.1, 15, TRUNK, 5);
        for (let f = 0; f < 6; f++) {
          const fa = f / 6 * Math.PI * 2 + hash2(i, f);
          b.cone(x + Math.cos(fa) * 6, h + 13.5, z + Math.sin(fa) * 6, 5.5, 3.2, PALM, 5);
        }
        palms++;
      } else {
        b.cylinder(x, h + 4, z, 1.4, 8, TRUNK, 5);
        b.cone(x, h + 6, z, 8, 20, PINE, 7);
        b.cone(x, h + 16, z, 5.5, 15, PINE, 7);
        pines++;
      }
    }
    // Lighthouse on the shore point nearest the centre.
    const dirC = Math.atan2(-isl.x, -isl.z);
    const lx = isl.x + Math.sin(dirC) * isl.r * 0.88, lz = isl.z + Math.cos(dirC) * isl.r * 0.88;
    const lh = Math.max(2, terrainHeight(lx, lz));
    for (let s = 0; s < 5; s++) b.cylinder(lx, lh + 8 + s * 13, lz, 7 - s * 0.7, 13, s % 2 ? RED : WHITE, 10);
    b.cylinder(lx, lh + 76, lz, 5.5, 8, LAMP, 10);
    b.cone(lx, lh + 80, lz, 7.5, 9, DARK, 10);
    // Harbour dock + moored boats.
    const dx = isl.x + Math.sin(dirC) * isl.r * 0.99, dz = isl.z + Math.cos(dirC) * isl.r * 0.99;
    b.box(dx, 2.2, dz, 90, 3, 16, DOCK, mat4RotateY(dirC));
    for (let i = 0; i < 4; i++) {
      const bx = dx + (hash2(i, isl.x) - 0.5) * 130, bz = dz + (hash2(isl.z, i) - 0.5) * 130;
      if (terrainHeight(bx, bz) > 0) continue;
      b.box(bx, 2.5, bz, 9, 4, 26, WALLS[i % WALLS.length], mat4RotateY(hash2(i, 3) * 3));
      b.cylinder(bx, 13, bz, 0.7, 20, TRUNK, 5);
      b.tri([bx, 22, bz], [bx, 5, bz], [bx + 11, 5, bz], WHITE);
    }
  }
  // Runways: dark strip, white threshold bars, edge lamps.
  for (const rw of RUNWAYS) {
    const rot = mat4RotateY(rw.heading);
    const place = (lx, ly, lz) => [rw.x + rot[0]*lx + rot[8]*lz, rw.y + ly, rw.z + rot[2]*lx + rot[10]*lz];
    const corners = [place(-rw.width/2, 0, -rw.length/2), place(rw.width/2, 0, -rw.length/2),
                     place(rw.width/2, 0, rw.length/2), place(-rw.width/2, 0, rw.length/2)];
    b.quad(corners[0], corners[3], corners[2], corners[1], hexColor('#3c4148'));
    for (let i = -4; i <= 4; i++) {
      const c = place(0, 0.35, i * rw.length / 10);
      b.box(c[0], c[1], c[2], 3.2, 0.5, 26, WHITE, rot);
    }
    for (const end of [-1, 1]) for (let i = -2; i <= 2; i++) {
      const c = place(i * 6.5, 0.35, end * (rw.length/2 - 14));
      b.box(c[0], c[1], c[2], 3.4, 0.5, 18, WHITE, rot);
    }
    for (let i = 0; i <= 10; i++) for (const side of [-1, 1]) {
      const c = place(side * (rw.width/2 + 4), 1.6, -rw.length/2 + i * rw.length / 10);
      b.sphere(c[0], c[1], c[2], 1.7, LAMP, 6);
    }
    // Windsock pole at midfield.
    const wc = place(rw.width/2 + 26, 0, 0);
    b.cylinder(wc[0], wc[1] + 11, wc[2], 0.8, 22, WHITE, 6);
    b.cone(wc[0] + 7, wc[1] + 19, wc[2], 2.6, 13, hexColor('#ff7a2a'), 7);
  }
  return { mesh: renderer.uploadMesh(b), counts: { houses, palms, pines } };
}

export function buildCloudsMesh(renderer) {
  const b = new GeoBuilder();
  const cloudCol = hexColor('#ffffff');
  let puffs = 0;
  for (let i = 0; i < 90; i++) {
    const a = hash2(i * 1.31, 7) * Math.PI * 2;
    const rr = 700 + hash2(i, 13) * 4600;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const y = 980 + hash2(i, 29) * 700;
    const n = 4 + Math.floor(hash2(i, 41) * 5);
    for (let j = 0; j < n; j++) {
      const px = x + (hash2(i * 9 + j, 3) - 0.5) * 340;
      const pz = z + (hash2(j, i * 7) - 0.5) * 200;
      const py = y + (hash2(i + j, 17) - 0.5) * 46;
      const r = 42 + hash2(i * 3 + j, 23) * 78;
      b.sphere(px, py, pz, r, cloudCol, 8, 0.42);
      puffs++;
    }
  }
  return { mesh: renderer.uploadMesh(b), puffs };
}

// Volcano ash plume + lava glow points, animated in main via drawPoints.
export function volcanoPlumePoints(time) {
  const pos = [], col = [], size = [];
  for (const isl of ISLANDS) {
    if (!isl.volcano) continue;
    for (let i = 0; i < 46; i++) {
      const t = ((time * 0.045 + hash2(i, isl.x)) % 1);
      const drift = t * 620;
      const x = isl.x + drift * 0.75 + Math.sin(time * 0.4 + i) * 30 * t;
      const y = isl.h * 0.92 + t * 560;
      const z = isl.z + drift * 0.32 + Math.cos(time * 0.33 + i * 1.7) * 26 * t;
      const shade = 0.32 + t * 0.4;
      pos.push(x, y, z); col.push(shade, shade * 0.97, shade * 0.95);
      size.push(26 + t * 150);
    }
    // Ember sparks at the crater mouth.
    for (let i = 0; i < 22; i++) {
      const t = ((time * 0.25 + hash2(i * 3, isl.z)) % 1);
      pos.push(isl.x + (hash2(i, 5) - 0.5) * 90, isl.h * 0.9 + t * 130, isl.z + (hash2(5, i) - 0.5) * 90);
      col.push(1, 0.45 + 0.3 * (1 - t), 0.12); size.push(5 + (1 - t) * 7);
    }
  }
  return { pos, col, size };
}
export { clamp, mat4Multiply, mat4Translate };
