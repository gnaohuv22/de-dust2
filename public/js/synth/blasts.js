// Blasts, fire, the bomb and the interface. The numbers (bands, decays, pitches) come from the first synthesised set; each sound now has a
// sharp edge, a body of moving noise, real detail (stones, shards, clicks) and the echo of a stone town instead of a long low tone.
import { RATE } from './engine.js';
const db = (d) => 10 ** (d / 20), lerp = (a, b, w) => a + (b - a) * w;
// smooth random curve between -1 and 1 with a new goal every `step` points
const walk = (s, n, step) => { const c = new Float32Array(n); let a = s.rnd(-1, 1), b = s.rnd(-1, 1), p = 0; for (let i = 0; i < n; i++) { if ((p += 1 / step) >= 1) { p -= 1; a = b; b = s.rnd(-1, 1); } c[i] = lerp(a, b, p * p * (3 - 2 * p)); } return c; };
// moving air: noise that follows the points [s, dB, filter Hz] and flutters on the way (rate per second, depth in dB, drift of the filter)
function air(s, role, { t = 0, pts, q = 0.7, type = 'bandpass', vol = 1, rate = 10, depth = 3, drift = 0.15, hp = 30, lp = 0 }) {
  const end = pts[pts.length - 1][0], n = Math.ceil(end * 1000) + 2, lv = new Float32Array(n), fr = new Float32Array(n), a = walk(s, n, 1000 / rate), b = walk(s, n, 370 / rate), c = walk(s, n, 1500 / rate);
  for (let i = 0, j = 0; i < n; i++) {
    const x = i / (n - 1) * end; while (j < pts.length - 2 && x > pts[j + 1][0]) j++;
    const p = pts[j], r = pts[j + 1], w = Math.min(1, (x - p[0]) / (r[0] - p[0])); lv[i] = vol * db(lerp(p[1], r[1], w) + depth * (a[i] * 0.75 + b[i] * 0.5)); fr[i] = p[2] * (r[2] / p[2]) ** w * Math.exp(drift * c[i]);
  }
  lv[n - 1] = 0; const g = s.ctx.createGain(), flt = s.filter(type, pts[0][2], q); g.gain.value = 0; g.gain.setValueCurveAtTime(lv, t, end * s.len); flt.frequency.setValueCurveAtTime(fr, t, end * s.len);
  flt.connect(g).connect(s.role(role)); s.noise(flt, { t, dur: end * 2.4, f: hp, type: 'highpass', q: 0.5, linger: 1, lp });
}
// what the surroundings send back: single walls [delay s, level], then a dense wash that falls by `fade` dB; the later, the duller. hz: low-pass at the start and at the end, hp: low cut
function space(s, role, { len = 2, vol = 1, walls = [], wash = 0.3, rise = 0.15, fade = 68, hz = [6000, 700], hp = 20, from = s.bus }) {
  const n = Math.ceil(len * s.len * RATE), b = new AudioBuffer({ length: n, sampleRate: RATE, numberOfChannels: 1 }), d = b.getChannelData(0), k = db(-fade / n); let y = 0, z = 0, a = 0, e = wash;
  for (let i = 0; i < n; i++, e *= k) d[i] = s.rnd(-1, 1) * e * Math.min(1, i / RATE / rise, (1 - i / n) * 6);
  for (const [t, v] of walls) for (let i = 0, k = Math.round(t * RATE); i < 0.05 * RATE && k + i < n; i++) d[k + i] += s.rnd(-1, 1) * v * Math.exp(-i / RATE / (0.004 + t * 0.03));
  for (let i = 0; i < n; i++) { if (i % 64 === 0) a = 1 - Math.exp(-2 * Math.PI * hz[0] * (hz[1] / hz[0]) ** Math.sqrt(i / n) / RATE); y += a * (d[i] - y); z += a * (y - z); d[i] = z; }
  const c = s.ctx.createConvolver(), g = s.ctx.createGain(); c.buffer = b; g.gain.value = vol; from.connect(c).connect(s.filter('highpass', hp)).connect(g).connect(s.wetTo(role));
}
// falling stones: every stone hits, bounces once or twice and loses height
function stones(s, role, { t = 0, dur = 1, n = 12, f = [700, 4000], vol = 0.5, fall = 1.4, q = 2.5, decay = 1.6 }) {
  for (let i = 0; i < n; i++) {
    const p = s.rnd() ** fall, big = s.rnd(), hz = f[1] * (f[0] / f[1]) ** big; let x = t + p * dur, gap = s.rnd(0.05, 0.13), v = vol * s.rnd(0.4, 1) * Math.exp(-p * decay);
    for (let h = 0; h < 1 + (i % 3); h++, x += gap, gap *= 0.6, v *= 0.5) s.noise(role, { t: x, dur: 0.02 + big * 0.09, f: s.vary(hz, 0.12), q, vol: v * (1 + big), attack: 0.0004 });
  }
}
// click of small parts: tick, ring of the part, knock of what it sits in
const STEEL = [[2950, 0.04, 1], [4330, 0.034, 0.8], [6120, 0.026, 0.65], [8900, 0.018, 0.4]], PLASTIC = [[640, 0.02, 1], [1480, 0.016, 0.8], [2650, 0.012, 0.6], [4700, 0.008, 0.4]];
function snap(s, t, vol, { rate = 1, parts = STEEL, f = 800, knock = 1 } = {}) {
  s.noise('crack', { t, dur: 0.016, f: 3200 * rate, type: 'highpass', q: 0.5, vol: vol * 0.7, attack: 0.0003 });
  s.ring('mech', { t, parts, vol: vol * 0.4, spread: 0.06, rate });
  s.noise('body', { t, dur: 0.04, f: f * rate, q: 0.9, vol: vol * 1.6 * knock, attack: 0.0006 });
}
// a few players on one note: detuned saws, the filter opens with the breath; hold = share of the note at full level
function horn(s, role, { t = 0, f, dur, vol, bright = 5, attack = 0.05, players = 2, hold = 0.35, swell = 1 }) {
  t += s.rnd(0, attack * 0.25); const c = s.ctx, L = dur * s.len, flt = s.filter('lowpass', f, 0.8), g = c.createGain(), n = Math.ceil(L * 200) + 2;
  flt.frequency.setValueAtTime(f * 1.3, t); flt.frequency.exponentialRampToValueAtTime(f * bright, t + attack * 1.8); flt.frequency.exponentialRampToValueAtTime(f * bright * swell * 0.8, t + L * hold); flt.frequency.exponentialRampToValueAtTime(f * 1.1, t + L);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(vol * swell * 0.8, t + L * hold); g.gain.exponentialRampToValueAtTime(0.0001, t + L);
  for (let k = 0; k < players; k++) {
    const o = c.createOscillator(), w = walk(s, n, 25), fr = new Float32Array(n), ph = s.rnd(0, 6), off = 1 + (k - (players - 1) / 2) * 0.005 + s.rnd(-0.001, 0.001);
    for (let i = 0; i < n; i++) { const x = i / 200; fr[i] = f * off * (1 - 0.02 * Math.exp(-x / 0.025) + 0.0035 * Math.min(1, x / 0.6) * Math.sin(x * 33 + ph) + 0.0018 * w[i]); }
    o.type = 'sawtooth'; o.frequency.setValueCurveAtTime(fr, t, L); o.connect(flt); o.start(t); o.stop(t + L + 0.02);
  }
  s.noise(flt, { t, dur: dur * 0.9, f: f * 4, q: 0.6, vol: 0.5, attack: 0.012, linger: 0.35 });   // breath
  flt.connect(g).connect(s.role(role));
}
// big field drum: stick, skin (modes that die within a few tenths), air
function drum(s, t, vol, f = 84) {
  s.noise('crack', { t, dur: 0.05, f: 1700, q: 0.6, vol: vol * 0.55 }); s.noise('low', { t, dur: 0.28, f: f * 2.2, f2: f * 1.4, q: 0.9, vol: vol * 2.6, attack: 0.0015 });
  s.ring('low', { t, parts: [[f, 0.32, 0.7], [f * 1.59, 0.27, 0.8], [f * 2.14, 0.22, 0.5], [f * 2.65, 0.16, 0.35], [f * 3.6, 0.10, 0.2]], vol: vol * 0.36, attack: 0.0015 });
}

