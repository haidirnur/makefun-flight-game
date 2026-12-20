// Senja Skies — Ring Runner: shared constants, palette and mission table.
// One place for every number the flight model, renderer and HUD agree on.

export const VIEW = {
  focalScale: 1.12,        // focal length as a multiple of canvas height
  nearPlane: 4,            // metres; polygons closer than this are dropped
  fogStart: 2600,          // metres where distance haze begins
  fogEnd: 8200,            // metres where terrain is fully haze colour
  terrainExtent: 9800,     // metres of heightfield drawn around the aircraft
  terrainCells: 64,        // grid cells per side (64x64 quads)
};

export const SKY = {
  zenith: [38, 52, 110],
  upper: [74, 110, 168],
  horizon: [248, 176, 106],
  haze: [238, 183, 140],
  sunAzimuth: 262,         // degrees, sun low in the west
  sunElevation: 9,         // degrees above the horizon
  sunCore: [255, 236, 190],
  sunGlow: [255, 166, 88],
};

export const AIRCRAFT = {
  name: 'Kutilang-9',
  maxSpeed: 92,            // m/s at full throttle, level
  stallSpeed: 26,          // m/s; below this the wing stops holding
  cruiseThrottle: 0.62,
  maxPitch: 0.62,          // radians
  maxRoll: 1.15,           // radians of bank
  pitchRate: 0.85,         // rad/s toward the commanded pitch
  rollRate: 2.4,           // rad/s toward the commanded bank
  turnGain: 0.42,          // heading rate per radian of bank, scaled by speed
  flapDrag: 7,             // m/s of top speed the flaps scrub off
  brakeDrag: 16,
  fuelBurn: 0.55,          // fuel units per second at full throttle
};

export const WORLD = {
  seaLevel: 0,
  runway: {
    // A grass-and-asphalt strip on the main island, heading east (090).
    x: -260, z: 420, length: 620, width: 34, heading: 90, elevation: 26,
    name: 'Lapangan Senja 09',
  },
  ceiling: 2600,           // soft ceiling in metres
  boundary: 7600,          // metres from origin before the tower calls you back
};

// Three sorties over the same archipelago. Rings are generated from these
// seeds in world.js so every pilot flies the same course.
export const MISSIONS = [
  {
    id: 'ring-runner',
    title: '1 · Ring Runner',
    brief: 'Thread 8 gold rings around the islands, then land on runway 09.',
    rings: 8, fuel: 100, parSeconds: 210, wind: 0, seed: 11,
    ringRadius: 46, minAlt: 150, maxAlt: 520,
  },
  {
    id: 'coast-mail',
    title: '2 · Coast Mail',
    brief: 'Low and fast: 10 rings hugging the coast, tight fuel, dusk closing in.',
    rings: 10, fuel: 78, parSeconds: 240, wind: 2.2, seed: 47,
    ringRadius: 40, minAlt: 90, maxAlt: 340,
  },
  {
    id: 'volcano-climb',
    title: '3 · Volcano Climb',
    brief: 'Climb the ring ladder to the crater rim in gusty crosswind, then descend to land.',
    rings: 9, fuel: 110, parSeconds: 300, wind: 4.5, seed: 83,
    ringRadius: 50, minAlt: 260, maxAlt: 980,
  },
];

export const SCORE = {
  ring: 500,
  ringCentreBonus: 250,    // through the middle third of the ring
  landingBase: 1500,
  softTouchdown: 600,
  fuelPerUnit: 6,
  secondUnderPar: 4,
  damagePenalty: 900,
};

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smoothstep(a, b, v) {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
export function headingDeg(rad) {
  const d = (rad * 180 / Math.PI) % 360;
  return d < 0 ? d + 360 : d;
}
export function compassPoint(deg) {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round(deg / 45) % 8];
}
export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
