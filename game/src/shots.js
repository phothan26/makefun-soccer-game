// The four staged screenshot scenes. Each one sets the match to a fixed,
// seeded state and returns the screen to draw; the frame is then rendered
// through the game's real render path, so the screenshots are honest
// renders of this game's own code.

import { PITCH, GOAL } from './config.js';
import { makeWorld, resetPositions, showBanner } from './world.js';
import { clamp } from './rng.js';

const GOAL_CY = PITCH.y + PITCH.h / 2;

function place(world, id, x, y) {
  const p = world.players.find((q) => q.id === id);
  if (p) {
    p.x = clamp(x, PITCH.x + 20, PITCH.x + PITCH.w - 20);
    p.y = clamp(y, PITCH.y + 20, PITCH.y + PITCH.h - 20);
    p.vx = 0;
    p.vy = 0;
  }
  return p;
}

function kickoffScene(world) {
  world.screen = 'play';
  world.clock = 0;
  world.half = 1;
  world.weather.phase = 1;
  world.weather.flash = 0;
  world.time = 8.4;
  showBanner(world, 'KICK-OFF', 'Meridian Harbour vs Cinder Rovers — Stadion Senja', 2.4);
  world.banner.t = 0.6;
}

function attackScene(world) {
  world.screen = 'play';
  world.clock = 34 * 60 + 12;
  world.half = 1;
  world.score = { home: 1, away: 0 };
  world.flow = 4;
  world.flowBest = 4;
  world.weather.phase = 2;
  world.weather.phaseProgress = 0.55;
  world.time = 31.7;
  // The home striker carries the ball toward the Rovers' goal in a downpour.
  resetPositions(world, false);
  place(world, 'home-4', 880, 330);
  place(world, 'home-3', 700, 430);
  place(world, 'home-2', 690, 250);
  place(world, 'home-1', 520, 360);
  place(world, 'home-0', 150, 360);
  place(world, 'away-4', 940, 380);
  place(world, 'away-3', 1010, 300);
  place(world, 'away-2', 1010, 470);
  place(world, 'away-1', 830, 300);
  place(world, 'away-0', 1140, 350);
  const striker = world.players.find((p) => p.id === 'home-4');
  striker.face = 0;
  world.ball.owner = striker;
  world.ball.x = striker.x + 16;
  world.ball.y = striker.y;
  world.ball.z = 0;
  world.controlledId = striker.id;
  // Mid-charge: the shot-power bar shows, and a puddle glints ahead.
  world.charging = true;
  world.charge = 0.62;
  // A skidding trail behind the ball from the last pass.
  for (let i = 0; i < 10; i += 1) {
    world.ball.trail.push({ x: striker.x - i * 14, y: striker.y + i * 2, z: 0 });
  }
  world.ball.spray.push({ x: striker.x - 20, y: striker.y + 6, t: 0.3, a: 0.4 });
  world.ball.spray.push({ x: striker.x - 34, y: striker.y - 4, t: 0.2, a: 2.4 });
}

function goalScene(world) {
  world.screen = 'play';
  world.clock = 58 * 60 + 40;
  world.half = 2;
  world.score = { home: 2, away: 1 };
  world.weather.phase = 2;
  world.weather.phaseProgress = 0.96;
  world.time = 44.2;
  world.crowdExcite = 1;
  world.scorers = [
    { team: 'home', name: 'A. Pelita', minute: 23 },
    { team: 'away', name: 'J. Merak', minute: 41 },
    { team: 'home', name: 'R. Kusuma', minute: 58 },
  ];
  resetPositions(world, false);
  // The scorer wheels away in front of the Rovers' goal; the ball is in the net.
  place(world, 'home-3', 1080, 300);
  place(world, 'home-4', 1010, 420);
  place(world, 'home-2', 900, 260);
  place(world, 'home-1', 820, 470);
  place(world, 'home-0', 150, 360);
  place(world, 'away-0', 1150, 420);
  place(world, 'away-2', 1000, 470);
  place(world, 'away-3', 980, 280);
  place(world, 'away-1', 880, 380);
  place(world, 'away-4', 760, 340);
  world.ball.owner = null;
  world.ball.x = PITCH.x + PITCH.w + 14;
  world.ball.y = GOAL_CY - 22;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.trail = [];
  for (let i = 0; i < 8; i += 1) {
    world.ball.trail.push({ x: PITCH.x + PITCH.w - i * 22, y: GOAL_CY - 22 + i * 3, z: 0 });
  }
  showBanner(world, 'GOAL!', "R. Kusuma 58' — Meridian Harbour", 3.0);
  world.banner.t = 0.7;
}

function fulltimeScene(world) {
  world.screen = 'fulltime';
  world.over = true;
  world.winner = 'home';
  world.clock = 90 * 60;
  world.half = 2;
  world.score = { home: 2, away: 1 };
  world.weather.phase = 3;
  world.weather.phaseProgress = 0.8;
  world.time = 61.5;
  world.flowBest = 5;
  world.scorers = [
    { team: 'home', name: 'A. Pelita', minute: 23 },
    { team: 'away', name: 'J. Merak', minute: 41 },
    { team: 'home', name: 'R. Kusuma', minute: 58 },
  ];
  world.stats = {
    possession: { home: 312, away: 268 },
    shots: { home: 9, away: 6 },
    onTarget: { home: 5, away: 3 },
    passes: { home: 142, away: 118 },
    passesDone: { home: 121, away: 88 },
  };
}

/**
 * Build a fresh world for the named shot and stage it. Unknown names fall
 * back to the kick-off scene. Returns the staged world.
 */
export function stageShot(name, seed) {
  const world = makeWorld(seed);
  if (name === 'attack') attackScene(world);
  else if (name === 'goal') goalScene(world);
  else if (name === 'fulltime') fulltimeScene(world);
  else kickoffScene(world);
  return world;
}

export const SHOT_NAMES = ['kickoff', 'attack', 'goal', 'fulltime'];
