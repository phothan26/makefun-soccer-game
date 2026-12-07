// MONSOON DERBY — the match itself: players, ball, clock, rain physics,
// passing / shooting / stamina, the AI, and the rules that end a match.
// Written from the prose spec; no code is copied from any other game.

import {
  PITCH, GOAL, BALL_R, CLOCK_RATE, HALF_MINUTES, FULL_MINUTES,
  TEAMS, PLAYER, BALL, FLOW_MAX, FLOW_SHOT_BONUS,
} from './config.js';
import { makeRng, range, clamp, dist, angleTo } from './rng.js';
import { makeWeather, stepWeather, onPuddle, phaseDef } from './weather.js';
import { sfx, setRainLevel } from './audio.js';
import { actionHeld, actionPressed, readMove } from './input.js';

const CENTRE = { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 };
const GOAL_CY = PITCH.y + PITCH.h / 2;

const HOME_NAMES = [
  { role: 'GK', num: 1, name: 'S. Arka' },
  { role: 'DF', num: 4, name: 'B. Lintang' },
  { role: 'DF', num: 3, name: 'D. Samudra' },
  { role: 'MF', num: 8, name: 'R. Kusuma' },
  { role: 'FW', num: 9, name: 'A. Pelita' },
];
const AWAY_NAMES = [
  { role: 'GK', num: 1, name: 'T. Bara' },
  { role: 'DF', num: 5, name: 'M. Jelaga' },
  { role: 'DF', num: 2, name: 'K. Asap' },
  { role: 'MF', num: 10, name: 'N. Sinar' },
  { role: 'FW', num: 11, name: 'J. Merak' },
];

// Formation slots as fractions of the pitch, measured from the team's own
// goal toward the goal it attacks. Kick-off puts the striker on the ball.
const SLOTS = [
  { role: 'GK', fx: 0.03, fy: 0.5 },
  { role: 'DF', fx: 0.22, fy: 0.3 },
  { role: 'DF', fx: 0.22, fy: 0.7 },
  { role: 'MF', fx: 0.45, fy: 0.5 },
  { role: 'FW', fx: 0.62, fy: 0.5 },
];

export function makeWorld(seed) {
  const rng = makeRng(seed);
  const weather = makeWeather(seed);
  const world = {
    seed,
    rng,
    weather,
    time: 0,
    screen: 'title',
    paused: false,
    clock: 0, // game-seconds, 0 .. 90*60
    half: 1,
    score: { home: 0, away: 0 },
    players: [],
    ball: null,
    flow: 0,
    flowBest: 0,
    goldenGoal: false,
    banner: null,
    bannerUntil: 0,
    crowdExcite: 0,
    crowdMood: '',
    crowdMoodUntil: 0,
    scorers: [],
    stats: {
      possession: { home: 0, away: 0 },
      shots: { home: 0, away: 0 },
      onTarget: { home: 0, away: 0 },
      passes: { home: 0, away: 0 },
      passesDone: { home: 0, away: 0 },
    },
    controlledId: null,
    charge: 0,
    charging: false,
    kickoffFreeze: 0,
    halftimeTimer: 0,
    lastPassAt: 0,
    aiPassTimer: 0,
    tackleCooldown: 0,
    over: false,
    winner: null,
    events: [],
  };
  resetPositions(world, true);
  return world;
}

function slotPos(team, half, slot) {
  const dir = half === 1 ? TEAMS[team].attackDir : -TEAMS[team].attackDir;
  const fx = dir === 1 ? slot.fx : 1 - slot.fx;
  return {
    x: PITCH.x + fx * PITCH.w,
    y: PITCH.y + slot.fy * PITCH.h,
  };
}

