// Gunshots. The numbers per gun are those of the first synthesised set (f / q: band of the bark, dec: its decay, thump: weight), now played
// by more layers: pressure wave, ragged gas, crack, bark, body, weight, action, first reflections. The open-air tail is a sound of its own
// (tail.*), so that automatic fire keeps clear reports and only the last shot rolls on. far.*: the same guns heard from 60 m and more.
import { RATE } from './engine.js';

const G = {
  //          bark Hz  q     dec    thump  class   differences from the class (table C); own: which fixed pattern is its voice; eq: timbre, [Hz, dB, Hz, dB, dB above 5 kHz]
  glock:     [2600, 0.9, 0.09, 140, 'pistol', { own: 12, ms: 0.28, rate: 1.12, pre: 0.93, eq: [1900, 2, 600, -1, 1] }],
  p2000:     [2300, 0.9, 0.10, 130, 'pistol', { own: 5, ms: 0.36, crack: 1.3, pre: 0.88, eq: [1000, 2.5, 2800, 0.5, 1] }],
  p250:      [2000, 0.9, 0.12, 115, 'pistol', { own: 7, ms: 0.46, low: 1.15, loud: -2.5, rate: 0.9, crack: 2, pre: 0.88, eq: [560, 2.5, 1800, -1, 1] }],
  fiveseven: [2900, 1.1, 0.10, 150, 'pistol', { own: 19, ms: 0.20, crack: 1.25, low: 1.05, rate: 1.2, eq: [2700, 3, 500, -1, 2] }],
  tec9:      [2450, 1.0, 0.08, 135, 'pistol', { shut: 0.041, own: 1, ms: 0.32, gas: 1.1, mech: 0.19, at: 0.017, rate: 0.85, crack: 1.3, pre: 0.85, eq: [1500, 4, 3500, -2, 0] }],
  cz75:      [2350, 1.0, 0.08, 125, 'pistol', { shut: 0.03, own: 19, ms: 0.30, mech: 0.14, at: 0.019, pre: 0.92, eq: [3600, 3.5, 1400, -1.5, 1] }],
  elite:     [2500, 0.9, 0.09, 135, 'pistol', { shut: 0.042, own: 8, ms: 0.34, rate: 0.95, low: 1.15, pre: 0.78, eq: [420, 2, 900, -1.5, 2.5] }],
  deagle:    [1000, 0.8, 0.28, 90, 'heavy', { low: 1.1, own: 10, ms: 0.62, rate: 0.75, crack: 3.5, pre: 0.78, eq: [250, 2.5, 1500, 1, 2] }],
  revolver:  [850, 0.7, 0.34, 75, 'heavy', { low: 0.55, own: 13, ms: 0.72, mech: 0, loud: 2, crack: 2.6, pre: 0.9, eq: [900, 4, 300, -2, 1] }],
  mac10:     [2300, 1.0, 0.07, 120, 'smg', { shut: 0.036, own: 12, ms: 0.42, mech: 0.26, rate: 0.75, crack: 2.1, pre: 0.85, eq: [850, 4, 2600, -2, 0] }],
  mp9:       [2500, 1.0, 0.07, 120, 'smg', { own: 7, ms: 0.30, eq: [1800, 3, 700, -1.5, 0] }],
  mp7:       [2700, 1.1, 0.07, 125, 'smg', { shut: 0.029, own: 18, ms: 0.22, crack: 1.05, low: 0.9, rate: 1.15, pre: 0.95, eq: [3400, 4, 900, -2, 1] }],
  ump45:     [1900, 0.9, 0.10, 105, 'smg', { shut: 0.045, own: 9, ms: 0.55, low: 1, loud: -1.8, rate: 0.7, at: 0.02, crack: 2.5, pre: 0.8, eq: [330, 3, 1900, 0.5, 1] }],
  p90:       [2800, 1.1, 0.065, 130, 'smg', { shut: 0.026, low: 1.1, own: 2, ms: 0.20, crack: 1.2, rate: 1.3, eq: [2400, 3, 1100, -2, 2] }],
  bizon:     [2200, 1.0, 0.075, 115, 'smg', { shut: 0.038, own: 5, ms: 0.38, mech: 0.2, rate: 0.9, pre: 0.93, eq: [1300, 2.5, 300, 1, 1] }],
  galil:     [1500, 0.9, 0.15, 100, 'rifle', { low: 1.1, own: 3, ms: 0.46, crack: 2.6, pre: 0.85, eq: [1150, 3, 2600, 1, 1] }],
  famas:     [1700, 0.9, 0.14, 100, 'rifle', { shut: 0.035, low: 1.0, own: 6, ms: 0.32, crack: 1.35, loud: -0.4, rate: 1.15, pre: 0.92, eq: [2700, 3, 800, -1, 2] }],
  ak47:      [1250, 0.8, 0.20, 95, 'rifle', { shut: 0.05, own: 15, ms: 0.64, low: 1.25, gas: 1.05, crack: 2.6, mech: 0.13, rate: 0.85, pre: 0.75, gasT: 0.021, eq: [420, 3, 2300, 1.5, 1] }],
  m4a4:      [1650, 0.9, 0.16, 100, 'rifle', { mid: 1.05, shut: 0.038, low: 1.05, own: 18, ms: 0.36, crack: 1.55, rate: 1.1, gasT: 0.014, bark: 0.42, pre: 0.92, eq: [2000, 4, 300, -2, 2] }],
  sg553:     [1400, 0.85, 0.18, 92, 'rifle', { shut: 0.047, mid: 0.95, gasT: 0.016, low: 1.1, own: 16, ms: 0.44, crack: 2.1, pre: 0.9, eq: [700, 3, 2600, 1, 2] }],
  aug:       [1550, 0.9, 0.17, 96, 'rifle', { own: 8, ms: 0.40, mech: 0.09, crack: 2.0, pre: 0.92, eq: [620, 2, 2200, 1.5, 1] }],
  negev:     [1150, 0.8, 0.17, 78, 'mg', { shut: 0.03, own: 12, ms: 0.42, mech: 0.14, low: 0.66, eq: [1300, 2, 350, -2, 1] }],
  m249:      [1050, 0.8, 0.20, 72, 'mg', { own: 11, ms: 0.56, low: 0.62, crack: 1.9, pre: 0.7, eq: [480, 3, 1900, -1, 1] }],
  nova:      [800, 0.7, 0.32, 70, 'shotgun', { crack: 2.4, low: 0.58, own: 7, ms: 0.95, pre: 0.95, eq: [700, 3, 1800, -0.5, 1] }],
  xm1014:    [900, 0.7, 0.28, 72, 'shotgun', { shut: 0.062, mid: 1.0, own: 13, ms: 0.80, mech: 0.08, loud: 2.1, low: 0.5, crack: 1.45, eq: [1300, 1.5, 450, -1, 0] }],
  mag7:      [700, 0.7, 0.34, 62, 'shotgun', { own: 18, ms: 1.1, low: 0.42, crack: 1.9, pre: 0.82, eq: [380, 3, 1100, -1.5, 1] }],
  sawedoff:  [650, 0.6, 0.36, 58, 'shotgun', { own: 16, ms: 1.2, crack: 1.7, loud: 3, low: 0.33, eq: [2600, 4, 800, -2, 2] }],
  ssg08:     [1300, 0.8, 0.35, 80, 'sniper', { own: 6, ms: 0.52, low: 0.6, loud: 1.5, crack: 1.7, eq: [1400, 0.5, 450, -1, 0] }],
  awp:       [720, 0.7, 0.76, 60, 'sniper', { body: 0.125, own: 2, ms: 0.88, crack: 2.5, low: 0.66, pre: 0.8, eq: [300, 1, 2300, 2.5, 4] }],
  g3sg1:     [1050, 0.75, 0.40, 70, 'sniper', { body: 0.125, shut: 0.062, own: 6, ms: 0.66, mech: 0.1, loud: 1.8, crack: 2.6, low: 0.54, pre: 0.88, eq: [850, 4, 2200, -1, 0] }],
  scar20:    [1100, 0.75, 0.38, 72, 'sniper', { low: 0.58, own: 10, ms: 0.58, mech: 0.09, rate: 1.1, loud: 1.8, pre: 0.92, eq: [2300, 3, 700, -2.5, 1] }],
};
// per class: len of the head, loud (dB, my AK = 0), bark / body: factor on the old decays, gasT: how long the gas roars (s), layer levels,
// mid: the low-pass body, pre: how hard all of it drives the clip, mech: level of the action, at: when it hits
// its stop, shut: how much later it closes (rate: its pitch), echo: first reflections, room: their distance, drive of the soft clip
const C = {
  pistol:  { len: 0.32, loud: -3, bark: 0.72, body: 0.42, gasT: 0.012, gas: 0.85, mid: 1.3, low: 0.95, crack: 1.15, mech: 0.11, at: 0.024, shut: 0.036, echo: 0.15, room: 0.7, drive: 1.6 },
  heavy:   { len: 0.41, loud: 1.5, bark: 0.36, body: 0.2, gasT: 0.020, gas: 1.0, mid: 1.3, low: 0.85, crack: 1.4, mech: 0.1, at: 0.040, shut: 0.055, echo: 0.21, room: 1.1, drive: 1.8 },
  smg:     { len: 0.31, loud: -2.5, bark: 0.72, body: 0.42, gasT: 0.010, gas: 0.9, mid: 1.35, low: 0.92, crack: 1.15, mech: 0.155, at: 0.012, shut: 0.032, echo: 0.14, room: 0.6, drive: 1.6 },
  rifle:   { len: 0.38, loud: 0, bark: 0.45, body: 0.29, gasT: 0.018, gas: 1.0, mid: 1.2, low: 0.88, crack: 1.05, mech: 0.095, at: 0.018, shut: 0.043, echo: 0.2, room: 0.88, drive: 1.9 },
  mg:      { len: 0.32, loud: 0.5, bark: 0.38, body: 0.23, gasT: 0.014, gas: 1.1, mid: 1.35, low: 0.85, crack: 1.4, mech: 0.155, at: 0.014, shut: 0.033, echo: 0.16, room: 0.68, drive: 2 },
  shotgun: { len: 0.45, loud: 2.5, bark: 0.32, body: 0.19, gasT: 0.022, gas: 1.1, mid: 1.1, low: 0.62, crack: 1.85, mech: 0, at: 0.055, shut: 0.075, echo: 0.2, room: 1.25, drive: 1.8 },
  sniper:  { len: 0.50, loud: 3, bark: 0.24, body: 0.14, gasT: 0.022, gas: 1.05, mid: 1.15, low: 0.7, crack: 1.8, mech: 0, at: 0.034, shut: 0.055, echo: 0.22, room: 1.5, drive: 1.8 },
};
// a step with random numbers of its own (seed): what follows does not depend on how many it draws
function apart(s, seed, fn) { const keep = s.seed; s.seed = seed >>> 0; const r = fn(); s.seed = keep; return r; }

