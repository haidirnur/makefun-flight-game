// Senja Skies — Ring Runner: game loop and state machine.
// Title (orbiting the archipelago) → fly the ring course → land on runway 09
// → debrief. Deterministic ?shot= states pose the game for screenshots:
//   ?shot=cover | rings | landing | title

import { MISSIONS, SCORE, WORLD, clamp } from './config.js';
import { buildCourse, terrainHeight } from './world.js';
import { newAircraft, stepFlight, heightAboveGround } from './flight.js';
import { Camera, drawSky, drawTerrain } from './render3d.js';
import { drawRunway, drawRings, drawProps, drawClouds, Particles } from './props.js';
import { drawAircraft, drawAircraftShadow } from './aircraft.js';
import { drawInstrumentPanel, drawTopHud, drawChart, drawCentreCues } from './hud.js';
import { drawTitle, drawHelp, drawPause, drawDebrief, missionCards } from './screens.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const cam = new Camera();
const sound = new SoundBank();
const particles = new Particles();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  mode: 'title',            // title | flying | paused | help | debrief
  returnMode: 'title',
  mission: MISSIONS[0],
  rings: buildCourse(MISSIONS[0]),
  ringIndex: 0,
  phase: 'rings',           // rings | landing
  score: 0, elapsed: 0, time: 0,
  message: '', subMessage: '', messageUntil: -1,
  pullUp: false, outOfBounds: false, muted: false,
  won: false, endTitle: '', endText: '', scoreLines: [], bestScore: 0,
  hoverCard: -1, centreHits: 0, warnedFuel: false, endTimer: -1,
  prevRingSide: 0,
};
let plane = newAircraft();
plane.fuel = state.mission.fuel;

function say(message, sub = '', seconds = 2.6) {
  state.message = message;
  state.subMessage = sub;
  state.messageUntil = state.time + seconds;
  statusEl.textContent = sub ? `${message} ${sub}` : message;
}

function startMission(index) {
  state.mission = MISSIONS[index];
  state.rings = buildCourse(state.mission);
  state.ringIndex = 0;
  state.phase = 'rings';
  state.score = 0;
  state.elapsed = 0;
  state.centreHits = 0;
  state.warnedFuel = false;
  state.endTimer = -1;
  state.bestScore = Number(localStorage.getItem(`senja-best-${state.mission.id}`) ?? 0) || 0;
  plane = newAircraft();
  plane.fuel = state.mission.fuel;
  // Start airborne, 950 m short of the first ring and lined up on it, so the
  // sortie begins with the objective in the windscreen.
  const first = state.rings[0];
  plane.x = first.x - Math.sin(first.facing) * 950;
  plane.z = first.z + Math.cos(first.facing) * 950;
  plane.y = first.y + 40;
  plane.heading = first.facing;
  input.flapsLatched = false;
  cam.follow(plane, 0, true);
  state.mode = 'flying';
  say(state.mission.title, `${state.rings.length} gold rings, then land on runway 09`, 3.4);
}

function endSortie(won, title, text, lines) {
  state.won = won;
  state.endTitle = title;
  state.endText = text;
  state.scoreLines = lines;
  state.mode = 'debrief';
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    try { localStorage.setItem(`senja-best-${state.mission.id}`, String(state.score)); } catch { /* private mode */ }
  }
  statusEl.textContent = `${title}. Final score ${state.score}.`;
}