export function resetPositions(world, kickoff) {
  const mk = (team, i) => {
    const names = team === 'home' ? HOME_NAMES : AWAY_NAMES;
    const pos = slotPos(team, world.half, SLOTS[i]);
    return {
      id: `${team}-${i}`,
      team,
      role: names[i].role,
      num: names[i].num,
      name: names[i].name,
      x: pos.x,
      y: pos.y,
      homeX: pos.x,
      homeY: pos.y,
      vx: 0,
      vy: 0,
      stamina: PLAYER.staminaMax,
      slip: 0,
      face: team === 'home' ? 0 : Math.PI,
      press: 0,
      aiShootTimer: 0,
    };
  };
  world.players = [];
  for (let i = 0; i < 5; i += 1) world.players.push(mk('home', i));
  for (let i = 0; i < 5; i += 1) world.players.push(mk('away', i));
  const striker = world.players.find((p) => p.team === 'home' && p.role === 'FW');
  world.ball = {
    x: CENTRE.x,
    y: CENTRE.y,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: kickoff ? striker : null,
    passTarget: null,
    passFrom: null,
    trail: [],
    spray: [],
    lastTouch: 'home',
  };
  world.controlledId = striker.id;
  world.charge = 0;
  world.charging = false;
  world.kickoffFreeze = kickoff ? 0.4 : 0;
}

export function homePlayers(world) {
  return world.players.filter((p) => p.team === 'home');
}

export function awayPlayers(world) {
  return world.players.filter((p) => p.team === 'away');
}

export function controlledPlayer(world) {
  return world.players.find((p) => p.id === world.controlledId) || null;
}

export function ballOwner(world) {
  return world.ball.owner;
}

export function opponentGoalX(team, half) {
  const dir = half === 1 ? TEAMS[team].attackDir : -TEAMS[team].attackDir;
  return dir === 1 ? PITCH.x + PITCH.w : PITCH.x;
}

export function ownGoalX(team, half) {
  const dir = half === 1 ? TEAMS[team].attackDir : -TEAMS[team].attackDir;
  return dir === 1 ? PITCH.x : PITCH.x + PITCH.w;
}

