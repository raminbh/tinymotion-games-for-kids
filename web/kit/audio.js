// Synthesized sound effects (no audio files needed).

let ctx = null;
let master = null;
let noiseBuf = null;

export function audioCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function out() {
  audioCtx();
  return master;
}

function env(g, t0, dur, peak) {
  const a = 0.01, r = 0.06;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + a);
  g.gain.setValueAtTime(peak, t0 + Math.max(a, dur - r));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
}

// freqs: [[timeOffset, hz], ...]
function osc(type, freqs, t0, dur, peak, lowpass) {
  const c = audioCtx();
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freqs[0][1], t0);
  for (const [dt, f] of freqs.slice(1)) o.frequency.exponentialRampToValueAtTime(f, t0 + dt);
  const g = c.createGain();
  env(g, t0, dur, peak);
  let node = o;
  if (lowpass) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lowpass;
    o.connect(f);
    node = f;
  }
  node.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function noise(t0, dur, peak, bandHz) {
  const c = audioCtx();
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = bandHz;
  f.Q.value = 0.8;
  const g = c.createGain();
  g.gain.setValueAtTime(peak, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

const now = () => audioCtx().currentTime + 0.01;

export const Sound = {
  unlock() { audioCtx(); },

  horn(vol = 1) {
    const t = now();
    for (const dt of [0, 0.22]) {
      osc('square', [[0, 392]], t + dt, 0.16, 0.10 * vol, 1800);
      osc('square', [[0, 494]], t + dt, 0.16, 0.10 * vol, 1800);
    }
  },

  boing(vol = 1) {
    const t = now();
    osc('sine', [[0, 150], [0.12, 540], [0.42, 260]], t, 0.45, 0.35 * vol);
    osc('triangle', [[0, 300], [0.12, 1080], [0.42, 520]], t, 0.45, 0.06 * vol);
  },

  pop() {
    const t = now();
    osc('sine', [[0, 480], [0.1, 1150]], t, 0.13, 0.25);
  },

  blip() {
    const t = now();
    osc('triangle', [[0, 900], [0.06, 1300]], t, 0.08, 0.08);
  },

  sparkle() {
    const t = now();
    [1047, 1319, 1568, 2093, 2637].forEach((f, i) => osc('triangle', [[0, f]], t + i * 0.07, 0.14, 0.10));
  },

  engine() {
    const t = now();
    osc('sawtooth', [[0, 70], [0.9, 200]], t, 1.0, 0.06, 700);
  },

  clap() {
    const t = now();
    for (let i = 0; i < 6; i++) noise(t + i * 0.2 + Math.random() * 0.03, 0.12, 0.6, 1400 + Math.random() * 400);
  },

  // Soft brake squeak (never scary).
  brake(vol = 1) {
    const t = now();
    osc('sine', [[0, 1400], [0.3, 900]], t, 0.32, 0.05 * vol);
    osc('triangle', [[0, 1460], [0.3, 950]], t, 0.32, 0.025 * vol);
  },

  quack() {
    const t = now();
    for (const dt of [0, 0.2]) osc('sawtooth', [[0, 520], [0.12, 380]], t + dt, 0.13, 0.08, 1600);
  },

  // Soft chewing "nom nom nom" (a toy eats something).
  munch(vol = 1) {
    const t = now();
    [0, 0.2, 0.4].forEach((dt, i) => osc('sine', [[0, 260 - i * 20], [0.09, 150]], t + dt, 0.12, 0.2 * vol, 900));
  },

  // Light switch "click-ding".
  ding() {
    const t = now();
    osc('triangle', [[0, 1568]], t, 0.25, 0.12);
    osc('sine', [[0, 784]], t, 0.3, 0.1);
  },

  fanfare() {
    const t = now();
    [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.4]].forEach(([f, dt]) => {
      osc('triangle', [[0, f]], t + dt, dt === 0.4 ? 0.5 : 0.14, 0.14);
      osc('sine', [[0, f / 2]], t + dt, dt === 0.4 ? 0.5 : 0.14, 0.08);
    });
  },
};
