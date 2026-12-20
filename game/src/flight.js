// Arcade flight model for the Kutilang-9: throttle, pitch, banked turns,
// rudder, flaps, stall, wind, fuel, ground handling and touchdown judging.
// Deliberately forgiving — it should feel like flying, not like an exam.

import { AIRCRAFT, WORLD, clamp, lerp, wrapAngle } from './config.js';
import { terrainHeight, onRunway, runwayFrame } from './world.js';

export function newAircraft() {
  return {
    x: WORLD.runway.x - 1400, y: 330, z: WORLD.runway.z - 60,
    heading: Math.PI / 2,          // east, lined up with the island shelf
    pitch: 0.02, roll: 0, yawRate: 0,
    speed: 54, throttle: AIRCRAFT.cruiseThrottle,
    verticalSpeed: 0, fuel: 100, damage: 0,
    flaps: false, braking: false, onGround: false,
    stalled: false, gForce: 1, propPhase: 0,
    windX: 0, windZ: 0, gustPhase: 0,
  };
}

export function forwardVector(plane) {
  const cp = Math.cos(plane.pitch);
  return {
    x: Math.sin(plane.heading) * cp,
    y: Math.sin(plane.pitch),
    z: -Math.cos(plane.heading) * cp,
  };
}

/**
 * Advance the aircraft by dt seconds.
 * controls: { pitchCmd -1..1 (nose up +), rollCmd -1..1 (bank right +),
 *             rudder -1..1, throttleDelta, flaps, braking }
 * Returns events: { touchdown, crash, splash, stallStart } for the caller.
 */
export function stepFlight(plane, controls, dt, mission, time) {
  const events = {};
  const wasStalled = plane.stalled;

  // Throttle and engine.
  plane.throttle = clamp(plane.throttle + controls.throttleDelta * dt, 0, 1);
  if (plane.fuel <= 0) plane.throttle = Math.max(0, plane.throttle - dt * 0.4);
  plane.fuel = Math.max(0, plane.fuel - AIRCRAFT.fuelBurn * plane.throttle * dt);
  plane.flaps = controls.flaps;
  plane.braking = controls.braking;

  // Attitude chases the commanded attitude; authority fades at low speed.
  const authority = clamp(plane.speed / 42, 0.35, 1);
  const pitchTarget = controls.pitchCmd * AIRCRAFT.maxPitch;
  const rollTarget = controls.rollCmd * AIRCRAFT.maxRoll;
  plane.pitch += clamp(pitchTarget - plane.pitch,
    -AIRCRAFT.pitchRate * authority * dt, AIRCRAFT.pitchRate * authority * dt);
  plane.roll += clamp(rollTarget - plane.roll,
    -AIRCRAFT.rollRate * authority * dt, AIRCRAFT.rollRate * authority * dt);

  // Stall: slow + nose high = the nose drops and the wing shudders.
  plane.stalled = plane.speed < AIRCRAFT.stallSpeed + (plane.flaps ? -4 : 0) && !plane.onGround;
  if (plane.stalled) {
    plane.pitch = Math.max(-0.42, plane.pitch - dt * 0.9);
    if (!wasStalled) events.stallStart = true;
  }

  // Banked turn plus rudder; turns tighten with bank, ease with speed.
  const turnRate = Math.tan(plane.roll) * AIRCRAFT.turnGain * clamp(52 / Math.max(plane.speed, 20), 0.55, 1.5);
  plane.yawRate = turnRate + controls.rudder * 0.22 * authority;
  plane.heading = wrapAngle(plane.heading + plane.yawRate * dt);
  plane.gForce = 1 / Math.max(0.35, Math.cos(plane.roll));

  // Speed: engine pulls toward a throttle target, gravity trades height for
  // speed, flaps and the brake scrub it off.
  let targetSpeed = 18 + plane.throttle * (AIRCRAFT.maxSpeed - 18);
  if (plane.flaps) targetSpeed -= AIRCRAFT.flapDrag;
  if (plane.braking) targetSpeed -= AIRCRAFT.brakeDrag;
  if (plane.fuel <= 0) targetSpeed = Math.min(targetSpeed, 30);
  const accel = (targetSpeed - plane.speed) * 0.32 - Math.sin(plane.pitch) * 9.4;
  plane.speed = clamp(plane.speed + accel * dt, 0, 118);

  // Wind: steady crosswind plus slow gusts on the harder sorties.
  plane.gustPhase += dt;
  const gust = mission.wind * (0.6 + 0.4 * Math.sin(plane.gustPhase * 0.7 + Math.sin(plane.gustPhase * 0.23) * 2));
  plane.windX = gust * 0.8;
  plane.windZ = gust * 0.45;

  const fwd = forwardVector(plane);
  const sink = plane.stalled ? -9 : 0;
  const prevY = plane.y;
  plane.x += (fwd.x * plane.speed + plane.windX) * dt;
  plane.z += (fwd.z * plane.speed + plane.windZ) * dt;
  plane.y += (fwd.y * plane.speed + sink) * dt;
  plane.verticalSpeed = dt > 0 ? (plane.y - prevY) / dt : 0;
  plane.propPhase += dt * (6 + plane.throttle * 46);

  // Soft ceiling: the little engine simply runs out of climb.
  if (plane.y > WORLD.ceiling) plane.y = WORLD.ceiling;

  // Ground contact.
  const ground = terrainHeight(plane.x, plane.z);
  const gearHeight = 3.2;
  if (plane.y <= ground + gearHeight) {
    const overRunway = onRunway(plane.x, plane.z, 6);
    const sinkRate = -plane.verticalSpeed;
    if (ground <= 1 && !overRunway) {
      events.splash = true;                       // ditched in the sea
      plane.y = Math.max(1.5, ground + gearHeight);
    } else if (overRunway || (ground > 1 && sinkRate < 2.2 && plane.speed < 34 && Math.abs(plane.roll) < 0.2)) {
      // A landing (or a gentle field arrival). Judge it once, on first touch.
      if (!plane.onGround) {
        const frame = runwayFrame(plane.x, plane.z);
        const aligned = Math.abs(wrapAngle(plane.heading - Math.PI / 2)) < 0.35 ||
                        Math.abs(wrapAngle(plane.heading + Math.PI / 2)) < 0.35;
        events.touchdown = {
          onRunway: overRunway, aligned, sinkRate,
          speed: plane.speed, centreline: Math.abs(frame.across),
          soft: sinkRate < 2.4, firm: sinkRate >= 2.4 && sinkRate < 4.6,
        };
        if (sinkRate >= 4.6) plane.damage += 45;
        else if (sinkRate >= 3.2) plane.damage += 14;
      }
      plane.onGround = true;
      plane.y = ground + gearHeight;
      plane.pitch = lerp(plane.pitch, 0.01, dt * 6);
      plane.roll = lerp(plane.roll, 0, dt * 6);
      // Rolling: throttle can take off again, brake stops you.
      const rollingTarget = plane.braking ? 0 : plane.throttle * 58;
      plane.speed = lerp(plane.speed, rollingTarget, dt * (plane.braking ? 0.9 : 0.35));
      if (plane.speed > 40 && controls.pitchCmd > 0.25) plane.onGround = false; // rotate
    } else {
      events.crash = { sinkRate, speed: plane.speed, ground };
      plane.y = ground + gearHeight;
    }
  } else if (plane.y > ground + gearHeight + 2) {
    plane.onGround = false;
  }

  return events;
}

/** Height above the terrain directly below, for the PULL UP warning. */
export function heightAboveGround(plane) {
  return plane.y - Math.max(0, terrainHeight(plane.x, plane.z));
}
