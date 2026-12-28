// Small synthesised sounds: no audio files, nothing plays before a tap.
let ctx, out;
export const sound = { on: true };
function ready() {
  if (!sound.on) return null;
  try {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = 0.32; out.connect(ctx.destination); }
    if (ctx.state === 'suspended') ctx.resume();
  } catch { return null; }
  return ctx;
}
function pluck(freq, at, level = 0.5, long = 0.9) {
  const t = ctx.currentTime + at;
  [[1, 1, long], [2.98, 0.16, long * 0.25]].forEach(([k, l, d]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = freq * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level * l, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.05);
  });
}
function soil(at = 0, level = 0.5) {
  const t = ctx.currentTime + at, n = ctx.createBuffer(1, ctx.sampleRate * 0.12, ctx.sampleRate), d = n.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = n; f.type = 'lowpass'; f.frequency.value = 620; g.gain.value = level; s.connect(f).connect(g).connect(out); s.start(t);
}
const SCALE = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
export const play = {
  step(n) { if (ready()) pluck(SCALE[Math.min(10, Math.max(0, n - 1) % 11)], 0, 0.1, 0.16); },
  plant(n) { if (ready()) { soil(0, 0.9); pluck(SCALE[(n * 2) % 8], 0.05, 0.42); pluck(SCALE[(n * 2) % 8 + 2], 0.13, 0.24); } },
  mark() { if (ready()) soil(0, 0.5); },
  lift() { if (ready()) { soil(0, 0.5); pluck(220, 0.02, 0.16, 0.25); } },
  award() { if (ready()) { [3, 5, 7, 8].forEach((k, i) => pluck(SCALE[k], i * 0.09, 0.36, 0.7)); [5, 7, 8, 10].forEach((k) => pluck(SCALE[k], 0.46, 0.3, 2.4)); [10, 9, 10].forEach((k, i) => pluck(SCALE[k] * 2, 0.8 + i * 0.13, 0.12, 0.9)); } },
  bloom(n) { if (ready()) { for (let i = 0; i < Math.min(14, n + 5); i++) pluck(SCALE[[0, 2, 3, 5, 4, 7, 6, 8, 5, 9, 8, 10, 9, 10][i]], 0.35 + i * 0.17, 0.34, 1.7); [0, 3, 5, 7].forEach((k) => pluck(SCALE[k], 3, 0.24, 3)); } },
};
export const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* not supported */ } };
