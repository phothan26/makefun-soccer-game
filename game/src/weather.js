// Rain, puddles and lightning for the monsoon night match.
// The weather object owns the current phase, the flooded patches on the
// pitch, the falling drops and the lightning flashes. Everything it draws
// comes from a seeded generator, so a staged scene is identical every time.

import { PITCH, RAIN_PHASES, RAIN_CHANGE_MINUTES } from './config.js';
import { makeRng, range, clamp } from './rng.js';

export function makeWeather(seed) {
  const rng = makeRng(seed ^ 0x9e3779b9);
  const puddles = [];
  const spots = [
    [0.3, 0.3, 78, 30],
    [0.62, 0.68, 96, 34],
    [0.45, 0.55, 60, 24],
    [0.82, 0.32, 70, 26],
  ];
  for (const [fx, fy, rx, ry] of spots) {
    puddles.push({
      x: PITCH.x + fx * PITCH.w + range(rng, -14, 14),
      y: PITCH.y + fy * PITCH.h + range(rng, -10, 10),
      rx: rx + range(rng, -8, 8),
      ry: ry + range(rng, -5, 5),
    });
  }
  // Raindrops are placed once; each frame they fall by a fixed offset of
  // the elapsed time, so the pattern never needs per-frame randomness.
  const drops = [];
  for (let i = 0; i < 460; i += 1) {
    drops.push({
      x: range(rng, 0, 1280),
      y: range(rng, 0, 720),
      len: range(rng, 9, 22),
      speed: range(rng, 520, 880),
      drift: range(rng, -46, -18),
    });
  }
  return {
    phase: 0,
    phaseIndex: 0,
    flash: 0,
    flashTimer: 0,
    puddles,
    drops,
    // How far into the current phase the rain has got, 0..1 (for the gauge).
    phaseProgress: 0,
  };
}

/** Which rain phase the game clock (in minutes) belongs to. */
export function phaseForMinutes(minutes) {
  let phase = 0;
  for (let i = 0; i < RAIN_CHANGE_MINUTES.length; i += 1) {
    if (minutes >= RAIN_CHANGE_MINUTES[i]) phase = i + 1;
  }
  return phase;
}

/** Advance the weather by dt seconds; returns true when a phase changed. */
export function stepWeather(weather, clockMinutes, dt, onLightning) {
  const next = phaseForMinutes(clockMinutes);
  let changed = false;
  if (next !== weather.phase) {
    weather.phase = next;
    weather.flash = 1;
    weather.flashTimer = 0.55;
    changed = true;
    if (onLightning) onLightning();
  }
  if (weather.flashTimer > 0) {
    weather.flashTimer -= dt;
    weather.flash = clamp(weather.flashTimer / 0.55, 0, 1);
    if (weather.flashTimer <= 0) weather.flash = 0;
  }
  const bounds = [0, ...RAIN_CHANGE_MINUTES, 90];
  const lo = bounds[weather.phase];
  const hi = bounds[weather.phase + 1];
  weather.phaseProgress = clamp((clockMinutes - lo) / (hi - lo), 0, 1);
  return changed;
}

/** True when the point sits on a flooded patch (glossy oval). */
export function onPuddle(weather, x, y) {
  for (const p of weather.puddles) {
    const dx = (x - p.x) / p.rx;
    const dy = (y - p.y) / p.ry;
    if (dx * dx + dy * dy <= 1) return true;
  }
  return false;
}

export function phaseDef(weather) {
  return RAIN_PHASES[weather.phase];
}
