// Reload, handling, knife, grenade and cartridge case cues, heard close up from my own hands. Each starts from the band and timing of the first
// synthesised set (voice: its filter frequency) and gets the parts that were missing: the edge of the contact, the resonances of the piece that
// is struck, its mass, and rough rubbing instead of an even hiss. Sliding cues are audible from 0, the stop follows 40 to 90 ms later.
import { RATE } from './engine.js';

// resonances of a piece [Hz, decay in s to -60 dB, level]: n between lo and hi Hz, strongest near top, d: decay at 1 kHz, shorter the higher.
// Level + or -: which way it swings first, so that they do not all pile up into one spike. The same on every load (seeds: those where no partial sticks out).
// low: how fast the level drops below top; pair: thin or round pieces ring in close pairs (this far apart), which beat instead of whistling
const piece = (seed, n, lo, hi, top, d, slope = 0.42, low = 0.6, pair = 0) => { let a = seed * 7919; const r = () => (a = a * 16807 % 2147483647) / 2147483647; r(); const all = Array.from({ length: n }, (_, i) => { const f = lo * (hi / lo) ** ((i + 0.15 + r() * 0.7) / n); return [f, Math.min(d * 0.66, d * (f / 1000) ** -slope) * (0.8 + r() * 0.4), (f / top) ** (f < top ? low : -0.7) * (0.6 + r() * 0.4) * (r() < 0.5 ? -1 : 1)]; });
  return pair ? all.flatMap(([f, D, a]) => [[f, D, a * 0.8], [f * (1 + pair * (0.4 + r())), D * (0.7 + r() * 0.3), -a * (0.45 + r() * 0.35)]]) : all; };
