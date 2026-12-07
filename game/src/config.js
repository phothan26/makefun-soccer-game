// MONSOON DERBY — shared constants for the night match at Stadion Senja.
// All sizes are in canvas pixels; the canvas is fixed at 1280 x 720.

export const VIEW = { width: 1280, height: 720 };

// The pitch sits inside the grandstand ring. Goals stand on the left and
// right touchlines, centred on the halfway line's height.
export const PITCH = { x: 104, y: 104, w: 1072, h: 512 };
export const GOAL = { mouth: 150, depth: 30, bar: 46 };
export const BALL_R = 8;

// A full match is 90 game-minutes played in about 5 real minutes, so one
// real second advances the game clock by this many game-seconds.
export const CLOCK_RATE = 18;
export const HALF_MINUTES = 45;
export const FULL_MINUTES = 90;

export const TEAMS = {
  home: {
    key: 'home',
    name: 'MERIDIAN HARBOUR',
    short: 'MER',
    kit: '#0f8f8a',
    trim: '#e8f6f3',
    shorts: '#0b3d4a',
    attackDir: 1,
  },
  away: {
    key: 'away',
    name: 'CINDER ROVERS',
    short: 'CIN',
    kit: '#e0641f',
    trim: '#fff3e0',
    shorts: '#4a1f08',
    attackDir: -1,
  },
};

// Rain phases, in order through the match. Each phase changes the ball's
// skid, the splash density and the crowd's umbrellas.
export const RAIN_PHASES = [
  { key: 'drizzle', label: 'DRIZZLE', drops: 90, skid: 1.0, splash: 0.25, tint: 0.05 },
  { key: 'steady', label: 'STEADY RAIN', drops: 220, skid: 1.08, splash: 0.55, tint: 0.10 },
  { key: 'downpour', label: 'DOWNPOUR', drops: 420, skid: 1.25, splash: 1.0, tint: 0.16 },
  { key: 'easing', label: 'EASING', drops: 130, skid: 1.05, splash: 0.4, tint: 0.07 },
];

// Game-clock minutes at which the rain shifts phase (and lightning strikes).
export const RAIN_CHANGE_MINUTES = [12, 28, 60];

// Movement and stamina tuning.
export const PLAYER = {
  radius: 13,
  jogSpeed: 148,
  sprintSpeed: 228,
  accel: 900,
  staminaMax: 100,
  sprintDrain: 26,
  pressDrain: 10,
  regen: 14,
  exhaustedBelow: 18,
};

// Ball tuning. Wet grass lowers rolling friction, so passes skid further.
export const BALL = {
  friction: 62,
  puddleFriction: 190,
  passSpeed: 430,
  shotBase: 470,
  shotCharge: 420,
  gravity: 950,
  maxRise: 300,
};

// FLOW: consecutive completed passes before a turnover. A full chain
// supercharges the next shot.
export const FLOW_MAX = 5;
export const FLOW_SHOT_BONUS = 1.18;

export const KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  pass: ['KeyX', 'KeyK'],
  shoot: ['KeyC', 'KeyL'],
  sprint: ['KeyZ', 'KeyJ'],
  switchPlayer: ['Space'],
  pause: ['KeyP'],
  mute: ['KeyM'],
  restart: ['KeyR'],
  start: ['Enter'],
};
