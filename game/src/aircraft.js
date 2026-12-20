// The Kutilang-9 in chase view: a high-wing island hopper drawn in screen
// space at the centre of the frame, banking and pitching with the flight
// model, prop disc spinning, nav lights blinking, exhaust trailing.

import { clamp } from './config.js';

function path(ctx, points, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke(); }
}

/**
 * Draw the aircraft. cx, cy is where the fuselage centre sits; size scales
 * with canvas height; roll/pitch come straight from the flight model.
 */
export function drawAircraft(ctx, cx, cy, size, plane, time, crashed = false) {
  const roll = crashed ? 0.5 : plane.roll * 0.92;
  const pitchShift = crashed ? 0 : -plane.pitch * size * 0.34;
  const bob = crashed ? 0 : Math.sin(time * 2.3) * size * 0.008;
  const u = size / 100; // one design unit

  ctx.save();
  ctx.translate(cx, cy + pitchShift + bob);
  ctx.rotate(roll);
  ctx.scale(u, u);

  // Soft shadow blob is drawn by the caller on the ground; here: exhaust.
  if (!crashed && plane.throttle > 0.15) {
    for (let i = 0; i < 5; i++) {
      const t = (time * 2.6 + i / 5) % 1;
      ctx.globalAlpha = (1 - t) * 0.16;
      ctx.fillStyle = '#e8e2d8';
      ctx.beginPath();
      ctx.arc(6 + t * 26, 10 + t * 30, 3 + t * 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const cream = '#f6eeda', creamShade = '#d9c9a8', teal = '#177e89',
    tealDark = '#0f5a66', coral = '#e85d3d', ink = '#26313a';

  // Tailplane (behind fuselage, low in frame).
  path(ctx, [[-34, 26], [-8, 19], [8, 19], [34, 26], [30, 33], [-30, 33]], tealDark, ink);
  path(ctx, [[-34, 26], [-8, 19], [-8, 24], [-30, 31]], teal);
  // (The vertical fin is drawn after the fuselage: in chase view it is the
  // closest part of the aeroplane and must overlay the tail cone.)

  // Main wing: long high wing with coral tips, slight dihedral.
  const flapDrop = plane.flaps ? 5 : 0;
  path(ctx, [[-96, -6], [-16, -15], [16, -15], [96, -6], [92, 4 + flapDrop], [16, -3], [-16, -3], [-92, 4 + flapDrop]],
    cream, ink);
  path(ctx, [[-96, -6], [-70, -9.4], [-70, 2.4 + flapDrop], [-92, 4 + flapDrop]], coral);
  path(ctx, [[96, -6], [70, -9.4], [70, 2.4 + flapDrop], [92, 4 + flapDrop]], coral);
  path(ctx, [[-70, -9.4], [70, -9.4], [70, -6.4], [-70, -6.4]], teal);
  // Aileron hinge lines.
  ctx.strokeStyle = 'rgba(38,49,58,0.45)';
  ctx.lineWidth = 1.1;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 44, -4.6); ctx.lineTo(s * 88, 1.8 + flapDrop);
    ctx.stroke();
  }
  // Wing struts down to the fuselage.
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s * 34, -8); ctx.lineTo(s * 9, 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s * 52, -6.6); ctx.lineTo(s * 9, 15); ctx.stroke();
  }

  // Fuselage: tapered body seen from behind-above, belly shading below.
  const body = ctx.createLinearGradient(0, -26, 0, 34);
  body.addColorStop(0, '#fff7e6');
  body.addColorStop(0.45, cream);
  body.addColorStop(1, creamShade);
  ctx.beginPath();
  ctx.moveTo(-13, 30);
  ctx.quadraticCurveTo(-16, 2, -11, -14);
  ctx.quadraticCurveTo(-6, -27, 0, -28);
  ctx.quadraticCurveTo(6, -27, 11, -14);
  ctx.quadraticCurveTo(16, 2, 13, 30);
  ctx.quadraticCurveTo(0, 37, -13, 30);
  ctx.closePath();
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 1.7; ctx.stroke();
  // Cheatline stripes sweeping to the tail.
  path(ctx, [[-13.4, 12], [13.4, 12], [13, 19], [-13, 19]], teal);
  path(ctx, [[-13.2, 20], [13.2, 20], [12.8, 24.4], [-12.8, 24.4]], coral);

  // Vertical fin over the tail cone, registration on both faces.
  path(ctx, [[-3.6, 33], [-1.2, 4], [1.2, 4], [3.6, 33], [1.8, 36], [-1.8, 36]], coral, ink);
  path(ctx, [[-3.6, 33], [-1.2, 4], [0, 4], [0, 35], [-1.8, 36]], '#f2764f');
  ctx.fillStyle = cream;
  ctx.font = '800 6.4px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('K9', 0, 27);

  // Cabin glass with two seats and a pilot silhouette.
  const glass = ctx.createLinearGradient(-9, -24, 9, -2);
  glass.addColorStop(0, '#bfe6ef');
  glass.addColorStop(0.5, '#5d94a8');
  glass.addColorStop(1, '#2e5a6e');
  ctx.beginPath();
  ctx.moveTo(-9.5, -4);
  ctx.quadraticCurveTo(-10.5, -20, -4.5, -25);
  ctx.lineTo(4.5, -25);
  ctx.quadraticCurveTo(10.5, -20, 9.5, -4);
  ctx.quadraticCurveTo(0, 0.5, -9.5, -4);
  ctx.closePath();
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = 'rgba(30,38,44,0.85)';
  ctx.beginPath(); ctx.arc(-4.2, -11, 3.1, 0, Math.PI * 2); ctx.fill();  // pilot head
  ctx.beginPath(); ctx.arc(4.2, -11, 3.1, 0, Math.PI * 2); ctx.fill();   // passenger
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(-4.6, -18, 2.2, 5.4, 0.5, 0, Math.PI * 2);
  ctx.fill();
  // Window frames.
  ctx.strokeStyle = 'rgba(38,49,58,0.7)';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(0, -25); ctx.lineTo(0, -2); ctx.stroke();

  // Engine cowling + spinning prop disc at the nose (top of frame).
  ctx.beginPath();
  ctx.ellipse(0, -28, 8.6, 5.4, 0, 0, Math.PI * 2);
  ctx.fillStyle = tealDark; ctx.fill();
  ctx.strokeStyle = ink; ctx.stroke();
  if (!crashed) {
    ctx.save();
    ctx.translate(0, -30);
    ctx.scale(1, 0.34);
    const disc = ctx.createRadialGradient(0, 0, 4, 0, 0, 44);
    disc.addColorStop(0, 'rgba(240,238,230,0.05)');
    disc.addColorStop(0.78, 'rgba(240,238,230,0.16)');
    disc.addColorStop(0.97, 'rgba(250,248,240,0.42)');
    disc.addColorStop(1, 'rgba(250,248,240,0)');
    ctx.fillStyle = disc;
    ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill();
    // Two blurred blades at the current prop angle.
    ctx.rotate(plane.propPhase);
    ctx.fillStyle = 'rgba(44,40,36,0.5)';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * 24, 0, 21, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(232,93,61,0.75)';
      ctx.beginPath();
      ctx.ellipse(s * 40, 0, 4.6, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(44,40,36,0.5)';
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, -30, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = coral; ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 1.2; ctx.stroke();
  }

  // Fixed gear with wheel spats.
  for (const s of [-1, 1]) {
    ctx.strokeStyle = ink; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(s * 8, 16); ctx.lineTo(s * 17, 33); ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(s * 18, 37, 4.6, 7.6, s * 0.1, 0, Math.PI * 2);
    ctx.fillStyle = teal; ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(s * 18, 41.5, 3.6, 3.4, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#1d2126'; ctx.fill();
  }
  ctx.strokeStyle = ink; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(0, 38); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 40, 3, 0, Math.PI * 2);
  ctx.fillStyle = '#1d2126'; ctx.fill();

  // Navigation lights: red left, green right, white tail strobe.
  const blink = Math.sin(time * 5.2) > 0.55;
  const light = (x, y, colour, r, on = true) => {
    if (!on) return;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
    glow.addColorStop(0, colour);
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, r * 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
  };
  light(-95, -2, 'rgba(255,64,48,0.9)', 2.6);
  light(95, -2, 'rgba(64,255,140,0.9)', 2.6);
  light(0, 35, 'rgba(255,255,255,0.95)', 2.2, blink);
  // Landing light beam when flaps are down.
  if (plane.flaps && !crashed) {
    const beam = ctx.createLinearGradient(0, -24, 0, -120);
    beam.addColorStop(0, 'rgba(255,244,200,0.4)');
    beam.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(-5, -26); ctx.lineTo(5, -26); ctx.lineTo(30, -128); ctx.lineTo(-30, -128);
    ctx.closePath(); ctx.fill();
  }

  ctx.restore();
}

/** Ground shadow: a soft ellipse that shrinks and fades with altitude. */
export function drawAircraftShadow(ctx, cam, plane, groundHeight) {
  const heightAbove = plane.y - groundHeight;
  if (heightAbove > 420) return;
  const p = cam.project(plane.x + 26, Math.max(0.4, groundHeight) + 0.4, plane.z + 12);
  if (!p) return;
  const r = clamp(p.scale * 26 * (1 - heightAbove / 900), 4, 130);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(plane.roll * 0.4);
  ctx.globalAlpha = clamp(0.42 - heightAbove / 1100, 0.05, 0.42);
  ctx.fillStyle = '#14202a';
  ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.24, r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}
