// Steps, landings, bullet hits, bullets flying by, bouncing grenades. Base: the first synthesised set (its filter
// frequencies and decays are the main layer of each sound), plus what real contacts have: several parts touching one after the other,
// materials that ring at their own damped pitches, grit made of single tiny impacts.
import { RATE } from './engine.js';

// --- three small tools on top of Synth
// something struck: a short knock (noise + pressure pulse) drives resonators [Hz, s to -60 dB, level], so no two hits ring alike.
// hit: length of the contact, lp: softness of the striking part, pulse / rough: shares of the even pressure pulse and of the noise
function modes(s, role, { t = 0, parts, vol = 1, hit = 0.004, spread = 0.025, rate = 1, lp = 0, ms = 0.12, pulse = 0.6, rough = 1 }) {
  const c = s.ctx, x = c.createGain(), e = 29.5 * Math.sqrt(hit * s.len), to = s.role(role), from = lp ? x.connect(s.filter('lowpass', lp, 0.5)) : x;
  s.awake ||= (() => { const k = c.createConstantSource(); k.offset.value = 1e-8; k.start(); return k; })(); s.awake.connect(x);   // a filter without input is switched off after 0.2 s: this keeps it ringing out
  if (rough) s.noise(x, { t, dur: hit, f: 50, q: 0.5, type: 'highpass', vol: rough, attack: Math.min(0.002, hit / 8) }); if (pulse) s.blast(x, { t, ms, vol: pulse * e / (ms * 24) });
  for (const [f, d, a] of parts) {
    const F = s.vary(f * rate, spread), Q = Math.max(0.6, 0.4548 * F * d * s.len), g = c.createGain(); g.gain.value = vol * a * s.vary(1, 0.2) * Q * RATE / (2 * Math.PI * F * e);
    from.connect(s.filter('bandpass', F, Q)).connect(g).connect(to);
  }
}
// the crowd of small partials between the strong ones (sheet metal has dozens): n of them from lo to hi Hz, high ones shorter, mostly weak
const crowd = (s, n, lo, hi, d, a) => Array.from({ length: n }, (_, i) => { const f = lo * (hi / lo) ** ((i + s.rnd()) / n); return [f, d * (lo / f) ** 0.35 * s.rnd(0.7, 1.2), a * (0.15 + s.rnd() ** 2)]; });
// the same body touched elsewhere: other partials answer
const other = (s, parts, lo = 0.25) => parts.map(([f, d, a]) => [f, d, a * s.rnd(lo, 1.35)]);
// grit: n single impacts of very uneven strength (pow) between t and t + dur, swelling over the first `rise` part, then dying away
function dust(s, role, { t = 0, dur = 0.08, n = 100, f = 4000, q = 0.5, hp = 0, lp = 11000, vol = 1, rise = 0.05, decay = 4, pow = 5, fall = 1 }) {
  const L = Math.ceil(dur * s.len * RATE), b = new AudioBuffer({ length: L + 8, sampleRate: RATE, numberOfChannels: 1 }), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) { const p = s.rnd() ** fall, e = p < rise ? p / rise : Math.exp(-decay * (p - rise)) * (1 - p); d[Math.floor(p * L)] += e * s.rnd() ** pow * (s.rnd() < 0.5 ? -1 : 1); }
  const src = s.ctx.createBufferSource(), g = s.ctx.createGain(); src.buffer = b; g.gain.value = vol; let k = src.connect(s.filter('bandpass', f, q));
  if (hp) k = k.connect(s.filter('highpass', hp)); if (lp) k = k.connect(s.filter('lowpass', lp)); k.connect(g).connect(s.role(role)); src.start(t);
}
// own samples (fn(i) for n of them) through a chain of filters
function wave(s, role, t, n, fn, vol = 1, chain = []) {
  const b = new AudioBuffer({ length: n, sampleRate: RATE, numberOfChannels: 1 }), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = fn(i);
  const src = s.ctx.createBufferSource(), g = s.ctx.createGain(); src.buffer = b; g.gain.value = vol; let k = src; for (const f of chain) k = k.connect(f); k.connect(g).connect(s.role(role)); src.start(t);
}