// the ragged roar behind the first pulse: n small pressure waves of random width (ms from .. to), sign and time in one buffer.
// own: seed of a pattern that all shots of a gun share - the voice of that gun; the shots only differ from it by small amounts
function gas(s, role, { t = 0, dur = 0.02, n = 16, ms = [0.12, 0.6], vol = 1, fall = 1.3, decay = 1.6, own = 0 }) {
  const max = Math.ceil(ms[1] * 0.0086 * RATE), b = new AudioBuffer({ length: Math.ceil(dur * s.len * RATE) + max + 12, sampleRate: RATE, numberOfChannels: 1 }), d = b.getChannelData(0);
  const pulses = () => Array.from({ length: n }, () => { const p = s.rnd() ** fall; return [p, ms[0] * (ms[1] / ms[0]) ** s.rnd() * RATE / 1000, vol * s.rnd(0.35, 1) * Math.exp(-p * decay) * (s.rnd() < 0.5 ? -1 : 1)]; });
  for (let [p, w, a] of own ? apart(s, own, pulses) : pulses()) {
    if (own) { w = s.vary(w, 0.07); a *= s.rnd(0.4, 1.4); }
    const o = 1 + Math.floor(p * dur * s.len * RATE + s.rnd(0, 18));
    for (let j = 0; j < w * 8 && o + j < d.length; j++) d[o + j] += a * (1 - j / w) * Math.exp(-j / w);
  }
  const src = s.ctx.createBufferSource(); src.buffer = b; src.connect(s.role(role)); src.start(t);
}
// noise whose level wanders by +-rough dB about every `step` seconds, like moving gas or scattered echoes. own: as above
function gust(s, role, { rough = 3, step = 0.01, own = 0, ...o }) {
  const g = s.ctx.createGain(), end = (o.t || 0) + o.dur * s.len; g.connect(s.role(role)); g.gain.setValueAtTime(1, 0);
  apart(s, s.rnd(1, 4e9), () => { for (let x = o.t || 0; x < end; x += step * s.rnd(0.5, 1.5)) g.gain.linearRampToValueAtTime(10 ** (s.rnd(-rough, rough) / 20), x + step * 0.5); });
  if (own) apart(s, own, () => s.noise(g, o)); else s.noise(g, o);
}
// steel stopping on steel: uneven partials from f to 4.5 f, each dying at its own speed, the high ones first. strike() plays it
function steel(s, own, f, dur = 0.011) {
  const b = new AudioBuffer({ length: Math.ceil(dur * 6 * s.len * RATE), sampleRate: RATE, numberOfChannels: 1 }), d = b.getChannelData(0), n = 14;
  apart(s, own, () => { for (let i = 0; i < n; i++) {
    const p = f * 4.5 ** ((i + s.rnd(0, 0.95)) / n), tau = dur * s.len * s.rnd(0.45, 1) * (f / p) ** 0.55 * RATE, r = Math.exp(-1 / tau), w = 2 * Math.PI * p / RATE, c = 2 * r * Math.cos(w);
    for (let j = 1, y = 0, z = s.rnd(0.35, 1) * Math.sin(w), m = Math.min(d.length, tau * 6); j < m; j++) { d[j] += z; const x = c * z - r * r * y; y = z; z = x; }
  } });
  return b;
}
function strike(s, buf, t, vol, rate = 1) { const src = s.ctx.createBufferSource(), g = s.ctx.createGain(); src.buffer = buf; src.playbackRate.value = s.vary(rate, 0.012); g.gain.value = vol; src.connect(g).connect(s.role('mech')); src.start(t); }