// --- ring + landing logic -------------------------------------------------------
function checkRing() {
  if (state.phase !== 'rings') return;
  const ring = state.rings[state.ringIndex];
  if (!ring) return;
  // Signed distance to the ring plane, along its facing direction.
  const fx = Math.sin(ring.facing), fz = -Math.cos(ring.facing);
  const dx = plane.x - ring.x, dy = plane.y - ring.y, dz = plane.z - ring.z;
  const side = dx * fx + dz * fz;
  const crossed = state.prevRingSide !== 0 && Math.sign(side) !== Math.sign(state.prevRingSide)
    && Math.abs(side) < 90;
  state.prevRingSide = side;
  if (!crossed) return;
  const radial = Math.hypot(dx - fx * side, dy, dz - fz * side);
  if (radial > ring.radius) {
    if (radial < ring.radius * 1.7) say('SO CLOSE', 'Clip the gold ring itself to score', 1.8);
    return;
  }
  ring.passed = true;
  const centre = radial < ring.radius * 0.36;
  if (centre) state.centreHits++;
  const gained = SCORE.ring + (centre ? SCORE.ringCentreBonus : 0);
  state.score += gained;
  sound.ring(centre);
  particles.burst(ring.x, ring.y, ring.z, centre ? 42 : 26,
    centre ? '#ffd34d' : '#7dffb0', 30);
  state.ringIndex++;
  state.prevRingSide = 0;
  if (state.ringIndex >= state.rings.length) {
    state.phase = 'landing';
    say('ALL RINGS CLEAR', 'Now land on runway 09 — follow the approach lights', 3.6);
  } else {
    say(centre ? `BULLSEYE +${gained}` : `RING CLEAR +${gained}`,
      `${state.rings.length - state.ringIndex} to go`, 2.2);
  }
}

function handleTouchdown(touch) {
  if (state.phase !== 'landing') {
    if (touch.onRunway) say('TOO SOON', 'The rings come first — tower is not impressed', 2.6);
    return;
  }
  sound.touchdown(touch.soft);
  if (!touch.onRunway) {
    say('FIELD LANDING', 'Down safe, but the sortie needs the runway — take off and try again', 3.4);
    return;
  }
  if (!touch.aligned) {
    say('ACROSS THE STRIP', 'Line up with the centreline (heading 090) and go around', 3.2);
    return;
  }
  // Wait until the rollout slows, then judge the whole sortie.
  state.endTimer = 0;
  state.touchdown = touch;
}

function finishLanding() {
  const touch = state.touchdown;
  const lines = [
    [`Rings (${state.rings.length}, ${state.centreHits} bullseyes)`,
      String(state.score)],
  ];
  let bonus = SCORE.landingBase;
  lines.push(['Landing on runway 09', `+${SCORE.landingBase}`]);
  if (touch.soft) { bonus += SCORE.softTouchdown; lines.push(['Feather-soft touchdown', `+${SCORE.softTouchdown}`]); }
  else if (touch.firm) lines.push(['Firm arrival — the gear forgives you', '+0']);
  const fuelBonus = Math.round(plane.fuel) * SCORE.fuelPerUnit;
  bonus += fuelBonus;
  lines.push([`Fuel remaining (${Math.round(plane.fuel)} units)`, `+${fuelBonus}`]);
  const underPar = Math.max(0, Math.round(state.mission.parSeconds - state.elapsed));
  if (underPar > 0) {
    bonus += underPar * SCORE.secondUnderPar;
    lines.push([`Under par by ${underPar}s`, `+${underPar * SCORE.secondUnderPar}`]);
  }
  if (plane.damage > 0) {
    bonus -= SCORE.damagePenalty;
    lines.push(['Airframe damage', `-${SCORE.damagePenalty}`]);
  }
  state.score += bonus;
  sound.victory();
  particles.burst(plane.x, plane.y + 14, plane.z, 70, '#ffd34d', 34);
  particles.burst(plane.x, plane.y + 20, plane.z, 50, '#7dffb0', 28);
  endSortie(true, 'HOME BEFORE DARK',
    touch.soft
      ? 'Wheels kiss the asphalt, the village lights come on, and the Kutilang-9 rolls out into the sunset. Textbook.'
      : 'A solid arrival on runway 09 with the last of the light. The tower logs it, the village applauds.',
    lines);
}

