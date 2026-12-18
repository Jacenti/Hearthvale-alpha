// Hearthvale music: three short original loops, synthesised with WebAudio.
// Each tune is written in steps (eighth notes). Note strings: "C4", "-" holds, "." rests.

const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const hz = n => { const m = /^([A-G]#?)(\d)$/.exec(n); return 440 * 2 ** ((NOTE[m[1]] + (+m[2] + 1) * 12 - 69) / 12); };
const seq = s => s.trim().split(/\s+/);

export const TUNES = {
  town: {
    name: 'Hearthvale square', mood: 'calm town theme', bpm: 92, swing: 0.08,
    lead: { wave: 'triangle', vol: 0.16, attack: 0.02, release: 0.35 },
    bass: { wave: 'sine', vol: 0.22, attack: 0.01, release: 0.3 },
    pad: { wave: 'triangle', vol: 0.035 },
    melody: seq(`
      E4 - G4 A4 C5 - B4 A4   G4 - E4 - D4 - . .   E4 - G4 A4 C5 - D5 E5   D5 - - - . . . .
      E5 - D5 C5 A4 - C5 -    G4 - A4 G4 E4 - D4 -  C4 - D4 E4 G4 - A4 G4   C4 - - - . . . .`),
    bassline: seq(`
      C3 - - - G2 - - -   A2 - - - E2 - - -   F2 - - - C3 - - -   G2 - - - G2 - - -
      A2 - - - E2 - - -   F2 - - - G2 - - -   F2 - - - G2 - - -   C3 - - - . . . .`),
    chords: [['C4','E4','G4'],['A3','C4','E4'],['F3','A3','C4'],['G3','B3','D4'],['A3','C4','E4'],['F3','A3','C4'],['F3','A3','D4'],['C4','E4','G4']],
    drums: null,
  },
  deeps: {
    name: 'The Deeps', mood: 'slow cave theme with drips', bpm: 66, echo: 0.42,
    lead: { wave: 'sine', vol: 0.18, attack: 0.06, release: 0.9 },
    bass: { wave: 'triangle', vol: 0.2, attack: 0.2, release: 1.2 },
    pad: { wave: 'sine', vol: 0.045 },
    melody: seq(`
      D4 - - F4 E4 - - -   A3 - - - - - . .   D4 - F4 - G4 - A4 -   E4 - - - - - . .
      F4 - - E4 D4 - - -   C4 - D4 - A3 - - -  A#3 - - A3 G3 - A3 -   D4 - - - - - . .`),
    bassline: seq(`
      D2 - - - - - - -   A#1 - - - - - - -   C2 - - - - - - -   A1 - - - - - - -
      D2 - - - - - - -   F2 - - - - - - -    G1 - - - - - - -   D2 - - - - - - -`),
    chords: [['D3','A3','F4'],['A#2','F3','D4'],['C3','G3','E4'],['A2','E3','C#4'],['D3','A3','F4'],['F3','C4','A4'],['G2','D3','A#3'],['D3','A3','F4']],
    drips: true, drums: null,
  },
  ashen: {
    name: 'Ashen Reach', mood: 'tense, driving theme', bpm: 128,
    lead: { wave: 'sawtooth', vol: 0.075, attack: 0.01, release: 0.18, filter: 1800 },
    bass: { wave: 'square', vol: 0.09, attack: 0.005, release: 0.12, filter: 600 },
    pad: { wave: 'sawtooth', vol: 0.018, filter: 900 },
    melody: seq(`
      E4 . E4 F4 G4 - F4 E4   . . B3 - C4 - B3 .   E4 . E4 F4 A4 - G4 F4   E4 - - - . . . .
      G4 . G4 A4 A#4 - A4 G4  F4 - E4 - F4 - G4 -  E4 . F4 E4 D4 - C4 B3   E4 - - - . . E3 F3`),
    bassline: seq(`
      E2 E2 . E2 E2 . E2 F2   E2 E2 . E2 D2 . C2 B1   E2 E2 . E2 E2 . E2 F2   E2 E2 . E2 B1 . B1 .
      C2 C2 . C2 C2 . C2 D2   D2 D2 . D2 F2 . E2 D2   C2 C2 . C2 B1 . B1 .    E2 E2 . E2 E2 . F2 .`),
    chords: [['E3','B3','G4'],['C3','G3','E4'],['E3','B3','G4'],['B2','F#3','D4'],['C3','G3','E4'],['D3','A3','F4'],['A2','E3','C4'],['E3','B3','G4']],
    drums: { kick: 'x . . . x . . .', snare: '. . x . . . x .', hat: 'x x x x x x x x' },
  },
};

// Port Saltmere: a jolly sea shanty in 6/8 (six steps a bar), an accordion lead over an oom-pah-pah
// bass and squeezebox chords. An original tune.
TUNES.port = {
  name: 'Port Saltmere', mood: 'jolly sea shanty', bpm: 150, bar: 6, swing: 0.06,
  lead: { wave: 'square', vol: 0.06, attack: 0.01, release: 0.12, filter: 2600 },
  bass: { wave: 'triangle', vol: 0.24, attack: 0.005, release: 0.12 },
  pad: { wave: 'sawtooth', vol: 0.018, filter: 1500 },
  stabs: [1, 2, 4, 5],   // chord on the "pah-pah" steps
  melody: seq(`
    D5 - A4 F#4 - A4   D5 - E5 F#5 - D5   B4 - G4 B4 - D5   C#5 - B4 A4 - -
    D5 - A4 F#4 - A4   D5 - E5 F#5 - G5   A5 - F#5 E5 - C#5 D5 - - D5 . .
    G5 - F#5 E5 - D5   F#5 - E5 D5 - A4   B4 - D5 G5 - F#5  E5 - - A4 - -
    G5 - F#5 E5 - D5   F#5 - A5 F#5 - D5  E5 - D5 C#5 - E5  D5 - - - . .`),
  bassline: seq(`
    D3 - - A2 - -   D3 - - A2 - -   G2 - - D3 - -   A2 - - E3 - -
    D3 - - A2 - -   D3 - - A2 - -   A2 - - E3 - -   D3 - - A2 - -
    G2 - - D3 - -   D3 - - A2 - -   G2 - - D3 - -   A2 - - E3 - -
    G2 - - D3 - -   D3 - - A2 - -   A2 - - E3 - -   D3 - - D2 - -`),
  chords: [['D4','F#4','A4'],['D4','F#4','A4'],['G3','B3','D4'],['A3','C#4','E4'],['D4','F#4','A4'],['D4','F#4','A4'],['A3','C#4','E4'],['D4','F#4','A4'],
    ['G3','B3','D4'],['D4','F#4','A4'],['G3','B3','D4'],['A3','C#4','E4'],['G3','B3','D4'],['D4','F#4','A4'],['A3','C#4','E4'],['D4','F#4','A4']],
  drums: { kick: 'x . . x . .', snare: '. . . . . .', hat: '. x x . x x', soft: true },
};

// Which tune plays in each area. A new tune only needs an entry in TUNES and a line here.
export const ZONE_TUNES = {
  deeps1: 'deeps', deeps2: 'deeps', deeps3: 'deeps',
  ashen: 'ashen', lair: 'ashen',
  saltmere: 'port',
  howlwood: 'deeps',   // a dark, hushed wood
};
export const tuneFor = (zone) => ZONE_TUNES[zone] || 'town';

export function createPlayer() {
  let ctx = null, master = null, timer = null, tune = null, step = 0, nextT = 0, volume = 0.7;

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = volume;
    master.connect(ctx.destination);
  }
  function voice(dest, spec, freq, t, dur) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = spec.wave; o.frequency.value = freq;
    let node = o;
    if (spec.filter) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = spec.filter; o.connect(f); node = f; }
    node.connect(g); g.connect(dest);
    const a = spec.attack ?? 0.02, r = spec.release ?? 0.3, v = spec.vol;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.setValueAtTime(v, t + Math.max(a, dur - 0.02));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + r);
    o.start(t); o.stop(t + dur + r + 0.05);
  }
  function noise(dest, t, dur, vol, hp) {
    const len = Math.ceil(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(dest); s.start(t);
  }
  function kick(dest, t) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.25);
  }
  function drip(dest, t) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    const f0 = 900 + Math.random() * 900;
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 2.2, t + 0.06);
    g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.15);
  }
  function holdLen(arr, i) { let n = 1; while (arr[(i + n) % arr.length] === '-' && n < arr.length) n++; return n; }

  function schedule() {
    const T = tune, stepDur = 60 / T.bpm / 2;
    while (nextT < ctx.currentTime + 0.25) {
      const i = step % T.melody.length;
      const t = nextT + (T.swing && i % 2 ? stepDur * T.swing : 0);
      const dest = T.bus;
      const m = T.melody[i];
      if (m !== '-' && m !== '.') voice(dest, T.lead, hz(m), t, holdLen(T.melody, i) * stepDur * 0.9);
      const b = T.bassline[i % T.bassline.length];
      if (b !== '-' && b !== '.') voice(dest, T.bass, hz(b), t, holdLen(T.bassline, i % T.bassline.length) * stepDur * 0.85);
      const bar = T.bar || 8, chord = T.chords && T.chords[Math.floor(i / bar) % T.chords.length];
      if (chord && T.stabs) { if (T.stabs.includes(i % bar)) for (const c of chord) voice(dest, { ...T.pad, attack: 0.01, release: 0.1 }, hz(c), t, stepDur * 0.55); }
      else if (chord && i % bar === 0) for (const c of chord) voice(dest, { ...T.pad, attack: 0.4, release: 0.8 }, hz(c), t, stepDur * (bar - 0.5));
      if (T.drums) {
        const k = i % bar, pat = s => s.split(' ')[k] === 'x', soft = T.drums.soft ? 0.5 : 1;
        if (pat(T.drums.kick)) kick(dest, t);
        if (pat(T.drums.snare)) noise(dest, t, 0.14, 0.12 * soft, 1500);
        if (pat(T.drums.hat)) noise(dest, t, 0.03, 0.04 * soft, 7000);
      }
      if (T.drips && Math.random() < 0.06) drip(dest, t + Math.random() * stepDur);
      nextT += stepDur; step++;
    }
  }

  return {
    play(id) {
      init(); this.stop();
      if (ctx.state === 'suspended') ctx.resume();
      tune = TUNES[id];
      const bus = ctx.createGain(); bus.gain.value = 1;
      if (tune.echo) {
        const d = ctx.createDelay(1), fb = ctx.createGain(); d.delayTime.value = 60 / tune.bpm * 0.75; fb.gain.value = tune.echo;
        bus.connect(d); d.connect(fb); fb.connect(d); d.connect(master);
      }
      bus.connect(master); tune.bus = bus;
      step = 0; nextT = ctx.currentTime + 0.05;
      schedule(); timer = setInterval(schedule, 60);
    },
    stop() {
      if (timer) clearInterval(timer); timer = null;
      if (tune && tune.bus) { const b = tune.bus; b.gain.setTargetAtTime(0, ctx.currentTime, 0.15); setTimeout(() => b.disconnect(), 800); }
      tune = null;
    },
    setVolume(v) { volume = v; if (master) master.gain.value = v; },
    get playing() { return tune ? Object.keys(TUNES).find(k => TUNES[k] === tune) : null; },
  };
}