const P = {
  latch:   piece(22, 38, 1900, 14500, 4600, 0.062, 0.3, 0.75),  // small spring steel: catch, selector, hammer
  bolt:    piece(5, 46, 520, 14000, 3300, 0.17),          // bolt carrier in a receiver
  slide:   piece(7, 42, 850, 14500, 4000, 0.15),          // pistol slide on its frame
  carrier: piece(53, 44, 430, 12500, 2500, 0.18),         // the heavier carrier and buffer of an AR
  handle:  piece(14, 42, 680, 14000, 3000, 0.155),        // bolt of a sniper rifle
  pump:    piece(25, 46, 400, 12500, 2500, 0.15),         // fore-end, action bars, tube
  mag:     piece(17, 36, 400, 12500, 2300, 0.10),         // full rifle magazine
  pmag:    piece(22, 32, 640, 13000, 3000, 0.085),        // pistol magazine
  box:     piece(51, 38, 300, 11000, 1700, 0.11),         // belt box
  hull:    piece(29, 20, 560, 8000, 1500, 0.05, 0.3),     // plastic shotgun shell
  blade:   piece(38, 11, 2300, 13500, 5600, 0.40, 0.42, 1, 0.006),
  spoon:   piece(41, 14, 1900, 14000, 4600, 0.36, 0.42, 0.9, 0.008),   // grenade lever
  bottle:  piece(61, 10, 1350, 10500, 2900, 0.15, 0.42, 0.7, 0.007),
  rifle:   piece(51, 10, 3900, 15500, 6600, 0.50, 0.7, 1.2, 0.007),    // brass cases
};
// resonators of a piece (hold < 1: damped by the hand). Whatever is sent into the returned node plays them: a blow, a second contact, rubbing.
// (q / F evens out the levels: a blow of level 1 makes each partial about as loud as its own level)
const body = (s, parts, vol = 1, rate = 1, hold = 1) => {
  const inp = s.ctx.createGain();
  for (const [f, d, a] of parts) { const F = s.vary(f * rate, 0.008), q = 0.455 * F * d * hold * s.len, g = s.ctx.createGain(); g.gain.value = vol * a * s.rnd(0.78, 1) * q * RATE / (19 * F); inp.connect(s.filter('bandpass', F, q)).connect(g).connect(s.role(F < 1000 ? 'body' : 'mech')); }
  const z = s.ctx.createGain(); z.gain.value = 0.01; z.connect(inp); s.noise(z, { dur: 0.7, vol: 0 }); return inp;   // (inaudible: browsers put resonators to sleep too early without any input)
};
// two parts meet at t. on: resonators, ms: contact time (steel 0.08, polymer 0.2, hand 0.5), edge / snap: click and hiss of the contact,
// voice: [Hz, q, s, level] band of the old recipe, knock: [Hz, s, level] the mass behind it, fizz: [s, level] the many small resonances up high, with a weak, longer ring behind them
const hit = (s, t, v, { on, ms = 0.09, edge = 0.4, snap = 0.5, voice, knock, fizz }) => {
  const k = (x) => s.vary(x * v, 0.1);
  s.blast('crack', { t, ms, vol: k(edge) }); s.noise('crack', { t, dur: 0.022, f: 4200, type: 'highpass', q: 0.5, vol: k(snap), attack: 0.0002, lp: 14000 });
  if (on) { s.blast(on, { t, ms, vol: v * 0.6 }); s.noise(on, { t, dur: 0.008, f: 3200, q: 0.35, vol: v * 0.45, attack: 0.0002 }); }
  if (fizz) { s.noise('crack', { t, dur: fizz[0], f: 5200, f2: 3000, q: 0.4, vol: k(fizz[1]), attack: 0.0004 }); s.noise('tail', { t: t + 0.003, dur: fizz[0] * 2.3, f: 2300, f2: 1100, q: 0.6, vol: k(fizz[1] * 0.2), attack: 0.004 }); }
  if (voice) s.noise('body', { t, dur: voice[2], f: s.vary(voice[0], 0.05), q: voice[1], vol: k(voice[3]), attack: 0.0003 });
  if (knock) { const f = s.vary(knock[0], 0.05); s.blast('low', { t, ms: 170 / f, vol: k(knock[2] * 0.95) }); s.noise('low', { t, dur: knock[1], f: f * 1.15, f2: f * 0.8, q: 0.9, vol: k(knock[2] * 4.6), attack: 0.0008 }); s.tone('low', { t, dur: knock[1] * 0.55, f: f * 1.2, f2: f * 0.75, vol: k(knock[2] * 0.36), attack: 0.0006 }); }
};
// parts rubbing along each other from t for dur: noise with an irregular level (up: where it is loudest, end: level at the stop), also sent into `on`
const rub = (s, role, { t = 0, dur, f, f2 = f, q = 0.9, vol, rough = 0.75, up = 0.3, end = 0.6, step = 0.002, on, send = 0.05, lp = 0 }) => {
  const g = s.ctx.createGain(), n = Math.max(6, Math.round(dur / step)), c = new Float32Array(n + 1); if (end < 0.4) dur *= s.len;   // (a slide up to a stop keeps its time)
  for (let i = 0; i < n; i++) { const p = i / n; c[i] = vol * (p < up ? 0.45 + 0.55 * p / up : end ** ((p - up) / (1 - up))) * (1 - rough + rough * 1.6 * s.rnd() ** 1.5) * (end < 0.4 ? Math.min(1, (1 - p) * 1.7) ** 3 : 1); }
  if (t) g.gain.setValueAtTime(0, 0); g.gain.setValueCurveAtTime(c, t, dur); g.connect(s.role(role));
  if (on) { const w = s.ctx.createGain(); w.gain.value = send; g.connect(w).connect(on); }
  s.noise(g, { t, dur: dur * 2.3 / s.len, f, f2: f2 === f ? 0 : f * (f2 / f) ** 2.3, q, vol: 1, attack: 0.0006, linger: 1, lp });
};
// every cue ends with faint reflections from my own body, the gun and the ground (role tail), so that it does not hang in a vacuum
const near = (s) => s.echo('tail', [[s.rnd(0.0045, 0.0065), 0.09, 4800], [s.rnd(0.011, 0.015), 0.07, 3300], [s.rnd(0.021, 0.028), 0.05, 2400], [s.rnd(0.036, 0.046), 0.035, 1700]]);
// gains that bring the peaks of the quieter sounds to about 0.7 to 0.9 as well (all others: 0.38)
const G = { grab: 1, nadetoss: 3.8, nadecatch: 1, nadecatchglass: 1, magtap: 0.7, knifeflip: 4, knifecatch: 1.1, 'knife.swing': 0.6, 'knife.stab': 0.9, 'knife.flesh': 0.7, pin: 0.9, throw: 1, case: 1.3 };
const D = {}, add = (name, loud, len, make, n = 3, out = {}) => { D[name] = { len, n, loud, out: { hp: 95, ...out }, make: (s, v) => { s.bus.gain.value = G[name] || 0.38; make(s, v); near(s); } }; };