export function clockText(world) {
  const total = Math.floor(world.clock);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function showBanner(world, title, sub, dur) {
  world.banner = { title, sub: sub || '', t: 0, dur: dur || 2.6 };
}

function otherTeam(team) {
  return team === 'home' ? 'away' : 'home';
}

function goalLineCrossed(ball, dir) {
  // dir 1: ball moving right across the right line; -1: across the left.
  if (dir === 1) return ball.x > PITCH.x + PITCH.w;
  return ball.x < PITCH.x;
}

function inMouth(y) {
  return Math.abs(y - GOAL_CY) < GOAL.mouth / 2;
}

// ---- match flow ----

export function startMatch(world) {
  world.screen = 'play';
  world.paused = false;
  showBanner(world, 'KICK-OFF', 'Meridian Harbour vs Cinder Rovers — Stadion Senja', 2.4);
  sfx.whistle(false);
  setRainLevel(world.weather.phase);
}

export function togglePause(world) {
  if (world.screen !== 'play') return;
  world.paused = !world.paused;
}

function endHalf(world) {
  world.half = 2;
  world.halftimeTimer = 3.5;
  showBanner(world, 'HALF TIME', `${TEAMS.home.short} ${world.score.home} – ${world.score.away} ${TEAMS.away.short} — teams swap ends`, 3.4);
  sfx.whistle(true);
}

function endMatch(world) {
  if (world.score.home === world.score.away && !world.goldenGoal) {
    world.goldenGoal = true;
    showBanner(world, 'GOLDEN GOAL', 'Next goal wins the derby!', 3.2);
    sfx.whistle(true);
    return;
  }
  world.screen = 'fulltime';
  world.over = true;
  world.winner = world.score.home > world.score.away ? 'home' : world.score.away > world.score.home ? 'away' : null;
  sfx.whistle(true);
  setRainLevel(0);
}

function goalScored(world, team) {
  const scorer = world.ball.lastTouchPlayer || null;
  world.score[team] += 1;
  world.flow = 0;
  world.crowdExcite = 1;
  const minute = Math.floor(world.clock / 60);
  const name = scorer ? scorer.name : team === 'home' ? 'A. Pelita' : 'J. Merak';
  world.scorers.push({ team, name, minute });
  showBanner(world, 'GOAL!', `${name} ${minute}' — ${TEAMS[team].name}`, 3.0);
  sfx.goalRoar();
  if (world.goldenGoal) {
    world.screen = 'fulltime';
    world.over = true;
    world.winner = team;
    sfx.whistle(true);
    return;
  }
  resetPositions(world, true);
  // The conceding team kicks off.
  const taker = world.players.find((p) => p.team === otherTeam(team) && p.role === 'FW');
  world.ball.owner = taker;
  world.controlledId = taker.id;
  world.kickoffFreeze = 0.6;
}

function goalKick(world, defendingTeam) {
  const gk = world.players.find((p) => p.team === defendingTeam && p.role === 'GK');
  world.ball.x = gk.x + (defendingTeam === 'home' ? 40 : -40) * (world.half === 1 ? TEAMS[defendingTeam].attackDir : -TEAMS[defendingTeam].attackDir);
  world.ball.y = gk.y;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.owner = gk;
  world.ball.passTarget = null;
  world.flow = 0;
  world.kickoffFreeze = 0.3;
}

// ---- passing and shooting ----

function bestPassTarget(world, passer) {
  const mates = world.players.filter((p) => p.team === passer.team && p.id !== passer.id && p.role !== 'GK');
  const face = passer.face;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const d = dist(passer.x, passer.y, mate.x, mate.y);
    if (d < 30 || d > 520) continue;
    const ang = angleTo(passer.x, passer.y, mate.x, mate.y);
    let align = Math.cos(ang - face);
    // Favour forward passes and mates in space.
    const dir = passer.team === 'home' ? 1 : -1;
    const forward = (mate.x - passer.x) * dir;
    let score = align * 1.6 + forward / 300 - d / 600;
    const nearestFoe = Math.min(...world.players.filter((p) => p.team !== passer.team).map((p) => dist(mate.x, mate.y, p.x, p.y)));
    score += Math.min(nearestFoe, 120) / 240;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function doPass(world, passer) {
  const target = bestPassTarget(world, passer);
  if (!target) return false;
  const lead = 0.28;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const d = dist(passer.x, passer.y, tx, ty);
  const speed = BALL.passSpeed * phaseDef(world.weather).skid;
  const ang = angleTo(passer.x, passer.y, tx, ty);
  world.ball.owner = null;
  world.ball.vx = Math.cos(ang) * speed;
  world.ball.vy = Math.sin(ang) * speed;
  world.ball.vz = 26;
  world.ball.passTarget = target;
  world.ball.passFrom = passer;
  world.ball.lastTouch = passer.team;
  world.stats.passes[passer.team] += 1;
  sfx.pass();
  return true;
}

function doShoot(world, shooter, charge) {
  const team = shooter.team;
  const gx = opponentGoalX(team, world.half);
  // Aim at the corner away from the keeper: high shooter aims low far post.
  const gk = world.players.find((p) => p.team === otherTeam(team) && p.role === 'GK');
  const awayFromGk = gk.y > GOAL_CY ? -1 : 1;
  const aimY = GOAL_CY + awayFromGk * (GOAL.mouth / 2 - 18) * (0.55 + 0.45 * charge);
  const d = dist(shooter.x, shooter.y, gx, aimY);
  let power = BALL.shotBase + BALL.shotCharge * charge;
  if (world.flow >= FLOW_MAX) power *= FLOW_SHOT_BONUS;
  const ang = angleTo(shooter.x, shooter.y, gx, aimY);
  const spread = (0.09 - 0.05 * charge) * (world.flow >= FLOW_MAX ? 0.5 : 1);
  const finalAng = ang + (world.rng() - 0.5) * 2 * spread;
  world.ball.owner = null;
  world.ball.vx = Math.cos(finalAng) * power;
  world.ball.vy = Math.sin(finalAng) * power;
  // The shot rises and dips: pick the lift so the ball is still under the
  // crossbar when it reaches the goal line, and skips low off the wet grass
  // on a long ball instead of sailing over.
  const flightT = Math.max(0.12, d / power);
  let rise = ((14 + 0.5 * BALL.gravity * flightT * flightT) / flightT) * (0.9 + 0.2 * charge);
  rise = clamp(rise, 80, 380);
  const zAtGoal = rise * flightT - 0.5 * BALL.gravity * flightT * flightT;
  if (zAtGoal > 40) rise = (40 + 0.5 * BALL.gravity * flightT * flightT) / flightT;
  world.ball.vz = rise;
  world.ball.passTarget = null;
  world.ball.passFrom = shooter;
  world.ball.lastTouch = team;
  world.ball.lastTouchPlayer = shooter;
  world.stats.shots[team] += 1;
  // On-target if the shot's line would cross inside the mouth.
  const t = (gx - shooter.x) / Math.cos(finalAng);
  const crossY = shooter.y + Math.sin(finalAng) * t;
  if (Math.abs(crossY - GOAL_CY) < GOAL.mouth / 2) world.stats.onTarget[team] += 1;
  if (world.flow >= FLOW_MAX) {
    world.flow = 0;
    showBanner(world, 'FLOW SHOT!', 'Full chain — extra power and accuracy', 1.4);
    sfx.flowChant();
  }
  sfx.kick(charge);
}

// ---- ball physics ----

function stepBall(world, dt) {
  const ball = world.ball;
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + Math.cos(o.face) * 16;
    ball.y = o.y + Math.sin(o.face) * 16;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.trail.push({ x: ball.x, y: ball.y, z: 0 });
    if (ball.trail.length > 14) ball.trail.shift();
    return;
  }
  const skid = phaseDef(world.weather).skid;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 1) {
    const wet = onPuddle(world.weather, ball.x, ball.y);
    const decel = (wet ? BALL.puddleFriction : BALL.friction) * (wet ? 1 : 1 / skid);
    const ns = Math.max(0, speed - decel * dt);
    ball.vx *= ns / speed;
    ball.vy *= ns / speed;
    if (wet && speed > 120 && world.rng() < 0.35) {
      ball.spray.push({ x: ball.x, y: ball.y, t: 0.35, a: world.rng() * Math.PI * 2 });
    }
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  ball.vz -= BALL.gravity * dt;
  if (ball.z <= 0) {
    ball.z = 0;
    if (Math.abs(ball.vz) > 90) {
      ball.vz = -ball.vz * 0.42;
      sfx.bounce();
    } else {
      ball.vz = 0;
    }
  }
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 14) ball.trail.shift();
  for (const s of ball.spray) s.t -= dt;
  ball.spray = ball.spray.filter((s) => s.t > 0);
  // Keep the ball on the pitch except through the goal mouths.
  if (ball.y < PITCH.y + 6 && ball.vy < 0) { ball.y = PITCH.y + 6; ball.vy = -ball.vy * 0.5; }
  if (ball.y > PITCH.y + PITCH.h - 6 && ball.vy > 0) { ball.y = PITCH.y + PITCH.h - 6; ball.vy = -ball.vy * 0.5; }
  checkGoalLine(world);
}

