// Shared constants for Sky Courier: Harbour Run.
// One place for every number the flight model, the world and the HUD agree on,
// so a tweak here moves the whole game together.
export const VIEW = { width: 1280, height: 720, fovDegrees: 70 };

export const WORLD = {
  seed: 20261126,
  islandRadius: 1950,
  waterLevel: 0,
  runway: { x0: 300, x1: 900, z: 900, halfWidth: 15, ground: 6, headingDegrees: 270 },
  city: { x: 600, z: 400, radius: 460 },
  dropZone: { x: -600, z: -500, radius: 45, ground: 8 },
};

export const PLANE = {
  maxSpeed: 96,
  cruiseSpeed: 58,
  stallSpeed: 30,
  rotateSpeed: 34,
  maxPitchDegrees: 26,
  maxRollDegrees: 62,
  turnAuthority: 1.05,
  fuelCapacity: 100,
  fuelBurnIdle: 0.08,
  fuelBurnFull: 0.35,
  cameraDistance: 15,
  cameraHeight: 4.5,
};

export const MISSIONS = {
  ringRadius: 24,
  ringScore: 250,
  dropScore: 400,
  landingScore: 500,
  sortieBonus: 1000,
  maxLandingSink: 6,
  maxLandingRollDegrees: 15,
};

export const RINGS = [
  { x: -300, y: 150, z: 650 },
  { x: -950, y: 175, z: 250 },
  { x: -1350, y: 200, z: -350 },
  { x: -850, y: 180, z: -950 },
  { x: -150, y: 160, z: -1250 },
];

export const PALETTE = {
  skyTop: '#2f6fb4',
  skyMid: '#7fb2dd',
  skyHorizon: '#cfe4ef',
  seaFar: '#2e6f9e',
  seaNear: '#3f8fbf',
  sand: '#d9c08a',
  grass: '#5d9b4a',
  grassDark: '#4a7f3c',
  forest: '#3a6b32',
  rock: '#8a7d6d',
  snow: '#eef2f4',
  cityGround: '#9aa38f',
  asphalt: '#3a3f46',
  runwayLine: '#f2f2e8',
  buildingTop: '#b9c0c7',
  buildingSide: '#7e8894',
  buildingGlass: '#4d6f8e',
  ring: '#ff8c1a',
  ringGlow: 'rgba(255,140,26,0.35)',
  hudInk: '#eaf6ff',
  hudDim: '#9fc3d8',
  hudAmber: '#ffc23d',
  hudRed: '#ff5a4e',
  hudGreen: '#7be495',
};

export function degreesToRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Smoothstep edge: 0 at `from`, 1 at `to`, eased between. */
export function smoothstep(from, to, value) {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Wrap an angle in radians to (-PI, PI]. */
export function wrapAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}