// --- magazine
add('magrelease', -22, 0.11, (s) => { const on = body(s, P.latch, 0.5); hit(s, 0, 1, { on, edge: 0.42, snap: 0.45, voice: [3000, 1.2, 0.032, 0.9], knock: [440, 0.055, 0.6], fizz: [0.05, 0.35] }); s.blast(on, { t: s.rnd(0.006, 0.009), ms: 0.08, vol: 0.45 }); });
add('magout', -17, 0.17, (s) => {
  const on = body(s, P.mag, 0.42); hit(s, 0, 1, { on, ms: 0.12, edge: 0.4, snap: 0.45, voice: [1500, 1, 0.07, 0.9], knock: [320, 0.09, 0.6] });
  rub(s, 'mech', { t: 0.012, dur: s.rnd(0.12, 0.14), f: 2700, f2: 1500, vol: 0.34, up: 0.2, end: 0.03, on, send: 0.035 }); s.noise('low', { t: 0.026, dur: 0.12, f: 640, f2: 420, q: 1.2, vol: 0.32, attack: 0.012 });
});
add('magout.pistol', -19, 0.14, (s) => {
  const on = body(s, P.pmag, 0.42); hit(s, 0, 1, { on, edge: 0.4, snap: 0.45, voice: [1950, 1, 0.055, 0.8], knock: [450, 0.07, 0.5] });
  rub(s, 'mech', { t: 0.008, dur: s.rnd(0.085, 0.1), f: 3600, f2: 2100, vol: 0.34, up: 0.2, end: 0.03, on, send: 0.035 }); s.noise('low', { t: 0.018, dur: 0.085, f: 860, f2: 600, q: 1.2, vol: 0.2, attack: 0.008 });
});
add('magout.mg', -15, 0.21, (s) => {
  const on = body(s, P.box, 0.42); hit(s, 0, 1, { on, ms: 0.16, edge: 0.4, snap: 0.42, voice: [1200, 0.9, 0.085, 0.9], knock: [215, 0.13, 0.55] });
  rub(s, 'mech', { t: 0.015, dur: s.rnd(0.16, 0.18), f: 2000, f2: 1100, vol: 0.32, up: 0.25, end: 0.03, on, send: 0.03 }); s.grains('tail', { t: 0.02, dur: 0.13, n: 16, f: [2600, 7000], q: 2.5, len: [0.003, 0.007], vol: 0.22, fall: 1.2, decay: 1.6 });
});
// pushed in: a short slide, then it seats against the catch: a heavy clack with the click of the catch right behind it
const seat = (s, t, v, { p, rate = 1, f, voice, knock, fizz = [0.11, 0.5], slide = 0.3, catchAt = 0.009 }) => {
  const on = body(s, P[p], 0.42 * v, rate), c = body(s, P.latch, 0.3 * v, rate * 0.94);
  rub(s, 'mech', { dur: t, f: f * 0.8, f2: f * 1.25, vol: slide, up: 0.75, end: 0.9, on, send: 0.022 });
  hit(s, t, v, { on, ms: 0.13, edge: 0.4, snap: 0.42, voice, knock, fizz }); s.blast(c, { t: t + s.vary(catchAt, 0.2), ms: 0.08, vol: 0.9 });
};
add('magin', -15, 0.23, (s) => seat(s, s.rnd(0.042, 0.048), 1, { p: 'mag', f: 2200, voice: [1700, 0.8, 0.075, 1], knock: [250, 0.12, 0.62] }));
add('magin.pistol', -17, 0.23, (s) => seat(s, s.rnd(0.04, 0.044), 1, { p: 'pmag', f: 2900, voice: [2200, 0.9, 0.055, 0.95], knock: [340, 0.09, 0.68], catchAt: 0.007 }));
add('magin.mg', -13, 0.25, (s) => { seat(s, s.rnd(0.055, 0.062), 1, { p: 'box', f: 1600, voice: [1300, 0.8, 0.095, 1], knock: [175, 0.13, 0.7], catchAt: 0.012 }); s.grains('tail', { t: 0.064, dur: 0.11, n: 18, f: [2400, 7000], q: 2.5, len: [0.003, 0.007], vol: 0.22, fall: 1.7, decay: 2 }); });
add('magtap', -20, 0.12, (s) => { const on = body(s, P.mag, 0.2, s.rnd(0.94, 1.06)); hit(s, 0, 1, { ms: 0.45, edge: 0.42, snap: 0.10, voice: [s.rnd(460, 600), 0.7, 0.07, 0.8], knock: [s.rnd(190, 235), 0.10, 0.6] }); s.noise('crack', { dur: 0.02, f: 2300, q: 0.7, vol: 0.3 }); s.blast(on, { t: s.rnd(0.003, 0.005), ms: 0.16, vol: 0.9 }); });

