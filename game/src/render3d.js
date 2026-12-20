// Software 3D on Canvas 2D: a painter-sorted heightfield archipelago at
// sunset, sea, runway, ring course, village, boats, lighthouse, clouds and
// the chase-view aircraft. No WebGL, no assets — every pixel is drawn here.

import { VIEW, SKY, WORLD, clamp, lerp, smoothstep } from './config.js';
import {
  terrainHeight, terrainColour, mix3, hash2, treesNear,
  VILLAGE, BOATS, CLOUDS, LIGHTHOUSE, runwayFrame,
} from './world.js';
import { forwardVector } from './flight.js';

const SUN_DIR = (() => {
  const az = SKY.sunAzimuth * Math.PI / 180;
  const el = SKY.sunElevation * Math.PI / 180;
  return { x: Math.sin(az) * Math.cos(el), y: Math.sin(el), z: -Math.cos(az) * Math.cos(el) };
})();

export class Camera {
  constructor() {
    this.x = 0; this.y = 300; this.z = 0;
    this.heading = Math.PI / 2; this.pitch = 0; this.roll = 0;
    this.focal = 800; this.width = 1280; this.height = 720;
  }
  resize(w, h) { this.width = w; this.height = h; this.focal = h * VIEW.focalScale; }

  /** Chase position behind/above the aircraft, smoothed so it never fights. */
  follow(plane, dt, snap = false) {
    const fwd = forwardVector(plane);
    const back = 46, up = 15;
    const tx = plane.x - fwd.x * back;
    const ty = plane.y - fwd.y * back + up;
    const tz = plane.z - fwd.z * back;
    const k = snap ? 1 : 1 - Math.exp(-dt * 4.2);
    this.x = lerp(this.x, tx, k); this.y = lerp(this.y, ty, k); this.z = lerp(this.z, tz, k);
    const ground = terrainHeight(this.x, this.z);
    if (this.y < ground + 7) this.y = ground + 7;
    let dh = plane.heading - this.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    this.heading += dh * (snap ? 1 : 1 - Math.exp(-dt * 3.4));
    this.pitch = lerp(this.pitch, plane.pitch * 0.82 - 0.045, snap ? 1 : 1 - Math.exp(-dt * 3.8));
    this.roll = lerp(this.roll, plane.roll * 0.55, snap ? 1 : 1 - Math.exp(-dt * 3.2));
    this.buildBasis();
  }

  buildBasis() {
    const cp = Math.cos(this.pitch);
    this.fwd = { x: Math.sin(this.heading) * cp, y: Math.sin(this.pitch), z: -Math.cos(this.heading) * cp };
    // right = fwd x worldUp, then roll the right/up pair around fwd.
    let rx = -this.fwd.z, rz = this.fwd.x;
    const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    const up0 = {
      x: rz * this.fwd.y - 0, y: rz * this.fwd.x - rx * this.fwd.z, z: -rx * this.fwd.y,
    };
    // Recompute a clean up = right x fwd.
    const right0 = { x: rx, y: 0, z: rz };
    const upClean = {
      x: right0.y * this.fwd.z - right0.z * this.fwd.y,
      y: right0.z * this.fwd.x - right0.x * this.fwd.z,
      z: right0.x * this.fwd.y - right0.y * this.fwd.x,
    };
    void up0;
    const cr = Math.cos(this.roll), sr = Math.sin(this.roll);
    this.right = {
      x: right0.x * cr + upClean.x * sr,
      y: right0.y * cr + upClean.y * sr,
      z: right0.z * cr + upClean.z * sr,
    };
    this.up = {
      x: upClean.x * cr - right0.x * sr,
      y: upClean.y * cr - right0.y * sr,
      z: upClean.z * cr - right0.z * sr,
    };
  }

  /** World point -> {x, y, depth} screen point, or null behind the camera. */
  project(x, y, z) {
    const dx = x - this.x, dy = y - this.y, dz = z - this.z;
    const depth = dx * this.fwd.x + dy * this.fwd.y + dz * this.fwd.z;
    if (depth < VIEW.nearPlane) return null;
    const cx = dx * this.right.x + dy * this.right.y + dz * this.right.z;
    const cy = dx * this.up.x + dy * this.up.y + dz * this.up.z;
    return {
      x: this.width / 2 + (cx / depth) * this.focal,
      y: this.height / 2 - (cy / depth) * this.focal,
      depth,
      scale: this.focal / depth,
    };
  }
}

function css(c, alpha = 1) {
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;
}
function fogged(colour, depth) {
  const t = smoothstep(VIEW.fogStart, VIEW.fogEnd, depth);
  return t <= 0 ? colour : mix3(colour, SKY.haze, t * 0.88);
}

