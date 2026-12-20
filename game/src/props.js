// Set dressing drawn over the terrain: runway with lights and markings,
// ring course, trees, village houses, boats, lighthouse, clouds, particles.
// Everything is projected through the same camera as the heightfield.

import { WORLD, clamp, lerp, smoothstep } from './config.js';
import { terrainHeight, mix3, hash2, treesNear, VILLAGE, BOATS, CLOUDS, LIGHTHOUSE } from './world.js';

function css(c, alpha = 1) { return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`; }

function poly(ctx, points, fill, stroke) {
  if (points.some((p) => !p)) return false;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.4; ctx.stroke(); }
  return true;
}
function line(ctx, a, b, style, width) {
  if (!a || !b) return;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = style; ctx.lineWidth = width; ctx.stroke();
}

// --- runway --------------------------------------------------------------------
export function drawRunway(ctx, cam, time, landingPhase) {
  const r = WORLD.runway;
  const dir = { x: Math.sin(r.heading * Math.PI / 180), z: -Math.cos(r.heading * Math.PI / 180) };
  const side = { x: -dir.z, z: dir.x };
  const at = (along, across, lift = 0) => cam.project(
    r.x + dir.x * along + side.x * across,
    r.elevation + lift,
    r.z + dir.z * along + side.z * across);
  const L = r.length / 2, W = r.width / 2;

  // Apron + strip.
  poly(ctx, [at(-L - 70, -W - 46), at(L + 40, -W - 46), at(L + 40, W + 46), at(-L - 70, W + 46)],
    'rgba(96,102,96,0.9)');
  poly(ctx, [at(-L, -W), at(L, -W), at(L, W), at(-L, W)], '#33373d');
  // Threshold piano keys at both ends.
  for (const end of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      poly(ctx, [
        at(end * (L - 6), i * 4.4 - 1.4, 0.15), at(end * (L - 44), i * 4.4 - 1.4, 0.15),
        at(end * (L - 44), i * 4.4 + 1.4, 0.15), at(end * (L - 6), i * 4.4 + 1.4, 0.15),
      ], 'rgba(245,245,240,0.92)');
    }
  }
  // Centreline dashes + edge lines.
  for (let along = -L + 70; along < L - 60; along += 56) {
    poly(ctx, [at(along, -0.9, 0.15), at(along + 30, -0.9, 0.15),
               at(along + 30, 0.9, 0.15), at(along, 0.9, 0.15)], 'rgba(245,245,240,0.9)');
  }
  line(ctx, at(-L, -W + 1, 0.15), at(L, -W + 1, 0.15), 'rgba(245,245,240,0.75)', 2);
  line(ctx, at(-L, W - 1, 0.15), at(L, W - 1, 0.15), 'rgba(245,245,240,0.75)', 2);
  // Touchdown zone bars.
  for (const along of [-L + 120, -L + 175, -L + 230]) {
    poly(ctx, [at(along, -7, 0.15), at(along + 22, -7, 0.15), at(along + 22, -3.4, 0.15), at(along, -3.4, 0.15)], 'rgba(245,245,240,0.85)');
    poly(ctx, [at(along, 3.4, 0.15), at(along + 22, 3.4, 0.15), at(along + 22, 7, 0.15), at(along, 7, 0.15)], 'rgba(245,245,240,0.85)');
  }

  // Edge lights (lit amber) + approach sequenced flashers when landing.
  for (let along = -L; along <= L; along += 62) {
    for (const across of [-W - 3, W + 3]) {
      const p = at(along, across, 1.2);
      if (!p) continue;
      const s = clamp(p.scale * 1.5, 1.2, 5);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s * 3.4);
      glow.addColorStop(0, 'rgba(255,196,96,0.95)');
      glow.addColorStop(1, 'rgba(255,196,96,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, s * 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe9b8';
      ctx.beginPath(); ctx.arc(p.x, p.y, s * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (landingPhase) {
    for (let i = 0; i < 9; i++) {
      const along = -L - 60 - i * 68;
      const p = at(along, 0, 1.4);
      if (!p) continue;
      const flash = (Math.floor(time * 2.2) + i) % 9 === 0;
      const s = clamp(p.scale * (flash ? 3.2 : 1.4), 1.4, 8);
      ctx.fillStyle = flash ? '#ffffff' : 'rgba(190,225,255,0.75)';
      ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, Math.PI * 2); ctx.fill();
    }
    // PAPI boxes beside the touchdown zone: two white, two red on glidepath.
    for (let i = 0; i < 4; i++) {
      const p = at(-L + 150, -W - 14 - i * 7, 2);
      if (!p) continue;
      const s = clamp(p.scale * 3.4, 2, 11);
      ctx.fillStyle = i < 2 ? '#fff6e0' : '#ff4a3c';
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s * 0.7);
    }
  }

  // Hangar + windsock + tower beside the apron.
  drawHangar(ctx, cam, r.x - 120, r.z - 120, r.elevation);
  drawHangar(ctx, cam, r.x + 90, r.z - 130, r.elevation);
  const sockBase = cam.project(r.x - 230, r.elevation, r.z + 90);
  const sockTop = cam.project(r.x - 230, r.elevation + 17, r.z + 90);
  line(ctx, sockBase, sockTop, '#e8e4da', 2.4);
  if (sockTop) {
    const wave = Math.sin(time * 3.1) * 4;
    ctx.beginPath();
    ctx.moveTo(sockTop.x, sockTop.y);
    ctx.lineTo(sockTop.x + 26, sockTop.y + 3 + wave);
    ctx.lineTo(sockTop.x + 26, sockTop.y + 9 + wave);
    ctx.lineTo(sockTop.x, sockTop.y + 7);
    ctx.closePath();
    ctx.fillStyle = '#ff7a3c'; ctx.fill();
    ctx.fillStyle = '#fff3e2';
    ctx.fillRect(sockTop.x + 8, sockTop.y + 1.6 + wave * 0.4, 7, 6.4);
  }
}

function drawHangar(ctx, cam, x, z, base) {
  const w = 58, d = 44, h = 17;
  const c = [
    cam.project(x - w / 2, base, z - d / 2), cam.project(x + w / 2, base, z - d / 2),
    cam.project(x + w / 2, base, z + d / 2), cam.project(x - w / 2, base, z + d / 2),
  ];
  const t = [
    cam.project(x - w / 2, base + h, z - d / 2), cam.project(x + w / 2, base + h, z - d / 2),
    cam.project(x + w / 2, base + h, z + d / 2), cam.project(x - w / 2, base + h, z + d / 2),
  ];
  const ridgeA = cam.project(x - w / 2, base + h + 9, z);
  const ridgeB = cam.project(x + w / 2, base + h + 9, z);
  poly(ctx, [c[3], c[2], t[2], t[3]], '#8a7a68');
  poly(ctx, [c[1], c[2], t[2], t[1]], '#776755');
  poly(ctx, [t[3], t[2], ridgeB, ridgeA], '#a8543e');
  poly(ctx, [t[0], t[1], ridgeB, ridgeA], '#8f4634');
  poly(ctx, [c[2], c[1], t[1], t[2]], 'rgba(40,36,32,0.55)'); // open door shadow
}

// --- rings -----------------------------------------------------------------------
export function drawRings(ctx, cam, rings, activeIndex, time) {
  const order = rings.map((ring, i) => ({ ring, i }))
    .sort((a, b) => dist2(cam, b.ring) - dist2(cam, a.ring));
  for (const { ring, i } of order) {
    if (ring.passed && i !== activeIndex - 1) continue;
    const active = i === activeIndex;
    const done = ring.passed;
    const pulse = active ? 1 + Math.sin(time * 4) * 0.035 : 1;
    const radius = ring.radius * pulse;
    const right = { x: Math.cos(ring.facing), z: Math.sin(ring.facing) };
    const segments = 36;
    const points = [];
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      points.push(cam.project(
        ring.x + right.x * Math.cos(a) * radius,
        ring.y + Math.sin(a) * radius,
        ring.z + right.z * Math.cos(a) * radius));
    }
    const centre = cam.project(ring.x, ring.y, ring.z);
    if (!centre) continue;
    const colour = done ? [92, 230, 150] : active ? [255, 196, 64] : [96, 220, 225];
    const alpha = done ? 0.35 : active ? 1 : 0.62;
    // Beacon pillar so the active ring reads from kilometres away.
    if (active) {
      const groundY = Math.max(0, terrainHeight(ring.x, ring.z));
      const base = cam.project(ring.x, groundY, ring.z);
      if (base) {
        const grad = ctx.createLinearGradient(0, centre.y, 0, base.y);
        grad.addColorStop(0, 'rgba(255,196,64,0.34)');
        grad.addColorStop(1, 'rgba(255,196,64,0)');
        ctx.fillStyle = grad;
        const wHalf = clamp(centre.scale * 7, 2, 26);
        ctx.fillRect(centre.x - wHalf, centre.y, wHalf * 2, base.y - centre.y);
      }
    }
    // Tube: dark under-stroke, coloured core, bright inner highlight.
    for (const [widthScale, style] of [
      [3.4, `rgba(30,26,20,${alpha * 0.55})`],
      [2.3, css(colour, alpha)],
      [0.9, `rgba(255,252,240,${alpha * 0.9})`],
    ]) {
      ctx.beginPath();
      let started = false;
      for (const p of points) {
        if (!p) { started = false; continue; }
        if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = style;
      ctx.lineWidth = clamp(centre.scale * widthScale, 1.2, 15);
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    // Chevrons on the active ring pointing the way through.
    if (active && centre.scale > 0.12) {
      const s = clamp(centre.scale * 13, 5, 30);
      ctx.fillStyle = 'rgba(255,226,150,0.95)';
      for (const dy of [-1.7, 0, 1.7]) {
        ctx.beginPath();
        ctx.moveTo(centre.x - s, centre.y + dy * s * 0.62 - s * 0.3);
        ctx.lineTo(centre.x, centre.y + dy * s * 0.62 + s * 0.34);
        ctx.lineTo(centre.x + s, centre.y + dy * s * 0.62 - s * 0.3);
        ctx.lineTo(centre.x + s * 0.55, centre.y + dy * s * 0.62 - s * 0.3);
        ctx.lineTo(centre.x, centre.y + dy * s * 0.62 + s * 0.02);
        ctx.lineTo(centre.x - s * 0.55, centre.y + dy * s * 0.62 - s * 0.3);
        ctx.closePath(); ctx.fill();
      }
    }
    // Distance tag on the active ring.
    if (active) {
      const metres = Math.round(Math.sqrt(dist2(cam, ring)));
      ctx.font = `700 ${clamp(centre.scale * 15, 11, 21)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,18,14,0.55)';
      const label = `${metres} m`;
      const tw = ctx.measureText(label).width + 16;
      ctx.beginPath(); ctx.roundRect(centre.x - tw / 2, centre.y + radius * centre.scale + 12, tw, 24, 7); ctx.fill();
      ctx.fillStyle = '#ffe2a0';
      ctx.fillText(label, centre.x, centre.y + radius * centre.scale + 29);
    }
  }
}
function dist2(cam, p) {
  const dx = p.x - cam.x, dy = (p.y ?? 0) - cam.y, dz = p.z - cam.z;
  return dx * dx + dy * dy + dz * dz;
}