function crashSortie(kind) {
  sound.crash();
  particles.burst(plane.x, plane.y + 4, plane.z, 60, '#ff8a5a', 36);
  particles.burst(plane.x, plane.y + 8, plane.z, 40, '#5a5a5a', 22);
  const lines = [[`Rings cleared (${state.ringIndex} of ${state.rings.length})`, String(state.score)]];
  endSortie(false,
    kind === 'splash' ? 'DITCHED IN THE BAY' : 'INTO THE HILLSIDE',
    kind === 'splash'
      ? 'The Kutilang-9 settles into the warm sea and the fishing boats hurry over. Everyone is fine; the aeroplane is a reef now.'
      : 'Terrain always wins. The rescue helicopter finds you waving from the wreck, pride dented, lessons learned.',
    lines);
}

// --- per-frame update -------------------------------------------------------------
function update(dt) {
  state.time += dt;
  particles.step(dt);
  if (state.mode === 'title') {
    // Slow orbit over the main island behind the menu.
    const a = state.time * 0.045 + 2.2;
    plane.x = -500 + Math.cos(a) * 2100;
    plane.z = -300 + Math.sin(a) * 2100;
    plane.y = 560 + Math.sin(state.time * 0.3) * 40;
    plane.heading = Math.atan2(-Math.sin(a), -Math.cos(a)) + Math.PI;
    plane.pitch = 0.01;
    plane.roll = 0.34;
    plane.speed = 58;
    plane.propPhase += dt * 30;
    cam.follow(plane, dt);
    return;
  }
  if (state.mode !== 'flying') return;

  state.elapsed += dt;
  const controls = input.controls();
  const events = stepFlight(plane, controls, dt, state.mission, state.time);
  if (events.stallStart) { sound.warning(); say('STALL', 'Nose down, throttle up', 1.6); }
  if (events.touchdown) handleTouchdown(events.touchdown);
  if (events.crash) { crashSortie('crash'); return; }
  if (events.splash) { crashSortie('splash'); return; }

  checkRing();

  // Rollout finished?
  if (state.endTimer >= 0) {
    state.endTimer += dt;
    if (plane.speed < 9 || state.endTimer > 7) { state.endTimer = -1; finishLanding(); return; }
    if (!plane.onGround) state.endTimer = -1; // went around after all
  }

  state.pullUp = !plane.onGround && heightAboveGround(plane) < 85 && plane.verticalSpeed < -6;
  state.outOfBounds = Math.hypot(plane.x, plane.z) > WORLD.boundary;
  if (plane.fuel < 18 && !state.warnedFuel) {
    state.warnedFuel = true;
    sound.warning();
    say('LOW FUEL', 'Plan the landing now', 2.6);
  }
  // Exhaust + wingtip vapour.
  if (plane.throttle > 0.3 && Math.random() < 0.5) {
    particles.spawn(plane.x, plane.y - 2, plane.z,
      -Math.sin(plane.heading) * 12, -2, Math.cos(plane.heading) * 12,
      0.9, 1.8, 'rgba(232,226,216,0.55)');
  }
  if (Math.abs(plane.roll) > 0.75 && plane.speed > 55) {
    const sideX = Math.cos(plane.heading), sideZ = Math.sin(plane.heading);
    for (const s of [-1, 1]) {
      particles.spawn(plane.x + sideX * 17 * s, plane.y, plane.z + sideZ * 17 * s,
        0, -1, 0, 0.55, 1.5, 'rgba(255,255,255,0.7)');
    }
  }
  cam.follow(plane, dt);
  sound.updateFlight(plane.throttle, plane.speed, true);
}

function targetInfo() {
  let tx, ty, tz;
  if (state.phase === 'rings' && state.rings[state.ringIndex]) {
    const ring = state.rings[state.ringIndex];
    tx = ring.x; ty = ring.y; tz = ring.z;
  } else {
    tx = WORLD.runway.x - 260; ty = WORLD.runway.elevation + 30; tz = WORLD.runway.z;
  }
  const p = cam.project(tx, ty, tz);
  const distance = Math.hypot(tx - plane.x, ty - plane.y, tz - plane.z);
  if (!p) {
    // Behind the camera: point the arrow sideways by relative bearing.
    const bearing = Math.atan2(tx - plane.x, -(tz - plane.z));
    let rel = bearing - plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    return {
      screenX: canvas.width / 2 + Math.sign(rel || 1) * 400,
      screenY: canvas.height * 0.46, distance,
    };
  }
  return { screenX: p.x, screenY: p.y, distance };
}

