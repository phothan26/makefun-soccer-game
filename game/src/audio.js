// Synthesised sound, WebAudio only — no audio files. Rain patter follows
// the rain phase, kicks thud, goals swell into a crowd roar, the referee
// whistles at kick-off, half-time and full time, and lightning rolls in
// as distant thunder. Everything is guarded: if audio is unavailable the
// game plays on in silence.

let ctx = null;
let master = null;
let rainGain = null;
let rainSource = null;
let muted = false;

function ensureContext() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);
    startRainLoop();
  } catch {
    ctx = null;
  }
  return ctx;
}

function noiseBuffer(seconds, lowpass) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i += 1) {
    const white = Math.random() * 2 - 1;
    last = last + lowpass * (white - last);
    data[i] = last * 2.2;
  }
  return buf;
}

function startRainLoop() {
  try {
    rainSource = ctx.createBufferSource();
    rainSource.buffer = noiseBuffer(2.5, 0.24);
    rainSource.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2400;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.0;
    rainSource.connect(filter);
    filter.connect(rainGain);
    rainGain.connect(master);
    rainSource.start();
  } catch {
    rainGain = null;
  }
}

/** Unlock audio on the first user gesture; safe to call any time. */
export function unlockAudio() {
  const c = ensureContext();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

export function setMuted(value) {
  muted = value;
  if (master && ctx) master.gain.setTargetAtTime(value ? 0 : 0.55, ctx.currentTime, 0.05);
}

export function isMuted() {
  return muted;
}

/** Rain patter density follows the phase: 0 drizzle .. 3 downpour. */
export function setRainLevel(phase) {
  if (!rainGain || !ctx) return;
  const level = [0.035, 0.07, 0.13, 0.09][phase] || 0.07;
  rainGain.gain.setTargetAtTime(level, ctx.currentTime, 0.4);
}

function blip(freq, dur, type, vol, slideTo) {
  if (!ensureContext()) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch {
    // Sound never blocks play.
  }
}

function noiseBurst(dur, vol, freq, type) {
  if (!ensureContext()) return;
  try {
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(dur + 0.1, 0.5);
    const filter = ctx.createBiquadFilter();
    filter.type = type || 'bandpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
    src.stop(t + dur + 0.05);
  } catch {
    // Sound never blocks play.
  }
}

export const sfx = {
  kick(power) {
    blip(120 + power * 60, 0.09, 'sine', 0.25 + power * 0.3, 55);
    noiseBurst(0.06, 0.12 + power * 0.15, 900, 'lowpass');
  },
  pass() {
    blip(190, 0.07, 'sine', 0.2, 90);
  },
  bounce() {
    blip(95, 0.06, 'sine', 0.14, 60);
  },
  whistle(long) {
    blip(2350, long ? 0.55 : 0.22, 'square', 0.12, 2100);
    if (long) setTimeout(() => blip(2350, 0.4, 'square', 0.12, 2100), 220);
  },
  goalRoar() {
    noiseBurst(1.8, 0.5, 700, 'bandpass');
    noiseBurst(1.2, 0.3, 1400, 'highpass');
    blip(660, 0.5, 'sine', 0.1, 990);
  },
  nearMiss() {
    noiseBurst(0.7, 0.28, 900, 'bandpass');
  },
  save() {
    noiseBurst(0.6, 0.3, 800, 'bandpass');
    blip(150, 0.12, 'sine', 0.2, 70);
  },
  thunder() {
    noiseBurst(2.2, 0.32, 120, 'lowpass');
  },
  slip() {
    noiseBurst(0.25, 0.2, 500, 'bandpass');
  },
  flowChant() {
    blip(440, 0.16, 'triangle', 0.1, 554);
    setTimeout(() => blip(554, 0.16, 'triangle', 0.1, 659), 140);
  },
};