function shot(s, [bark, q, dec, thump, cls, o], own) {
  const c = { ...C[cls], ...o }, f = s.vary(bark * 0.76, 0.015), th = s.vary(thump, 0.02), k = (x) => s.vary(x, 0.09), ms = s.vary(c.ms, 0.06); s.bus.gain.value = c.pre || 1;
  // edge and pressure wave of the muzzle, then the gas roaring out
  s.blast('crack', { ms: ms * 0.45, vol: k(0.36) * c.crack });
  s.blast('body', { ms: ms * 1.7, vol: k(0.85) });
  const thin = s.filter('highpass', 170); thin.connect(s.filter('lowpass', 3600, 0.5)).connect(s.role('body'));   // the random part stays out of the weight, so that all shots hit equally hard, and leaves the top to the crack
  gas(s, thin, { t: 0.0012, dur: c.gasT, n: 16, ms: [ms * 0.8, ms * 2.6], vol: k(0.52) * c.gas, own: own + 1 });
  gas(s, 'crack', { t: 0.0006, dur: c.gasT * 0.8, n: 20, ms: [0.06, 0.2], vol: k(0.3) * c.crack, own: own + 2 });
  s.noise('crack', { dur: 0.05, f: 2400, type: 'highpass', q: 0.5, vol: k(0.16) * c.crack, attack: 0.0002, lp: 8000 });
  // the old bark and its low-pass body, shorter
  gust(s, 'body', { dur: dec * 1.35 * c.bark, f, f2: f * 0.65, q: q * 0.9, vol: k(1.5), attack: 0.0006, step: 0.004, rough: 4, lp: 700 + f * 1.25, own: own + 3 });
  gust(s, 'body', { dur: dec * 2.9 * c.body, f: f * 0.58, f2: f * 0.22, type: 'lowpass', q: 0.6, vol: k(2.2) * (c.mid || 1), attack: 0.001, hp: 170, step: 0.006, rough: 3.5, own: own + 4 });
  // weight: one slow pressure wave and a band of noise around the old thump, with only a touch of tone; over within a tenth of a second
  const deep = s.filter('lowpass', th * 2.4, 0.7); deep.connect(s.role('low')); s.blast(deep, { ms: 160 / Math.max(th, 85), vol: 0.9 * c.low });
  gust(s, 'low', { dur: 0.14 + dec * 0.06, f: th * 1.15, f2: th * 0.85, q: 1.0, vol: 1.6 * c.low, attack: 0.0015, rough: 1.5, own: own + 5 });
  s.tone('low', { dur: 0.08 + dec * 0.06, f: th * 1.75, f2: th * 0.8, vol: 0.46 * c.low, attack: 0.001 });
  if (cls === 'shotgun') gust(s, 'crack', { t: 0.002, dur: 0.07, f: 2700, f2: 1700, q: 0.6, vol: k(0.4), rough: 5, step: 0.004 });   // the shot column leaving
  if (c.mech) {   // bolt or slide hits its stop, rattles, closes again
    const t = c.at + s.rnd(0, 0.003), u = c.at + c.shut + s.rnd(0, 0.005), r = c.rate || 1, m = k(c.mech), clack = steel(s, own + 6, 1750 * r);
    strike(s, clack, t, m * 0.36); strike(s, clack, t + s.rnd(0.0015, 0.0035), m * 0.2, 1.06); strike(s, clack, u, m * 0.2, 1.17);
    s.noise('mech', { t, dur: 0.045, f: 3400 * r, q: 0.8, vol: m * 1.3 }); s.noise('mech', { t: u, dur: 0.035, f: 2900 * r, q: 0.9, vol: m * 0.65 });
  }
  // ground, the nearest walls, and between them a short scatter
  const z = c.room, e = c.echo;
  s.echo('tail', [[s.rnd(0.005, 0.008), e * 0.9, 4200], [s.rnd(0.017, 0.024) * z, e * 0.95, 2800 / z], [s.rnd(0.034, 0.046) * z, e * 0.8, 1900 / z], [s.rnd(0.058, 0.076) * z, e * 0.5, 1400 / z]]);
  gust(s, 'tail', { t: 0.012, dur: 0.26 + 0.24 * z, f: 1700, f2: 500, type: 'lowpass', q: 0.6, vol: k(0.75) * e, attack: 0.012, hp: 160, rough: 4, step: 0.009 });
}

