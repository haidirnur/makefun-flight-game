// Title, help, pause and debrief overlays, drawn over the live 3D scene.
// Mission cards are clickable; their rectangles are exported for hit-tests.

import { MISSIONS, formatClock, clamp } from './config.js';

export const missionCards = [];

function dim(ctx, w, h, alpha = 0.42) {
  ctx.fillStyle = `rgba(10,16,26,${alpha})`;
  ctx.fillRect(0, 0, w, h);
}
function text(ctx, str, x, y, size, colour, align = 'center', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}
function wrap(ctx, str, x, y, maxWidth, lineHeight, size, colour) {
  ctx.font = `500 ${size}px system-ui, sans-serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, yy, size, colour, 'center', 500);
      line = word; yy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, yy, size, colour, 'center', 500);
  return yy;
}

export function drawTitle(ctx, w, h, state) {
  dim(ctx, w, h, 0.3);
  const cx = w / 2;
  // Title block with a gold rule.
  text(ctx, 'SENJA SKIES', cx, h * 0.17, Math.min(92, w * 0.078), '#fff3d6', 'center', 900);
  text(ctx, 'R I N G   R U N N E R', cx, h * 0.17 + 44, 25, '#ffc440', 'center', 800);
  const ruleW = Math.min(560, w * 0.5);
  const grad = ctx.createLinearGradient(cx - ruleW / 2, 0, cx + ruleW / 2, 0);
  grad.addColorStop(0, 'rgba(255,196,64,0)');
  grad.addColorStop(0.5, 'rgba(255,196,64,0.95)');
  grad.addColorStop(1, 'rgba(255,196,64,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(cx - ruleW / 2, h * 0.17 + 60, ruleW, 3);
  text(ctx, 'Thread the gold rings over a sunset archipelago in the little Kutilang-9,',
    cx, h * 0.17 + 94, 18, '#eaf2f5', 'center', 500);
  text(ctx, 'then bring her home to runway 09 before the fuel — or the light — runs out.',
    cx, h * 0.17 + 120, 18, '#eaf2f5', 'center', 500);

  // Mission cards.
  missionCards.length = 0;
  const cardW = Math.min(330, w * 0.29), cardH = 196, gap = 22;
  const totalW = cardW * 3 + gap * 2;
  const startX = cx - totalW / 2, cardY = h * 0.52;
  MISSIONS.forEach((mission, i) => {
    const x = startX + i * (cardW + gap);
    missionCards.push({ x, y: cardY, w: cardW, h: cardH, index: i });
    const hover = state.hoverCard === i;
    ctx.beginPath(); ctx.roundRect(x, cardY, cardW, cardH, 18);
    ctx.fillStyle = hover ? 'rgba(28,42,54,0.96)' : 'rgba(16,24,34,0.92)';
    ctx.fill();
    ctx.strokeStyle = hover ? '#ffc440' : 'rgba(255,184,77,0.45)';
    ctx.lineWidth = hover ? 3 : 1.6;
    ctx.stroke();
    // Ring motif.
    ctx.beginPath(); ctx.arc(x + cardW / 2, cardY + 44, 24, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffc440'; ctx.lineWidth = 7; ctx.stroke();
    ctx.beginPath(); ctx.arc(x + cardW / 2, cardY + 44, 24, -0.6, 0.9);
    ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 7; ctx.stroke();
    text(ctx, mission.title, x + cardW / 2, cardY + 98, 21, '#ffffff', 'center', 800);
    wrap(ctx, mission.brief, x + cardW / 2, cardY + 124, cardW - 36, 19, 14.5, '#c4d2da');
    text(ctx, `${mission.rings} rings · fuel ${mission.fuel} · par ${formatClock(mission.parSeconds)}`,
      x + cardW / 2, cardY + cardH - 16, 13.5, '#8fe8ff', 'center', 700);
  });

  text(ctx, 'Click a sortie — or press 1 / 2 / 3', cx, cardY + cardH + 42, 18, '#ffe9b8', 'center', 700);
  text(ctx, 'Arrows / A D steer · W S throttle · Q E rudder · F flaps · B brake · mouse steers too (T) · H help · M mute',
    cx, h - 30, 14.5, 'rgba(234,242,245,0.85)', 'center', 500);
}

export function drawHelp(ctx, w, h) {
  dim(ctx, w, h, 0.62);
  const bw = Math.min(760, w * 0.86), bh = Math.min(560, h * 0.84);
  const x = (w - bw) / 2, y = (h - bh) / 2;
  ctx.beginPath(); ctx.roundRect(x, y, bw, bh, 20);
  ctx.fillStyle = 'rgba(14,20,28,0.97)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,184,77,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'HOW TO FLY', w / 2, y + 52, 32, '#ffc440', 'center', 900);
  const rows = [
    ['↑ / ↓  or mouse', 'Pitch — pull back (↓) to climb, push (↑) to descend'],
    ['← →  or  A / D', 'Bank left / right — banked wings turn the aircraft'],
    ['Q / E', 'Rudder — fine heading trim, helps line up the runway'],
    ['W / S  or wheel', 'Throttle up / down — watch the KT gauge, mind the stall'],
    ['F', 'Flaps (toggle) — slower, steeper approach, landing light on'],
    ['B  or  Space', 'Wheel brakes once you are rolling on the strip'],
    ['T', 'Toggle mouse steering'],
    ['P / Esc', 'Pause'], ['R', 'Restart the sortie'], ['M', 'Mute'], ['H', 'This help'],
  ];
  rows.forEach(([key, desc], i) => {
    const yy = y + 104 + i * 36;
    text(ctx, key, x + bw * 0.34, yy, 16.5, '#8fe8ff', 'right', 800);
    text(ctx, desc, x + bw * 0.38, yy, 16.5, '#eaf2f5', 'left', 500);
  });
  text(ctx, 'Fly through the gold ring (centre = bonus), then land gently on runway 09.',
    w / 2, y + bh - 58, 16, '#ffe9b8', 'center', 600);
  text(ctx, 'Press H or Esc to return', w / 2, y + bh - 28, 14, '#8fa3ad', 'center', 500);
}

export function drawPause(ctx, w, h) {
  dim(ctx, w, h, 0.5);
  text(ctx, 'PAUSED', w / 2, h * 0.44, 64, '#fff3d6', 'center', 900);
  text(ctx, 'P / Esc to resume · R to restart · H for help', w / 2, h * 0.44 + 48, 18, '#eaf2f5', 'center', 500);
}

export function drawDebrief(ctx, w, h, state) {
  dim(ctx, w, h, state.won ? 0.34 : 0.52);
  const cx = w / 2;
  const bw = Math.min(640, w * 0.8), bh = Math.min(500, h * 0.78);
  const x = cx - bw / 2, y = (h - bh) / 2;
  ctx.beginPath(); ctx.roundRect(x, y, bw, bh, 22);
  ctx.fillStyle = 'rgba(14,20,28,0.95)'; ctx.fill();
  ctx.strokeStyle = state.won ? '#7dffb0' : '#ff5a4a'; ctx.lineWidth = 2.4; ctx.stroke();

  text(ctx, state.won ? 'HOME BEFORE DARK' : state.endTitle, cx, y + 64, 40,
    state.won ? '#7dffb0' : '#ff8a7a', 'center', 900);
  wrap(ctx, state.endText, cx, y + 102, bw - 90, 23, 17, '#eaf2f5');

  const lines = state.scoreLines;
  lines.forEach(([labelText, value], i) => {
    const yy = y + 168 + i * 34;
    text(ctx, labelText, x + 64, yy, 17, '#c4d2da', 'left', 500);
    text(ctx, value, x + bw - 64, yy, 17, '#ffffff', 'right', 800);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 64, yy + 10); ctx.lineTo(x + bw - 64, yy + 10); ctx.stroke();
  });
  const totalY = y + 168 + lines.length * 34 + 16;
  text(ctx, 'TOTAL SCORE', x + 64, totalY, 20, '#ffc440', 'left', 900);
  text(ctx, String(state.score), x + bw - 64, totalY, 30, '#ffc440', 'right', 900);
  if (state.bestScore > 0) {
    text(ctx, `Best on this sortie: ${state.bestScore}`, cx, totalY + 38, 15, '#8fa3ad', 'center', 500);
  }
  text(ctx, 'Enter / R — fly it again · Esc — choose another sortie', cx, y + bh - 30, 16, '#ffe9b8', 'center', 700);
  void clamp;
}