// --- actions. home: the moving part slams shut at 0. stop: pulled back along its rails, stopped after `at` s
const home = (s, v, { p, rate = 1, ms = 0.09, voice, knock, fizz = [0.15, 0.62], second = 0.008, twang = 0, edge = 0.45, snap = 0.6 }) => {
  const on = body(s, P[p], 0.5, rate); hit(s, 0, v, { on, ms, edge, snap, voice, knock, fizz });
  const t = s.vary(second, 0.15); s.blast(on, { t, ms: ms * 1.3, vol: 0.5 * v }); s.noise('mech', { t, dur: 0.02, f: 5200, q: 0.8, vol: 0.3 * v });   // locks / settles
  if (twang) rub(s, 'tail', { t: 0.012, dur: 0.14, f: 1500, f2: 900, q: 1.4, vol: twang, up: 0.05, end: 0.03, rough: 0.9, step: 0.0035 });         // the spring behind it
};
const stop = (s, v, { p, rate = 1, at, f, f2, slide = 0.3, first = 0.3, voice, knock, fizz = [0.13, 0.55], ms = 0.1, edge = 0.4, snap = 0.5 }) => {
  const on = body(s, P[p], 0.45, rate); if (first) { s.blast(on, { ms: 0.1, vol: first }); s.noise('mech', { dur: 0.02, f: f * 1.4, q: 0.9, vol: first, attack: 0.0003 }); }
  rub(s, 'mech', { dur: at, f, f2, vol: slide, up: 0.5, end: 0.75, on, send: 0.022 }); hit(s, at, v, { on, ms, edge, snap, voice, knock, fizz });
};
add('boltback', -16, 0.27, (s) => stop(s, 1, { p: 'bolt', at: s.rnd(0.052, 0.06), f: 2800, f2: 1900, first: 0.4, voice: [2000, 0.9, 0.07, 0.8], knock: [290, 0.10, 0.75] }));
add('boltfwd', -14, 0.24, (s) => home(s, 1, { p: 'bolt', rate: 1.05, voice: [3000, 0.8, 0.055, 1], knock: [280, 0.10, 0.85], second: 0.006, twang: 0.08 }));
add('sliderelease', -14, 0.24, (s) => home(s, 1, { p: 'slide', rate: 0.95, voice: [2500, 0.8, 0.06, 1], knock: [320, 0.10, 0.9], second: 0.008, twang: 0.07, snap: 0.65 }));
// drawing a pistol: hand and cloth as it comes up, the slide pulled back and let go (quieter than in a reload), or the grip slapping into the palm after a spin
add('pistolup', -25, 0.2, (s) => { const on = body(s, P.pmag, 0.14, 1.1); rub(s, 'body', { dur: 0.13, f: 900, f2: 1500, q: 0.5, vol: 0.3, up: 0.35, end: 0.05, rough: 0.9, step: 0.004 }); const t = s.rnd(0.05, 0.062); hit(s, t, 0.8, { ms: 0.4, edge: 0.4, snap: 0.1, voice: [800, 0.7, 0.05, 0.8], knock: [260, 0.07, 0.45] }); s.blast(on, { t: t + 0.003, ms: 0.14, vol: 0.7 }); });
add('pistolback', -22, 0.22, (s) => stop(s, 1, { p: 'slide', rate: 1.02, at: s.rnd(0.042, 0.048), f: 3000, f2: 2000, slide: 0.34, first: 0.28, voice: [2400, 0.9, 0.05, 0.85], knock: [360, 0.08, 0.7] }));
add('pistolfwd', -20, 0.24, (s) => home(s, 1, { p: 'slide', rate: 0.97, voice: [2500, 0.8, 0.055, 1], knock: [310, 0.1, 0.95], second: 0.007, twang: 0.06, snap: 0.55 }));
add('pistolcatch', -22, 0.18, (s) => { const on = body(s, P.slide, 0.28, 0.9); hit(s, 0, 1, { ms: 0.4, edge: 0.45, snap: 0.15, voice: [720, 0.7, 0.06, 1], knock: [235, 0.09, 0.6] }); s.blast(on, { t: 0.003, ms: 0.11, vol: 0.8 }); s.blast(on, { t: s.rnd(0.016, 0.022), ms: 0.1, vol: 0.35 }); });
add('boltrelease', -14, 0.26, (s) => { home(s, 1, { p: 'carrier', ms: 0.12, voice: [1500, 0.8, 0.10, 1.1], knock: [185, 0.15, 0.95], fizz: [0.15, 0.42], second: 0.012, edge: 0.42, snap: 0.42 }); rub(s, 'tail', { t: 0.014, dur: 0.22, f: 1150, f2: 1500, q: 5, vol: 0.4, up: 0.08, end: 0.05, rough: 0.8, step: 0.0045 }); });   // paddle: heavy, then the buffer spring
add('hkslap', -13.5, 0.24, (s) => {
  const on = body(s, P.bolt, 0.4, 1.16), t = s.rnd(0.013, 0.016); hit(s, 0, 1, { ms: 0.4, edge: 0.7, snap: 0.25, voice: [650, 0.7, 0.06, 1.3], knock: [230, 0.09, 0.6] });
  hit(s, t, 1, { on, edge: 0.45, snap: 0.6, fizz: [0.14, 0.6], voice: [2800, 0.8, 0.055, 1], knock: [320, 0.09, 0.5] }); s.blast(on, { t: t + 0.007, ms: 0.12, vol: 0.45 }); rub(s, 'tail', { t: t + 0.012, dur: 0.12, f: 1400, f2: 900, q: 1.4, vol: 0.1, up: 0.05, end: 0.03, rough: 0.9, step: 0.0035 });
});
add('chback', -16, 0.28, (s) => stop(s, 1, { p: 'bolt', rate: 1.1, at: s.rnd(0.05, 0.057), f: 2900, f2: 1700, slide: 0.36, first: 0.3, voice: [2600, 1, 0.055, 0.8], knock: [320, 0.09, 0.85] }));
add('chfwd', -14, 0.24, (s) => { const h = body(s, P.latch, 0.35, 0.8); home(s, 1, { p: 'bolt', rate: 0.88, ms: 0.1, voice: [2100, 0.8, 0.075, 1], knock: [225, 0.13, 0.8], second: 0.01, twang: 0.13 }); s.blast(h, { t: s.rnd(0.02, 0.026), ms: 0.09, vol: 0.9 }); });   // the handle clicks in behind the carrier
add('slidefwd', -15, 0.23, (s) => home(s, 1, { p: 'slide', rate: 1.08, voice: [3000, 0.8, 0.05, 1], knock: [380, 0.09, 1], second: 0.006, twang: 0.05, snap: 0.7 }));
add('boltlift', -19, 0.18, (s) => { const on = body(s, P.handle, 0.45, 1.1); hit(s, 0, 1, { on, edge: 0.4, snap: 0.45, voice: [2600, 1, 0.045, 0.8], knock: [420, 0.07, 0.65], fizz: [0.11, 0.45] }); rub(s, 'mech', { t: 0.01, dur: 0.075, f: 2600, f2: 3300, vol: 0.18, up: 0.3, end: 0.04, on, send: 0.03 }); });
add('boltpull', -16, 0.28, (s) => stop(s, 1, { p: 'handle', at: s.rnd(0.066, 0.074), f: 2300, f2: 1500, slide: 0.38, first: 0.25, voice: [2300, 1, 0.06, 0.8], knock: [310, 0.09, 0.75] }));
add('boltpush', -16, 0.25, (s) => stop(s, 0.55, { p: 'handle', rate: 0.86, at: s.rnd(0.066, 0.074), f: 1400, f2: 2500, slide: 0.5, first: 0.16, voice: [1500, 0.7, 0.07, 1], knock: [240, 0.09, 0.85], ms: 0.2, edge: 0.4, snap: 0.25, fizz: [0.08, 0.35] }));   // ends softly: the lock is a cue of its own
add('boltlock', -15, 0.24, (s) => home(s, 1, { p: 'handle', ms: 0.1, voice: [2200, 0.8, 0.06, 1], knock: [250, 0.12, 0.9], second: 0.009, edge: 0.42, snap: 0.5 }));

