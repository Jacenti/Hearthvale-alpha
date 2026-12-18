// Hearthvale sound effects: short, gentle blips synthesised with WebAudio. No files, no music.
const KEY = 'hv-muted';
let ctx = null, master = null, noiseBuf = null;
let muted = false;
try { muted = localStorage.getItem(KEY) === '1'; } catch { /* no storage */ }

let volume = 1;   // 0..1, from the volume slider
try { const v = parseFloat(localStorage.getItem('hv-vol-sfx')); if (v >= 0 && v <= 1) volume = v; } catch { /* no storage */ }
export function getVolume() { return volume; }
export function setVolume(v) {
  volume = Math.max(0, Math.min(1, v));
  try { localStorage.setItem('hv-vol-sfx', String(volume)); } catch { /* ignore */ }
  if (master) master.gain.value = 0.35 * volume;
}
export function isMuted() { return muted; }
export function setMuted(on) {
  muted = !!on;
  try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* ignore */ }
}

function audio() {
  if (!ctx) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.35 * volume; master.connect(ctx.destination);
    const n = ctx.sampleRate;   // one second of white noise, reused
    noiseBuf = ctx.createBuffer(1, n, n);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

// An envelope: quick attack, exponential fade
function env(t, vol, attack, dur) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(master);
  return g;
}
// A tone: f0 sliding to f1
function tone(t, { f0, f1 = f0, wave = 'sine', vol = 0.3, attack = 0.005, dur = 0.2 }) {
  const o = ctx.createOscillator();
  o.type = wave;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.connect(env(t, vol, attack, dur));
  o.start(t); o.stop(t + dur + 0.02);
}
// Filtered noise: a thud, a scrape or a splash
function noise(t, { type = 'lowpass', f0 = 800, f1 = f0, q = 1, vol = 0.3, attack = 0.003, dur = 0.15 }) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  s.connect(f); f.connect(env(t, vol, attack, dur));
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
// A short run of notes (frequencies), each `step` seconds apart
function notes(t, fs, step, opts) { fs.forEach((f, i) => tone(t + i * step, { f0: f, ...opts })); }

const SFX = {
  chop(t) { noise(t, { type: 'bandpass', f0: 900, q: 2, vol: 0.5, dur: 0.09 }); tone(t, { f0: 220, f1: 140, wave: 'triangle', vol: 0.25, dur: 0.08 }); },
  mine(t) { tone(t, { f0: 1900, f1: 1500, wave: 'square', vol: 0.06, dur: 0.12 }); tone(t, { f0: 2850, wave: 'sine', vol: 0.08, dur: 0.25 }); noise(t, { type: 'highpass', f0: 2500, vol: 0.15, dur: 0.05 }); },
  fish(t) { noise(t, { type: 'bandpass', f0: 1600, f1: 400, q: 1.5, vol: 0.35, attack: 0.01, dur: 0.35 }); tone(t + 0.02, { f0: 600, f1: 260, vol: 0.12, dur: 0.18 }); },
  pick(t) { tone(t, { f0: 500, f1: 900, wave: 'triangle', vol: 0.18, dur: 0.08 }); noise(t, { type: 'highpass', f0: 3000, vol: 0.08, dur: 0.04 }); },
  hit(t) { noise(t, { type: 'lowpass', f0: 1400, f1: 300, vol: 0.5, dur: 0.12 }); tone(t, { f0: 160, f1: 70, wave: 'triangle', vol: 0.35, dur: 0.12 }); },
  miss(t) { noise(t, { type: 'bandpass', f0: 2400, f1: 900, q: 3, vol: 0.2, attack: 0.03, dur: 0.18 }); },
  hurt(t) { tone(t, { f0: 330, f1: 180, wave: 'sawtooth', vol: 0.12, dur: 0.18 }); noise(t, { type: 'lowpass', f0: 700, vol: 0.25, dur: 0.1 }); },
  level(t) {
    const C = [523.25, 659.25, 783.99];
    notes(t, C, 0.1, { wave: 'triangle', vol: 0.22, dur: 0.18 });
    tone(t + 0.3, { f0: 1046.5, wave: 'triangle', vol: 0.24, dur: 0.6 });
    tone(t + 0.3, { f0: 783.99, wave: 'sine', vol: 0.12, dur: 0.6 });
    tone(t + 0.3, { f0: 659.25, wave: 'sine', vol: 0.1, dur: 0.6 });
  },
  coins(t) { for (let i = 0; i < 4; i++) tone(t + i * 0.05 + Math.random() * 0.015, { f0: 2200 + Math.random() * 900, wave: 'sine', vol: 0.1, dur: 0.12 }); },
  eat(t) { for (let i = 0; i < 3; i++) noise(t + i * 0.11, { type: 'bandpass', f0: 1100 - i * 150, q: 1.2, vol: 0.3, dur: 0.07 }); },
  roar(t) {
    // A low growl: two detuned saws through a closing lowpass, shaken by a slow wobble
    const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(180, t + 1.1);
    const g = env(t, 0.32, 0.12, 1.15); f.connect(g);
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 23; lg.gain.value = 9; lfo.connect(lg);
    for (const [f0, f1] of [[92, 58], [97, 61]]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 1.1);
      lg.connect(o.frequency); o.connect(f); o.start(t); o.stop(t + 1.2);
    }
    lfo.start(t); lfo.stop(t + 1.2);
    noise(t, { type: 'lowpass', f0: 500, f1: 150, vol: 0.25, attack: 0.1, dur: 1.0 });
  },
  warden(t) {
    tone(t, { f0: 70, f1: 32, wave: 'sine', vol: 0.6, attack: 0.004, dur: 0.9 });
    tone(t, { f0: 140, f1: 60, wave: 'triangle', vol: 0.18, dur: 0.35 });
    noise(t, { type: 'lowpass', f0: 600, f1: 90, vol: 0.45, dur: 0.6 });
    noise(t + 0.18, { type: 'bandpass', f0: 1200, q: 2, vol: 0.06, dur: 0.4 });   // grit settling
  },
  job(t) {
    tone(t, { f0: 1318.5, wave: 'sine', vol: 0.18, dur: 0.5 });
    tone(t + 0.09, { f0: 1975.5, wave: 'sine', vol: 0.16, dur: 0.7 });
    tone(t + 0.09, { f0: 3951, wave: 'sine', vol: 0.04, dur: 0.4 });
  },
  click(t) { tone(t, { f0: 1400, f1: 900, wave: 'triangle', vol: 0.08, dur: 0.04 }); },
};

export function sfx(name) {
  if (muted || !SFX[name]) return;
  try {
    if (!audio()) return;
    SFX[name](ctx.currentTime + 0.01);
  } catch { /* sound is never worth an error */ }
}
