// Missions: one sortie is three jobs in order — fly the ring course over the bay,
// drop the cargo crate on the marked field, then bring her home to runway 27.
// Each job pays score; finishing all three pays the sortie bonus and starts a
// harder sortie. This file owns the sortie state and nothing else.
import { MISSIONS, WORLD } from './config.js';
import { ringCourse, onRunway } from './terrain.js';

export const MISSION_KINDS = ['rings', 'drop', 'landing'];

export function createSortie(sortieNumber) {
  return {
    number: sortieNumber,
    rings: ringCourse().map((ring) => ({ ...ring, passed: false })),
    ringIndex: 0,
    dropped: false,
    dropDistance: null,
    landed: false,
    stage: 'rings',
    score: 0,
    message: '',
    messageUntil: 0,
  };
}

function ringDistanceSquared(state, ring) {
  const dx = state.x - ring.x;
  const dy = state.y - ring.y;
  const dz = state.z - ring.z;
  return dx * dx + dy * dy + dz * dz;
}

/** Distance from the aircraft to the current objective, for the HUD. */
export function objectiveDistance(state, sortie) {
  if (sortie.stage === 'rings') {
    const ring = sortie.rings[sortie.ringIndex];
    return ring ? Math.hypot(state.x - ring.x, state.y - ring.y, state.z - ring.z) : 0;
  }
  if (sortie.stage === 'drop') {
    return Math.hypot(state.x - WORLD.dropZone.x, state.z - WORLD.dropZone.z);
  }
  return Math.hypot(state.x - 900, state.z - WORLD.runway.z);
}

function announce(sortie, text, now) {
  sortie.message = text;
  sortie.messageUntil = now + 3.2;
}

/**
 * Advance the sortie one tick. `dropPressed` is true on the tick the player
 * releases the crate. Returns event names for this tick.
 */
export function stepSortie(sortie, state, dropPressed) {
  const events = [];
  if (sortie.stage === 'rings') {
    const ring = sortie.rings[sortie.ringIndex];
    if (ring && ringDistanceSquared(state, ring) < MISSIONS.ringRadius * MISSIONS.ringRadius) {
      ring.passed = true;
      sortie.score += MISSIONS.ringScore;
      sortie.ringIndex += 1;
      events.push('ring');
      if (sortie.ringIndex >= sortie.rings.length) {
        sortie.stage = 'drop';
        announce(sortie, 'Ring course clear! Drop the crate on the yellow field.', state.time);
        events.push('stage-drop');
      } else {
        announce(sortie, `Ring ${sortie.ringIndex} of ${sortie.rings.length} — next ring ahead.`, state.time);
      }
    }
  } else if (sortie.stage === 'drop') {
    if (dropPressed && state.airborne) {
      const distance = Math.hypot(state.x - WORLD.dropZone.x, state.z - WORLD.dropZone.z);
      sortie.dropped = true;
      sortie.dropDistance = distance;
      const accuracy = Math.max(0, 1 - distance / 260);
      const points = Math.round(MISSIONS.dropScore * (0.4 + 0.6 * accuracy));
      sortie.score += points;
      sortie.stage = 'landing';
      announce(
        sortie,
        distance < 60
          ? `Crate on target! +${points} — now land on runway 27.`
          : `Crate dropped ${Math.round(distance)} m off target. +${points} — now land on runway 27.`,
        state.time,
      );
      events.push('drop');
      events.push('stage-landing');
    } else if (dropPressed) {
      announce(sortie, 'You must be airborne to drop the crate.', state.time);
    }
  } else if (sortie.stage === 'landing') {
    if (state.landed && !state.crashed && onRunway(state.x, state.z)) {
      sortie.landed = true;
      sortie.score += MISSIONS.landingScore;
      sortie.stage = 'done';
      announce(sortie, `Landed on runway 27! +${MISSIONS.landingScore} — sortie complete.`, state.time);
      events.push('landed');
      events.push('sortie-done');
    }
  }
  return events;
}

/** Human label for the current stage, shown on the HUD. */
export function stageLabel(sortie) {
  if (sortie.stage === 'rings') return `RING RUN ${sortie.ringIndex + 1}/${sortie.rings.length}`;
  if (sortie.stage === 'drop') return 'CARGO DROP';
  if (sortie.stage === 'landing') return 'LAND RUNWAY 27';
  return 'SORTIE COMPLETE';
}