// --- shotgun
add('shell', -17, 0.17, (s) => { const on = body(s, P.hull, 0.6), c = body(s, P.latch, 0.3, 0.75), t = s.rnd(0.044, 0.056); s.blast(on, { ms: 0.2, vol: 0.35 }); rub(s, 'mech', { dur: t, f: 1500, f2: 2300, vol: 0.32, up: 0.4, end: 0.8, on, send: 0.04 }); hit(s, t, 1, { on, ms: 0.16, edge: 0.4, snap: 0.36, voice: [1900, 0.9, 0.05, 0.8], knock: [340, 0.08, 0.7] }); s.blast(c, { t: t + 0.003, ms: 0.09, vol: 0.9 }); }, 4);
add('pumpback', -14, 0.27, (s) => stop(s, 1, { p: 'pump', at: s.rnd(0.05, 0.058), f: 1700, f2: 1100, slide: 0.42, first: 0.3, voice: [1500, 0.8, 0.08, 0.95], knock: [210, 0.13, 0.65], ms: 0.13 }));
add('pumpfwd', -13, 0.27, (s) => stop(s, 1, { p: 'pump', rate: 1.12, at: s.rnd(0.046, 0.053), f: 1500, f2: 2300, slide: 0.4, first: 0.2, voice: [2000, 0.8, 0.075, 1], knock: [235, 0.13, 0.7], edge: 0.45, snap: 0.6, fizz: [0.14, 0.6] }));