// Suppressed: the old puff and "thwip", and the action as the leading voice. slide: [when it stops, when it closes again, pitch, level]
const SIL = {
  usp:   [1500, 1.4, 0.05, 90, { own: 10, loud: -11, slide: [0.011, 0.042, 1.1, 0.24], air: 0.18, ms: 0.5 }],
  m4a1s: [1200, 1.3, 0.06, 80, { own: 0, loud: -8, slide: [0.013, 0.048, 0.85, 0.24], air: 0.24, ms: 0.6 }],
  mp5sd: [1300, 1.5, 0.05, 85, { own: 14, loud: -11, slide: [0.008, 0.036, 0.95, 0.27], air: 0.15, ms: 0.45 }],
};
function silent(s, [bark, q, dec, thump, c], own) {
  const f = s.vary(bark * 0.76, 0.015), th = s.vary(thump, 0.02), k = (x) => s.vary(x, 0.09), [t1, t2, r, m] = c.slide;
  gust(s, 'body', { dur: dec * 2.2, f, f2: f * 0.45, q: q * 0.7, vol: k(1.3), attack: 0.0012, step: 0.005, lp: 2600, own: own + 1 });
  gust(s, 'body', { dur: dec * 2.0, f: 800, f2: 350, type: 'lowpass', vol: k(2.0), attack: 0.0015, step: 0.006, hp: 110, own: own + 2 });
  gas(s, 'body', { dur: 0.009, n: 8, ms: [c.ms, c.ms * 2], vol: k(0.3), own: own + 3 });
  s.noise('crack', { dur: 0.055, f: 3900, f2: 1700, q: 1.2, vol: k(0.4), attack: 0.001 });
  gust(s, 'crack', { dur: 0.08, f: 5200, f2: 2600, q: 0.6, vol: k(c.air), attack: 0.0015, step: 0.006, lp: 9000 });
  gust(s, 'low', { dur: 0.12, f: th * 2, f2: th * 1.3, q: 1.0, vol: 2, attack: 0.002, rough: 1.5, own: own + 4 });
  s.tone('low', { dur: 0.07, f: th * 2.2, f2: th * 1.2, vol: 0.28, attack: 0.0015 });
  const clack = steel(s, own + 5, 1750 * r, 0.012), a = t1 + s.rnd(0, 0.003), b = t2 + s.rnd(0, 0.005);
  strike(s, clack, a, k(m) * 0.55); strike(s, clack, a + s.rnd(0.0015, 0.004), k(m) * 0.35, 1.06); strike(s, clack, b, k(m) * 0.24, 1.17); strike(s, clack, b + s.rnd(0.004, 0.008), k(m) * 0.1, 1.2);
  for (const [t, v] of [[a, m], [b, m * 0.35]]) { s.noise('mech', { t, dur: 0.05, f: 3600 * r, q: 0.8, vol: k(v) * 2 }); s.noise('mech', { t, dur: 0.05, f: 900 * r, q: 1.2, vol: k(v) * 1.2 }); }
  s.echo('tail', [[s.rnd(0.010, 0.014), 0.12, 4000], [s.rnd(0.026, 0.034), 0.09, 3000], [s.rnd(0.048, 0.06), 0.05, 2200]]);
}

