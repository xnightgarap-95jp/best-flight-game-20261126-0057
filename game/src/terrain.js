// The island of Harbour Run: one seeded heightfield, a flattened city, a flattened
// runway strip, a cargo field, the ring course and the clouds above it.
// Everything here is a pure function of WORLD.seed, so the world never drifts
// between runs or between the live game and a screenshot scene.
import { WORLD, RINGS, clamp, lerp, smoothstep } from './config.js';
import { fbm2, mulberry32 } from './random.js';

const SEED = WORLD.seed;

/** Ground height in metres at world (x, z). Sea floor sits below the water line. */
export function heightAt(x, z) {
  const distance = Math.hypot(x, z);
  const island = smoothstep(WORLD.islandRadius, 1250, distance);
  if (island <= 0) return -2;
  const hills = 14 + 55 * fbm2(SEED + 7, x * 0.0012, z * 0.0012, 4);
  const westRidge = 95 * Math.max(0, fbm2(SEED + 31, x * 0.0009, z * 0.0009, 3) - 0.35) * smoothstep(-400, -1400, x);
  let height = island * (hills + westRidge);
  const cityDistance = Math.hypot(x - WORLD.city.x, z - WORLD.city.z);
  height = lerp(height, WORLD.runway.ground, smoothstep(520, 380, cityDistance));
  height = lerp(height, WORLD.runway.ground, runwayMask(x, z));
  const fieldDistance = Math.hypot(x - WORLD.dropZone.x, z - WORLD.dropZone.z);
  height = lerp(height, WORLD.dropZone.ground, smoothstep(150, 95, fieldDistance));
  return height;
}

/** 1 inside the runway strip (with a soft edge), 0 outside it. */
export function runwayMask(x, z) {
  const along = smoothstep(WORLD.runway.x0 - 40, WORLD.runway.x0 + 20, x) * (1 - smoothstep(WORLD.runway.x1 - 20, WORLD.runway.x1 + 40, x));
  // A reversed smoothstep is itself a falling ramp: 1 inside the strip, 0
  // past the soft edge — no extra "1 -" on top of it.
  const across = smoothstep(WORLD.runway.halfWidth + 26, WORLD.runway.halfWidth + 6, Math.abs(z - WORLD.runway.z));
  return clamp(along * across, 0, 1);
}

/** True when (x, z) is on the paved runway surface. */
export function onRunway(x, z) {
  return (
    x >= WORLD.runway.x0 &&
    x <= WORLD.runway.x1 &&
    Math.abs(z - WORLD.runway.z) <= WORLD.runway.halfWidth
  );
}

/** Terrain kind at a point, for colouring the ground. */
export function groundKind(x, z) {
  const height = heightAt(x, z);
  if (height <= 0.4) return 'water';
  if (height < 2.6) return 'sand';
  const cityDistance = Math.hypot(x - WORLD.city.x, z - WORLD.city.z);
  if (cityDistance < WORLD.city.radius) return 'city';
  if (height > 96) return 'snow';
  if (height > 48) return 'rock';
  const forest = fbm2(SEED + 53, x * 0.004, z * 0.004, 3);
  return forest > 0.62 ? 'forest' : 'grass';
}

function buildCity() {
  const random = mulberry32(SEED + 900);
  const buildings = [];
  for (let attempt = 0; attempt < 420 && buildings.length < 74; attempt += 1) {
    const angle = random() * Math.PI * 2;
    const radius = 60 + Math.sqrt(random()) * (WORLD.city.radius - 60);
    const x = WORLD.city.x + Math.cos(angle) * radius;
    const z = WORLD.city.z + Math.sin(angle) * radius;
    if (onRunway(x, z)) continue;
    // Leave street gaps on a loose grid so the city reads as blocks, not noise.
    const gx = ((x - WORLD.city.x) % 96 + 96) % 96;
    const gz = ((z - WORLD.city.z) % 96 + 96) % 96;
    if (gx < 20 || gz < 20) continue;
    const nearCentre = Math.hypot(x - WORLD.city.x, z - WORLD.city.z) < 170;
    const height = nearCentre ? 26 + random() * 26 : 10 + random() * 16;
    const width = 18 + random() * 16;
    const depth = 18 + random() * 16;
    buildings.push({ x, z, width, depth, height, shade: 0.82 + random() * 0.3 });
  }
  return buildings;
}

function buildClouds() {
  const random = mulberry32(SEED + 4242);
  const clouds = [];
  for (let index = 0; index < 16; index += 1) {
    const angle = random() * Math.PI * 2;
    const radius = 300 + random() * 2400;
    clouds.push({
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      y: 260 + random() * 120,
      scale: 90 + random() * 160,
      puffs: 3 + Math.floor(random() * 3),
      seed: Math.floor(random() * 100000),
    });
  }
  return clouds;
}

export const BUILDINGS = buildCity();
export const CLOUDS = buildClouds();

/** The ring course, each ring facing along the leg that leads into it. */
export function ringCourse() {
  return RINGS.map((ring, index) => {
    const previous = index === 0 ? { x: 850, y: 6, z: 900 } : RINGS[index - 1];
    const dx = ring.x - previous.x;
    const dy = ring.y - previous.y;
    const dz = ring.z - previous.z;
    const length = Math.hypot(dx, dy, dz) || 1;
    return { ...ring, faceX: dx / length, faceY: dy / length, faceZ: dz / length };
  });
}
