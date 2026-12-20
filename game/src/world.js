// The archipelago: a deterministic heightfield of volcanic islands, the
// runway plateau, ring courses, villages, boats, clouds and the lighthouse.
// Everything is a pure function of position or seed — no assets, no network.

import { WORLD, clamp, lerp, smoothstep } from './config.js';

// --- deterministic hashing / value noise -----------------------------------
export function hash2(x, z) {
  let h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return h - Math.floor(h);
}
function valueNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(
    lerp(hash2(xi, zi), hash2(xi + 1, zi), u),
    lerp(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), u), v);
}
export function fbm(x, z, octaves = 4) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, z * freq);
    norm += amp; amp *= 0.5; freq *= 2.03;
  }
  return sum / norm;
}
export function seededRandom(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// --- islands ----------------------------------------------------------------
// cx, cz: centre (m). radius: shore radius. peak: summit height (m).
// ridge: how craggy. The main island carries the runway on its south shelf.
export const ISLANDS = [
  { cx: -500, cz: -300, radius: 2300, peak: 780, ridge: 0.55, name: 'Pulau Besar' },
  { cx: 2400, cz: -1900, radius: 1500, peak: 520, ridge: 0.7, name: 'Pulau Karang' },
  { cx: -2900, cz: -2100, radius: 1250, peak: 430, ridge: 0.5, name: 'Pulau Pinus' },
  { cx: 1900, cz: 1700, radius: 1350, peak: 380, ridge: 0.45, name: 'Pulau Sawah' },
  { cx: -2600, cz: 1900, radius: 1100, peak: 300, ridge: 0.4, name: 'Pulau Nelayan' },
  { cx: 300, cz: -3600, radius: 950, peak: 610, ridge: 0.85, name: 'Gunung Api' },
  { cx: 4200, cz: 300, radius: 800, peak: 240, ridge: 0.4, name: 'Pulau Kecil' },
  { cx: -4300, cz: -400, radius: 760, peak: 210, ridge: 0.35, name: 'Pulau Pasir' },
  { cx: 800, cz: 3600, radius: 900, peak: 260, ridge: 0.4, name: 'Pulau Selatan' },
];

const runway = WORLD.runway;
const runwayDir = { x: Math.sin(runway.heading * Math.PI / 180), z: -Math.cos(runway.heading * Math.PI / 180) };

/** Distance from a point to the runway centreline segment, and along-track t. */
export function runwayFrame(x, z) {
  const dx = x - runway.x, dz = z - runway.z;
  const along = dx * runwayDir.x + dz * runwayDir.z;
  const across = -dx * runwayDir.z + dz * runwayDir.x;
  const clampedAlong = clamp(along, -runway.length / 2, runway.length / 2);
  const px = runway.x + runwayDir.x * clampedAlong;
  const pz = runway.z + runwayDir.z * clampedAlong;
  return { along, across, dist: Math.hypot(x - px, z - pz) };
}
export function onRunway(x, z, margin = 0) {
  const f = runwayFrame(x, z);
  return Math.abs(f.along) <= runway.length / 2 + margin &&
         Math.abs(f.across) <= runway.width / 2 + margin;
}

/** Terrain height in metres at world (x, z). Sea floor is negative. */
export function terrainHeight(x, z) {
  let h = -26 + fbm(x * 0.00035 + 9, z * 0.00035 - 4, 3) * 14; // sea floor
  for (const isl of ISLANDS) {
    const dx = x - isl.cx, dz = z - isl.cz;
    const d = Math.hypot(dx, dz);
    if (d > isl.radius * 1.45) continue;
    const fall = Math.max(0, 1 - d / isl.radius);
    const dome = Math.pow(fall, 1.55);
    const crag = fbm(x * 0.0016 + isl.cx * 0.01, z * 0.0016 + isl.cz * 0.01, 4);
    const ridged = 1 - Math.abs(crag * 2 - 1);
    let island = isl.peak * dome * (0.55 + isl.ridge * ridged);
    // Gunung Api gets a crater bowl at its summit.
    if (isl.name === 'Gunung Api' && d < 320) {
      island -= (1 - d / 320) * 150;
    }
    // Blend the island up from the sea floor so shores are beaches, not cliffs.
    h = Math.max(h, lerp(h, island, smoothstep(0, 0.16, fall)));
  }
  // Flatten a shelf for the airfield and its village, and carve a clear
  // approach valley to the west so short final is over fields, not hillside.
  const f = runwayFrame(x, z);
  const shelf = smoothstep(980, 300, f.dist);
  if (shelf > 0) h = lerp(h, runway.elevation, shelf);
  if (f.along > -2600 && f.along < 500) {
    const acrossBlend = smoothstep(520, 150, Math.abs(f.across));
    const alongBlend = smoothstep(-2600, -1500, f.along);
    const corridor = acrossBlend * alongBlend;
    if (corridor > 0) {
      const floor = runway.elevation + Math.max(0, (-f.along - 700)) * 0.012;
      h = lerp(h, Math.min(h, floor + 26), corridor);
    }
  }
  return h;
}

/** Surface colour for a terrain point, before sun shading and fog. */
export function terrainColour(x, z, h, slope) {
  const n = fbm(x * 0.004 + 31, z * 0.004 - 17, 3);
  if (h < -7) return mix3([16, 74, 104], [10, 52, 86], n);          // deep water
  if (h < -1.2) return mix3([32, 122, 140], [22, 96, 124], n);      // shallows
  if (h < 1.6) return mix3([238, 220, 178], [226, 202, 152], n);    // wet sand / foam edge
  if (h < 9) return mix3([240, 216, 160], [214, 190, 128], n);      // dry beach
  // Rice-terrace patchwork on the low shelves of Pulau Sawah.
  const sawah = Math.hypot(x - 1900, z - 1700);
  if (sawah < 1050 && h < 130 && slope < 0.35) {
    const cell = hash2(Math.floor(x / 150), Math.floor(z / 150));
    const greens = [[116, 176, 84], [148, 196, 92], [92, 158, 86], [176, 204, 110]];
    return greens[Math.floor(cell * 4) % 4];
  }
  if (slope > 0.85 || h > 560) return mix3([128, 116, 110], [96, 88, 90], n); // rock
  if (h > 430) return mix3([104, 122, 92], [128, 116, 104], smoothstep(430, 560, h));
  if (h > 210) return mix3([62, 122, 70], [88, 128, 76], n);        // high forest
  return mix3([74, 148, 78], [112, 172, 88], n);                    // lowland green
}
export function mix3(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

// --- ring courses -------------------------------------------------------------
// Rings hang over recognisable landmarks in a flyable circuit that ends
// lined up with the runway. `facing` is the heading you fly through them.
const COURSE_ANCHORS = [
  { x: 700, z: 900 }, { x: 1750, z: 250 }, { x: 2350, z: -950 },
  { x: 1500, z: -2150 }, { x: 250, z: -2900 }, { x: -1100, z: -2350 },
  { x: -2350, z: -1300 }, { x: -2400, z: 250 }, { x: -1500, z: 1250 },
  { x: -350, z: 1500 }, { x: 900, z: 1900 }, { x: 2100, z: 1450 },
];

export function buildCourse(mission) {
  const rand = seededRandom(mission.seed * 7919);
  const rings = [];
  const start = Math.floor(rand() * 4);
  for (let i = 0; i < mission.rings; i++) {
    const anchor = COURSE_ANCHORS[(start + i) % COURSE_ANCHORS.length];
    const x = anchor.x + (rand() - 0.5) * 260;
    const z = anchor.z + (rand() - 0.5) * 260;
    const ground = Math.max(0, terrainHeight(x, z));
    const climb = mission.id === 'volcano-climb' ? i / Math.max(1, mission.rings - 1) : rand();
    const alt = Math.max(ground + 130,
      lerp(mission.minAlt, mission.maxAlt, mission.id === 'volcano-climb' ? climb : 0.25 + rand() * 0.6));
    rings.push({ x, y: alt, z, radius: mission.ringRadius, passed: false, centre: false });
  }
  // Face each ring along the leg that reaches it (last leg points home).
  for (let i = 0; i < rings.length; i++) {
    const from = i === 0 ? { x: runway.x, z: runway.z } : rings[i - 1];
    const to = i === rings.length - 1 ? { x: runway.x - 900, z: runway.z } : rings[i + 1];
    rings[i].facing = Math.atan2(to.x - from.x, -(to.z - from.z));
  }
  return rings;
}

// --- set dressing (all deterministic functions of a cell hash) ---------------
export function treesNear(cx, cz, radius) {
  const trees = [];
  const cell = 90;
  const x0 = Math.floor((cx - radius) / cell), x1 = Math.floor((cx + radius) / cell);
  const z0 = Math.floor((cz - radius) / cell), z1 = Math.floor((cz + radius) / cell);
  for (let gx = x0; gx <= x1; gx++) {
    for (let gz = z0; gz <= z1; gz++) {
      const r = hash2(gx * 3.1, gz * 7.7);
      if (r < 0.42) continue;
      const x = gx * cell + hash2(gx, gz) * cell;
      const z = gz * cell + hash2(gz, gx) * cell;
      const h = terrainHeight(x, z);
      if (h < 8 || h > 420 || onRunway(x, z, 90)) continue;
      trees.push({ x, z, h, size: 13 + r * 16, palm: h < 26 });
    }
  }
  return trees;
}

export const VILLAGE = (() => {
  const rand = seededRandom(2026);
  const houses = [];
  for (let i = 0; i < 46; i++) {
    const x = runway.x - 420 + rand() * 900;
    const z = runway.z + 130 + rand() * 330;
    if (onRunway(x, z, 60)) continue;
    houses.push({
      x, z, h: terrainHeight(x, z), w: 16 + rand() * 14, d: 13 + rand() * 10,
      wall: [[246, 238, 220], [238, 214, 178], [214, 228, 232], [244, 224, 196]][i % 4],
      roof: [[176, 84, 58], [150, 66, 50], [120, 84, 64], [188, 104, 64]][i % 4],
      rot: (rand() - 0.5) * 0.7,
    });
  }
  return houses;
})();

export const BOATS = (() => {
  const rand = seededRandom(555);
  const boats = [];
  let guard = 0;
  while (boats.length < 14 && guard++ < 400) {
    const x = (rand() - 0.5) * 9000, z = (rand() - 0.5) * 9000;
    if (terrainHeight(x, z) > -6) continue;
    boats.push({ x, z, heading: rand() * Math.PI * 2, phase: rand() * 9, sail: rand() > 0.35 });
  }
  return boats;
})();

export const CLOUDS = (() => {
  const rand = seededRandom(909);
  const clouds = [];
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: (rand() - 0.5) * 15000, z: (rand() - 0.5) * 15000,
      y: 780 + rand() * 760, size: 190 + rand() * 380,
      puffs: 5 + Math.floor(rand() * 5), seed: rand() * 100,
    });
  }
  return clouds;
})();

export const LIGHTHOUSE = { x: 1180, z: 640 };
LIGHTHOUSE.h = Math.max(4, terrainHeight(LIGHTHOUSE.x, LIGHTHOUSE.z));