// --- sky ---------------------------------------------------------------------
export function drawSky(ctx, cam, time) {
  const { width: w, height: h } = cam;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, css(SKY.zenith));
  grad.addColorStop(0.42, css(SKY.upper));
  grad.addColorStop(0.72, css(mix3(SKY.upper, SKY.horizon, 0.72)));
  grad.addColorStop(0.92, css(SKY.horizon));
  grad.addColorStop(1, css(mix3(SKY.horizon, [196, 110, 78], 0.6)));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Early stars in the zenith.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 110; i++) {
    const sx = hash2(i, 7) * w, sy = hash2(i, 13) * h * 0.34;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.7 + i));
    ctx.globalAlpha = tw * (1 - sy / (h * 0.4));
    ctx.fillRect(sx, sy, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;

  // Sun disc + glow, projected from its true direction.
  const sunPoint = cam.project(
    cam.x + SUN_DIR.x * 9000, cam.y + SUN_DIR.y * 9000, cam.z + SUN_DIR.z * 9000);
  if (sunPoint) {
    const glow = ctx.createRadialGradient(sunPoint.x, sunPoint.y, 0, sunPoint.x, sunPoint.y, h * 0.62);
    glow.addColorStop(0, 'rgba(255,190,110,0.85)');
    glow.addColorStop(0.25, 'rgba(255,150,84,0.38)');
    glow.addColorStop(1, 'rgba(255,140,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(sunPoint.x, sunPoint.y, h * 0.052, 0, Math.PI * 2);
    ctx.fillStyle = css(SKY.sunCore);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sunPoint.x, sunPoint.y, h * 0.068, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,214,150,0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

// --- terrain mesh --------------------------------------------------------------
// Node heights/colours are cached per snapped grid so a frame only pays for
// projection + sorting, not for re-sampling the heightfield.
const nodeCache = new Map();
function terrainNode(gx, gz, cell) {
  const key = gx * 100003 + gz;
  let node = nodeCache.get(key);
  if (!node) {
    const x = gx * cell, z = gz * cell;
    const h = terrainHeight(x, z);
    const slope = Math.abs(terrainHeight(x + cell, z) - h) / cell +
                  Math.abs(terrainHeight(x, z + cell) - h) / cell;
    node = { x, z, h, colour: terrainColour(x, z, h, slope), slope };
    if (nodeCache.size > 26000) nodeCache.clear();
    nodeCache.set(key, node);
  }
  return node;
}

export function drawTerrain(ctx, cam, time) {
  const cells = VIEW.terrainCells;
  const cell = VIEW.terrainExtent / cells;
  const cgx = Math.round(cam.x / cell), cgz = Math.round(cam.z / cell);
  const half = Math.floor(cells / 2);
  const quads = [];
  for (let i = -half; i < half; i++) {
    for (let j = -half; j < half; j++) {
      const a = terrainNode(cgx + i, cgz + j, cell);
      const b = terrainNode(cgx + i + 1, cgz + j, cell);
      const c = terrainNode(cgx + i + 1, cgz + j + 1, cell);
      const d = terrainNode(cgx + i, cgz + j + 1, cell);
      const mx = (a.x + c.x) / 2, mz = (a.z + c.z) / 2;
      const mh = (a.h + b.h + c.h + d.h) / 4;
      const dx = mx - cam.x, dy = mh - cam.y, dz = mz - cam.z;
      const depth = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
      if (depth < VIEW.nearPlane) continue;
      quads.push({ a, b, c, d, depth, mh, mx, mz });
    }
  }
  quads.sort((p, q) => q.depth - p.depth);

  for (const q of quads) {
    const pa = cam.project(q.a.x, Math.max(q.a.h, -2), q.a.z);
    const pb = cam.project(q.b.x, Math.max(q.b.h, -2), q.b.z);
    const pc = cam.project(q.c.x, Math.max(q.c.h, -2), q.c.z);
    const pd = cam.project(q.d.x, Math.max(q.d.h, -2), q.d.z);
    if (!pa || !pb || !pc || !pd) continue;
    if (Math.max(pa.x, pb.x, pc.x, pd.x) < -80 || Math.min(pa.x, pb.x, pc.x, pd.x) > cam.width + 80) continue;
    if (Math.max(pa.y, pb.y, pc.y, pd.y) < -80 || Math.min(pa.y, pb.y, pc.y, pd.y) > cam.height + 80) continue;

    // Flat shading from the quad normal against the low sun.
    const ux = q.b.x - q.a.x, uy = q.b.h - q.a.h, uz = q.b.z - q.a.z;
    const vx = q.d.x - q.a.x, vy = q.d.h - q.a.h, vz = q.d.z - q.a.z;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const sunDot = Math.max(0, nx * SUN_DIR.x + ny * SUN_DIR.y + nz * SUN_DIR.z);
    const isWater = q.mh < 0.5;
    let base = q.a.colour;
    if (isWater) {
      // Animated sparkle: sun glitter path + slow swell bands.
      const sparkle = hash2(Math.floor(q.mx / cell), Math.floor(q.mz / cell) + Math.floor(time * 1.6));
      const glitter = sparkle > 0.93 ? 0.34 : 0;
      base = mix3(base, [255, 196, 130], glitter * smoothstep(600, 2600, q.depth));
    }
    const shade = isWater ? 0.82 + sunDot * 0.35 : 0.52 + sunDot * 0.72;
    const colour = fogged([base[0] * shade, base[1] * shade, base[2] * shade], q.depth);
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.lineTo(pc.x, pc.y); ctx.lineTo(pd.x, pd.y);
    ctx.closePath();
    ctx.fillStyle = css(colour);
    ctx.fill();
    // Hairline stroke in the same colour hides seams between quads.
    ctx.strokeStyle = css(colour);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
