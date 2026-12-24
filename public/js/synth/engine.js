// The game's sounds are synthesised: each one is a small recipe (guns.js, handling.js, world.js, blasts.js) that starts noise bursts, tones
// and rings on a Synth. bank.js renders them all once, at page load.
// recipe: { len: seconds, n: variants, loud: dB against my own AK, out: finish() options, make(s, v) }
// Every layer has a role (low, body, crack, mech, tail) so that a whole family can be made deeper, sharper, drier ... in tune.js.
export const RATE = 48000;
let NOISE = null;   // 4 s of white noise, shared by every render
const noiseBuffer = () => {
  if (NOISE) return NOISE;
  NOISE = new AudioBuffer({ length: RATE * 4, sampleRate: RATE, numberOfChannels: 1 }); const d = NOISE.getChannelData(0); let a = 0x2545f491;
  for (let i = 0; i < d.length; i++) { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; d[i] = a / 2147483648; }
  return NOISE;
};
const SOFT = {};    // soft-clip curves by drive: straight for small signals, bending towards 1
const softCurve = (k) => SOFT[k] ||= Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * k) / Math.tanh(k));
const dbGain = (d) => 10 ** (d / 20);

export class Synth {
  // mix: { low, body, crack, mech, tail } in dB and len (factor on the decays), from tune.js
  constructor(ctx, seed = 1, mix = {}) { this.ctx = ctx; this.mix = mix; this.seed = (seed * 2654435761) >>> 0 || 1; this.len = mix.len || 1; this.bus = ctx.createGain(); this.roles = {}; this.out = null; }
  rnd(a = 0, b = 1) { this.seed = (this.seed + 0x6d2b79f5) >>> 0; let t = this.seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return a + (b - a) * (((t ^ (t >>> 14)) >>> 0) / 4294967296); }
  vary(x, k) { return x * (1 + this.rnd(-k, k)); }
  role(name) { if (typeof name !== 'string') return name; return this.roles[name] ||= (() => { const g = this.ctx.createGain(); g.gain.value = dbGain(this.mix[name] || 0); g.connect(this.bus); return g; })(); }
  // rises in `attack` s, falls to -80 dB at `dur` (straight in dB, so -20 dB after dur / 4); linger: level reached at 48 % of the way
  env(param, t, attack, dur, vol, linger) {
    param.setValueAtTime(0.0001, t); param.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    if (linger) param.exponentialRampToValueAtTime(Math.max(0.0002, vol * linger), t + attack + (dur - attack) * 0.48);
    param.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.002));
  }
  filter(type, f, q = 0.7, gain = 0) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = gain; return b; }
  // filtered noise burst. f -> f2: the filter slides over dur; hp / lp: extra high-pass / low-pass
  noise(role, { t = 0, dur = 0.1, f = 1000, f2 = 0, q = 0.7, type = 'bandpass', vol = 1, attack = 0.0005, linger = 0, hp = 0, lp = 0 }) {
    dur *= this.len; const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), flt = this.filter(type, f, q); src.buffer = noiseBuffer(); src.loop = true;
    if (f2) { flt.frequency.setValueAtTime(f, t); flt.frequency.exponentialRampToValueAtTime(f2, t + dur); }
    this.env(g.gain, t, attack, dur, vol, linger);
    let n = src.connect(flt); if (hp) n = n.connect(this.filter('highpass', hp)); if (lp) n = n.connect(this.filter('lowpass', lp));
    n.connect(g).connect(this.role(role)); src.start(t, this.rnd(0, 3.5)); src.stop(t + dur + 0.02);
  }
  tone(role, { t = 0, dur = 0.1, f = 440, f2 = 0, type = 'sine', vol = 0.5, attack = 0.002, linger = 0 }) {
    dur *= this.len; const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    this.env(g.gain, t, attack, dur, vol, linger); o.connect(g).connect(this.role(role)); o.start(t); o.stop(t + dur + 0.02);
  }
  // pressure wave of a shot or a hit: jumps up at once, falls through zero after `ms`, then a shallow dip. Its energy peaks near 160 / ms Hz
  blast(role, { t = 0, ms = 0.4, vol = 1, sign = 1 }) {
    const n = Math.ceil(ms * 8 * RATE / 1000) + 2, b = new AudioBuffer({ length: n, sampleRate: RATE, numberOfChannels: 1 }), d = b.getChannelData(0);
    for (let i = 1; i < n; i++) { const x = (i - 1) / (ms * RATE / 1000); d[i] = sign * (1 - x) * Math.exp(-x); }
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; g.gain.value = vol; s.connect(g).connect(this.role(role)); s.start(t);
  }
  // struck metal / wood / glass: partials [Hz, decay s to -60 dB, level], each slightly detuned by `spread`
  ring(role, { t = 0, parts, vol = 0.5, spread = 0.02, rate = 1, attack = 0.0004 }) {
    for (const [f, d, a] of parts) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(), len = d * 1.33 * this.len; o.frequency.value = this.vary(f * rate, spread); this.env(g.gain, t, attack, len, vol * a); o.connect(g).connect(this.role(role)); o.start(t); o.stop(t + len + 0.02); }
  }
  // many tiny noise bursts (sand, gravel, crackle, falling bits): n grains between t and t + dur, denser at the start when fall > 1
  grains(role, { t = 0, dur = 0.1, n = 12, f = [2000, 6000], q = 1.2, len = [0.004, 0.012], vol = 0.5, fall = 1.6, decay = 1 }) {
    for (let i = 0; i < n; i++) { const p = this.rnd() ** fall; this.noise(role, { t: t + p * dur, dur: this.rnd(len[0], len[1]) * 4, f: this.rnd(f[0], f[1]), q, vol: vol * this.rnd(0.35, 1) * Math.exp(-p * decay), attack: 0.0004 }); }
  }
  // the sum so far, heard again from walls: [delay s, level, low-pass Hz]
  echo(role, list, from = this.bus) { const send = this.ctx.createGain(), to = this.role(role); from.connect(send); for (const [t, v, lp] of list) { const d = this.ctx.createDelay(1); d.delayTime.value = t; const g = this.ctx.createGain(); g.gain.value = v; send.connect(d).connect(this.filter('lowpass', lp, 0.5)).connect(g).connect(to === this.bus ? this.after() : this.wetTo(role)); } }
  after() { return this.wet ||= this.ctx.createGain(); }
  wetTo(role) { this.wets ||= {}; return this.wets[role] ||= (() => { const g = this.ctx.createGain(); g.gain.value = dbGain(this.mix[role] || 0); g.connect(this.after()); return g; })(); }
  // everything together -> low cut -> shelves / peaks [type, Hz, dB, q] -> soft clip (drive 0 = none) -> dest
  finish(dest, { hp = 35, eq = [], drive = 0 } = {}) {
    const sum = this.ctx.createGain(); this.bus.connect(sum); if (this.wet) this.wet.connect(sum); let n = sum.connect(this.filter('highpass', hp, 0.6));
    for (const [type, f, g, q = 0.7] of eq) n = n.connect(this.filter(type, f, q, g));
    if (drive) { const w = this.ctx.createWaveShaper(); w.curve = softCurve(drive); w.oversample = '4x'; n = n.connect(w); }
    n.connect(dest);
  }
}