function checkGoalLine(world) {
  const ball = world.ball;
  if (ball.owner) return;
  const cy = GOAL_CY;
  const leftOut = ball.x < PITCH.x - GOAL.depth;
  const rightOut = ball.x > PITCH.x + PITCH.w + GOAL.depth;
  if (!leftOut && !rightOut) {
    // Crossing the line itself: posts, saves and goals are decided here.
    const crossingLeft = ball.x <= PITCH.x && ball.vx < 0;
    const crossingRight = ball.x >= PITCH.x + PITCH.w && ball.vx > 0;
    if (!crossingLeft && !crossingRight) return;
    if (!inMouth(ball.y)) return; // out wide: handled by the outer check below
    if (ball.z >= GOAL.bar) {
      // Over the bar: dead ball, goal kick.
      world.crowdMood = 'OOOH!';
      world.crowdMoodUntil = world.time + 1.4;
      sfx.nearMiss();
      goalKick(world, crossingLeft ? 'home' : 'away');
      return;
    }
    const nearPost = Math.abs(Math.abs(ball.y - cy) - GOAL.mouth / 2) < 9;
    if (nearPost) {
      ball.vx = -ball.vx * 0.45;
      ball.vy = (ball.y > cy ? 1 : -1) * Math.abs(ball.vy) * 0.6 + 60;
      ball.x = crossingLeft ? PITCH.x + 4 : PITCH.x + PITCH.w - 4;
      world.crowdMood = 'OFF THE POST!';
      world.crowdMoodUntil = world.time + 1.4;
      sfx.nearMiss();
      return;
    }
    const gkTeam = crossingLeft ? 'home' : 'away';
    const gk = world.players.find((p) => p.team === gkTeam && p.role === 'GK');
    // A hard-hit shot beats the keeper unless he is right on its line:
    // the faster the ball, the smaller the save window.
    const shotSpeed = Math.hypot(ball.vx, ball.vy);
    const reach = shotSpeed > 650 ? 18 : shotSpeed > 420 ? 25 : 34;
    const gkReach = Math.abs(gk.y - ball.y) < reach && Math.abs(gk.x - ball.x) < 46;
    if (gkReach && shotSpeed < 820) {
      // Parried wide or caught.
      world.crowdMood = 'WHAT A SAVE!';
      world.crowdMoodUntil = world.time + 1.6;
      world.crowdExcite = Math.max(world.crowdExcite, 0.7);
      sfx.save();
      if (Math.hypot(ball.vx, ball.vy) < 320) {
        ball.owner = gk;
        ball.vx = 0; ball.vy = 0; ball.vz = 0;
        ball.passTarget = null;
      } else {
        ball.vx = -ball.vx * 0.35;
        ball.vy = (ball.y > gk.y ? 1 : -1) * (140 + world.rng() * 120);
        ball.vz = 90;
        ball.x = crossingLeft ? PITCH.x + 10 : PITCH.x + PITCH.w - 10;
        ball.passTarget = null;
      }
      return;
    }
    // It is a goal.
    goalScored(world, crossingLeft ? 'away' : 'home');
    return;
  }
  // Ball left the pitch wide of the goal: goal kick to the defending side.
  const defending = ball.x < PITCH.x ? 'home' : 'away';
  goalKick(world, defending);
}

