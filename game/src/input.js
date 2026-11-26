// Input: keyboard plus mouse steering. Arrow keys and WASD fly the aircraft,
// W/S (or Shift/Ctrl) work the throttle, G toggles the gear, Space drops the
// crate, P pauses and M mutes. The mouse steers while its button is held.
export function createInput() {
  return {
    keys: new Set(),
    mouseDown: false,
    mouseX: 0,
    mouseY: 0,
    dropQueued: false,
    gearQueued: false,
  };
}

export function attachInput(input, canvas) {
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    if (!event.repeat) {
      if (event.key === ' ') input.dropQueued = true;
      if (event.key === 'g' || event.key === 'G') input.gearQueued = true;
    }
    input.keys.add(event.key.toLowerCase());
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.key.toLowerCase());
  });
  canvas.addEventListener('mousedown', (event) => {
    input.mouseDown = true;
    input.mouseX = event.clientX;
    input.mouseY = event.clientY;
  });
  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });
  window.addEventListener('mousemove', (event) => {
    input.mouseX = event.clientX;
    input.mouseY = event.clientY;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
}

/** Read the held keys into the -1..1 flight controls for one tick. */
export function readFlightInput(input, canvasWidth, canvasHeight) {
  const keys = input.keys;
  let pitch = 0;
  let roll = 0;
  if (keys.has('arrowup')) pitch += 1;
  if (keys.has('arrowdown')) pitch -= 1;
  if (keys.has('arrowleft')) roll -= 1;
  if (keys.has('arrowright')) roll += 1;
  let throttleDelta = 0;
  if (keys.has('w') || keys.has('shift')) throttleDelta += 1;
  if (keys.has('s') || keys.has('control')) throttleDelta -= 1;
  if (input.mouseDown) {
    const centreX = canvasWidth / 2;
    const centreY = canvasHeight / 2;
    roll += Math.max(-1, Math.min(1, (input.mouseX - centreX) / 320));
    pitch += Math.max(-1, Math.min(1, (centreY - input.mouseY) / 240));
  }
  return {
    pitch: Math.max(-1, Math.min(1, pitch)),
    roll: Math.max(-1, Math.min(1, roll)),
    throttleDelta,
  };
}

export function consumeDrop(input) {
  const queued = input.dropQueued;
  input.dropQueued = false;
  return queued;
}

export function consumeGear(input) {
  const queued = input.gearQueued;
  input.gearQueued = false;
  return queued;
}

export function isPressed(input, key) {
  return input.keys.has(key);
}