// Open-air tails, started 35 ms after the shot: 3-5 slaps from the walls of a stone town (12-60 m away) in a wash of echoes that falls
// evenly and gets duller. [len, loud, first Hz of the wash, slaps, low part, extra rolling echoes of the old set: [t, dur, f, f2, attack, vol]]
const TAIL = {
  pistol:  [0.9, -10, 1500, 4, 0.5],
  smg:     [0.8, -11, 1400, 3, 0.5],
  rifle:   [1.5, -8, 1150, 5, 0.7],
  heavy:   [1.3, -6, 950, 4, 0.9],
  shotgun: [1.6, -5, 850, 5, 1.0],
  sniper:  [2.5, -4, 900, 5, 1.0, [[0.12, 1.5, 520, 200, 0.03, 0.4], [0.33, 2.0, 360, 160, 0.06, 0.24]]],
  sil:     [0.35, -22, 1300, 3, 0.35],
};
// the AWP's own: twice as long, over a deep boom (the last two numbers: its level, and how long the echoes hold) that rolls on between the houses
const AWP = [4.6, 1, 900, 5, 0.9, [[0.12, 3.4, 520, 220, 0.03, 0.5], [0.33, 5, 380, 180, 0.06, 0.36], [0.62, 6, 300, 150, 0.14, 0.24]], 0.75, 1.9];
// a boom that sinks from 96 to 42 Hz and two waves of low noise behind it. Part of it runs through a soft bend: the overtones up to 330 Hz let small speakers show it too
function boom(s, v, len) {
  const fuzz = s.ctx.createWaveShaper(), g = s.ctx.createGain(); g.gain.value = 0.3; fuzz.curve = Float32Array.from({ length: 257 }, (_, i) => { const x = i / 128 - 1; return Math.tanh(x * 2.6 + 0.35) - Math.tanh(0.35); });
  fuzz.connect(s.filter('lowpass', 330, 0.5)).connect(g).connect(s.role('low'));
  for (const to of ['low', fuzz]) s.tone(to, { dur: len * 0.42, f: 96, f2: 42, vol: 0.8 * v, attack: 0.006 });
  for (const [t, dur, f, f2, attack, vol] of [[0, len * 0.95, 110, 62, 0.012, 1.5], [0.24, len * 1.15, 88, 54, 0.14, 0.9]]) for (const to of ['low', fuzz]) gust(s, to, { t, dur, f, f2, q: 0.9, vol: vol * v, attack, step: 0.09, rough: 3.5 });
}
const WALLS = [12, 20, 31, 45, 60];   // metres
function tail(s, [len, , f, slaps, low, roll = [], deep = 0, hold = 1.22]) {
  if (deep) boom(s, deep, len);
  const k = (x) => s.vary(x, 0.12), near = len < 0.5 ? 0.45 : 1, fade = len * hold;   // fade: s to -80 dB
  // the wash (level 1 = the loudness the slaps are measured against), a brighter part that dies sooner and a duller one that stays
  gust(s, 'tail', { dur: fade, f: f * 1.2, f2: f * 0.4, type: 'lowpass', q: 0.5, vol: 0.36, attack: 0.014, hp: 210, step: 0.03, rough: 2.5 });
  gust(s, 'tail', { t: 0.01, dur: fade * 0.55, f: f * 1.6, f2: f * 0.7, type: 'lowpass', q: 0.5, vol: 0.3, attack: 0.02, hp: 260, step: 0.02, rough: 3 });
  gust(s, 'crack', { dur: fade * 0.45, f: f * 2.0, f2: f * 0.9, q: 0.7, vol: 0.14, attack: 0.01, lp: f * 2.5, step: 0.02, rough: 3.5 });
  gust(s, 'low', { dur: fade * 0.7, f: 250, f2: 170, q: 0.8, vol: 0.42 * low, attack: 0.014, lp: 400, step: 0.04, rough: 2.5 });
  for (let i = 0; i < slaps; i++) {   // each one stands a little over the wash at its time, the far ones softer and longer
    const d = WALLS[i] * s.rnd(0.86, 1.16), t = Math.max(0.004, 2 * d / 343 * near - 0.035), a = 0.9 * 10 ** ((s.rnd(-3.5, 1.5) - 72 * t / (fade * s.len) - (i ? 0.5 : 0)) / 20);
    gust(s, 'tail', { t, dur: (0.17 + d * 0.006) * near, f: f * 1.7 * (12 / d) ** 0.3, f2: f * 0.55, type: 'lowpass', q: 0.6, vol: a, attack: 0.004 + d * 0.0003 * near, hp: 170, step: 0.009, rough: 4 });
  }
  for (const [t, dur, a, b, attack, vol] of roll) gust(s, 'tail', { t: k(t), dur, f: a, f2: b, q: 0.65, vol, attack, lp: a * 1.5, step: 0.05, rough: 3.5 });
}