// ---- players ----

function clampPlayer(p) {
  p.x = clamp(p.x, PITCH.x + 12, PITCH.x + PITCH.w - 12);
  p.y = clamp(p.y, PITCH.y + 12, PITCH.y + PITCH.h - 12);
}

function movePlayer(world, p, tx, ty, dt, sprint) {
  if (p.slip > 0) {
    p.slip -= dt;
    p.vx *= 0.82;
    p.vy *= 0.82;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    clampPlayer(p);
    return;
  }
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  let speed = PLAYER.jogSpeed;
  if (sprint && p.stamina > PLAYER.exhaustedBelow) speed = PLAYER.sprintSpeed;
  if (p.stamina <= PLAYER.exhaustedBelow) speed *= 0.55;
  if (d < 4) {
    p.vx *= 0.8;
    p.vy *= 0.8;
  } else {
    const wantX = (dx / d) * speed;
    const wantY = (dy / d) * speed;
    p.vx += clamp(wantX - p.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
    p.vy += clamp(wantY - p.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  if (Math.hypot(p.vx, p.vy) > 20) p.face = Math.atan2(p.vy, p.vx);
  clampPlayer(p);
  // Stamina: sprinting drains, jogging refills.
  if (sprint && p.stamina > PLAYER.exhaustedBelow && d > 4) {
    p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
  } else {
    p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.regen * dt);
  }
  // A sprint on a flooded patch in heavy rain can end in a slip.
  if (sprint && world.weather.phase >= 2 && onPuddle(world.weather, p.x, p.y)) {
    if (world.rng() < 0.55 * dt) {
      p.slip = 0.7;
      p.vx *= 0.2;
      p.vy *= 0.2;
      sfx.slip();
    }
  }
}

function nearestTo(players, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// The AI: pressing, covering, dribbling, passing and shooting. The home
// side's outfielders run the same brain when the player is not steering them.
function stepAI(world, p, dt) {
  const ball = world.ball;
  const carrier = ball.owner;
  const myGoal = ownGoalX(p.team, world.half);
  const oppGoal = opponentGoalX(p.team, world.half);
  const dir = p.team === 'home' ? 1 : -1;
  if (p.role === 'GK') {
    // Track the ball along the goal line; dive at shots.
    const targetX = myGoal + (p.team === 'home' ? 26 : -26) * (world.half === 1 ? TEAMS[p.team].attackDir : -TEAMS[p.team].attackDir);
    let targetY = GOAL_CY + clamp((ball.y - GOAL_CY) * 0.4, -58, 58);
    if (!carrier && Math.hypot(ball.vx, ball.vy) > 260) {
      const toward = (ball.x - myGoal) * (p.team === 'home' ? 1 : -1);
      if (toward < 320) targetY = clamp(ball.y, GOAL_CY - 70, GOAL_CY + 70);
    }
    movePlayer(world, p, targetX, targetY, dt, false);
    if (ball.owner === p) {
      // Keeper has it: play out to a defender after a beat.
      p.aiShootTimer += dt;
      if (p.aiShootTimer > 0.9) {
        p.aiShootTimer = 0;
        doPass(world, p);
      }
    }
    return;
  }
  const hasBall = carrier === p;
  if (hasBall) {
    // Dribble at the goal; pass when pressed, shoot when in range.
    const foeNear = nearestTo(world.players.filter((q) => q.team !== p.team), p.x, p.y);
    const pressed = foeNear && dist(foeNear.x, foeNear.y, p.x, p.y) < 52;
    const goalDist = Math.abs(oppGoal - p.x);
    if (goalDist < 250 && Math.abs(p.y - GOAL_CY) < 130) {
      doShoot(world, p, 0.55 + world.rng() * 0.3);
      return;
    }
    if (pressed && world.rng() < 0.5) {
      doPass(world, p);
      return;
    }
    const tx = oppGoal + (p.team === 'home' ? -70 : 70) * (world.half === 1 ? 1 : -1);
    const ty = GOAL_CY + clamp((p.y - GOAL_CY) * 0.4, -90, 90);
    movePlayer(world, p, tx, ty, dt, goalDist < 320);
    return;
  }
  // The pass receiver runs to meet the ball.
  if (ball.passTarget === p) {
    movePlayer(world, p, ball.x, ball.y, dt, false);
    return;
  }
  const myTeamHasBall = carrier && carrier.team === p.team;
  if (myTeamHasBall) {
    // Make a run into space ahead of the ball.
    const ahead = carrier.x + dir * 170;
    const lane = p.homeY + (p.role === 'FW' ? dir * 60 : 0);
    const tx = clamp(p.homeX * 0.35 + ahead * 0.65, PITCH.x + 40, PITCH.x + PITCH.w - 40);
    const ty = clamp(lane + (ball.y - CENTRE.y) * 0.22, PITCH.y + 40, PITCH.y + PITCH.h - 40);
    movePlayer(world, p, tx, ty, dt, false);
    return;
  }
  // Defending: the two nearest outfielders press the carrier, the rest
  // drop back and cut the passing lane to the nearest attacker.
  const mates = world.players.filter((q) => q.team === p.team && q.role !== 'GK');
  const sorted = [...mates].sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  const pressers = sorted.slice(0, 2);
  if (pressers.includes(p)) {
    const lead = 0.18;
    movePlayer(world, p, ball.x + (ball.vx || 0) * lead, ball.y + (ball.vy || 0) * lead, dt, dist(p.x, p.y, ball.x, ball.y) > 90);
    return;
  }
  const anchorX = clamp(p.homeX + (ball.x - CENTRE.x) * 0.3, PITCH.x + 40, PITCH.x + PITCH.w - 40);
  const anchorY = clamp(p.homeY + (ball.y - CENTRE.y) * 0.3, PITCH.y + 40, PITCH.y + PITCH.h - 40);
  movePlayer(world, p, anchorX, anchorY, dt, false);
}

// A clean steal: walk into the carrier and the ball is yours.
function tryTackles(world) {
  if (world.tackleCooldown > 0) return;
  const ball = world.ball;
  if (!ball.owner) return;
  const carrier = ball.owner;
  for (const p of world.players) {
    if (p.team === carrier.team || p.role === 'GK') continue;
    if (dist(p.x, p.y, carrier.x, carrier.y) < 17) {
      ball.owner = p;
      ball.lastTouch = p.team;
      ball.lastTouchPlayer = p;
      ball.passTarget = null;
      if (carrier.team === 'home' || p.team === 'away') world.flow = 0;
      world.tackleCooldown = 0.5;
      sfx.kick(0.15);
      return;
    }
  }
}

// A loose ball is claimed by the nearest player who reaches it.
function tryClaims(world) {
  const ball = world.ball;
  if (ball.owner) return;
  // A pass is trapped by its target as it arrives: the receiver cushions
  // the ball instead of letting it skid past.
  const target = ball.passTarget;
  if (target && ball.z < 30 && dist(target.x, target.y, ball.x, ball.y) < 26) {
    trapPass(world, target);
    return;
  }
  if (Math.hypot(ball.vx, ball.vy) > 130 || ball.z > 26) return;
  for (const p of world.players) {
    if (dist(p.x, p.y, ball.x, ball.y) < 17) {
      const wasTarget = ball.passTarget === p;
      const fromTeam = ball.passFrom ? ball.passFrom.team : null;
      ball.owner = p;
      ball.lastTouch = p.team;
      ball.lastTouchPlayer = p;
      ball.passTarget = null;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      if (wasTarget && fromTeam === p.team) {
        world.stats.passesDone[p.team] += 1;
        if (p.team === 'home') {
          world.flow = Math.min(FLOW_MAX, world.flow + 1);
          world.flowBest = Math.max(world.flowBest, world.flow);
          if (world.flow === FLOW_MAX) sfx.flowChant();
        }
      } else if (fromTeam && fromTeam !== p.team) {
        world.flow = 0;
      }
      return;
    }
  }
}

function trapPass(world, target) {
  const ball = world.ball;
  const fromTeam = ball.passFrom ? ball.passFrom.team : null;
  ball.owner = target;
  ball.lastTouch = target.team;
  ball.lastTouchPlayer = target;
  ball.passTarget = null;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  if (fromTeam === target.team) {
    world.stats.passesDone[target.team] += 1;
    if (target.team === 'home') {
      world.flow = Math.min(FLOW_MAX, world.flow + 1);
      world.flowBest = Math.max(world.flowBest, world.flow);
      if (world.flow === FLOW_MAX) sfx.flowChant();
    }
  } else if (fromTeam) {
    world.flow = 0;
  }
}

// Switch control to the home player nearest the ball.
function updateControl(world) {
  const ball = world.ball;
  const outfield = homePlayers(world).filter((p) => p.role !== 'GK');
  const near = nearestTo(outfield, ball.x, ball.y);
  if (near && near.id !== world.controlledId) {
    const current = controlledPlayer(world);
    // Do not yank control while the current player is charging a shot.
    if (!world.charging) world.controlledId = near.id;
  }
  void ball;
}

// ---- the frame step ----

export function step(world, input, dt) {
  world.time += dt;
  if (world.banner) {
    world.banner.t += dt;
    if (world.banner.t >= world.banner.dur) world.banner = null;
  }
  if (world.crowdMoodUntil && world.time > world.crowdMoodUntil) world.crowdMood = '';
  world.crowdExcite = Math.max(0, world.crowdExcite - dt * 0.25);
  if (world.tackleCooldown > 0) world.tackleCooldown -= dt;

  if (world.screen === 'title') {
    if (actionPressed(input, 'start')) startMatch(world);
    return;
  }
  if (world.screen === 'fulltime') {
    if (actionPressed(input, 'restart')) {
      const seed = world.seed;
      const fresh = makeWorld(seed);
      Object.assign(world, fresh);
      world.screen = 'play';
      showBanner(world, 'KICK-OFF', 'Meridian Harbour vs Cinder Rovers — Stadion Senja', 2.4);
    }
    return;
  }
  if (actionPressed(input, 'pause')) togglePause(world);
  if (world.paused) return;

  // Half-time pause: the whistle has blown, teams swap ends, then resume.
  if (world.halftimeTimer > 0) {
    world.halftimeTimer -= dt;
    if (world.halftimeTimer <= 0) {
      resetPositions(world, true);
      showBanner(world, 'SECOND HALF', 'Meridian Harbour now attack the left goal', 2.2);
      sfx.whistle(false);
    }
    return;
  }
  if (world.kickoffFreeze > 0) {
    world.kickoffFreeze -= dt;
    return;
  }

  // The clock only runs while the ball is in play.
  world.clock += CLOCK_RATE * dt;
  const minutes = world.clock / 60;
  const changed = stepWeather(world.weather, minutes, dt, () => sfx.thunder());
  if (changed) setRainLevel(world.weather.phase);

  if (!world.goldenGoal && world.half === 1 && minutes >= HALF_MINUTES) {
    world.clock = HALF_MINUTES * 60;
    endHalf(world);
    return;
  }
  if (!world.goldenGoal && world.half === 2 && minutes >= FULL_MINUTES) {
    world.clock = FULL_MINUTES * 60;
    endMatch(world);
    return;
  }
  if (world.goldenGoal && minutes >= FULL_MINUTES + 15) {
    // Still level after 15 extra minutes: the draw stands.
    endMatch(world);
    return;
  }

  // Possession stat: who holds the ball this step.
  if (world.ball.owner) world.stats.possession[world.ball.owner.team] += dt;

  // --- the controlled player ---
  const me = controlledPlayer(world);
  const move = readMove(input);
  const sprinting = actionHeld(input, 'sprint');
  if (me && world.ball.owner !== me) {
    // Move toward the ball when the player steers; otherwise hold shape.
  }
  if (me) {
    const tx = me.x + move.x * 60;
    const ty = me.y + move.y * 60;
    if (move.x !== 0 || move.y !== 0) movePlayer(world, me, tx, ty, dt, sprinting);
    else {
      me.vx *= 0.86;
      me.vy *= 0.86;
      me.x += me.vx * dt;
      me.y += me.vy * dt;
      clampPlayer(me);
      me.stamina = Math.min(PLAYER.staminaMax, me.stamina + PLAYER.regen * dt);
    }
    // Pass, shoot, switch.
    if (actionPressed(input, 'pass') && world.ball.owner === me) doPass(world, me);
    if (actionPressed(input, 'switchPlayer')) {
      const outfield = homePlayers(world).filter((p) => p.role !== 'GK' && p.id !== me.id);
      const next = nearestTo(outfield, world.ball.x, world.ball.y);
      if (next) world.controlledId = next.id;
    }
    if (actionHeld(input, 'shoot') && world.ball.owner === me) {
      world.charging = true;
      world.charge = Math.min(1, world.charge + dt / 0.9);
    } else if (world.charging) {
      world.charging = false;
      if (world.ball.owner === me) doShoot(world, me, world.charge);
      world.charge = 0;
    }
  }

  // --- everyone else runs the AI ---
  for (const p of world.players) {
    if (me && p.id === me.id) continue;
    stepAI(world, p, dt);
  }

  // Away keeper and outfielders pass on their own timer when in possession.
  world.aiPassTimer += dt;

  tryTackles(world);
  stepBall(world, dt);
  tryClaims(world);
  updateControl(world);
}