// --- small parts and hands
add('grab', -24, 0.16, (s) => { const on = body(s, P.bolt, 0.12); hit(s, 0, 1, { ms: 0.5, edge: 0.4, snap: 0.08, voice: [700, 0.7, 0.05, 0.7], knock: [250, 0.07, 0.4] }); s.blast(on, { t: 0.002, ms: 0.16, vol: 0.8 }); rub(s, 'tail', { t: 0.004, dur: 0.07, f: 2600, f2: 1800, q: 0.6, vol: 0.2, up: 0.1, end: 0.1 }); });
add('hammer', -18, 0.27, (s) => {
  const on = body(s, P.latch, 0.5, 0.72), t = s.rnd(0.127, 0.134); hit(s, 0, 0.55, { on, ms: 0.1, edge: 0.4, snap: 0.4, voice: [2600, 1.1, 0.04, 0.8], knock: [430, 0.06, 0.4], fizz: [0.05, 0.4] });
  rub(s, 'tail', { t: 0.012, dur: t - 0.014, f: 2200, f2: 3200, vol: 0.05, up: 0.8, end: 0.8, on, send: 0.03 }); hit(s, t, 1, { on, edge: 0.45, snap: 0.6, voice: [3600, 1.2, 0.035, 0.9], knock: [470, 0.06, 0.65], fizz: [0.07, 0.5] });
});
// scope zoom: two tiny dry ticks of the ring, nothing low in them
add('zoom', -26, 0.06, (s) => { for (const [t, v] of [[0, 1], [s.rnd(0.026, 0.03), 0.75]]) hit(s, t, v, { on: body(s, P.latch, 0.3, 1.5, 0.35), ms: 0.05, edge: 0.4, snap: 0.3, voice: [4300, 1.2, 0.009, 0.7] }); }, 3, { hp: 1100 });
add('switch', -21, 0.11, (s) => { const on = body(s, P.latch, 0.5, 0.88); hit(s, 0, 1, { on, ms: 0.08, edge: 0.42, snap: 0.45, voice: [3500, 1.2, 0.028, 0.9], knock: [500, 0.05, 0.6], fizz: [0.05, 0.4] }); s.blast(on, { t: s.rnd(0.004, 0.006), ms: 0.08, vol: 0.5 }); });
// cloth: several soft folds of wide noise, never an even hiss
const cloth = (s, role, { t = 0, dur, f, vol, n = 3 }) => { for (let i = 0; i < n; i++) { const a = t + dur * i / n * s.rnd(0.8, 1.1), d = dur / n * s.rnd(1.5, 2.2) * (i < n - 1 ? 1 : 1.5); rub(s, role, { t: a, dur: d, f: f * s.rnd(0.75, 1.35), f2: f * s.rnd(0.7, 1.2), q: 0.45, vol: vol * s.rnd(0.7, 1) * 0.62 ** i, rough: 0.95, up: s.rnd(0.2, 0.4), end: 0.05, step: 0.004 }); } };
add('nadetoss', -23, 0.25, (s) => { cloth(s, 'body', { dur: 0.13, f: 1000, vol: 0.4, n: 2 }); rub(s, 'low', { dur: 0.17, f: 420, f2: 700, q: 0.8, vol: 0.4, up: 0.25, end: 0.05, rough: 0.4, step: 0.006 }); cloth(s, 'crack', { t: 0.01, dur: 0.1, f: 3800, vol: 0.07, n: 2 }); });
const palm = (s, v = 1) => { hit(s, 0, v, { ms: 0.45, edge: 0.42, snap: 0.12, voice: [640, 0.7, 0.06, 1.05], knock: [225, 0.08, 0.4] }); s.noise('crack', { dur: 0.022, f: 2300, q: 0.7, vol: 0.36 * v }); };
add('nadecatch', -21, 0.12, (s) => { const on = body(s, P.spoon, 0.2, 1.1, 0.3), b = body(s, P.mag, 0.2, 1.3); palm(s); s.blast(b, { ms: 0.14, vol: 0.8 }); s.blast(on, { t: s.rnd(0.009, 0.014), ms: 0.08, vol: 0.9 }); });
add('nadecatchglass', -21, 0.18, (s) => { const on = body(s, P.bottle, 0.34, 1, 0.65); palm(s); s.blast(on, { t: 0.001, ms: 0.12, vol: 1 }); rub(s, 'tail', { t: 0.03, dur: 0.12, f: 700, f2: 1100, q: 1.6, vol: 0.12, up: 0.3, end: 0.05, step: 0.009 }); });
add('knifeflip', -24, 0.22, (s) => { const on = body(s, P.blade, 0.09, 1, 0.45); for (let i = 0; i < 3; i++) rub(s, i ? 'body' : 'low', { t: i * 0.046, dur: 0.075 + i * 0.022, f: 1000 + i * 300, f2: 1600 + i * 300, q: 1.3, vol: 0.42 * 0.55 ** i, up: 0.4 - i * 0.08, end: 0.05, rough: 0.5, step: 0.004, lp: 5200 }); s.blast(on, { ms: 0.09, vol: 0.7 }); s.noise('mech', { dur: 0.012, f: 5000, q: 1, vol: 0.25 }); });
add('knifecatch', -22, 0.15, (s) => { const on = body(s, P.blade, 0.2, 1, 0.4); palm(s, 0.9); s.blast(on, { t: s.rnd(0.004, 0.007), ms: 0.08, vol: 0.9 }); s.noise('mech', { t: 0.004, dur: 0.012, f: 5000, q: 1.2, vol: 0.25 }); });

