// MONSOON DERBY — everything the eye sees: the night stadium, the wet
// pitch, the players, the ball, the rain and the crowd. All drawing is
// procedural; no image assets exist.

import { VIEW, PITCH, GOAL, BALL_R, TEAMS, FLOW_MAX } from './config.js';
import { makeRng, range, clamp } from './rng.js';
import { clockText, controlledPlayer } from './world.js';
import { phaseDef } from './weather.js';

// On-screen buttons, in canvas coordinates, for the mouse handler.
export const BUTTONS = {
  start: { x: 490, y: 500, w: 300, h: 64 },
  restart: { x: 490, y: 560, w: 300, h: 56 },
  mute: { x: 1180, y: 8, w: 88, h: 34 },
  pause: { x: 1080, y: 8, w: 88, h: 34 },
};

// The crowd is generated once per seed and cached.
const crowdCache = new Map();
function crowdFor(seed) {
  if (crowdCache.has(seed)) return crowdCache.get(seed);
  const rng = makeRng(seed ^ 0x51ab);
  const dots = [];
  const palette = ['#ffd9a0', '#ffe9c9', '#cfe8ff', '#ffb08a', '#e8e8e8', '#9fd8c9', '#f2c14e', '#d98a8a'];
  const umbrella = ['#e0641f', '#0f8f8a', '#f2c14e', '#7a5fd0', '#d94f4f'];
  // Ring the stands: top, bottom, left and right of the pitch.
  const zones = [
    { x0: 8, y0: 8, x1: 1272, y1: 96 },
    { x0: 8, y0: 624, x1: 1272, y1: 712 },
    { x0: 8, y0: 104, x1: 96, y1: 616 },
    { x0: 1184, y0: 104, x1: 1272, y1: 616 },
  ];
  for (const z of zones) {
    const count = Math.floor(((z.x1 - z.x0) * (z.y1 - z.y0)) / 260);
    for (let i = 0; i < count; i += 1) {
      dots.push({
        x: range(rng, z.x0, z.x1),
        y: range(rng, z.y0, z.y1),
        c: palette[Math.floor(rng() * palette.length)],
        r: range(rng, 1.6, 2.8),
        umb: rng() < 0.34 ? umbrella[Math.floor(rng() * umbrella.length)] : null,
        ph: rng() * Math.PI * 2,
      });
    }
  }
  crowdCache.set(seed, dots);
  return dots;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, world) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, '#0a1626');
  g.addColorStop(0.5, '#0d2033');
  g.addColorStop(1, '#081222');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Floodlight towers at the four corners of the stand ring.
  const towers = [
    [70, 70], [1210, 70], [70, 650], [1210, 650],
  ];
  for (const [tx, ty] of towers) {
    const glow = ctx.createRadialGradient(tx, ty, 4, tx, ty, 120);
    glow.addColorStop(0, 'rgba(255,244,200,0.85)');
    glow.addColorStop(0.25, 'rgba(255,244,200,0.22)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(tx - 120, ty - 120, 240, 240);
    ctx.fillStyle = '#e8e4d0';
    ctx.fillRect(tx - 3, ty - 26, 6, 30);
    ctx.fillStyle = '#fff8d8';
    ctx.beginPath();
    ctx.arc(tx, ty - 28, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // The crowd, with umbrellas, jumping when the excitement is high.
  const dots = crowdFor(world.seed);
  const excite = world.crowdExcite;
  for (const d of dots) {
    const jump = excite > 0.05 ? Math.abs(Math.sin(world.time * 9 + d.ph)) * excite * 7 : 0;
    if (d.umb) {
      ctx.fillStyle = d.umb;
      ctx.beginPath();
      ctx.arc(d.x, d.y - 3 - jump, 4.5, Math.PI, 0);
      ctx.fill();
    }
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x, d.y - jump, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Advertising boards around the pitch.
  const boards = [
    { x: PITCH.x, y: PITCH.y - 16, w: PITCH.w, h: 12 },
    { x: PITCH.x, y: PITCH.y + PITCH.h + 4, w: PITCH.w, h: 12 },
  ];
  const adText = ['STADION SENJA', 'MERIDIAN HARBOUR FC', 'MONSOON DERBY', 'CINDER ROVERS'];
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < boards.length; i += 1) {
    const b = boards[i];
    ctx.fillStyle = i === 0 ? '#0f8f8a' : '#e0641f';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (let k = 0; k < 4; k += 1) {
      ctx.fillText(adText[(i * 2 + k) % adText.length], b.x + (k + 0.5) * (b.w / 4), b.y + b.h / 2);
    }
  }
}

function drawPitch(ctx, world) {
  // Wet grass: alternating mowing stripes with a floodlit sheen.
  const stripeW = PITCH.w / 12;
  for (let i = 0; i < 12; i += 1) {
    const grad = ctx.createLinearGradient(PITCH.x + i * stripeW, 0, PITCH.x + (i + 1) * stripeW, 0);
    const base = i % 2 === 0 ? '#14603a' : '#115231';
    grad.addColorStop(0, base);
    grad.addColorStop(0.5, '#1a7a48');
    grad.addColorStop(1, base);
    ctx.fillStyle = grad;
    ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.h);
  }
  // Floodlit sheen across the middle.
  const sheen = ctx.createRadialGradient(640, 360, 60, 640, 360, 620);
  sheen.addColorStop(0, 'rgba(255,250,210,0.10)');
  sheen.addColorStop(1, 'rgba(255,250,210,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Glossy puddles.
  for (const p of world.weather.puddles) {
    const pg = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.rx);
    pg.addColorStop(0, 'rgba(190,220,255,0.34)');
    pg.addColorStop(0.7, 'rgba(140,180,230,0.18)');
    pg.addColorStop(1, 'rgba(140,180,230,0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,235,255,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx * 0.92, p.ry * 0.88, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Chalk lines, glowing in the floodlights.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();
  // Penalty boxes and arcs, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const s = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + s * 150), PITCH.y + 96, 150, PITCH.h - 192);
    ctx.strokeRect(Math.min(x0, x0 + s * 62), PITCH.y + PITCH.h / 2 - 92, 62, 184);
    ctx.beginPath();
    ctx.arc(x0 + s * 150, PITCH.y + PITCH.h / 2, 62, side === 0 ? -Math.PI / 3.4 : Math.PI - Math.PI / 3.4, side === 0 ? Math.PI / 3.4 : Math.PI + Math.PI / 3.4);
    ctx.stroke();
  }
  // Corner arcs.
  ctx.lineWidth = 2;
  for (const [cx, cy, a0] of [
    [PITCH.x, PITCH.y, 0],
    [PITCH.x + PITCH.w, PITCH.y, Math.PI / 2],
    [PITCH.x, PITCH.y + PITCH.h, -Math.PI / 2],
    [PITCH.x + PITCH.w, PITCH.y + PITCH.h, Math.PI],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
  drawGoals(ctx);
}

function drawGoals(ctx) {
  const cy = PITCH.y + PITCH.h / 2;
  for (const side of [0, 1]) {
    const outer = side === 0 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.w;
    const inner = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const x0 = Math.min(outer, inner);
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x0, cy - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x0 + (GOAL.depth * i) / 5, cy - GOAL.mouth / 2);
      ctx.lineTo(x0 + (GOAL.depth * i) / 5, cy + GOAL.mouth / 2);
      ctx.stroke();
    }
    for (let i = 1; i < 7; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x0, cy - GOAL.mouth / 2 + (GOAL.mouth * i) / 7);
      ctx.lineTo(x0 + GOAL.depth, cy - GOAL.mouth / 2 + (GOAL.mouth * i) / 7);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(outer, cy - GOAL.mouth / 2);
    ctx.lineTo(outer, cy + GOAL.mouth / 2);
    ctx.moveTo(inner, cy - GOAL.mouth / 2);
    ctx.lineTo(outer, cy - GOAL.mouth / 2);
    ctx.moveTo(inner, cy + GOAL.mouth / 2);
    ctx.lineTo(outer, cy + GOAL.mouth / 2);
    ctx.stroke();
  }
}

function drawPlayer(ctx, world, p, controlled) {
  const team = TEAMS[p.team];
  // Long soft shadow from the floodlights.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(p.x + 9, p.y + 13, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Control ring under the steered player.
  if (controlled) {
    ctx.strokeStyle = p.team === 'home' ? '#7dfcd6' : '#ffd27d';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 4, 19, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Body: smooth rounded kit figure with trim and number.
  const slipTilt = p.slip > 0 ? 0.5 : 0;
  ctx.save();
  ctx.translate(p.x, p.y - (p.slip > 0 ? 2 : 0));
  ctx.rotate(slipTilt);
  const body = ctx.createRadialGradient(-4, -5, 2, 0, 0, 15);
  body.addColorStop(0, team.kit);
  body.addColorStop(1, team.shorts);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, PLAYER_R - 1, 0, Math.PI * 2);
  ctx.stroke();
  // Head.
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath();
  ctx.arc(Math.cos(p.face) * 3, Math.sin(p.face) * 3 - 4, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), 0, 3);
  ctx.restore();
  // Stamina bar above the controlled player; a thin one for everyone else
  // when they are running low.
  if (controlled || p.stamina < 35) {
    const w = 34;
    const frac = p.stamina / 100;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, p.x - w / 2, p.y - 30, w, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#7dfcd6' : frac > 0.25 ? '#f2c14e' : '#e05252';
    rr(ctx, p.x - w / 2 + 1, p.y - 29, (w - 2) * frac, 3, 1.5);
    ctx.fill();
  }
}
const PLAYER_R = 13;

function drawBall(ctx, world) {
  const ball = world.ball;
  const z = ball.z;
  const lift = z * 0.55;
  // Motion trail.
  for (let i = 0; i < ball.trail.length; i += 1) {
    const t = ball.trail[i];
    const a = (i / ball.trail.length) * 0.35;
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y - t.z * 0.55, 3 + (i / ball.trail.length) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Water spray where a skidding ball crosses a puddle.
  for (const s of ball.spray) {
    ctx.strokeStyle = `rgba(200,225,255,${(s.t / 0.35 * 0.8).toFixed(2)})`;
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 3; k += 1) {
      const a = s.a + k * 1.1;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x + Math.cos(a) * 14, s.y + Math.sin(a) * 8);
      ctx.stroke();
    }
  }
  // Shadow stays on the grass; the ball rises above it.
  const shadowScale = Math.max(0.45, 1 - z / 420);
  ctx.fillStyle = `rgba(0,0,0,${(0.4 * shadowScale).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, 9 * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const bx = ball.x;
  const by = ball.y - lift;
  const r = BALL_R + z * 0.02;
  const bg = ctx.createRadialGradient(bx - 3, by - 4, 1, bx, by, r + 1);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(1, '#c9d4dd');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,60,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Panels.
  ctx.fillStyle = '#22303c';
  ctx.beginPath();
  ctx.arc(bx, by, 2.4, 0, Math.PI * 2);
  ctx.fill();
  for (let k = 0; k < 4; k += 1) {
    const a = (k / 4) * Math.PI * 2 + 0.6;
    ctx.beginPath();
    ctx.arc(bx + Math.cos(a) * (r - 2.5), by + Math.sin(a) * (r - 2.5), 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- rain, lightning and HUD ----

function drawRain(ctx, world) {
  const phase = phaseDef(world.weather);
  const t = world.time;
  ctx.strokeStyle = 'rgba(190,215,255,0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  const count = phase.drops;
  for (let i = 0; i < count; i += 1) {
    const d = world.weather.drops[i];
    const y = ((d.y + d.speed * t) % 740) - 10;
    const x = d.x + d.drift * ((y + 10) / 740);
    ctx.moveTo(x, y);
    ctx.lineTo(x + d.drift * 0.028, y + d.len);
  }
  ctx.stroke();
  // Splash rings on the wet grass.
  ctx.strokeStyle = 'rgba(200,225,255,0.30)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 42; i += 1) {
    const d = world.weather.drops[i * 3];
    const cyc = ((t * 1.4 + i * 0.37) % 1);
    const sx = d.x * 0.9 + 60;
    const sy = PITCH.y + ((d.y * 0.7 + i * 53) % PITCH.h);
    ctx.beginPath();
    ctx.ellipse(sx, sy, 3 + cyc * 9, (3 + cyc * 9) * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Night rain tint.
  ctx.fillStyle = `rgba(30,60,110,${phase.tint})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Lightning flash.
  if (world.weather.flash > 0) {
    ctx.fillStyle = `rgba(235,242,255,${(world.weather.flash * 0.28).toFixed(2)})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }
}

function drawScoreboard(ctx, world) {
  const w = 560;
  const x = (VIEW.width - w) / 2;
  const y = 10;
  ctx.fillStyle = 'rgba(6,18,32,0.88)';
  rr(ctx, x, y, w, 58, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, 58, 10);
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7dfcd6';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(TEAMS.home.short, x + 168, y + 21);
  ctx.fillStyle = '#ffb08a';
  ctx.textAlign = 'left';
  ctx.fillText(TEAMS.away.short, x + w - 168, y + 21);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${world.score.home} – ${world.score.away}`, x + w / 2, y + 23);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#cfe8ff';
  const halfLabel = world.goldenGoal ? 'GOLDEN GOAL' : world.half === 1 ? '1ST HALF' : '2ND HALF';
  ctx.fillText(`${clockText(world)}  •  ${halfLabel}  •  ${phaseDef(world.weather).label}`, x + w / 2, y + 48);
  // Crowd reaction line under the board.
  if (world.crowdMood) {
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = '#ffd76a';
    ctx.fillText(world.crowdMood, x + w / 2, y + 82);
  }
  // Mute / pause buttons, top right.
  for (const [key, b] of [['mute', BUTTONS.mute], ['pause', BUTTONS.pause]]) {
    ctx.fillStyle = 'rgba(6,18,32,0.8)';
    rr(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(key === 'mute' ? 'MUTE' : 'PAUSE', b.x + b.w / 2, b.y + b.h / 2 + 1);
  }
}

function drawFlow(ctx, world) {
  const x = 24;
  const y = VIEW.height - 66;
  ctx.fillStyle = 'rgba(6,18,32,0.82)';
  rr(ctx, x, y, 250, 52, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`FLOW ×${world.flow}`, x + 14, y + 17);
  for (let i = 0; i < FLOW_MAX; i += 1) {
    ctx.fillStyle = i < world.flow ? '#f2c14e' : 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(x + 108 + i * 22, y + 17, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#9fd8c9';
  const avg = Math.round(world.players.filter((p) => p.team === 'home').reduce((s, p) => s + p.stamina, 0) / 5);
  ctx.fillText(`Team stamina ${avg}%  •  Best chain ×${world.flowBest}`, x + 14, y + 40);
}

function drawRainGauge(ctx, world) {
  const w = 250;
  const x = VIEW.width - w - 24;
  const y = VIEW.height - 66;
  const phase = phaseDef(world.weather);
  ctx.fillStyle = 'rgba(6,18,32,0.82)';
  rr(ctx, x, y, w, 52, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`RAIN: ${phase.label}`, x + 14, y + 16);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rr(ctx, x + 14, y + 32, w - 28, 8, 4);
  ctx.fill();
  ctx.fillStyle = '#7db8ff';
  rr(ctx, x + 14, y + 32, (w - 28) * world.weather.phaseProgress, 8, 4);
  ctx.fill();
  // Pitch minimap with player dots, above the gauge.
  const mw = 200;
  const mh = 74;
  const mx = VIEW.width - mw - 24;
  const my = y - mh - 10;
  ctx.fillStyle = 'rgba(6,18,32,0.82)';
  rr(ctx, mx, my, mw, mh, 8);
  ctx.fill();
  const px = mx + 10;
  const py = my + 8;
  const pw = mw - 20;
  const ph = mh - 16;
  ctx.fillStyle = '#14603a';
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px, py, pw, ph);
  ctx.beginPath();
  ctx.moveTo(px + pw / 2, py);
  ctx.lineTo(px + pw / 2, py + ph);
  ctx.stroke();
  for (const p of world.players) {
    ctx.fillStyle = TEAMS[p.team].kit;
    ctx.beginPath();
    ctx.arc(px + ((p.x - PITCH.x) / PITCH.w) * pw, py + ((p.y - PITCH.y) / PITCH.h) * ph, p.team === 'home' ? 3.4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px + ((world.ball.x - PITCH.x) / PITCH.w) * pw, py + ((world.ball.y - PITCH.y) / PITCH.h) * ph, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawShotPower(ctx, world) {
  if (!world.charging) return;
  const w = 300;
  const x = (VIEW.width - w) / 2;
  const y = VIEW.height - 116;
  ctx.fillStyle = 'rgba(6,18,32,0.85)';
  rr(ctx, x, y, w, 30, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('SHOT POWER', x + 12, y + 15);
  const bw = w - 128;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rr(ctx, x + 112, y + 9, bw, 12, 6);
  ctx.fill();
  const grad = ctx.createLinearGradient(x + 112, 0, x + 112 + bw, 0);
  grad.addColorStop(0, '#7dfcd6');
  grad.addColorStop(0.6, '#f2c14e');
  grad.addColorStop(1, '#e05252');
  ctx.fillStyle = grad;
  rr(ctx, x + 112, y + 9, Math.max(6, bw * world.charge), 12, 6);
  ctx.fill();
}

function drawBanner(ctx, world) {
  if (!world.banner) return;
  const b = world.banner;
  const cx = VIEW.width / 2;
  const cy = 300;
  const alpha = Math.min(1, b.t / 0.25) * (b.t > b.dur - 0.4 ? Math.max(0, (b.dur - b.t) / 0.4) : 1);
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  if (b.title === 'GOAL!') {
    const flare = ctx.createRadialGradient(cx, cy, 10, cx, cy, 420);
    flare.addColorStop(0, 'rgba(255,220,120,0.5)');
    flare.addColorStop(1, 'rgba(255,220,120,0)');
    ctx.fillStyle = flare;
    ctx.fillRect(cx - 420, cy - 420, 840, 840);
  }
  ctx.fillStyle = 'rgba(6,18,32,0.82)';
  const w = Math.max(420, ctx.measureText(b.title).width + 120);
  rr(ctx, cx - 260, cy - 58, 520, 116, 14);
  ctx.fill();
  ctx.strokeStyle = b.title === 'GOAL!' ? '#ffd76a' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  rr(ctx, cx - 260, cy - 58, 520, 116, 14);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = b.title === 'GOAL!' ? '#ffd76a' : '#ffffff';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText(b.title, cx, cy - 12);
  ctx.fillStyle = '#cfe8ff';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText(b.sub, cx, cy + 32);
  ctx.restore();
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(4,10,20,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7dfcd6';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText('STADION SENJA  •  NIGHT DERBY IN THE MONSOON', VIEW.width / 2, 128);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 74px system-ui, sans-serif';
  ctx.fillText('MONSOON DERBY', VIEW.width / 2, 196);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('Meridian Harbour  vs  Cinder Rovers', VIEW.width / 2, 248);
  ctx.fillStyle = '#cfe8ff';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('Rain changes the game: passes skid further, shots stay low, flooded patches slow the ball', VIEW.width / 2, 300);
  ctx.fillText('and a sprint on standing water can end in a slip. Chain passes to build FLOW —', VIEW.width / 2, 326);
  ctx.fillText('a full chain supercharges your next shot. Five minutes, golden goal if level.', VIEW.width / 2, 352);
  ctx.fillStyle = '#ffffff';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Move  Arrows / WASD      Pass  X      Shoot (hold to charge)  C      Sprint  Z', VIEW.width / 2, 412);
  ctx.fillText('Switch player  Space      Pause  P      Mute  M      Restart  R', VIEW.width / 2, 440);
  const b = BUTTONS.start;
  ctx.fillStyle = '#0f8f8a';
  rr(ctx, b.x, b.y, b.w, b.h, 12);
  ctx.fill();
  ctx.strokeStyle = '#7dfcd6';
  ctx.lineWidth = 2;
  rr(ctx, b.x, b.y, b.w, b.h, 12);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('KICK OFF  —  press Enter', b.x + b.w / 2, b.y + b.h / 2);
}

function drawFulltime(ctx, world) {
  ctx.fillStyle = 'rgba(4,10,20,0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const w = 640;
  const x = (VIEW.width - w) / 2;
  const y = 92;
  ctx.fillStyle = 'rgba(8,22,38,0.95)';
  rr(ctx, x, y, w, 500, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, 500, 16);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW.width / 2, y + 48);
  const result = world.winner
    ? `${TEAMS[world.winner].name} WIN THE DERBY`
    : 'THE DERBY ENDS LEVEL';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText(result, VIEW.width / 2, y + 92);
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(`${TEAMS.home.short}  ${world.score.home} – ${world.score.away}  ${TEAMS.away.short}`, VIEW.width / 2, y + 146);
  ctx.textAlign = 'left';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#cfe8ff';
  let rowY = y + 206;
  ctx.fillText('Goalscorers', x + 40, rowY);
  rowY += 28;
  if (world.scorers.length === 0) {
    ctx.fillStyle = '#8fb4c9';
    ctx.fillText('No goals — a goalless night in the rain.', x + 40, rowY);
    rowY += 28;
  }
  for (const s of world.scorers) {
    ctx.fillStyle = s.team === 'home' ? '#7dfcd6' : '#ffb08a';
    ctx.fillText(`${s.name}  ${s.minute}'`, x + 40, rowY);
    rowY += 26;
  }
  rowY += 8;
  const st = world.stats;
  const possTotal = Math.max(1, st.possession.home + st.possession.away);
  const possHome = Math.round((st.possession.home / possTotal) * 100);
  const passAcc = (team) => (st.passes[team] === 0 ? 100 : Math.round((st.passesDone[team] / st.passes[team]) * 100));
  const rows = [
    ['Possession', `${possHome}% – ${100 - possHome}%`],
    ['Shots (on target)', `${st.shots.home} (${st.onTarget.home})  –  ${st.shots.away} (${st.onTarget.away})`],
    ['Pass accuracy', `${passAcc('home')}%  –  ${passAcc('away')}%`],
    ['Best FLOW chain', `×${world.flowBest}`],
  ];
  for (const [label, value] of rows) {
    ctx.fillStyle = '#8fb4c9';
    ctx.fillText(label, x + 40, rowY);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w - 40, rowY);
    ctx.textAlign = 'left';
    rowY += 28;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('Press R to play again', VIEW.width / 2, y + 500 - 24);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(4,10,20,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAUSED', VIEW.width / 2, 320);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#cfe8ff';
  ctx.fillText('Press P to resume — the rain waits for no one.', VIEW.width / 2, 372);
}

// ---- main render ----

export function render(ctx, world) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawStands(ctx, world);
  drawPitch(ctx, world);
  const me = controlledPlayer(world);
  for (const p of world.players) {
    drawPlayer(ctx, world, p, me !== null && p.id === me.id && world.screen === 'play');
  }
  drawBall(ctx, world);
  drawRain(ctx, world);
  drawScoreboard(ctx, world);
  if (world.screen === 'play') {
    drawFlow(ctx, world);
    drawRainGauge(ctx, world);
    drawShotPower(ctx, world);
  }
  drawBanner(ctx, world);
  if (world.screen === 'title') drawTitle(ctx, world);
  if (world.screen === 'fulltime') drawFulltime(ctx, world);
  if (world.paused && world.screen === 'play') drawPaused(ctx);
}