// --- one part of the sole meeting the ground: t, k: level, h: weight behind it (1 heel ... 0 toe), a: softness of the contact (1 heel, 3 toe)
const GROUND = {
  sand(s, t, k, h, a) {   // the old soft crunch: low noise 450-650 Hz + 3.2-4 kHz
    const r = s.rnd();
    if (h > 0.3) modes(s, 'low', { t, parts: [[110, 0.05, 0.6], [175, 0.045, 1], [290, 0.03, 0.6]], vol: 0.36 * k * h, hit: 0.018, spread: 0.2, lp: 500, ms: 1.1, pulse: 1.8, rough: 0.5 });
    s.noise('body', { t, dur: 0.10, f: 450 + r * 200, q: 0.8, type: 'lowpass', vol: 0.68 * k, attack: 0.003 * a, hp: 130, linger: 0.17 });
    s.noise('body', { t, dur: 0.11, f: 1450 + r * 400, q: 0.6, vol: 0.62 * k, attack: 0.004 * a, linger: 0.17 });
    dust(s, 'crack', { t, dur: 0.10, n: 260, f: 3000 + r * 700, q: 0.45, vol: 2.1 * k, rise: 0.06 * a, decay: 3.2 });
    dust(s, 'tail', { t: t + 0.005, dur: 0.15, n: 130, f: 5600, q: 0.5, vol: 1.3 * k, rise: 0.08 * a, decay: 4 });
  },
  tile(s, t, k, h, a) {   // the old heel click 1700-2200 Hz + short thud 380-460 Hz
    const r = s.rnd();
    if (h > 0.3) modes(s, 'low', { t, parts: [[150, 0.04, 0.7], [240, 0.035, 1]], vol: 0.23 * k * h, hit: 0.008, spread: 0.16, lp: 1000 / a, ms: 0.6, pulse: 1.4, rough: 0.5 });
    modes(s, 'body', { t, parts: [[410, 0.03, 1], [680, 0.024, 0.8], [1080, 0.02, 0.7]], vol: 0.34 * k, hit: 0.008, spread: 0.12, lp: 5000 / a, ms: 0.25 });
    s.noise('body', { t, dur: 0.06, f: 380 + r * 80, q: 0.8, type: 'lowpass', vol: 0.4 * k, attack: 0.0015 * a, hp: 120, linger: 0.22 });
    s.noise('crack', { t, dur: 0.052, f: 1700 + r * 500, q: 1.2, vol: 0.78 * k, attack: 0.002 * a, linger: 0.24 });
    s.noise('crack', { t, dur: 0.034, f: 4300, q: 0.6, vol: 0.38 * k, attack: 0.0012 * a, linger: 0.12 });
    dust(s, 'tail', { t: t + 0.003, dur: 0.09, n: 70, f: 5200, q: 0.5, vol: 1.3 * k, rise: 0.05, decay: 3.5 });
  },
  wood(s, t, k, h, a) {   // the old hollow knock: 190-230 Hz, 850-1050 Hz, thud under 300 Hz
    const r = s.rnd();
    if (h > 0.3) modes(s, 'low', { t, parts: [[128, 0.08, 0.6], [205, 0.095, 1], [335, 0.095, 1]], vol: 0.33 * k * (0.35 + 0.65 * h), hit: 0.009, spread: 0.07, lp: 1600 / a, ms: 0.5, pulse: 1, rough: 0.6 });
    modes(s, 'body', { t, parts: [[540, 0.065, 0.8], [900, 0.055, 1], [1380, 0.042, 0.7], [2150, 0.03, 0.6]], vol: 0.40 * k, hit: 0.007, spread: 0.1, lp: 6000 / a, ms: 0.2 });
    s.noise('body', { t, dur: 0.07, f: 300, q: 0.8, type: 'lowpass', vol: 0.4 * k * h, attack: 0.002, hp: 90 });
    s.noise('crack', { t, dur: 0.045, f: 2400 + r * 600, q: 0.55, vol: 0.78 * k, attack: 0.0012 * a, linger: 0.1 });
    dust(s, 'tail', { t: t + 0.003, dur: 0.10, n: 60, f: 4300, q: 0.5, vol: 1.2 * k, decay: 3.2 });
  },
  metal(s, t, k, h, a) {   // plate: boom 90-160 Hz, many uneven partials between 250 Hz and 6 kHz, highs gone first
    if (h > 0.3) modes(s, 'low', { t, parts: [[118, 0.10, 1], [182, 0.09, 0.8]], vol: 0.20 * k * (0.3 + 0.7 * h), hit: 0.010, spread: 0.1, lp: 1000 / a, ms: 0.6, pulse: 1.2, rough: 0.6 });
    modes(s, 'body', { t, parts: [[287, 0.23, 0.7], [391, 0.26, 0.7], [463, 0.28, 0.8], [622, 0.23, 0.7], [741, 0.27, 0.8], [936, 0.23, 0.7], [1130, 0.24, 0.7], [1420, 0.19, 0.7], [1690, 0.18, 0.6]], vol: 0.145 * k, hit: 0.007, spread: 0.1, lp: 7000 / a, ms: 0.2 });
    if (h !== 0.5) modes(s, 'crack', { t, parts: [[2160, 0.09, 0.8], [2780, 0.08, 0.8], [3370, 0.07, 0.7], [4120, 0.06, 0.6], [5210, 0.05, 0.6], [6500, 0.04, 0.5]], vol: 0.19 * k, hit: 0.004, spread: 0.1, ms: 0.08 });
    s.noise('crack', { t, dur: 0.045, f: 2900, q: 0.5, vol: 0.72 * k, attack: 0.001 * a, linger: 0.1 });
    s.noise('body', { t, dur: 0.24, f: 900, q: 0.5, vol: 0.14 * k, attack: 0.002 * a });
    dust(s, 'mech', { t: t + 0.004, dur: 0.11, n: 40, f: 4400, q: 0.7, vol: 1.1 * k, decay: 3 });
  },
};

