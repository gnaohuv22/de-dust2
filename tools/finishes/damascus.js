// Pattern-welded (Damascus) steel: the layers are the contour lines of a warped height field, with ringed eyes where a hump was ground through;
// a few thick layers among many thin ones. Thin bright layers polished, the dark steel between them etched and matt.
import { W, H, fill, wrap } from './tools.js';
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
const X = 256, Y = 128, N = 30;   // N layers over the height of the picture
function layers(r) {
  const a = noise(r, 4, 2), b = noise(r, 5, 3), c = noise(r, 10, 5), d = noise(r, 24, 12), eyes = Array.from({ length: 22 }, () => [r() * X, r() * Y, 7 + r() * 9, (r() < 0.5 ? -1 : 1) * (3 + r() * 4)]), F = new Float32Array(X * Y);
  for (let y = 0, i = 0; y < Y; y++) for (let x = 0; x < X; x++, i++) {
    const u = x / X, v = y / Y, k = b(u, v), p = u + k * 0.05, q = v + a(u, v) * 0.1;
    F[i] = N * v + a(p, q) * 6.5 + c(p, q) * 2.8 + d(p, q) * 0.6;
  }
  for (const [ex, ey, R, high] of eyes) for (let y = Math.floor(ey - R * 2.4); y < ey + R * 2.4; y++) for (let x = Math.floor(ex - R * 2.4); x < ex + R * 2.4; x++) {
    const D = ((x - ex) ** 2 + (y - ey) ** 2) / (R * R); if (D < 5.76) F[(x + X) % X + ((y + Y) % Y) * X] += high * (Math.exp(-D) - 0.0031);
  }
  const width = Array.from({ length: N }, () => r() < 0.3 ? 1.3 + r() * 0.7 : 0.35 + r() * 0.35), at = (x, y) => F[(x + X) % X + ((y + Y) % Y) * X] + N * Math.floor(y / Y);
  // the contour of every layer, shifted by off layers, as one path per layer
  return { width, contours(off) {
    const P = Array.from({ length: N }, () => new Path2D()), S = W / X;
    for (let y = -1; y <= Y; y++) for (let x = -1; x <= X; x++) {
      const A = at(x, y) - off, B = at(x + 1, y) - off, C = at(x + 1, y + 1) - off, D = at(x, y + 1) - off, hi = Math.max(A, B, C, D);
      for (let l = Math.ceil(Math.min(A, B, C, D)); l < hi; l++) {
        const t = []; if (A < l !== B < l) t.push(x + (l - A) / (B - A), y); if (B < l !== C < l) t.push(x + 1, y + (l - B) / (C - B)); if (D < l !== C < l) t.push(x + (l - D) / (C - D), y + 1); if (A < l !== D < l) t.push(x, y + (l - A) / (D - A));
        const p = P[((l % N) + N) % N]; for (let i = 0; i + 3 < t.length; i += 4) { p.moveTo(t[i] * S, t[i + 1] * S); p.lineTo(t[i + 2] * S, t[i + 3] * S); }
      }
    }
    return P;
  } };
}
const lines = (g, L, off, col, w) => { g.strokeStyle = col; g.lineCap = 'round'; L.contours(off).forEach((p, i) => { g.lineWidth = w * L.width[i]; g.stroke(p); }); };
const clouds = (g, r, n, cols, a) => { for (let i = 0; i < n; i++) { const R = 70 + r() * 90, c = cols[i % cols.length]; wrap(g, r() * W, r() * H, (k) => { const q = k.createRadialGradient(0, 0, 0, 0, 0, R); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); k.scale(1.5, 0.8); k.fillStyle = q; k.fillRect(-R, -R, R * 2, R * 2); }); } };
export default {
  cover: true, metal: 1, rough: 1, seed: 5113, res: 2,
  draw(g, r) {
    const L = layers(r);
    fill(g, '#22325a');
    clouds(g, r, 18, ['84,124,210', '10,14,36', '112,84,160'], 0.65);
    lines(g, L, 0.62, 'rgba(6,8,18,.8)', 6); lines(g, L, 0.12, 'rgba(78,114,190,.85)', 6.5); lines(g, L, 0, '#dce9ff', 2.5); lines(g, L, 0.36, 'rgba(150,178,235,.4)', 1.1); lines(g, L, 0.82, 'rgba(150,178,235,.35)', 1.1);
    clouds(g, r, 16, ['7,10,30', '10,18,52'], 0.58);   // deeper etched zones: big dark and bright shapes over the lines
  },
  mask(g, r) { const L = layers(r); fill(g, 'rgb(150,90,0)'); lines(g, L, 0.12, 'rgb(190,60,0)', 6.5); lines(g, L, 0, 'rgb(230,36,0)', 2.5); },
};