// --- render -----------------------------------------------------------------------
function render() {
  const w = canvas.width, h = canvas.height;
  drawSky(ctx, cam, state.time);
  drawTerrain(ctx, cam, state.time);
  drawRunway(ctx, cam, state.time, state.phase === 'landing' && state.mode === 'flying');
  drawProps(ctx, cam, state.time);
  drawRings(ctx, cam, state.rings, state.ringIndex, state.time);
  drawClouds(ctx, cam, state.time);
  drawAircraftShadow(ctx, cam, plane, terrainHeight(plane.x, plane.z));
  particles.draw(ctx, cam);

  const planeSize = clamp(h * (state.mode === 'title' ? 0.34 : 0.42), 220, 430);
  drawAircraft(ctx, w / 2, h * (state.mode === 'title' ? 0.415 : 0.585), planeSize, plane,
    state.time, state.mode === 'debrief' && !state.won);

  if (state.mode === 'flying' || state.mode === 'paused') {
    drawTopHud(ctx, w, h, plane, state);
    drawChart(ctx, w, h, plane, state);
    drawCentreCues(ctx, w, h, plane, state, targetInfo());
    drawInstrumentPanel(ctx, w, h, plane, state);
  }
  if (state.mode === 'title') drawTitle(ctx, w, h, state);
  if (state.mode === 'help') drawHelp(ctx, w, h);
  if (state.mode === 'paused') drawPause(ctx, w, h);
  if (state.mode === 'debrief') drawDebrief(ctx, w, h, state);
}

// --- input wiring -------------------------------------------------------------------
const input = new Input(canvas, {
  onKey(code) {
    sound.unlock();
    if (code === 'KeyM') { state.muted = sound.toggleMute(); return; }
    if (state.mode === 'title') {
      if (code === 'Digit1') startMission(0);
      else if (code === 'Digit2') startMission(1);
      else if (code === 'Digit3') startMission(2);
      else if (code === 'Enter') startMission(0);
      else if (code === 'KeyH') { state.returnMode = 'title'; state.mode = 'help'; }
      return;
    }
    if (state.mode === 'help') {
      if (code === 'KeyH' || code === 'Escape') state.mode = state.returnMode;
      return;
    }
    if (state.mode === 'debrief') {
      if (code === 'Enter' || code === 'KeyR') startMission(MISSIONS.indexOf(state.mission));
      else if (code === 'Escape') state.mode = 'title';
      return;
    }
    if (code === 'KeyP' || code === 'Escape') {
      state.mode = state.mode === 'paused' ? 'flying' : 'paused';
      sound.updateFlight(0, 0, state.mode === 'flying');
    } else if (code === 'KeyR') startMission(MISSIONS.indexOf(state.mission));
    else if (code === 'KeyH') { state.returnMode = state.mode; state.mode = 'help'; }
    else if (code === 'KeyF') { input.flapsLatched = !input.flapsLatched; sound.click(); }
    else if (code === 'KeyT') {
      input.mouseSteer = !input.mouseSteer;
      say(input.mouseSteer ? 'MOUSE STEERING ON' : 'MOUSE STEERING OFF', '', 1.6);
    }
  },
  onClick(fx, fy) {
    sound.unlock();
    if (state.mode !== 'title') return;
    const px = fx * canvas.width, py = fy * canvas.height;
    for (const card of missionCards) {
      if (px >= card.x && px <= card.x + card.w && py >= card.y && py <= card.y + card.h) {
        sound.click();
        startMission(card.index);
        return;
      }
    }
  },
});
canvas.addEventListener('pointermove', (e) => {
  if (state.mode !== 'title') return;
  const rect = canvas.getBoundingClientRect();
  const px = (e.clientX - rect.left) / rect.width * canvas.width;
  const py = (e.clientY - rect.top) / rect.height * canvas.height;
  state.hoverCard = missionCards.findIndex((c) =>
    px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.h);
});

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  cam.resize(canvas.width, canvas.height);
}
window.addEventListener('resize', resize);
resize();