// heel, then the sole rolls down, then the toe pushes off (weaker, softer) and scrapes; the kit moves along
function step(s, g) {
  const toe = s.rnd(0.048, 0.074), G = GROUND[g], soft = g === 'sand' ? 1 : g === 'wood' ? 0.45 : 0.52;
  G(s, 0, s.vary(1, 0.08), 1, 1); G(s, s.rnd(0.012, 0.022), s.vary(0.42 * soft, 0.25), 0.5, 3); G(s, toe, s.vary(0.40 * soft, 0.25), 0.25, 3);
  s.noise('tail', { t: toe - 0.014, dur: 0.12, f: g === 'sand' ? 3000 : 2300, f2: 5200, q: 0.6, vol: s.vary(g === 'sand' ? 0.12 : 0.09, 0.3), attack: 0.02 });
  s.noise('mech', { t: 0.012, dur: 0.18, f: s.vary(1900, 0.2), q: 0.6, vol: s.vary(0.09, 0.4), attack: 0.035 });
}
// both feet, the weight of the body, then the gear settles
function land(s, g) {
  const G = GROUND[g], two = s.rnd(0.014, 0.034);
  G(s, 0, 1, 1.3, 1); G(s, two, s.vary(0.85, 0.1), 1.2, 1.4);
  modes(s, 'low', { t: 0.002, parts: [[88, 0.09, 0.6], [140, 0.08, 1], [225, 0.06, 0.8]], vol: 0.34, hit: 0.025, spread: 0.16, lp: 600, ms: 1.2, pulse: 1.4, rough: 0.6 });
  s.noise('body', { t: 0.003, dur: 0.14, f: 300, q: 0.7, type: 'lowpass', vol: 0.36, attack: 0.004, hp: 90 });
  const j = s.rnd(0.05, 0.08); s.noise('body', { t: j, dur: 0.07, f: s.vary(900, 0.3), q: 0.6, vol: 0.22, attack: 0.006 }); dust(s, 'tail', { t: j, dur: 0.12, n: 90, f: 3500, q: 0.5, vol: 0.8, rise: 0.15, decay: 3 });
  for (const [d, k] of [[0, 1], [s.rnd(0.025, 0.045), 0.6], [s.rnd(0.06, 0.09), 0.3]]) modes(s, 'mech', { t: j + d, parts: [[1450, 0.014, 0.8], [2350, 0.014, 1], [3700, 0.012, 0.8], [5600, 0.01, 0.6]], vol: 0.13 * k, hit: 0.009, spread: 0.2, pulse: 0 });
  s.noise('tail', { t: 0.025, dur: 0.26, f: 1700, f2: 2800, q: 0.5, vol: 0.15, attack: 0.03 });
}