// --- knife
// air torn by a blade or an arm: a band (two filters in a row) that shoots up and falls again, its edge hissing above it, the push below it
const cut = (s, { dur, peak, f, top, end, vol = 1, q = 1.3, edge = 0.4 }) => {
  const n = Math.round(dur / 0.004); dur = peak + (dur - peak) * s.len;
  const air = (role, k, qq, v, late = 0) => {
    const g = s.ctx.createGain(), c = new Float32Array(n + 1), [a, b] = [1, 1.25].map((m) => { const x = s.filter('bandpass', f * k * m, qq); x.frequency.setValueAtTime(f * k * m, 0); x.frequency.exponentialRampToValueAtTime(top * k * m, late + peak); x.frequency.exponentialRampToValueAtTime(end * k * m, late + dur); return x; });
    for (let i = 0; i < n; i++) { const p = i / n * dur; c[i] = 2 * v * vol * (p < peak ? 0.1 + 0.9 * (p / peak) ** 1.8 : Math.exp(-(p - peak) / (dur - peak) * 6)) * s.rnd(0.5, 1.3); }
    if (late) g.gain.setValueAtTime(0, 0); g.gain.setValueCurveAtTime(c, late, dur); a.connect(b).connect(g).connect(s.role(role)); s.noise(a, { t: late, dur: dur * 2.3 / s.len, f: 120, type: 'highpass', q: 0.5, vol: 1, attack: 0.001, linger: 1 });
  };
  air('body', 1, q, 1); air('crack', 2.9, 0.8, edge); air('low', 0.33, 1, 0.8); air('tail', 0.62, 1.2, 0.3, 0.028);
};
add('knife.swing', -14, 0.27, (s, v) => cut(s, { dur: s.rnd(0.19, 0.24), peak: s.rnd(0.036, 0.05), f: 1000, top: s.rnd(1650, 2150) + (v & 1) * 250, end: 600, q: 2.2, edge: 0.13 }), 4);
add('knife.stab', -12, 0.27, (s) => { cut(s, { dur: 0.22, peak: s.rnd(0.058, 0.068), f: 450, top: s.rnd(1150, 1450), end: 450, q: 1.5, edge: 0.17 }); cloth(s, 'mech', { dur: 0.16, f: 1500, vol: 0.22, n: 2 }); s.noise('low', { t: 0.03, dur: 0.16, f: 200, f2: 130, q: 1, vol: 0.5, attack: 0.03 }); });
add('knife.flesh', -9, 0.26, (s) => {
  hit(s, 0, 1, { ms: 0.45, edge: 0.48, snap: 0.2, voice: [650, 0.7, 0.16, 1.8], knock: [140, 0.17, 0.52] }); s.noise('crack', { dur: 0.09, f: 2300, f2: 1100, q: 0.8, vol: 0.7, attack: 0.0006 });
  rub(s, 'mech', { t: 0.012, dur: 0.1, f: 1900, f2: 900, q: 0.8, vol: 0.9, up: 0.12, end: 0.05, rough: 0.95, step: 0.005 }); s.grains('tail', { t: 0.04, dur: 0.16, n: 18, f: [700, 2600], q: 2.2, len: [0.004, 0.009], vol: 0.42, fall: 1.4, decay: 2 });
}, 3, { hp: 60 });

