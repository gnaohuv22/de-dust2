// Colour case-hardened steel: an oxide of uneven thickness gives the temper colours (bare silver, straw, gold, purple, brilliant blue, pale blue),
// so neighbouring patches always pass through the colours between them. Fine grain and hair scratches on top.
import { W, H, wrap } from './tools.js';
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
const X = 512, Y = 256;
function oxide(r) {   // its thickness, 0..1
  const a = noise(r, 6, 3), b = noise(r, 6, 3), c = noise(r, 7, 4), d = noise(r, 20, 10), e = noise(r, 48, 24), F = new Float32Array(X * Y);
  for (let y = 0, i = 0; y < Y; y++) for (let x = 0; x < X; x++, i++) {
    const u = x / X, v = y / Y, p = u + a(u, v) * 0.06, q = v + b(u, v) * 0.12, k = d(p, q);
    const t = 0.64 + c(p + k * 0.014, q + k * 0.028) * 0.8 + k * 0.22 + e(p, q) * 0.16;
    F[i] = Math.max(0, t < 0.7 ? t : 1 - 0.3 * Math.exp((0.7 - t) / 0.3));   // the thick end flattens out: no even patches there
  }
  return F;
}
const grain = (x, y) => { let h = Math.imul(x * 374761 + y * 668265263, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) & 255) / 255; };
const temper = ramp([[0, 138, 158, 196], [0.12, 168, 180, 200], [0.24, 236, 192, 100], [0.33, 226, 138, 30], [0.39, 158, 42, 70], [0.45, 98, 26, 168], [0.52, 14, 24, 128], [0.64, 10, 50, 214], [0.8, 14, 104, 250], [0.9, 24, 136, 255], [1, 70, 180, 255]]);
export default {
  cover: true, metal: 1, rough: 1, seed: 3391, res: 2,
  draw(g, r) {
    const F = oxide(r);
    spread(g, X, Y, (x, y, o) => { temper(F[x + y * X], o); const n = 0.95 + grain(x, y) * 0.07; o[0] *= n; o[1] *= n; o[2] *= n; });
    g.lineCap = 'round';
    for (let i = 0; i < 70; i++) { const l = 15 + r() * 60, a = (r() - 0.5) * 0.9, w = 0.5 + r() * 0.9; g.strokeStyle = r() < 0.6 ? `rgba(235,240,245,${0.15 + r() * 0.35})` : 'rgba(10,10,30,.35)'; g.lineWidth = w; wrap(g, r() * W, r() * H, (c) => { c.rotate(a); c.beginPath(); c.moveTo(0, 0); c.lineTo(l, 0); c.stroke(); }); }
  },
  mask(g, r) { const F = oxide(r); spread(g, X, Y, (x, y, o) => { const t = F[x + y * X]; o[0] = 235; o[1] = 62 + 40 * (1 - step(0.1, 0.4, t)) + grain(x, y) * 14; o[2] = 0; }); },
};
