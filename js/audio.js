// All sound is synthesised, so there are no audio files to load.
let ac, master, sfx, mus, noise, muted = false, vol = .7, mvol = .5, musT = null, step = 0, mood = 'hangar', engine = null;
export function unlock() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; } try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  master = ac.createDynamicsCompressor(); master.connect(ac.destination); sfx = ac.createGain(); mus = ac.createGain(); sfx.connect(master); mus.connect(master); volumes(vol, mvol);
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; musT = setInterval(music, 60); next = ac.currentTime + .1;
}
export function volumes(v, m) { vol = v; mvol = m; if (ac) { sfx.gain.value = v * .8; mus.gain.value = m * .5; } }
const env = (g, t, a, d, v) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
function tone(f0, f1, d, v = .2, type = 'sine', at = 0, out = sfx, a = .005) { const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); env(g, t, a, d, v); o.connect(g).connect(out); o.start(t); o.stop(t + a + d + .05); }
function hiss(f0, f1, d, v = .2, q = 1, type = 'bandpass', at = 0, out = sfx) { const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d); env(g, t, .006, d, v); s.connect(b).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + d + .1); }
const NOTES = [392, 494, 587, 784];
const S = {
  click: () => tone(900, 1300, .05, .08, 'square'), back: () => tone(700, 400, .07, .07, 'square'), deny: () => tone(180, 120, .15, .14, 'square'),
  shot: w => w?.beam ? tone(1500 + Math.random() * 200, 900, .07, .06, 'sawtooth') : w?.rate < 2 ? (hiss(3000, 200, .4, .4), tone(300, 50, .35, .35, 'sawtooth')) : w?.splash > 6 ? (hiss(900, 120, .22, .4), tone(160, 50, .2, .3, 'square')) : (tone(1250, 210, .14, .13, 'sawtooth'), hiss(2400, 700, .07, .1)),
  torp: () => { hiss(400, 1800, .7, .3); tone(90, 300, .7, .2, 'sawtooth'); }, boom: () => { hiss(900, 60, .7, .55, .7, 'lowpass'); tone(130, 32, .6, .5); }, small: () => { hiss(1500, 150, .28, .25, .8, 'lowpass'); },
  hurt: () => { hiss(600, 70, .45, .5, .8, 'lowpass'); tone(170, 45, .3, .35, 'square'); }, shield: () => { tone(620, 210, .3, .16, 'triangle'); hiss(3000, 900, .2, .12, 5); },
  roar: () => { for (let i = 0; i < 4; i++) tone(95 + i * 23, 38 + i * 9, 1.7, .2, 'sawtooth', i * .03, sfx, .15); hiss(500, 90, 1.8, .5, 1.5); hiss(1300, 300, 1.2, .2, 3); }, wind: () => { hiss(120, 1100, 1.3, .22, 2); tone(60, 130, 1.3, .2, 'sawtooth', 0, sfx, .3); }, breath: () => { hiss(700, 300, 2.4, .5, .7); tone(70, 50, 2.4, .25, 'sawtooth'); },
  alarm: () => { for (let i = 0; i < 2; i++) tone(560, 430, .22, .1, 'square', i * .28); }, relay: () => { tone(880, 880, .07, .14, 'square'); tone(1320, 1320, .1, .14, 'square', .08); }, weak: () => [660, 880, 1175].forEach((f, i) => tone(f, f, .16, .13, 'triangle', i * .07)),
  hit: () => tone(1900, 1500, .035, .06, 'square'), crit: () => { tone(2300, 1700, .07, .1, 'square'); tone(1150, 1150, .1, .07, 'triangle'); }, pick: () => [523, 784, 1047].forEach((f, i) => tone(f, f, .12, .13, 'triangle', i * .05)), cache: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, .25, .13, 'triangle', i * .07)),
  roll: () => hiss(300, 1700, .45, .25, 2), near: () => hiss(1800, 400, .3, .14, 3), sync: () => tone(740, 1100, .1, .07, 'triangle'), ready: () => [392, 523, 659, 784].forEach((f, i) => tone(f, f * 1.01, .5, .13, 'sawtooth', i * .06)),
  strike: () => { tone(110, 230, .5, .4, 'sawtooth'); hiss(300, 4000, .5, .3, 3); hiss(5000, 200, .9, .6, 1, 'bandpass', .65); tone(300, 60, 1, .4, 'sawtooth', .65); hiss(700, 50, 1.3, .7, .7, 'lowpass', .9); },
  vent: () => { hiss(4000, 900, .5, .3, 1); tone(500, 1500, .18, .13, 'square'); }, jam: () => { tone(140, 90, .3, .22, 'square'); hiss(900, 300, .3, .2); }, fix: () => { tone(420, 840, .09, .13, 'square'); hiss(3500, 2500, .06, .12, 4); }, perfect: () => { tone(840, 1680, .12, .14, 'square'); tone(1260, 1260, .15, .1, 'triangle', .08); },
  pol: () => tone(300, 900, .16, .12, 'triangle'), over: () => { tone(80, 420, .6, .25, 'sawtooth'); hiss(300, 3000, .6, .15, 3); }, cool: () => hiss(6000, 900, .9, .28), emp: () => { tone(1800, 30, 1.2, .35, 'sawtooth'); hiss(4000, 60, 1.2, .3); }, power: () => tone(330, 495, .07, .1, 'square'),
  note: n => tone(NOTES[n] || 392, NOTES[n] || 392, .3, .2, 'triangle'), order: () => [523, 698].forEach((f, i) => tone(f, f, .14, .15, 'square', i * .1)), anom: () => { tone(1500, 1500, .06, .09); tone(1500, 1500, .06, .07, 'sine', .16); },
  win: () => [392, 523, 659, 784, 1047].forEach((f, i) => { tone(f, f, .9, .16, 'sawtooth', i * .16); tone(f / 2, f / 2, .9, .13, 'triangle', i * .16); }), lose: () => [330, 294, 247, 165].forEach((f, i) => tone(f, f * .97, .9, .18, 'sawtooth', i * .3)), blade: () => { hiss(500, 3500, .35, .22, 3); tone(90, 220, .4, .25, 'sawtooth'); },
};
export function play(n, a) { if (!ac || muted || ac.state !== 'running') return; try { S[n]?.(a); } catch { /* a dropped sound is harmless */ } }
export const reveal = r => { if (!ac) return; const n = ['common', 'uncommon', 'rare', 'epic', 'legendary'].indexOf(r); for (let i = 0; i <= n + 1; i++) tone(392 * 1.26 ** i, 392 * 1.26 ** i, .35, .13, n > 2 ? 'sawtooth' : 'triangle', i * .09); };
export function setMood(m) { mood = m; }
export function hum(on, k = .5) { if (!ac) return; if (!on) { engine?.o.stop(); engine = null; return; } if (!engine) { const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 130; g.gain.value = .07; o.connect(f).connect(g).connect(sfx); o.start(); engine = { o, f }; } engine.o.frequency.value = 38 + k * 22; engine.f.frequency.value = 90 + k * 130; }
// Small generative score: slow pads in the hangar, a driving minor-key pulse in battle.
let next = 0; const CH = [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -1, 2]], hz = n => 110 * 2 ** (n / 12);
function music() {
  if (!ac || ac.state !== 'running' || mvol <= 0) { next = ac ? ac.currentTime + .1 : 0; return; } if (next < ac.currentTime - .5) next = ac.currentTime + .05;
  while (next < ac.currentTime + .15) { const at = Math.max(0, next - ac.currentTime), c = CH[Math.floor(step / 16) % 4], s = step % 16, fight = mood !== 'hangar', hard = mood === 'rage';
    if (s === 0) for (const n of c) tone(hz(n + 12), hz(n + 12), fight ? 2 : 3.6, .07, fight ? 'sawtooth' : 'triangle', at, mus, .5);
    if (fight) { if (s % 2 === 0) tone(hz(c[0] - 12 + (s % 8 === 6 ? 12 : 0)), hz(c[0] - 12), .16, .22, 'sawtooth', at, mus); if (s % 8 === 0) tone(120, 38, .22, .5, 'sine', at, mus); if (s % 8 === 4) hiss(1800, 700, .13, .2, .8, 'bandpass', at, mus); if (hard || s % 4 === 2) hiss(8000, 6000, .03, .08, 1, 'highpass', at, mus); if (s % 16 > 9 && step % 64 > 32 || hard && s % 3 === 0) tone(hz(c[s % 3] + 24), hz(c[s % 3] + 24), .14, .07, 'square', at, mus); }
    else if (s % 4 === 0 && Math.random() < .6) tone(hz(c[Math.floor(Math.random() * 3)] + 24), hz(c[0] + 24), 1.4, .05, 'sine', at, mus, .04);
    step++; next += fight ? (hard ? .108 : .125) : .24; }
}
