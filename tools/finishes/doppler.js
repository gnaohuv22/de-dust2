// Gem under lacquer: smoky liquid folds that glow up to a bright lip and sink into black, in wide zones of ruby, violet and electric blue
// (domain-warped noise, drawn small and spread smoothly).
import { W, H } from './tools.js';
// gradient noise that repeats after nx x ny cells; u, v: 0..1 over the picture
function noise(r, nx, ny) {
  const A = Float32Array.from({ length: nx * ny }, () => r() * 6.2832), C = A.map(Math.cos), S = A.map(Math.sin);
  return (u, v) => {
    const x = u * nx, y = v * ny, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
    const x0 = ((i % nx) + nx) % nx, x1 = (x0 + 1) % nx, y0 = (((j % ny) + ny) % ny) * nx, y1 = (y0 + nx) % (nx * ny);
    const s = a * a * a * (a * (a * 6 - 15) + 10), t = b * b * b * (b * (b * 6 - 15) + 10);
    const p = C[x0 + y0] * a + S[x0 + y0] * b, q = C[x1 + y0] * (a - 1) + S[x1 + y0] * b, m = C[x0 + y1] * a + S[x0 + y1] * (b - 1), n = C[x1 + y1] * (a - 1) + S[x1 + y1] * (b - 1);
    return (p + (q - p) * s + (m + (n - m) * s - p - (q - p) * s) * t) * 1.5;
  };
}
// paints w x h pixels smoothly over the whole picture (two pixels more on every side, so that the edges meet)
function spread(g, w, h, dot) {
  const c = document.createElement('canvas'), q = c.getContext('2d'); c.width = w + 4; c.height = h + 4;
  const I = q.createImageData(w + 4, h + 4), o = [0, 0, 0];
  for (let y = 0, k = 0; y < h + 4; y++) for (let x = 0; x < w + 4; x++, k += 4) { dot((x + w - 2) % w, (y + h - 2) % h, o); I.data[k] = o[0]; I.data[k + 1] = o[1]; I.data[k + 2] = o[2]; I.data[k + 3] = 255; }
  q.putImageData(I, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(c, -2 * W / w, -2 * H / h, W + 4 * W / w, H + 4 * H / h);
}
const ramp = (stops) => (t, o) => { let i = 1; while (i < stops.length - 1 && t > stops[i][0]) i++; const a = stops[i - 1], b = stops[i], k = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))); for (let c = 1; c < 4; c++) o[c - 1] = a[c] + (b[c] - a[c]) * k; };
const step = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const X = 256, Y = 128;
// flow: the folds of the liquid; smoke: how black it is there; hue: ruby 0 .. violet .. blue 1, in wide zones
function liquid(r) {
  const a = noise(r, 3, 2), b = noise(r, 4, 2), c = noise(r, 5, 4), d = noise(r, 11, 7), e = noise(r, 4, 3), z = noise(r, 4, 2), flow = new Float32Array(X * Y), smoke = new Float32Array(X * Y), hue = new Float32Array(X * Y);
  for (let y = 0, i = 0; y < Y; y++) for (let x = 0; x < X; x++, i++) {
    const u = x / X, v = y / Y, p = u + a(u, v) * 0.16, q = v + b(u, v) * 0.3, k = c(p, q), P = p + k * 0.1, Q = q + b(q, p) * 0.16;
    flow[i] = a(P, Q) * 0.75 + c(P, Q) * 0.5 + d(P, Q) * 0.1; smoke[i] = e(P + 0.3, Q) + d(Q, P) * 0.25; hue[i] = 0.5 + z(p, q) * 0.95 + flow[i] * 0.25;
  }
  return [flow, smoke, hue];
}
// between the points of a field
const between = (F, x, y) => { const i = x >> 1, j = (y >> 1) * X, k = (x & 1) ? (i + 1) % X : i, m = (y & 1) ? (j + X) % (X * Y) : j; return (F[i + j] + F[k + j] + F[i + m] + F[k + m]) / 4; };
const colour = ramp([[0, 255, 14, 66], [0.3, 250, 22, 120], [0.48, 176, 30, 232], [0.62, 84, 44, 255], [0.78, 10, 96, 255], [1, 0, 150, 255]]);
const fold = (f) => { const t = f * 2.9 + 5.3; return t - Math.floor(t); };   // 0 in the depth of a fold .. 1 at its lip
export default {
  cover: true, metal: 1, rough: 1, pearl: 0.15, seed: 2207, res: 2,
  draw(g, r) {
    const [flow, smoke, hue] = liquid(r);
    spread(g, X * 2, Y * 2, (x, y, o) => {
      const f = between(flow, x, y), m = between(smoke, x, y), s = fold(f), steep = Math.abs(between(flow, (x + 1) % 512, y) - f) + Math.abs(between(flow, x, (y + 1) % 256) - f), calm = 1 - step(0.03, 0.065, steep);
      colour(between(hue, x, y), o);
      // every fold glows up towards its lip and falls off into the black behind it; fine threads run along it. Where the
      // folds are too steep for the small picture (calm 0) it is one even tone, else they would break up into beads
      const lit = (0.17 + 0.83 * s * s) * (1 - step(0.9, 1, s)) * calm + 0.35 * (1 - calm) * (0.55 + 0.45 * step(-0.45, 0.05, m)), l = 1 - Math.abs(Math.sin(f * 36)), lip = step(0.76, 0.88, s) * (1 - step(0.88, 0.95, s)), thread = l * l * l * lit * 0.55 * calm + lip * 0.55 * calm;
      for (let c = 0; c < 3; c++) o[c] = [6, 5, 40][c] + o[c] * lit * 1.15 + thread * [150, 110, 190][c];
    });
  },
  mask(g, r) {
    const [flow] = liquid(r);
    spread(g, X, Y, (x, y, o) => { const s = fold(flow[x + y * X]); o[0] = 110 + 70 * s; o[1] = 36; o[2] = 0; });
  },
};