// --- hits
function flesh(s) {   // the old band at 700 Hz, now on top of a padded thud and under a wet slap
  modes(s, 'low', { parts: [[125, 0.055, 0.6], [190, 0.05, 1], [310, 0.04, 0.8]], vol: 0.42, hit: 0.012, spread: 0.1, lp: 1200, ms: 0.7, pulse: 1.3, rough: 0.5 });
  s.noise('body', { dur: 0.15, f: s.vary(700, 0.12), f2: 420, q: 0.9, vol: 0.8, attack: 0.001, linger: 0.12 });
  s.noise('crack', { dur: 0.075, f: s.vary(2600, 0.15), f2: 1200, q: 0.7, vol: 0.85, attack: 0.0009, linger: 0.16 });
  s.noise('crack', { dur: 0.022, f: 5000, q: 0.5, vol: 0.45, attack: 0.0006 });
  const w = s.rnd(0.014, 0.024);
  s.noise('tail', { t: w, dur: 0.10, f: s.vary(1000, 0.2), f2: s.vary(2200, 0.2), q: 2, vol: 0.85, attack: 0.006, linger: 0.1 });
  dust(s, 'tail', { t: w, dur: 0.14, n: 60, f: 1900, q: 2, vol: 2.6, rise: 0.1, decay: 3, pow: 3 });
}
// helmet: the two old pitches, 2600 and 3900 Hz (now 3780: no clean fifth), among uneven neighbours; close pairs make it rough instead of sweet
const HELMET = [[1190, 0.06, 0.4], [1830, 0.09, 0.5], [2180, 0.09, 0.5], [2600, 0.21, 0.9], [2715, 0.19, 0.8], [3180, 0.17, 0.7], [3780, 0.20, 0.8], [3990, 0.17, 0.8], [4870, 0.14, 0.8], [5930, 0.12, 0.8], [7400, 0.09, 0.8], [9300, 0.07, 0.8], [11600, 0.05, 0.7]];
function dink(s) {
  const r = s.vary(1, 0.03);
  modes(s, 'crack', { parts: HELMET, vol: 0.34, rate: r, spread: 0.012, hit: 0.005, ms: 0.05, pulse: 1.1, rough: 0.7 });
  modes(s, 'crack', { parts: crowd(s, 26, 1500, 9500, 0.27, 1), vol: 0.34, rate: r, spread: 0, hit: 0.004, ms: 0.06, pulse: 0.8 });
  s.noise('crack', { dur: 0.022, f: 4200, q: 0.4, vol: 0.6, attack: 0.0003 });
  modes(s, 'low', { parts: [[215, 0.05, 0.9], [330, 0.05, 1]], vol: 0.62, hit: 0.006, spread: 0.06, lp: 2000, ms: 0.45, pulse: 1.2, rough: 0.5 });
  s.noise('body', { dur: 0.09, f: 1400, f2: 700, q: 0.7, vol: 1.5, linger: 0.14 });
  dust(s, 'body', { t: 0.002, dur: 0.07, n: 60, f: 1500, q: 0.7, vol: 11, decay: 2.6 });   // crunch
  const t = s.rnd(0.03, 0.045); modes(s, 'mech', { t, parts: HELMET.slice(2, 10), vol: 0.07, rate: r * 0.985, hit: 0.003, ms: 0.05 }); dust(s, 'tail', { t: 0.02, dur: 0.14, n: 24, f: 5200, q: 0.8, vol: 6, decay: 2 });
}
function stone(s) {
  s.blast('crack', { ms: 0.07, vol: 0.25 }); s.noise('crack', { dur: 0.022, f: 4400, q: 0.6, vol: 0.95, attack: 0.0002 });
  modes(s, 'body', { parts: [[460, 0.028, 0.6], [820, 0.026, 0.9], [1240, 0.024, 1], [2150, 0.02, 0.9], [3300, 0.018, 0.9]], vol: 0.30, hit: 0.004, spread: 0.15, ms: 0.1 });
  modes(s, 'low', { parts: [[210, 0.035, 1]], vol: 0.18, hit: 0.006, spread: 0.15, lp: 1500, ms: 0.6 });
  s.noise('body', { dur: 0.07, f: 3400, f2: 2000, q: 0.5, vol: 0.55, attack: 0.0006, linger: 0.12 });
  dust(s, 'tail', { t: 0.002, dur: 0.16, n: 130, f: 4300, q: 0.5, vol: 2.2, decay: 4 });
  s.grains('tail', { t: 0.05, dur: 0.30, n: 20, f: [2200, 7500], q: 1.6, len: [0.0012, 0.005], vol: 0.6, fall: 1.7, decay: 3.4 });
  for (const t of [s.rnd(0.025, 0.05), s.rnd(0.07, 0.13)]) modes(s, 'tail', { t, parts: [[1500, 0.018, 0.6], [2900, 0.016, 1], [4600, 0.012, 0.8]], vol: s.rnd(0.05, 0.16), hit: 0.003, spread: 0.2, pulse: 0 });   // chips
}
function sandHit(s) {
  modes(s, 'low', { parts: [[150, 0.045, 0.7], [240, 0.04, 1], [380, 0.03, 0.8]], vol: 0.42, hit: 0.009, spread: 0.12, lp: 1500, ms: s.rnd(0.45, 0.8), pulse: s.rnd(0.7, 1.2), rough: 0.7 });
  s.noise('body', { dur: 0.08, f: 750, q: 0.6, vol: 0.6, attack: 0.0008 });
  s.noise('crack', { dur: 0.025, f: 3600, q: 0.5, vol: 0.6, attack: 0.0004 });
  s.noise('tail', { t: 0.001, dur: 0.18, f: 3200, f2: 5200, q: 0.5, vol: 0.38, attack: 0.005 });
  dust(s, 'tail', { t: 0.002, dur: 0.25, n: 380, f: 3700, q: 0.45, vol: 1.9, rise: 0.04, decay: 4.5 });
}
function woodHit(s) {
  const r = s.vary(1, 0.12);
  s.noise('crack', { dur: 0.018, f: 4200, q: 0.5, vol: 0.85, attack: 0.0002 });
  modes(s, 'low', { parts: [[185, 0.085, 0.7], [262, 0.09, 1]], rate: r, vol: 0.32, hit: 0.005, spread: 0.05, lp: 3000, ms: 0.4 });
  modes(s, 'body', { parts: [[430, 0.08, 1], [690, 0.065, 0.9], [1130, 0.052, 0.9], [1780, 0.038, 0.8], [2700, 0.026, 0.7]], rate: r, vol: 0.32, hit: 0.004, spread: 0.07, ms: 0.15 });
  s.noise('body', { t: 0.0005, dur: 0.05, f: 1900, f2: 1000, q: 0.6, vol: 0.55, linger: 0.12 });
  dust(s, 'tail', { t: 0.003, dur: 0.09, n: 60, f: 3300, q: 0.6, vol: 2.2, decay: 3.2 });   // splinters
  s.grains('tail', { t: 0.04, dur: 0.18, n: 10, f: [1400, 4200], q: 2, len: [0.0012, 0.005], vol: 0.4, fall: 1.7, decay: 3 });
}
const PLATE = [[640, 0.08, 0.45], [905, 0.13, 0.6], [1130, 0.14, 0.6], [1370, 0.21, 1], [1690, 0.15, 0.7], [1980, 0.17, 0.9], [2560, 0.19, 0.8], [3040, 0.12, 0.6], [3420, 0.14, 0.7], [4650, 0.11, 0.7], [6200, 0.08, 0.6], [8100, 0.05, 0.4]];
function metalHit(s, v) {   // variants: from a thick plate (dull) to a thin one (ringing), the last one with a ricochet
  const [rate, dead] = [[0.88, 0.8], [1.14, 1.5], [1, 1.15], [1.28, 1.45], [1.05, 0.9]][v % 5];
  s.noise('crack', { dur: 0.018, f: 5000, q: 0.5, vol: 1.5, attack: 0.0002 }); s.noise('body', { dur: 0.07, f: 1900, q: 0.55, vol: 0.55, linger: 0.12 });
  modes(s, 'body', { parts: PLATE.map(([f, d, a]) => [f, d * dead * 0.85, a]), rate: rate * s.vary(1, 0.04), vol: 0.15, hit: 0.004, spread: 0.07, ms: 0.09 });
  modes(s, 'body', { parts: crowd(s, 44, 950, 9500, 0.22 * dead, 1.15), vol: 0.22, spread: 0, hit: 0.005, ms: 0.08 });
  modes(s, 'low', { parts: [[205, 0.05, 1], [340, 0.05, 0.7]], vol: 0.24, hit: 0.005, spread: 0.12, lp: 2000, ms: 0.5 });
  dust(s, 'tail', { t: 0.003, dur: 0.14, n: 45, f: 5500, q: 0.6, vol: 4.5, decay: 3 });
  if (v === 4) whine(s, 0.004, 0.42, 4600, 1350);
}
// ricochet: the deformed bullet tumbles away, its hum falls in pitch and flutters
function whine(s, t, dur, f, f2) {
  let p = 0, h = 0, n1 = 0, n2 = 0; const n = Math.ceil(dur * RATE), sp = s.rnd(95, 130), w = s.rnd(0, 6);
  wave(s, 'tail', t, n, (i) => {
    const x = i / n, F = f2 + (f - f2) * Math.exp(-3.2 * x); n1 += (s.rnd(-1, 1) - n1) * 0.004; n2 += (s.rnd(-1, 1) - n2) * 0.02; h += sp * (1 - 0.35 * x + 4 * n1) / RATE; const am = 0.72 + 0.22 * Math.sin(2 * Math.PI * h + w) + 0.9 * n2;
    p += F * (1 + 0.6 * n1 + 0.012 * am) / RATE; const e = Math.min(1, x / 0.04) * Math.exp(-4.2 * x) * Math.min(1, (1 - x) * 12), a = 2 * Math.PI * p;
    return e * am * (Math.sin(a) + 0.45 * Math.sin(a * 1.53 + 1) + 0.3 * Math.sin(a * 2 + 2) + 0.9 * s.rnd(-1, 1));
  }, 0.13, [s.filter('highpass', 900)]);
}
// a bullet faster than sound: pressure up, falling evenly through zero, up again within a fifth of a millisecond; then torn air
function whiz(s) {
  const n = Math.round(s.rnd(0.19, 0.27) * RATE / 1000), N = (t, k) => wave(s, 'crack', t, n + 1, (i) => 1 - 2 * i / n, k, [s.filter('lowpass', 9000, 0.6)]);
  N(0, 0.75); s.noise('crack', { dur: 0.016, f: 3000, q: 0.45, vol: 0.95, attack: 0.0002 });
  s.noise('body', { dur: 0.050, f: 1500, q: 0.6, vol: 0.75, attack: 0.0003, linger: 0.1 });
  const e = s.rnd(0.005, 0.010); N(e, -0.28); s.noise('body', { t: e, dur: 0.04, f: 2400, q: 0.6, vol: 0.4 });
  s.noise('tail', { t: 0.001, dur: s.rnd(0.18, 0.26), f: s.vary(3700, 0.15), f2: s.vary(1100, 0.15), q: 1.4, vol: 0.42, attack: 0.003, linger: 0.04 });
  dust(s, 'tail', { t: 0.002, dur: 0.15, n: 160, f: 2600, q: 0.7, vol: 0.9, decay: 4 });
}
// --- grenades on stone
const SHELL = [[1180, 0.05, 0.8], [1530, 0.06, 1], [2270, 0.05, 0.7], [2790, 0.055, 0.9], [3370, 0.05, 0.6], [4130, 0.045, 0.7], [5710, 0.035, 0.6], [7300, 0.025, 0.4]];
function bounce(s) {
  const r = s.vary(1, 0.12), hit = (t, k) => {
    modes(s, 'body', { t, parts: other(s, SHELL, k < 1 ? 0.25 : 0.6), rate: r, vol: 0.3 * k, lp: k < 1 ? 5000 : 0, hit: 0.0035, spread: 0.02, ms: 0.09 });
    modes(s, 'low', { t, parts: [[230, 0.04, 0.8], [390, 0.035, 1], [640, 0.025, 0.7]], vol: 0.45 * k, hit: 0.004, spread: 0.14, lp: 3000, ms: s.rnd(0.25, 0.45) });
    s.noise('crack', { t, dur: 0.02, f: 2600, q: 0.7, vol: 0.85 * k, attack: 0.0004 }); s.noise('crack', { t, dur: 0.008, f: 6000, q: 0.5, vol: 0.7 * k, attack: 0.0002 });
  };
  hit(0, 1); hit(s.rnd(0.055, 0.095), s.rnd(0.12, 0.2));
  for (const t of [s.rnd(0.008, 0.014), s.rnd(0.02, 0.034)]) modes(s, 'mech', { t, parts: [[3700, 0.03, 1], [5200, 0.025, 0.8], [7600, 0.02, 0.5]], vol: 0.10, hit: 0.003, spread: 0.06, pulse: 0 });   // the lever rattles
  dust(s, 'tail', { t: 0.004, dur: 0.09, n: 26, f: 4500, q: 0.8, vol: 1.5, decay: 3 }); s.noise('tail', { t: 0.006, dur: 0.15, f: 2100, f2: 1300, q: 0.7, vol: 0.05, attack: 0.02, linger: 0.4 });   // it turns over, scraping
}
const BOTTLE = [[1420, 0.08, 0.5], [2280, 0.12, 0.8], [3510, 0.16, 1], [3660, 0.14, 0.6], [4930, 0.14, 0.8], [6480, 0.11, 0.6], [8350, 0.08, 0.45], [10400, 0.05, 0.3]];
function glass(s) {
  const r = s.vary(1, 0.06), hit = (t, k) => {
    modes(s, 'body', { t, parts: other(s, BOTTLE, k < 1 ? 0.25 : 0.7), rate: r, vol: 0.22 * k, hit: 0.0022, spread: 0.012, ms: 0.05 });
    modes(s, 'low', { t, parts: [[330, 0.04, 1], [560, 0.035, 0.8], [910, 0.03, 0.5]], vol: 0.4 * k, hit: 0.004, spread: 0.06, lp: 3500, ms: 0.3 });   // the full bottle: a damped thunk
    s.noise('crack', { t, dur: 0.012, f: 3800, q: 0.7, vol: 0.6 * k, attack: 0.0003 });
  };
  const t = s.rnd(0.06, 0.10); hit(0, 1); hit(t, s.rnd(0.2, 0.3)); if (s.rnd() < 0.7) hit(t + s.rnd(0.035, 0.05), 0.13);
  s.noise('tail', { t: 0.015, dur: 0.12, f: 900, f2: 1500, q: 1.5, vol: 0.24, attack: 0.02 });   // slosh
}
// g: overall gain into the soft clip, so that only the very tips are rounded
const D = {}, add = (name, n, len, loud, hp, g, make, drive = 1.4) => { D[name] = { len, n, loud, out: { hp, drive }, make: (s, v) => { s.bus.gain.value = g; make(s, v); } }; };
for (const [g, l, big] of [['sand', -7.9, -9], ['tile', -7.9, -9], ['wood', -7.5, -8.5], ['metal', -7.5, -8.5]]) {
  add('step.' + g, 6, { sand: 0.24, tile: 0.18, wood: 0.19, metal: 0.33 }[g], l, 60, { sand: 0.9, tile: 0.76, wood: 0.5, metal: 0.58 }[g], (s) => step(s, g)); add('land.' + g, 3, 0.26, big, 50, g === 'wood' ? 0.52 : 0.6, (s) => land(s, g));
}
add('flesh', 4, 0.18, -9, 90, 0.66, flesh); add('dink', 3, 0.26, -6, 120, 0.29, dink);
add('impact.stone', 5, 0.40, -7.5, 120, 0.7, stone); add('impact.sand', 4, 0.27, -9, 90, 0.72, sandHit); add('impact.wood', 4, 0.25, -7.5, 110, 0.7, woodHit); add('impact.metal', 5, 0.45, -7.5, 120, 0.43, metalHit);
add('whiz', 5, 0.23, -7, 250, 0.8, whiz); add('bounce', 4, 0.17, -10, 120, 0.42, bounce); add('bounce.glass', 3, 0.27, -10, 150, 0.55, glass);
export default D;
