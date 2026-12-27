// The game's music, made in code (no files): a slow pad and plucked notes for the lobby and practice, with drums and
// bass added while a round is live. Gunfire and blasts duck it so it never hides what matters.
let ctx = null, out = null, duckGain = null, volume = 0.5, mood = 'calm', timer = 0, step = 0, next = 0;
const BPM = 96, STEP = 60 / BPM / 4; // sixteenth notes
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
// four bars: A minor, F, C, G (MIDI notes: bass root, then the chord)
const BARS = [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]];
const PLUCK = [0, -1, 2, -1, 1, -1, 3, 2, -1, 1, -1, 2, 0, -1, 1, -1]; // which chord note, or a rest
let noiseBuf = null;

function voice(t, freq, dur, level, type, attack = 0.005, lp = 0) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let end = o;
  if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); end = f; }
  end.connect(g); g.connect(duckGain); o.start(t); o.stop(t + dur + 0.05);
}
function kick(t) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  o.connect(g); g.connect(duckGain); o.start(t); o.stop(t + 0.2);
}
function hiss(t, dur, freq, level) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = freq;
  g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(duckGain); s.start(t); s.stop(t + dur);
}
function play(i, t) {
  const bar = BARS[Math.floor(i / 16) % BARS.length], s = i % 16, fight = mood === 'fight';
  if (s === 0) for (const n of bar.slice(1)) voice(t, hz(n), STEP * 17, 0.035, 'triangle', 0.6);
  const p = PLUCK[s];
  if (p >= 0 && (!fight || s % 2 === 0)) voice(t, hz(bar[p % 3 + 1] + 12), 0.35, fight ? 0.03 : 0.045, 'sine');
  if (!fight) return;
  if (s % 2 === 0) voice(t, hz(bar[0] - (s % 8 === 6 ? -12 : 0)), STEP * 1.8, 0.11, 'sawtooth', 0.008, 420);
  if (s === 0 || s === 8 || s === 11) kick(t);
  if (s === 4 || s === 12) hiss(t, 0.14, 1400, 0.13);
  if (s % 2 === 0) hiss(t, 0.035, 7000, s % 4 === 2 ? 0.07 : 0.04);
}
function schedule() {
  if (!ctx || ctx.state !== 'running' || volume <= 0 || document.hidden) return;
  if (next < ctx.currentTime) next = ctx.currentTime + 0.05; // (after a pause or a hidden tab: don't play the backlog)
  while (next < ctx.currentTime + 0.25) { play(step, next); step++; next += STEP; }
}

export const music = {
  start(context, destination) {
    ctx = context;
    out = ctx.createGain(); out.gain.value = volume * 0.5; out.connect(destination);
    duckGain = ctx.createGain(); duckGain.connect(out);
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.2), ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); let a = 12345;
    for (let i = 0; i < d.length; i++) { a = (a * 1103515245 + 12345) | 0; d[i] = a / 2147483648; } // (its own noise: leaves Math.random alone)
    timer = timer || setInterval(schedule, 90);
  },
  setVolume(v) { volume = v; if (out) out.gain.setTargetAtTime(v * 0.5, ctx.currentTime, 0.05); },
  setMood(m) { mood = m; }, // 'calm' | 'fight'
  duck(depth = 0.45) { // dip to `depth` now, back up over about half a second
    if (!duckGain) return;
    const g = duckGain.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.015); g.setTargetAtTime(1, t + 0.18, 0.2);
  },
};
