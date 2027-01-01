// Wildfire: streams of fire torn back from the muzzle, fanning out to stock and grip, before dim red flames on charcoal; licks peel off and curl.
// All licks are filled heat by heat (deep red to a white-yellow core), so they melt into one fire. The hottest parts glow.
import { W, H, fill, random, blob } from './tools.js';

const HEAT = ['#1e0201', '#430301', '#6c0800', '#911500', '#ad2e00', '#c45200', '#dc8600', '#f2c01a', '#ffec98'];
const MAT = ['rgb(130,130,0)', 'rgb(110,145,15)', 'rgb(110,145,40)', 'rgb(115,140,60)', 'rgb(120,135,80)', 'rgb(120,130,100)', 'rgb(90,125,135)', 'rgb(40,125,185)', 'rgb(0,130,225)'];

function streams(r) {   // they drift apart and fall towards the back, as grips and stocks do
  const S = [];
  for (let i = -1; i < 7; i++) { const p = r() * 6.28, q = r() * 6.28, a = 13 + r() * 10, v = (i + 0.15 + r() * 0.4) / 7; S.push((x) => { const k = Math.max(0, x / W); return v * H + (v + 0.12) * 170 * k * k + a * Math.sin(x * 0.0105 + p) + 7 * Math.sin(x * 0.027 + q); }); }
  const stock = (x) => 200 + (x - 800) * 0.22 + 9 * Math.sin(x * 0.02); stock.from = 640; S.push(stock);
  return S;
}
// a lick: starts on its stream, leaves it to one side and hooks back at the tip
function licks(r, S) {
  const T = [];
  for (const at of S) for (let x = at.from || -150, side = 1; x < W + 20; x += 27 + r() * 24, side = -side) {
    const k = Math.max(0, x / W), big = r() < 0.3;
    T.push({ at, x, len: (big ? 210 + r() * 130 : 100 + r() * 100) * (1 - k * 0.2), w: (big ? 16 + r() * 11 : 8 + r() * 8) * (1.55 - k * 0.6), off: side * (big ? 30 + r() * 40 : 16 + r() * 42), hook: -side * (4 + r() * 20), p: r() * 6.28, heat: 10.6 - k * 2.2 - r() * 2.6 });
  }
  return T;
}
const spine = (q, t) => q.at(q.x + t * q.len) + q.off * t ** 1.7 + q.hook * Math.max(0, t - 0.6) ** 2 * 6 + Math.sin(q.p + t * 7) * 3 * t;
function outline(g, q, k) {   // k 0..1: how deep inside the lick
  const a = 0.3 * k, b = 1 - 0.5 * k, w = q.w * (1 - k * 0.8), n = 13, low = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n, t = a + (b - a) * s, h = w * Math.sin(Math.PI * s ** 0.62) ** 0.9 * (1 - s * 0.35), x = q.x + t * q.len, y = spine(q, t);
    g[i ? 'lineTo' : 'moveTo'](x, y - h); low.push(x, y + h);
  }
  for (let i = n; i >= 0; i--) g.lineTo(low[i * 2], low[i * 2 + 1]); g.closePath();
}
function fire(g, r, C) {
  const S = streams(r), T = licks(r, S), n = C.length;
  // the fire behind: broad dark tongues between the streams
  for (let k = 0; k < 3; k++) { g.fillStyle = C[k]; g.beginPath(); for (let j = 0; j < S.length - 2; j++) for (let x = -120, i = 0; x < W; x += 92, i++) outline(g, { at: (u) => (S[j](u) + S[j + 1](u)) / 2, x: x + j * 23 % 60, len: 200, w: 15, off: i % 2 ? 24 : -24, hook: i % 2 ? -12 : 12, p: i + j }, k / 3); g.fill(); }
  C.forEach((c, k) => { g.fillStyle = c; g.beginPath(); for (const q of T) if (q.heat > k) outline(g, q, k / (n - 1)); g.fill(); });
  // flow lines: dark ones inside the body, hot filaments whipping off it
  g.lineCap = 'round';
  T.forEach((q, j) => {
    const hot = j % 2, d = (r() - 0.5) * q.w * (hot ? 2.6 : 1), a = hot ? 0.3 : 0.12, b = hot ? 1.25 : 0.7;
    g.strokeStyle = C[hot ? Math.min(n - 1, Math.floor(q.heat) - 1) : 3]; g.lineWidth = hot ? 0.6 + r() : 0.5 + r() * 0.7; g.beginPath();
    for (let i = 0; i <= 14; i++) { const t = a + (b - a) * i / 14; g.lineTo(q.x + t * q.len, spine(q, t) + d * (1 - t * 0.6)); } g.stroke();
  });
  for (let i = 0; i < 420; i++) { const s = 0.5 + r() * r() * 1.9; g.fillStyle = C[4 + Math.floor(r() * 5)]; g.beginPath(); g.ellipse(W * r(), r() * H, s * 2, s, (r() - 0.5) * 0.9, 0, 7); g.fill(); }
}
export default {
  cover: true, metal: 1, rough: 1, glow: 1.1, res: 2, seed: 451,
  draw(g, r) {
    const q = random(99); fill(g, '#121113');
    for (let i = 0; i < 46; i++) { g.fillStyle = ['rgba(58,52,54,.35)', 'rgba(3,2,3,.5)', 'rgba(74,16,6,.35)'][i % 3]; g.save(); g.translate(q() * W, q() * H); blob(g, q, 46)(g); g.restore(); }
    fire(g, r, HEAT);
  },
  mask(g, r) { fill(g, 'rgb(150,105,0)'); fire(g, r, MAT); },
};
