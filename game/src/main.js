// MONSOON DERBY — boot and frame loop. A normal visit opens the title
// screen; ?shot=<name>&seed=1 renders one staged scene for screenshots.

import { VIEW } from './config.js';
import { makeWorld, step, startMatch, togglePause } from './world.js';
import { makeInput, endFrame, actionPressed } from './input.js';
import { render, BUTTONS } from './render.js';
import { unlockAudio, setMuted, isMuted } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const input = makeInput(canvas);
let world;

if (shotName) {
  // Staged scene: render one frozen frame through the real render path.
  world = stageShot(shotName, seed);
  render(ctx, world);
  window.__monsoon = { world, shot: shotName, ready: true };
} else {
  world = makeWorld(seed);
  window.__monsoon = { world, ready: true };
  let last = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    handleClicks(world);
    handleKeys(world);
    step(world, input, dt);
    render(ctx, world);
    endFrame(input);
    requestAnimationFrame(frame);
  }

  function handleKeys(w) {
    if (actionPressed(input, 'mute')) setMuted(!isMuted());
    if (actionPressed(input, 'restart') && w.screen === 'play') {
      const fresh = makeWorld(seed);
      Object.assign(w, fresh);
      w.screen = 'play';
      startMatch(w);
    }
  }

  function handleClicks(w) {
    for (const c of input.clicks) {
      unlockAudio();
      if (w.screen === 'title' && inside(c, BUTTONS.start)) {
        startMatch(w);
        continue;
      }
      if (inside(c, BUTTONS.mute)) {
        setMuted(!isMuted());
        continue;
      }
      if (inside(c, BUTTONS.pause)) {
        togglePause(w);
        continue;
      }
      if (w.screen === 'fulltime' && inside(c, BUTTONS.restart)) {
        const fresh = makeWorld(seed);
        Object.assign(w, fresh);
        w.screen = 'play';
        startMatch(w);
      }
    }
  }

  function inside(c, b) {
    return c.x >= b.x && c.x <= b.x + b.w && c.y >= b.y && c.y <= b.y + b.h;
  }

  window.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });
  requestAnimationFrame(frame);
}