const R = {};
// HE grenade, about 8 m away. Old: bark 1350 -> 480 Hz, body below 360 -> 95 Hz, weight 85 Hz, second wave 530 -> 160 Hz
R.he = { len: 2.4, n: 3, loud: 5.5, out: { hp: 36, drive: 1.5 }, make(s) {
  const k = (x) => s.vary(x, 0.12), g = s.rnd(0.004, 0.007);
  s.blast('crack', { ms: 0.3, vol: k(0.45) }); s.blast('body', { ms: 1.5, vol: k(0.8) }); s.blast('body', { t: g, ms: 1.8, vol: k(0.45) });
  s.noise('crack', { dur: 0.055, f: 2200, type: 'highpass', q: 0.5, vol: k(0.42), attack: 0.0002, lp: 8000 }); s.noise('crack', { t: g, dur: 0.09, f: 2600, f2: 1300, q: 0.7, vol: k(0.24), lp: 4000 });
  s.noise('body', { dur: 0.30, f: k(1350), f2: 480, q: 0.7, vol: k(0.9), attack: 0.0004, lp: 2800 });
  s.noise('body', { dur: 0.60, f: 360, f2: 95, type: 'lowpass', vol: k(3.3), attack: 0.001, hp: 60, linger: 0.03 });
  air(s, 'body', { pts: [[0, -20, 1100], [0.012, -2, 1100], [0.035, 0, 900], [0.08, -5, 750], [0.17, -14, 600], [0.34, -27, 450], [0.8, -48, 300], [1.0, -80, 250]], q: 0.5, vol: k(0.62), rate: 28, depth: 6, drift: 0.3, lp: 2200 });
  s.noise('low', { dur: 0.32, f: k(125), f2: 78, q: 0.9, vol: k(4.3), attack: 0.002 }); s.tone('low', { dur: 0.15, f: 155, f2: 62, vol: 0.20, attack: 0.0015 });
  stones(s, 'mech', { t: 0.16, dur: s.rnd(1.1, 1.4), n: 15, f: [380, 3800], vol: 0.30 }); s.grains('mech', { t: 0.10, dur: 1.3, n: 26, f: [1800, 6500], q: 1.4, len: [0.003, 0.010], vol: 0.24, fall: 1.3, decay: 1.8 });
  air(s, 'tail', { t: 0.12, pts: [[0, -40, 900], [0.12, 0, 900], [0.5, -10, 600], [1.1, -28, 420], [1.6, -70, 300]], q: 0.5, vol: 0.06, rate: 14, depth: 5, hp: 150 });
  const w = s.rnd(0.85, 1.2); space(s, 'tail', { len: 2.3, fade: 46, vol: 0.26, walls: [[0.052 * w, 0.8], [0.094 * w, 0.6], [0.151 * w, 0.6], [0.243 * w, 0.5], [0.37 * w, 0.36], [0.56 * w, 0.24]], wash: 0.20, hz: [4200, 420] });
} };
// C4. Old: bark 760 -> 200 Hz, tones 67 and 120 Hz for 3.5 s (gone), noise below 280 -> 55 Hz for 5.9 s, waves at 0.32 s and 0.78 s
R.c4 = { len: 5.6, n: 1, loud: 9, out: { hp: 30, drive: 1.6 }, make(s) {
  // the rumble runs through a soft bend: it gains overtones up to 330 Hz, so that small speakers show it too
  const fuzz = s.ctx.createWaveShaper(), lvl = s.ctx.createGain(); lvl.gain.value = 0.13; fuzz.curve = Float32Array.from({ length: 257 }, (_, i) => { const x = i / 128 - 1; return Math.tanh(x * 2.6 + 0.35) - Math.tanh(0.35); }); fuzz.connect(s.filter('lowpass', 330, 0.5)).connect(lvl).connect(s.role('low'));
  for (const [t, v] of [[0, 1], [0.040, 0.9]]) {
    s.blast('crack', { t, ms: 0.4, vol: 0.5 * v }); s.blast('body', { t, ms: 3.0, vol: 1.15 * v }); s.noise('crack', { t, dur: 0.09, f: 1900, type: 'highpass', q: 0.5, vol: 0.27 * v, attack: 0.0004, lp: 4000 });
    s.noise('low', { t, dur: 0.7, f: 135, f2: 80, q: 0.8, vol: 3.4 * v, attack: 0.004 });
  }
  s.noise('body', { dur: 0.75, f: 760, f2: 200, q: 0.5, vol: 0.75, attack: 0.001, linger: 0.12, lp: 1300 });
  s.noise('body', { t: 0.01, dur: 2.2, f: 300, f2: 80, type: 'lowpass', vol: 1.7, attack: 0.002, hp: 55, linger: 0.05 });
  air(s, fuzz, { pts: [[0, -14, 95], [0.10, 0, 115], [0.5, -4, 100], [1.4, -12, 85], [2.8, -25, 72], [4.2, -45, 60], [5.0, -80, 55]], q: 0.8, vol: 7, rate: 7, depth: 5, drift: 0.35, hp: 25 });
  air(s, 'body', { pts: [[0, -3, 650], [0.06, 0, 720], [0.20, -2, 600], [0.5, -9, 470], [1.0, -20, 390], [1.8, -36, 320], [2.6, -70, 250]], q: 0.6, vol: 0.62, rate: 34, depth: 8, drift: 0.4, lp: 1200 });
  stones(s, 'mech', { t: 0.35, dur: 2.6, n: 16, f: [210, 1700], vol: 0.46, q: 1.6, fall: 1.2 }); s.grains('mech', { t: 0.25, dur: 2.9, n: 28, f: [1500, 6000], q: 1.4, len: [0.004, 0.014], vol: 0.16, fall: 1.2, decay: 2.2 });
  air(s, 'mech', { t: 0.06, pts: [[0, -12, 1900], [0.3, 0, 1600], [1.0, -5, 1200], [2.3, -26, 800], [3.4, -80, 500]], q: 0.6, vol: 0.10, rate: 26, depth: 8, drift: 0.4, lp: 5500 });
  space(s, 'tail', { len: 5.2, vol: 0.34, walls: [[0.085, 0.8], [0.17, 0.8], [0.31, 0.75], [0.52, 0.6], [0.83, 0.36], [1.25, 0.18]], wash: 0.18, rise: 0.4, hz: [3000, 260] });
} };
// flashbang. Old: 3000 -> 850 Hz, tone 168 Hz, second wave 980 -> 320 Hz
R.flash = { len: 1.35, n: 2, loud: 3.5, out: { hp: 90, drive: 1.5 }, make(s) {
  const k = (x) => s.vary(x, 0.1), w = s.rnd(0.85, 1.2);
  s.blast('crack', { ms: 0.16, vol: k(0.55) }); s.blast('body', { ms: 0.6, vol: k(0.75) });
  s.noise('crack', { dur: 0.045, f: 3000, type: 'highpass', q: 0.5, vol: k(0.8), attack: 0.0002, lp: 7000 }); s.noise('crack', { dur: 0.16, f: k(3000), f2: 1700, q: 0.7, vol: k(0.8), attack: 0.0003, lp: 8000 });
  s.noise('body', { dur: 0.15, f: 1000, f2: 600, q: 0.7, vol: k(1.25), attack: 0.0004 }); s.noise('low', { dur: 0.18, f: 270, f2: 170, q: 0.8, vol: k(1.7), attack: 0.001 }); s.tone('low', { dur: 0.09, f: 260, f2: 120, vol: 0.14 });
  s.ring('mech', { t: 0.002, parts: [[2360, 0.20, 1], [3890, 0.16, 0.8], [5570, 0.12, 0.6], [8240, 0.08, 0.4]], vol: 0.07, spread: 0.03 });
  s.grains('mech', { t: 0.05, dur: 0.5, n: 14, f: [2500, 8000], vol: 0.06, len: [0.002, 0.008] });
  space(s, 'tail', { len: 1.3, fade: 42, vol: 0.42, walls: [[0.031 * w, 0.9], [0.058 * w, 0.8], [0.083 * w, 0.5], [0.121 * w, 0.75], [0.187 * w, 0.5], [0.29 * w, 0.36], [0.41 * w, 0.2]], wash: 0.14, rise: 0.05, hz: [9000, 900], hp: 420 });
} };
// smoke grenade. Old: pop 780 -> 290 Hz, hiss 2800 -> 1150 Hz for 3 s
R.smoke = { len: 3.6, n: 1, loud: -10, out: { hp: 90, drive: 0 }, make(s) {
  s.blast('crack', { ms: 0.3, vol: 0.8 }); s.noise('crack', { dur: 0.03, f: 2600, type: 'highpass', q: 0.5, vol: 0.7, attack: 0.0003, lp: 7000 }); s.noise('body', { dur: 0.13, f: 780, f2: 290, q: 0.8, vol: 2.2 }); s.noise('low', { dur: 0.10, f: 190, q: 0.9, vol: 2.2, attack: 0.001 });
  s.ring('mech', { parts: [[1240, 0.12, 1], [2070, 0.10, 0.8], [3310, 0.07, 0.6], [5120, 0.05, 0.4]], vol: 0.16 });
  air(s, 'body', { t: 0.012, pts: [[0, -30, 2600], [0.05, 2, 2900], [0.25, 0, 2700], [0.9, -5, 2300], [2.0, -13, 1900], [3.0, -27, 1500], [3.55, -75, 1300]], q: 0.6, vol: 0.38, rate: 42, depth: 7, drift: 0.3, hp: 300, lp: 5500 });
  air(s, 'crack', { t: 0.012, pts: [[0, -30, 5500], [0.03, 2, 6500], [0.3, -2, 6000], [1.0, -10, 5200], [2.2, -24, 4500], [3.1, -70, 4000]], q: 0.8, vol: 0.08, rate: 70, depth: 11, drift: 0.2, lp: 8000 });
  s.grains('crack', { t: 0.08, dur: 2.4, n: 44, f: [2200, 7000], q: 0.8, len: [0.004, 0.016], vol: 0.26, fall: 1.2, decay: 2.2 });
  air(s, 'low', { t: 0.02, pts: [[0, -30, 340], [0.08, 0, 320], [0.7, -5, 280], [2.0, -18, 240], [3.2, -75, 200]], q: 0.7, vol: 0.55, rate: 13, depth: 7, drift: 0.3, hp: 90 });
  s.echo('tail', [[0.024, 0.18, 3500], [0.057, 0.13, 2600], [0.11, 0.09, 2000]]);
} };
// thick bottle. Old: seven bursts of 3300 to 6100 Hz, 32 ms apart
R.glass = { len: 0.85, n: 2, loud: -7, out: { hp: 160, drive: 1.2 }, make(s) {
  const shard = (t, v, f, d) => s.ring('mech', { t, parts: [[f, d, 1], [f * s.rnd(1.35, 1.7), d * 0.8, 0.8], [f * s.rnd(2.1, 2.7), d * 0.6, 0.6], [f * s.rnd(3.1, 3.6), d * 0.45, 0.35]], vol: v, spread: 0.03 });
  s.blast('crack', { ms: 0.22, vol: 0.9 }); s.noise('body', { dur: 0.07, f: 900, f2: 600, q: 0.8, vol: 1.6 }); s.noise('low', { dur: 0.05, f: 330, q: 0.9, vol: 1.4 });
  for (const [t, v] of [[0, 1], [0.009, 0.6], [0.021, 0.7], [0.038, 0.45]]) s.noise('crack', { t: s.vary(t, 0.2), dur: 0.055, f: s.rnd(3300, 6100), q: 0.7, vol: v * 1.3, attack: 0.0003 });
  shard(0.001, 0.10, s.rnd(2050, 2400), 0.16); shard(0.004, 0.09, s.rnd(2900, 3500), 0.13); shard(0.012, 0.07, s.rnd(3900, 4700), 0.11);
  for (let i = 0, t = 0.07; i < 9; i++, t += s.rnd(0.03, 0.11)) { const v = Math.exp(-t * 2.4) * s.rnd(0.5, 1); shard(t, 0.17 * v, s.rnd(2400, 5200), s.rnd(0.04, 0.13)); if (i % 2) s.noise('crack', { t, dur: 0.012, f: 6000, q: 0.8, vol: 0.7 * v }); }
  s.noise('tail', { t: 0.002, dur: 0.34, f: 5600, q: 0.9, vol: 0.32 }); s.grains('tail', { t: 0.004, dur: 0.62, n: 46, f: [4000, 12000], q: 2.5, len: [0.002, 0.008], vol: 0.55, fall: 1.4, decay: 2.2 });
} };
// burning fuel: rumble, flames, hiss with one common set of points; used by ignite and fire
const flames = (s, p, v, hz = 1) => {
  air(s, 'low', { pts: p.map(([t, l]) => [t, l, 185 * hz]), q: 0.7, vol: 2.0 * v, rate: 9, depth: 6, drift: 0.3, hp: 90 });
  air(s, 'body', { pts: p.map(([t, l]) => [t, l, 520 * hz]), q: 0.8, vol: 1.1 * v, rate: 13, depth: 7, drift: 0.4, lp: 3000 });
  air(s, 'tail', { pts: p.map(([t, l]) => [t, l, 2300 * hz]), q: 0.6, vol: 0.13 * v, rate: 21, depth: 8, drift: 0.35, lp: 7000 });
};
// a drop of fuel or a splinter bursts: tiny edge and a short band of noise
const crackles = (s, t, dur, n, vol) => { for (let i = 0; i < n; i++) { const x = t + s.rnd(0, dur), f = s.rnd(1500, 4000), v = vol * s.rnd(0.3, 1) ** 2; s.blast('crack', { t: x, ms: 260 / f, vol: v * 0.7, sign: i % 2 ? 1 : -1 }); s.noise('crack', { t: x, dur: s.rnd(0.012, 0.05), f, q: 1.2, vol: v }); } };
// Old: 1050 -> 370 Hz, tone 120 Hz, then below 620 -> 170 Hz and 1400 -> 390 Hz for 1.8 s
R.ignite = { len: 2.35, n: 2, loud: -4, out: { hp: 40, drive: 1.3 }, make(s) {
  s.noise('low', { dur: 0.42, f: 230, f2: 105, q: 0.7, vol: 4.2, attack: 0.035 }); s.noise('body', { dur: 0.36, f: 1050, f2: 370, q: 0.6, vol: 1.0, attack: 0.02 }); s.noise('crack', { dur: 0.05, f: 2800, q: 0.6, vol: 0.3, attack: 0.002 });
  flames(s, [[0, -26], [0.07, 0], [0.18, 1], [0.45, -4], [1.1, -9], [1.8, -19], [2.3, -75]], 0.75, 0.95);
  crackles(s, 0.12, 1.6, 11, 0.6); s.grains('mech', { t: 0.05, dur: 1.8, n: 26, f: [2500, 7500], vol: 0.22, fall: 1.1 });
} };
R.fire = { len: 1.25, n: 5, loud: -14, out: { hp: 60, drive: 0 }, make(s) {
  flames(s, [[0, -50], [0.12, -8], [0.32, 0], [0.86, 0], [1.06, -8], [1.2, -70]], 0.5, s.rnd(0.85, 1.2));
  crackles(s, 0.10, 0.98, 14 + Math.floor(s.rnd(0, 5)), 1.3); s.grains('mech', { t: 0.1, dur: 0.95, n: 24, f: [2000, 7000], vol: 0.16, fall: 1, decay: 0 });
} };
// a body on fire: the flame slaps onto the clothes and sears, spitting; made anew every few ticks while it burns
R.burn = { len: 0.62, n: 5, loud: -6, out: { hp: 110, drive: 0.6 }, make(s) {
  const k = s.rnd(0.88, 1.14);
  air(s, 'low', { pts: [[0, -30, 260 * k], [0.03, 0, 330 * k], [0.14, -7, 210 * k], [0.4, -24, 150], [0.58, -70, 130]], q: 0.7, vol: 2.4, rate: 14, depth: 7, drift: 0.3, hp: 80 });
  air(s, 'body', { pts: [[0, -26, 900 * k], [0.035, 0, 1250 * k], [0.16, -5, 800 * k], [0.42, -20, 520], [0.6, -70, 420]], q: 0.7, vol: 1.2, rate: 22, depth: 8, drift: 0.35 });
  air(s, 'tail', { pts: [[0, -18, 4200 * k], [0.05, 0, 5200 * k], [0.24, -4, 4400 * k], [0.46, -18, 3600], [0.61, -70, 3200]], q: 0.8, vol: 0.42, rate: 46, depth: 11, drift: 0.25 });
  crackles(s, 0.02, 0.42, 8 + Math.floor(s.rnd(0, 4)), 1.2); s.grains('crack', { t: 0.02, dur: 0.46, n: 26, f: [2600, 8500], q: 1.6, len: [0.002, 0.008], vol: 0.5, fall: 1.2, decay: 2 });
} };
// Old: 2400 -> 1000 Hz for 0.95 s
R.fizzle = { len: 1.22, n: 1, loud: -11, out: { hp: 80, drive: 0 }, make(s) {
  air(s, 'low', { pts: [[0, -6, 420], [0.05, 0, 380], [0.2, -8, 260], [0.5, -70, 160]], type: 'lowpass', vol: 1.8, rate: 14, depth: 7, drift: 0.3, hp: 70 });
  air(s, 'body', { pts: [[0, -12, 2400], [0.025, 0, 2700], [0.18, -3, 2200], [0.55, -14, 1500], [0.95, -34, 1100], [1.2, -80, 900]], q: 0.5, vol: 0.8, rate: 24, depth: 6, drift: 0.2 });
  air(s, 'tail', { pts: [[0, -14, 6000], [0.03, 0, 6500], [0.4, -10, 5000], [0.9, -30, 4200], [1.15, -80, 4000]], q: 0.8, vol: 0.30, rate: 40, depth: 7 });
  s.grains('crack', { t: 0.02, dur: 0.95, n: 30, f: [2500, 8000], q: 1.6, len: [0.002, 0.009], vol: 0.5, fall: 1.2, decay: 2 });
} };
// piezo buzzer in a plastic case: square wave with the resonance of the disc, the case knocks with it
const buzzer = (f, dur) => (s) => {
  const p = s.filter('peaking', 2700, 2, 5), l = s.filter('lowpass', 7500, 0.6); p.connect(l).connect(s.role('body'));
  s.tone(p, { dur, f, type: 'square', vol: 0.4, attack: 0.003, linger: 0.8 }); const z = s.filter('highpass', f * 2.4, 0.8); z.connect(s.role('crack')); s.tone(z, { dur: dur * 0.9, f, type: 'square', vol: 0.16, linger: 0.7 });
  s.noise('crack', { dur: 0.010, f: 4200, q: 0.8, vol: 0.35 }); s.ring('mech', { parts: PLASTIC, vol: 0.16 }); s.noise('mech', { t: 0.001, dur: 0.05, f: 900, q: 1, vol: 0.35 });
  s.echo('tail', [[0.007, 0.14, 4000], [0.019, 0.10, 3000], [0.041, 0.06, 2400]]);
};
R.beep = { len: 0.2, n: 1, loud: -8, out: { hp: 250, drive: 0 }, make: buzzer(2400, 0.12) };
R.beephi = { len: 0.2, n: 1, loud: -8, out: { hp: 250, drive: 0 }, make: buzzer(3000, 0.12) };
R.key = { len: 0.17, n: 7, loud: -14, out: { hp: 200, drive: 0 }, make(s, v) {
  const f = [1210, 1480, 1340, 1780, 1630, 2080, 1930][v % 7], l = s.filter('lowpass', 5200, 0.6); l.connect(s.role('body'));
  s.noise('low', { dur: 0.035, f: 420, q: 0.9, vol: s.vary(1.1, 0.2), attack: 0.001 }); s.noise('crack', { dur: 0.012, f: 3000, q: 0.7, vol: s.vary(0.6, 0.2) }); s.ring('mech', { parts: PLASTIC, vol: 0.16, spread: 0.08 });
  s.tone(l, { t: 0.006, dur: 0.085, f, type: 'square', vol: 0.20, attack: 0.003, linger: 0.8 }); s.noise('crack', { t: 0.105 + s.rnd(0, 0.01), dur: 0.010, f: 2400, q: 0.8, vol: 0.22 });
} };
// work on the bomb: cover pried open, wires cut, a screw turned. Old: a click every 0.35 s
R.defuse = { len: 2.2, n: 1, loud: -4, out: { hp: 130, drive: 0 }, make(s) {
  air(s, 'body', { pts: [[0, -14, 1500], [0.05, -4, 1800], [0.15, 0, 2600], [0.17, -70, 2600]], q: 0.9, vol: 0.45, rate: 95, depth: 13, drift: 0.25 }); snap(s, 0.17, 0.8, { rate: 0.75, parts: PLASTIC }); snap(s, 0.23, 0.25, { rate: 0.9, parts: PLASTIC });
  for (const [t, r] of [[0.58, 1], [0.95, 1.12]]) { air(s, 'body', { t: t - 0.06, pts: [[0, -20, 3000], [0.05, 0, 3600], [0.06, -70, 3600]], q: 1.2, vol: 0.12, rate: 80, depth: 9 }); snap(s, t, 0.62, { rate: r }); s.ring('mech', { t: t + 0.028, parts: STEEL, vol: 0.13, rate: r * 1.3 }); }
  for (let i = 0; i < 3; i++) for (let k = 0, x = 1.27 + i * 0.19; k < 8; k++, x += s.rnd(0.010, 0.013) + 0.0012 * (k - 3) ** 2) {   // three turns of a screw: rows of clicks, quickest in the middle
    const v = s.rnd(0.5, 1) * (1 - i * 0.12); s.ring('mech', { t: x, parts: STEEL.slice(0, 2), vol: 0.13 * v, spread: 0.05, rate: 1.25 }); s.noise('crack', { t: x, dur: 0.014, f: s.rnd(3500, 6000), q: 0.8, vol: 0.45 * v, attack: 0.0003 });
  }
  snap(s, 1.94, 0.55, { rate: 0.85 }); s.ring('mech', { t: 2.02, parts: STEEL, vol: 0.10, rate: 1.4 }); s.echo('tail', [[0.013, 0.10, 3500], [0.031, 0.07, 2600]]);
} };
// Old: 880 Hz, then 1320 Hz after 80 ms. Now a struck bar over a soft knock
R.killding = { len: 0.65, n: 1, loud: -10, out: { hp: 160, drive: 0 }, make(s) {
  const bar = (t, f, v, d) => s.ring('body', { t, parts: [[f, d, 1], [f * 1.003, d * 0.8, 0.4], [f * 2.76, d * 0.35, 0.35], [f * 5.4, d * 0.14, 0.16]], vol: v, spread: 0, attack: 0.0012 });
  s.noise('low', { dur: 0.06, f: 330, q: 1.1, vol: 1.5, attack: 0.001 }); s.tone('low', { dur: 0.07, f: 330, f2: 230, vol: 0.30 }); s.noise('crack', { dur: 0.012, f: 3400, q: 0.7, vol: 0.5 });
  bar(0, 880, 0.34, 0.16); bar(0.08, 1320, 0.40, 0.38); s.noise('crack', { t: 0.08, dur: 0.010, f: 4200, q: 0.8, vol: 0.28 }); s.echo('tail', [[0.023, 0.12, 4000], [0.047, 0.09, 3000], [0.081, 0.06, 2400]]);
} };
// Old: 1800 Hz for 80 ms
R.pickup = { len: 0.32, n: 2, loud: -17, out: { hp: 120, drive: 0 }, make(s) {
  const r = s.rnd(0.85, 1.1);
  s.noise('low', { dur: 0.06, f: 250, q: 0.8, vol: 2.1, attack: 0.001 }); snap(s, 0, 0.8, { rate: 0.62 * r }); air(s, 'body', { t: 0.012, pts: [[0, -6, 1500], [0.04, 0, 1900], [0.12, -10, 2400], [0.2, -70, 2600]], q: 0.8, vol: 0.40, rate: 75, depth: 9, drift: 0.25 });
  for (const [t, v] of [[0.052, 0.4], [0.094, 0.55], [0.17, 0.22]]) { const x = s.vary(t, 0.15); s.ring('mech', { t: x, parts: STEEL, vol: v * 0.4, spread: 0.07, rate: r * s.rnd(0.7, 1.1) }); s.noise('crack', { t: x, dur: 0.02, f: 3800, q: 0.8, vol: v * 0.7 }); }
  s.echo('tail', [[0.012, 0.10, 3500], [0.029, 0.06, 2600]]);
} };
// round won: G over D, a step up, then D major held by the horns. Two chords and one drum, no run of notes
R.stingwin = { len: 2.8, n: 1, loud: -9, out: { hp: 60, eq: [['peaking', 520, 2, 0.8], ['peaking', 1300, 2, 0.8]], drive: 0 }, make(s) {
  drum(s, 0, 0.8); for (const [f, v] of [[98, 0.07], [146.8, 0.10], [246.9, 0.09], [293.7, 0.11]]) horn(s, 'body', { f, dur: 0.72, vol: v, attack: 0.035, hold: 0.45 });
  horn(s, 'body', { t: 0.52, f: 329.6, dur: 0.27, vol: 0.11, attack: 0.03, hold: 0.6 }); for (let i = 0; i < 4; i++) s.noise('mech', { t: 0.49 + i * 0.0625, dur: 0.07, f: 2600, q: 0.5, vol: 0.13 + i * 0.06 });
  drum(s, 0.74, 1.1); for (const [f, v] of [[73.4, 0.05], [146.8, 0.11], [220, 0.09], [293.7, 0.09], [370, 0.12]]) horn(s, 'body', { t: 0.74, f, dur: 1.75, vol: v, bright: 6.6, attack: 0.045, hold: 0.40, swell: 1.15 });
  horn(s, 'tail', { t: 0.78, f: 587.3, dur: 1.7, vol: 0.035, bright: 4, attack: 0.3, hold: 0.4, players: 3 });
  space(s, 'tail', { len: 1.5, vol: 0.30, walls: [[0.021, 0.5], [0.037, 0.4], [0.061, 0.3]], wash: 0.25, rise: 0.03, hz: [5000, 1200] });
} };
// round lost: the same cadence in minor, the melody falls and the strings stay dark
R.stinglose = { len: 2.8, n: 1, loud: -9, out: { hp: 60, eq: [['peaking', 420, 2, 0.8], ['highshelf', 3000, -3]], drive: 0 }, make(s) {
  drum(s, 0, 0.7, 76); for (const [f, v] of [[98, 0.07], [146.8, 0.10], [233.1, 0.10], [293.7, 0.11]]) horn(s, 'body', { f, dur: 0.80, vol: v, bright: 3.8, attack: 0.05, hold: 0.4 });
  horn(s, 'body', { t: 0.54, f: 261.6, dur: 0.33, vol: 0.10, bright: 3.8, attack: 0.04, hold: 0.5 });
  drum(s, 0.8, 0.85, 72); for (const [f, v] of [[73.4, 0.05], [110, 0.08], [146.8, 0.11], [174.6, 0.11], [220, 0.12]]) horn(s, 'body', { t: 0.8, f, dur: 1.8, vol: v, bright: 4.5, attack: 0.07, hold: 0.25 });
  space(s, 'tail', { len: 1.7, vol: 0.32, walls: [[0.021, 0.5], [0.037, 0.4], [0.061, 0.3]], wash: 0.25, rise: 0.03, hz: [3500, 800] });
} };
export default R;