// --- grenades
add('pin', -16, 0.39, (s) => {
  const ring = body(s, P.latch, 0.4, 0.8), sp = body(s, P.spoon, 0.6), t = s.rnd(0.055, 0.066); hit(s, 0, 0.45, { on: ring, edge: 0.4, snap: 0.5, voice: [3200, 1.1, 0.04, 0.8], knock: [520, 0.06, 0.4] }); rub(s, 'mech', { t: 0.004, dur: t - 0.006, f: 3600, f2: 5200, vol: 0.2, up: 0.4, end: 0.5, on: ring, send: 0.03 });
  hit(s, t, 0.9, { on: sp, ms: 0.08, edge: 0.4, snap: 0.55, voice: [4300, 0.9, 0.05, 0.7], knock: [480, 0.06, 0.4] }); s.blast(sp, { t: t + s.rnd(0.02, 0.03), ms: 0.09, vol: 0.4 });
});
add('throw', -16, 0.31, (s) => { cut(s, { dur: 0.26, peak: s.rnd(0.055, 0.07), f: 480, top: s.rnd(950, 1150), end: 420, q: 0.9, edge: 0.2 }); cloth(s, 'mech', { dur: 0.18, f: 2100, vol: 0.32, n: 3 }); s.noise('low', { dur: 0.08, f: 260, q: 1, vol: 0.45, attack: 0.004 }); });

// --- spent cases on stone: each bounce wakes the brass differently, the gaps shrink, then it rolls out
const tinkle = (s, { p, rate = 1, n, gap, keep, dull, click, spread = 0.3 }) => {
  const on = body(s, p, 0.3, rate); let t = 0, g = gap, v = 1;
  for (let i = 0; i < n; i++) {
    const w = body(s, p.filter((_, k) => (k + i) % 2), 0.4, rate * s.vary(1, 0.01)); s.blast(w, { t, ms: 0.07, vol: v * 1.7 }); s.blast(on, { t, ms: 0.09, vol: v * 1.2 }); s.noise('crack', { t, dur: 0.012, f: click, q: 0.6, vol: v * 0.5, attack: 0.0002 });
    if (i < 4) s.noise('body', { t, dur: 0.028, f: dull, q: 0.8, vol: v * 0.8, attack: 0.0003 });
    t += g * s.vary(1, spread); g *= keep * s.vary(1, 0.12); v *= s.rnd(0.5, 0.8);
  }
  s.grains('tail', { t: t * 0.7, dur: 0.12, n: 9, f: [click * 0.8, click * 1.9], q: 5, len: [0.002, 0.005], vol: 0.07, fall: 1, decay: 1.5 });
};
add('case', -21, 0.55, (s, v) => tinkle(s, { p: P.rifle, rate: 1 - v * 0.02, n: 5, gap: 0.13, keep: 0.68, dull: 1700, click: 5000 }), 3, { hp: 250 });
// running low: a thin dry tick of sheet steel over my own shot; on the last round a longer, lower clink (the follower hits the top of the magazine)
add('lowammo', -21, 0.07, (s) => {
  const on = body(s, P.latch, 0.3, 1.3, 0.35); s.blast(on, { ms: 0.05, vol: 0.8 });
  s.ring('mech', { parts: [[4300, 0.032, 1], [6450, 0.022, 0.6], [9200, 0.012, 0.3]], vol: 0.5, spread: 0.006 });
  s.noise('crack', { dur: 0.006, f: 7500, q: 0.9, vol: 0.3, attack: 0.0002 });
}, 3, { hp: 2000 });
add('lowammo.last', -19, 0.17, (s) => {
  const on = body(s, P.latch, 0.35, 0.85, 0.6); s.blast(on, { ms: 0.07, vol: 0.9 });
  s.ring('mech', { parts: [[2450, 0.11, 1], [3870, 0.075, 0.65], [6100, 0.035, 0.3]], vol: 0.45, spread: 0.006 });
  s.noise('crack', { dur: 0.008, f: 5200, q: 0.8, vol: 0.35, attack: 0.0002 });
  s.ring('mech', { t: 0.045, parts: [[2450, 0.09, 1], [3870, 0.06, 0.6]], vol: 0.24, spread: 0.006 });
}, 3, { hp: 1400 });
export default D;
