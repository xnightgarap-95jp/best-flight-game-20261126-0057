// Sky Courier: Harbour Run — the game loop. Owns the screens (title, flying,
// paused, ended), the fixed-step simulation, the camera and the canvas sizing,
// and wires the flight model, the sortie, the renderer, the HUD and the sound
// together. Nothing here knows how a wing is drawn or how a ring is scored.
import { VIEW } from './config.js';
import { createFlightState, stepFlight } from './flight.js';
import { createSortie, stepSortie, MISSION_KINDS } from './missions.js';
import { createCamera, updateCamera, drawWorld } from './render.js';
import { drawHud, drawTitleScreen, drawPauseScreen, drawEndScreen } from './hud.js';
import { createInput, attachInput, readFlightInput, consumeDrop, consumeGear } from './input.js';
import { createEngineSound, startEngineSound, updateEngineSound, toggleEngineSound } from './audio.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const bestScore = Number(window.localStorage?.getItem('sky-courier-best') ?? 0) || 0;

let state;
let sortie;
let camera;
let screen;
let paused = false;
let muted = false;
const input = createInput();
const sound = createEngineSound();
let lastTime = 0;
let accumulator = 0;

function resizeCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}

function resetGame(sortieNumber) {
  state = createFlightState();
  sortie = createSortie(sortieNumber);
  camera = createCamera();
  screen = 'title';
  paused = false;
}

function announceStatus() {
  if (!statusLine) return;
  const stage = sortie.stage === 'rings' ? 'ring run' : sortie.stage === 'drop' ? 'cargo drop' : 'landing';
  statusLine.textContent =
    `Sky Courier. Altitude ${Math.round(state.y * 3.28)} feet, speed ${Math.round(state.speed * 1.94)} knots, ` +
    `heading ${Math.round(((state.heading * 180) / Math.PI % 360 + 360) % 360)} degrees, ${stage}, score ${sortie.score}.`;
}

function stepOnce() {
  const flightInput = readFlightInput(input, canvas.width, canvas.height);
  if (consumeGear(input)) state.gearDown = !state.gearDown;
  const dropPressed = consumeDrop(input);
  const flightEvents = stepFlight(state, flightInput, STEP);
  const sortieEvents = stepSortie(sortie, state, dropPressed);
  if (flightEvents.includes('crash')) {
    screen = 'ended';
    if (sortie.score > bestScore) window.localStorage?.setItem('sky-courier-best', String(sortie.score));
  }
  if (sortieEvents.includes('sortie-done')) {
    screen = 'ended';
    if (sortie.score > bestScore) window.localStorage?.setItem('sky-courier-best', String(sortie.score));
  }
  if (flightEvents.includes('takeoff') && sortie.stage === 'rings' && sortie.ringIndex === 0) {
    sortie.message = 'Wheels up! Follow the orange rings over the bay.';
    sortie.messageUntil = state.time + 3.2;
  }
}

function draw() {
  updateCamera(camera, state, STEP);
  drawWorld(ctx, camera, state, sortie, state.time);
  if (screen === 'play') drawHud(ctx, state, sortie, state.time);
  if (screen === 'title') drawTitleScreen(ctx, bestScore);
  if (screen === 'paused') drawPauseScreen(ctx);
  if (screen === 'ended') drawEndScreen(ctx, state, sortie, state.crashed);
}

function frame(time) {
  requestAnimationFrame(frame);
  if (!lastTime) lastTime = time;
  const elapsed = Math.min(0.1, (time - lastTime) / 1000);
  lastTime = time;
  if (screen === 'play' && !paused) {
    accumulator += elapsed;
    while (accumulator >= STEP) {
      stepOnce();
      accumulator -= STEP;
      if (screen !== 'play') break;
    }
    updateEngineSound(sound, state);
    announceStatus();
  }
  draw();
}

function startFlying() {
  startEngineSound(sound);
  screen = 'play';
  paused = false;
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'm') {
    muted = toggleEngineSound(sound);
    return;
  }
  if (key === 'p' && screen === 'play') {
    paused = !paused;
    screen = paused ? 'paused' : 'play';
    return;
  }
  if (key === 'r' && (screen === 'ended' || screen === 'paused' || screen === 'play')) {
    resetGame(1);
    return;
  }
  if (key === ' ' && screen === 'title') {
    startFlying();
    return;
  }
  if (key === ' ' && screen === 'ended' && !state.crashed) {
    const nextNumber = sortie.number + 1;
    state = createFlightState();
    sortie = createSortie(nextNumber);
    camera = createCamera();
    screen = 'play';
  }
});

canvas.addEventListener('mousedown', () => {
  if (screen === 'title') startFlying();
});

window.addEventListener('resize', resizeCanvas);

attachInput(input, canvas);
resizeCanvas();

if (shotName) {
  // Screenshot mode: stage a fixed scene and draw it once, deterministically.
  const staged = stageShot(shotName);
  state = staged.state;
  sortie = staged.sortie;
  camera = createCamera();
  screen = staged.screen;
  updateCamera(camera, state, 1);
  // The title card keeps the aircraft small and low so it never covers the text.
  const planeOptions = screen === 'title' ? { scale: 0.6, anchorY: VIEW.height * 0.82 } : {};
  drawWorld(ctx, camera, state, sortie, state.time, { plane: planeOptions });
  if (screen === 'play') drawHud(ctx, state, sortie, state.time);
  if (screen === 'title') drawTitleScreen(ctx, bestScore);
  window.__shotReady = true;
} else {
  resetGame(1);
  requestAnimationFrame(frame);
}