// --- deterministic screenshot poses ---------------------------------------------------
function poseShot(name) {
  state.time = 14.25;
  if (name === 'title') {
    state.mode = 'title';
    state.time = 30;
    update(0.001);
    return;
  }
  startMission(0);
  state.mode = 'flying';
  if (name === 'cover') {
    // Chase view west into the sunset over Pulau Pinus: gold ring looming
    // ahead above the nose, coast and sea below, instruments lit. The
    // aircraft sits below-left of the ring axis so neither hides the other.
    state.ringIndex = 2;
    state.rings.forEach((r, i) => { r.passed = i < 2; });
    state.score = 1500; state.elapsed = 74; state.centreHits = 1;
    const ring = state.rings[2];
    const sideX = Math.cos(ring.facing), sideZ = Math.sin(ring.facing);
    plane.x = ring.x - Math.sin(ring.facing) * 360 - sideX * 55;
    plane.z = ring.z + Math.cos(ring.facing) * 360 - sideZ * 55;
    plane.y = ring.y - 52;
    plane.heading = ring.facing + 0.06;
    plane.pitch = 0.07; plane.roll = 0.2;
    plane.speed = 61; plane.throttle = 0.72; plane.fuel = 82;
    plane.verticalSpeed = 2.4;
    say('RING 3 AHEAD', 'Thread the gold ring — centre scores a bonus', 99);
  } else if (name === 'rings') {
    // Banking through the southbound leg over the Nelayan coast, next ring
    // framed above the wing, vapour trailing.
    state.ringIndex = 4;
    state.rings.forEach((r, i) => { r.passed = i < 4; });
    state.score = 3000; state.elapsed = 121; state.centreHits = 2;
    const ring = state.rings[4];
    const sideX = Math.cos(ring.facing), sideZ = Math.sin(ring.facing);
    plane.x = ring.x - Math.sin(ring.facing) * 330 + sideX * 70;
    plane.z = ring.z + Math.cos(ring.facing) * 330 + sideZ * 70;
    plane.y = ring.y - 38;
    plane.heading = ring.facing - 0.08;
    plane.pitch = 0.05; plane.roll = 0.52;
    plane.speed = 68; plane.throttle = 0.8; plane.fuel = 61;
    plane.verticalSpeed = 3.8;
    say('RING CLEAR +750', '4 to go', 99);
  } else if (name === 'landing') {
    // Final for runway 09, offset south of the centreline so the strip,
    // approach lights and village read beside the fuselage. Flaps down.
    state.phase = 'landing';
    state.ringIndex = state.rings.length;
    state.rings.forEach((r) => { r.passed = true; });
    state.score = 4750; state.elapsed = 188;
    plane.x = WORLD.runway.x - 1240;
    plane.z = WORLD.runway.z + 340;
    plane.y = WORLD.runway.elevation + 168;
    plane.heading = Math.PI / 2 + 0.34;   // base leg, turning onto final
    plane.pitch = -0.04; plane.roll = -0.3;
    plane.speed = 38; plane.throttle = 0.34; plane.fuel = 41;
    plane.flaps = true; input.flapsLatched = true;
    plane.verticalSpeed = -3.1;
    say('FINAL — RUNWAY 09', 'Flaps down, 74 knots, approach lights in sight', 99);
  }
  plane.propPhase = 0.7;
  cam.follow(plane, 0, true);
  // A few exhaust puffs so the still frame feels alive.
  for (let i = 0; i < 7; i++) {
    particles.spawn(plane.x - Math.sin(plane.heading) * i * 9, plane.y - 2 - i,
      plane.z + Math.cos(plane.heading) * i * 9, 0, -1, 0, 1.4, 2 + i * 0.4,
      'rgba(232,226,216,0.5)');
  }
}

if (shot) {
  poseShot(shot);
  render();
  // Keep re-rendering the frozen pose so headless capture always sees it.
  setInterval(render, 250);
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
