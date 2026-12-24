// Every synthesised sound of the game by name, rendered once into a buffer with its playing level.
import { RATE, Synth } from './engine.js';
import guns from './guns.js';
import handling from './handling.js';
import world from './world.js';
import blasts from './blasts.js';
import { TUNE } from './tune.js';

export const RECIPES = { ...guns, ...handling, ...world, ...blasts };
const REF = -11;   // loudness of my own AK in dB (recipes say how much louder or quieter than that they are)

// variant v of a sound -> { buf, vol }
export async function bake(name, v = 0, mix = TUNE[name] || {}) {
  const R = RECIPES[name], ctx = new OfflineAudioContext(2, Math.ceil((R.len * Math.max(1, mix.len || 1) + 0.01) * RATE), RATE), s = new Synth(ctx, 101 + v * 977 + R.len * 1000, mix);
  // channel 0: the sound; channel 1: the same as the ear weighs it (little bass, some presence), to measure how loud it is
  const out = ctx.createGain(), two = ctx.createChannelMerger(2), hp = s.filter('highpass', 60, 0.7), sh = s.filter('highshelf', 1700, 0.7, 4);
  out.connect(two, 0, 0); out.connect(hp).connect(sh).connect(two, 0, 1); two.connect(ctx.destination);
  R.make(s, v); s.finish(out, R.out);
  const all = await ctx.startRendering(), x = all.getChannelData(0), k = all.getChannelData(1), n = x.length;
  const sums = []; for (let i = 0; i + 480 <= n; i += 480) { let e = 0; for (let j = i; j < i + 480; j += 4) e += k[j] * k[j]; sums.push(e); }
  let best = 1e-9, run = 0; for (let i = 0; i < sums.length; i++) { run += sums[i] - (i >= 10 ? sums[i - 10] : 0); if (run > best) best = run; }   // loudest 100 ms
  let a = 0, b = n; while (a < 960 && Math.abs(x[a]) < 0.001) a++; while (b > a + 480 && Math.abs(x[b - 1]) < 0.0002) b -= 16;   // silence before (soft clipper) and after
  a = Math.max(0, a - 8); const buf = new AudioBuffer({ length: b - a, sampleRate: RATE, numberOfChannels: 1 }), y = x.subarray(a, b);
  for (let i = 1; i <= 240; i++) y[y.length - i] *= i / 240;
  buf.copyToChannel(y, 0); return { buf, vol: 10 ** ((REF + R.loud + (mix.loud || 0) - 10 * Math.log10(best / 1200)) / 20) };
}
