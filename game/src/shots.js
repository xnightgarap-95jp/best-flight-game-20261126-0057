// The screenshot scenes behind ?shot=cover|rings|landing|title. Each one plays the
// real rules forward from a fixed start with a simple autopilot (steer at the
// objective, hold speed, keep the wings level on approach), so the frame is what
// a short flight really looks like — and the same seed always gives the same
// frame. The live game never uses this file's autopilot.
import { degreesToRadians, wrapAngle, clamp } from './config.js';
import { createFlightState, stepFlight } from './flight.js';
import { createSortie, stepSortie } from './missions.js';
import { WORLD } from './config.js';

const STEP = 1 / 60;

/**
 * Aim point `lateral` metres to the side of a target, so the target itself ends
 * up off the aircraft's nose in the frame instead of hidden behind it.
 */
function offsetAimPoint(target, from, lateral) {
  const dx = target.x - from.x;
  const dz = target.z - from.z;
  const length = Math.hypot(dx, dz) || 1;
  return {
    x: target.x + (-dz / length) * lateral,
    y: target.y,
    z: target.z + (dx / length) * lateral,
  };
}

function autopilotTo(state, targetX, targetY, targetZ, targetSpeed) {
  const dx = targetX - state.x;
  const dz = targetZ - state.z;
  const desiredHeading = Math.atan2(dx, -dz);
  const headingError = wrapAngle(desiredHeading - state.heading);
  const desiredAltitude = targetY;
  const altitudeError = desiredAltitude - state.y;
  const input = {
    pitch: clamp(altitudeError / 60, -1, 1) * 0.8,
    roll: clamp(headingError * 1.6, -1, 1),
    throttleDelta: state.speed < targetSpeed ? 1 : -1,
  };
  if (state.speed < 34 && !state.airborne) input.pitch = 0.7;
  return input;
}

function flyFor(state, sortie, seconds, steer) {
  for (let index = 0; index < seconds / STEP; index += 1) {
    const input = steer(state);
    const drop = false;
    const events = stepFlight(state, input, STEP);
    stepSortie(sortie, state, drop);
    if (state.crashed) break;
  }
}

/** Place the aircraft at a fixed spot, already flying, for a staged scene. */
function placeFlying(state, x, y, z, headingDegrees, speed) {
  state.x = x;
  state.y = y;
  state.z = z;
  state.heading = degreesToRadians(headingDegrees);
  state.pitch = 0;
  state.roll = 0;
  state.speed = speed;
  state.throttle = 0.62;
  state.airborne = true;
  state.gearDown = false;
}

/**
 * Set the world to the named scene and return the screen to draw over it.
 * Unknown names stage the cover scene.
 */
export function stageShot(name) {
  const state = createFlightState();
  const sortie = createSortie(1);
  if (name === 'rings') {
    // Mid-course over the bay: ring 3 ahead and to the right of the nose,
    // mountains behind it, the coast below.
    placeFlying(state, -1150, 195, 150, 235, 62);
    sortie.ringIndex = 2;
    sortie.rings[0].passed = true;
    sortie.rings[1].passed = true;
    sortie.score = 500;
    const aim = offsetAimPoint({ x: -1350, y: 200, z: -350 }, { x: -1150, z: 150 }, 220);
    flyFor(state, sortie, 5, (current) => autopilotTo(current, aim.x, aim.y, aim.z, 62));
    return { state, sortie, screen: 'play' };
  }
  if (name === 'landing') {
    // Final approach to runway 27: gear down, on the glidepath, threshold ahead.
    // Low and close, and south of the centreline, so the runway strip shows
    // clear of the fuselage instead of hiding directly behind it. The glide
    // stays above the hills east of the strip, so the sortie stays clean.
    placeFlying(state, 1250, 70, 970, 270, 48);
    state.gearDown = true;
    state.throttle = 0.34;
    sortie.stage = 'landing';
    sortie.ringIndex = sortie.rings.length;
    sortie.rings.forEach((ring) => {
      ring.passed = true;
    });
    sortie.dropped = true;
    sortie.dropDistance = 38;
    sortie.score = 1650;
    flyFor(state, sortie, 3, (current) => {
      const input = autopilotTo(current, 900, 26, 915, 48);
      input.pitch = clamp((26 - current.y) / 120, -1, 0.3);
      return input;
    });
    return { state, sortie, screen: 'play' };
  }
  if (name === 'title') {
    // A slow scenic cruise above the bay, for the title card.
    placeFlying(state, -700, 320, -200, 130, 55);
    flyFor(state, sortie, 4, (current) => autopilotTo(current, -300, 320, -900, 55));
    return { state, sortie, screen: 'title' };
  }
  // Cover: climbing out over the city toward ring 1, the runway and the
  // harbour town ahead below, the next ring ahead to the right of the nose.
  placeFlying(state, 500, 230, -200, 210, 64);
  sortie.ringIndex = 0;
  sortie.score = 0;
  const aim = offsetAimPoint({ x: -300, y: 150, z: 650 }, { x: 500, z: -200 }, 220);
  flyFor(state, sortie, 6, (current) => autopilotTo(current, aim.x, aim.y, aim.z, 64));
  return { state, sortie, screen: 'play' };
}