// The shot from 60 m and more: a softened first arrival, slaps from walls near the listener and a rolling tail, no action
// [len, loud, bark Hz, width of the pressure wave ms, roar s, slaps, low, crack]
const FAR = {
  pistol:  [1.2, -2, 860, 0.7, 0.018, 3, 0.65, 0.22],
  smg:     [1.2, -2, 920, 0.65, 0.013, 3, 0.65, 0.26],
  rifle:   [1.8, 0, 850, 0.85, 0.024, 4, 0.75, 0.42],
  shotgun: [1.8, 1.5, 620, 1.2, 0.028, 4, 0.9, 0.36],
  sniper:  [2.4, 3, 640, 1.1, 0.030, 5, 0.9, 0.42],
};
function far(s, [len, , f0, ms, roar, slaps, low, crack]) {
  const f = s.vary(f0, 0.06), k = (x) => s.vary(x, 0.12), soft = s.filter('lowpass', 900 + f, 0.5); soft.connect(s.role('body'));
  gas(s, soft, { t: 0.0005, dur: roar, n: 20, ms: [ms * 0.6, ms * 1.8], vol: k(0.42), decay: 0.8 });
  gust(s, 'body', { dur: roar * 9, f: f * 1.5, f2: f * 0.7, type: 'lowpass', q: 0.6, vol: k(1.4), attack: 0.003, hp: 110, step: 0.006 });
  gust(s, 'crack', { dur: 0.09, f: 2200, f2: 1300, q: 0.7, vol: k(crack), attack: 0.002, lp: 3200, step: 0.005 });
  gust(s, 'low', { dur: 0.19, f: 180, f2: 125, q: 1.0, vol: k(2.4) * low, attack: 0.004, hp: 80, rough: 1.5 });
  // echoes: a dense part, a dull part that rolls on, and slaps from walls near the listener
  gust(s, 'tail', { t: 0.012, dur: len * 0.8, f: f * 1.4, f2: f * 0.6, type: 'lowpass', q: 0.5, vol: 0.2, attack: 0.03, hp: 180, step: 0.03, rough: 4 });
  gust(s, 'tail', { t: 0.02, dur: len * 1.3, f, f2: f * 0.42, type: 'lowpass', q: 0.5, vol: 0.08, attack: 0.05, hp: 150, step: 0.05, rough: 3.5 });
  gust(s, 'low', { t: 0.02, dur: len * 0.8, f: 230, f2: 150, q: 0.8, vol: 0.2 * low, attack: 0.03, hp: 90, lp: 450, step: 0.05, rough: 3.5 });
  for (let i = 0, t = 0; i < slaps; i++) {
    t += s.rnd(0.035, 0.075) * (1 + i * 0.6); const a = k(0.32) * 0.65 ** i * 10 ** (s.rnd(-3, 1.5) / 20);
    gust(s, 'tail', { t, dur: 0.2 + i * 0.07, f: f * 1.5 * 0.9 ** i, f2: f * 0.6, type: 'lowpass', q: 0.6, vol: a, attack: 0.006 + i * 0.004, hp: 150, step: 0.01, rough: 4.5 });
  }
}

