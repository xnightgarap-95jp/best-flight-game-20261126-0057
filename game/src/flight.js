// The flight model: one small arcade sim. Speed chases the throttle, pitch trades
// speed for altitude, roll turns the nose, and slow flight stalls. Everything is
// stepped at a fixed dt so a replayed input stream gives the same flight.
import { PLANE, WORLD, clamp, degreesToRadians, wrapAngle } from './config.js';
import { heightAt, onRunway } from './terrain.js';

export const TAKEOFF = {
  x: 850,
  y: WORLD.runway.ground + 0.4,
  z: WORLD.runway.z,
  heading: degreesToRadians(WORLD.runway.headingDegrees),
  speed: 0,
};

export function createFlightState() {
  return {
    x: TAKEOFF.x,
    y: TAKEOFF.y,
    z: TAKEOFF.z,
    heading: TAKEOFF.heading,
    pitch: 0,
    roll: 0,
    speed: TAKEOFF.speed,
    throttle: 0,
    gearDown: true,
    fuel: PLANE.fuelCapacity,
    damage: 0,
    airborne: false,
    stalled: false,
    verticalSpeed: 0,
    crashed: false,
    crashReason: '',
    landed: false,
    time: 0,
  };
}

function approach(value, target, rate, dt) {
  const delta = target - value;
  const step = clamp(delta, -rate * dt, rate * dt);
  return value + step;
}

/**
 * Step the aircraft one fixed tick. `input` carries pitch (-1..1, + is nose up),
 * roll (-1..1, + is bank right), throttleDelta (-1..1) and booleans for the
 * discrete keys. Returns a list of event names for this tick.
 */
export function stepFlight(state, input, dt) {
  const events = [];
  state.time += dt;
  if (state.crashed) return events;

  state.throttle = clamp(state.throttle + input.throttleDelta * dt * 0.8, 0, 1);
  if (state.fuel <= 0) state.throttle = Math.min(state.throttle, 0.15);

  const targetSpeed = 20 + state.throttle * (PLANE.maxSpeed - 20);
  const speedRate = state.airborne ? 6 : 14;
  state.speed = approach(state.speed, targetSpeed, speedRate, dt);
  state.stalled = state.airborne && state.speed < PLANE.stallSpeed;

  const pitchTarget = input.pitch * degreesToRadians(PLANE.maxPitchDegrees);
  const pitchRate = state.stalled ? 0.4 : 1.4;
  state.pitch = approach(state.pitch, state.stalled ? -0.12 : pitchTarget, pitchRate, dt);
  const rollTarget = input.roll * degreesToRadians(PLANE.maxRollDegrees);
  state.roll = approach(state.roll, rollTarget, 2.2, dt);

  const turnRate = state.roll * PLANE.turnAuthority * clamp(state.speed / PLANE.cruiseSpeed, 0.25, 1.4);
  state.heading = wrapAngle(state.heading + turnRate * dt);

  const forwardX = Math.sin(state.heading) * Math.cos(state.pitch);
  const forwardY = Math.sin(state.pitch);
  const forwardZ = -Math.cos(state.heading) * Math.cos(state.pitch);
  state.x += forwardX * state.speed * dt;
  state.z += forwardZ * state.speed * dt;
  state.verticalSpeed = forwardY * state.speed;
  state.y += state.verticalSpeed * dt;

  const ground = heightAt(state.x, state.z);
  const wasAirborne = state.airborne;
  if (!state.airborne && state.speed >= PLANE.rotateSpeed && state.pitch > 0.03) {
    state.airborne = true;
    events.push('takeoff');
  }
  if (wasAirborne && state.airborne && state.y <= ground + 0.6) {
    state.y = ground + 0.6;
    const sink = -state.verticalSpeed;
    const onStrip = onRunway(state.x, state.z);
    const gentle = sink < 6 && Math.abs(state.roll) < degreesToRadians(15) && state.speed < 62;
    if (onStrip && gentle && state.gearDown) {
      state.airborne = false;
      state.landed = true;
      state.pitch = 0;
      state.roll = 0;
      if (sink > 3.2) {
        state.damage = clamp(state.damage + (sink - 3.2) * 9, 0, 100);
        events.push('hard-landing');
      } else {
        events.push('touchdown');
      }
      if (state.fuel < PLANE.fuelCapacity) {
        state.fuel = PLANE.fuelCapacity;
        events.push('refuelled');
      }
    } else if (onStrip && gentle && !state.gearDown) {
      state.crashed = true;
      state.crashReason = 'Belly landing — gear was up on the runway.';
      events.push('crash');
    } else if (sink > 8 || state.speed > 70) {
      state.crashed = true;
      state.crashReason = ground <= 0.5 ? 'Ditched in the sea.' : 'Flew into the ground.';
      events.push('crash');
    } else {
      state.airborne = false;
      state.landed = true;
      state.damage = clamp(state.damage + sink * 6, 0, 100);
      events.push('rough-landing');
    }
  }
  if (!state.airborne && !state.crashed) {
    // Rolling on the ground: stay glued to the terrain, never float above it.
    state.y = heightAt(state.x, state.z) + 0.6;
    state.verticalSpeed = 0;
  }
  if (wasAirborne && !state.airborne && !state.crashed) {
    // Rolling on the ground again: bleed speed fast unless throttling up.
    state.speed = approach(state.speed, state.throttle > 0.5 ? targetSpeed : 0, 10, dt);
  }
  if (state.airborne && state.fuel > 0) {
    state.fuel = Math.max(0, state.fuel - (PLANE.fuelBurnIdle + state.throttle * PLANE.fuelBurnFull) * dt);
    if (state.fuel === 0) events.push('fuel-empty');
  }
  if (state.damage >= 100) {
    state.crashed = true;
    state.crashReason = 'Airframe damage reached 100%.';
    events.push('crash');
  }
  if (state.y > 900) {
    state.y = 900;
    state.pitch = Math.min(state.pitch, 0);
  }
  return events;
}

/** Unit forward vector of the aircraft, for the camera and the HUD. */
export function forwardVector(state) {
  return {
    x: Math.sin(state.heading) * Math.cos(state.pitch),
    y: Math.sin(state.pitch),
    z: -Math.cos(state.heading) * Math.cos(state.pitch),
  };
}