// --- vegetation, village, boats, lighthouse, clouds -------------------------------
export function drawProps(ctx, cam, time) {
  // Trees near the camera, far-to-near.
  const trees = treesNear(cam.x, cam.z, 2100)
    .map((t) => ({ t, d: dist2(cam, { x: t.x, y: t.h, z: t.z }) }))
    .sort((a, b) => b.d - a.d);
  for (const { t } of trees) {
    const base = cam.project(t.x, t.h, t.z);
    const top = cam.project(t.x, t.h + t.size, t.z);
    if (!base || !top) continue;
    const wHalf = clamp(base.scale * t.size * 0.34, 0.8, 30);
    if (t.palm) {
      line(ctx, base, top, '#7a5c3e', clamp(base.scale * 1.1, 1, 4));
      ctx.strokeStyle = 'rgba(58,140,76,0.95)';
      ctx.lineWidth = clamp(base.scale * 0.9, 1, 3.4);
      for (let f = 0; f < 6; f++) {
        const a = (f / 6) * Math.PI * 2 + hash2(t.x, t.z) * 3;
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.quadraticCurveTo(top.x + Math.cos(a) * wHalf * 1.5, top.y - wHalf * 0.55,
          top.x + Math.cos(a) * wHalf * 2.1, top.y + wHalf * 0.35);
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(base.x - wHalf, base.y);
      ctx.lineTo(base.x + wHalf, base.y);
      ctx.closePath();
      ctx.fillStyle = css(mix3([34, 96, 54], [66, 138, 70], hash2(t.z, t.x)));
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(top.x, top.y + (base.y - top.y) * 0.34);
      ctx.lineTo(base.x - wHalf * 0.72, base.y - (base.y - top.y) * 0.3);
      ctx.lineTo(base.x + wHalf * 0.72, base.y - (base.y - top.y) * 0.3);
      ctx.closePath();
      ctx.fillStyle = 'rgba(84,158,84,0.9)';
      ctx.fill();
    }
  }

  // Village houses with lit windows.
  const houses = [...VILLAGE].sort((a, b) => dist2(cam, b) - dist2(cam, a));
  for (const house of houses) {
    if (dist2(cam, house) > 4200 * 4200) continue;
    const cos = Math.cos(house.rot), sin = Math.sin(house.rot);
    const corner = (lx, lz, lift) => cam.project(
      house.x + lx * cos - lz * sin, house.h + lift, house.z + lx * sin + lz * cos);
    const w = house.w / 2, d = house.d / 2, h = 8.5;
    poly(ctx, [corner(-w, d, 0), corner(w, d, 0), corner(w, d, h), corner(-w, d, h)], css(house.wall));
    poly(ctx, [corner(w, -d, 0), corner(w, d, 0), corner(w, d, h), corner(w, -d, h)],
      css(mix3(house.wall, [90, 70, 60], 0.35)));
    poly(ctx, [corner(-w - 2, d + 2, h), corner(w + 2, d + 2, h), corner(w + 2, 0, h + 6), corner(-w - 2, 0, h + 6)],
      css(house.roof));
    poly(ctx, [corner(-w - 2, -d - 2, h), corner(w + 2, -d - 2, h), corner(w + 2, 0, h + 6), corner(-w - 2, 0, h + 6)],
      css(mix3(house.roof, [60, 40, 34], 0.3)));
    const win = corner(0, d + 0.4, 4.6);
    if (win && win.scale > 0.25) {
      const s = clamp(win.scale * 2.6, 1.4, 7);
      ctx.fillStyle = 'rgba(255,206,110,0.95)';
      ctx.fillRect(win.x - s / 2, win.y - s / 2, s, s * 1.25);
    }
  }

  // Fishing boats with sails, bobbing on the swell.
  for (const boat of BOATS) {
    const bob = Math.sin(time * 0.9 + boat.phase) * 0.7;
    const base = cam.project(boat.x, 1 + bob, boat.z);
    if (!base || base.depth > 5200) continue;
    const s = clamp(base.scale, 0.02, 2.2);
    const hx = Math.sin(boat.heading), hz = -Math.cos(boat.heading);
    const bow = cam.project(boat.x + hx * 17, 2.6 + bob, boat.z + hz * 17);
    const stern = cam.project(boat.x - hx * 15, 2.6 + bob, boat.z - hz * 15);
    const mastTop = cam.project(boat.x, 26 + bob, boat.z);
    line(ctx, stern, bow, '#5c4030', clamp(s * 3.4, 1.4, 7));
    line(ctx, base, mastTop, '#4a3828', clamp(s * 1.1, 1, 3));
    if (boat.sail && mastTop && bow) {
      ctx.beginPath();
      ctx.moveTo(mastTop.x, mastTop.y);
      ctx.lineTo(bow.x, bow.y - 2);
      ctx.lineTo(base.x, base.y - 3);
      ctx.closePath();
      ctx.fillStyle = 'rgba(250,244,228,0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,130,96,0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // Lighthouse with a rotating beam.
  const lh = LIGHTHOUSE;
  const lhBase = cam.project(lh.x, lh.h, lh.z);
  const lhTop = cam.project(lh.x, lh.h + 54, lh.z);
  if (lhBase && lhTop && lhBase.depth < 7000) {
    const wHalf = clamp(lhBase.scale * 6.5, 1.6, 26);
    for (let band = 0; band < 5; band++) {
      const y0 = lerp(lhBase.y, lhTop.y, band / 5);
      const y1 = lerp(lhBase.y, lhTop.y, (band + 1) / 5);
      const w0 = wHalf * (1 - band * 0.09), w1 = wHalf * (1 - (band + 1) * 0.09);
      ctx.beginPath();
      ctx.moveTo(lhBase.x - w0, y0); ctx.lineTo(lhBase.x + w0, y0);
      ctx.lineTo(lhTop.x + w1, y1); ctx.lineTo(lhTop.x - w1, y1);
      ctx.closePath();
      ctx.fillStyle = band % 2 ? '#c8402e' : '#f4efe2';
      ctx.fill();
    }
    const beamAngle = time * 0.55;
    const beamEnd = cam.project(
      lh.x + Math.sin(beamAngle) * 900, lh.h + 50, lh.z - Math.cos(beamAngle) * 900);
    if (beamEnd) {
      const grad = ctx.createLinearGradient(lhTop.x, lhTop.y, beamEnd.x, beamEnd.y);
      grad.addColorStop(0, 'rgba(255,240,190,0.4)');
      grad.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(lhTop.x, lhTop.y);
      ctx.lineTo(beamEnd.x, beamEnd.y - 26);
      ctx.lineTo(beamEnd.x, beamEnd.y + 26);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(lhTop.x, lhTop.y, clamp(lhBase.scale * 3, 2, 9), 0, Math.PI * 2); ctx.fill();
  }
}

export function drawClouds(ctx, cam, time) {
  const clouds = CLOUDS
    .map((c) => ({ c, d: dist2(cam, c) }))
    .sort((a, b) => b.d - a.d);
  for (const { c } of clouds) {
    const drift = (time * 6) % 4000;
    const centre = cam.project(c.x + drift * 0.4, c.y, c.z);
    if (!centre || centre.depth > 11000) continue;
    const baseR = c.size * centre.scale * 0.5;
    if (baseR < 4) continue;
    const warm = smoothstep(900, 4200, centre.depth);
    for (let p = 0; p < c.puffs; p++) {
      const ox = (hash2(c.seed, p) - 0.5) * baseR * 2.6;
      const oy = (hash2(p, c.seed) - 0.5) * baseR * 0.5;
      const r = baseR * (0.42 + hash2(c.seed + p, p) * 0.5);
      const top = mix3([255, 250, 244], [255, 196, 160], warm);
      const bottom = mix3([196, 178, 196], [232, 158, 140], warm);
      ctx.save();
      ctx.translate(centre.x + ox, centre.y + oy);
      ctx.scale(1.5, 0.58);
      const grad = ctx.createRadialGradient(0, -r * 0.3, r * 0.08, 0, 0, r);
      grad.addColorStop(0, css(top, 0.62));
      grad.addColorStop(0.62, css(mix3(top, bottom, 0.6), 0.4));
      grad.addColorStop(1, css(bottom, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

// --- particles ---------------------------------------------------------------------
export class Particles {
  constructor() { this.items = []; }
  spawn(x, y, z, vx, vy, vz, life, size, colour) {
    if (this.items.length > 420) this.items.shift();
    this.items.push({ x, y, z, vx, vy, vz, life, maxLife: life, size, colour });
  }
  burst(x, y, z, count, colour, speed = 26) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.4) * 1.6;
      this.spawn(x, y, z,
        Math.cos(a) * Math.cos(e) * speed * Math.random(),
        Math.sin(e) * speed * 0.7 + 6,
        Math.sin(a) * Math.cos(e) * speed * Math.random(),
        0.7 + Math.random() * 0.9, 2.6 + Math.random() * 3.4, colour);
    }
  }
  step(dt) {
    for (const p of this.items) {
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vy -= 7 * dt; p.vx *= 0.985; p.vz *= 0.985;
    }
    this.items = this.items.filter((p) => p.life > 0);
  }
  draw(ctx, cam) {
    for (const p of this.items) {
      const s = cam.project(p.x, p.y, p.z);
      if (!s) continue;
      const fade = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalAlpha = fade * 0.9;
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(s.x, s.y, clamp(s.scale * p.size, 0.8, 16), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}
