// Keyboard and mouse input. Keys are tracked by code so arrows and WASD
// both work; mouse clicks are reported with canvas coordinates for the
// on-screen buttons.

import { KEYS } from './config.js';

export function makeInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const clicks = [];
  const state = {
    held,
    pressed,
    clicks,
    // The direction the player is steering, as a unit vector (or 0,0).
    moveX: 0,
    moveY: 0,
    pointer: { x: 0, y: 0 },
    // True while the shoot key is held, for charging a shot.
    charging: false,
    charge: 0,
  };

  function codeOf(e) {
    return e.code;
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) pressed.add(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    held.delete(e.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
  });
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    state.pointer.x = (e.clientX - rect.left) * (canvas.width / rect.width);
    state.pointer.y = (e.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    clicks.push({
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    });
  });

  return state;
}

export function actionHeld(input, action) {
  return KEYS[action].some((code) => input.held.has(code));
}

export function actionPressed(input, action) {
  return KEYS[action].some((code) => input.pressed.has(code));
}

/** Read the steering direction from the held movement keys. */
export function readMove(input) {
  let x = 0;
  let y = 0;
  if (actionHeld(input, 'left')) x -= 1;
  if (actionHeld(input, 'right')) x += 1;
  if (actionHeld(input, 'up')) y -= 1;
  if (actionHeld(input, 'down')) y += 1;
  if (x !== 0 && y !== 0) {
    const inv = 1 / Math.hypot(x, y);
    x *= inv;
    y *= inv;
  }
  input.moveX = x;
  input.moveY = y;
  return { x, y };
}

/** Clear the per-frame pressed set and click queue after a step. */
export function endFrame(input) {
  input.pressed.clear();
  input.clicks.length = 0;
}
