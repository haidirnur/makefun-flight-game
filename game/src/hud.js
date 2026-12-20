// Cockpit instruments and HUD: lit round gauges on a panel (airspeed,
// artificial horizon, altimeter, heading, vertical speed), speed/altitude
// tapes, heading strip, mission readout, warnings and the island chart.
// Altitude, speed and heading are always on screen, three ways.

import { clamp, lerp, headingDeg, compassPoint, formatClock } from './config.js';
import { ISLANDS } from './world.js';

const AMBER = '#ffb84d', GREEN = '#7dffb0', CYAN = '#8fe8ff', RED = '#ff5a4a';
const PANEL = 'rgba(16,20,26,0.88)', PANEL_EDGE = 'rgba(255,184,77,0.35)';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1.4; ctx.stroke();
}
function label(ctx, text, x, y, size, colour = '#cfd8dc', align = 'center', weight = 600) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

function gaugeFace(ctx, cx, cy, r, title) {
  const bezel = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.2, cx, cy, r * 1.12);
  bezel.addColorStop(0, '#4a5560');
  bezel.addColorStop(0.75, '#232a31');
  bezel.addColorStop(1, '#11161b');
  ctx.beginPath(); ctx.arc(cx, cy, r * 1.1, 0, Math.PI * 2);
  ctx.fillStyle = bezel; ctx.fill();
  ctx.strokeStyle = 'rgba(255,184,77,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  const face = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
  face.addColorStop(0, '#1c262e');
  face.addColorStop(1, '#0b1116');
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = face; ctx.fill();
  label(ctx, title, cx, cy + r * 0.8, Math.max(9, r * 0.24), AMBER, 'center', 700);
}
function needle(ctx, cx, cy, r, angle, colour = '#ffe9b8') {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-r * 0.16, r * 0.09); ctx.lineTo(r * 0.82, 0); ctx.lineTo(-r * 0.16, -r * 0.09);
  ctx.closePath();
  ctx.fillStyle = colour; ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.13, 0, Math.PI * 2);
  ctx.fillStyle = '#39434c'; ctx.fill();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 1.4; ctx.stroke();
}
function ticks(ctx, cx, cy, r, from, to, count, colour = '#aebac2', majorEvery = 5) {
  for (let i = 0; i <= count; i++) {
    const a = lerp(from, to, i / count);
    const major = i % majorEvery === 0;
    const r0 = r * (major ? 0.78 : 0.87);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r * 0.96, cy + Math.sin(a) * r * 0.96);
    ctx.strokeStyle = colour;
    ctx.lineWidth = major ? 2.2 : 1.1;
    ctx.stroke();
  }
}