const D = {}; let n = 0;
// salt: guns of the same length would otherwise share all their random numbers
const add = (name, len, num, loud, out, fn, row, pick = 0) => { const salt = ++n * 7919; D[name] = { len, n: num, loud, out, make(s) { s.seed += salt; fn(s, row, salt * 31 + pick * 104729); } }; };
for (const id in G) { const c = { ...C[G[id][4]], ...G[id][5] }; add('gun.' + id, c.len, 4, c.loud, { hp: 38, eq: [['peaking', c.eq[0], c.eq[1], 0.9], ['peaking', c.eq[2], c.eq[3], 0.9], ['highshelf', 5000, c.eq[4]]], drive: c.drive }, shot, G[id], c.own); }
for (const id in SIL) add('gun.' + id, 0.17, 4, SIL[id][4].loud, { hp: 60, drive: 0.9 }, silent, SIL[id], SIL[id][4].own);
for (const id in TAIL) add('tail.' + id, TAIL[id][0], 3, TAIL[id][1], { hp: 120 }, tail, TAIL[id]);
for (const id in FAR) add('far.' + id, FAR[id][0], 3, FAR[id][1], { hp: 85, drive: 1.6 }, far, FAR[id]);
add('tail.awp', AWP[0], 3, AWP[1], { hp: 32 }, tail, AWP);
export default D;