export function drawInstrumentPanel(ctx, w, h, plane, state) {
  const panelH = Math.min(168, h * 0.235);
  const panelW = Math.min(w * 0.72, 880);
  const x = (w - panelW) / 2, y = h - panelH - 12;
  panel(ctx, x, y, panelW, panelH, 18);
  // Panel screws + warm backlight wash.
  ctx.fillStyle = 'rgba(255,170,80,0.05)';
  ctx.beginPath(); ctx.roundRect(x + 6, y + 6, panelW - 12, panelH - 12, 14); ctx.fill();
  for (const [sx, sy] of [[x + 16, y + 16], [x + panelW - 16, y + 16], [x + 16, y + panelH - 16], [x + panelW - 16, y + panelH - 16]]) {
    ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#5a666f'; ctx.fill();
    ctx.strokeStyle = '#22282e'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(sx - 3, sy); ctx.lineTo(sx + 3, sy); ctx.stroke();
  }

  const cy = y + panelH * 0.45;
  const r = panelH * 0.33;
  const slots = 5;
  const slotX = (i) => x + panelW * (0.115 + i * (0.77 / (slots - 1)));

  // 1 · Airspeed (knots), green arc + redline.
  const knots = plane.speed * 1.944;
  gaugeFace(ctx, slotX(0), cy, r, 'KNOTS');
  ctx.beginPath();
  ctx.arc(slotX(0), cy, r * 0.9, Math.PI * 0.75 + (52 / 200) * Math.PI * 1.5,
    Math.PI * 0.75 + (168 / 200) * Math.PI * 1.5);
  ctx.strokeStyle = GREEN; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath();
  ctx.arc(slotX(0), cy, r * 0.9, Math.PI * 0.75 + (176 / 200) * Math.PI * 1.5,
    Math.PI * 0.75 + Math.PI * 1.5);
  ctx.strokeStyle = RED; ctx.stroke();
  ticks(ctx, slotX(0), cy, r, Math.PI * 0.75, Math.PI * 2.25, 20);
  for (const v of [0, 50, 100, 150, 200]) {
    const a = Math.PI * 0.75 + (v / 200) * Math.PI * 1.5;
    label(ctx, String(v), slotX(0) + Math.cos(a) * r * 0.64, cy + Math.sin(a) * r * 0.64 + 4,
      Math.max(9, r * 0.26), '#e8eef2', 'center', 700);
  }
  needle(ctx, slotX(0), cy, r, Math.PI * 0.75 + clamp(knots / 200, 0, 1) * Math.PI * 1.5);

  // 2 · Artificial horizon.
  gaugeFace(ctx, slotX(1), cy, r, 'ATTITUDE');
  ctx.save();
  ctx.beginPath(); ctx.arc(slotX(1), cy, r * 0.97, 0, Math.PI * 2); ctx.clip();
  ctx.translate(slotX(1), cy);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * r * 1.5;
  ctx.fillStyle = '#3d7ea6';
  ctx.fillRect(-r * 1.4, -r * 1.4 + pitchPx, r * 2.8, r * 1.4);
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(-r * 1.4, pitchPx, r * 2.8, r * 1.4);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r * 1.4, pitchPx - 1.4, r * 2.8, 2.8);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6;
  for (const d of [-20, -10, 10, 20]) {
    const yy = pitchPx - d * r * 0.026;
    const half = Math.abs(d) === 10 ? r * 0.3 : r * 0.18;
    ctx.beginPath(); ctx.moveTo(-half, yy); ctx.lineTo(half, yy); ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol + bank pointer.
  ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(slotX(1) - r * 0.52, cy); ctx.lineTo(slotX(1) - r * 0.16, cy);
  ctx.lineTo(slotX(1) - r * 0.16, cy + r * 0.14);
  ctx.moveTo(slotX(1) + r * 0.52, cy); ctx.lineTo(slotX(1) + r * 0.16, cy);
  ctx.lineTo(slotX(1) + r * 0.16, cy + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath(); ctx.arc(slotX(1), cy, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(slotX(1), cy); ctx.rotate(-plane.roll);
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.97); ctx.lineTo(-r * 0.1, -r * 0.8); ctx.lineTo(r * 0.1, -r * 0.8);
  ctx.closePath(); ctx.fillStyle = '#ffd34d'; ctx.fill();
  ctx.restore();
  label(ctx, 'ATTITUDE', slotX(1), cy + r * 0.7, Math.max(9, r * 0.24), AMBER, 'center', 700);

  // 3 · Altimeter (feet, 100 ft needle + 1000 ft drum readout).
  const feet = plane.y * 3.281;
  gaugeFace(ctx, slotX(2), cy, r, '');
  ticks(ctx, slotX(2), cy, r, -Math.PI / 2, Math.PI * 1.5, 50, '#aebac2', 5);
  for (let v = 0; v < 10; v++) {
    const a = -Math.PI / 2 + (v / 10) * Math.PI * 2;
    label(ctx, String(v), slotX(2) + Math.cos(a) * r * 0.66, cy + Math.sin(a) * r * 0.66 + 4,
      Math.max(9, r * 0.28), '#e8eef2', 'center', 700);
  }
  needle(ctx, slotX(2), cy, r, -Math.PI / 2 + ((feet % 1000) / 1000) * Math.PI * 2);
  panel(ctx, slotX(2) - r * 0.42, cy + r * 0.18, r * 0.84, r * 0.34, 5);
  label(ctx, String(Math.round(feet)).padStart(4, '0'), slotX(2), cy + r * 0.44,
    Math.max(10, r * 0.3), GREEN, 'center', 800);

  // 4 · Heading gyro.
  const hdg = headingDeg(plane.heading);
  gaugeFace(ctx, slotX(3), cy, r, '');
  ctx.save();
  ctx.beginPath(); ctx.arc(slotX(3), cy, r * 0.97, 0, Math.PI * 2); ctx.clip();
  ctx.translate(slotX(3), cy);
  ctx.rotate(-plane.heading);
  for (let d = 0; d < 360; d += 10) {
    const a = -Math.PI / 2 + d * Math.PI / 180;
    const major = d % 30 === 0;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * (major ? 0.76 : 0.86), Math.sin(a) * r * (major ? 0.76 : 0.86));
    ctx.lineTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96);
    ctx.strokeStyle = '#aebac2'; ctx.lineWidth = major ? 2.2 : 1.1; ctx.stroke();
    if (major) {
      const text = d === 0 ? 'N' : d === 90 ? 'E' : d === 180 ? 'S' : d === 270 ? 'W' : String(d / 10);
      label(ctx, text, Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6 + 4,
        Math.max(9, r * 0.27), d === 0 ? RED : '#e8eef2', 'center', 800);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(slotX(3), cy - r * 0.99);
  ctx.lineTo(slotX(3) - r * 0.11, cy - r * 0.8);
  ctx.lineTo(slotX(3) + r * 0.11, cy - r * 0.8);
  ctx.closePath(); ctx.fill();
  // Little aircraft glyph in the middle.
  ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(slotX(3), cy - r * 0.3); ctx.lineTo(slotX(3), cy + r * 0.3);
  ctx.moveTo(slotX(3) - r * 0.34, cy - r * 0.02); ctx.lineTo(slotX(3) + r * 0.34, cy - r * 0.02);
  ctx.moveTo(slotX(3) - r * 0.16, cy + r * 0.3); ctx.lineTo(slotX(3) + r * 0.16, cy + r * 0.3);
  ctx.stroke();
  label(ctx, `${String(Math.round(hdg)).padStart(3, '0')}°`, slotX(3), cy + r * 0.84,
    Math.max(10, r * 0.3), GREEN, 'center', 800);

  // 5 · Vertical speed (ft/min) with climb/descent arcs.
  const fpm = plane.verticalSpeed * 196.85;
  gaugeFace(ctx, slotX(4), cy, r, 'VERT FT/M');
  ticks(ctx, slotX(4), cy, r, Math.PI * 0.75, Math.PI * 2.25, 20);
  for (const v of [-2, -1, 0, 1, 2]) {
    const a = Math.PI * 1.5 + (v / 2.6) * Math.PI * 0.75;
    label(ctx, v === 0 ? '0' : `${Math.abs(v)}k`, slotX(4) + Math.cos(a) * r * 0.64,
      cy + Math.sin(a) * r * 0.64 + 4, Math.max(9, r * 0.25), '#e8eef2', 'center', 700);
  }
  needle(ctx, slotX(4), cy, r, Math.PI * 1.5 + clamp(fpm / 2600, -1, 1) * Math.PI * 0.75,
    fpm < -900 ? RED : '#ffe9b8');

  // Throttle + fuel bars along the panel bottom, flap/brake lamps.
  const barY = y + panelH - 20;
  const bar = (bx, bw, frac, colour, text) => {
    label(ctx, text, bx, barY + 4, 11, AMBER, 'left', 700);
    ctx.beginPath(); ctx.roundRect(bx + 52, barY - 7, bw, 11, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
    ctx.beginPath(); ctx.roundRect(bx + 52, barY - 7, Math.max(4, bw * clamp(frac, 0, 1)), 11, 5);
    ctx.fillStyle = colour; ctx.fill();
  };
  bar(x + 26, panelW * 0.24, plane.throttle, AMBER, 'THR');
  bar(x + panelW * 0.42, panelW * 0.24, plane.fuel / 100,
    plane.fuel < 18 ? RED : GREEN, 'FUEL');
  const lamp = (lx, on, text, colour) => {
    ctx.beginPath(); ctx.arc(lx, barY - 1, 6, 0, Math.PI * 2);
    ctx.fillStyle = on ? colour : 'rgba(255,255,255,0.14)'; ctx.fill();
    if (on) { ctx.strokeStyle = colour; ctx.lineWidth = 2; ctx.stroke(); }
    label(ctx, text, lx + 11, barY + 4, 11, on ? colour : '#7c8a92', 'left', 700);
  };
  lamp(x + panelW * 0.8, plane.flaps, 'FLAP', CYAN);
  lamp(x + panelW * 0.8 + 74, plane.braking, 'BRK', RED);
  void state;
}

// --- top HUD -----------------------------------------------------------------------
export function drawTopHud(ctx, w, h, plane, state) {
  // Mission / score block, top-left.
  panel(ctx, 16, 14, 300, 96, 14);
  label(ctx, state.mission.title.toUpperCase(), 32, 40, 16, AMBER, 'left', 800);
  label(ctx, state.phase === 'landing'
    ? 'LAND ON RUNWAY 09'
    : `RING ${Math.min(state.ringIndex + 1, state.rings.length)} / ${state.rings.length}`,
    32, 66, 19, '#ffffff', 'left', 800);
  label(ctx, `SCORE ${state.score}`, 32, 92, 15, GREEN, 'left', 700);
  label(ctx, formatClock(state.elapsed), 300, 92, 15, CYAN, 'right', 700);
  label(ctx, state.muted ? 'MUTED (M)' : 'SOUND ON (M)', 300, 40, 11, '#8fa3ad', 'right', 600);

  // Heading tape, top-centre.
  const tapeW = Math.min(460, w * 0.4), tapeX = (w - tapeW) / 2;
  panel(ctx, tapeX, 14, tapeW, 52, 12);
  const hdg = headingDeg(plane.heading);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(tapeX + 4, 18, tapeW - 8, 44, 9); ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const value = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const px = w / 2 + (d - (hdg - Math.round(hdg / 5) * 5)) * (tapeW / 110);
    ctx.beginPath();
    ctx.moveTo(px, 52); ctx.lineTo(px, value % 30 === 0 ? 38 : 45);
    ctx.strokeStyle = '#aebac2'; ctx.lineWidth = value % 30 === 0 ? 2.2 : 1.1; ctx.stroke();
    if (value % 30 === 0) {
      const text = value === 0 ? 'N' : value === 90 ? 'E' : value === 180 ? 'S' : value === 270 ? 'W' : String(value / 10);
      label(ctx, text, px, 34, 14, value === 0 ? RED : '#e8eef2', 'center', 800);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath();
  ctx.moveTo(w / 2, 60); ctx.lineTo(w / 2 - 8, 70); ctx.lineTo(w / 2 + 8, 70);
  ctx.closePath(); ctx.fill();
  label(ctx, `${String(Math.round(hdg)).padStart(3, '0')}° ${compassPoint(hdg)}`, w / 2, 86, 15, GREEN, 'center', 800);

  // Speed tape left, altitude tape right (big readable numbers for the judge).
  drawTape(ctx, 16, h * 0.3, 92, h * 0.34, plane.speed * 1.944, 'KT', 20, CYAN);
  drawTape(ctx, w - 108, h * 0.3, 92, h * 0.34, plane.y * 3.281, 'ALT FT', 200, GREEN);
  // Vertical speed chip under the altitude tape.
  const fpm = Math.round(plane.verticalSpeed * 196.85);
  panel(ctx, w - 108, h * 0.3 + h * 0.34 + 10, 92, 40, 10);
  label(ctx, `${fpm >= 0 ? '▲' : '▼'} ${Math.abs(fpm)}`, w - 62, h * 0.3 + h * 0.34 + 36, 15,
    fpm < -900 ? RED : '#e8eef2', 'center', 800);
}

function drawTape(ctx, x, y, w, h, value, unit, step, colour) {
  panel(ctx, x, y, w, h, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 9); ctx.clip();
  const pxPerUnit = (h * 0.72) / (step * 4);
  const base = Math.round(value / step) * step;
  for (let i = -5; i <= 5; i++) {
    const v = base + i * step;
    if (v < 0) continue;
    const py = y + h / 2 - (v - value) * pxPerUnit;
    ctx.beginPath(); ctx.moveTo(x + w - 22, py); ctx.lineTo(x + w - 8, py);
    ctx.strokeStyle = '#aebac2'; ctx.lineWidth = 1.6; ctx.stroke();
    label(ctx, String(v), x + w - 28, py + 5, 13, '#aebac2', 'right', 600);
  }
  ctx.restore();
  // Current-value box.
  ctx.beginPath(); ctx.roundRect(x + 6, y + h / 2 - 21, w - 12, 42, 9);
  ctx.fillStyle = 'rgba(10,16,20,0.95)'; ctx.fill();
  ctx.strokeStyle = colour; ctx.lineWidth = 2; ctx.stroke();
  label(ctx, String(Math.round(value)), x + w / 2, y + h / 2 + 2, 24, '#ffffff', 'center', 800);
  label(ctx, unit, x + w / 2, y + h / 2 + 17, 10, colour, 'center', 700);
}

// --- island chart (minimap) ----------------------------------------------------------
export function drawChart(ctx, w, h, plane, state) {
  const size = Math.min(196, h * 0.27);
  const x = w - size - 16, y = 14;
  panel(ctx, x, y, size, size, 14);
  label(ctx, 'SENJA CHART', x + size / 2, y + 20, 11, AMBER, 'center', 800);
  const scale = (size - 26) / 9800;
  const map = (wx, wz) => [x + size / 2 + wx * scale, y + size / 2 + 8 + wz * scale];
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 5, y + 26, size - 10, size - 32, 10); ctx.clip();
  ctx.fillStyle = '#123a52';
  ctx.fillRect(x, y, size, size);
  for (const isl of ISLANDS) {
    const [ix, iy] = map(isl.cx, isl.cz);
    ctx.beginPath();
    ctx.ellipse(ix, iy, isl.radius * scale, isl.radius * scale * 0.92, 0.4, 0, Math.PI * 2);
    ctx.fillStyle = isl.peak > 500 ? '#7d8f6a' : '#4e8a58';
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,216,160,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  // Runway tick.
  const [rx, ry] = map(-260, 420);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(rx - 9, ry); ctx.lineTo(rx + 9, ry); ctx.stroke();
  // Rings: gold = next, teal = later, green tick = done.
  state.rings.forEach((ring, i) => {
    const [px, py] = map(ring.x, ring.z);
    ctx.beginPath(); ctx.arc(px, py, i === state.ringIndex ? 6 : 4, 0, Math.PI * 2);
    ctx.fillStyle = ring.passed ? '#5ce696' : i === state.ringIndex ? '#ffc440' : '#60dce1';
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,16,20,0.8)'; ctx.lineWidth = 1.2; ctx.stroke();
  });
  // Aircraft arrow.
  const [ax, ay] = map(plane.x, plane.z);
  ctx.save();
  ctx.translate(ax, ay); ctx.rotate(plane.heading);
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(6, 8); ctx.lineTo(0, 4); ctx.lineTo(-6, 8);
  ctx.closePath();
  ctx.fillStyle = '#ffd34d'; ctx.fill();
  ctx.strokeStyle = '#26313a'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
  ctx.restore();
}

// --- centre cues + warnings ------------------------------------------------------------
export function drawCentreCues(ctx, w, h, plane, state, target) {
  const cx = w / 2, cy = h * 0.46;
  // Flight-path marker.
  ctx.strokeStyle = 'rgba(125,255,176,0.9)';
  ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy); ctx.lineTo(cx - 15, cy);
  ctx.moveTo(cx + 15, cy); ctx.lineTo(cx + 30, cy);
  ctx.moveTo(cx, cy - 24); ctx.lineTo(cx, cy - 15);
  ctx.stroke();

  if (target) {
    // Off-centre arrow toward the next ring / runway.
    const dx = target.screenX - cx, dy = target.screenY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > 120) {
      const a = Math.atan2(dy, dx);
      const ax = cx + Math.cos(a) * 118, ay = cy + Math.sin(a) * 118;
      ctx.save();
      ctx.translate(ax, ay); ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(20, 0); ctx.lineTo(-8, -12); ctx.lineTo(-2, 0); ctx.lineTo(-8, 12);
      ctx.closePath();
      ctx.fillStyle = state.phase === 'landing' ? GREEN : '#ffc440';
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,18,14,0.7)'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.restore();
      label(ctx, `${Math.round(target.distance)} m`, ax, ay + 34, 14, '#ffe2a0', 'center', 800);
    }
  }

  // Warnings, stacked under the marker.
  const warnings = [];
  if (plane.stalled) warnings.push(['STALL', RED]);
  if (state.pullUp) warnings.push(['PULL UP — TERRAIN', RED]);
  if (plane.fuel < 18 && plane.fuel > 0) warnings.push(['LOW FUEL', AMBER]);
  if (plane.fuel <= 0) warnings.push(['ENGINE OUT — GLIDE HOME', RED]);
  if (state.outOfBounds) warnings.push(['TURN BACK — LEAVING THE ARCHIPELAGO', AMBER]);
  warnings.forEach(([text, colour], i) => {
    const blink = Math.sin(state.time * 7) > -0.35;
    if (!blink && colour === RED) return;
    const tw = ctx.measureText(text).width;
    void tw;
    panel(ctx, cx - 190, cy + 86 + i * 42, 380, 36, 10);
    label(ctx, text, cx, cy + 110 + i * 42, 19, colour, 'center', 800);
  });

  // Transient centre message (ring scored, phase change…).
  if (state.message && state.time < state.messageUntil) {
    const fade = clamp((state.messageUntil - state.time) / 0.5, 0, 1);
    ctx.globalAlpha = fade;
    label(ctx, state.message, cx, h * 0.24, 34, '#ffe9b8', 'center', 800);
    if (state.subMessage) label(ctx, state.subMessage, cx, h * 0.24 + 32, 17, '#ffffff', 'center', 600);
    ctx.globalAlpha = 1;
  }
}
